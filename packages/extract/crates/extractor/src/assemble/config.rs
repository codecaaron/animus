use std::collections::{BTreeMap, BTreeSet};

use rustc_hash::{FxHashMap, FxHashSet};

use serde_json::{json, Map, Value};

use crate::facts::ChainFacts;
use crate::theme::PropConfigMap;

use super::{AssembleError, ReplacementPayload};

fn extra_prop_names(p: &ReplacementPayload, group_registry: &FxHashMap<String, Vec<String>>) -> Vec<String> {
    let group_covered: FxHashSet<&String> =
        p.system_group_names.iter().filter_map(|g| group_registry.get(g)).flatten().collect();
    let mut names: BTreeSet<String> =
        p.system_prop_names.iter().filter(|prop| !group_covered.contains(prop)).cloned().collect();
    names.extend(p.custom_prop_class_map.iter().flat_map(|cpm| cpm.keys().cloned()));
    names.extend(p.custom_dynamic_config.iter().flat_map(|cdc| cdc.keys().cloned()));
    names.into_iter().collect()
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct PropNameList {
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub groups: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub names: Vec<String>,
}

pub(crate) fn prop_name_list(
    p: &ReplacementPayload,
    group_registry: &FxHashMap<String, Vec<String>>,
) -> Option<PropNameList> {
    if !p.system_group_names.is_empty() {
        Some(PropNameList { groups: p.system_group_names.clone(), names: extra_prop_names(p, group_registry) })
    } else if !p.system_prop_names.is_empty() {
        Some(PropNameList { groups: Vec::new(), names: p.system_prop_names.clone() })
    } else {
        None
    }
}

#[derive(Debug, Default)]
pub struct PropNameLists(BTreeMap<String, PropNameList>);

impl PropNameLists {
    pub fn intern(&mut self, list: PropNameList) -> Option<String> {
        let key = format!("{:08x}", crate::ids::fnv1a_json(crate::ids::FNV_OFFSET, &list) as u32);
        crate::dynamic_meta::file(&mut self.0, Some(key), &list)
    }

    pub fn into_sources(self) -> BTreeMap<String, String> {
        self.0
            .into_iter()
            .map(|(key, list)| {
                let source = render_prop_name_list(&list, "systemPropGroups");
                let source =
                    if list.groups.is_empty() { source } else { format!("/* @__PURE__ */ (() => {source})()") };
                (key, source)
            })
            .collect()
    }
}

pub fn prop_name_list_export(key: &str) -> String {
    format!("systemPropNames_{key}")
}

fn prop_walk(p: &ReplacementPayload, group_registry: &FxHashMap<String, Vec<String>>) -> Vec<String> {
    let names: Vec<String> = if p.system_group_names.is_empty() {
        p.system_prop_names.clone()
    } else {
        let groups = p.system_group_names.iter().filter_map(|g| group_registry.get(g)).flatten().cloned();
        groups.chain(extra_prop_names(p, group_registry)).collect()
    };
    let mut seen = FxHashSet::default();
    names.into_iter().filter(|name| seen.insert(name.clone())).collect()
}

pub(crate) fn superseded_props(
    p: &ReplacementPayload,
    group_registry: &FxHashMap<String, Vec<String>>,
    system: &BTreeMap<String, Vec<String>>,
) -> BTreeMap<String, Vec<String>> {
    let custom = |name: &str| {
        p.custom_prop_class_map.as_ref().is_some_and(|cpm| cpm.contains_key(name))
            || p.custom_dynamic_config.as_ref().is_some_and(|cdc| cdc.contains_key(name))
    };
    let listed: FxHashSet<String> = prop_walk(p, group_registry).into_iter().filter(|name| !custom(name)).collect();
    system
        .iter()
        .filter(|(name, _)| listed.contains(*name))
        .filter_map(|(name, later)| {
            let later: Vec<String> = later.iter().filter(|prop| listed.contains(*prop)).cloned().collect();
            (!later.is_empty()).then(|| (name.clone(), later))
        })
        .collect()
}

pub(crate) fn system_superseded_props(
    config: &PropConfigMap,
    prop_order: &FxHashMap<String, usize>,
) -> BTreeMap<String, Vec<String>> {
    let mut writes: Vec<(usize, &String, BTreeSet<&str>)> = config
        .iter()
        .filter_map(|(name, prop)| {
            if prop.declaration_binding().is_some() {
                return None;
            }
            let properties = prop.css_properties().iter().map(String::as_str).chain(prop.current_var.as_deref());
            Some((*prop_order.get(name)?, name, properties.collect()))
        })
        .collect();
    writes.sort_by_key(|(position, ..)| *position);
    let mut superseded = BTreeMap::new();
    for (index, (_, name, properties)) in writes.iter().enumerate() {
        let later: Vec<String> = writes[index + 1..]
            .iter()
            .filter(|(_, _, later)| properties.is_subset(later))
            .map(|(_, later, _)| (*later).clone())
            .collect();
        if !later.is_empty() {
            superseded.insert((*name).clone(), later);
        }
    }
    superseded
}

pub(super) fn build_config(
    filename: &str,
    binding: &str,
    chain: &ChainFacts,
    prefix: &str,
    payload: Option<&ReplacementPayload>,
    inputs: super::ConfigInputs<'_>,
    names: &super::GeneratedNames,
) -> Result<String, AssembleError> {
    let super::ConfigInputs { group_registry, variant_options, .. } = inputs;
    let mut config = ObjectLiteral::default();

    let mut variants = Map::new();
    let mut compounds: Vec<Value> = Vec::new();
    let mut states: Vec<String> = Vec::new();
    let mut contracts: Vec<Value> = Vec::new();
    let mut compound_index = 0usize;
    let class_name = super::component_class_name(filename, binding, prefix, payload);
    let use_merged = payload.and_then(|p| p.merged_config.as_ref());

    for stage in &chain.stages {
        if use_merged.is_some() && matches!(stage.method.as_str(), "variant" | "compound" | "states")
        {
            continue;
        }
        match stage.method.as_str() {
            "variant" => {
                if let Some(v) = &stage.value {
                    let prop = crate::chain_merge::variant_prop(v).to_string();
                    let mut entry = Map::new();
                    if variant_options {
                        let options: Vec<String> = v["variants"]
                            .as_object()
                            .map(|m| m.keys().cloned().collect())
                            .unwrap_or_default();
                        entry.insert("options".into(), json!(options));
                    }
                    if let Some(d) = v["defaultVariant"].as_str() {
                        entry.insert("default".into(), json!(d));
                    }
                    variants.insert(prop, Value::Object(entry));
                }
            }
            "compound" => {
                if stage.second_value.is_some() {
                    if let Some(cond) = &stage.value {
                        let sorted: BTreeMap<String, Value> = cond
                            .as_object()
                            .map(|m| {
                                m.iter()
                                    .filter(|(_, v)| v.is_string() || v.is_array())
                                    .map(|(k, v)| (k.clone(), v.clone()))
                                    .collect()
                            })
                            .unwrap_or_default();
                        compounds.push(json!({
                            "conditions": sorted,
                            "className": crate::css::compound_class(&class_name, compound_index),
                        }));
                        compound_index += 1;
                    }
                }
            }
            "states" => {
                if let Some(v) = &stage.value {
                    if let Some(m) = v.as_object() {
                        states.extend(m.keys().cloned());
                    }
                }
            }
            "contract" => {
                if let Some(obj) = stage.value.as_ref().and_then(Value::as_object) {
                    if obj.get("attrs").and_then(Value::as_object).is_some_and(|a| !a.is_empty()) {
                        let mut entry = Map::new();
                        if let Some(when) = obj.get("when") {
                            entry.insert("when".into(), when.clone());
                        }
                        if let Some(when_tag) = obj.get("whenTag") {
                            entry.insert("whenTag".into(), when_tag.clone());
                        }
                        if let Some(attrs) = obj.get("attrs") {
                            entry.insert("attrs".into(), attrs.clone());
                        }
                        contracts.push(Value::Object(entry));
                    }
                }
            }
            "system" | "props"
                if payload.is_none() => {
                    return Err(AssembleError::NeedsConfig(format!(
                        "{binding}: '{}' stage payloads require prop config (row 07)",
                        stage.method
                    )));
                }
            _ => {}
        }
    }

    if let Some(merged) = use_merged {
        for (prop, options, default) in &merged.variant_config {
            let mut entry = Map::new();
            if variant_options {
                entry.insert("options".into(), json!(options));
            }
            if let Some(d) = default {
                entry.insert("default".into(), json!(d));
            }
            variants.insert(prop.clone(), Value::Object(entry));
        }
        for (conditions, cname) in &merged.compound_configs {
            compounds.push(json!({
                "conditions": conditions,
                "className": cname,
            }));
        }
        states = merged.state_names.clone();
    }
    if !variants.is_empty() {
        config.insert("variants", Value::Object(variants));
    }
    for (index, compound) in compounds.iter_mut().enumerate() {
        if compound["className"] == crate::css::compound_class(&class_name, index) {
            compound.as_object_mut().expect("a compound is an object").remove("className");
        }
    }
    if !compounds.is_empty() {
        config.insert("compounds", json!(compounds));
    }
    if !states.is_empty() {
        config.insert("states", json!(states));
    }
    if !contracts.is_empty() {
        config.insert("contracts", json!(contracts));
    }
    if let Some(forward) = &chain.descriptor.forward {
        config.insert("forward", forward.to_json());
    }

    let Some(p) = payload else {
        return Ok(config.render());
    };

    if let Some(key) = &p.prop_names_key {
        config.insert("systemPropNames", Field::Script(names.prop_name_list(key).to_string()));
    } else if let Some(list) = prop_name_list(p, group_registry) {
        config.insert("systemPropNames", Field::Script(render_prop_name_list(&list, &names.system_prop_groups.to_string())));
    }

    if !p.superseded_by.is_empty() {
        config.insert("supersededBy", Field::Script(names.superseded_by.to_string()));
    }

    if let Some(ref cpm) = p.custom_prop_class_map {
        let dynamic = |prop: &String| p.custom_dynamic_config.as_ref().is_some_and(|cdc| cdc.contains_key(prop));
        let sorted_cpm: BTreeMap<&String, BTreeMap<&String, &String>> = cpm
            .iter()
            .filter(|(prop, classes)| !classes.is_empty() || !dynamic(prop))
            .map(|(k, v)| (k, v.iter().collect()))
            .collect();
        if !sorted_cpm.is_empty() {
            config.insert("customPropMap", json!(sorted_cpm));
        }
    }

    if !p.typed_custom_props.is_empty() {
        config.insert("typedCustomProps", json!(p.typed_custom_props));
    }

    if p.reads_typed_system_props {
        config.insert("typedSystemProps", Field::Script(names.typed_system_props.to_string()));
    }

    if let Some(ref cdc) = p.custom_dynamic_config {
        let derived: FxHashSet<&String> = match p.slot_scope.as_deref() {
            Some(scope) => cdc
                .iter()
                .filter(|(prop, meta)| {
                    meta.value().is_some_and(|meta| {
                        let (var_name, slot_class) = crate::css::slot_names(prefix, prop, scope);
                        meta.var_name == var_name && meta.slot_class == slot_class
                    })
                })
                .map(|(prop, _)| prop)
                .collect(),
            None => FxHashSet::default(),
        };
        if let (false, Some(scope)) = (derived.is_empty(), &p.slot_scope) {
            config.insert("scope", json!([prefix, scope]));
        }
        let mut dynamic = ObjectLiteral::default();
        let mut sorted_keys: Vec<&String> = cdc.keys().collect();
        sorted_keys.sort();
        for prop_name in sorted_keys {
            let meta = match &cdc[prop_name] {
                crate::dynamic_meta::DynamicPropMeta::Value(meta) => meta,
                crate::dynamic_meta::DynamicPropMeta::Declarations(meta) => {
                    let Value::Object(entries) = json!(meta) else { unreachable!("a struct serializes as an object") };
                    let mut fields = ObjectLiteral::default();
                    for (field, value) in entries {
                        match field.as_str() {
                            "tables" => {}
                            "declarationScaleValues" => fields.insert(
                                &field,
                                shared_table(names, &field, meta.tables.declaration_scale_values.as_deref(), &value),
                            ),
                            _ => fields.insert(&field, value),
                        }
                    }
                    dynamic.insert(prop_name, Field::Object(fields));
                    continue;
                }
            };
            let mut fields = ObjectLiteral::default();
            if !derived.contains(prop_name) {
                fields.insert("varName", json!(meta.var_name));
                fields.insert("slotClass", json!(meta.slot_class));
            }
            fields.insert("property", json!(meta.property));
            if !meta.properties.is_empty() {
                fields.insert("properties", json!(meta.properties));
            }
            if meta.negative {
                fields.insert("negative", json!(true));
            }
            if meta.strict {
                fields.insert("strict", json!(true));
            }
            if !meta.keywords.is_empty() {
                fields.insert("keywords", shared_table(names, "keywords", meta.tables.keywords.as_deref(), &meta.keywords));
            }
            if meta.declared_numeric {
                fields.insert("declaredNumeric", json!(true));
            }
            if let Some(ref fn_src) = meta.transform_fn_source {
                fields.insert("transform", Field::Script(fn_src.clone()));
            } else if let Some(ref tn) = meta.transform_name {
                fields.insert("transformName", json!(tn));
                if let Some(ref id) = meta.transform_id {
                    let literal = crate::evaluator::js_string_literal(id);
                    fields.insert("transform", Field::Script(format!("{}[{literal}]", names.transforms)));
                }
            }
            if !meta.scale_values.is_empty() {
                fields.insert(
                    "scaleValues",
                    shared_table(names, "scaleValues", meta.tables.scale_values.as_deref(), &meta.scale_values),
                );
            }
            if let Some(ref current_var) = meta.current_var {
                fields.insert("currentVar", json!(current_var));
            }
            if let Some(ref conditions) = meta.production_conditions {
                fields.insert("productionConditions", json!(conditions));
            }
            dynamic.insert(prop_name, Field::Object(fields));
        }
        config.insert("customDynamicConfig", Field::Object(dynamic));
    }

    Ok(config.render())
}

fn render_prop_name_list(list: &PropNameList, groups: &str) -> String {
    if list.groups.is_empty() {
        return json!(list.names).to_string();
    }
    let mut parts: Vec<String> = list.groups.iter().map(|g| format!("{groups}.{g}")).collect();
    if !list.names.is_empty() {
        parts.push(json!(list.names).to_string());
    }
    format!("[].concat({})", parts.join(","))
}

fn shared_table(
    names: &super::GeneratedNames,
    table: &str,
    key: Option<&str>,
    value: &impl serde::Serialize,
) -> Field {
    match key {
        Some(key) => Field::Script(format!(
            "{}.{table}[{}]",
            names.animus_tables,
            crate::evaluator::js_string_literal(key)
        )),
        None => Field::Json(json!(value)),
    }
}

enum Field {
    Json(Value),
    Script(String),
    Object(ObjectLiteral),
}

impl From<Value> for Field {
    fn from(value: Value) -> Self {
        Field::Json(value)
    }
}

#[derive(Default)]
struct ObjectLiteral(Vec<(String, Field)>);

impl ObjectLiteral {
    fn insert(&mut self, key: &str, value: impl Into<Field>) {
        self.0.push((key.to_string(), value.into()));
    }

    fn render(&self) -> String {
        let mut out = String::from("{");
        for (index, (key, value)) in self.0.iter().enumerate() {
            if index > 0 {
                out.push(',');
            }
            let literal = crate::evaluator::js_string_literal(key);
            if key == "__proto__" {
                out.push('[');
                out.push_str(&literal);
                out.push(']');
            } else {
                out.push_str(&literal);
            }
            out.push(':');
            match value {
                Field::Json(value) => out.push_str(&value.to_string()),
                Field::Script(script) => out.push_str(script),
                Field::Object(object) => out.push_str(&object.render()),
            }
        }
        out.push('}');
        out
    }
}
