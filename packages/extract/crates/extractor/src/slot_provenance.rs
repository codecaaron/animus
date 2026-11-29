use std::collections::{BTreeMap, BTreeSet};

use rustc_hash::FxHashMap;

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotOpening {
    pub rule: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub at: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

impl SlotOpening {
    pub(crate) fn rule(rule: &'static str) -> Self {
        Self { rule, file: None, at: None, line: None, detail: None }
    }

    pub(crate) fn in_file(self, file: &str) -> Self {
        Self { file: Some(file.to_string()), ..self }
    }

    pub(crate) fn detail(self, detail: impl Into<String>) -> Self {
        Self { detail: Some(detail.into()), ..self }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotKeeper {
    pub owner: String,
    #[serde(flatten)]
    pub opening: SlotOpening,
}

#[derive(Debug, Default, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotProvenance {
    pub usage: Vec<SlotOpening>,
    pub owners: BTreeMap<String, Vec<SlotOpening>>,
    pub props: BTreeMap<String, Vec<SlotKeeper>>,
    pub components: BTreeMap<String, BTreeMap<String, Vec<SlotOpening>>>,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub options: BTreeMap<String, Vec<OptionKeeper>>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OptionKeeper {
    pub axis: String,
    pub option: Option<String>,
    #[serde(flatten)]
    pub opening: SlotOpening,
}

impl SlotProvenance {
    pub(crate) fn locate(&mut self, lines: &mut crate::facts::SourceLines<'_>) {
        let openings = self
            .usage
            .iter_mut()
            .chain(self.owners.values_mut().flatten())
            .chain(self.props.values_mut().flatten().map(|keeper| &mut keeper.opening))
            .chain(self.components.values_mut().flat_map(|props| props.values_mut()).flatten())
            .chain(self.options.values_mut().flatten().map(|keeper| &mut keeper.opening));
        for opening in openings {
            let (Some(file), Some(at)) = (&opening.file, opening.at) else { continue };
            opening.line = lines.of(file).map(|(_, starts)| starts.line(at as usize));
        }
    }
}

pub(crate) fn keep_component_slot(
    reasons: &mut Option<FxHashMap<(String, String), Vec<SlotOpening>>>,
    id: &str,
    prop: &str,
    opening: impl FnOnce() -> SlotOpening,
) {
    if let Some(reasons) = reasons {
        let opening = opening();
        let known = reasons.entry((id.to_string(), prop.to_string())).or_default();
        if !known.contains(&opening) {
            known.push(opening);
        }
    }
}

pub(crate) fn escape(
    ids: &mut BTreeSet<String>,
    reasons: Option<&mut FxHashMap<String, Vec<SlotOpening>>>,
    new: impl IntoIterator<Item = String>,
    opening: impl Fn() -> SlotOpening,
) {
    match reasons {
        Some(reasons) => {
            for id in new {
                let opening = opening();
                let known = reasons.entry(id.clone()).or_default();
                if !known.contains(&opening) {
                    known.push(opening);
                }
                ids.insert(id);
            }
        }
        None => ids.extend(new),
    }
}
