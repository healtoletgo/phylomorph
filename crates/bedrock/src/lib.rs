//! Bedrock: the land by ray. V8's land, made from Landfall's Form by scripts/bedrock-land.ts, is baked once on the GPU
//! into a height store about the fixed eye, and each pixel marches through it. wgpu on WebGPU only.
mod generated {
    pub mod land {
        include!("generated/land.rs");
    }
}
use generated::land;
use std::cell::{Cell, RefCell};
use std::rc::Rc;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use wasm_bindgen::prelude::*;

const SHADER: &str = include_str!("bedrock.wgsl");
/// Landfall's sky, translated by scripts/bedrock-sky.ts
/// the ground's tail (bands finer than a store texel), from the same Form: scripts/bedrock-land.ts
const TAIL: &str = include_str!("generated/tail.wgsl");
const SKY: &str = include_str!("generated/sky.wgsl");
/// the numbers of the air the page sets (src/bedrock/air.ts writes them in this order), four floats a row
const AIR_ROWS: usize = 11;

#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
struct Uniforms {
    look: [f32; 4],
    view: [f32; 4],
    sun: [f32; 4],
    base: [f32; 4],
    rock: [f32; 4],
    snow: [f32; 4],
    air: [[f32; 4]; AIR_ROWS],
    prev: [f32; 4],
    prevk: [f32; 4],
}

/// Frame GPU time by timestamp queries: a ring of slots, each a query set, a resolve buffer and a readback buffer, read a few frames late.
/// frames submitted and not yet done, at most (never a growing queue)
const IN_FLIGHT: u32 = 2;
const SLOTS: usize = 4;
struct Slot {
    queries: wgpu::QuerySet,
    resolve: wgpu::Buffer,
    read: wgpu::Buffer,
    busy: Rc<Cell<bool>>,
}
struct Timer {
    slots: Vec<Slot>,
    next: usize,
    period_ns: f32,
    /// pass name -> milliseconds of the latest resolved one
    latest: Rc<RefCell<Vec<(&'static str, f32)>>>,
}

impl Timer {
    fn new(device: &wgpu::Device, queue: &wgpu::Queue) -> Timer {
        let slots = (0..SLOTS)
            .map(|_| Slot {
                queries: device.create_query_set(&wgpu::QuerySetDescriptor { label: Some("timer"), ty: wgpu::QueryType::Timestamp, count: 2 }),
                resolve: device.create_buffer(&wgpu::BufferDescriptor {
                    label: Some("timer resolve"),
                    size: 16,
                    usage: wgpu::BufferUsages::QUERY_RESOLVE | wgpu::BufferUsages::COPY_SRC,
                    mapped_at_creation: false,
                }),
                read: device.create_buffer(&wgpu::BufferDescriptor {
                    label: Some("timer read"),
                    size: 16,
                    usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
                    mapped_at_creation: false,
                }),
                busy: Rc::new(Cell::new(false)),
            })
            .collect();
        Timer { slots, next: 0, period_ns: queue.get_timestamp_period(), latest: Rc::new(RefCell::new(Vec::new())) }
    }

    /// The slot to time the next pass with, or None when every slot still waits to be read (the pass then goes untimed).
    fn take(&mut self) -> Option<usize> {
        for k in 0..SLOTS {
            let i = (self.next + k) % SLOTS;
            if !self.slots[i].busy.get() {
                self.next = i + 1;
                return Some(i);
            }
        }
        None
    }

    fn writes(&self, i: usize) -> wgpu::RenderPassTimestampWrites<'_> {
        wgpu::RenderPassTimestampWrites { query_set: &self.slots[i].queries, beginning_of_pass_write_index: Some(0), end_of_pass_write_index: Some(1) }
    }

    fn compute_writes(&self, i: usize) -> wgpu::ComputePassTimestampWrites<'_> {
        wgpu::ComputePassTimestampWrites { query_set: &self.slots[i].queries, beginning_of_pass_write_index: Some(0), end_of_pass_write_index: Some(1) }
    }

    /// After the pass, in the same encoder: resolve and copy to the readback buffer.
    fn resolve(&self, enc: &mut wgpu::CommandEncoder, i: usize) {
        let s = &self.slots[i];
        enc.resolve_query_set(&s.queries, 0..2, &s.resolve, 0);
        enc.copy_buffer_to_buffer(&s.resolve, 0, &s.read, 0, 16);
    }

    /// After the submit: map the readback buffer; when it arrives (a frame or more later) the pass's time is stored under `name`.
    fn read(&self, i: usize, name: &'static str, report: &js_sys::Function) {
        let s = &self.slots[i];
        s.busy.set(true);
        let (busy, read, latest, period, r) = (s.busy.clone(), s.read.clone(), self.latest.clone(), self.period_ns, report.clone());
        s.read.slice(..).map_async(wgpu::MapMode::Read, move |res| {
            match res {
                Ok(()) => {
                    let t: [u64; 2] = {
                        let view = match read.slice(..).get_mapped_range() {
                            Ok(v) => v,
                            Err(e) => {
                                say(&r, &format!("bedrock: could not read the GPU timer's buffer for {name}: {e:?}"));
                                busy.set(false);
                                return;
                            }
                        };
                        [u64::from_le_bytes(view[0..8].try_into().expect("8 bytes")), u64::from_le_bytes(view[8..16].try_into().expect("8 bytes"))]
                    };
                    read.unmap();
                    let ms = t[1].saturating_sub(t[0]) as f32 * period / 1.0e6;
                    let mut l = latest.borrow_mut();
                    match l.iter_mut().find(|(n, _)| *n == name) {
                        Some(e) => e.1 = ms,
                        None => l.push((name, ms)),
                    }
                }
                Err(e) => say(&r, &format!("bedrock: could not read the GPU timer for {name}: {e:?}")),
            }
            busy.set(false);
        });
    }
}

#[wasm_bindgen]
pub struct Bedrock {
    device: wgpu::Device,
    queue: wgpu::Queue,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    pipeline: wgpu::RenderPipeline,
    uniforms: wgpu::Buffer,
    u: Uniforms,
    amb_pipeline: wgpu::ComputePipeline,
    depth: wgpu::TextureView,
    report: js_sys::Function,
    timer: Option<Timer>,
    /// a frame is submitted and its work not yet done: no second one is queued behind it
    in_flight: Arc<AtomicU32>,
    /// the land's hit distance a pixel, two textures taken in turns: a frame reads `hits[last]` and writes the other
    hits: [wgpu::TextureView; 2],
    binds: [wgpu::BindGroup; 2],
    layout: wgpu::BindGroupLayout,
    store: wgpu::Buffer,
    amb: wgpu::Buffer,
    constants: wgpu::Buffer,
    last: usize,
    hits_valid: bool,
    /// the view and pixels of the last drawn frame, none until one is drawn
    drawn_view: Option<[f32; 3]>,
    /// something the frame reads (the air, the size, the march's cap) changed since the last drawn frame
    dirty: bool,
    /// the last drawn frame was a full march (or nothing has moved since one)
    settled: bool,
    force: bool,
    full: bool,
    drawn: u32,
    frames: Rc<Cell<u32>>,
    skipped: u32,
    cheap: bool,
    /// the benchmark's stage skip (bit 1: no sky, 2: no fine relief, 4: no shading); 0 draws everything
    skip: u32,
}

fn say(report: &js_sys::Function, msg: &str) {
    web_sys::console::error_1(&JsValue::from_str(msg));
    if let Err(e) = report.call1(&JsValue::NULL, &JsValue::from_str(msg)) {
        web_sys::console::error_2(&JsValue::from_str("the page's message function failed:"), &e);
    }
}

fn depth_view(device: &wgpu::Device, w: u32, h: u32) -> wgpu::TextureView {
    device
        .create_texture(&wgpu::TextureDescriptor {
            label: Some("depth"),
            size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Depth32Float,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
            texture_binding_view_dimension: None,
        })
        .create_view(&Default::default())
}

fn hits_view(device: &wgpu::Device, w: u32, h: u32) -> wgpu::TextureView {
    device
        .create_texture(&wgpu::TextureDescriptor {
            label: Some("hits"),
            size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::R32Float,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
            texture_binding_view_dimension: None,
        })
        .create_view(&Default::default())
}

fn v4(c: [f32; 3], w: f32) -> [f32; 4] {
    [c[0], c[1], c[2], w]
}

#[wasm_bindgen]
impl Bedrock {
    /// Starts WebGPU on the canvas and bakes the land. `report` is called with every message that should be shown on the page.
    pub async fn create(canvas: web_sys::HtmlCanvasElement, report: js_sys::Function) -> Result<Bedrock, JsValue> {
        let (w, h) = (canvas.width().max(1), canvas.height().max(1));
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends: wgpu::Backends::BROWSER_WEBGPU,
            ..wgpu::InstanceDescriptor::new_without_display_handle()
        });
        let surface = instance
            .create_surface(wgpu::SurfaceTarget::Canvas(canvas))
            .map_err(|e| JsValue::from_str(&format!("could not make a surface on the canvas: {e}")))?;
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                compatible_surface: Some(&surface),
                power_preference: wgpu::PowerPreference::HighPerformance,
                ..Default::default()
            })
            .await
            .map_err(|e| JsValue::from_str(&format!("no WebGPU adapter: {e}")))?;
        let timed = adapter.features().contains(wgpu::Features::TIMESTAMP_QUERY);
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor {
                label: Some("bedrock"),
                required_features: if timed { wgpu::Features::TIMESTAMP_QUERY } else { wgpu::Features::empty() },
                required_limits: wgpu::Limits::default().using_resolution(adapter.limits()),
                ..Default::default()
            })
            .await
            .map_err(|e| JsValue::from_str(&format!("no WebGPU device: {e}")))?;
        let r = report.clone();
        device.on_uncaptured_error(std::sync::Arc::new(move |e| say(&r, &format!("WebGPU error: {e}"))));
        let r = report.clone();
        device.set_device_lost_callback(move |reason, msg| say(&r, &format!("WebGPU device lost ({reason:?}): {msg}")));

        let caps = surface.get_capabilities(&adapter);
        let format = caps.formats.iter().copied().find(|f| *f == f.add_srgb_suffix()).unwrap_or(caps.formats[0]);
        let config = wgpu::SurfaceConfiguration {
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            format,
            width: w,
            height: h,
            present_mode: wgpu::PresentMode::Fifo,
            desired_maximum_frame_latency: 2,
            alpha_mode: caps.alpha_modes[0],
            color_space: wgpu::SurfaceColorSpace::Auto,
            view_formats: vec![],
        };
        surface.configure(&device, &config);

        // one buffer holds every stage's grid, the final store and the courses' levels
        let store = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("store"),
            size: land::BUFFER_FLOATS * 4,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let constants = Self::bake(&device, &queue, &store, &report).await;

        let consts = format!(
            "const R0: f32 = {:?};\nconst DU: f32 = {:?};\nconst NU: i32 = {};\nconst NT: i32 = {};\nconst STORE: u32 = {}u;\n",
            land::R0, land::DU, land::NU, land::NT, land::STORE_OFFSET
        );
        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("bedrock"),
            source: wgpu::ShaderSource::Wgsl(SHADER.replace("//CONSTS", &consts).replace("//SKY", SKY).replace("//TAIL", TAIL).into()),
        });
        let amb = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ambient"),
            size: 36 * 16,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let uniforms = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("uniforms"),
            size: std::mem::size_of::<Uniforms>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let entry = |binding, ty| wgpu::BindGroupLayoutEntry {
            binding,
            visibility: wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE,
            ty,
            count: None,
        };
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[
                entry(0, wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }),
                entry(1, wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }),
                entry(2, wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: false }, has_dynamic_offset: false, min_binding_size: None }),
                entry(3, wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only: true }, has_dynamic_offset: false, min_binding_size: None }),
                entry(4, wgpu::BindingType::Texture { sample_type: wgpu::TextureSampleType::Float { filterable: false }, view_dimension: wgpu::TextureViewDimension::D2, multisampled: false }),
            ],
        });
        let hits = [hits_view(&device, w, h), hits_view(&device, w, h)];
        let binds = Self::binds(&device, &layout, &uniforms, &store, &amb, &constants, &hits);
        let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: None,
            bind_group_layouts: &[Some(&layout)],
            immediate_size: 0,
        });
        let amb_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("ambient"),
            layout: Some(&pl),
            module: &module,
            entry_point: Some("amb_main"),
            compilation_options: Default::default(),
            cache: None,
        });
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("land"),
            layout: Some(&pl),
            vertex: wgpu::VertexState { module: &module, entry_point: Some("vs"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState {
                module: &module,
                entry_point: Some("fs"),
                compilation_options: Default::default(),
                targets: &[Some(format.into()), Some(wgpu::TextureFormat::R32Float.into())],
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth32Float,
                depth_write_enabled: Some(true),
                depth_compare: Some(wgpu::CompareFunction::Always),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview_mask: None,
            cache: None,
        });
        let depth = depth_view(&device, w, h);
        let mut u: Uniforms = bytemuck::Zeroable::zeroed();
        u.base = v4(land::BASE, 0.0);
        u.rock = v4(land::ROCK, land::ROCK_AT[0]);
        u.snow = v4(land::SNOW, land::SNOW_AT[0]);
        let timer = if timed { Some(Timer::new(&device, &queue)) } else { None };
        Ok(Bedrock {
            device,
            queue,
            surface,
            config,
            pipeline,
            uniforms,
            u,
            amb_pipeline,
            binds,
            hits,
            layout,
            store,
            amb,
            constants,
            last: 0,
            hits_valid: false,
            drawn_view: None,
            dirty: true,
            settled: false,
            force: false,
            full: false,
            drawn: 0,
            depth,
            report,
            timer,
            in_flight: Arc::new(AtomicU32::new(0)),
            frames: Rc::new(Cell::new(0)),
            skipped: 0,
            cheap: false,
            skip: 0,
        })
    }

    /// The two bind groups: k reads hits[k] (the last frame's), and the frame writes hits[1 - k].
    fn binds(
        device: &wgpu::Device,
        layout: &wgpu::BindGroupLayout,
        uniforms: &wgpu::Buffer,
        store: &wgpu::Buffer,
        amb: &wgpu::Buffer,
        constants: &wgpu::Buffer,
        hits: &[wgpu::TextureView; 2],
    ) -> [wgpu::BindGroup; 2] {
        let make = |k: usize| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout,
                entries: &[
                    wgpu::BindGroupEntry { binding: 0, resource: uniforms.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 1, resource: store.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 2, resource: amb.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 3, resource: constants.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::TextureView(&hits[k]) },
                ],
            })
        };
        [make(0), make(1)]
    }

    /// Runs each stage of the land's bake in order (the passes, the courses' levels, the store), one submit each.
    async fn bake(device: &wgpu::Device, queue: &wgpu::Queue, store: &wgpu::Buffer, report: &js_sys::Function) -> wgpu::Buffer {
        use wgpu::util::DeviceExt;
        let constants = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("constants"),
            contents: land::CONSTANTS,
            usage: wgpu::BufferUsages::STORAGE,
        });
        let entry = |binding, read_only| wgpu::BindGroupLayoutEntry {
            binding,
            visibility: wgpu::ShaderStages::COMPUTE,
            ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only }, has_dynamic_offset: false, min_binding_size: None },
            count: None,
        };
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: None, entries: &[entry(0, true), entry(1, false)] });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: constants.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: store.as_entire_binding() },
            ],
        });
        let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout)], immediate_size: 0 });
        for stage in land::STAGES {
            let module = device.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some(stage.name), source: wgpu::ShaderSource::Wgsl(stage.wgsl.into()) });
            let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: Some(stage.name),
                layout: Some(&pl),
                module: &module,
                entry_point: Some("main"),
                compilation_options: Default::default(),
                cache: None,
            });
            let mut enc = device.create_command_encoder(&Default::default());
            {
                let mut pass = enc.begin_compute_pass(&Default::default());
                pass.set_pipeline(&pipeline);
                pass.set_bind_group(0, &bind, &[]);
                pass.dispatch_workgroups(stage.threads.div_ceil(64), 1, 1);
            }
            queue.submit([enc.finish()]);
            // wait for the stage, so the browser's watchdog sees short jobs, and a failure names its stage
            let r = report.clone();
            let done = js_sys::Promise::new(&mut |resolve, _| {
                let r = r.clone();
                queue.on_submitted_work_done(move || {
                    if let Err(e) = resolve.call0(&JsValue::NULL) {
                        say(&r, &format!("bedrock: could not tell that a bake stage finished: {e:?}"));
                    }
                });
            });
            if let Err(e) = wasm_bindgen_futures::JsFuture::from(done).await {
                say(report, &format!("bedrock: stage {} failed: {e:?}", stage.name));
            }
        }
        constants
    }

    /// The canvas changed size, in device pixels.
    pub fn resize(&mut self, w: u32, h: u32) {
        self.config.width = w.max(1);
        self.config.height = h.max(1);
        self.surface.configure(&self.device, &self.config);
        self.depth = depth_view(&self.device, self.config.width, self.config.height);
        self.hits = [hits_view(&self.device, self.config.width, self.config.height), hits_view(&self.device, self.config.width, self.config.height)];
        self.binds = Self::binds(&self.device, &self.layout, &self.uniforms, &self.store, &self.amb, &self.constants, &self.hits);
        self.hits_valid = false;
        self.dirty = true;
    }

    /// The air's numbers (src/bedrock/air.ts): the light's direction first, then `AIR_ROWS` rows of four. Remakes the ambient light.
    pub fn set_air(&mut self, sun: &[f32], rows: &[f32]) -> Result<(), JsValue> {
        if sun.len() != 4 || rows.len() != AIR_ROWS * 4 {
            return Err(JsValue::from_str(&format!("set_air: wanted 4 and {} numbers, got {} and {}", AIR_ROWS * 4, sun.len(), rows.len())));
        }
        self.u.sun.copy_from_slice(sun);
        for (r, row) in rows.chunks_exact(4).enumerate() {
            self.u.air[r].copy_from_slice(row);
        }
        self.dirty = true;
        self.queue.write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&self.u));
        let mut enc = self.device.create_command_encoder(&Default::default());
        let slot = self.timer.as_mut().and_then(|t| t.take());
        {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("air"),
                timestamp_writes: slot.and_then(|i| self.timer.as_ref().map(|t| t.compute_writes(i))),
            });
            pass.set_pipeline(&self.amb_pipeline);
            pass.set_bind_group(0, &self.binds[0], &[]);
            pass.dispatch_workgroups(1, 1, 1);
        }
        if let (Some(i), Some(t)) = (slot, &self.timer) {
            t.resolve(&mut enc, i);
        }
        self.queue.submit([enc.finish()]);
        if let (Some(i), Some(t)) = (slot, &self.timer) {
            t.read(i, "air/ambient", &self.report);
        }
        Ok(())
    }

    /// The GPU time of each pass, as the latest read: [name, ms, name, ms, ...]. Empty when the device has no timestamp-query.
    pub fn gpu_times(&self) -> Vec<JsValue> {
        let Some(t) = &self.timer else { return Vec::new() };
        t.latest.borrow().iter().flat_map(|(n, ms)| [JsValue::from_str(n), JsValue::from_f64(*ms as f64)]).collect()
    }

    /// Whether the device has a GPU timer (timestamp-query).
    pub fn has_gpu_timer(&self) -> bool {
        self.timer.is_some()
    }

    /// How many frames were skipped because the one before had not finished on the GPU.
    pub fn skipped(&self) -> u32 {
        self.skipped
    }

    /// The benchmark's cheap phase: the land march takes at most 16 steps (so its cost shows against the shading's). Off restores it.
    pub fn set_cheap_march(&mut self, on: bool) {
        self.cheap = on;
        self.hits_valid = false; // a capped march's hits are not the land's
        self.dirty = true;
    }

    /// The benchmark's stage skip, to time the stages: bit 1 draws no sky, 2 no fine relief, 4 no shading. 0 is the picture.
    pub fn set_skip(&mut self, mask: u32) {
        self.skip = mask;
        self.hits_valid = false;
        self.dirty = true;
    }

    /// The benchmark's: `force` draws even when nothing changed (so a still phase measures the cost); `full` marches every pixel
    /// from the eye, not seeded by the last frame.
    pub fn set_bench(&mut self, force: bool, full: bool) {
        self.force = force;
        self.full = full;
    }

    /// Whether a frame is still owed: something the frame reads changed, the last one was seeded and a settling full march is due,
    /// or it was forced. When false and the view is the same, the page asks for no more animation frames.
    pub fn wants_frame(&self) -> bool {
        self.dirty || !self.settled || self.force || self.drawn_view.is_none() || self.in_flight.load(Ordering::Relaxed) >= IN_FLIGHT
    }

    /// How many frames were drawn (not skipped, not idle).
    pub fn drawn(&self) -> u32 {
        self.drawn
    }

    /// Draws one frame, looking along `yaw` (0 = north, radians, to the right) and `pitch` (up), seen `fov` radians tall.
    /// `sun_bearing` and `sun_elevation` are radians.
    /// Returns false when it drew nothing: nothing had changed, or two frames were still on the GPU (it never queues a third).
    pub fn frame(&mut self, time_s: f32, yaw: f32, pitch: f32, fov: f32) -> bool {
        let view = [yaw, pitch, fov];
        let moved = self.dirty || self.drawn_view != Some(view);
        // nothing changed: draw nothing (after one full march that settles what a seeded one drew)
        if !moved && self.settled && !self.force {
            return false;
        }
        if self.in_flight.load(Ordering::Relaxed) >= IN_FLIGHT {
            self.skipped += 1;
            return false;
        }
        let seeded = self.hits_valid && !self.full && (moved || self.force || self.settled);
        let (pv, size) = (self.drawn_view.unwrap_or(view), [self.config.width as f32, self.config.height as f32]);
        let u = &mut self.u;
        u.prev = [pv[0], pv[1], (pv[2] * 0.5).tan(), size[0] / size[1]];
        u.prevk = [if seeded { 1.0 } else { 0.0 }, size[0], size[1], 0.0];
        u.look = [yaw, pitch, (fov * 0.5).tan(), self.config.width as f32 / self.config.height as f32];
        u.view = [fov / self.config.height as f32, land::SEA, land::ROCK_AT[1], land::SNOW_AT[1]];
        u.air[AIR_ROWS - 1][0] = time_s;
        u.air[AIR_ROWS - 1][2] = if self.cheap { 16.0 } else { 0.0 };
        u.air[AIR_ROWS - 1][3] = self.skip as f32;
        self.queue.write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&self.u));

        let frame = match self.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            wgpu::CurrentSurfaceTexture::Outdated | wgpu::CurrentSurfaceTexture::Timeout | wgpu::CurrentSurfaceTexture::Occluded => {
                // expected: the canvas is resizing or hidden; the next frame asks again
                self.surface.configure(&self.device, &self.config);
                self.dirty = true;
                return false;
            }
            other => {
                say(&self.report, &format!("could not get the canvas's texture: {other:?}"));
                return false;
            }
        };
        let view_tex = frame.texture.create_view(&Default::default());
        let mut enc = self.device.create_command_encoder(&Default::default());
        // the GPU timer's readback costs the CPU too: one frame in four is timed (every one when forced, as the benchmark does)
        let timed = self.force || self.drawn % 4 == 0;
        let slot = self.timer.as_mut().filter(|_| timed).and_then(|t| t.take());
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("frame"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view_tex,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                }),
                Some(wgpu::RenderPassColorAttachment {
                    view: &self.hits[1 - self.last],
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color { r: 1.0e9, g: 0.0, b: 0.0, a: 0.0 }), store: wgpu::StoreOp::Store },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &self.depth,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }),
                    stencil_ops: None,
                }),
                timestamp_writes: slot.and_then(|i| self.timer.as_ref().map(|t| t.writes(i))),
                occlusion_query_set: None,
                multiview_mask: None,
            });
            pass.set_pipeline(&self.pipeline);
            pass.set_bind_group(0, &self.binds[self.last], &[]);
            pass.draw(0..3, 0..1);
        }
        if let (Some(i), Some(t)) = (slot, &self.timer) {
            t.resolve(&mut enc, i);
        }
        self.queue.submit([enc.finish()]);
        self.queue.present(frame);
        if let (Some(i), Some(t)) = (slot, &self.timer) {
            t.read(i, "land (march, sky, shading, tail)", &self.report);
        }
        // one frame in flight: the next rAF draws nothing until this one's work is done; one over a second is named
        self.in_flight.fetch_add(1, Ordering::Relaxed);
        self.last = 1 - self.last;
        self.hits_valid = true;
        self.drawn_view = Some(view);
        self.dirty = false;
        self.settled = !seeded;
        self.drawn += 1;
        let n = self.frames.get() + 1;
        self.frames.set(n);
        let (flag, r) = (self.in_flight.clone(), self.report.clone());
        let started = js_sys::Date::now();
        self.queue.on_submitted_work_done(move || {
            flag.fetch_sub(1, Ordering::Relaxed);
            let took = js_sys::Date::now() - started;
            if took > 1000.0 {
                say(&r, &format!("bedrock: frame {n} took {took:.0} ms on the GPU (over a second)"));
            }
        });
        true
    }
}
