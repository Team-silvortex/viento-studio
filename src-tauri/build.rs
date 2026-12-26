fn main() {
    // desktop/prepare.mjs can add generated language modules after a
    // plain Cargo build. Track directory membership as well as known files.
    println!("cargo:rerun-if-changed=../desktop/ui");
    tauri_build::build()
}
