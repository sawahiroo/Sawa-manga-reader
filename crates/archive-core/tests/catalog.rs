use sawa_archive_core::{catalog, catalog_with_cancellation, CatalogError, Entry};
use std::cell::Cell;
use std::io::Cursor;

fn fixture(name: &[u8]) -> Vec<u8> {
    let mut bytes = vec![0; 31 + name.len()];
    bytes[..4].copy_from_slice(b"PK\x03\x04");
    bytes[26..28].copy_from_slice(&(name.len() as u16).to_le_bytes());
    bytes[30..30 + name.len()].copy_from_slice(name);
    let directory_start = bytes.len() as u32;
    let mut header = [0; 46];
    header[..4].copy_from_slice(b"PK\x01\x02");
    header[8..10].copy_from_slice(&(1u16 << 11).to_le_bytes());
    header[20..24].copy_from_slice(&1u32.to_le_bytes());
    header[24..28].copy_from_slice(&1u32.to_le_bytes());
    header[28..30].copy_from_slice(&(name.len() as u16).to_le_bytes());
    bytes.extend(header);
    bytes.extend(name);

    let mut end = [0; 22];
    end[..4].copy_from_slice(b"PK\x05\x06");
    end[8..10].copy_from_slice(&1u16.to_le_bytes());
    end[10..12].copy_from_slice(&1u16.to_le_bytes());
    end[12..16].copy_from_slice(&((46 + name.len()) as u32).to_le_bytes());
    end[16..20].copy_from_slice(&directory_start.to_le_bytes());
    bytes.extend(end);
    bytes
}

#[test]
fn reads_a_unicode_name_and_sizes() {
    let name = "日本語/page 2.png";
    assert_eq!(
        catalog(&mut Cursor::new(fixture(name.as_bytes()))),
        Ok(vec![Entry {
            file_name: name.into(),
            compressed_size: 1,
            uncompressed_size: 1
        }])
    );
}

#[test]
fn stops_before_parsing_entries_when_cancelled_after_the_directory_read() {
    let checks = Cell::new(0);
    let cancelled = || {
        checks.set(checks.get() + 1);
        checks.get() == 3
    };
    assert_eq!(
        catalog_with_cancellation(&mut Cursor::new(fixture(b"page.png")), cancelled),
        Err(CatalogError::Cancelled)
    );
    assert_eq!(checks.get(), 3);
}

#[test]
fn rejects_truncations_and_invalid_entry_lengths() {
    let mut bytes = fixture(b"page.png");
    for end in 0..bytes.len() {
        assert!(catalog(&mut Cursor::new(&bytes[..end])).is_err());
    }
    let bad_name_offset = 31 + b"page.png".len() + 28;
    bytes[bad_name_offset..bad_name_offset + 2].copy_from_slice(&200u16.to_le_bytes());
    assert_eq!(catalog(&mut Cursor::new(bytes)), Err(CatalogError::Corrupt));
}

#[test]
fn declines_unsafe_names_and_multi_disk_archives() {
    for name in ["../page.png", "/page.png", "C:/page.png"] {
        assert_eq!(
            catalog(&mut Cursor::new(fixture(name.as_bytes()))),
            Err(CatalogError::Unsupported)
        );
    }
    let mut bytes = fixture(b"page.png");
    let disk = bytes.len() - 22 + 4;
    bytes[disk] = 1;
    assert_eq!(
        catalog(&mut Cursor::new(bytes)),
        Err(CatalogError::Unsupported)
    );
}

#[test]
fn enforces_directory_byte_and_entry_count_budgets_before_allocating() {
    let mut bytes = fixture(b"page.png");
    let end = bytes.len() - 22;
    bytes[end + 12..end + 16].copy_from_slice(&(33 * 1024 * 1024u32).to_le_bytes());
    assert_eq!(
        catalog(&mut Cursor::new(bytes)),
        Err(CatalogError::LimitExceeded)
    );

    let mut bytes = fixture(b"page.png");
    bytes[end + 8..end + 10].copy_from_slice(&20_000u16.to_le_bytes());
    bytes[end + 10..end + 12].copy_from_slice(&20_000u16.to_le_bytes());
    assert_eq!(
        catalog(&mut Cursor::new(bytes)),
        Err(CatalogError::LimitExceeded)
    );
}
