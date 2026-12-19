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
pub const RING_END: [f32; 10] = [
    3.0, 6.0, 12.0, 24.0, 48.0, 96.0, 192.0, 384.0, 768.0, 1536.0,
];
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
/// radians a pixel spans where the table's thinning is baked at the default zoom (and the coarsest ever). The count of far blades grows as 1/px^2 (half a blade a pixel over every
/// pixel of far land), so this sizes the table, and the list of seen blades (64 bytes a blade) must bind in 128 MiB: 4.3e-5 (the tightest
/// zoom) made 75 million blades, 4.3e-4 (the phone's default, 50 degrees over 2000 pixels) 2.5 million. At 6e-4 a pixel at the phone's
/// default holds about 0.25 far blades, not 0.5; zoomed tighter than that the far meadow is sparser than the steady count a pixel.
const FINE_PX: f32 = 6e-4;
/// the view's footprint under which the table is made for the view alone (denser, for the bearings in view); the preset views at the phone's size are 2.9e-4 to 6e-4
const ZOOM_AT: f32 = 3.0e-4;
/// the windowed tables begin this much before ZOOM_AT is reached (so the first of them is ready when the zoom needs it), and the whole-circle table
/// returns this much after it (so a zoom about it does not remake the table each way)
const WINDOW_FROM: f32 = 1.4 * ZOOM_AT;
const WINDOW_BACK: f32 = 1.8 * ZOOM_AT;
/// a table is made this many times finer than the footprint it is made at (so 16x the far blades: the blades the zoom needs next are there at
/// zero width), and is remade when the zoom comes within `HEADROOM` of its level; levels are whole octaves of FINE_PX
const AHEAD: f32 = 4.0;
const HEADROOM: f32 = 1.41;
/// the bearings a windowed table keeps beyond those in view: this many view half widths (and a degree), so a pan at the speed of a view's width a
/// second never reaches ungenerated ground; a new table is made when the view comes within `EDGE` of them to the window's edge
const MARGIN: f32 = 1.5;
const EDGE: f32 = 0.5;
const DEGREE: f32 = 0.0175;
/// threads (candidate blades) of the table's passes run in one frame; the table is a few frames' work and falling behind degrades (the footprint
/// the blades are thinned at is held at the listed table's level) rather than queueing more
const THREADS_A_FRAME: u64 = 24_000_000;

/// The footprint the blades are thinned at: the view's own, except that between the default table's level and the first windowed table's
/// it falls only as the square, so the blades the next table adds are met at zero width as the zoom goes on and never in a step.
pub fn thin_px(px: f32) -> f32 {
    px.max(FINE_PX * (px / ZOOM_AT).min(1.0).powi(2))
}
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
    /// x: the footprint the blades are thinned at (set every frame by `update`; `set_time` leaves it)
    thin: [f32; 4],
}

/// words a listed blade takes (blade_cull in bedrock.wgsl), and the spacing of the draws' dynamic offsets (a device minimum)
const LIST_WORDS: u64 = 16;
const SLOT_STRIDE: u64 = 256;

/// The constants the shader shares with this file (bedrock.wgsl's //CONSTS), so a blade's colour, bend, reach and rings have one
/// source: the blades' bake and pose, and the ground's cached colour, read the same numbers.
pub fn wgsl_consts() -> String {
    let v3 = |v: [f32; 3]| format!("vec3<f32>({:?}, {:?}, {:?})", v[0], v[1], v[2]);
    let rings = RING_END
        .iter()
        .map(|r| format!("{r:?}"))
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "const GR_DARK = {};\nconst GR_BRIGHT = {};\nconst GR_HMEAN: f32 = {:?};\nconst GR_WEATHER: f32 = {:?};\nconst GR_PUSH: f32 = {:?};\nconst GR_FLAT: f32 = {:?};\n\
         const GR_REACH: f32 = {:?};\nconst GR_DENSITY: f32 = {:?};\nconst GR_D0: f32 = {:?};\nconst GR_CELL0: f32 = {:?};\nconst BLADE_PX: f32 = {:?};\nconst GR_FINE_PX: f32 = {:?};\n\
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
        FINE_PX,
        SECTORS,
        RING_END.len(),
    )
}

fn say(report: &js_sys::Function, msg: &str) {
    web_sys::console::error_1(&JsValue::from_str(msg));
    if let Err(e) = report.call1(&JsValue::NULL, &JsValue::from_str(msg)) {
        web_sys::console::error_1(&JsValue::from_str(&format!(
            "bedrock: the page's message log refused a message: {e:?}"
        )));
    }
}

async fn finished(
    queue: &wgpu::Queue,
    report: &js_sys::Function,
    what: &str,
) -> Result<(), JsValue> {
    let r = report.clone();
    let name = what.to_string();
    let done = js_sys::Promise::new(&mut |resolve, _| {
        let (r, name) = (r.clone(), name.clone());
        queue.on_submitted_work_done(move || {
            if let Err(e) = resolve.call0(&JsValue::NULL) {
                say(
                    &r,
                    &format!("bedrock: could not tell that {name} finished: {e:?}"),
                );
            }
        });
    });
    wasm_bindgen_futures::JsFuture::from(done)
        .await
        .map(|_| ())
        .map_err(|e| JsValue::from_str(&format!("bedrock: {what} failed: {e:?}")))
}

/// The blades that may be listed at once (the list takes 64 bytes a blade and must bind in one storage buffer).
const CAP: u32 = 2_000_000;
/// words of the new starts: a key's first slot (192), the total, the overflow (the total again when it passed CAP), the eye's height
const STARTS_WORDS: u64 = KEYS as u64 + 4;

/// What one rebuild of the table is made for: the footprint it thins at, and the bearings it covers.
#[derive(Clone, Copy, PartialEq)]
struct Target {
    /// radians a pixel spans at the table's thinning (never more than the view's own)
    level: f32,
    /// the bearing at the window's middle, and its half width (pi: every bearing)
    centre: f32,
    half: f32,
    /// the half width of the view's own bearings, which the window may not go under
    vis: f32,
}

/// the table's phases, one step a frame (`Blades::update`): count the blades of each ring per key, sum the keys' starts on the GPU,
/// read whether they fit, write each ring's blades to their places, then list them
enum Phase {
    Count(usize),
    Scan,
    Wait,
    Scatter(usize),
}

struct Ring {
    k: u32,
    n: u32,
    nk: u32,
    cell: f32,
    half: i32,
    side: u32,
}

struct Job {
    target: Target,
    rings: Vec<Ring>,
    phase: Phase,
}

struct State {
    built: Option<Target>,
    job: Option<Job>,
}

pub struct Blades {
    /// blades listed at the last listing (read back a frame or two later)
    pub listed: Rc<std::cell::Cell<u32>>,
    counts_read: wgpu::Buffer,
    counts_busy: Rc<std::cell::Cell<bool>>,
    count_now: std::cell::Cell<bool>,
    pipeline: wgpu::RenderPipeline,
    bind: wgpu::BindGroup,
    uniforms: wgpu::Buffer,
    // the list of blades that are seen, kept until the zoom or the table changes, and the pose of each, made every frame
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
    /// the table was remade: the list takes the new starts
    commit: std::cell::Cell<bool>,
    // the table's bake
    device: wgpu::Device,
    queue: wgpu::Queue,
    report: js_sys::Function,
    bake: wgpu::ComputePipeline,
    scan: wgpu::ComputePipeline,
    bake_bind: wgpu::BindGroup,
    scan_bind: wgpu::BindGroup,
    params: wgpu::Buffer,
    keys: wgpu::Buffer,
    starts_new: wgpu::Buffer,
    starts_cur: wgpu::Buffer,
    flag_read: wgpu::Buffer,
    flag: Rc<std::cell::RefCell<Option<Result<(), String>>>>,
    eye_above: std::cell::Cell<f32>,
    state: std::cell::RefCell<State>,
    /// the footprint the blades are thinned at, now (`thin_px` of the view's, never finer than the listed table's level)
    thin: std::cell::Cell<f32>,
    /// the level of the table the list was made from
    table_level: std::cell::Cell<f32>,
    /// threads the passes dispatched since the frame began
    threads: std::cell::Cell<u64>,
    last_yaw: std::cell::Cell<f32>,
    /// frames in which no new table is begun (after one that failed or fell short of its headroom)
    quiet: std::cell::Cell<u32>,
}

fn smoothstep(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// The most of a ring's blades the thinning can keep (bedrock.wgsl gr_keep, at the ring's nearest distance, the ground as low as the
/// sea and so the most square it can be seen), so a table made for a tight zoom lists only the ranks that can be kept.
fn keep_bound(level: f32, d0: f32, eye_above: f32) -> f32 {
    const PX_REF: f32 = 0.00104;
    const FAR_PX_M: f32 = 0.02;
    const FACING_REF: f32 = 0.25;
    const PIXEL_BLADES: f32 = 0.5;
    let f = d0 * level;
    let s = 1.0
        / (1.0 + (f - 6.0 * PX_REF).max(0.0) / (5.0 * PX_REF))
        / (1.0 + (f - FAR_PX_M).max(0.0) / FAR_PX_M);
    let facing = eye_above.max(0.0) / eye_above.max(0.0).hypot(d0).max(1e-4);
    let gf = 1.0
        + smoothstep(FAR_PX_M, 2.0 * FAR_PX_M, f) * ((facing / FACING_REF).clamp(0.1, 1.0) - 1.0);
    let second = PIXEL_BLADES * facing.max(0.02) / (D0 * GRASS_DENSITY * s * f * f).max(1e-9);
    s * gf.min(second)
}

impl Blades {
    /// Makes the pipelines and buffers, and bakes the table for the whole view at the phone's default zoom (blocking: the first frame has blades).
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
        let entry = |binding, ty, visibility| wgpu::BindGroupLayoutEntry {
            binding,
            visibility,
            ty,
            count: None,
        };
        let storage = |read_only| wgpu::BindingType::Buffer {
            ty: wgpu::BufferBindingType::Storage { read_only },
            has_dynamic_offset: false,
            min_binding_size: None,
        };
        let uniform = wgpu::BindingType::Buffer {
            ty: wgpu::BufferBindingType::Uniform,
            has_dynamic_offset: false,
            min_binding_size: None,
        };
        let bake_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade bake"),
            entries: &[
                entry(4, uniform, wgpu::ShaderStages::COMPUTE),
                entry(5, storage(false), wgpu::ShaderStages::COMPUTE),
                entry(6, storage(false), wgpu::ShaderStages::COMPUTE),
            ],
        });
        let scan_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade scan"),
            entries: &[
                entry(4, uniform, wgpu::ShaderStages::COMPUTE),
                entry(5, storage(false), wgpu::ShaderStages::COMPUTE),
                entry(15, storage(false), wgpu::ShaderStages::COMPUTE),
            ],
        });
        // the bake reads the frame block and the store only: the page's own layout already holds the most storage buffers a
        // compute stage may bind, so it gets a group 0 of two entries
        let store_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blade bake: the land"),
            entries: &[
                entry(0, uniform, wgpu::ShaderStages::COMPUTE),
                entry(1, storage(true), wgpu::ShaderStages::COMPUTE),
            ],
        });
        let store_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blade bake: the land"),
            layout: &store_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: frame_block.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: store.as_entire_binding(),
                },
            ],
        });
        let compute =
            |label: &str, layouts: [Option<&wgpu::BindGroupLayout>; 4], entry_point: &str| {
                let pl = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
                    label: Some(label),
                    bind_group_layouts: &layouts,
                    immediate_size: 0,
                });
                device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                    label: Some(label),
                    layout: Some(&pl),
                    module,
                    entry_point: Some(entry_point),
                    compilation_options: Default::default(),
                    cache: None,
                })
            };
        let bake = compute(
            "blade bake",
            [Some(&store_layout), None, None, Some(&bake_layout)],
            "blade_bake",
        );
        let scan = compute(
            "blade scan",
            [None, None, None, Some(&scan_layout)],
            "blade_scan",
        );
        let eye = compute(
            "blade eye",
            [Some(&store_layout), None, None, Some(&scan_layout)],
            "blade_eye",
        );
        let storage_buf = |label: &str, size: u64, extra: wgpu::BufferUsages| {
            device.create_buffer(&wgpu::BufferDescriptor {
                label: Some(label),
                size,
                usage: wgpu::BufferUsages::STORAGE | extra,
                mapped_at_creation: false,
            })
        };
        let keys = storage_buf(
            "blade keys",
            u64::from(KEYS) * 4,
            wgpu::BufferUsages::COPY_DST,
        );
        let params = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blade bake parameters"),
            size: 48,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let limit = u64::from(device.limits().max_storage_buffer_binding_size);
        let list_bytes = u64::from(CAP) * LIST_WORDS * 4;
        if list_bytes > limit {
            return Err(JsValue::from_str(&format!("bedrock: the list of seen blades may be {list_bytes} bytes ({CAP} blades), over the {limit} a storage buffer binds")));
        }
        let records = storage_buf(
            "blades",
            u64::from(CAP) * RECORD_BYTES,
            wgpu::BufferUsages::empty(),
        );
        let starts_new = storage_buf(
            "blade starts, new",
            STARTS_WORDS * 4,
            wgpu::BufferUsages::COPY_SRC,
        );
        let starts_cur = storage_buf(
            "blade starts",
            STARTS_WORDS * 4,
            wgpu::BufferUsages::COPY_DST,
        );
        let flag_read = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("blade table readback"),
            size: 16,
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        let bake_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blade bake"),
            layout: &bake_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 4,
                    resource: params.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 5,
                    resource: keys.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 6,
                    resource: records.as_entire_binding(),
                },
            ],
        });
        let scan_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blade scan"),
            layout: &scan_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 4,
                    resource: params.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 5,
                    resource: keys.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 15,
                    resource: starts_new.as_entire_binding(),
                },
            ],
        });
        // the eye's height above the sea, which bounds how square a far blade can be seen (so how many candidates a ring needs)
        let mut enc = device.create_command_encoder(&Default::default());
        {
            let mut p = enc.begin_compute_pass(&Default::default());
            p.set_pipeline(&eye);
            p.set_bind_group(0, &store_bind, &[]);
            p.set_bind_group(3, &scan_bind, &[]);
            p.dispatch_workgroups(1, 1, 1);
        }
        enc.copy_buffer_to_buffer(&starts_new, u64::from(KEYS) * 4 + 8, &flag_read, 0, 4);
        queue.submit([enc.finish()]);
        let (tx, rx) = futures_channel_once();
        flag_read
            .slice(..4)
            .map_async(wgpu::MapMode::Read, move |r| tx(r));
        rx.await
            .map_err(|e| JsValue::from_str(&format!("bedrock: mapping the eye's height: {e}")))?;
        let eye_above = {
            let view = flag_read.slice(..4).get_mapped_range().map_err(|e| {
                JsValue::from_str(&format!("bedrock: reading the eye's height: {e}"))
            })?;
            f32::from_bits(bytemuck::cast_slice::<u8, u32>(&view)[0])
        };
        flag_read.unmap();

        // ---- the list and the pose (blade_cull, blade_args, blade_pose) ----
        let pose_bytes = u64::from(CAP) * 16;
        let list = storage_buf("seen blades", list_bytes, wgpu::BufferUsages::COPY_DST);
        let pose_buf = storage_buf("blade poses", pose_bytes, wgpu::BufferUsages::empty());
        let counts = storage_buf(
            "seen blades a key",
            u64::from(KEYS) * 4,
            wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::COPY_SRC,
        );
        let args = storage_buf(
            "blade draws",
            u64::from(KEYS) * 16,
            wgpu::BufferUsages::INDIRECT,
        );
        // one dispatch's threads: a thread a table slot (the page's words, as the bake's: the count, then the row length)
        let all = u64::from(CAP).div_ceil(64);
        let gx = all.min(65535) as u32;
        let gy = all.div_ceil(u64::from(gx)) as u32;
        if gy > 65535 {
            return Err(JsValue::from_str(&format!(
                "bedrock: {CAP} blades are more than one dispatch holds"
            )));
        }
        let grid = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("blade grid"),
            contents: bytemuck::cast_slice(&[0u32, CAP, 0, gx * 64, 0, 0, 0, 0, 0, 0, 0, 0]),
            usage: wgpu::BufferUsages::UNIFORM,
        });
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
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: uniforms.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: records.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 4,
                    resource: grid.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 7,
                    resource: counts.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 8,
                    resource: list.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 12,
                    resource: starts_cur.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 13,
                    resource: args.as_entire_binding(),
                },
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
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: uniforms.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 4,
                    resource: grid.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 9,
                    resource: list.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 10,
                    resource: pose_buf.as_entire_binding(),
                },
            ],
        });
        let cull = compute(
            "blade list",
            [Some(&store_layout), None, None, Some(&cull_layout)],
            "blade_cull",
        );
        let cull_args = compute(
            "blade draws",
            [None, None, None, Some(&cull_layout)],
            "blade_args",
        );
        let pose = compute(
            "blade pose",
            [None, None, None, Some(&pose_layout)],
            "blade_pose",
        );

        // ---- the draw: the list, the poses and the starts, a key by a dynamic offset ----
        let draw_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("blades"),
            entries: &[
                entry(9, storage(true), wgpu::ShaderStages::VERTEX),
                entry(11, storage(true), wgpu::ShaderStages::VERTEX),
                entry(12, storage(true), wgpu::ShaderStages::VERTEX),
                entry(
                    14,
                    wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: true,
                        min_binding_size: wgpu::BufferSize::new(16),
                    },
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
            vertex: wgpu::VertexState {
                module,
                entry_point: Some("blade_vs"),
                compilation_options: Default::default(),
                buffers: &[],
            },
            fragment: Some(wgpu::FragmentState {
                module,
                entry_point: Some("blade_fs"),
                compilation_options: Default::default(),
                targets: &[Some(format.into())],
            }),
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
        // a key's slot holds the key; its first blade is in the starts, which a remade table changes
        let mut slots = vec![0u32; (u64::from(KEYS) * SLOT_STRIDE / 4) as usize];
        for k in 0..KEYS as usize {
            slots[k * (SLOT_STRIDE / 4) as usize + 1] = k as u32;
        }
        let slot_buf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("blade keys"),
            contents: bytemuck::cast_slice(&slots),
            usage: wgpu::BufferUsages::UNIFORM,
        });
        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("blades"),
            layout: &draw_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 9,
                    resource: list.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 11,
                    resource: pose_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 12,
                    resource: starts_cur.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 14,
                    resource: wgpu::BindingResource::Buffer(wgpu::BufferBinding {
                        buffer: &slot_buf,
                        offset: 0,
                        size: wgpu::BufferSize::new(16),
                    }),
                },
            ],
        });
        let blades = Blades {
            listed: Rc::new(std::cell::Cell::new(0)),
            counts_read: device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("seen blades a key readback"),
                size: u64::from(KEYS) * 4,
                usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
                mapped_at_creation: false,
            }),
            counts_busy: Rc::new(std::cell::Cell::new(false)),
            count_now: std::cell::Cell::new(false),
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
            commit: std::cell::Cell::new(false),
            device: device.clone(),
            queue: queue.clone(),
            report: report.clone(),
            bake,
            scan,
            bake_bind,
            scan_bind,
            params,
            keys,
            starts_new,
            starts_cur,
            flag_read,
            flag: Rc::new(std::cell::RefCell::new(None)),
            eye_above: std::cell::Cell::new(eye_above),
            state: std::cell::RefCell::new(State {
                built: None,
                job: None,
            }),
            thin: std::cell::Cell::new(FINE_PX),
            table_level: std::cell::Cell::new(FINE_PX),
            threads: std::cell::Cell::new(0),
            last_yaw: std::cell::Cell::new(f32::NAN),
            quiet: std::cell::Cell::new(0),
        };
        // the first table: every bearing, at the thinning the phone's default zoom needs
        let first = Target {
            level: FINE_PX,
            centre: 0.0,
            half: std::f32::consts::PI,
            vis: std::f32::consts::PI,
        };
        blades.state.borrow_mut().job = Some(blades.begin(first));
        for _ in 0..200 {
            let waiting = blades.advance()?;
            finished(queue, report, "the blade table").await?;
            if blades.state.borrow().job.is_none() {
                return Ok(blades);
            }
            if waiting {
                // the readback arrives with the work done
                finished(queue, report, "the blade table's readback").await?;
            }
        }
        Err(JsValue::from_str(
            "bedrock: the blade table was not finished in 200 steps",
        ))
    }

    fn begin(&self, target: Target) -> Job {
        let eye = self.eye_above.get();
        let mut rings = Vec::new();
        for (k, end) in RING_END.iter().enumerate() {
            let before = if k == 0 { 0.0 } else { RING_END[k - 1] };
            if 0.8 * before >= REACH {
                continue;
            }
            let cell = CELL0 * (1u32 << k) as f32;
            let far = end.min(REACH);
            let half = (far / cell).ceil() as i32 + 1;
            let n = (DENSITY * cell * cell).round() as u32;
            let keep = keep_bound(target.level, (0.8 * before).max(0.05), eye);
            let nk = ((keep * n as f32 * 1.001).ceil() as u32 + 1).min(n);
            rings.push(Ring {
                k: k as u32,
                n,
                nk,
                cell,
                half,
                side: (2 * half) as u32,
            });
        }
        Job {
            target,
            rings,
            phase: Phase::Count(0),
        }
    }

    /// One step of the job in hand; true when it waits for the GPU's answer. An error ends the job (the table keeps its last blades).
    fn advance(&self) -> Result<bool, JsValue> {
        let r = self.step();
        if let Err(e) = &r {
            let mut st = self.state.borrow_mut();
            // the same target is not asked again until the view moves on
            st.built = st.job.as_ref().map(|j| j.target);
            st.job = None;
            self.quiet.set(90);
            say(
                &self.report,
                &format!("bedrock: the blade table could not be made: {e:?}"),
            );
        }
        r
    }

    fn step(&self) -> Result<bool, JsValue> {
        let mut st = self.state.borrow_mut();
        let Some(job) = st.job.as_mut() else {
            return Ok(false);
        };
        let target = job.target;
        let mut done = false;
        let mut retry: Option<Target> = None;
        let ring_pass = |ring: &Ring, scatter: bool| -> Result<(), JsValue> {
            let total = u64::from(ring.side) * u64::from(ring.side) * u64::from(ring.nk);
            if total > u64::from(u32::MAX) {
                return Err(JsValue::from_str(&format!("bedrock: ring {} of the grass has {total} candidate blades, more than a 32-bit index counts", ring.k)));
            }
            self.threads.set(self.threads.get() + total);
            let groups = total.div_ceil(64);
            let gx = groups.min(65535) as u32;
            let gy = groups.div_ceil(u64::from(gx.max(1))) as u32;
            if gy > 65535 {
                return Err(JsValue::from_str(&format!("bedrock: ring {} of the grass has {total} candidate blades, more than one dispatch holds", ring.k)));
            }
            let words: [u32; 12] = [
                ring.k,
                ring.n,
                ring.side,
                gx * 64,
                (-ring.half) as u32,
                u32::from(scatter),
                ring.nk,
                CAP,
                ring.cell.to_bits(),
                target.level.to_bits(),
                target.centre.to_bits(),
                target.half.to_bits(),
            ];
            self.queue
                .write_buffer(&self.params, 0, bytemuck::cast_slice(&words));
            let mut enc = self.device.create_command_encoder(&Default::default());
            {
                let mut p = enc.begin_compute_pass(&Default::default());
                p.set_pipeline(&self.bake);
                p.set_bind_group(0, &self.store_bind, &[]);
                p.set_bind_group(3, &self.bake_bind, &[]);
                p.dispatch_workgroups(gx, gy, 1);
            }
            self.queue.submit([enc.finish()]);
            Ok(())
        };
        let out = match job.phase {
            Phase::Count(i) => {
                if i == 0 {
                    let mut enc = self.device.create_command_encoder(&Default::default());
                    enc.clear_buffer(&self.keys, 0, None);
                    self.queue.submit([enc.finish()]);
                }
                ring_pass(&job.rings[i], false)?;
                job.phase = if i + 1 < job.rings.len() {
                    Phase::Count(i + 1)
                } else {
                    Phase::Scan
                };
                Ok(false)
            }
            Phase::Scan => {
                let mut enc = self.device.create_command_encoder(&Default::default());
                {
                    let mut p = enc.begin_compute_pass(&Default::default());
                    p.set_pipeline(&self.scan);
                    p.set_bind_group(3, &self.scan_bind, &[]);
                    p.dispatch_workgroups(1, 1, 1);
                }
                enc.copy_buffer_to_buffer(
                    &self.starts_new,
                    u64::from(KEYS) * 4,
                    &self.flag_read,
                    0,
                    8,
                );
                self.queue.submit([enc.finish()]);
                *self.flag.borrow_mut() = None;
                let cell = self.flag.clone();
                self.flag_read
                    .slice(..8)
                    .map_async(wgpu::MapMode::Read, move |r| {
                        *cell.borrow_mut() = Some(r.map_err(|e| format!("{e}")))
                    });
                job.phase = Phase::Wait;
                Ok(true)
            }
            Phase::Wait => {
                let Some(result) = self.flag.borrow_mut().take() else {
                    return Ok(true);
                };
                result.map_err(|e| {
                    JsValue::from_str(&format!("bedrock: mapping the blade counts: {e}"))
                })?;
                let (total, over) = {
                    let view = self.flag_read.slice(..8).get_mapped_range().map_err(|e| {
                        JsValue::from_str(&format!("bedrock: reading the blade counts: {e}"))
                    })?;
                    let w = bytemuck::cast_slice::<u8, u32>(&view);
                    (w[0], w[1])
                };
                self.flag_read.unmap();
                if over > 0 {
                    // too many to hold: first a table half an octave coarser (while still at least twice the density the zoom needs), then a
                    // narrower window (down to a third more than the view), is made instead
                    let coarser = Target { level: target.level * std::f32::consts::SQRT_2, ..target };
                    let floor = target.vis * 1.3 + DEGREE;
                    let narrower = Target { half: floor.max(target.vis + 0.6 * (target.half - target.vis)), ..target };
                    let instead = if coarser.level * HEADROOM <= self.thin.get() * 1.001 {
                        Some(coarser)
                    } else if target.half < std::f32::consts::PI - 0.01 && target.half > floor * 1.02 {
                        Some(narrower)
                    } else if coarser.level <= self.thin.get() * 1.001 {
                        // the table's cap (not the zoom) rules: no headroom, as a table made for the footprint alone
                        Some(coarser)
                    } else {
                        None
                    };
                    if let Some(t) = instead {
                        web_sys::console::info_1(&JsValue::from_str(&format!(
                            "bedrock: the view needs {over} blades at level {:.2e}, window {:.3}, over the {CAP}; made at level {:.2e}, window {:.3} instead",
                            target.level, target.half, t.level, t.half
                        )));
                        retry = instead;
                    }
                }
                if retry.is_some() {
                    Ok(false)
                } else {
                    if over > 0 {
                        return Err(JsValue::from_str(&format!(
                        "bedrock: the view needs {over} blades, over the {CAP} the table holds (level {:.2e} rad a pixel, window {:.2} rad); the last blades stay",
                        target.level, target.half
                    )));
                    }
                    web_sys::console::info_1(&JsValue::from_str(&format!(
                    "bedrock: the blade table holds {total} blades (level {:.2e} rad a pixel, {})",
                    target.level,
                    if target.half >= std::f32::consts::PI - 0.01 { "every bearing".to_string() } else { format!("{:.1} degrees about {:.1}", target.half.to_degrees() * 2.0, target.centre.to_degrees()) }
                )));
                    job.phase = Phase::Scatter(0);
                    Ok(false)
                }
            }
            Phase::Scatter(i) => {
                ring_pass(&job.rings[i], true)?;
                if i + 1 < job.rings.len() {
                    job.phase = Phase::Scatter(i + 1);
                } else {
                    done = true;
                }
                Ok(false)
            }
        };
        if let Some(t) = retry {
            st.job = Some(self.begin(t));
        }
        if done {
            self.commit.set(true);
            self.table_level.set(target.level);
            if target.level * HEADROOM > self.thin.get() {
                // made with less headroom than wanted (the cap): it is not asked again at once
                self.quiet.set(90);
            }
            st.built = Some(target);
            st.job = None;
        }
        out
    }

    /// The table a view needs, or none when the one built serves it. `px`: radians a pixel spans; `yaw`: the bearing looked toward;
    /// `lead`: how far it will turn in the next few frames; `vis`: the half width of the bearings the view shows.
    fn wanted(
        &self,
        built: Option<Target>,
        px: f32,
        yaw: f32,
        lead: f32,
        vis: f32,
    ) -> Option<Target> {
        let pi = std::f32::consts::PI;
        let whole = Target {
            level: FINE_PX,
            centre: 0.0,
            half: pi,
            vis: pi,
        };
        let Some(b) = built else { return Some(whole) };
        let b_whole = b.half >= pi - 0.01;
        // the default zoom: every bearing, the table made at the start (the zoom is back past it by a margin, and the view is not a narrow one)
        if vis >= pi - 0.1 || px >= if b_whole { WINDOW_FROM } else { WINDOW_BACK } {
            return if b_whole { None } else { Some(whole) };
        }
        // zoomed in: a table made for the bearings in view and a margin, at a whole octave finer than a quarter of the footprint
        let thin = thin_px(px);
        let halves = (2.0 * (AHEAD * FINE_PX / thin).log2()).ceil().max(2.0);
        let level = FINE_PX * 2f32.powf(-halves / 2.0);
        let half = (vis * (1.0 + MARGIN) + DEGREE + lead.abs()).min(pi);
        let target = Target {
            level,
            centre: yaw + lead,
            half,
            vis,
        };
        if b_whole {
            return Some(target);
        }
        let off = (yaw + lead - b.centre + pi).rem_euclid(2.0 * pi) - pi;
        let covered = off.abs() + vis <= b.half - EDGE * vis - 0.5 * DEGREE;
        // too near the zoom, or the window's edge near the view, or the table far finer than the zoom will need
        if b.level > thin / HEADROOM || !covered || b.level * 4.0 * AHEAD < thin {
            Some(target)
        } else {
            None
        }
    }

    /// Each frame: starts the next table when the view needs one, and runs the steps of the one in hand up to a budget of threads
    /// (the blades already listed stay drawn until the new table's are listed, and they are a subset of it).
    pub fn update(&self, px: f32, yaw: f32, pitch: f32, fov: f32, aspect: f32) {
        let tan_h = (fov * 0.5).tan() * aspect;
        let denom = pitch.cos() - (fov * 0.5).tan() * pitch.abs().sin();
        let vis = if denom > 0.05 {
            tan_h.atan2(denom)
        } else {
            std::f32::consts::PI
        };
        let last = self.last_yaw.replace(yaw);
        let pi = std::f32::consts::PI;
        let turned = if last.is_nan() {
            0.0
        } else {
            (yaw - last + pi).rem_euclid(2.0 * pi) - pi
        };
        let lead = (8.0 * turned).clamp(-MARGIN * vis, MARGIN * vis);
        // the blades are thinned at the view's footprint, held at the listed table's level when the table is behind
        let thin = thin_px(px).max(self.table_level.get());
        if thin != self.thin.get() {
            self.thin.set(thin);
        }
        self.queue.write_buffer(
            &self.uniforms,
            64,
            bytemuck::bytes_of(&[thin, 0.0, 0.0, 0.0f32]),
        );
        self.threads.set(0);
        {
            let mut st = self.state.borrow_mut();
            let quiet = self.quiet.get();
            self.quiet.set(quiet.saturating_sub(1));
            if st.job.is_none() && quiet == 0 {
                if let Some(t) = self.wanted(st.built, px, yaw, lead, vis) {
                    st.job = Some(self.begin(t));
                }
            }
        }
        while self.state.borrow().job.is_some() {
            if self.advance_told() || self.threads.get() >= THREADS_A_FRAME {
                break;
            }
        }
    }

    /// a step whose error `advance` has already told the page's messages
    /// (true when it waits for the GPU or failed)
    fn advance_told(&self) -> bool {
        match self.advance() {
            Ok(waiting) => waiting,
            Err(_) => {
                web_sys::console::error_1(&JsValue::from_str(
                    "bedrock: a blade table step failed (told above)",
                ));
                true
            }
        }
    }

    /// Before the frame's draw: lists the blades that are seen when the zoom or the table has changed (the eye never moves, so nothing
    /// else changes them), then poses each listed blade once, in the wind of the time last set.
    pub fn prepare(&self, enc: &mut wgpu::CommandEncoder) {
        let footprint = self.thin.get();
        let [gx, gy] = self.groups;
        let commit = self.commit.replace(false);
        if self.listed_at.get() != footprint || commit {
            self.listed_at.set(footprint);
            if commit {
                enc.copy_buffer_to_buffer(
                    &self.starts_new,
                    0,
                    &self.starts_cur,
                    0,
                    STARTS_WORDS * 4,
                );
            }
            enc.clear_buffer(&self.counts, 0, None);
            enc.clear_buffer(&self.list, 0, None);
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("blades: list"),
                timestamp_writes: None,
            });
            pass.set_pipeline(&self.cull);
            pass.set_bind_group(0, &self.store_bind, &[]);
            pass.set_bind_group(3, &self.cull_bind, &[]);
            pass.dispatch_workgroups(gx, gy, 1);
            pass.set_pipeline(&self.cull_args);
            pass.dispatch_workgroups(KEYS.div_ceil(64), 1, 1);
            drop(pass);
            if !self.counts_busy.get() {
                enc.copy_buffer_to_buffer(
                    &self.counts,
                    0,
                    &self.counts_read,
                    0,
                    u64::from(KEYS) * 4,
                );
                self.count_now.set(true);
            }
        }
        let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
            label: Some("blades: pose"),
            timestamp_writes: None,
        });
        pass.set_pipeline(&self.pose);
        pass.set_bind_group(3, &self.pose_bind, &[]);
        pass.dispatch_workgroups(gx, gy, 1);
    }

    /// After the frame's submit: asks how many blades were listed (for the page's counts; nothing that draws reads it).
    pub fn after_submit(&self) {
        if !self.count_now.replace(false) {
            return;
        }
        self.counts_busy.set(true);
        let (read, busy, listed, report) = (
            self.counts_read.clone(),
            self.counts_busy.clone(),
            self.listed.clone(),
            self.report.clone(),
        );
        self.counts_read
            .slice(..)
            .map_async(wgpu::MapMode::Read, move |r| {
                match r {
                    Ok(()) => {
                        match read.slice(..).get_mapped_range() {
                            Ok(view) => {
                                let n: u32 = bytemuck::cast_slice::<u8, u32>(&view).iter().sum();
                                if n != listed.get() {
                                    web_sys::console::info_1(&JsValue::from_str(&format!(
                                        "bedrock: {n} blades listed"
                                    )));
                                }
                                listed.set(n);
                            }
                            Err(e) => say(
                                &report,
                                &format!("bedrock: reading the listed blades' count: {e}"),
                            ),
                        }
                        read.unmap();
                    }
                    Err(e) => say(
                        &report,
                        &format!("bedrock: mapping the listed blades' count: {e}"),
                    ),
                }
                busy.set(false);
            });
    }

    /// The wind's rows at `t` seconds (Landfall's windRow and gustRows, in double precision: a gust's place keeps its bits).
    pub fn set_time(&self, queue: &wgpu::Queue, t: f64) {
        let b = WIND_FROM_DEG.to_radians();
        let carried: [f64; 4] = [
            WIND_SPEED * t / GUST_SIZES[0],
            WIND_SPEED * t / GUST_SIZES[1],
            WIND_SPEED * t / GUST_SIZES[2],
            0.01 * t,
        ];
        let whole = carried.map(f64::floor);
        let g = GrassU {
            wind: [
                WIND_SPEED as f32,
                (-b.sin()) as f32,
                b.cos() as f32,
                WIND_GUST,
            ],
            gust_int: whole.map(|w| w as i32),
            gust_frac: [0, 1, 2, 3].map(|i| (carried[i] - whole[i]) as f32),
            misc: [(t % 3600.0) as f32, HEIGHT[0], HEIGHT[1], WEATHER_WIND],
            thin: [0.0; 4],
        };
        queue.write_buffer(&self.uniforms, 0, &bytemuck::bytes_of(&g)[..64]);
    }

    /// Draws the sectors the view can see. yaw: the bearing looked toward (radians, from north, clockwise); fov: the view's height.
    pub fn draw(
        &self,
        pass: &mut wgpu::RenderPass<'_>,
        main_bind: &wgpu::BindGroup,
        yaw: f32,
        pitch: f32,
        fov: f32,
        aspect: f32,
    ) {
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
        let half = if denom > 0.05 {
            tan_h.atan2(denom) + 3.0 * sector
        } else {
            std::f32::consts::PI
        };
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
fn futures_channel_once() -> (
    impl FnOnce(Result<(), wgpu::BufferAsyncError>),
    impl std::future::Future<Output = Result<(), wgpu::BufferAsyncError>>,
) {
    let slot: Rc<
        std::cell::RefCell<(
            Option<Result<(), wgpu::BufferAsyncError>>,
            Option<std::task::Waker>,
        )>,
    > = Rc::new(std::cell::RefCell::new((None, None)));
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
