//! Forced-emission overrides: parses the `staticCss` declaration and
//! synthesizes usage so forced styles survive ordinary reconciliation.

use rustc_hash::{FxHashMap, FxHashSet};
use serde::Deserialize;
use serde_json::Value;

use crate::analyze_css::CssDiagnostic;
use crate::jsx_scan::{
    ComponentUsageConfig, DynamicPropUsage, StateUsage, SystemPropUsage, UsageScanResult,
    VariantUsage, VariantValue,
};
use crate::reconcile::{EliminatedDetail, UsageLedger};

/// Pseudo-file attributed to staticCss diagnostics.
pub(crate) const STATIC_CSS_SOURCE: &str = "staticCss";

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StaticCssConfig {
    pub components: FxHashMap<String, ComponentOverride>,
    pub system_props: FxHashMap<String, Vec<Value>>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ComponentOverride {
    pub variants: Option<VariantsOverride>,
    pub states: Option<ListOrAll>,
    pub dynamic_props: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum VariantsOverride {
    /// `'*'` — every option of every declared variant prop.
    All(String),
    /// Per-prop: `'*'` or an explicit option list.
    PerProp(FxHashMap<String, ListOrAll>),
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum ListOrAll {
    All(String),
    List(Vec<String>),
}

impl StaticCssConfig {
    pub fn parse(json: &str) -> Result<Self, String> {
        let trimmed = json.trim();
        if trimmed.is_empty() || trimmed == "null" {
            return Ok(Self::default());
        }
        serde_json::from_str(trimmed).map_err(|e| format!("invalid staticCss JSON: {}", e))
    }

    pub fn is_empty(&self) -> bool {
        self.components.is_empty() && self.system_props.is_empty()
    }
}

/// Forced counts and detail rows merged into the reconciliation report.
#[derive(Debug, Clone, Default)]
pub struct ForcedReport {
    pub components_forced: usize,
    pub variants_forced: usize,
    pub states_forced: usize,
    pub details: Vec<EliminatedDetail>,
}

#[derive(Debug, Default)]
pub struct ForcedInjection {
    /// Synthetic usage appended to the per-file scan results before the
    /// ledger is built.
    pub scan: UsageScanResult,
    /// Forced system-prop `(prop, value)` pairs for the utility stream.
    pub utility_values: Vec<(String, Value)>,
    pub custom_dynamic: Vec<DynamicPropUsage>,
    /// Component bindings to include in identity reachability (activity
    /// floors for their system props).
    pub forced_bindings: Vec<String>,
    /// `kind: "warn"` diagnostics for unmatched declarations.
    pub warnings: Vec<CssDiagnostic>,
    pub report: ForcedReport,
}

pub fn merge_into_report(
    report: &mut crate::reconcile::ReconciliationReport,
    forced: &ForcedReport,
) {
    report.components_forced = forced.components_forced;
    report.variants_forced = forced.variants_forced;
    report.states_forced = forced.states_forced;
    report
        .eliminated_details
        .extend(forced.details.iter().cloned());
}

/// A `staticCss` entry naming nothing the analysis knows, or written in a
/// shape it does not read, by `code`.
fn warn(warnings: &mut Vec<CssDiagnostic>, component: &str, message: String, code: &str) {
    warnings.push(crate::analyze_css::diagnostic(STATIC_CSS_SOURCE, component, "warn", message, Some(code)));
}

fn sorted_keys<V>(map: &FxHashMap<String, V>) -> Vec<&String> {
    let mut keys: Vec<&String> = map.keys().collect();
    keys.sort();
    keys
}

fn is_star(s: &str) -> bool {
    s == "*"
}

/// Build the synthetic injection for a parsed declaration. A variant with no
/// default option gets no ledger entry: one would prune it to the forced set.
pub fn build_forced_injection(
    config: &StaticCssConfig,
    known_bindings: &FxHashSet<String>,
    usage_configs: &FxHashMap<String, ComponentUsageConfig>,
    custom_props_by_binding: &FxHashMap<String, FxHashSet<String>>,
    system_prop_exists: &dyn Fn(&str) -> bool,
    observed: &UsageLedger,
) -> ForcedInjection {
    let mut out = ForcedInjection::default();

    for name in sorted_keys(&config.components) {
        let ov = &config.components[name];

        if !known_bindings.contains(name) {
            warn(
                &mut out.warnings,
                name,
                format!("staticCss names unknown component '{}'", name),
                crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
            );
            continue;
        }

        out.scan.rendered_components.insert(name.clone());
        out.forced_bindings.push(name.clone());
        if !observed.rendered_components.contains(name) {
            out.report.components_forced += 1;
            out.report.details.push(EliminatedDetail {
                component: name.clone(),
                kind: "forced".to_string(),
                name: None,
                reason: "component kept: forced by staticCss (not rendered in any analyzed file)"
                    .to_string(),
            });
        }

        let declared = usage_configs.get(name);

        match &ov.variants {
            None => {}
            Some(VariantsOverride::All(star)) => {
                if !is_star(star) {
                    warn(
                        &mut out.warnings,
                        name,
                        format!(
                            "staticCss variants for '{}' must be '*' or a per-prop map (got '{}')",
                            name, star
                        ),
                        crate::analyze_css::STATIC_CSS_INVALID_SHAPE,
                    );
                } else if let Some(cfg) = declared {
                    let mut props: Vec<&String> = cfg.variants.keys().collect();
                    props.sort();
                    for prop in props {
                        force_variant_prop_all(&mut out, name, prop, cfg, observed);
                    }
                } else {
                    warn(
                        &mut out.warnings,
                        name,
                        format!("staticCss forces variants on '{}', which declares none", name),
                        crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
                    );
                }
            }
            Some(VariantsOverride::PerProp(per_prop)) => {
                for prop in sorted_keys(per_prop) {
                    let declared_prop =
                        declared.and_then(|cfg| cfg.variants.get(prop).map(|_| cfg));
                    let Some(cfg) = declared_prop else {
                        warn(
                            &mut out.warnings,
                            name,
                            format!(
                                "staticCss names unknown variant prop '{}' on '{}'",
                                prop, name
                            ),
                            crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
                        );
                        continue;
                    };
                    match &per_prop[prop] {
                        ListOrAll::All(star) if is_star(star) => {
                            force_variant_prop_all(&mut out, name, prop, cfg, observed);
                        }
                        ListOrAll::All(other) => {
                            warn(
                                &mut out.warnings,
                                name,
                                format!(
                                    "staticCss variant list for '{}.{}' must be '*' or an array (got '{}')",
                                    name, prop, other
                                ),
                                crate::analyze_css::STATIC_CSS_INVALID_SHAPE,
                            );
                        }
                        ListOrAll::List(options) => {
                            let (declared_options, default_option) = &cfg.variants[prop];
                            for option in options {
                                if !declared_options.contains(option) {
                                    warn(
                                        &mut out.warnings,
                                        name,
                                        format!(
                                            "staticCss names unknown option '{}' for '{}.{}'",
                                            option, name, prop
                                        ),
                                        crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
                                    );
                                    continue;
                                }
                                // Only default-bearing props get a ledger row.
                                if default_option.is_some() {
                                    out.scan.variant_usages.push(VariantUsage {
                                        component_binding: name.clone(),
                                        variant_prop: prop.clone(),
                                        value: VariantValue::Literal(option.clone()),
                                    });
                                }
                                record_forced_variant(&mut out, name, prop, option, observed);
                            }
                        }
                    }
                }
            }
        }

        match &ov.states {
            None => {}
            Some(ListOrAll::All(star)) => {
                if !is_star(star) {
                    warn(
                        &mut out.warnings,
                        name,
                        format!(
                            "staticCss states for '{}' must be '*' or an array (got '{}')",
                            name, star
                        ),
                        crate::analyze_css::STATIC_CSS_INVALID_SHAPE,
                    );
                } else if let Some(cfg) = declared {
                    let mut states: Vec<&String> = cfg.states.iter().collect();
                    states.sort();
                    for state in states {
                        push_forced_state(&mut out, name, state, observed);
                    }
                } else {
                    warn(
                        &mut out.warnings,
                        name,
                        format!("staticCss forces states on '{}', which declares none", name),
                        crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
                    );
                }
            }
            Some(ListOrAll::List(states)) => {
                for state in states {
                    let declared_state = declared
                        .map(|cfg| cfg.states.contains(state))
                        .unwrap_or(false);
                    if !declared_state {
                        warn(
                            &mut out.warnings,
                            name,
                            format!("staticCss names unknown state '{}' on '{}'", state, name),
                            crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
                        );
                        continue;
                    }
                    push_forced_state(&mut out, name, state, observed);
                }
            }
        }

        for prop in &ov.dynamic_props {
            let declared_prop = custom_props_by_binding
                .get(name)
                .map(|props| props.contains(prop))
                .unwrap_or(false);
            if !declared_prop {
                warn(
                    &mut out.warnings,
                    name,
                    format!(
                        "staticCss names unknown custom prop '{}' on '{}'",
                        prop, name
                    ),
                    crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
                );
                continue;
            }
            out.custom_dynamic.push(DynamicPropUsage {
                prop_name: prop.clone(),
                binding: name.clone(),
                at: None,
            });
        }
    }

    for prop in sorted_keys(&config.system_props) {
        if !system_prop_exists(prop) {
            warn(
                &mut out.warnings,
                prop,
                format!("staticCss names unknown system prop '{}'", prop),
                crate::analyze_css::STATIC_CSS_UNKNOWN_NAME,
            );
            continue;
        }
        for value in &config.system_props[prop] {
            out.scan.system_prop_usages.push(SystemPropUsage {
                prop_name: prop.clone(),
                value: value.clone(),
                binding: STATIC_CSS_SOURCE.to_string(),
                uses: Vec::new(),
            });
            out.utility_values.push((prop.clone(), value.clone()));
        }
    }

    out
}

/// Wildcard variant forcing: the ledger's `VariantValue::Dynamic` expansion covers
/// every declared option; counts and details resolve the concrete options.
fn force_variant_prop_all(
    out: &mut ForcedInjection,
    binding: &str,
    prop: &str,
    cfg: &ComponentUsageConfig,
    observed: &UsageLedger,
) {
    let (options, default_option) = &cfg.variants[prop];
    // Only default-bearing props get a ledger entry.
    if default_option.is_some() {
        out.scan.variant_usages.push(VariantUsage {
            component_binding: binding.to_string(),
            variant_prop: prop.to_string(),
            value: VariantValue::Dynamic,
        });
    }
    let mut sorted: Vec<&String> = options.iter().collect();
    sorted.sort();
    for option in sorted {
        record_forced_variant(out, binding, prop, option, observed);
    }
}

fn record_forced_variant(
    out: &mut ForcedInjection,
    binding: &str,
    prop: &str,
    option: &str,
    observed: &UsageLedger,
) {
    let already_observed = observed
        .variant_usage
        .get(binding)
        .and_then(|props| props.get(prop))
        .map(|set| set.contains(option))
        .unwrap_or(false);
    if !already_observed {
        out.report.variants_forced += 1;
        out.report.details.push(EliminatedDetail {
            component: binding.to_string(),
            kind: "forced".to_string(),
            name: Some(option.to_string()),
            reason: format!(
                "variant option '{}' on prop '{}' kept: forced by staticCss",
                option, prop
            ),
        });
    }
}

fn push_forced_state(
    out: &mut ForcedInjection,
    binding: &str,
    state: &str,
    observed: &UsageLedger,
) {
    out.scan.state_usages.push(StateUsage {
        component_binding: binding.to_string(),
        state_name: state.to_string(),
    });
    let already_observed = observed
        .state_usage
        .get(binding)
        .map(|set| set.contains(state))
        .unwrap_or(false);
    if !already_observed {
        out.report.states_forced += 1;
        out.report.details.push(EliminatedDetail {
            component: binding.to_string(),
            kind: "forced".to_string(),
            name: Some(state.to_string()),
            reason: "state kept: forced by staticCss".to_string(),
        });
    }
}
