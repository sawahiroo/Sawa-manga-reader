#![forbid(unsafe_code)]

use std::fs::{self, File};
use std::io::{self, Read, Seek, SeekFrom};
use std::path::Path;

mod formats;
pub use formats::{catalog_additional, extract_additional, verify_additional};

const END_SIGNATURE: &[u8] = b"PK\x05\x06";
const ENTRY_SIGNATURE: &[u8] = b"PK\x01\x02";
const END_BYTES: usize = 22;
const ENTRY_BYTES: usize = 46;
const MAX_DIRECTORY_BYTES: u32 = 32 * 1024 * 1024;
const MAX_ENTRIES: u16 = 16_384;

#[derive(Debug, PartialEq, Eq)]
pub enum CatalogError {
    Io,
    Corrupt,
    Unsupported,
    LimitExceeded,
    Cancelled,
    MissingEntry,
}

impl CatalogError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Io => "ARCHIVE_IO",
            Self::Corrupt => "ARCHIVE_CORRUPT",
            Self::Unsupported => "ARCHIVE_UNSUPPORTED",
            Self::LimitExceeded => "ARCHIVE_LIMIT",
            Self::Cancelled => "ARCHIVE_CANCELLED",
            Self::MissingEntry => "ARCHIVE_ENTRY_NOT_FOUND",
        }
    }
}

impl From<io::Error> for CatalogError {
    fn from(error: io::Error) -> Self {
        if error.kind() == io::ErrorKind::UnexpectedEof {
            Self::Corrupt
        } else {
            Self::Io
        }
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct Entry {
    pub file_name: String,
    pub compressed_size: u32,
    pub uncompressed_size: u32,
}

pub fn catalog_file(path: &Path, cancelled: impl Fn() -> bool) -> Result<Vec<Entry>, CatalogError> {
    check_cancelled(&cancelled)?;
    if !fs::metadata(path)?.is_file() {
        return Err(CatalogError::Unsupported);
    }
    let mut file = File::open(path)?;
    catalog_with_cancellation(&mut file, cancelled)
}

fn le16(bytes: &[u8], offset: usize) -> u16 {
    u16::from_le_bytes([bytes[offset], bytes[offset + 1]])
}

fn le32(bytes: &[u8], offset: usize) -> u32 {
    u32::from_le_bytes([
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3],
    ])
}

pub fn catalog(reader: &mut (impl Read + Seek)) -> Result<Vec<Entry>, CatalogError> {
    catalog_with_cancellation(reader, || false)
}

fn check_cancelled(cancelled: &impl Fn() -> bool) -> Result<(), CatalogError> {
    if cancelled() {
        Err(CatalogError::Cancelled)
    } else {
        Ok(())
    }
}

pub fn catalog_with_cancellation(
    reader: &mut (impl Read + Seek),
    cancelled: impl Fn() -> bool,
) -> Result<Vec<Entry>, CatalogError> {
    check_cancelled(&cancelled)?;
    let file_size = reader.seek(SeekFrom::End(0))?;
    let tail_size = file_size.min((END_BYTES + u16::MAX as usize) as u64) as usize;
    if tail_size < END_BYTES {
        return Err(CatalogError::Corrupt);
    }
    let mut tail = vec![0; tail_size];
    let tail_start = file_size - tail_size as u64;
    reader.seek(SeekFrom::Start(tail_start))?;
    reader.read_exact(&mut tail)?;
    let end = (0..=tail_size - END_BYTES)
        .rev()
        .find(|&offset| {
            &tail[offset..offset + 4] == END_SIGNATURE
                && offset + END_BYTES + le16(&tail, offset + 20) as usize == tail_size
        })
        .ok_or(CatalogError::Corrupt)?;
    let end_record = &tail[end..end + END_BYTES];
    let entry_count = le16(end_record, 10);
    let directory_size = le32(end_record, 12);
    let directory_start = le32(end_record, 16);
    if le16(end_record, 4) != 0
        || le16(end_record, 6) != 0
        || le16(end_record, 8) != entry_count
        || entry_count == u16::MAX
        || directory_size == u32::MAX
        || directory_start == u32::MAX
    {
        return Err(CatalogError::Unsupported);
    }
    if directory_size > MAX_DIRECTORY_BYTES || entry_count > MAX_ENTRIES {
        return Err(CatalogError::LimitExceeded);
    }
    if u64::from(directory_start) + u64::from(directory_size) != tail_start + end as u64
        || usize::from(entry_count) * ENTRY_BYTES > directory_size as usize
    {
        return Err(CatalogError::Corrupt);
    }
    let mut directory = vec![0; directory_size as usize];
    reader.seek(SeekFrom::Start(u64::from(directory_start)))?;
    for chunk in directory.chunks_mut(64 * 1024) {
        check_cancelled(&cancelled)?;
        reader.read_exact(chunk)?;
    }
    parse_directory(&directory, entry_count, directory_start, cancelled)
}

fn parse_directory(
    mut directory: &[u8],
    entry_count: u16,
    directory_start: u32,
    cancelled: impl Fn() -> bool,
) -> Result<Vec<Entry>, CatalogError> {
    let mut entries = Vec::with_capacity(entry_count.into());
    for _ in 0..entry_count {
        check_cancelled(&cancelled)?;
        let header = directory.get(..ENTRY_BYTES).ok_or(CatalogError::Corrupt)?;
        if &header[..4] != ENTRY_SIGNATURE {
            return Err(CatalogError::Corrupt);
        }
        let name_end = ENTRY_BYTES + le16(header, 28) as usize;
        let entry_end = name_end + le16(header, 30) as usize + le16(header, 32) as usize;
        let record = directory.get(..entry_end).ok_or(CatalogError::Corrupt)?;
        let name = &record[ENTRY_BYTES..name_end];
        let compressed_size = le32(header, 20);
        let uncompressed_size = le32(header, 24);
        let local_offset = le32(header, 42);
        let flags = le16(header, 8);
        if flags & 1 != 0
            || (flags & (1 << 11) == 0 && !name.is_ascii())
            || le16(header, 34) != 0
            || compressed_size == u32::MAX
            || uncompressed_size == u32::MAX
            || local_offset == u32::MAX
        {
            return Err(CatalogError::Unsupported);
        }
        if u64::from(local_offset) + 30 + u64::from(compressed_size) > u64::from(directory_start) {
            return Err(CatalogError::Corrupt);
        }
        let name = std::str::from_utf8(name).map_err(|_| CatalogError::Corrupt)?;
        if name.is_empty()
            || name.starts_with('/')
            || name.contains(['\\', ':', '\0'])
            || name.split('/').any(|part| part == "..")
        {
            return Err(CatalogError::Unsupported);
        }
        entries.push(Entry {
            file_name: name.to_owned(),
            compressed_size,
            uncompressed_size,
        });
        directory = &directory[entry_end..];
    }
    if !directory.is_empty() {
        return Err(CatalogError::Unsupported);
    }
    check_cancelled(&cancelled)?;
    Ok(entries)
}
