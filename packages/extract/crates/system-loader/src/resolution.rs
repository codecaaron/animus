use std::cell::{OnceCell, RefCell};
use std::ffi::OsString;
use std::path::{Component, Path, PathBuf};
use std::sync::OnceLock;

use rustc_hash::FxHashMap;

#[derive(Debug, Clone, PartialEq, Eq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionPolicy {
    pub appended: Vec<String>,
    pub node_next: Vec<(String, Vec<String>)>,
    #[serde(default)]
    pub alias: Vec<(String, Vec<String>)>,
}

pub fn extension_policy() -> &'static ExtensionPolicy {
    static POLICY: OnceLock<ExtensionPolicy> = OnceLock::new();
    POLICY.get_or_init(|| {
        serde_json::from_str(include_str!("extension_policy.json"))
            .expect("extension_policy.json is valid JSON")
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Seen {
    File,
    CaseOnly(String),
    Missing,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Probe {
    Found(String),
    CaseMismatch { candidate: String, actual: String },
    Absent,
}

impl Probe {
    pub fn found(self) -> Option<String> {
        match self {
            Self::Found(path) => Some(path),
            Self::CaseMismatch { .. } | Self::Absent => None,
        }
    }
}

impl ExtensionPolicy {
    pub fn candidates(&self, base: &str) -> Vec<String> {
        self.candidates_among(base, None, false)
    }

    pub fn candidates_among(&self, base: &str, sources: Option<&[String]>, joined_index: bool) -> Vec<String> {
        if let Some(sequence) = self.alias.iter().find_map(|(emitted, sequence)| {
            let stem = base.strip_suffix(emitted.as_str())?;
            Some(sequence.iter().map(|extension| format!("{stem}{extension}")).collect())
        }) {
            return sequence;
        }
        let admitted = |extension: &String| sources.is_none_or(|sources| sources.contains(extension));
        let mut appended: Vec<&String> = self.appended.iter().filter(|extension| admitted(extension)).collect();
        if let Some(sources) = sources {
            if self.appended == extension_policy().appended {
                appended.extend(sources.iter().filter(|source| !self.appended.contains(source)));
            }
        }
        let index = if joined_index && base.ends_with('/') { "index" } else { "/index" };
        let mut candidates: Vec<String> = std::iter::once(base.to_string())
            .chain(appended.iter().map(|extension| format!("{base}{extension}")))
            .chain(appended.iter().map(|extension| format!("{base}{index}{extension}")))
            .collect();
        let name = &base[base.rfind(['/', '\\']).map_or(0, |slash| slash + 1)..];
        let emitted = name.rfind('.').map_or("", |dot| &name[dot..]);
        let stem = &base[..base.len() - emitted.len()];
        if let Some((_, node_sources)) = self.node_next.iter().find(|(from, _)| from == emitted) {
            candidates.extend(
                node_sources.iter().filter(|source| admitted(source)).map(|source| format!("{stem}{source}")),
            );
        }
        candidates
    }

    pub fn probe(&self, base: &str, see: impl Fn(&str) -> Seen) -> Probe {
        let aliased = self.alias.iter().any(|(emitted, _)| base.ends_with(emitted.as_str()));
        if !aliased {
            match probe_candidates([base.to_string()], &see) {
                Probe::Absent => {}
                found => return found,
            }
        }
        probe_candidates(self.candidates(base).into_iter().skip(usize::from(!aliased)), see)
    }
}

pub fn probe_candidates(candidates: impl IntoIterator<Item = String>, see: impl Fn(&str) -> Seen) -> Probe {
    for candidate in candidates {
        match see(&candidate) {
            Seen::File => return Probe::Found(candidate),
            Seen::CaseOnly(actual) => return Probe::CaseMismatch { candidate, actual },
            Seen::Missing => {}
        }
    }
    Probe::Absent
}

pub fn case_mismatch_reason(subject: &str, candidate: &str, actual: &str, remedy: &str) -> String {
    format!(
        "{subject} names {candidate:?}, but the file on disk is {actual:?}, spelled differently: a case- \
         or normalization-insensitive filesystem loads it and a sensitive one does not — {remedy}"
    )
}

pub fn see_within(base: &Path, candidate: &str) -> Seen {
    let seen = PASS.with(|pass| pass.borrow().as_ref().and_then(|pass| pass.recall(base, candidate)));
    if let Some(seen) = seen {
        return seen;
    }
    let seen = see_on_disk(base, candidate);
    PASS.with(|pass| {
        if let Some(pass) = pass.borrow_mut().as_mut() {
            pass.remember(base, candidate, &seen);
        }
    });
    seen
}

fn see_on_disk(base: &Path, candidate: &str) -> Seen {
    see_plain(base, candidate).unwrap_or_else(|| see_lexical(base, candidate))
}

fn see_lexical(base: &Path, candidate: &str) -> Seen {
    let path = lexical(Path::new(candidate));
    if !path.is_file() {
        return Seen::Missing;
    }
    let shared: PathBuf = path
        .components()
        .zip(lexical(base).components())
        .take_while(|(name, base_name)| name == base_name && *name != Component::ParentDir)
        .map(|(name, _)| name)
        .collect();
    let mut directory = shared.clone();
    for component in path.strip_prefix(&shared).unwrap_or(&path).components() {
        match component {
            Component::Normal(name) => {
                if !lists(&directory, name) {
                    let actual = std::fs::canonicalize(&path).unwrap_or_else(|_| path.clone());
                    return Seen::CaseOnly(actual.to_string_lossy().to_string());
                }
                directory.push(name);
            }
            Component::ParentDir => {
                directory.pop();
            }
            Component::CurDir => {}
            other => directory.push(other.as_os_str()),
        }
    }
    Seen::File
}

#[derive(Default)]
struct Pass {
    directories: FxHashMap<PathBuf, Directory>,
    seen: FxHashMap<PathBuf, FxHashMap<String, Seen>>,
    join_real_paths: bool,
    relinked: bool,
}

struct Directory {
    listing: Option<Listing>,
    real: OnceCell<Option<PathBuf>>,
}

type Listing = FxHashMap<OsString, bool>;

impl Pass {
    fn recall(&self, base: &Path, candidate: &str) -> Option<Seen> {
        self.seen.get(base)?.get(candidate).cloned()
    }

    fn remember(&mut self, base: &Path, candidate: &str, seen: &Seen) {
        self.seen.entry(base.to_path_buf()).or_default().insert(candidate.to_string(), seen.clone());
    }

    #[cfg(unix)]
    fn found_link(&mut self) {
        self.relinked = true;
    }

    fn directory(&mut self, directory: &Path) -> &Directory {
        if !self.directories.contains_key(directory) {
            let read = Directory { listing: entry_names(directory), real: OnceCell::new() };
            self.directories.insert(directory.to_path_buf(), read);
        }
        &self.directories[directory]
    }

    fn real_paths_hold(&self) -> bool {
        !self.relinked && self.directories.iter().all(|(path, read)| {
            let Some(real) = read.real.get() else { return true };
            let now = entry_names(path);
            let plain_still = |(name, link): (&OsString, &bool)| {
                *link || now.as_ref().and_then(|now| now.get(name)) == Some(&false)
            };
            std::fs::canonicalize(path).ok() == *real && read.listing.iter().flatten().all(plain_still)
        })
    }
}

thread_local! {
    static PASS: RefCell<Option<Pass>> = const { RefCell::new(None) };
}

pub fn with_listing_cache<T>(mut run: impl FnMut() -> T) -> T {
    if PASS.with(|pass| pass.borrow().is_some()) {
        return run();
    }
    struct Close;
    impl Drop for Close {
        fn drop(&mut self) {
            PASS.with(|pass| *pass.borrow_mut() = None);
        }
    }
    let open = |join_real_paths| {
        PASS.with(|pass| *pass.borrow_mut() = Some(Pass { join_real_paths, ..Pass::default() }));
    };
    let _close = Close;
    open(true);
    let ran = run();
    if PASS.with(|pass| pass.borrow().as_ref().is_none_or(Pass::real_paths_hold)) {
        return ran;
    }
    open(false);
    run()
}

fn read_directory(directory: &Path) -> std::io::Result<std::fs::ReadDir> {
    std::fs::read_dir(directory)
}

fn entry_names(directory: &Path) -> Option<Listing> {
    read_directory(directory).ok().map(|entries| {
        entries
            .flatten()
            .map(|entry| (entry.file_name(), entry.file_type().is_ok_and(|kind| kind.is_symlink())))
            .collect()
    })
}

pub fn real_path(path: PathBuf) -> PathBuf {
    real_path_in_pass(&path).unwrap_or_else(|| std::fs::canonicalize(&path).unwrap_or(path))
}

fn real_path_in_pass(path: &Path) -> Option<PathBuf> {
    if !path.to_str().is_some_and(is_plain) {
        return None;
    }
    let (directory, name) = (path.parent()?, path.file_name()?);
    PASS.with(|pass| {
        let mut pass = pass.borrow_mut();
        let read = pass.as_mut().filter(|pass| pass.join_real_paths)?.directory(directory);
        if read.listing.as_ref()?.get(name) != Some(&false) {
            return None;
        }
        let real = read.real.get_or_init(|| std::fs::canonicalize(directory).ok());
        Some(real.as_ref()?.join(name))
    })
}

pub fn read_source(path: &str) -> std::io::Result<String> {
    #[cfg(unix)]
    if PASS.with(|pass| pass.borrow().as_ref().is_some_and(|pass| pass.join_real_paths)) {
        use std::io::Read;
        use std::os::unix::fs::OpenOptionsExt;
        match std::fs::OpenOptions::new().read(true).custom_flags(libc::O_NOFOLLOW).open(path) {
            Ok(mut file) => {
                let mut source = String::new();
                file.read_to_string(&mut source)?;
                return Ok(source);
            }
            Err(error) if error.raw_os_error() == Some(libc::ELOOP) => {
                PASS.with(|pass| pass.borrow_mut().as_mut().map(Pass::found_link));
            }
            Err(error) => return Err(error),
        }
    }
    std::fs::read_to_string(path)
}

fn is_plain(path: &str) -> bool {
    path == "/"
        || path.starts_with('/')
        && !path.ends_with('/')
        && path[1..].split('/').all(|segment| !segment.is_empty() && segment != "." && segment != "..")
}

fn see_plain(base: &Path, candidate: &str) -> Option<Seen> {
    let base = base.to_str()?;
    if !is_plain(candidate) || !is_plain(base) {
        return None;
    }
    if !Path::new(candidate).is_file() {
        return Some(Seen::Missing);
    }
    let mut shared = 0;
    for (segment, base_segment) in candidate[1..].split('/').zip(base[1..].split('/')) {
        if segment != base_segment {
            break;
        }
        shared += 1 + segment.len();
    }
    if shared >= candidate.len() {
        return Some(Seen::File);
    }
    let mut start = shared;
    for segment in candidate[shared + 1..].split('/') {
        let directory = if start == 0 { "/" } else { &candidate[..start] };
        if !lists(Path::new(directory), std::ffi::OsStr::new(segment)) {
            let actual = std::fs::canonicalize(candidate).unwrap_or_else(|_| PathBuf::from(candidate));
            return Some(Seen::CaseOnly(actual.to_string_lossy().to_string()));
        }
        start += 1 + segment.len();
    }
    Some(Seen::File)
}

fn lists(directory: &Path, name: &std::ffi::OsStr) -> bool {
    let directory = if directory.as_os_str().is_empty() { Path::new(".") } else { directory };
    PASS.with(|pass| match pass.borrow_mut().as_mut() {
        Some(pass) => pass.directory(directory).listing.as_ref().is_some_and(|names| names.contains_key(name)),
        None => read_directory(directory)
            .map(|entries| entries.flatten().any(|entry| entry.file_name() == name))
            .unwrap_or(false),
    })
}

pub fn lexical(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                if !out.pop() {
                    out.push("..");
                }
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}
