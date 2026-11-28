//! Usage ledger construction, and pruning of unused components, variants
//! and states. Unconditional asClass/slot rendering is the caller's job.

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

/// Copies of one definition share their usage: each keeps what any copy's
/// usage keeps, so every copy prunes to the same CSS, which is written once.
/// A kept copy with no usage for an axis or for its states keeps all of it,
/// so the pool does too; a copy pruning eliminates takes no part. `groups`
/// are the component ids of each definition.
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
                VariantValue::Dynamic => {
                    if let Some(prop_config) = variant_configs
                        .get(component_binding)
                        .and_then(|vc| vc.get(variant_prop))
                    {
                        for option in &prop_config.0 {
                            used_set.insert(option.clone());
                        }
                    }
                }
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

        for usage in &result.state_usages {
            ledger
                .state_usage
                .entry(usage.component_binding.clone())
                .or_default()
                .insert(usage.state_name.clone());
        }
    }

    // An empty used-set would read as "nothing used, eliminate all"; dropping
    // the entry makes it absent, which reconcile treats as "keep all".
    for prop_map in ledger.variant_usage.values_mut() {
        prop_map.retain(|_prop, used_set| !used_set.is_empty());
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
    pub kind: String,
    pub name: Option<String>,
    pub reason: String,
}

/// Prunes what usage proves never renders: components, then variant options
/// and states, then each compound one of whose conditions needs only options
/// pruned here (`compound_conditions`, by component id, in compound order). A pruned compound keeps its place, emptied, so every
/// other compound keeps its index and class.
/// The condition of a compound no render can meet, as the runtime matches
/// it (`String(props[prop] ?? default)` against each expected value): a
/// variant whose every expected option is pruned. The conditions hold a
/// compound's string and list values only, so a state's never prunes one.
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
            report.eliminated_details.push(EliminatedDetail {
                component: extract_binding(component_id).to_string(),
                kind: "component".to_string(),
                name: None,
                reason: "component not rendered and not a parent".to_string(),
            });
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
        // The options pruned here, which no render can carry.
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
                        report.eliminated_details.push(EliminatedDetail {
                            component: binding.clone(),
                            kind: "variant".to_string(),
                            name: Some(eliminated_option.clone()),
                            reason: format!(
                                "variant option '{}' on prop '{}' not in used set",
                                eliminated_option, variant.prop
                            ),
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
                    report.eliminated_details.push(EliminatedDetail {
                        component: binding.clone(),
                        kind: "state".to_string(),
                        name: Some(eliminated_state.clone()),
                        reason: format!(
                            "state '{}' not in used set for component '{}'",
                            eliminated_state, binding
                        ),
                    });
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
                component: binding.clone(),
                kind: "compound".to_string(),
                name: Some(index.to_string()),
                reason: format!("compound {index} needs {why}, which no render carries"),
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
            details.push(EliminatedDetail {
                component: extract_binding(component_id).to_string(),
                kind: "prospective_component".to_string(),
                name: None,
                reason: "component not rendered and not a parent (would be eliminated in production build)".to_string(),
            });
        }
    }
    details
}
