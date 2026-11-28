use rustc_hash::{FxHashMap, FxHashSet};

use crate::css::ComponentCss;
use crate::jsx_scan::{UsageScanResult, VariantUsage, VariantValue};

pub type VariantConfigMap =
    FxHashMap<String, FxHashMap<String, (FxHashSet<String>, Option<String>)>>;

#[derive(Debug, Clone, Default)]
pub struct UsageLedger {
    pub rendered_components: FxHashSet<String>,
    pub variant_usage: FxHashMap<String, FxHashMap<String, FxHashSet<String>>>,
    pub state_usage: FxHashMap<String, FxHashSet<String>>,
}

pub fn pool_shared_usage<'a>(
    ledger: &mut UsageLedger,
    groups: impl IntoIterator<Item = Vec<&'a str>>,
    parent_components: &FxHashSet<String>,
) {
    for ids in groups.into_iter().filter(|ids| ids.len() > 1) {
        let rendered = ids.iter().any(|id| ledger.rendered_components.contains(*id));
        let kept: Vec<&str> = ids
            .iter()
            .copied()
            .filter(|id| ledger.rendered_components.contains(*id) || parent_components.contains(*id))
            .collect();
        if kept.is_empty() {
            continue;
        }
        let variant_usage: Option<Vec<_>> = kept.iter().map(|id| ledger.variant_usage.get(*id)).collect();
        let variants = variant_usage.map(|usage| {
            let mut pooled: FxHashMap<String, FxHashSet<String>> = FxHashMap::default();
            for (prop, options) in usage.iter().flat_map(|axes| axes.iter()) {
                if usage.iter().all(|axes| axes.contains_key(prop)) {
                    pooled.entry(prop.clone()).or_default().extend(options.iter().cloned());
                }
            }
            pooled
        });
        let state_usage: Option<Vec<_>> = kept.iter().map(|id| ledger.state_usage.get(*id)).collect();
        let states = state_usage.map(|usage| usage.into_iter().flatten().cloned().collect::<FxHashSet<String>>());
        for id in ids {
            if rendered {
                ledger.rendered_components.insert(id.to_string());
            }
            match &variants {
                Some(pooled) => ledger.variant_usage.insert(id.to_string(), pooled.clone()),
                None => ledger.variant_usage.remove(id),
            };
            match &states {
                Some(pooled) => ledger.state_usage.insert(id.to_string(), pooled.clone()),
                None => ledger.state_usage.remove(id),
            };
        }
    }
}

pub fn build_ledger(
    all_results: &[UsageScanResult],
    variant_configs: &VariantConfigMap,
) -> UsageLedger {
    let mut ledger = UsageLedger::default();
    let mut unbounded: FxHashSet<(&str, &str)> = FxHashSet::default();

    for result in all_results {
        for binding in &result.rendered_components {
            ledger.rendered_components.insert(binding.clone());
        }

        for usage in &result.variant_usages {
            let VariantUsage {
                component_binding,
                variant_prop,
                value,
            } = usage;

            let used_set = ledger
                .variant_usage
                .entry(component_binding.clone())
                .or_default()
                .entry(variant_prop.clone())
                .or_default();

            match value {
                VariantValue::Dynamic => match variant_configs
                    .get(component_binding)
                    .and_then(|vc| vc.get(variant_prop))
                {
                    Some(prop_config) => used_set.extend(prop_config.0.iter().cloned()),
                    None => {
                        unbounded.insert((component_binding.as_str(), variant_prop.as_str()));
                    }
                },
                VariantValue::Default => {
                    if let Some(default) = variant_configs
                        .get(component_binding)
                        .and_then(|vc| vc.get(variant_prop))
                        .and_then(|(_, default)| default.as_ref())
                    {
                        used_set.insert(default.clone());
                    }
                }
                VariantValue::Literal(literal) => {
                    used_set.insert(literal.clone());
                }
            }
        }

        for id in &result.states_known {
            ledger.state_usage.entry(id.clone()).or_default();
        }

        for usage in &result.state_usages {
            ledger
                .state_usage
                .entry(usage.component_binding.clone())
                .or_default()
                .insert(usage.state_name.clone());
        }
    }

    for (binding, prop) in unbounded {
        if let Some(prop_map) = ledger.variant_usage.get_mut(binding) {
            prop_map.remove(prop);
        }
    }
    ledger
        .variant_usage
        .retain(|_binding, prop_map| !prop_map.is_empty());

    ledger
}

#[derive(Debug, Clone, Default, serde::Serialize)]
pub struct ReconciliationReport {
    pub components_total: usize,
    pub components_extracted: usize,
    pub components_eliminated: usize,
    pub variants_total: usize,
    pub variants_used: usize,
    pub variants_eliminated: usize,
    pub states_total: usize,
    pub states_used: usize,
    pub states_eliminated: usize,
    pub components_forced: usize,
    pub variants_forced: usize,
    pub states_forced: usize,
    pub eliminated_details: Vec<EliminatedDetail>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct EliminatedDetail {
    pub component: String,
    pub file: Option<String>,
    pub kind: String,
    pub prop: Option<String>,
    pub name: Option<String>,
    pub reason: String,
    pub at: Option<DefinitionAt>,
    pub kept_elsewhere: bool,
    #[serde(skip)]
    pub index: usize,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct DefinitionAt {
    pub file: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offset: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub column: Option<u32>,
}

impl EliminatedDetail {
    pub fn new(component_id: &str, kind: &str, name: Option<String>, reason: String) -> Self {
        let (file, binding) = match component_id.rsplit_once("::") {
            Some((file, binding)) => (Some(file.to_string()), binding),
            None => (None, component_id),
        };
        EliminatedDetail {
            component: binding.to_string(),
            file,
            kind: kind.to_string(),
            prop: None,
            name,
            reason,
            at: None,
            kept_elsewhere: false,
            index: 0,
        }
    }
}

fn impossible_condition(
    conditions: &crate::css::CompoundConditions,
    eliminated_options: &FxHashMap<String, FxHashSet<String>>,
) -> Option<String> {
    let spelled = |value: &serde_json::Value| match value {
        serde_json::Value::String(text) => Some(text.clone()),
        serde_json::Value::Number(number) => Some(number.to_string()),
        _ => None,
    };
    conditions.iter().find_map(|(prop, expected)| {
        let alternatives: Option<Vec<String>> = match expected {
            serde_json::Value::Array(items) => items.iter().map(spelled).collect(),
            value => spelled(value).map(|value| vec![value]),
        };
        let alternatives = alternatives.filter(|alternatives| !alternatives.is_empty())?;
        let pruned = eliminated_options.get(prop)?;
        alternatives.iter().all(|value| pruned.contains(value)).then(|| format!("{prop} {}", alternatives.join(" or ")))
    })
}

pub fn reconcile(
    components: &mut Vec<(String, ComponentCss)>,
    ledger: &UsageLedger,
    parent_components: &FxHashSet<String>,
    compound_conditions: &FxHashMap<&str, &[crate::css::CompoundConfig]>,
) -> ReconciliationReport {
    let mut report = ReconciliationReport {
        components_total: components.len(),
        ..Default::default()
    };

    for (_, css) in components.iter() {
        for variant in &css.variants {
            report.variants_total += variant.options.len();
        }
        report.states_total += css.states.len();
    }

    let mut to_remove: Vec<usize> = Vec::new();

    for (i, (component_id, css)) in components.iter().enumerate() {
        if !ledger.rendered_components.contains(component_id)
            && !parent_components.contains(component_id)
        {
            to_remove.push(i);
            report.eliminated_details.push(EliminatedDetail::new(
                component_id,
                "component",
                None,
                "component not rendered and not a parent".to_string(),
            ));
            for variant in &css.variants {
                report.variants_eliminated += variant.options.len();
            }
            report.states_eliminated += css.states.len();
        }
    }

    for &i in to_remove.iter().rev() {
        components.remove(i);
    }

    report.components_eliminated = to_remove.len();
    report.components_extracted = components.len();

    for (component_id, css) in components.iter_mut() {
        let binding = extract_binding(component_id).to_string();
        let mut eliminated_options: FxHashMap<String, FxHashSet<String>> = FxHashMap::default();

        for variant in css.variants.iter_mut() {
            let used_options = ledger
                .variant_usage
                .get(component_id.as_str())
                .and_then(|vu| vu.get(&variant.prop));

            match used_options {
                None => {}
                Some(used_set) => {
                    let before_count = variant.options.len();
                    let mut eliminated_here: Vec<String> = Vec::new();
                    variant.options.retain(|(option_name, _)| {
                        let keep = used_set.contains(option_name);
                        if !keep {
                            eliminated_here.push(option_name.clone());
                        }
                        keep
                    });
                    let after_count = variant.options.len();
                    let eliminated_count = before_count - after_count;
                    report.variants_eliminated += eliminated_count;

                    eliminated_options.entry(variant.prop.clone()).or_default().extend(eliminated_here.iter().cloned());
                    for eliminated_option in eliminated_here {
                        let reason = format!(
                            "variant option '{}' on prop '{}' not in used set",
                            eliminated_option, variant.prop
                        );
                        report.eliminated_details.push(EliminatedDetail {
                            prop: Some(variant.prop.clone()),
                            ..EliminatedDetail::new(component_id, "variant", Some(eliminated_option), reason)
                        });
                    }
                }
            }
        }

        let used_states = ledger.state_usage.get(component_id.as_str());
        match used_states {
            None => {}
            Some(used_set) => {
                let before_count = css.states.len();
                let mut eliminated_here: Vec<String> = Vec::new();
                css.states.retain(|(state_name, _)| {
                    let keep = used_set.contains(state_name);
                    if !keep {
                        eliminated_here.push(state_name.clone());
                    }
                    keep
                });
                let after_count = css.states.len();
                let eliminated_count = before_count - after_count;
                report.states_eliminated += eliminated_count;

                for eliminated_state in eliminated_here {
                    let reason = format!("state '{}' not in used set for component '{}'", eliminated_state, binding);
                    report.eliminated_details.push(EliminatedDetail::new(
                        component_id,
                        "state",
                        Some(eliminated_state),
                        reason,
                    ));
                }
            }
        }

        let Some(configs) = compound_conditions.get(component_id.as_str()) else { continue };
        for (index, (conditions, _)) in configs.iter().enumerate() {
            let Some(styles) = css.compounds.get_mut(index) else { continue };
            if styles.all_declarations().next().is_none() {
                continue;
            }
            let Some(why) = impossible_condition(conditions, &eliminated_options) else {
                continue;
            };
            *styles = crate::theme::ResolvedStyles::default();
            report.eliminated_details.push(EliminatedDetail {
                index,
                ..EliminatedDetail::new(
                    component_id,
                    "compound",
                    Some(index.to_string()),
                    format!("compound {index} needs {why}, which no render carries"),
                )
            });
        }
    }

    report.variants_used = report.variants_total - report.variants_eliminated;
    report.states_used = report.states_total - report.states_eliminated;

    report
}

fn extract_binding(component_id: &str) -> &str {
    component_id
        .rfind("::")
        .map(|pos| &component_id[pos + 2..])
        .unwrap_or(component_id)
}

pub fn identify_prospective_eliminations(
    components: &[(String, ComponentCss)],
    ledger: &UsageLedger,
    parent_components: &FxHashSet<String>,
) -> Vec<EliminatedDetail> {
    let mut details = Vec::new();
    for (component_id, _css) in components.iter() {
        if !ledger.rendered_components.contains(component_id)
            && !parent_components.contains(component_id)
        {
            details.push(EliminatedDetail::new(
                component_id,
                "prospective_component",
                None,
                "component not rendered and not a parent (would be eliminated in production build)".to_string(),
            ));
        }
    }
    details
}

pub struct DefinitionSites<'a> {
    pub files: &'a std::collections::BTreeMap<String, crate::facts::FileFacts>,
    pub chains: &'a FxHashMap<&'a str, (&'a str, usize)>,
    pub parents: &'a FxHashMap<String, String>,
    pub compounds: &'a FxHashMap<&'a str, &'a [crate::css::CompoundConfig]>,
}

type SiteKey = (String, u32, &'static str, Option<String>, Option<String>);

impl DefinitionSites<'_> {
    fn chain(&self, id: &str) -> Option<(&str, &crate::chain_walk::ChainDescriptor)> {
        let &(file, index) = self.chains.get(id)?;
        Some((file, &self.files.get(file)?.chains.get(index)?.descriptor))
    }

    fn lineage<'s>(&'s self, id: &'s str) -> Vec<(&'s str, &'s crate::chain_walk::ChainDescriptor)> {
        std::iter::successors(Some(id), |id| self.parents.get(*id).map(String::as_str))
            .take(64)
            .map_while(|id| self.chain(id))
            .collect()
    }

    fn key(&self, id: &str, method: &str, axis: Option<&str>, name: &str) -> Option<(String, u32)> {
        self.lineage(id).into_iter().find_map(|(file, chain)| {
            chain
                .stages
                .iter()
                .filter(|stage| stage.method == method)
                .flat_map(|stage| &stage.keys)
                .rfind(|key| key.axis.as_deref() == axis && key.name == name)
                .map(|key| (file.to_string(), key.at))
        })
    }

    fn compound(&self, id: &str, index: usize) -> Option<(String, u32)> {
        let calls: Vec<(&str, u32)> = self
            .lineage(id)
            .into_iter()
            .rev()
            .flat_map(|(file, chain)| {
                chain.stages.iter().filter(|stage| stage.method == "compound").map(move |stage| (file, stage.method_at))
            })
            .collect();
        if self.compounds.get(id).map_or(0, |configs| configs.len()) != calls.len() {
            return None;
        }
        calls.get(index).map(|&(file, at)| (file.to_string(), at))
    }

    fn site(&self, id: &str, kind: &str, prop: Option<&str>, name: Option<&str>, index: usize) -> Option<(String, u32)> {
        match kind {
            "variant" => self.key(id, "variant", prop, name?),
            "state" => self.key(id, "states", None, name?),
            "compound" => self.compound(id, index),
            _ => None,
        }
        .or_else(|| self.chain(id).map(|(file, chain)| (file.to_string(), chain.span.0)))
    }

    fn site_key(&self, id: &str, kind: &'static str, prop: Option<&str>, name: Option<&str>, index: usize) -> Option<SiteKey> {
        let (file, at) = self.site(id, kind, prop, name, index)?;
        let named = (kind != "compound").then(|| name.map(str::to_string)).flatten();
        Some((file, at, kind, prop.map(str::to_string), named))
    }

    pub fn locate(&self, report: &mut ReconciliationReport, kept: &[(String, ComponentCss)]) {
        let mut kept_sites: FxHashSet<SiteKey> = FxHashSet::default();
        for (id, css) in kept {
            for variant in &css.variants {
                for (option, _) in &variant.options {
                    kept_sites.extend(self.site_key(id, "variant", Some(&variant.prop), Some(option), 0));
                }
            }
            for (state, _) in &css.states {
                kept_sites.extend(self.site_key(id, "state", None, Some(state), 0));
            }
            for (index, styles) in css.compounds.iter().enumerate() {
                if styles.all_declarations().next().is_some() {
                    kept_sites.extend(self.site_key(id, "compound", None, None, index));
                }
            }
        }
        for detail in &mut report.eliminated_details {
            let Some(file) = &detail.file else { continue };
            let id = format!("{file}::{}", detail.component);
            let kind: &'static str = match detail.kind.as_str() {
                "variant" => "variant",
                "state" => "state",
                "compound" => "compound",
                _ => "component",
            };
            let Some(key) = self.site_key(&id, kind, detail.prop.as_deref(), detail.name.as_deref(), detail.index) else {
                continue;
            };
            detail.kept_elsewhere = kind != "component" && kept_sites.contains(&key);
            detail.at = Some(DefinitionAt { file: key.0, offset: Some(key.1), line: None, column: None });
        }
    }
}

pub(crate) fn locate_lines(report: &mut serde_json::Value, lines: &mut crate::facts::SourceLines<'_>) {
    let Some(details) = report.get_mut("eliminated_details").and_then(serde_json::Value::as_array_mut) else {
        return;
    };
    for at in details.iter_mut().filter_map(|detail| detail.get_mut("at")).filter_map(serde_json::Value::as_object_mut) {
        let Some(offset) = at.remove("offset").and_then(|offset| offset.as_u64()) else { continue };
        let Some(file) = at.get("file").and_then(serde_json::Value::as_str) else { continue };
        let Some((source, starts)) = lines.of(file) else { continue };
        let Some((line, column)) = starts.line_column(source, offset as usize) else { continue };
        at.insert("line".to_string(), line.into());
        at.insert("column".to_string(), column.into());
    }
}
