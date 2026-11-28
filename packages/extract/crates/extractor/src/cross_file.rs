use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;

use crate::chain_walk::TerminalKind;
use crate::facts::{ChainFacts, FileFacts, StageFacts};
use crate::usage_facts::{TagFact, UsageFact};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CrossFileFacts {
    pub component_names: BTreeSet<String>,
    pub class_resolvers: BTreeSet<String>,
    pub member_bindings: BTreeMap<String, BTreeMap<String, String>>,
    pub rendered_components: BTreeSet<String>,
    pub variant_options: BTreeMap<String, BTreeMap<String, BTreeSet<String>>>,
    pub state_names: BTreeMap<String, BTreeSet<String>>,
}

#[derive(Default)]
struct ComponentMetadata {
    component_names: BTreeSet<String>,
    class_resolvers: BTreeSet<String>,
    slot_bindings: BTreeSet<String>,
    variant_options: BTreeMap<String, BTreeMap<String, BTreeSet<String>>>,
    state_names: BTreeMap<String, BTreeSet<String>>,
}

fn collect_component_metadata(files: &BTreeMap<String, FileFacts>) -> ComponentMetadata {
    let mut metadata = ComponentMetadata::default();
    for file in files.values() {
        collect_file_metadata(&mut metadata, file);
    }
    metadata
}

fn collect_file_metadata(metadata: &mut ComponentMetadata, file: &FileFacts) {
    for chain in &file.chains {
        collect_chain_metadata(metadata, chain);
    }
    for (_, binding) in file.compose.iter().flat_map(|family| &family.slots) {
        metadata.slot_bindings.insert(binding.clone());
        metadata.component_names.insert(binding.clone());
    }
}

fn collect_chain_metadata(metadata: &mut ComponentMetadata, chain: &ChainFacts) {
    let descriptor = &chain.descriptor;
    if !descriptor.extractable {
        return;
    }

    metadata
        .component_names
        .insert(descriptor.binding.clone());
    if descriptor.terminal == TerminalKind::AsClass {
        metadata
            .class_resolvers
            .insert(descriptor.binding.clone());
    }
    for stage in &chain.stages {
        collect_stage_metadata(metadata, &descriptor.binding, stage);
    }
}

fn collect_stage_metadata(
    metadata: &mut ComponentMetadata,
    binding: &str,
    stage: &StageFacts,
) {
    let Some(value) = &stage.value else {
        return;
    };

    match stage.method.as_str() {
        "variant" => {
            let prop = crate::chain_merge::variant_prop(value).to_string();
            let options = value["variants"]
                .as_object()
                .into_iter()
                .flat_map(|variants| variants.keys())
                .cloned();
            metadata
                .variant_options
                .entry(binding.to_string())
                .or_default()
                .entry(prop)
                .or_default()
                .extend(options);
        }
        "states" => {
            let Some(states) = value.as_object() else {
                return;
            };
            metadata
                .state_names
                .entry(binding.to_string())
                .or_default()
                .extend(states.keys().cloned());
        }
        _ => {}
    }
}

fn collect_rendered_components(
    files: &BTreeMap<String, FileFacts>,
    metadata: &ComponentMetadata,
) -> BTreeSet<String> {
    let mut rendered_components = metadata.class_resolvers.clone();
    rendered_components.extend(metadata.slot_bindings.iter().cloned());

    for file in files.values() {
        let augmented = augmented_component_names(file, metadata);
        rendered_components.extend(
            file.usage
                .iter()
                .filter_map(|usage| rendered_component_for_usage(usage, &augmented))
                .map(str::to_owned),
        );
    }

    rendered_components
}

fn augmented_component_names(
    file: &FileFacts,
    metadata: &ComponentMetadata,
) -> BTreeSet<String> {
    let mut augmented = metadata.component_names.clone();
    augmented.extend(
        file.imports
            .iter()
            .filter(|import| metadata.component_names.contains(&import.imported))
            .map(|import| import.local.clone()),
    );
    augmented
}

fn rendered_component_for_usage<'a>(
    usage: &'a UsageFact,
    augmented: &'a BTreeSet<String>,
) -> Option<&'a str> {
    match usage {
        UsageFact::Element {
            tag: TagFact::Ident(name),
            ..
        } if augmented.contains(name) => Some(name),
        UsageFact::CreateElement {
            ident: Some(name), ..
        } if augmented.contains(name) => Some(name),
        _ => None,
    }
}

pub fn resolve_cross_file(
    files: &BTreeMap<String, FileFacts>,
    member_bindings: BTreeMap<String, BTreeMap<String, String>>,
) -> CrossFileFacts {
    let metadata = collect_component_metadata(files);
    let rendered_components = collect_rendered_components(files, &metadata);
    let ComponentMetadata {
        component_names,
        class_resolvers,
        variant_options,
        state_names,
        ..
    } = metadata;

    CrossFileFacts {
        component_names,
        class_resolvers,
        member_bindings,
        rendered_components,
        variant_options,
        state_names,
    }
}
