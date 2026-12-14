use crate::{CatalogError, Entry, MAX_DIRECTORY_BYTES, MAX_ENTRIES};
use rar_reader::{Archive as Rar, Error as RarError, Limits};
use sevenz_rust2::{Archive as SevenZip, BlockDecoder, Error as SevenZipError, Password};
use std::cell::Cell;
use std::collections::HashSet;
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::Path;

const MIB: u64 = 1024 * 1024;
const MAX_PAGE: u64 = 96 * MIB;
const MAX_SOLID_BLOCK: u64 = 256 * MIB;
const MAX_HEADER_KIB: usize = 1024;
const MAX_DECODER_KIB: usize = 64 * 1024;
const MAX_DECODERS_PER_BLOCK: usize = 4;

struct Budget<'a> {
    cancelled: &'a dyn Fn() -> bool,
    remaining: Cell<u64>,
    limit_hit: Cell<bool>,
}

impl<'a> Budget<'a> {
    fn new(cancelled: &'a dyn Fn() -> bool, bytes: u64) -> Self {
        Self {
            cancelled,
            remaining: Cell::new(bytes),
            limit_hit: Cell::new(false),
        }
    }

    fn check(&self) -> Result<(), CatalogError> {
        if (self.cancelled)() {
            Err(CatalogError::Cancelled)
        } else if self.limit_hit.get() {
            Err(CatalogError::LimitExceeded)
        } else {
            Ok(())
        }
    }

    fn check_io(&self) -> io::Result<()> {
        self.check().map_err(|error| io::Error::other(error.code()))
    }
}

struct ArchiveInput<'a> {
    file: File,
    budget: &'a Budget<'a>,
}

impl Read for ArchiveInput<'_> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.budget.check_io()?;
        if buf.is_empty() {
            return Ok(0);
        }
        let left = self.budget.remaining.get();
        if left == 0 {
            self.budget.limit_hit.set(true);
            return self.budget.check_io().map(|()| 0);
        }
        let maximum = (buf.len() as u64).min(left) as usize;
        let size = self.file.read(&mut buf[..maximum])?;
        self.budget.remaining.set(left - size as u64);
        Ok(size)
    }
}

impl Seek for ArchiveInput<'_> {
    fn seek(&mut self, position: SeekFrom) -> io::Result<u64> {
        self.budget.check_io()?;
        self.file.seek(position)
    }
}

fn input<'a>(path: &Path, budget: &'a Budget<'a>) -> Result<ArchiveInput<'a>, CatalogError> {
    budget.check()?;
    if !path.metadata()?.is_file() {
        return Err(CatalogError::Unsupported);
    }
    let file = File::open(path)?;
    if !file.metadata()?.is_file() {
        return Err(CatalogError::Unsupported);
    }
    Ok(ArchiveInput { file, budget })
}

fn archive_error<T>(
    budget: &Budget<'_>,
    result: Result<T, CatalogError>,
) -> Result<T, CatalogError> {
    budget.check()?;
    result
}

fn rar_error(error: RarError) -> CatalogError {
    match error {
        RarError::Limit(_) => CatalogError::LimitExceeded,
        RarError::Unsupported(_) | RarError::MissingVolume(_) | RarError::NotFirstVolume => {
            CatalogError::Unsupported
        }
        RarError::Output(error) => error.into(),
        _ => CatalogError::Corrupt,
    }
}

fn sevenzip_error(error: SevenZipError) -> CatalogError {
    match error {
        SevenZipError::MaxMemLimited { .. }
        | SevenZipError::EntryLimitExceeded { .. }
        | SevenZipError::TotalSizeLimitExceeded { .. } => CatalogError::LimitExceeded,
        SevenZipError::Unsupported(_)
        | SevenZipError::UnsupportedVersion { .. }
        | SevenZipError::ExternalUnsupported
        | SevenZipError::UnsupportedCompressionMethod(_)
        | SevenZipError::PasswordRequired => CatalogError::Unsupported,
        _ => CatalogError::Corrupt,
    }
}

fn open_rar<'a>(
    source: ArchiveInput<'a>,
    budget: &Budget<'_>,
) -> Result<Rar<ArchiveInput<'a>>, CatalogError> {
    let mut limits = Limits::default();
    limits.max_entries = u32::from(MAX_ENTRIES);
    limits.max_volumes = 1;
    limits.sfx_search = 0;
    limits.max_entry_size = MAX_PAGE;
    limits.max_total_size = MAX_SOLID_BLOCK;
    limits.max_memory = MAX_DECODER_KIB as u64 * 1024;
    archive_error(budget, Rar::with_limits(source, limits).map_err(rar_error))
}

fn check_rar_support(archive: &Rar<ArchiveInput<'_>>) -> Result<(), CatalogError> {
    let rar4 = archive.format() == rar_reader::Format::Rar4;
    if archive.is_multi_volume()
        || archive.entries().iter().any(|entry| {
            entry.encrypted || (rar4 && entry.solid) || (!rar4 && entry.unpack_version > 50)
        })
    {
        return Err(CatalogError::Unsupported);
    }
    Ok(())
}

fn open_sevenzip(
    source: &mut ArchiveInput<'_>,
    budget: &Budget<'_>,
) -> Result<SevenZip, CatalogError> {
    let archive = archive_error(
        budget,
        SevenZip::read_with_memory_limit(source, &Password::empty(), MAX_HEADER_KIB)
            .map_err(sevenzip_error),
    )?;
    if archive.files.len() > usize::from(MAX_ENTRIES) {
        return Err(CatalogError::LimitExceeded);
    }
    Ok(archive)
}

fn is_regular_sevenzip(entry: &sevenz_rust2::ArchiveEntry) -> bool {
    let attributes = entry.windows_attributes();
    let unix_type = (attributes >> 16) & 0xf000;
    !entry.is_directory()
        && !entry.is_anti_item()
        && attributes & 0x400 == 0
        && matches!(unix_type, 0 | 0x8000)
}

fn safe_name(name: &str) -> bool {
    !name.contains(['\\', ':', '\0'])
        && name.split('/').all(|part| !matches!(part, "" | "." | ".."))
}

fn collect<'a>(
    entries: impl Iterator<Item = (&'a str, u64, u64)>,
    budget: &Budget<'_>,
) -> Result<Vec<Entry>, CatalogError> {
    let mut seen = HashSet::new();
    let mut name_bytes = 0;
    let mut catalog = Vec::new();
    for (name, packed, unpacked) in entries {
        budget.check()?;
        if !safe_name(name) {
            continue;
        }
        name_bytes += name.len();
        if name_bytes > MIB as usize {
            return Err(CatalogError::LimitExceeded);
        }
        if !seen.insert(name) {
            return Err(CatalogError::Unsupported);
        }
        catalog.push(Entry {
            file_name: name.to_owned(),
            compressed_size: u32::try_from(packed).unwrap_or(u32::MAX),
            uncompressed_size: u32::try_from(unpacked).unwrap_or(u32::MAX),
        });
    }
    Ok(catalog)
}

pub fn catalog_additional(
    path: &Path,
    format: &str,
    cancelled: impl Fn() -> bool,
) -> Result<Vec<Entry>, CatalogError> {
    let budget = Budget::new(&cancelled, u64::from(MAX_DIRECTORY_BYTES));
    let mut source = input(path, &budget)?;
    match format {
        "rar" => {
            let archive = open_rar(source, &budget)?;
            check_rar_support(&archive)?;
            collect(
                archive
                    .entries()
                    .iter()
                    .filter(|entry| entry.is_file())
                    .map(|entry| (entry.name.as_str(), entry.packed_size, entry.size)),
                &budget,
            )
        }
        "7z" => {
            let archive = open_sevenzip(&mut source, &budget)?;
            if (0..archive.files.len()).any(|i| archive.is_file_encrypted(i)) {
                return Err(CatalogError::Unsupported);
            }
            collect(
                archive
                    .files
                    .iter()
                    .filter(|entry| is_regular_sevenzip(entry))
                    .map(|entry| (entry.name(), entry.compressed_size, entry.size())),
                &budget,
            )
        }
        _ => Err(CatalogError::Unsupported),
    }
}

fn matching_index<'a>(
    names: impl Iterator<Item = (usize, &'a str)>,
    requested: &str,
) -> Result<usize, CatalogError> {
    let mut matches = names.filter(|(_, name)| *name == requested);
    let (index, _) = matches.next().ok_or(CatalogError::MissingEntry)?;
    if matches.next().is_some() {
        return Err(CatalogError::Unsupported);
    }
    Ok(index)
}

struct PageOutput<'a> {
    writer: &'a mut dyn Write,
    budget: &'a Budget<'a>,
    remaining: u64,
}

impl Write for PageOutput<'_> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.budget.check_io()?;
        if buf.len() as u64 > self.remaining {
            self.budget.limit_hit.set(true);
            return self.budget.check_io().map(|()| 0);
        }
        let written = self.writer.write(buf)?;
        self.remaining -= written as u64;
        Ok(written)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.writer.flush()
    }
}

fn ensure_size(size: u64, max: u64) -> Result<(), CatalogError> {
    if size > max {
        Err(CatalogError::LimitExceeded)
    } else {
        Ok(())
    }
}

pub fn extract_additional(
    path: &Path,
    format: &str,
    requested: &str,
    writer: &mut dyn Write,
    cancelled: impl Fn() -> bool,
) -> Result<(), CatalogError> {
    if !safe_name(requested) {
        return Err(CatalogError::MissingEntry);
    }
    let budget = Budget::new(&cancelled, u64::from(MAX_DIRECTORY_BYTES));
    let mut source = input(path, &budget)?;
    let mut output = PageOutput {
        writer,
        budget: &budget,
        remaining: MAX_PAGE,
    };
    match format {
        "rar" => {
            let mut archive = open_rar(source, &budget)?;
            check_rar_support(&archive)?;
            let entries = archive.entries();
            let index = matching_index(
                entries
                    .iter()
                    .enumerate()
                    .filter(|(_, entry)| entry.is_file())
                    .map(|(i, entry)| (i, entry.name.as_str())),
                requested,
            )?;
            ensure_size(entries[index].size, MAX_PAGE)?;
            ensure_size(entries[index].packed_size, MAX_PAGE)?;
            let mut unpacked = 0u64;
            for entry in entries[..=index].iter().rev() {
                unpacked = unpacked.saturating_add(entry.size);
                if !entry.solid {
                    break;
                }
            }
            ensure_size(unpacked, MAX_SOLID_BLOCK)?;
            budget.remaining.set(MAX_SOLID_BLOCK);
            archive_error(
                &budget,
                archive.extract(index, &mut output).map_err(rar_error),
            )?;
        }
        "7z" => {
            let archive = open_sevenzip(&mut source, &budget)?;
            let index = matching_index(
                archive
                    .files
                    .iter()
                    .enumerate()
                    .filter(|(_, entry)| is_regular_sevenzip(entry))
                    .map(|(i, entry)| (i, entry.name())),
                requested,
            )?;
            if archive.is_file_encrypted(index) {
                return Err(CatalogError::Unsupported);
            }
            let entry = &archive.files[index];
            ensure_size(entry.size(), MAX_PAGE)?;
            ensure_size(entry.compressed_size, MAX_PAGE)?;
            let block = archive.stream_map.file_block_index[index].ok_or(CatalogError::Corrupt)?;
            let block_info = &archive.blocks[block];
            ensure_size(block_info.get_unpack_size(), MAX_SOLID_BLOCK)?;
            if block_info.coders.len() > MAX_DECODERS_PER_BLOCK {
                return Err(CatalogError::LimitExceeded);
            }
            budget.remaining.set(MAX_SOLID_BLOCK);
            let password = Password::empty();
            let decoder = BlockDecoder::new_with_memory_limit(
                1,
                MAX_DECODER_KIB,
                block,
                &archive,
                &password,
                &mut source,
            );
            let mut found = false;
            let mut decoded = 0;
            let result = decoder.for_each_entries(&mut |entry, reader| {
                budget.check_io()?;
                let selected = entry.name() == requested;
                let mut buf = [0; 32 * 1024];
                loop {
                    budget.check_io()?;
                    let size = reader.read(&mut buf)?;
                    if size == 0 {
                        break;
                    }
                    decoded += size as u64;
                    if decoded > MAX_SOLID_BLOCK {
                        budget.limit_hit.set(true);
                        budget.check_io()?;
                    }
                    if selected {
                        output.write_all(&buf[..size])?;
                    }
                }
                found = selected;
                Ok(!selected)
            });
            archive_error(&budget, result.map_err(sevenzip_error))?;
            if !found {
                return Err(CatalogError::MissingEntry);
            }
        }
        _ => return Err(CatalogError::Unsupported),
    }
    budget.check()?;
    output.flush()?;
    Ok(())
}

pub fn verify_additional(
    path: &Path,
    format: &str,
    cancelled: impl Fn() -> bool,
) -> Result<u32, CatalogError> {
    let budget = Budget::new(&cancelled, MAX_SOLID_BLOCK + u64::from(MAX_DIRECTORY_BYTES));
    let mut source = input(path, &budget)?;
    let mut total = 0u64;
    let mut count = 0;
    match format {
        "rar" => {
            let mut archive = open_rar(source, &budget)?;
            check_rar_support(&archive)?;
            for index in 0..archive.entries().len() {
                budget.check()?;
                let entry = &archive.entries()[index];
                if !entry.is_file() {
                    continue;
                }
                ensure_size(entry.size, MAX_PAGE)?;
                ensure_size(entry.packed_size, MAX_PAGE)?;
                total = total.saturating_add(entry.size);
                ensure_size(total, MAX_SOLID_BLOCK)?;
                archive_error(&budget, archive.test(index).map_err(rar_error))?;
                count += 1;
            }
        }
        "7z" => {
            let archive = open_sevenzip(&mut source, &budget)?;
            if (0..archive.files.len()).any(|i| archive.is_file_encrypted(i)) {
                return Err(CatalogError::Unsupported);
            }
            let password = Password::empty();
            for (index, block) in archive.blocks.iter().enumerate() {
                budget.check()?;
                total = total.saturating_add(block.get_unpack_size());
                ensure_size(total, MAX_SOLID_BLOCK)?;
                if block.coders.len() > MAX_DECODERS_PER_BLOCK {
                    return Err(CatalogError::LimitExceeded);
                }
                let decoder = BlockDecoder::new_with_memory_limit(
                    1,
                    MAX_DECODER_KIB,
                    index,
                    &archive,
                    &password,
                    &mut source,
                );
                let result = decoder.for_each_entries(&mut |entry, reader| {
                    if entry.size() > MAX_PAGE || entry.compressed_size > MAX_PAGE {
                        budget.limit_hit.set(true);
                        budget.check_io()?;
                    }
                    let mut buf = [0; 32 * 1024];
                    loop {
                        budget.check_io()?;
                        if reader.read(&mut buf)? == 0 {
                            break;
                        }
                    }
                    if is_regular_sevenzip(entry) {
                        count += 1;
                    }
                    Ok(true)
                });
                archive_error(&budget, result.map_err(sevenzip_error))?;
            }
        }
        _ => return Err(CatalogError::Unsupported),
    }
    if count == 0 {
        return Err(CatalogError::MissingEntry);
    }
    budget.check()?;
    Ok(count)
}
