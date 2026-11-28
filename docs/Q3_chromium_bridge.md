Q: What does committing to the Chromium bridge entail when running Rust?

A: Since the host is Rust, use Rust-native Chromium integration — chromiumoxide (CDP client) or CEF Rust bindings (e.g., cef-sys) instead of a C++ bridge crate. No C++ tree needed; the bridge is a thin Rust FFI layer over CDP or embedded CEF. This is the answer already: running Rust means the bridge is Rust, not C++.