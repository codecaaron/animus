#[macro_use]
extern crate napi_derive;

#[napi]
pub fn engine_version() -> String {
    let counter = owned_ast::ParseCounter::new(0);
    let ast = owned_ast::OwnedAst::parse("probe.mjs".into(), "let x = 1;".into(), &counter);
    format!(
        "extractor/skeleton oxc-parse-ok:{}",
        !ast.has_diagnostics() && ast.program().body.len() == 1
    )
}

#[napi]
pub fn engine_build_id() -> String {
    env!("ANIMUS_ENGINE_BUILD_ID").to_string()
}

#[napi]
pub fn diagnostic_codes() -> String {
    analyze_css::diagnostic_codes_json()
}

#[napi]
pub fn built_in_aliases() -> String {
    builtin_aliases::json()
}

pub mod assemble;
pub mod builtin_aliases;
pub mod ast_store;
pub mod emit;
pub mod engine;
mod lower_create_element;
pub mod eval;
pub mod evaluator;
pub mod facts;
pub(crate) mod family_members;
pub mod flow;
pub mod identity;
pub mod ids;
pub mod jsx_scan;
pub(crate) mod keyframe_aliases;
pub mod link;
pub mod loads;
pub mod module_specifiers;
pub mod system_membership;
pub mod usage_facts;
pub(crate) mod value_site;
pub mod registered_uses;
pub mod chain_walk;
pub mod css;
pub(crate) mod css_tokens;
pub mod cross_file;
pub mod declarations;
pub mod dynamic_meta;
pub mod forced_usage;
pub mod owned_ast;
pub mod pipeline;
pub(crate) mod pure_builders;
pub mod slot_provenance;
pub mod property_names;
pub mod reconcile;
pub mod runtime_assets;
pub mod chain_merge;
pub(crate) mod selector_group;
pub(crate) mod selector_subject;
pub mod static_value;
pub mod transforms;
pub mod analyze_css;
pub(crate) mod authoring_rank;
pub mod theme;
mod units;

use std::collections::BTreeMap;

use serde::Deserialize;

#[napi(object)]
pub struct NapiSystemConfig {
    pub prop_config: String,
    pub group_registry: String,
    pub scales_json: String,
    pub variable_map_json: String,
    pub variable_css: String,
    pub contextual_vars_json: String,
    pub declaration_scales_json: Option<String>,
    pub property_records_json: Option<String>,
    pub selector_aliases: Option<String>,
    pub selector_order: Option<String>,
    pub condition_aliases: Option<String>,
    pub transform_sources: Option<String>,
    pub transform_provenance: Option<String>,
    pub global_style_blocks: Option<String>,
    pub keyframes_blocks: Option<String>,
    pub position_try_blocks: Option<String>,
    pub view_transition_blocks: Option<String>,
    pub vocabulary_witnesses: Option<String>,
    pub theme_values: Option<String>,
    pub dependencies: Vec<String>,
    pub missing: Option<Vec<String>>,
    pub source_theme_manifests: Option<String>,
    pub load_findings_json: Option<String>,
    pub volatile: Option<Vec<String>>,
    pub links: Option<std::collections::BTreeMap<String, String>>,
}

#[napi]
#[allow(clippy::too_many_arguments)]
pub fn load_system_module(
    env: napi::Env,
    system_path: String,
    root_dir: String,
    export_name: Option<String>,
    conditions: Option<Vec<String>>,
    workspaces: Option<std::collections::HashMap<String, String>>,
    extension_policy_json: Option<String>,
    instances: Option<std::collections::HashMap<String, String>>,
) -> napi::Result<NapiSystemConfig> {
    let context = resolution_context(conditions, workspaces, extension_policy_json, instances)
        .map_err(napi::Error::from_reason)?;
    let mut reads = animus_system_loader::LoadReads::default();
    let config = match animus_system_loader::load_system_module_reading(
        &system_path,
        &root_dir,
        export_name.as_deref(),
        &context,
        &mut reads,
    ) {
        Ok(config) => config,
        Err(message) => return Err(load_failure(&env, message, reads)),
    };

    Ok(NapiSystemConfig {
        prop_config: config.prop_config,
        group_registry: config.group_registry,
        scales_json: config.scales_json,
        variable_map_json: config.variable_map_json,
        variable_css: config.variable_css,
        contextual_vars_json: config.contextual_vars_json,
        declaration_scales_json: config.declaration_scales_json,
        property_records_json: config.property_records_json,
        selector_aliases: config.selector_aliases,
        selector_order: config.selector_order,
        condition_aliases: config.condition_aliases,
        transform_sources: config.transform_sources,
        transform_provenance: config.transform_provenance,
        global_style_blocks: config.global_style_blocks,
        keyframes_blocks: config.keyframes_blocks,
        position_try_blocks: config.position_try_blocks,
        view_transition_blocks: config.view_transition_blocks,
        vocabulary_witnesses: config.vocabulary_witnesses,
        theme_values: config.theme_values,
        dependencies: config.dependencies,
        missing: Some(config.missing),
        source_theme_manifests: config.source_theme_manifests,
        load_findings_json: config.load_findings_json,
        volatile: (!config.volatile.is_empty()).then_some(config.volatile),
        links: (!config.links.is_empty()).then_some(config.links),
    })
}

fn load_failure(env: &napi::Env, message: String, reads: animus_system_loader::LoadReads) -> napi::Error {
    use napi::bindgen_prelude::JsObjectValue;
    use napi::JsValue;
    let build = || -> napi::Result<napi::Error> {
        let mut error = env.create_error(napi::Error::from_reason(message.clone()))?;
        error.set_named_property("dependencies", reads.read.iter().cloned().collect::<Vec<_>>())?;
        error.set_named_property("missing", reads.missing.iter().cloned().collect::<Vec<_>>())?;
        if !reads.findings.is_empty() {
            let findings = serde_json::to_string(&reads.findings).map_err(|e| napi::Error::from_reason(e.to_string()))?;
            error.set_named_property("loadFindingsJson", findings)?;
        }
        Ok(napi::Error::from(error.to_unknown()))
    };
    build().unwrap_or_else(|_| napi::Error::from_reason(message))
}

fn resolution_context(
    conditions: Option<Vec<String>>,
    workspaces: Option<std::collections::HashMap<String, String>>,
    extension_policy_json: Option<String>,
    instances: Option<std::collections::HashMap<String, String>>,
) -> Result<animus_system_loader::ResolutionContext, String> {
    Ok(animus_system_loader::ResolutionContext {
        conditions: conditions.unwrap_or_default(),
        workspaces: workspaces
            .unwrap_or_default()
            .into_iter()
            .map(|(name, dir)| (name, std::path::PathBuf::from(dir)))
            .collect(),
        extensions: match extension_policy_json {
            Some(json) => serde_json::from_str(&json).map_err(|error| format!("invalid extension policy: {error}"))?,
            None => animus_system_loader::resolution::extension_policy().clone(),
        },
        instances: instances
            .unwrap_or_default()
            .into_iter()
            .map(|(name, dir)| (name, std::path::PathBuf::from(dir)))
            .collect(),
    })
}

#[napi(object)]
pub struct NapiResolvedSpecifier {
    pub path: Option<String>,
    pub manifest: Option<String>,
    pub unresolved: Option<String>,
}

#[napi]
pub fn resolve_specifier(
    specifier: String,
    from_dir: String,
    conditions: Option<Vec<String>>,
    workspaces: Option<std::collections::HashMap<String, String>>,
    extension_policy_json: Option<String>,
    instances: Option<std::collections::HashMap<String, String>>,
) -> NapiResolvedSpecifier {
    NapiResolvedSpecifier::from(resolution_context(conditions, workspaces, extension_policy_json, instances).and_then(|context| {
        animus_system_loader::resolution::with_listing_cache(|| {
            animus_system_loader::resolve_specifier(&specifier, &from_dir, &context)
        })
    }))
}

#[napi]
pub fn locate_package(
    name: String,
    from_dir: String,
    workspaces: Option<std::collections::HashMap<String, String>>,
) -> Option<String> {
    let context = resolution_context(None, workspaces, None, None).ok()?;
    let dir = animus_system_loader::locate_package(&name, &from_dir, &context).ok()?;
    Some(std::fs::canonicalize(&dir).unwrap_or(dir).to_string_lossy().to_string())
}

#[napi]
pub fn built_in_extension_policy() -> String {
    serde_json::to_string(animus_system_loader::resolution::extension_policy())
        .expect("the extension policy serializes")
}

#[napi]
pub fn specifier_candidates(
    base: String,
    extension_policy_json: Option<String>,
    sources: Option<Vec<String>>,
    joined_index: Option<bool>,
) -> napi::Result<Vec<String>> {
    let context = resolution_context(None, None, extension_policy_json, None).map_err(napi::Error::from_reason)?;
    Ok(context.extensions.candidates_among(&base, sources.as_deref(), joined_index.unwrap_or(false)))
}

#[napi(object)]
pub struct NapiSeenFile {
    pub kind: String,
    pub actual: Option<String>,
}

#[napi]
pub fn see_file(candidate: String, within: Option<String>) -> NapiSeenFile {
    use animus_system_loader::resolution::Seen;
    let within = std::path::PathBuf::from(within.unwrap_or_default());
    match animus_system_loader::resolution::see_within(&within, &candidate) {
        Seen::File => NapiSeenFile { kind: "file".into(), actual: None },
        Seen::CaseOnly(actual) => NapiSeenFile { kind: "case-only".into(), actual: Some(actual) },
        Seen::Missing => NapiSeenFile { kind: "missing".into(), actual: None },
    }
}

#[napi(object)]
pub struct NapiProbedFile {
    pub kind: String,
    pub path: Option<String>,
    pub candidate: Option<String>,
    pub actual: Option<String>,
}

#[napi]
pub fn probe_file(candidates: Vec<String>, within: Option<String>) -> NapiProbedFile {
    use animus_system_loader::resolution::{probe_candidates, see_within, Probe};
    let within = std::path::PathBuf::from(within.unwrap_or_default());
    match probe_candidates(candidates, |candidate| see_within(&within, candidate)) {
        Probe::Found(path) => NapiProbedFile { kind: "found".into(), path: Some(path), candidate: None, actual: None },
        Probe::CaseMismatch { candidate, actual } => NapiProbedFile {
            kind: "case-mismatch".into(),
            path: None,
            candidate: Some(candidate),
            actual: Some(actual),
        },
        Probe::Absent => NapiProbedFile { kind: "absent".into(), path: None, candidate: None, actual: None },
    }
}

#[napi]
pub fn fingerprint_file(path: String) -> Option<String> {
    std::fs::read(&path).ok().map(|bytes| fingerprint(&bytes))
}

#[napi]
pub fn fingerprint_bytes(bytes: napi::bindgen_prelude::Buffer) -> String {
    fingerprint(&bytes)
}

fn fingerprint(bytes: &[u8]) -> String {
    use std::hash::{BuildHasher, Hasher};
    let mut hasher = foldhash::quality::FixedState::with_seed(0).build_hasher();
    hasher.write(bytes);
    format!("{:016x}", hasher.finish())
}

#[napi]
pub fn declares_kit_source(package_dir: String) -> bool {
    animus_system_loader::declares_kit_source(std::path::Path::new(&package_dir))
}

#[napi]
#[allow(clippy::too_many_arguments)]
pub fn resolve_kit_source_root(
    specifier: String,
    from_dir: String,
    conditions: Option<Vec<String>>,
    workspaces: Option<std::collections::HashMap<String, String>>,
    extension_policy_json: Option<String>,
    host_entry: Option<String>,
    package_dir: Option<String>,
    sources: Option<Vec<String>>,
) -> String {
    let found = resolution_context(conditions, workspaces, extension_policy_json, None).and_then(|context| {
        animus_system_loader::resolution::with_listing_cache(|| {
            animus_system_loader::resolve_kit_source_root(
                &specifier,
                &from_dir,
                &context,
                host_entry.as_deref(),
                package_dir.as_deref(),
                sources.as_deref(),
            )
        })
    });
    match found {
        Ok(root) => serde_json::to_string(&root).unwrap_or_else(|e| serde_json::json!({ "unresolved": e.to_string() }).to_string()),
        Err(reason) => serde_json::json!({ "unresolved": reason }).to_string(),
    }
}

impl From<Result<(std::path::PathBuf, Option<std::path::PathBuf>), String>> for NapiResolvedSpecifier {
    fn from(result: Result<(std::path::PathBuf, Option<std::path::PathBuf>), String>) -> Self {
        match result {
            Ok((path, manifest)) => Self {
                path: Some(path.to_string_lossy().to_string()),
                manifest: manifest.map(|manifest| manifest.to_string_lossy().to_string()),
                unresolved: None,
            },
            Err(reason) => Self { path: None, manifest: None, unresolved: Some(reason) },
        }
    }
}

#[derive(Deserialize)]
struct InputEntry {
    path: String,
    source: String,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct DiscoverResult {
    files: BTreeMap<String, Vec<chain_walk::ChainDescriptor>>,
    parse_count: usize,
    diagnostics: Vec<String>,
}

#[napi]
pub fn discover_chains(file_entries_json: String) -> napi::Result<String> {
    let entries: Vec<InputEntry> = serde_json::from_str(&file_entries_json)
        .map_err(|e| napi::Error::from_reason(format!("invalid file entries JSON: {e}")))?;

    let store = ast_store::AstStore::build(
        entries
            .into_iter()
            .map(|e| ast_store::FileEntry {
                path: e.path,
                source: e.source,
            })
            .collect(),
    );

    let mut files = BTreeMap::new();
    let mut diagnostics = Vec::new();
    for ast in store.iter() {
        for d in &ast.diagnostics {
            diagnostics.push(format!("{}|parse|{}", ast.path, d));
        }
        files.insert(ast.path.clone(), chain_walk::walk_program(ast.program()));
    }
    diagnostics.sort();

    let result = DiscoverResult {
        files,
        parse_count: store.parse_count(),
        diagnostics,
    };
    serde_json::to_string(&result)
        .map_err(|e| napi::Error::from_reason(format!("serialize failed: {e}")))
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct FactsResult {
    files: BTreeMap<String, facts::FileFacts>,
    parse_count: usize,
}

#[napi]
pub fn module_specifiers(file_entries_json: String, path_aliases_json: Option<String>) -> napi::Result<String> {
    let aliases = analyze_css::parse_path_aliases(path_aliases_json.as_deref()).map_err(napi::Error::from_reason)?;
    let entries: Vec<InputEntry> = serde_json::from_str(&file_entries_json)
        .map_err(|e| napi::Error::from_reason(format!("invalid file entries JSON: {e}")))?;
    let store = ast_store::AstStore::build(
        entries
            .into_iter()
            .map(|e| ast_store::FileEntry {
                path: e.path,
                source: e.source,
            })
            .collect(),
    );
    let files: BTreeMap<String, Vec<String>> = store
        .iter()
        .map(|ast| (ast.path.clone(), module_specifiers::runtime_specifiers(ast.program())))
        .collect();
    let bases: BTreeMap<&String, BTreeMap<&String, String>> = files
        .iter()
        .map(|(path, specifiers)| {
            let aliased = specifiers
                .iter()
                .filter(|specifier| !specifier.starts_with('.'))
                .filter_map(|specifier| analyze_css::expand_alias(specifier, &aliases).map(|base| (specifier, base)))
                .collect();
            (path, aliased)
        })
        .collect();
    serde_json::to_string(&serde_json::json!({ "files": files, "bases": bases }))
        .map_err(|e| napi::Error::from_reason(format!("serialize failed: {e}")))
}

#[napi]
pub fn system_membership(inputs_json: String) -> napi::Result<String> {
    let inputs: system_membership::MembershipInputs = serde_json::from_str(&inputs_json)
        .map_err(|e| napi::Error::from_reason(format!("invalid membership inputs JSON: {e}")))?;
    serde_json::to_string(&system_membership::system_membership(&inputs))
        .map_err(|e| napi::Error::from_reason(format!("serialize failed: {e}")))
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ModuleFactsResult {
    files: BTreeMap<String, facts::ModuleFacts>,
    parse_count: usize,
}

#[napi]
pub fn extract_module_facts(file_entries_json: String) -> napi::Result<String> {
    let entries: Vec<InputEntry> = serde_json::from_str(&file_entries_json)
        .map_err(|e| napi::Error::from_reason(format!("invalid file entries JSON: {e}")))?;
    let (store, facts) = ast_store::AstStore::build_with(
        entries.into_iter().map(|e| ast_store::FileEntry { path: e.path, source: e.source }).collect(),
        facts::extract_module_facts,
    );
    let files = store.iter().map(|ast| ast.path.clone()).zip(facts).collect();
    serde_json::to_string(&ModuleFactsResult { files, parse_count: store.parse_count() })
        .map_err(|e| napi::Error::from_reason(format!("serialize failed: {e}")))
}

#[derive(serde::Serialize)]
struct PackageFileLoads {
    specifiers: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    open: Option<String>,
}

#[napi]
pub fn package_loads(file_entries_json: String) -> napi::Result<String> {
    use crate::loads::{LoadKind, LoadTarget};
    let entries: Vec<InputEntry> = serde_json::from_str(&file_entries_json)
        .map_err(|e| napi::Error::from_reason(format!("invalid file entries JSON: {e}")))?;
    let store = ast_store::AstStore::build(
        entries.into_iter().map(|e| ast_store::FileEntry { path: e.path, source: e.source }).collect(),
    );
    let files: BTreeMap<String, PackageFileLoads> = store
        .iter()
        .map(|ast| {
            let program = ast.program();
            let mut specifiers = std::collections::BTreeSet::new();
            let mut open = (ast.panicked || ast.has_diagnostics()).then(|| "does not parse".to_string());
            for load in crate::loads::collect(program) {
                if matches!(load.kind, LoadKind::Import { runtime: false, .. } | LoadKind::Reexport { runtime: false }) {
                    continue;
                }
                match load.target {
                    LoadTarget::Specifier(specifier) => {
                        specifiers.insert(specifier);
                    }
                    _ => {
                        open.get_or_insert_with(|| "makes a computed load".to_string());
                    }
                }
            }
            let scoping = oxc::semantic::SemanticBuilder::new().build(program).semantic.into_scoping();
            let escape = crate::usage_facts::string_code(program, &scoping)
                .reads
                .map(|(how, _)| how)
                .or_else(|| crate::usage_facts::loader_escape(program, &scoping));
            if let Some(how) = escape {
                open.get_or_insert_with(|| how.to_string());
            }
            (ast.path.clone(), PackageFileLoads { specifiers: specifiers.into_iter().collect(), open })
        })
        .collect();
    serde_json::to_string(&files).map_err(|e| napi::Error::from_reason(format!("serialize failed: {e}")))
}

#[napi]
pub fn extract_facts(file_entries_json: String) -> napi::Result<String> {
    let entries: Vec<InputEntry> = serde_json::from_str(&file_entries_json)
        .map_err(|e| napi::Error::from_reason(format!("invalid file entries JSON: {e}")))?;

    let store = ast_store::AstStore::build(
        entries
            .into_iter()
            .map(|e| ast_store::FileEntry {
                path: e.path,
                source: e.source,
            })
            .collect(),
    );

    let mut files = BTreeMap::new();
    for ast in store.iter() {
        files.insert(ast.path.clone(), facts::extract_file_facts(ast));
    }

    let result = FactsResult {
        files,
        parse_count: store.parse_count(),
    };
    serde_json::to_string(&result)
        .map_err(|e| napi::Error::from_reason(format!("serialize failed: {e}")))
}
