//! One fixed eye owns the compiled terrain and its directional visibility.
//! Retain unlit directions across light changes and resolve them on demand.
mod blades;
mod visibility;
use blades::Blades;
use visibility::{Visibility, TILE};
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

const BIN_COUNT: u32 = 256;
const BLOCK_RINGS: u32 = 16;
const SHADER: &str = include_str!("bedrock.wgsl");
/// Landfall's sky, translated by scripts/bedrock-sky.ts
/// the ground's tail (bands finer than a store texel), from the same Form: scripts/bedrock-land.ts
const TAIL: &str = include_str!("generated/tail.wgsl");
const SKY: &str = include_str!("generated/sky.wgsl");
const MW_BAKE: &str = include_str!("mwbake.wgsl");
/// The Milky Way's baked noise: galactic longitude by latitude (rg16float: 72 MiB), finer than the noise's finest cell (about 0.24 degrees) at three texels
const MW_W: u32 = 8192;
const MW_H: u32 = 2304;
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
    cache: [f32; 4],
    pages: [i32; 4],
    jobs: [u32; 4],
    coarse: [i32; 4],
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
    sample: Rc<Cell<u32>>,
    /// pass name -> milliseconds of the latest resolved one
    latest: Rc<RefCell<Vec<(&'static str, f32)>>>,
}

impl Timer {
    fn new(device: &wgpu::Device, queue: &wgpu::Queue) -> Timer {
        let slots = (0..SLOTS)
            .map(|_| Slot {
                queries: device.create_query_set(&wgpu::QuerySetDescriptor {
                    label: Some("timer"),
                    ty: wgpu::QueryType::Timestamp,
                    count: 2,
                }),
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
        Timer {
            slots,
            next: 0,
            sample: Rc::new(Cell::new(0)),
            period_ns: queue.get_timestamp_period(),
            latest: Rc::new(RefCell::new(Vec::new())),
        }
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

    fn begin(&self, i: usize) -> wgpu::ComputePassTimestampWrites<'_> {
        wgpu::ComputePassTimestampWrites {
            query_set: &self.slots[i].queries,
            beginning_of_pass_write_index: Some(0),
            end_of_pass_write_index: None,
        }
    }

    /// The pass's timestamp writes: the start unless an earlier pass of the frame began it; the end when `last`. None when neither.
    fn writes(
        &self,
        i: usize,
        started: bool,
        last: bool,
    ) -> Option<wgpu::RenderPassTimestampWrites<'_>> {
        let (begin, end) = (!started, last);
        (begin || end).then(|| wgpu::RenderPassTimestampWrites {
            query_set: &self.slots[i].queries,
            beginning_of_pass_write_index: begin.then_some(0),
            end_of_pass_write_index: end.then_some(1),
        })
    }

    fn resolve(&self, enc: &mut wgpu::CommandEncoder, i: usize) {
        let s = &self.slots[i];
        enc.resolve_query_set(&s.queries, 0..2, &s.resolve, 0);
        enc.copy_buffer_to_buffer(&s.resolve, 0, &s.read, 0, 16);
    }

    /// After the submit: map the readback buffer; when it arrives (a frame or more later) the pass's time is stored under `name`.
    fn read(&self, i: usize, name: &'static str, report: &js_sys::Function) {
        let s = &self.slots[i];
        s.busy.set(true);
        let sample = self.sample.clone();
        let (busy, read, latest, period, r) = (
            s.busy.clone(),
            s.read.clone(),
            self.latest.clone(),
            self.period_ns,
            report.clone(),
        );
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
                    sample.set(sample.get().wrapping_add(1));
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
    ambient_pending: bool,
    visibility: Visibility,
    tile_list: wgpu::Buffer,
    cache_pipeline: wgpu::ComputePipeline,
    surface_pipeline: wgpu::ComputePipeline,
    panorama_layout: wgpu::BindGroupLayout,
    panorama: wgpu::BindGroup,
    report: js_sys::Function,
    timer: Option<Timer>,
    /// Count submitted frames until the GPU completes them.
    in_flight: Arc<AtomicU32>,
    bind: wgpu::BindGroup,
    /// the near grass (none when the scene has no grass stand) and its depth buffer, made for the canvas's size
    blades: Option<Blades>,
    depth: Option<(u32, u32, wgpu::TextureView)>,
    /// when the page opened, ms: the wind's clock
    wind_start: f64,
    resolved_write: wgpu::BindGroup,
    resolved_read: wgpu::BindGroup,
    /// the view and pixels of the last drawn frame, none until one is drawn
    drawn_view: Option<[f32; 3]>,
    /// something the frame reads (the air, the size, the benchmark mode) changed since the last drawn frame
    dirty: bool,
    force: bool,
    measure: bool,
    drawn: u32,
    frames: Rc<Cell<u32>>,
    skipped: u32,
    /// Diagnostic flags and forced cache modes from scene.ts. Zero selects automatically.
    skip: u32,
}

fn say(report: &js_sys::Function, msg: &str) {
    web_sys::console::error_1(&JsValue::from_str(msg));
    if let Err(e) = report.call1(&JsValue::NULL, &JsValue::from_str(msg)) {
        web_sys::console::error_2(
            &JsValue::from_str("the page's message function failed:"),
            &e,
        );
    }
}

// Keep just a placeholder during ordinary use. Only the panorama benchmark pays
// for an equirectangular test pattern with distinct texels across both axes.
fn panorama(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    layout: &wgpu::BindGroupLayout,
    benchmark: bool,
) -> wgpu::BindGroup {
    use wgpu::util::DeviceExt;
    let (width, height) = if benchmark { (2048, 1024) } else { (1, 1) };
    let data: Vec<u8> = (0..height)
        .flat_map(|y| {
            (0..width).flat_map(move |x| [(x >> 3) as u8, (y >> 2) as u8, (x ^ y) as u8, 255])
        })
        .collect();
    let texture = device.create_texture_with_data(
        queue,
        &wgpu::TextureDescriptor {
            label: Some("panorama benchmark"),
            size: wgpu::Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
            texture_binding_view_dimension: None,
        },
        wgpu::util::TextureDataOrder::LayerMajor,
        &data,
    );
    let view = texture.create_view(&Default::default());
    device.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some("panorama"),
        layout,
        entries: &[wgpu::BindGroupEntry {
            binding: 0,
            resource: wgpu::BindingResource::TextureView(&view),
        }],
    })
}

fn v4(c: [f32; 3], w: f32) -> [f32; 4] {
    [c[0], c[1], c[2], w]
}

#[wasm_bindgen]
impl Bedrock {
    /// Starts WebGPU on the canvas and bakes the land. `report` is called with every message that should be shown on the page.
    pub async fn create(
        canvas: web_sys::HtmlCanvasElement,
        report: js_sys::Function,
    ) -> Result<Bedrock, JsValue> {
        let (w, h) = (canvas.width().max(1), canvas.height().max(1));
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends: wgpu::Backends::BROWSER_WEBGPU,
            ..wgpu::InstanceDescriptor::new_without_display_handle()
        });
        let surface = instance
            .create_surface(wgpu::SurfaceTarget::Canvas(canvas))
            .map_err(|e| {
                JsValue::from_str(&format!("could not make a surface on the canvas: {e}"))
            })?;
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
                required_features: if timed {
                    wgpu::Features::TIMESTAMP_QUERY
                } else {
                    wgpu::Features::empty()
                },
                required_limits: wgpu::Limits::default().using_resolution(adapter.limits()),
                ..Default::default()
            })
            .await
            .map_err(|e| JsValue::from_str(&format!("no WebGPU device: {e}")))?;
        let r = report.clone();
        device.on_uncaptured_error(std::sync::Arc::new(move |e| {
            say(&r, &format!("WebGPU error: {e}"))
        }));
        let r = report.clone();
        device.set_device_lost_callback(move |reason, msg| {
            say(&r, &format!("WebGPU device lost ({reason:?}): {msg}"))
        });

        let caps = surface.get_capabilities(&adapter);
        let format = caps
            .formats
            .iter()
            .copied()
            .find(|f| *f == f.add_srgb_suffix())
            .unwrap_or(caps.formats[0]);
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

        // Keep only the last grid. Intermediate Form fields die with the bake.
        let (constants, store) = Self::bake(&device, &queue, &report).await;

        let consts = format!(
            "const R0: f32 = {:?};\nconst DU: f32 = {:?};\nconst NU: i32 = {};\nconst NT: i32 = {};\nconst STORE: u32 = 0u;\nconst TILE: u32 = {TILE}u;\nconst BIN_COUNT: u32 = {BIN_COUNT}u;\nconst BLOCK_RINGS: u32 = {BLOCK_RINGS}u;\nconst SEA: f32 = {:?};\n",
            land::R0, land::DU, land::NU, land::NT, land::SEA
        ) + &Self::stand_consts() + &blades::wgsl_consts();
        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("bedrock"),
            source: wgpu::ShaderSource::Wgsl(
                SHADER
                    .replace("//CONSTS", &consts)
                    .replace("//SKY", SKY)
                    .replace("//TAIL", TAIL)
                    .into(),
            ),
        });
        let mw_view = Self::bake_milky_way(&device, &queue, &report)
            .await
            .create_view(&Default::default());
        let mw_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("milky way"),
            address_mode_u: wgpu::AddressMode::Repeat, // longitude wraps
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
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
            // the blades' vertex stage reads the frame block and the store (bindings 0 and 1)
            visibility: if binding <= 1 {
                wgpu::ShaderStages::FRAGMENT
                    | wgpu::ShaderStages::COMPUTE
                    | wgpu::ShaderStages::VERTEX
            } else {
                wgpu::ShaderStages::FRAGMENT | wgpu::ShaderStages::COMPUTE
            },
            ty,
            count: None,
        };
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[
                entry(
                    0,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    1,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    2,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    3,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    5,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    6,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    7,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    9,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: false },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    8,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Storage { read_only: true },
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                ),
                entry(
                    10,
                    wgpu::BindingType::Texture {
                        sample_type: wgpu::TextureSampleType::Float { filterable: true },
                        view_dimension: wgpu::TextureViewDimension::D2,
                        multisampled: false,
                    },
                ),
                entry(
                    11,
                    wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
                ),
            ],
        });
        // the horizon table (see mx_main): a float a ring a column
        let mx = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("horizon"),
            size: land::NT as u64 * land::NU as u64 * 4,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let inverse = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("inverse horizon and block bounds"),
            size: u64::from(land::NT) * u64::from(BIN_COUNT + land::NU.div_ceil(BLOCK_RINGS)) * 4,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        // Read back one conservative land elevation per polar column at bake time.
        let crest = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("land horizon"),
            size: u64::from(land::NT) * 4,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        let read = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("land horizon readback"),
            size: crest.size(),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        let mut visibility = Visibility::default();
        let appearance = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("directional responses"),
            size: u64::from(visibility.response_bytes()),
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let tile_list = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("visible directory and missing tiles"),
            size: visibility::LIST_BYTES,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: uniforms.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: store.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: amb.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 3,
                    resource: constants.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 5,
                    resource: mx.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 6,
                    resource: inverse.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 7,
                    resource: appearance.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 9,
                    resource: crest.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 8,
                    resource: tile_list.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 10,
                    resource: wgpu::BindingResource::TextureView(&mw_view),
                },
                wgpu::BindGroupEntry {
                    binding: 11,
                    resource: wgpu::BindingResource::Sampler(&mw_sampler),
                },
            ],
        });
        let atlas = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("resolved color atlas"),
            texture_binding_view_dimension: None,
            size: wgpu::Extent3d {
                width: visibility::ATLAS_COLUMNS * (TILE + 1),
                height: visibility::ATLAS_ROWS * (TILE + 1),
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::STORAGE_BINDING,
            view_formats: &[],
        });
        let atlas_view = atlas.create_view(&Default::default());
        let atlas_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let write_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("write resolved color"),
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 1,
                visibility: wgpu::ShaderStages::COMPUTE,
                ty: wgpu::BindingType::StorageTexture {
                    access: wgpu::StorageTextureAccess::WriteOnly,
                    format: wgpu::TextureFormat::Rgba8Unorm,
                    view_dimension: wgpu::TextureViewDimension::D2,
                },
                count: None,
            }],
        });
        let resolved_write = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("write resolved color"),
            layout: &write_layout,
            entries: &[wgpu::BindGroupEntry {
                binding: 1,
                resource: wgpu::BindingResource::TextureView(&atlas_view),
            }],
        });
        let read_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("read resolved color"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Texture {
                        sample_type: wgpu::TextureSampleType::Float { filterable: true },
                        view_dimension: wgpu::TextureViewDimension::D2,
                        multisampled: false,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
                    count: None,
                },
            ],
        });
        let resolved_read = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("read resolved color"),
            layout: &read_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(&atlas_view),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::Sampler(&atlas_sampler),
                },
            ],
        });
        let panorama_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("panorama benchmark"),
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Texture {
                    sample_type: wgpu::TextureSampleType::Float { filterable: false },
                    view_dimension: wgpu::TextureViewDimension::D2,
                    multisampled: false,
                },
                count: None,
            }],
        });
        let panorama = panorama(&device, &queue, &panorama_layout, false);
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
        let cache_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("cache lit terrain"),
            bind_group_layouts: &[Some(&layout), Some(&write_layout)],
            immediate_size: 0,
        });
        let cache_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("cache lit terrain"),
            layout: Some(&cache_layout),
            module: &module,
            entry_point: Some("cache_main"),
            compilation_options: Default::default(),
            cache: None,
        });
        let surface_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("cache unlit surfaces"),
            layout: Some(&pl),
            module: &module,
            entry_point: Some("surface_main"),
            compilation_options: Default::default(),
            cache: None,
        });
        let wind_u = blades::wind_buffer(&device);
        let composition = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("directional composition"),
            bind_group_layouts: &[Some(&layout), Some(&panorama_layout), Some(&read_layout)],
            immediate_size: 0,
        });
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("land"),
            layout: Some(&composition),
            vertex: wgpu::VertexState {
                module: &module,
                entry_point: Some("vs"),
                compilation_options: Default::default(),
                buffers: &[],
            },
            fragment: Some(wgpu::FragmentState {
                module: &module,
                entry_point: Some("fs"),
                compilation_options: Default::default(),
                targets: &[Some(format.into())],
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            multiview_mask: None,
            cache: None,
        });
        // the near grass, baked once with the land (the eye never moves)
        let blades = if land::STAND_TONES.is_empty() {
            None
        } else {
            if land::STAND_TONES.len() > 1 {
                say(&report, &format!("bedrock: the scene has {} grass stands; the blades are drawn for the first only", land::STAND_TONES.len()));
            }
            // the bake reads the sea's level from the frame block, which no frame has written yet
            let mut at_bake: Uniforms = bytemuck::Zeroable::zeroed();
            at_bake.view = [0.0, land::SEA, land::ROCK_AT[1], land::SNOW_AT[1]];
            queue.write_buffer(&uniforms, 0, bytemuck::bytes_of(&at_bake));
            Some(
                Blades::make(
                    &device, &queue, &report, &module, &layout, &uniforms, &store, &wind_u, format,
                )
                .await?,
            )
        };
        // the horizon table, made once: the land is baked once
        let mx_pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("horizon"),
            layout: Some(&pl),
            module: &module,
            entry_point: Some("mx_main"),
            compilation_options: Default::default(),
            cache: None,
        });
        {
            let mut enc = device.create_command_encoder(&Default::default());
            {
                let mut pass = enc.begin_compute_pass(&Default::default());
                pass.set_pipeline(&mx_pipeline);
                pass.set_bind_group(0, &bind, &[]);
                pass.dispatch_workgroups(land::NT.div_ceil(64), 1, 1);
            }
            enc.copy_buffer_to_buffer(&crest, 0, &read, 0, crest.size());
            queue.submit([enc.finish()]);
        }
        let done = js_sys::Promise::new(&mut |resolve, reject| {
            let r = report.clone();
            read.slice(..)
                .map_async(wgpu::MapMode::Read, move |result| {
                    let sent = match result {
                        Ok(()) => resolve.call0(&JsValue::NULL),
                        Err(e) => reject.call1(
                            &JsValue::NULL,
                            &JsValue::from_str(&format!("mapping land horizon: {e}")),
                        ),
                    };
                    if let Err(e) = sent {
                        say(&r, &format!("delivering land horizon: {e:?}"));
                    }
                });
        });
        wasm_bindgen_futures::JsFuture::from(done).await?;
        {
            let data = read
                .slice(..)
                .get_mapped_range()
                .map_err(|e| JsValue::from_str(&format!("reading land horizon: {e}")))?;
            visibility.set_horizon(bytemuck::cast_slice(&data));
        }
        read.unmap();
        let mut u: Uniforms = bytemuck::Zeroable::zeroed();
        // The land's constants in `view` (sea level, softness) are set before the coarse level is made
        // from them; a frame sets only the pixel width. With a zero sea level the low ground was sea.
        u.view = [0.0, land::SEA, land::ROCK_AT[1], land::SNOW_AT[1]];
        u.base = v4(land::BASE, 0.0);
        u.rock = v4(land::ROCK, land::ROCK_AT[0]);
        u.snow = v4(land::SNOW, land::SNOW_AT[0]);
        let timer = if timed {
            Some(Timer::new(&device, &queue))
        } else {
            None
        };
        let mut bedrock = Bedrock {
            device,
            queue,
            surface,
            config,
            pipeline,
            uniforms,
            u,
            amb_pipeline,
            bind,
            blades,
            depth: None,
            wind_start: js_sys::Date::now(),
            resolved_write,
            resolved_read,
            drawn_view: None,
            dirty: true,
            force: false,
            measure: false,
            drawn: 0,
            ambient_pending: true,
            visibility,
            tile_list,
            cache_pipeline,
            surface_pipeline,
            panorama_layout,
            panorama,
            report,
            timer,
            in_flight: Arc::new(AtomicU32::new(0)),
            frames: Rc::new(Cell::new(0)),
            skipped: 0,
            skip: 0,
        };
        // the coarse level depends only on the land: made here, while loading, and kept until a new bake
        bedrock.build_coarse();
        Ok(bedrock)
    }

    /// Runs each stage of the land's bake in order (the passes, the courses' levels, the store), one submit each.
    /// Draws the Milky Way's noise once into its texture and waits for it, so a failure names itself here.
    async fn bake_milky_way(
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        report: &js_sys::Function,
    ) -> wgpu::Texture {
        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("milky way"),
            texture_binding_view_dimension: None,
            size: wgpu::Extent3d {
                width: MW_W,
                height: MW_H,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rg16Float,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::RENDER_ATTACHMENT,
            view_formats: &[],
        });
        let dims = format!("const MW_W: u32 = {MW_W}u;\nconst MW_H: u32 = {MW_H}u;\n");
        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("milky way bake"),
            source: wgpu::ShaderSource::Wgsl(
                MW_BAKE
                    .replace("//SKY", SKY)
                    .replace("//DIMS", &dims)
                    .into(),
            ),
        });
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("milky way bake"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &module,
                entry_point: Some("vs"),
                compilation_options: Default::default(),
                buffers: &[],
            },
            fragment: Some(wgpu::FragmentState {
                module: &module,
                entry_point: Some("fs"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::TextureFormat::Rg16Float.into())],
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            multiview_mask: None,
            cache: None,
        });
        let view = texture.create_view(&Default::default());
        let mut enc = device.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("milky way bake"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: None,
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });
            pass.set_pipeline(&pipeline);
            pass.draw(0..3, 0..1);
        }
        queue.submit([enc.finish()]);
        let r = report.clone();
        let done = js_sys::Promise::new(&mut |resolve, _| {
            let r = r.clone();
            queue.on_submitted_work_done(move || {
                if let Err(e) = resolve.call0(&JsValue::NULL) {
                    say(
                        &r,
                        &format!(
                            "bedrock: could not tell that the Milky Way's bake finished: {e:?}"
                        ),
                    );
                }
            });
        });
        if let Err(e) = wasm_bindgen_futures::JsFuture::from(done).await {
            say(
                report,
                &format!("bedrock: the Milky Way's bake failed: {e:?}"),
            );
        }
        texture
    }

    /// The grass stands' tones as WGSL constants (a dummy one when the scene has none, as an array cannot be empty).
    fn stand_consts() -> String {
        let tones: Vec<String> = land::STAND_TONES
            .iter()
            .map(|c| format!("vec3<f32>({:?}, {:?}, {:?})", c[0], c[1], c[2]))
            .collect();
        let list = if tones.is_empty() {
            "vec3<f32>(0.0)".to_string()
        } else {
            tones.join(", ")
        };
        format!(
            "const STANDS: u32 = {}u;\nconst STAND_TONES = array<vec3<f32>, {}>({list});\n",
            tones.len(),
            tones.len().max(1)
        )
    }

    async fn bake(
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        report: &js_sys::Function,
    ) -> (wgpu::Buffer, wgpu::Buffer) {
        let store = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("Form intermediate fields"),
            size: land::BUFFER_FLOATS * 4,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        let grid = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("terrain"),
            // the height grid, then one block of packed shares per grass stand (stands.bin, scripts/bedrock-land.ts)
            size: u64::from(land::NT) * u64::from(land::NU + 1) * 4
                + land::STAND_SHARES.len() as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let block = u64::from(land::NT) * u64::from(land::NU + 1) * 4;
        if !land::STAND_SHARES.is_empty() {
            queue.write_buffer(&grid, block, land::STAND_SHARES);
        }
        use wgpu::util::DeviceExt;
        let constants = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("constants"),
            contents: land::CONSTANTS,
            usage: wgpu::BufferUsages::STORAGE,
        });
        let entry = |binding, read_only| wgpu::BindGroupLayoutEntry {
            binding,
            visibility: wgpu::ShaderStages::COMPUTE,
            ty: wgpu::BindingType::Buffer {
                ty: wgpu::BufferBindingType::Storage { read_only },
                has_dynamic_offset: false,
                min_binding_size: None,
            },
            count: None,
        };
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[entry(0, true), entry(1, false)],
        });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: constants.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: store.as_entire_binding(),
                },
            ],
        });
        let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: None,
            bind_group_layouts: &[Some(&layout)],
            immediate_size: 0,
        });
        for (index, stage) in land::STAGES.iter().enumerate() {
            let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some(stage.name),
                source: wgpu::ShaderSource::Wgsl(stage.wgsl.into()),
            });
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
            if index + 1 == land::STAGES.len() {
                enc.copy_buffer_to_buffer(
                    &store,
                    u64::from(land::STORE_OFFSET) * 4,
                    &grid,
                    0,
                    block,
                );
            }
            queue.submit([enc.finish()]);
            // wait for the stage, so the browser's watchdog sees short jobs, and a failure names its stage
            let r = report.clone();
            let done = js_sys::Promise::new(&mut |resolve, _| {
                let r = r.clone();
                queue.on_submitted_work_done(move || {
                    if let Err(e) = resolve.call0(&JsValue::NULL) {
                        say(
                            &r,
                            &format!("bedrock: could not tell that a bake stage finished: {e:?}"),
                        );
                    }
                });
            });
            if let Err(e) = wasm_bindgen_futures::JsFuture::from(done).await {
                say(
                    report,
                    &format!("bedrock: stage {} failed: {e:?}", stage.name),
                );
            }
        }
        (constants, grid)
    }

    /// The canvas changed size, in device pixels.
    pub fn resize(&mut self, w: u32, h: u32) {
        self.config.width = w.max(1);
        self.config.height = h.max(1);
        self.surface.configure(&self.device, &self.config);
        self.dirty = true;
    }

    /// The air's numbers (src/bedrock/air.ts): the light's direction first, then `AIR_ROWS` rows of four. Remakes the ambient light.
    pub fn set_air(&mut self, sun: &[f32], rows: &[f32]) -> Result<(), JsValue> {
        if sun.len() != 4 || rows.len() != AIR_ROWS * 4 {
            return Err(JsValue::from_str(&format!(
                "set_air: wanted 4 and {} numbers, got {} and {}",
                AIR_ROWS * 4,
                sun.len(),
                rows.len()
            )));
        }
        // The final row is frame state. Multiple edits before a frame collapse
        // into one ambient evaluation, inside the same in-flight limit as drawing.
        if self.u.sun != sun
            || self.u.air[..AIR_ROWS - 1].as_flattened() != &rows[..(AIR_ROWS - 1) * 4]
        {
            self.u.sun.copy_from_slice(sun);
            for (dst, src) in self.u.air[..AIR_ROWS - 1]
                .iter_mut()
                .zip(rows.chunks_exact(4))
            {
                dst.copy_from_slice(src);
            }
            self.visibility.relight();
            self.ambient_pending = true;
            self.dirty = true;
        }
        Ok(())
    }

    /// The GPU time of each pass, as the latest read: [name, ms, name, ms, ...]. Empty when the device has no timestamp-query.
    pub fn gpu_times(&self) -> Vec<JsValue> {
        let Some(t) = &self.timer else {
            return Vec::new();
        };
        t.latest
            .borrow()
            .iter()
            .flat_map(|(n, ms)| [JsValue::from_str(n), JsValue::from_f64(*ms as f64)])
            .collect()
    }

    /// Whether the device has a GPU timer (timestamp-query).
    pub fn has_gpu_timer(&self) -> bool {
        self.timer.is_some()
    }

    /// Number of newly evaluated tiles across submitted frames.
    pub fn response_tiles(&self) -> u32 {
        self.visibility.filled
    }

    pub fn resolved_tiles(&self) -> u32 {
        self.visibility.builds
    }

    pub fn cache_stats(&self) -> Vec<u32> {
        self.visibility.stats()
    }

    pub fn clear_cache(&mut self) {
        self.visibility.clear();
        self.dirty = true;
    }

    pub fn gpu_sample(&self) -> u32 {
        self.timer.as_ref().map_or(0, |t| t.sample.get())
    }

    pub fn cache_bytes(&self) -> u32 {
        visibility::BYTES
    }

    /// How many frames were skipped because the one before had not finished on the GPU.
    pub fn skipped(&self) -> u32 {
        self.skipped
    }

    /// The benchmark's stage skip, to time the stages: bit 1 draws no sky, 2 no fine relief, 4 no shading. 0 is the picture.
    pub fn set_skip(&mut self, mask: u32) {
        if (self.skip ^ mask) & 32 != 0 {
            self.panorama = panorama(
                &self.device,
                &self.queue,
                &self.panorama_layout,
                mask & 32 != 0,
            );
        }
        let changed = self.skip ^ mask;
        if changed & 2 != 0 {
            self.visibility.clear();
        } else if changed & (1 | 1024 | 2048 | 4096) != 0 {
            self.visibility.relight();
        }
        self.skip = mask;
        self.dirty = true;
    }

    /// The benchmark's: `force` draws even when nothing changed (so a still phase measures the cost).
    pub fn set_bench(&mut self, force: bool, measure: bool) {
        self.measure = measure;
        self.force = force;
    }

    /// A skipped view stays pending until submitted.
    pub fn wants_frame(&self) -> bool {
        self.dirty || self.force || self.drawn_view.is_none() || self.blades.is_some()
    }

    /// How many grass blades were listed at the last listing (0: no grass, or not yet read back).
    pub fn blade_count(&self) -> u32 {
        self.blades.as_ref().map_or(0, |b| b.listed.get())
    }

    /// How many frames were drawn (not skipped, not idle).
    pub fn drawn(&self) -> u32 {
        self.drawn
    }

    /// Makes the resident coarse level, once: the whole turn at COARSE tiles, from the lowest row to the top of the land.
    /// It holds responses, so it outlives every change of light and of view.
    fn build_coarse(&mut self) {
        let list = self.visibility.coarse_list();
        let wanted = self.visibility.coarse_wanted;
        if wanted as usize * visibility::COARSE as usize > list.len() {
            say(&self.report, &format!("bedrock: the land reaches {wanted} coarse rows but only {} are kept; higher ground draws as sky at a distance", list.len() / visibility::COARSE as usize));
        }
        let samples = (visibility::COARSE as u32 * TILE) as f32;
        self.u.cache = [samples / std::f32::consts::TAU, samples, 2.0, 0.0];
        self.u.jobs = [0; 4];
        self.queue
            .write_buffer(&self.tile_list, 0, bytemuck::cast_slice(&list));
        self.queue
            .write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&self.u));
        let mut enc = self.device.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("coarse level"),
                timestamp_writes: None,
            });
            pass.set_bind_group(0, &self.bind, &[]);
            pass.set_pipeline(&self.surface_pipeline);
            let groups = (TILE + 1).div_ceil(8);
            pass.dispatch_workgroups(groups, groups, list.len() as u32);
        }
        self.queue.submit([enc.finish()]);
    }

    /// Draws one frame, looking along `yaw` (0 = north, radians, to the right) and `pitch` (up), seen `fov` radians tall.
    /// Returns false when it drew nothing: nothing had changed, or two frames were still on the GPU (it never queues a third).
    pub fn frame(&mut self, time_s: f32, yaw: f32, pitch: f32, fov: f32) -> bool {
        let view = [yaw, pitch, fov];
        let moved = self.dirty || self.drawn_view != Some(view);
        // nothing changed: draw nothing
        // grass moves in the wind: a scene with a stand draws every frame
        if !moved && !self.force && self.blades.is_none() {
            return false;
        }
        if self.in_flight.load(Ordering::Relaxed) >= IN_FLIGHT {
            self.dirty = true;
            self.skipped += 1;
            return false;
        }
        let u = &mut self.u;
        u.look = [
            yaw,
            pitch,
            (fov * 0.5).tan(),
            self.config.width as f32 / self.config.height as f32,
        ];
        u.view = [
            2.0 * u.look[2] / self.config.height as f32,
            land::SEA,
            land::ROCK_AT[1],
            land::SNOW_AT[1],
        ];
        u.air[AIR_ROWS - 1][0] = time_s;
        u.air[AIR_ROWS - 1][3] = self.skip as f32;

        let frame = match self.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t)
            | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            wgpu::CurrentSurfaceTexture::Outdated
            | wgpu::CurrentSurfaceTexture::Timeout
            | wgpu::CurrentSurfaceTexture::Occluded => {
                // expected: the canvas is resizing or hidden; the next frame asks again
                self.surface.configure(&self.device, &self.config);
                self.dirty = true;
                return false;
            }
            other => {
                say(
                    &self.report,
                    &format!("could not get the canvas's texture: {other:?}"),
                );
                return false;
            }
        };
        let u = &mut self.u;
        let changing = self.ambient_pending && self.drawn_view.is_some();
        u.cache = self
            .visibility
            .request(u.look, u.view[0], self.skip, changing);
        u.pages = self.visibility.pages;
        u.jobs = self.visibility.jobs;
        u.coarse = self.visibility.coarse();
        if !self.visibility.list.is_empty() {
            self.queue.write_buffer(
                &self.tile_list,
                0,
                bytemuck::cast_slice(&self.visibility.list),
            );
        }
        self.queue
            .write_buffer(&self.uniforms, 0, bytemuck::bytes_of(u));
        let view_tex = frame.texture.create_view(&Default::default());
        let mut enc = self.device.create_command_encoder(&Default::default());

        // Start the clock at the first pass, including light invalidation and cache fills.
        let timed = self.measure || self.drawn % 4 == 0;
        let slot = self.timer.as_mut().filter(|_| timed).and_then(|t| t.take());
        let timer = slot.and_then(|i| self.timer.as_ref().map(|t| (t, i)));
        let air = self.ambient_pending;
        let [_, _, responses, colors] = u.jobs;
        let filling = responses + colors > 0;
        if air {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("air"),
                timestamp_writes: timer.map(|(t, i)| t.begin(i)),
            });
            pass.set_pipeline(&self.amb_pipeline);
            pass.set_bind_group(0, &self.bind, &[]);
            pass.dispatch_workgroups(1, 1, 1);
            self.ambient_pending = false;
        }
        if filling {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("evaluate appearance"),
                timestamp_writes: timer.filter(|_| !air).map(|(t, i)| t.begin(i)),
            });
            pass.set_bind_group(0, &self.bind, &[]);
            let groups = (TILE + 1).div_ceil(8);
            if responses > 0 {
                pass.set_pipeline(&self.surface_pipeline);
                pass.dispatch_workgroups(groups, groups, responses);
            }
            if colors > 0 {
                pass.set_pipeline(&self.cache_pipeline);
                pass.set_bind_group(1, &self.resolved_write, &[]);
                pass.dispatch_workgroups(groups, groups, colors);
            }
        }
        let has_blades = self.blades.is_some();
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("frame"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view_tex,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::BLACK),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: None,
                timestamp_writes: timer.and_then(|(t, i)| t.writes(i, air || filling, !has_blades)),
                occlusion_query_set: None,
                multiview_mask: None,
            });
            pass.set_pipeline(&self.pipeline);
            pass.set_bind_group(0, &self.bind, &[]);
            pass.set_bind_group(1, &self.panorama, &[]);
            pass.set_bind_group(2, &self.resolved_read, &[]);
            pass.draw(0..3, 0..1);
        }
        if let Some(blades) = &self.blades {
            let (w, h) = (self.config.width, self.config.height);
            if !matches!(&self.depth, Some((dw, dh, _)) if *dw == w && *dh == h) {
                let tex = self.device.create_texture(&wgpu::TextureDescriptor {
                    label: Some("blade depth"),
                    texture_binding_view_dimension: None,
                    size: wgpu::Extent3d {
                        width: w,
                        height: h,
                        depth_or_array_layers: 1,
                    },
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format: wgpu::TextureFormat::Depth32Float,
                    usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
                    view_formats: &[],
                });
                self.depth = Some((w, h, tex.create_view(&Default::default())));
            }
            let Some((_, _, depth)) = &self.depth else {
                say(
                    &self.report,
                    "bedrock: the blades' depth buffer was not made",
                );
                return false;
            };
            blades.set_time(
                &self.queue,
                (js_sys::Date::now() - self.wind_start) / 1000.0,
            );
            blades.update(self.u.view[0], view[0], view[1], view[2], self.u.look[3]);
            blades.prepare(&mut enc);
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("blades"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view_tex,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Load,
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: depth,
                    depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(1.0),
                        store: wgpu::StoreOp::Discard,
                    }),
                    stencil_ops: None,
                }),
                timestamp_writes: timer.and_then(|(t, i)| t.writes(i, true, true)),
                occlusion_query_set: None,
                multiview_mask: None,
            });
            blades.draw(
                &mut pass,
                &self.bind,
                view[0],
                view[1],
                view[2],
                self.u.look[3],
            );
        }
        if let (Some(i), Some(t)) = (slot, &self.timer) {
            t.resolve(&mut enc, i);
        }
        self.queue.submit([enc.finish()]);
        if let Some(blades) = &self.blades {
            blades.after_submit();
        }
        self.queue.present(frame);
        if let (Some(i), Some(t)) = (slot, &self.timer) {
            t.read(i, "land and sky", &self.report);
        }
        // Completion releases one of the two frame slots.
        self.in_flight.fetch_add(1, Ordering::Relaxed);
        self.drawn_view = Some(view);
        // pages past the budget were drawn from the coarse level: ask again next frame
        self.dirty = self.visibility.incomplete;
        self.drawn += 1;
        let n = self.frames.get() + 1;
        self.frames.set(n);
        let (flag, r) = (self.in_flight.clone(), self.report.clone());
        let started = js_sys::Date::now();
        let (budget, units) = (self.visibility.budget.clone(), self.visibility.units);
        self.queue.on_submitted_work_done(move || {
            flag.fetch_sub(1, Ordering::Relaxed);
            let took = js_sys::Date::now() - started;
            budget.feedback(took, units);
            if took > 1000.0 {
                say(&r, &format!("bedrock: frame {n} took {took:.0} ms from submission to completion (over a second)"));
            }
        });
        true
    }
}
