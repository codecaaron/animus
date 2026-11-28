use std::collections::BTreeSet;

use rustc_hash::{FxHashMap, FxHashSet};
use serde_json::Value;

use crate::css::{ComponentCss, VariantCss};
use crate::facts::{ChainFacts, StageFacts};
use crate::theme::{
    merge_selector_group, resolve_styles, ConditionEmitOrder, CssDeclaration, PropConfig,
    PropConfigMap, ResolveContext, ResolvedStyles,
};

#[derive(Debug, Clone)]
pub struct ComponentPipelineOutput {
    pub component_css: ComponentCss,
    pub active_prop_names: Option<FxHashSet<String>>,
    pub active_group_names: Vec<String>,
    pub custom_prop_configs: Option<PropConfigMap>,
    pub skip_warnings: Vec<String>,
    pub unbound_transforms: Vec<UnboundTransform>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct UnboundTransform {
    pub prop: String,
    pub name: String,
    pub candidates: usize,
}

#[derive(Default)]
struct PipelineState {
    base_styles: Option<ResolvedStyles>,
    variant_css_list: Vec<VariantCss>,
    compound_css_list: Vec<ResolvedStyles>,
    state_css_list: Vec<(String, ResolvedStyles)>,
    active_prop_names: Option<FxHashSet<String>>,
    active_group_names: Vec<String>,
    custom_prop_configs: Option<PropConfigMap>,
    skip_warnings: Vec<String>,
    unbound_transforms: Vec<UnboundTransform>,
}

impl PipelineState {
    fn finish(self, class_name: String) -> ComponentPipelineOutput {
        ComponentPipelineOutput {
            component_css: ComponentCss {
                variant_order: Vec::new(),
                class_name,
                base: self.base_styles,
                variants: self.variant_css_list,
                compounds: self.compound_css_list,
                states: self.state_css_list,
            },
            active_prop_names: self.active_prop_names,
            active_group_names: self.active_group_names,
            custom_prop_configs: self.custom_prop_configs,
            skip_warnings: self.skip_warnings,
            unbound_transforms: self.unbound_transforms,
        }
    }
}

pub fn process_chain_facts(
    chain: &ChainFacts,
    ctx: &ResolveContext,
    group_registry: &FxHashMap<String, Vec<String>>,
) -> Result<ComponentPipelineOutput, (String, String)> {
    let mut state = PipelineState::default();
    let binding = &chain.descriptor.binding;

    for stage in &chain.stages {
        process_stage(&mut state, stage, binding, ctx, group_registry)?;
    }

    Ok(state.finish(chain.class_name.clone()))
}

pub(crate) fn skip_warning(binding: &str, key: &str, reason: &str) -> String {
    format!("[skip] {}: property '{}' — {}", binding, key, reason)
}

fn process_stage(
    state: &mut PipelineState,
    stage: &StageFacts,
    binding: &str,
    ctx: &ResolveContext,
    group_registry: &FxHashMap<String, Vec<String>>,
) -> Result<(), (String, String)> {
    if let Some(err) = &stage.eval_error {
        return Err((stage.method.clone(), err.clone()));
    }
    state.skip_warnings.extend(
        stage
            .skipped
            .iter()
            .map(|skip| skip_warning(binding, &skip.property, &skip.reason)),
    );
    let Some(value) = &stage.value else {
        return Ok(());
    };

    match stage.method.as_str() {
        "styles" => state.base_styles = Some(resolve_styles(value, ctx, true)),
        "variant" => state.variant_css_list.push(resolve_variant_stage(value, ctx)),
        "compound" => {
            if let Some(styles) = &stage.second_value {
                state
                    .compound_css_list
                    .push(resolve_styles(styles, ctx, false));
            }
        }
        "states" => state.state_css_list.extend(resolve_state_stage(value, ctx)),
        "system" => apply_system_stage(state, value, ctx, group_registry),
        "props" => {
            let (config, unbound) = resolve_props_stage(stage, value, ctx.config)?;
            state.unbound_transforms.extend(unbound);
            if let Some(config) = config {
                state.custom_prop_configs = Some(config);
            }
        }
        _ => {}
    }
    Ok(())
}

fn resolve_variant_stage(value: &Value, ctx: &ResolveContext) -> VariantCss {
    let variant_prop = crate::chain_merge::variant_prop(value).to_string();
    let stamp_misses = |option: Option<&String>, resolve: &dyn Fn() -> ResolvedStyles| {
        let misses_before = ctx.token_misses.map_or(0, |sink| sink.borrow().len());
        let dropped_before = ctx.dropped_keys.map_or(0, |sink| sink.borrow().len());
        let resolved = resolve();
        let origin = || Some((variant_prop.clone(), option.cloned()));
        if let Some(sink) = ctx.token_misses {
            for miss in sink.borrow_mut().iter_mut().skip(misses_before) {
                miss.variant_origin = origin();
            }
        }
        if let Some(sink) = ctx.dropped_keys {
            for dropped in sink.borrow_mut().iter_mut().skip(dropped_before) {
                dropped.variant_origin = origin();
            }
        }
        resolved
    };
    let base = value
        .get("base")
        .filter(|candidate| !candidate.is_null())
        .map(|candidate| stamp_misses(None, &|| resolve_styles(candidate, ctx, false)));
    let options = value["variants"]
        .as_object()
        .into_iter()
        .flat_map(|variants| variants.iter())
        .map(|(name, styles)| {
            let before = ctx
                .transform_failures
                .map(|sink| sink.borrow().len())
                .unwrap_or(0);
            let resolved = stamp_misses(Some(name), &|| resolve_styles(styles, ctx, false));
            if let Some(sink) = ctx.transform_failures {
                for failure in sink.borrow_mut().iter_mut().skip(before) {
                    failure.variant_origin =
                        Some((variant_prop.clone(), name.clone()));
                }
            }
            (name.clone(), merge_variant_base(resolved, base.as_ref()))
        })
        .collect();

    VariantCss {
        prop: variant_prop,
        options,
        default_option: value
            .get("defaultVariant")
            .and_then(Value::as_str)
            .map(str::to_string),
    }
}

fn merge_variant_base(
    mut resolved: ResolvedStyles,
    base: Option<&ResolvedStyles>,
) -> ResolvedStyles {
    let Some(base) = base else {
        return resolved;
    };

    let mut merged_declarations = base.declarations.clone();
    merged_declarations.append(&mut resolved.declarations);
    resolved.declarations = merged_declarations;
    for group in &base.pseudo_selectors {
        merge_selector_group(&mut resolved.pseudo_selectors, group);
    }
    for (breakpoint, declarations) in base.breakpoint_groups() {
        merge_responsive_base(&mut resolved, breakpoint, declarations);
    }
    for group in &base.conditioned {
        let is_plain_breakpoint = matches!(group.emit_order, ConditionEmitOrder::Breakpoint)
            && group.selector.is_none()
            && group.conditions.len() == 1;
        if !is_plain_breakpoint {
            resolved.conditioned.push(group.clone());
        }
    }
    resolved
}

fn merge_responsive_base(
    resolved: &mut ResolvedStyles,
    breakpoint: &str,
    declarations: &[CssDeclaration],
) {
    let existing = resolved.breakpoint_decls_mut(breakpoint);
    let mut merged = declarations.to_vec();
    merged.append(existing);
    *existing = merged;
}

fn resolve_state_stage(value: &Value, ctx: &ResolveContext) -> Vec<(String, ResolvedStyles)> {
    value
        .as_object()
        .into_iter()
        .flat_map(|states| states.iter())
        .map(|(name, styles)| {
            let dropped_before = ctx.dropped_keys.map_or(0, |sink| sink.borrow().len());
            let resolved = resolve_styles(styles, ctx, false);
            if let Some(sink) = ctx.dropped_keys {
                for dropped in sink.borrow_mut().iter_mut().skip(dropped_before) {
                    dropped.path.insert(0, name.clone());
                }
            }
            (name.clone(), resolved)
        })
        .collect()
}

fn resolve_system_stage(
    value: &Value,
    ctx: &ResolveContext,
    group_registry: &FxHashMap<String, Vec<String>>,
) -> Option<(Option<FxHashSet<String>>, Vec<String>)> {
    let system_map = value.as_object()?;
    let mut props = FxHashSet::default();
    let mut group_names = Vec::new();
    for key in system_map.keys() {
        if let Some(group_props) = group_registry.get(key) {
            group_names.push(key.clone());
            props.extend(group_props.iter().cloned());
        } else if ctx.config.contains_key(key) {
            props.insert(key.clone());
        }
    }
    group_names.sort();
    Some(((!props.is_empty()).then_some(props), group_names))
}

fn apply_system_stage(
    state: &mut PipelineState,
    value: &Value,
    ctx: &ResolveContext,
    group_registry: &FxHashMap<String, Vec<String>>,
) {
    let Some((props, groups)) = resolve_system_stage(value, ctx, group_registry) else {
        return;
    };
    if let Some(props) = props {
        state.active_prop_names = Some(props);
    }
    state.active_group_names = groups;
}

fn resolve_props_stage(
    stage: &StageFacts,
    value: &Value,
    configured: &PropConfigMap,
) -> Result<(Option<PropConfigMap>, Vec<UnboundTransform>), (String, String)> {
    let mut parsed: PropConfigMap = serde_json::from_value(value.clone()).map_err(|error| {
        (
            stage.method.clone(),
            format!("props config parse failed: {}", error),
        )
    })?;
    let mut names: Vec<&String> = parsed.keys().collect();
    names.sort();
    for prop in names {
        let config = &parsed[prop];
        if config.declaration.kind.is_some() {
            continue;
        }
        if config.property.is_empty() {
            return Err((
                stage.method.clone(),
                format!("props config parse failed: missing field `property` in prop '{prop}'"),
            ));
        }
    }
    for capture in &stage.captured {
        let Some(prop_name) = capture.key.split('.').next() else {
            continue;
        };
        let Some(config) = parsed.get_mut(prop_name) else {
            continue;
        };
        config.transform_fn_source = Some(capture.source.clone());
        config.callback = capture.callback.clone();
    }
    let mut unbound = Vec::new();
    for (prop, config) in parsed.iter_mut() {
        config.strict.get_or_insert(true);
        if let Some(candidates) = bind_named_custom_transform(config, configured) {
            unbound.push(UnboundTransform {
                prop: prop.clone(),
                name: config.transform.clone().unwrap_or_default(),
                candidates,
            });
        }
    }
    unbound.sort_by(|a, b| a.prop.cmp(&b.prop));
    Ok(((!parsed.is_empty()).then_some(parsed), unbound))
}

fn bind_named_custom_transform(config: &mut PropConfig, configured: &PropConfigMap) -> Option<usize> {
    config.transform_id = None;
    let name = config.transform.as_deref().filter(|_| config.transform_fn_source.is_none())?;
    let keys: BTreeSet<&str> = configured
        .values()
        .filter_map(PropConfig::bound_definition)
        .filter(|(_, configured_name)| *configured_name == name)
        .map(|(key, _)| key)
        .collect();
    match keys.len() {
        1 => {
            config.transform_id = keys.first().map(|key| key.to_string());
            None
        }
        candidates => Some(candidates),
    }
}

pub(crate) fn invalid_custom_prop(value: &Value) -> Option<String> {
    value.as_object()?.iter().find_map(|(prop, config)| {
        serde_json::from_value::<crate::theme::PropConfig>(config.clone())
            .err()
            .map(|error| format!("custom prop '{}': {}", prop, error))
    })
}

pub fn value_is_object(v: &Value) -> bool {
    v.is_object()
}
