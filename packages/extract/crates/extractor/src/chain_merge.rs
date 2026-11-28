use serde_json::{Map, Value};
use std::borrow::Cow;
use std::collections::VecDeque;

use rustc_hash::{FxHashMap, FxHashSet};

use crate::evaluator::js_string_literal;
use crate::facts::{ChainFacts, StageFacts};
use crate::theme::PropConfigMap;

pub fn deep_merge(parent: &Value, child: &Value) -> Value {
    match (parent, child) {
        (Value::Object(parent_map), Value::Object(child_map)) => {
            let mut merged = parent_map.clone();
            for (key, child_val) in child_map {
                if let Some(parent_val) = parent_map.get(key) {
                    merged.insert(key.clone(), deep_merge(parent_val, child_val));
                } else {
                    merged.insert(key.clone(), child_val.clone());
                }
            }
            Value::Object(merged)
        }
        (_, child) => child.clone(),
    }
}

pub type VariantConfigs = Vec<(String, Value)>;

pub(crate) fn variant_prop(config: &Value) -> &str {
    config["prop"].as_str().unwrap_or("variant")
}

fn merge_variant_config(inherited: &Value, stage: &StageFacts, config: &Value) -> Value {
    let mut authored = config.clone();
    if let Value::Object(fields) = &mut authored {
        fields.retain(|_, field| !field.is_null());
    }
    for path in &stage.skipped_at {
        write_absent(&mut authored, path);
    }
    deep_merge(inherited, &authored)
}

#[derive(Debug, Clone, Default)]
pub struct InheritedConfigs {
    pub styles: Option<Value>,
    pub states: Option<Value>,
    pub variants: VariantConfigs,
}

impl InheritedConfigs {
    fn raw(&self, method: &str) -> Option<&Option<Value>> {
        match method {
            "styles" => Some(&self.styles),
            "states" => Some(&self.states),
            _ => None,
        }
    }

    fn raw_mut(&mut self, method: &str) -> Option<&mut Option<Value>> {
        match method {
            "styles" => Some(&mut self.styles),
            "states" => Some(&mut self.states),
            _ => None,
        }
    }
}

pub fn inherit_stages(chain: &ChainFacts, inherited: &InheritedConfigs) -> (Option<ChainFacts>, bool) {
    let mut merged_chain: Option<ChainFacts> = None;
    let mut merged_props: FxHashSet<&str> = FxHashSet::default();
    let mut merged_methods: FxHashSet<&str> = FxHashSet::default();
    for (idx, stage) in chain.stages.iter().enumerate() {
        let Some(value) = stage.value.as_ref() else {
            continue;
        };
        let merged = match (stage.method.as_str(), inherited.raw(&stage.method)) {
            (method, Some(Some(parent))) if merged_methods.insert(method) => deep_merge(parent, &authored(stage, value)),
            ("variant", _) => {
                let prop = variant_prop(value);
                if !merged_props.insert(prop) {
                    continue;
                }
                let Some((_, parent_config)) = inherited.variants.iter().find(|(p, _)| p == prop) else {
                    continue;
                };
                merge_variant_config(parent_config, stage, value)
            }
            _ => continue,
        };
        merged_chain.get_or_insert_with(|| chain.clone()).stages[idx].value = Some(merged);
    }
    (merged_chain, !merged_methods.is_empty())
}

pub fn authors_variant_entry(
    chain: &ChainFacts,
    axis: &str,
    option: Option<&str>,
    prop: &str,
    breakpoint: Option<&str>,
    entry: &Value,
) -> bool {
    chain
        .stages
        .iter()
        .filter_map(|stage| stage.value.as_ref().filter(|_| stage.method == "variant"))
        .filter(|config| variant_prop(config) == axis)
        .filter_map(|config| match option {
            Some(option) => config["variants"].get(option),
            None => config.get("base"),
        })
        .any(|styles| declares(styles, prop, breakpoint, entry))
}

pub fn authors_variant_key(chain: &ChainFacts, axis: &str, option: Option<&str>, key: &str) -> bool {
    chain
        .stages
        .iter()
        .filter_map(|stage| stage.value.as_ref().filter(|_| stage.method == "variant"))
        .filter(|config| variant_prop(config) == axis)
        .filter_map(|config| match option {
            Some(option) => config["variants"].get(option),
            None => config.get("base"),
        })
        .any(|styles| writes_key(styles, key))
}

pub fn authors_key_at(chain: &ChainFacts, path: &[String], key: &str) -> bool {
    chain
        .stages
        .iter()
        .filter(|stage| matches!(stage.method.as_str(), "styles" | "states"))
        .filter_map(|stage| path.iter().try_fold(stage.value.as_ref()?, |object, segment| object.get(segment)))
        .any(|object| object.get(key).is_some_and(|value| !value.is_null()))
}

fn authored<'v>(stage: &StageFacts, value: &'v Value) -> Cow<'v, Value> {
    if stage.skipped_at.is_empty() {
        return Cow::Borrowed(value);
    }
    let mut authored = value.clone();
    for path in &stage.skipped_at {
        write_absent(&mut authored, path);
    }
    Cow::Owned(authored)
}

fn write_absent(value: &mut Value, path: &[String]) {
    let (Some((key, rest)), Some(entries)) = (path.split_first(), value.as_object_mut()) else {
        return;
    };
    let held = entries.entry(key.clone());
    if rest.is_empty() {
        held.or_insert(Value::Null);
    } else {
        write_absent(held.or_insert_with(|| Value::Object(Map::new())), rest);
    }
}

fn writes_key(styles: &Value, key: &str) -> bool {
    styles
        .as_object()
        .is_some_and(|entries| entries.contains_key(key) || entries.values().any(|nested| writes_key(nested, key)))
}

fn declares(styles: &Value, prop: &str, breakpoint: Option<&str>, entry: &Value) -> bool {
    styles.as_object().is_some_and(|entries| {
        let authored = entries.get(prop).map(|value| match breakpoint {
            Some(breakpoint) => value.get(breakpoint),
            None => Some(value),
        });
        authored.flatten() == Some(entry)
            || entries.values().any(|nested| declares(nested, prop, breakpoint, entry))
    })
}

pub fn effective_configs(chain: &ChainFacts, inherited: &InheritedConfigs) -> InheritedConfigs {
    let mut configs = inherited.clone();
    for stage in &chain.stages {
        let Some(value) = stage.value.as_ref() else {
            continue;
        };
        if stage.method == "variant" {
            let prop = variant_prop(value);
            match configs.variants.iter_mut().find(|(p, _)| p == prop) {
                Some((_, config)) => *config = merge_variant_config(config, stage, value),
                None => configs.variants.push((prop.to_string(), value.clone())),
            }
        } else if let Some(slot) = configs.raw_mut(&stage.method) {
            let value = authored(stage, value);
            *slot = Some(slot.as_ref().map_or_else(|| value.clone().into_owned(), |parent| deep_merge(parent, &value)));
        }
    }
    configs
}

const DELIVERED_TRANSFORMS: &str = "customTransforms";

pub fn inherit_custom_configs(
    inherited: Option<&PropConfigMap>,
    own: Option<PropConfigMap>,
    parent_binding: &str,
) -> (Option<PropConfigMap>, FxHashSet<String>) {
    let Some(inherited) = inherited.filter(|configs| !configs.is_empty()) else {
        return (own, FxHashSet::default());
    };
    let own = own.unwrap_or_default();
    let mut read_from_parent = FxHashSet::default();
    let mut configs: PropConfigMap = inherited
        .iter()
        .map(|(prop, config)| {
            let mut config = config.clone();
            if config.transform_fn_source.is_some() {
                config.transform_fn_source = Some(format!(
                    "{parent_binding}.{DELIVERED_TRANSFORMS}[{}]",
                    js_string_literal(prop)
                ));
                if !own.contains_key(prop) {
                    read_from_parent.insert(prop.clone());
                }
            }
            (prop.clone(), config)
        })
        .collect();
    configs.extend(own);
    (Some(configs), read_from_parent)
}

#[derive(Debug, Clone)]
pub struct ProvenanceNode {
    pub component_id: String,
    pub parent_id: Option<String>,
}

#[derive(Debug)]
pub enum TopoResult {
    Sorted(Vec<String>),
    Cycle(Vec<String>, Vec<String>),
}

pub fn topological_sort(nodes: &[ProvenanceNode]) -> TopoResult {
    let known_ids: FxHashSet<&str> = nodes.iter().map(|n| n.component_id.as_str()).collect();

    let mut in_degree: FxHashMap<&str, usize> = FxHashMap::default();
    let mut children: FxHashMap<&str, Vec<&str>> = FxHashMap::default();

    for node in nodes {
        in_degree.entry(node.component_id.as_str()).or_insert(0);
    }

    for node in nodes {
        if let Some(parent_id) = &node.parent_id {
            if known_ids.contains(parent_id.as_str()) {
                *in_degree.entry(node.component_id.as_str()).or_insert(0) += 1;
                children
                    .entry(parent_id.as_str())
                    .or_default()
                    .push(node.component_id.as_str());
            }
        }
    }

    let mut queue: VecDeque<&str> = in_degree
        .iter()
        .filter(|(_, &deg)| deg == 0)
        .map(|(&id, _)| id)
        .collect();

    let mut queue_vec: Vec<&str> = queue.drain(..).collect();
    queue_vec.sort_unstable();
    queue.extend(queue_vec);

    let mut sorted: Vec<String> = Vec::with_capacity(nodes.len());

    while let Some(id) = queue.pop_front() {
        sorted.push(id.to_string());

        if let Some(child_list) = children.get(id) {
            let mut sorted_children = child_list.clone();
            sorted_children.sort_unstable();

            for child_id in sorted_children {
                let deg = in_degree.entry(child_id).or_insert(0);
                *deg -= 1;
                if *deg == 0 {
                    queue.push_back(child_id);
                }
            }
        }
    }

    if sorted.len() < nodes.len() {
        let sorted_set: FxHashSet<&str> = sorted.iter().map(|s| s.as_str()).collect();
        let cycle_nodes: Vec<String> = nodes
            .iter()
            .filter(|n| !sorted_set.contains(n.component_id.as_str()))
            .map(|n| n.component_id.clone())
            .collect();
        return TopoResult::Cycle(cycle_nodes, sorted);
    }

    TopoResult::Sorted(sorted)
}
