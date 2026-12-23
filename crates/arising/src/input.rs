// Validate packed browser observations before changing any cached state.
use wasm_bindgen::JsError;

pub fn length(operation: &str, expected: &str, got: usize) -> JsError {
    JsError::new(&format!(
        "{operation} expected {expected} numbers, received {got}. Check the observation layout."
    ))
}

pub fn check<T: Copy + Into<f64>>(
    operation: &str,
    values: &[T],
    fields: &[&str],
) -> Result<(), JsError> {
    for (&value, &field) in values.iter().zip(fields) {
        let n = value.into();
        let rule = match field {
            // A zero-degree field deliberately uses infinite focal length.
            "focal" if n == f64::INFINITY => continue,
            "fov" if !(n > 0. && n < 180.) => "degrees above 0 and below 180",
            _ if !(n as f32).is_finite() => "a finite number",
            "width" | "height" | "focal" if n as f32 <= 0. => "a positive number",
            "projection" if ![0., 1., 2., 3.].contains(&n) => "a lens index from 0 to 3",
            "latitude" | "sun elevation" | "elevation angle" if n.abs() > 90. => {
                "degrees between -90 and 90"
            }
            "wind speed" if n < 0. => "0 or more metres per second",
            "gust amount" if !(0. ..=1.).contains(&n) => "0 to 1",
            "indexed" | "logarithmic" | "band" | "snow cover" if n != 0. && n != 1. => "0 or 1",
            _ => continue,
        };
        return Err(JsError::new(&format!(
            "{operation} received {field} = {n}. Supply {rule}."
        )));
    }
    Ok(())
}

/// The view every class shares: size, yaw and pitch, then a field of view in degrees
/// (`eye` false) or a focal length in pixels and a lens index (`eye` true).
pub fn view(eye: bool, [w, h, yaw, pitch, lens, mode]: [f64; 6]) -> crate::sky::View {
    let mut view = crate::sky::View::new(w as f32, h as f32, yaw as f32, pitch as f32);
    if eye {
        view.eye(lens as f32, mode as f32);
    } else {
        view.lens(lens as f32);
    }
    view
}

/// The label of the lens number: a field of view in degrees or an eye's focal length in pixels.
pub fn lens(eye: bool) -> &'static str {
    if eye {
        "focal"
    } else {
        "fov"
    }
}

pub fn sun(operation: &str, angles: &[f64]) -> Result<(), JsError> {
    check(operation, angles, &["sun bearing", "sun elevation"])
}

pub fn direction(operation: &str, values: &[f32]) -> Result<glam::Vec3, JsError> {
    let &[x, y, z] = values else {
        return Err(length(operation, "3", values.len()));
    };
    glam::Vec3::new(x, y, z).try_normalize().ok_or_else(|| {
        JsError::new(&format!(
      "{operation} received [{x}, {y}, {z}]. Supply a finite nonzero direction [east, up, north]."
    ))
    })
}
