use std::collections::{BTreeMap, BTreeSet, HashMap};

use rustc_hash::FxHashMap;

use serde_json::Value;

use crate::chain_walk::TerminalKind;
use crate::dynamic_meta::DynamicPropMeta;
use crate::facts::{ChainFacts, FileFacts};

pub use crate::ids::{class_name_for, content_hash, make_class_name};

mod config;
mod source_edit;

use config::build_config;
pub use config::{prop_name_list_export, PropNameLists};
pub(crate) use config::{prop_name_list, superseded_props, system_superseded_props};

pub use source_edit::{
    consumed_import_removals, directive_and_imports, directive_prefix_and_body,
    strip_consumed_imports, strip_consumed_imports_with_removals,
};

#[derive(Debug)]
pub enum AssembleError {
    NeedsConfig(String),
}

#[derive(Debug, Clone, Default)]
pub struct ReplacementPayload {
    pub class_name: Option<String>,
    pub system_prop_names: Vec<String>,
    pub system_group_names: Vec<String>,
    pub has_dynamic_props: bool,
    pub custom_prop_class_map: Option<HashMap<String, HashMap<String, String>>>,
    pub custom_dynamic_config: Option<HashMap<String, DynamicPropMeta>>,
    pub typed_custom_props: Vec<String>,
    pub reads_typed_system_props: bool,
    pub merged_config: Option<MergedChainConfig>,
    pub drops_parent_reference: bool,
    pub superseded_by: BTreeMap<String, Vec<String>>,
    pub slot_scope: Option<String>,
    pub prop_names_key: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct MergedChainConfig {
    pub variant_config: Vec<(String, Vec<String>, Option<String>)>,
    pub compound_configs: Vec<(BTreeMap<String, Value>, String)>,
    pub state_names: Vec<String>,
}

pub(crate) fn component_class_name(
    filename: &str,
    binding: &str,
    prefix: &str,
    payload: Option<&ReplacementPayload>,
) -> String {
    payload
        .and_then(|p| p.class_name.clone())
        .unwrap_or_else(|| class_name_for(filename, binding, prefix))
}

#[derive(Debug, Clone)]
pub struct GeneratedNames {
    pub create_component: GeneratedName,
    pub create_class_resolver: GeneratedName,
    pub create_composed_family: GeneratedName,
    pub create_composed_family_with_context: GeneratedName,
    pub system_prop_map: GeneratedName,
    pub system_prop_groups: GeneratedName,
    pub typed_system_props: GeneratedName,
    pub dynamic_prop_config: GeneratedName,
    pub transforms: GeneratedName,
    pub animus_tables: GeneratedName,
    pub superseded_by: GeneratedName,
    prop_name_lists: FxHashMap<String, GeneratedName>,
}

#[derive(Default)]
pub(crate) struct ReplacementImportNeeds {
    pub(crate) create_component: bool,
    pub(crate) class_resolver: bool,
    pub(crate) system_prop_map: bool,
    pub(crate) system_prop_groups: bool,
    pub(crate) typed_system_props: bool,
    pub(crate) dynamic_prop_config: bool,
    pub(crate) transforms: bool,
    pub(crate) runtime_tables: bool,
    pub(crate) superseded_by: bool,
    pub(crate) prop_name_lists: BTreeSet<String>,
}

#[derive(Debug, Clone)]
pub struct GeneratedName {
    export: String,
    local: String,
}

impl GeneratedName {
    pub fn specifier(&self) -> String {
        if self.export == self.local { self.local.clone() } else { format!("{} as {}", self.export, self.local) }
    }
}

impl std::fmt::Display for GeneratedName {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.local)
    }
}

impl GeneratedNames {
    pub fn exports() -> Self {
        Self::chosen(|name| name.to_string(), [])
    }

    pub fn free_in<'a>(source: &str, list_keys: impl IntoIterator<Item = &'a String>) -> Self {
        let source = decode_unicode_escapes(source);
        Self::chosen(
            |name| {
                std::iter::once(name.to_string())
                    .chain((1..).map(|n| format!("{name}${n}")))
                    .find(|candidate| !spells_identifier(&source, candidate))
                    .expect("an unbounded sequence has a free name")
            },
            list_keys,
        )
    }

    fn chosen<'a>(local: impl Fn(&str) -> String, list_keys: impl IntoIterator<Item = &'a String>) -> Self {
        let name = |export: String| GeneratedName { local: local(&export), export };
        Self {
            create_component: name("createComponent".into()),
            create_class_resolver: name("createClassResolver".into()),
            create_composed_family: name("createComposedFamily".into()),
            create_composed_family_with_context: name("createComposedFamilyWithContext".into()),
            system_prop_map: name("systemPropMap".into()),
            system_prop_groups: name("systemPropGroups".into()),
            typed_system_props: name("typedSystemProps".into()),
            dynamic_prop_config: name("dynamicPropConfig".into()),
            transforms: name("transforms".into()),
            animus_tables: name("animusTables".into()),
            superseded_by: name("supersededBy".into()),
            prop_name_lists: list_keys
                .into_iter()
                .map(|key| (key.clone(), name(config::prop_name_list_export(key))))
                .collect(),
        }
    }

    pub(crate) fn system_props_specifiers(&self, needs: &ReplacementImportNeeds) -> Vec<String> {
        let fixed = [
            (needs.system_prop_map, &self.system_prop_map),
            (needs.system_prop_groups, &self.system_prop_groups),
            (needs.typed_system_props, &self.typed_system_props),
            (needs.dynamic_prop_config, &self.dynamic_prop_config),
            (needs.transforms, &self.transforms),
            (needs.runtime_tables, &self.animus_tables),
            (needs.superseded_by, &self.superseded_by),
        ];
        let lists = needs.prop_name_lists.iter().map(|key| self.prop_name_list(key).specifier());
        needed_specifiers(&fixed).chain(lists).collect()
    }

    pub(crate) fn runtime_specifiers(&self, needs: &ReplacementImportNeeds, composed_family: bool) -> Vec<String> {
        let fixed = [
            (needs.create_component, &self.create_component),
            (needs.class_resolver, &self.create_class_resolver),
            (composed_family, &self.create_composed_family),
        ];
        needed_specifiers(&fixed).collect()
    }

    pub(crate) fn compose_context_specifier(&self) -> String {
        self.create_composed_family_with_context.specifier()
    }

    pub fn prop_name_list(&self, key: &str) -> GeneratedName {
        self.prop_name_lists.get(key).cloned().unwrap_or_else(|| {
            let export = config::prop_name_list_export(key);
            GeneratedName { local: export.clone(), export }
        })
    }
}

fn needed_specifiers<'a>(imports: &'a [(bool, &'a GeneratedName)]) -> impl Iterator<Item = String> + 'a {
    imports.iter().filter(|(needed, _)| *needed).map(|(_, name)| name.specifier())
}

fn decode_unicode_escapes(source: &str) -> std::borrow::Cow<'_, str> {
    if !source.contains("\\u") {
        return std::borrow::Cow::Borrowed(source);
    }
    let mut decoded = String::with_capacity(source.len());
    let mut rest = source;
    while let Some(at) = rest.find("\\u") {
        decoded.push_str(&rest[..at]);
        let after = &rest[at + 2..];
        let (digits, consumed) = match after.strip_prefix('{') {
            Some(braced) => braced.find('}').map_or(("", 0), |end| (&braced[..end], end + 2)),
            None => (after.get(..4).unwrap_or(""), 4),
        };
        let encoded = Some(digits)
            .filter(|digits| !digits.is_empty() && digits.bytes().all(|b| b.is_ascii_hexdigit()))
            .and_then(|digits| u32::from_str_radix(digits, 16).ok())
            .and_then(char::from_u32);
        match encoded {
            Some(character) => {
                decoded.push(character);
                rest = &after[consumed..];
            }
            None => {
                decoded.push_str("\\u");
                rest = after;
            }
        }
    }
    decoded.push_str(rest);
    std::borrow::Cow::Owned(decoded)
}

fn spells_identifier(source: &str, name: &str) -> bool {
    let continues = oxc::syntax::identifier::is_identifier_part;
    source.match_indices(name).any(|(at, _)| {
        !source[..at].chars().next_back().is_some_and(continues)
            && !source[at + name.len()..].chars().next().is_some_and(continues)
    })
}

#[derive(Clone, Copy)]
pub struct ConfigInputs<'a> {
    pub group_registry: &'a FxHashMap<String, Vec<String>>,
    pub variant_options: bool,
    pub trusted_factories: bool,
}

pub const PURE_ANNOTATION: &str = "/* @__PURE__ */ ";

pub fn generate_replacement(
    filename: &str,
    chain: &ChainFacts,
    prefix: &str,
    payload: Option<&ReplacementPayload>,
    inputs: ConfigInputs<'_>,
    names: &GeneratedNames,
) -> Result<String, AssembleError> {
    let d = &chain.descriptor;
    let class_name = component_class_name(filename, &d.binding, prefix, payload);
    let config = build_config(filename, &d.binding, chain, prefix, payload, inputs, names)?;
    let has_system_props = payload.is_some_and(|p| !p.system_prop_names.is_empty());
    let has_dynamic_props = payload.is_some_and(|p| p.has_dynamic_props);
    let maps = match (has_system_props, has_dynamic_props) {
        (true, true) => format!(", {}, {}", names.system_prop_map, names.dynamic_prop_config),
        (true, false) => format!(", {}", names.system_prop_map),
        (false, _) => String::new(),
    };

    let pure = inputs.trusted_factories && (d.terminal != TerminalKind::AsComponent || !d.tag.contains('.'));
    let mark = if pure { PURE_ANNOTATION } else { "" };
    Ok(if d.terminal == TerminalKind::AsClass {
        format!("{mark}{}('{}', {}{})", names.create_class_resolver, class_name, config, maps)
    } else {
        let tag = match d.terminal {
            TerminalKind::AsComponent => d.tag.clone(),
            TerminalKind::AsPart => "null".to_string(),
            _ => format!("'{}'", d.tag),
        };
        format!("{mark}{}({}, '{}', {}{})", names.create_component, tag, class_name, config, maps)
    })
}

pub fn assemble_replacements(
    filename: &str,
    facts: &FileFacts,
    prefix: &str,
    payloads: Option<&HashMap<String, ReplacementPayload>>,
    inputs: ConfigInputs<'_>,
    names: &GeneratedNames,
) -> Result<Vec<(u32, u32, String)>, AssembleError> {
    let mut out = Vec::new();
    for chain in &facts.chains {
        if !chain.descriptor.extractable || chain.fatal_error.is_some() {
            continue;
        }
        let payload = match payloads {
            Some(map) => match map.get(&chain.descriptor.binding) {
                Some(p) => Some(p),
                None => continue,
            },
            None => None,
        };
        let text = generate_replacement(filename, chain, prefix, payload, inputs, names)?;
        out.push((chain.descriptor.span.0, chain.descriptor.span.1, text));
    }
    Ok(out)
}
