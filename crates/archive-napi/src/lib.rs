use napi::bindgen_prelude::{AsyncTask, Env, Result, Task};
use napi_derive::napi;
use sawa_archive_core::{
    catalog_additional, catalog_file, extract_additional, verify_additional, CatalogError, Entry,
};
use std::fs::OpenOptions;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

mod rename;

pub struct RenameTask {
    from: String,
    to: String,
}

impl Task for RenameTask {
    type Output = ();
    type JsValue = ();

    fn compute(&mut self) -> Result<Self::Output> {
        rename::without_replace(&self.from, &self.to)
            .map_err(|error| napi::Error::from_reason(error.to_string()))
    }

    fn resolve(&mut self, _: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output)
    }
}

#[napi]
pub fn rename_without_replace(from: String, to: String) -> AsyncTask<RenameTask> {
    AsyncTask::new(RenameTask { from, to })
}

#[napi(object)]
pub struct ArchiveEntry {
    pub file_name: String,
    pub compressed_size: u32,
    pub uncompressed_size: u32,
}

#[napi(object)]
pub struct ArchiveCatalog {
    pub entries: Option<Vec<ArchiveEntry>>,
    pub error: Option<String>,
}

pub struct CatalogTask {
    path: String,
    format: Option<String>,
    cancellation: Option<Arc<AtomicBool>>,
}

pub struct ExtractTask {
    path: String,
    format: String,
    entry: String,
    scratch: String,
    cancellation: Arc<AtomicBool>,
}

pub struct VerifyTask {
    path: String,
    format: String,
    cancellation: Arc<AtomicBool>,
}

#[napi(object)]
pub struct ArchiveInspection {
    pub checked_entries: Option<u32>,
    pub error: Option<String>,
}

impl Task for VerifyTask {
    type Output = std::result::Result<u32, CatalogError>;
    type JsValue = ArchiveInspection;

    fn compute(&mut self) -> Result<Self::Output> {
        Ok(verify_additional(
            Path::new(&self.path),
            &self.format,
            || self.cancellation.load(Ordering::Relaxed),
        ))
    }

    fn resolve(&mut self, _: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(match output {
            Ok(count) => ArchiveInspection {
                checked_entries: Some(count),
                error: None,
            },
            Err(error) => ArchiveInspection {
                checked_entries: None,
                error: Some(error.code().into()),
            },
        })
    }
}

#[napi]
pub fn verify_format(
    path: String,
    format: String,
    cancellation: &CatalogCancellation,
) -> AsyncTask<VerifyTask> {
    AsyncTask::new(VerifyTask {
        path,
        format,
        cancellation: Arc::clone(&cancellation.0),
    })
}
#[napi]
#[derive(Default)]
pub struct CatalogCancellation(Arc<AtomicBool>);

#[napi]
impl CatalogCancellation {
    #[napi(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    #[napi]
    pub fn cancel(&self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

impl Task for CatalogTask {
    type Output = std::result::Result<Vec<Entry>, CatalogError>;
    type JsValue = ArchiveCatalog;

    fn compute(&mut self) -> Result<Self::Output> {
        let cancelled = || {
            self.cancellation
                .as_ref()
                .is_some_and(|flag| flag.load(Ordering::Relaxed))
        };
        let path = Path::new(&self.path);
        Ok(match self.format.as_deref() {
            Some(format) => catalog_additional(path, format, cancelled),
            None => catalog_file(path, cancelled),
        })
    }

    fn resolve(&mut self, _: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(catalog_result(output))
    }
}

fn catalog_result(output: std::result::Result<Vec<Entry>, CatalogError>) -> ArchiveCatalog {
    match output {
        Ok(entries) => ArchiveCatalog {
            entries: Some(
                entries
                    .into_iter()
                    .map(|entry| ArchiveEntry {
                        file_name: entry.file_name,
                        compressed_size: entry.compressed_size,
                        uncompressed_size: entry.uncompressed_size,
                    })
                    .collect(),
            ),
            error: None,
        },
        Err(error) => ArchiveCatalog {
            entries: None,
            error: Some(error.code().into()),
        },
    }
}

impl Task for ExtractTask {
    type Output = std::result::Result<(), CatalogError>;
    type JsValue = Option<String>;

    fn compute(&mut self) -> Result<Self::Output> {
        if self.cancellation.load(Ordering::Relaxed) {
            return Ok(Err(CatalogError::Cancelled));
        }
        let mut options = OpenOptions::new();
        options.create_new(true).write(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let result = options
            .open(&self.scratch)
            .map_err(CatalogError::from)
            .and_then(|mut output| {
                extract_additional(
                    Path::new(&self.path),
                    &self.format,
                    &self.entry,
                    &mut output,
                    || self.cancellation.load(Ordering::Relaxed),
                )
            });
        Ok(result)
    }

    fn resolve(&mut self, _: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output.err().map(|error| error.code().into()))
    }
}

#[napi]
pub fn api_version() -> u32 {
    1
}

#[napi]
pub fn catalog(path: String, cancellation: Option<&CatalogCancellation>) -> AsyncTask<CatalogTask> {
    AsyncTask::new(CatalogTask {
        path,
        format: None,
        cancellation: cancellation.map(|token| Arc::clone(&token.0)),
    })
}

#[napi]
pub fn catalog_format(
    path: String,
    format: String,
    cancellation: &CatalogCancellation,
) -> AsyncTask<CatalogTask> {
    AsyncTask::new(CatalogTask {
        path,
        format: Some(format),
        cancellation: Some(Arc::clone(&cancellation.0)),
    })
}

#[napi]
pub fn catalog_format_for_scan(path: String, format: String) -> ArchiveCatalog {
    let started = Instant::now();
    catalog_result(catalog_additional(Path::new(&path), &format, || {
        started.elapsed() > Duration::from_secs(3)
    }))
}

#[napi]
pub fn extract_format_page(
    path: String,
    format: String,
    entry: String,
    scratch: String,
    cancellation: &CatalogCancellation,
) -> AsyncTask<ExtractTask> {
    AsyncTask::new(ExtractTask {
        path,
        format,
        entry,
        scratch,
        cancellation: Arc::clone(&cancellation.0),
    })
}
