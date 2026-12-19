//! The near grass: Landfall's geometry blades, baked once into a table (the eye never moves), posed every frame in the
//! shader (bedrock.wgsl, "The near grass") and drawn after the land. meta/design/bedrock-grass.md, step 3.
//! Not yet matched: the hand-off to the pages and the far sheen (the next step).
use std::rc::Rc;
use wasm_bindgen::prelude::*;
use wgpu::util::DeviceExt;

pub const SECTORS: u32 = 64;
const GROUPS: u32 = 3; // by segments: 3 (ring 0), 2 (ring 1), 1 (the rest)
const KEYS: u32 = SECTORS * GROUPS;
/// metres: the farthest a blade is baked (Landfall's GRASS_REACH): a blade is lost by its length on screen (BLADE_PX), not by a distance,
/// so this is only where the table stops, past where the tightest zoom shows a whole blade; each ring's end
pub const REACH: f32 = 1024.0;
pub const RING_END: [f32; 10] = [3.0, 6.0, 12.0, 24.0, 48.0, 96.0, 192.0, 384.0, 768.0, 1536.0];
pub const CELL0: f32 = 0.16;
pub const D0: f32 = 195.0; // blades a square metre before GRASS_DENSITY
pub const GRASS_DENSITY: f32 = 3.2;
const DENSITY: f32 = D0 * GRASS_DENSITY; // blades a square metre
/// a blade is lost when its length spans this many pixels, whole at twice that (the brief: whole at 12 px, gone at 6)
pub const BLADE_PX: f32 = 6.0;
/// a blade's colour ramp, base to tip (linear), and how far it bends for a metre a second of wind and at most (flat)
pub const BLADE_DARK: [f32; 3] = [0.034, 0.064, 0.011];
pub const BLADE_BRIGHT: [f32; 3] = [0.15, 0.22, 0.038];
pub const GRASS_PUSH: f32 = 0.0329; // Landfall's GRASS_LEAN (an internal constant, not a word)
pub const GRASS_FLAT: f32 = 1.7;
/// radians a pixel spans where the table's thinning is baked. The count of far blades grows as 1/px^2 (half a blade a pixel over every
/// pixel of far land), so this sizes the table, and the list of seen blades (64 bytes a blade) must bind in 128 MiB: 4.3e-5 (the tightest
/// zoom) made 75 million blades, 4.3e-4 (the phone's default, 50 degrees over 2000 pixels) 2.5 million. At 6e-4 a pixel at the phone's
/// default holds about 0.25 far blades, not 0.5; zoomed tighter than that the far meadow is sparser than the steady count a pixel.
const FINE_PX: f32 = 6e-4;
/// Landfall's weather (scene.ts WEATHER): the wind's speed, bearing it comes from, and gust amount; the sky's wind amount
const WIND_SPEED: f64 = 3.0577; // 33 * 0.3 ** 1.25
const WIND_FROM_DEG: f64 = 81.5;
const WIND_GUST: f32 = 0.75;
pub const WEATHER_WIND: f32 = 0.3;
/// the stand's blade heights, metres (prelude.form: 29cm..81cm)
pub const HEIGHT: [f32; 2] = [0.29, 0.81];
const GUST_SIZES: [f64; 3] = [21.0, 6.0, 2.2];
const RECORD_BYTES: u64 = 32;

#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
struct GrassU {
    wind: [f32; 4],
    gust_int: [i32; 4],
    gust_frac: [f32; 4],
    misc: [f32; 4],
}

/// words a listed blade takes (blade_cull in bedrock.wgsl), and the spacing of the draws' dynamic offsets (a device minimum)
const LIST_WORDS: u64 = 16;
const SLOT_STRIDE: u64 = 256;

pub struct Blades {
    pub total: u32,
    pipeline: wgpu::RenderPipeline,
    bind: wgpu::BindGroup,
    uniforms: wgpu::Buffer,
    // the list of blades that are seen, kept until the zoom changes, and the pose of each, made every frame
    cull: wgpu::ComputePipeline,
    cull_args: wgpu::ComputePipeline,
    pose: wgpu::ComputePipeline,
    store_bind: wgpu::BindGroup,
    cull_bind: wgpu::BindGroup,
    pose_bind: wgpu::BindGroup,
    counts: wgpu::Buffer,
    list: wgpu::Buffer,
    args: wgpu::Buffer,
    groups: [u32; 2],
    /// the footprint (radians a pixel spans) the list was made at
    listed_at: std::cell::Cell<f32>,
}

/// The constants the shader shares with this file (bedrock.wgsl's //CONSTS), so a blade's colour, bend, reach and rings have one
/// source: the blades' bake and pose, and the ground's cached colour, read the same numbers.
pub fn wgsl_consts() -> String {
    let v3 = |v: [f32; 3]| format!("vec3<f32>({:?}, {:?}, {:?})", v[0], v[1], v[2]);
    let rings = RING_END.iter().map(|r| format!("{r:?}")).collect::<Vec<_>>().join(", ");
    format!(
        "const GR_DARK = {};\nconst GR_BRIGHT = {};\nconst GR_HMEAN: f32 = {:?};\nconst GR_WEATHER: f32 = {:?};\nconst GR_PUSH: f32 = {:?};\nconst GR_FLAT: f32 = {:?};\n\
         const GR_REACH: f32 = {:?};\nconst GR_DENSITY: f32 = {:?};\nconst GR_D0: f32 = {:?};\nconst GR_CELL0: f32 = {:?};\nconst BLADE_PX: f32 = {:?};\n\
         const GR_SECTORS: u32 = {}u;\nconst GR_RINGS = array<f32, {}>({rings});\n",
        v3(BLADE_DARK),
        v3(BLADE_BRIGHT),
        0.5 * (HEIGHT[0] + HEIGHT[1]),
        WEATHER_WIND,
        GRASS_PUSH,
        GRASS_FLAT,
        REACH,
        GRASS_DENSITY,
        D0,
        CELL0,
        BLADE_PX,
        SECTORS,
        RING_END.len(),
    )
}

fn say(report: &js_sys::Function, msg: &str) {
    web_sys::console::error_1(&JsValue::from_str(msg));
    if let Err(e) = report.call1(&JsValue::NULL, &JsValue::from_str(msg)) {
        web_sys::console::error_1(&JsValue::from_str(&format!("bedrock: the page's message log refused a message: {e:?}")));
    }
}

async fn finished(queue: &wgpu::Queue, report: &js_sys::Function, what: &str) -> Result<(), JsValue> {
    let r = report.clone();
    let name = what.to_string();
    let done = js_sys::Promise::new(&mut |resolve, _| {
        let (r, name) = (r.clone(), name.clone());
        queue.on_submitted_work_done(move || {
            if let Err(e) = resolve.call0(&JsValue::NULL) {
                say(&r, &format!("bedrock: could not tell that {name} finished: {e:?}"));
            }
        });
    });
    wasm_bindgen_futures::JsFuture::from(done).await.map(|_| ()).map_err(|e| JsValue::from_str(&format!("bedrock: {what} failed: {e:?}")))
}

impl Blades {
    /// Bakes the table (two passes a ring: count the blades kept per sector, then write them there) and makes the draw.
    pub async fn make(
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        report: &js_sys::Function,
        module: &wgpu::ShaderModule,
        main_layout: &wgpu::BindGroupLayout,
        frame_block: &wgpu::Buffer,
        store: &wgpu::Buffer,
        grass_u: &wgpu::Buffer,
        format: wgpu::TextureFormat,
    ) -> Result<Blades, JsValue> {
        let entry = |binding, ty, visibility| wgpu::BindGroupLayoutEntry { binding, visibility, ty, count: None };
        let storage = |read_only| wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Storage { read_only }, has_dynamic_offset: false, min_binding_size: None };
        let uniform = wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None };
        let bake_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade bake"),
            entries: &[
                entry(4, uniform, wgpu::ShaderStages::COMPUTE),
                entry(5, storage(false), wgpu::ShaderStages::COMPUTE),
                entry(6, storage(false), wgpu::ShaderStages::COMPUTE),
            ],
        });
        // the bake reads the frame block and the store only: the page's own layout already holds the most storage buffers a
        // compute stage may bind, so it gets a group 0 of two entries
        let store_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade bake: the land"),
            entries: &[entry(0, uniform, wgpu::ShaderStages::COMPUTE), entry(1, storage(true), wgpu::ShaderStages::COMPUTE)],
        });
        let store_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blade bake: the land"),
            layout: &store_layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: frame_block.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: store.as_entire_binding() },
            ],
        });
        let bake_pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("blade bake"),
            bind_group_layouts: &[Some(&store_layout), None, None, Some(&bake_layout)],
            immediate_size: 0,
        });
        let bake = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("blade bake"),
            layout: Some(&bake_pl),
            module,
            entry_point: Some("blade_bake"),
            compilation_options: Default::default(),
            cache: None,
        });
        let keys = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blade keys"),
            size: u64::from(KEYS) * 4,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let read = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blade keys readback"),
            size: keys.size(),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        let params = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blade bake parameters"),
            size: 48,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let nothing = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("no blades yet"),
            size: RECORD_BYTES,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let group = |records: &wgpu::Buffer| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("blade bake"),
                layout: &bake_layout,
                entries: &[
                    wgpu::BindGroupEntry { binding: 4, resource: params.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 5, resource: keys.as_entire_binding() },
                    wgpu::BindGroupEntry { binding: 6, resource: records.as_entire_binding() },
                ],
            })
        };
        // one ring's candidates: its cells within the reach, each with its blades
        let rings = RING_END.iter().enumerate().filter(|(k, _)| 0.8 * if *k == 0 { 0.0 } else { RING_END[*k - 1] } < REACH);
        let pass = async |bind: &wgpu::BindGroup, scatter: bool| -> Result<(), JsValue> {
            for (k, end) in rings.clone() {
                let cell = CELL0 * (1u32 << k) as f32;
                let far = end.min(REACH);
                let half = (far / cell).ceil() as i32 + 1;
                let side = (2 * half) as u32;
                let n = (DENSITY * cell * cell).round() as u32;
                let total = u64::from(side) * u64::from(side) * u64::from(n);
                if total > u64::from(u32::MAX) {
                    return Err(JsValue::from_str(&format!("bedrock: ring {k} of the grass has {total} candidate blades, more than a 32-bit index counts")));
                }
                let groups = total.div_ceil(64);
                let gx = groups.min(65535) as u32;
                let gy = groups.div_ceil(u64::from(gx)) as u32;
                if gy > 65535 {
                    return Err(JsValue::from_str(&format!("bedrock: ring {k} of the grass has {total} candidate blades, more than one dispatch holds")));
                }
                let words: [u32; 12] = [k as u32, n, side, gx * 64, (-half) as u32, u32::from(scatter), 0, 0, cell.to_bits(), FINE_PX.to_bits(), 0, 0];
                queue.write_buffer(&params, 0, bytemuck::cast_slice(&words));
                let mut enc = device.create_command_encoder(&Default::default());
                {
                    let mut p = enc.begin_compute_pass(&Default::default());
                    p.set_pipeline(&bake);
                    p.set_bind_group(0, &store_bind, &[]);
                    p.set_bind_group(3, bind, &[]);
                    p.dispatch_workgroups(gx, gy, 1);
                }
                queue.submit([enc.finish()]);
                finished(queue, report, &format!("the blade bake of ring {k}")).await?;
            }
            Ok(())
        };
        pass(&group(&nothing), false).await?;
        let mut enc = device.create_command_encoder(&Default::default());
        enc.copy_buffer_to_buffer(&keys, 0, &read, 0, keys.size());
        queue.submit([enc.finish()]);
        let (tx, rx) = futures_channel_once();
        read.slice(..).map_async(wgpu::MapMode::Read, move |r| tx(r));
        rx.await.map_err(|e| JsValue::from_str(&format!("bedrock: mapping the blade counts: {e}")))?;
        let counts: Vec<u32> = {
            let view = read.slice(..).get_mapped_range().map_err(|e| JsValue::from_str(&format!("bedrock: reading the blade counts: {e}")))?;
            bytemuck::cast_slice::<u8, u32>(&view).to_vec()
        };
        read.unmap();
        let mut starts = Vec::with_capacity(KEYS as usize + 1);
        let mut total = 0u32;
        for c in &counts {
            starts.push(total);
            total += c;
        }
        starts.push(total);
        let bytes = u64::from(total.max(1)) * RECORD_BYTES;
        let limit = u64::from(device.limits().max_storage_buffer_binding_size);
        if bytes > limit {
            return Err(JsValue::from_str(&format!("bedrock: the blade table is {bytes} bytes ({total} blades), over the {limit} a storage buffer binds")));
        }
        web_sys::console::info_1(&JsValue::from_str(&format!(
            "bedrock: the blade table holds {total} blades to {REACH} m ({:.1} MiB; the list of seen blades {:.1} MiB, the poses {:.1} MiB)",
            bytes as f64 / 1048576.0,
            (u64::from(total.max(1)) * LIST_WORDS * 4) as f64 / 1048576.0,
            (u64::from(total.max(1)) * 16) as f64 / 1048576.0
        )));
        let records = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blades"),
            size: bytes,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        queue.write_buffer(&keys, 0, bytemuck::cast_slice(&starts[..KEYS as usize]));
        pass(&group(&records), true).await?;

        // ---- the list and the pose (blade_cull, blade_args, blade_pose) ----
        let list_bytes = u64::from(total.max(1)) * LIST_WORDS * 4;
        if list_bytes > limit {
            return Err(JsValue::from_str(&format!("bedrock: the list of seen blades may be {list_bytes} bytes ({total} blades), over the {limit} a storage buffer binds")));
        }
        let pose_bytes = u64::from(total.max(1)) * 16;
        let storage_buf = |label: &str, size: u64, extra: wgpu::BufferUsages| {
            device.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size, usage: wgpu::BufferUsages::STORAGE | extra, mapped_at_creation: false })
        };
        let list = storage_buf("seen blades", list_bytes, wgpu::BufferUsages::COPY_DST);
        let pose_buf = storage_buf("blade poses", pose_bytes, wgpu::BufferUsages::empty());
        let counts = storage_buf("seen blades a key", u64::from(KEYS) * 4, wgpu::BufferUsages::COPY_DST);
        let args = storage_buf("blade draws", u64::from(KEYS) * 16, wgpu::BufferUsages::INDIRECT);
        let starts_buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("blade starts"),
            contents: bytemuck::cast_slice(&starts[..KEYS as usize]),
            usage: wgpu::BufferUsages::STORAGE,
        });
        // one dispatch's threads: a thread a table slot (the page's words, as the bake's: the count, then the row length)
        let all = u64::from(total.max(1)).div_ceil(64);
        let gx = all.min(65535) as u32;
        let gy = all.div_ceil(u64::from(gx)) as u32;
        if gy > 65535 {
            return Err(JsValue::from_str(&format!("bedrock: {total} blades are more than one dispatch holds")));
        }
        let words: [u32; 12] = [0, total, 0, gx * 64, 0, 0, 0, 0, 0, 0, 0, 0];
        queue.write_buffer(&params, 0, bytemuck::cast_slice(&words));
        // the bake's table is read by the list's pass only
        let cull_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade list"),
            entries: &[
                entry(0, uniform, wgpu::ShaderStages::COMPUTE),
                entry(1, storage(true), wgpu::ShaderStages::COMPUTE),
                entry(4, uniform, wgpu::ShaderStages::COMPUTE),
                entry(7, storage(false), wgpu::ShaderStages::COMPUTE),
                entry(8, storage(false), wgpu::ShaderStages::COMPUTE),
                entry(12, storage(true), wgpu::ShaderStages::COMPUTE),
                entry(13, storage(false), wgpu::ShaderStages::COMPUTE),
            ],
        });
        let uniforms = grass_u.clone();
        let cull_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blade list"),
            layout: &cull_layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: uniforms.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: records.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 4, resource: params.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 7, resource: counts.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 8, resource: list.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 12, resource: starts_buf.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 13, resource: args.as_entire_binding() },
            ],
        });
        let pose_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade pose"),
            entries: &[
                entry(0, uniform, wgpu::ShaderStages::COMPUTE),
                entry(4, uniform, wgpu::ShaderStages::COMPUTE),
                entry(9, storage(true), wgpu::ShaderStages::COMPUTE),
                entry(10, storage(false), wgpu::ShaderStages::COMPUTE),
            ],
        });
        let pose_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blade pose"),
            layout: &pose_layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: uniforms.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 4, resource: params.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 9, resource: list.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 10, resource: pose_buf.as_entire_binding() },
            ],
        });
        let compute = |label: &str, layouts: [Option<&wgpu::BindGroupLayout>; 4], entry_point: &str| {
            let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: Some(label), bind_group_layouts: &layouts, immediate_size: 0 });
            device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: Some(label),
                layout: Some(&pl),
                module,
                entry_point: Some(entry_point),
                compilation_options: Default::default(),
                cache: None,
            })
        };
        let cull = compute("blade list", [Some(&store_layout), None, None, Some(&cull_layout)], "blade_cull");
        let cull_args = compute("blade draws", [None, None, None, Some(&cull_layout)], "blade_args");
        let pose = compute("blade pose", [None, None, None, Some(&pose_layout)], "blade_pose");

        // ---- the draw: the list and the poses, a key's first slot by a dynamic offset ----
        let draw_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blades"),
            entries: &[
                entry(9, storage(true), wgpu::ShaderStages::VERTEX),
                entry(11, storage(true), wgpu::ShaderStages::VERTEX),
                entry(
                    14,
                    wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: true, min_binding_size: wgpu::BufferSize::new(16) },
                    wgpu::ShaderStages::VERTEX,
                ),
            ],
        });
        let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("blades"),
            bind_group_layouts: &[Some(main_layout), None, None, Some(&draw_layout)],
            immediate_size: 0,
        });
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("blades"),
            layout: Some(&pl),
            vertex: wgpu::VertexState { module, entry_point: Some("blade_vs"), compilation_options: Default::default(), buffers: &[] },
            fragment: Some(wgpu::FragmentState { module, entry_point: Some("blade_fs"), compilation_options: Default::default(), targets: &[Some(format.into())] }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth32Float,
                depth_write_enabled: Some(true),
                depth_compare: Some(wgpu::CompareFunction::Less),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview_mask: None,
            cache: None,
        });
        let mut slots = vec![0u32; (u64::from(KEYS) * SLOT_STRIDE / 4) as usize];
        for k in 0..KEYS as usize {
            slots[k * (SLOT_STRIDE / 4) as usize] = starts[k];
        }
        let slot_buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("blade key starts"),
            contents: bytemuck::cast_slice(&slots),
            usage: wgpu::BufferUsages::UNIFORM,
        });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blades"),
            layout: &draw_layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 9, resource: list.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 11, resource: pose_buf.as_entire_binding() },
                wgpu::BindGroupEntry {
                    binding: 14,
                    resource: wgpu::BindingResource::Buffer(wgpu::BufferBinding { buffer: &slot_buf, offset: 0, size: wgpu::BufferSize::new(16) }),
                },
            ],
        });
        Ok(Blades {
            total,
            pipeline,
            bind,
            uniforms,
            cull,
            cull_args,
            pose,
            store_bind,
            cull_bind,
            pose_bind,
            counts,
            list,
            args,
            groups: [gx, gy],
            listed_at: std::cell::Cell::new(f32::NAN),
        })
    }

    /// Before the frame's draw: lists the blades that are seen when the zoom has changed (the eye never moves, so nothing
    /// else changes them), then poses each listed blade once, in the wind of the time last set.
    pub fn prepare(&self, enc: &mut wgpu::CommandEncoder, footprint: f32) {
        let [gx, gy] = self.groups;
        if self.listed_at.get() != footprint {
            self.listed_at.set(footprint);
            enc.clear_buffer(&self.counts, 0, None);
            enc.clear_buffer(&self.list, 0, None);
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("blades: list"), timestamp_writes: None });
            pass.set_pipeline(&self.cull);
            pass.set_bind_group(0, &self.store_bind, &[]);
            pass.set_bind_group(3, &self.cull_bind, &[]);
            pass.dispatch_workgroups(gx, gy, 1);
            pass.set_pipeline(&self.cull_args);
            pass.dispatch_workgroups(KEYS.div_ceil(64), 1, 1);
        }
        let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor { label: Some("blades: pose"), timestamp_writes: None });
        pass.set_pipeline(&self.pose);
        pass.set_bind_group(3, &self.pose_bind, &[]);
        pass.dispatch_workgroups(gx, gy, 1);
    }

    /// The wind's rows at `t` seconds (Landfall's windRow and gustRows, in double precision: a gust's place keeps its bits).
    pub fn set_time(&self, queue: &wgpu::Queue, t: f64) {
        let b = WIND_FROM_DEG.to_radians();
        let carried: [f64; 4] = [WIND_SPEED * t / GUST_SIZES[0], WIND_SPEED * t / GUST_SIZES[1], WIND_SPEED * t / GUST_SIZES[2], 0.01 * t];
        let whole = carried.map(f64::floor);
        let g = GrassU {
            wind: [WIND_SPEED as f32, (-b.sin()) as f32, b.cos() as f32, WIND_GUST],
            gust_int: whole.map(|w| w as i32),
            gust_frac: [0, 1, 2, 3].map(|i| (carried[i] - whole[i]) as f32),
            misc: [(t % 3600.0) as f32, HEIGHT[0], HEIGHT[1], WEATHER_WIND],
        };
        queue.write_buffer(&self.uniforms, 0, bytemuck::bytes_of(&g));
    }

    /// Draws the sectors the view can see. yaw: the bearing looked toward (radians, from north, clockwise); fov: the view's height.
    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>, main_bind: &wgpu::BindGroup, yaw: f32, pitch: f32, fov: f32, aspect: f32) {
        pass.set_pipeline(&self.pipeline);
        pass.set_bind_group(0, main_bind, &[]);
        let one = |pass: &mut wgpu::RenderPass<'_>, key: usize| {
            pass.set_bind_group(3, &self.bind, &[key as u32 * SLOT_STRIDE as u32]);
            pass.draw_indirect(&self.args, key as u64 * 16);
        };
        let n = SECTORS as usize;
        // the near rings are drawn whole (the nearest blades lean in from beside the view)
        for key in 0..2 * n {
            one(pass, key);
        }
        let base = 2 * n;
        // the sectors within the frustum's widest bearing on the ground (a pitched corner ray reaches farthest), and three more
        let tan_h = (fov * 0.5).tan() * aspect;
        let denom = pitch.cos() - (fov * 0.5).tan() * pitch.abs().sin();
        let sector = std::f32::consts::TAU / SECTORS as f32;
        let half = if denom > 0.05 { tan_h.atan2(denom) + 3.0 * sector } else { std::f32::consts::PI };
        if half >= std::f32::consts::PI - sector {
            for key in base..base + n {
                one(pass, key);
            }
            return;
        }
        let count = (((2.0 * half) / sector).ceil() as usize + 1).min(n);
        let first = ((yaw - half) / std::f32::consts::TAU).rem_euclid(1.0) * SECTORS as f32;
        let first = (first.floor() as usize).min(n - 1);
        for j in first..first + count {
            one(pass, base + j % n);
        }
    }
}

impl GrassU {
    fn zeroed_row() -> GrassU {
        bytemuck::Zeroable::zeroed()
    }
}

/// a one-shot channel for a buffer map's result (the browser's single thread: no locking needed)
fn futures_channel_once() -> (impl FnOnce(Result<(), wgpu::BufferAsyncError>), impl std::future::Future<Output = Result<(), wgpu::BufferAsyncError>>) {
    let slot: Rc<std::cell::RefCell<(Option<Result<(), wgpu::BufferAsyncError>>, Option<std::task::Waker>)>> = Rc::new(std::cell::RefCell::new((None, None)));
    let s2 = slot.clone();
    let send = move |r: Result<(), wgpu::BufferAsyncError>| {
        let mut s = s2.borrow_mut();
        s.0 = Some(r);
        if let Some(w) = s.1.take() {
            w.wake();
        }
    };
    let wait = std::future::poll_fn(move |cx| {
        let mut s = slot.borrow_mut();
        match s.0.take() {
            Some(r) => std::task::Poll::Ready(r),
            None => {
                s.1 = Some(cx.waker().clone());
                std::task::Poll::Pending
            }
        }
    });
    (send, wait)
}

/// The wind's row: made once, written by `set_time`.
pub fn wind_buffer(device: &wgpu::Device) -> wgpu::Buffer {
    device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
        label: Some("grass uniforms"),
        contents: bytemuck::bytes_of(&GrassU::zeroed_row()),
        usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
    })
}
