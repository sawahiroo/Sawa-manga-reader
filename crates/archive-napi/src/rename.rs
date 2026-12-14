use std::io;

#[cfg(target_os = "linux")]
pub fn without_replace(from: &str, to: &str) -> io::Result<()> {
    use std::ffi::CString;
    let from = CString::new(from)?;
    let to = CString::new(to)?;
    // Both strings remain valid for the duration of the system call.
    let result = unsafe {
        libc::renameat2(
            libc::AT_FDCWD,
            from.as_ptr(),
            libc::AT_FDCWD,
            to.as_ptr(),
            libc::RENAME_NOREPLACE,
        )
    };
    if result == 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

#[cfg(windows)]
pub fn without_replace(from: &str, to: &str) -> io::Result<()> {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn MoveFileExW(from: *const u16, to: *const u16, flags: u32) -> i32;
    }
    fn wide(path: &str) -> io::Result<Vec<u16>> {
        if path.contains('\0') {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "NUL in path"));
        }
        Ok(path.encode_utf16().chain(std::iter::once(0)).collect())
    }
    let from = wide(from)?;
    let to = wide(to)?;
    const MOVEFILE_WRITE_THROUGH: u32 = 8;
    // The UTF-16 paths are terminated, and neither replacement nor copying is enabled.
    if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), MOVEFILE_WRITE_THROUGH) } != 0 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
pub fn without_replace(_from: &str, _to: &str) -> io::Result<()> {
    Err(io::Error::new(
        io::ErrorKind::Unsupported,
        "atomic no-replace rename unavailable",
    ))
}
