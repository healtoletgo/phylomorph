//! Bedrock: one grassy hill under a sky, rocks on it, sun and haze. wgpu on WebGPU only.
mod world;

use glam::{Mat4, Vec3};
use wasm_bindgen::prelude::*;
use wgpu::util::DeviceExt;
use world::Vertex;

const SAMPLES: u32 = 4;
const SHADER: &str = include_str!("bedrock.wgsl");

#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
struct Uniforms {
    view_proj: [[f32; 4]; 4],
    inv_view_proj: [[f32; 4]; 4],
    eye: [f32; 4],
    sun: [f32; 4],
}

#[wasm_bindgen]
pub struct Bedrock {
    device: wgpu::Device,
    queue: wgpu::Queue,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    sky: wgpu::RenderPipeline,
    solid: wgpu::RenderPipeline,
    uniforms: wgpu::Buffer,
    bind: wgpu::BindGroup,
    land: (wgpu::Buffer, wgpu::Buffer, u32),
    rocks: (wgpu::Buffer, u32),
    color: wgpu::TextureView,
    depth: wgpu::TextureView,
    eye: Vec3,
    report: js_sys::Function,
}

fn say(report: &js_sys::Function, msg: &str) {
    web_sys::console::error_1(&JsValue::from_str(msg));
    if let Err(e) = report.call1(&JsValue::NULL, &JsValue::from_str(msg)) {
        web_sys::console::error_2(&JsValue::from_str("the page's message function failed:"), &e);
    }
}

fn targets(device: &wgpu::Device, w: u32, h: u32, format: wgpu::TextureFormat) -> (wgpu::TextureView, wgpu::TextureView) {
    let make = |format, label| {
        device
            .create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
                mip_level_count: 1,
                sample_count: SAMPLES,
                dimension: wgpu::TextureDimension::D2,
                format,
                usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
                view_formats: &[],
                texture_binding_view_dimension: None,
            })
            .create_view(&Default::default())
    };
    (make(format, "color"), make(wgpu::TextureFormat::Depth32Float, "depth"))
}

#[wasm_bindgen]
impl Bedrock {
    /// Starts WebGPU on the canvas. `report` is called with every message that should be shown on the page.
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

        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("bedrock"),
            source: wgpu::ShaderSource::Wgsl(SHADER.into()),
        });
        let uniforms = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("uniforms"),
            size: std::mem::size_of::<Uniforms>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: None,
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::VERTEX | wgpu::ShaderStages::FRAGMENT,
                ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None },
                count: None,
            }],
        });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &layout,
            entries: &[wgpu::BindGroupEntry { binding: 0, resource: uniforms.as_entire_binding() }],
        });
        let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: None,
            bind_group_layouts: &[Some(&layout)],
            immediate_size: 0,
        });
        let attrs = wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x3];
        let vbuf = wgpu::VertexBufferLayout {
            array_stride: std::mem::size_of::<Vertex>() as u64,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &attrs,
        };
        let pipeline = |label: &str, vs: &str, fs: &str, buffers: &[Option<wgpu::VertexBufferLayout>], depth_write: bool| {
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(label),
                layout: Some(&pl),
                vertex: wgpu::VertexState {
                    module: &module,
                    entry_point: Some(vs),
                    compilation_options: Default::default(),
                    buffers,
                },
                fragment: Some(wgpu::FragmentState {
                    module: &module,
                    entry_point: Some(fs),
                    compilation_options: Default::default(),
                    targets: &[Some(format.into())],
                }),
                primitive: wgpu::PrimitiveState::default(),
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: wgpu::TextureFormat::Depth32Float,
                    depth_write_enabled: Some(depth_write),
                    depth_compare: Some(wgpu::CompareFunction::LessEqual),
                    stencil: Default::default(),
                    bias: Default::default(),
                }),
                multisample: wgpu::MultisampleState { count: SAMPLES, mask: !0, alpha_to_coverage_enabled: false },
                multiview_mask: None,
                cache: None,
            })
        };
        let sky = pipeline("sky", "sky_vs", "sky_fs", &[], false);
        let solid = pipeline("solid", "solid_vs", "solid_fs", &[Some(vbuf)], true);

        let (lv, li) = world::land();
        let rv = world::rocks(32);
        let buf = |label, data: &[u8], usage| {
            device.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some(label), contents: data, usage })
        };
        let land = (
            buf("land vertices", bytemuck::cast_slice(&lv), wgpu::BufferUsages::VERTEX),
            buf("land indices", bytemuck::cast_slice(&li), wgpu::BufferUsages::INDEX),
            li.len() as u32,
        );
        let rocks = (buf("rock vertices", bytemuck::cast_slice(&rv), wgpu::BufferUsages::VERTEX), rv.len() as u32);
        let (color, depth) = targets(&device, w, h, format);
        let eye = Vec3::new(0.0, world::ground(0.0, 0.0) + 1.6, 0.0);
        Ok(Bedrock { device, queue, surface, config, sky, solid, uniforms, bind, land, rocks, color, depth, eye, report })
    }

    /// The canvas changed size, in device pixels.
    pub fn resize(&mut self, w: u32, h: u32) {
        self.config.width = w.max(1);
        self.config.height = h.max(1);
        self.surface.configure(&self.device, &self.config);
        (self.color, self.depth) = targets(&self.device, self.config.width, self.config.height, self.config.format);
    }

    /// Draws one frame, looking along `yaw` (0 = toward the hill, radians, to the right) and `pitch` (up), seen `fov` radians tall.
    pub fn frame(&mut self, _time_s: f32, yaw: f32, pitch: f32, fov: f32) {
        let dir = Vec3::new(yaw.sin() * pitch.cos(), pitch.sin(), -yaw.cos() * pitch.cos());
        let aspect = self.config.width as f32 / self.config.height as f32;
        let view = Mat4::look_to_rh(self.eye, dir, Vec3::Y);
        let proj = Mat4::perspective_rh(fov, aspect, 0.3, 4000.0);
        let vp = proj * view;
        let sun = Vec3::new(0.55, 0.45, -0.45).normalize();
        let u = Uniforms {
            view_proj: vp.to_cols_array_2d(),
            inv_view_proj: vp.inverse().to_cols_array_2d(),
            eye: [self.eye.x, self.eye.y, self.eye.z, 0.0],
            sun: [sun.x, sun.y, sun.z, 0.0],
        };
        self.queue.write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&u));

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
                    view: &self.color,
                    depth_slice: None,
                    resolve_target: Some(&view_tex),
                    ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::BLACK), store: wgpu::StoreOp::Discard },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &self.depth,
                    depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Discard }),
                    stencil_ops: None,
                }),
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });
            pass.set_bind_group(0, &self.bind, &[]);
            pass.set_pipeline(&self.sky);
            pass.draw(0..3, 0..1);
            pass.set_pipeline(&self.solid);
            pass.set_vertex_buffer(0, self.land.0.slice(..));
            pass.set_index_buffer(self.land.1.slice(..), wgpu::IndexFormat::Uint32);
            pass.draw_indexed(0..self.land.2, 0, 0..1);
            pass.set_vertex_buffer(0, self.rocks.0.slice(..));
            pass.draw(0..self.rocks.1, 0..1);
        }
        self.queue.submit([enc.finish()]);
        self.queue.present(frame);
    }
}
