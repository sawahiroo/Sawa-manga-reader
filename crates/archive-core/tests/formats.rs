use sawa_archive_core::{catalog_additional, extract_additional, CatalogError};
use std::path::PathBuf;

fn fixture(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../tests/fixtures/archive-formats")
        .join(name)
}

#[test]
fn extracts_a_unicode_page_inside_each_solid_format() {
    for (name, format) in [("comic-solid.rar", "rar"), ("comic-solid.7z", "7z")] {
        let archive = fixture(name);
        let target = "pages 日本語/2 é.png";
        let entries = catalog_additional(&archive, format, || false).unwrap();
        assert!(entries.iter().any(|entry| entry.file_name == target));
        let mut page = Vec::new();
        extract_additional(&archive, format, target, &mut page, || false).unwrap();
        assert_eq!(&page[..8], b"\x89PNG\r\n\x1a\n");
        assert_eq!(&page[16..20], &2u32.to_be_bytes());
    }
}

#[test]
fn extracts_a_compressed_unicode_rar4_page() {
    let mut page = Vec::new();
    extract_additional(
        &fixture("comic-rar4.rar"),
        "rar",
        "pages 日本語/10 é.png",
        &mut page,
        || false,
    )
    .unwrap();
    assert_eq!(&page[16..20], &10u32.to_be_bytes());
}

#[test]
fn refuses_encrypted_catalogues_and_stops_before_writing_an_oversized_page() {
    for (suffix, format) in [("rar", "rar"), ("7z", "7z")] {
        assert_eq!(
            catalog_additional(
                &fixture(&format!("encrypted-header.{suffix}")),
                format,
                || false
            ),
            Err(CatalogError::Unsupported)
        );
        let mut page = Vec::new();
        assert_eq!(
            extract_additional(
                &fixture(&format!("page-limit.{suffix}")),
                format,
                "large.png",
                &mut page,
                || false,
            ),
            Err(CatalogError::LimitExceeded)
        );
        assert!(page.is_empty());
    }
}

#[test]
fn rejects_an_oversized_7z_solid_block_even_for_a_small_page() {
    let mut page = Vec::new();
    assert_eq!(
        extract_additional(
            &fixture("solid-limit.7z"),
            "7z",
            "pages 日本語/2 é.png",
            &mut page,
            || false,
        ),
        Err(CatalogError::LimitExceeded)
    );
    assert!(page.is_empty());
}
