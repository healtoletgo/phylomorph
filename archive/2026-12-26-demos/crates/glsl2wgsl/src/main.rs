//! Build-time translator: a compute shader in GLSL on stdin, its WGSL on stdout (naga, the translator inside wgpu).
//! Any parse or validation error goes to stderr with a non-zero exit, so the build says it.
use std::io::{Read, Write};
use std::process::exit;

fn main() {
    let mut src = String::new();
    if let Err(e) = std::io::stdin().read_to_string(&mut src) {
        eprintln!("glsl2wgsl: could not read stdin: {e}");
        exit(2);
    }
    let mut frontend = naga::front::glsl::Frontend::default();
    let module = match frontend.parse(&naga::front::glsl::Options::from(naga::ShaderStage::Compute), &src) {
        Ok(m) => m,
        Err(e) => {
            eprintln!("glsl2wgsl: GLSL parse error:\n{}", e.emit_to_string(&src));
            exit(1);
        }
    };
    let info = match naga::valid::Validator::new(naga::valid::ValidationFlags::all(), naga::valid::Capabilities::all())
        .validate(&module)
    {
        Ok(i) => i,
        Err(e) => {
            eprintln!("glsl2wgsl: validation error: {}", e.emit_to_string(&src));
            exit(1);
        }
    };
    match naga::back::wgsl::write_string(&module, &info, naga::back::wgsl::WriterFlags::empty()) {
        Ok(s) => {
            if let Err(e) = std::io::stdout().write_all(s.as_bytes()) {
                eprintln!("glsl2wgsl: could not write stdout: {e}");
                exit(2);
            }
        }
        Err(e) => {
            eprintln!("glsl2wgsl: WGSL write error: {e}");
            exit(1);
        }
    }
}
