//! Bedrock: the land by ray. V8's land, made from Landfall's Form by scripts/bedrock-land.ts, is baked once on the GPU
//! into a height store about the fixed eye, and each pixel marches through it. wgpu on WebGPU only.
mod generated {
    pub mod land {
        include!("generated/land.rs");
    }
}
use generated::land;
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
    bind: wgpu::BindGroup,
    depth: wgpu::TextureView,
    report: js_sys::Function,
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
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor {
                label: Some("bedrock"),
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
            ],
        });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: uniforms.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: store.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: amb.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: constants.as_entire_binding() },
            ],
        });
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
                targets: &[Some(format.into())],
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
        Ok(Bedrock { device, queue, surface, config, pipeline, uniforms, u, amb_pipeline, bind, depth, report })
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
        self.queue.write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&self.u));
        let mut enc = self.device.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_compute_pass(&Default::default());
            pass.set_pipeline(&self.amb_pipeline);
            pass.set_bind_group(0, &self.bind, &[]);
            pass.dispatch_workgroups(1, 1, 1);
        }
        self.queue.submit([enc.finish()]);
        Ok(())
    }

    /// Draws one frame, looking along `yaw` (0 = north, radians, to the right) and `pitch` (up), seen `fov` radians tall.
    /// `sun_bearing` and `sun_elevation` are radians.
    pub fn frame(&mut self, time_s: f32, yaw: f32, pitch: f32, fov: f32) {
        let u = &mut self.u;
        u.look = [yaw, pitch, (fov * 0.5).tan(), self.config.width as f32 / self.config.height as f32];
        u.view = [fov / self.config.height as f32, land::SEA, land::ROCK_AT[1], land::SNOW_AT[1]];
        u.air[AIR_ROWS - 1][0] = time_s;
        self.queue.write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&self.u));

        let frame = match self.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            wgpu::CurrentSurfaceTexture::Outdated | wgpu::CurrentSurfaceTexture::Timeout | wgpu::CurrentSurfaceTexture::Occluded => {
                // expected: the canvas is resizing or hidden; the next frame asks again
                self.surface.configure(&self.device, &self.config);
                return;
            }
            other => {
                say(&self.report, &format!("could not get the canvas's texture: {other:?}"));
                return;
            }
        };
        let view_tex = frame.texture.create_view(&Default::default());
        let mut enc = self.device.create_command_encoder(&Default::default());
        {
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("frame"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view_tex,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Store },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &self.depth,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Store }),
                    stencil_ops: None,
                }),
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });
            pass.set_pipeline(&self.pipeline);
            pass.set_bind_group(0, &self.bind, &[]);
            pass.draw(0..3, 0..1);
        }
        self.queue.submit([enc.finish()]);
        self.queue.present(frame);
    }
}
