use std::collections::BTreeMap;

use serde_json::Value;

use crate::css::content_hash;
use crate::dynamic_meta::DynamicPropMeta;

pub const ASSET_PLACEHOLDER_PREFIX: &str = "animus-asset:";

pub struct RuntimeAssetVars {
    class_prefix: String,
    vars: BTreeMap<String, String>,
}

impl RuntimeAssetVars {
    pub fn new(class_prefix: &str) -> Self {
        Self { class_prefix: class_prefix.to_string(), vars: BTreeMap::new() }
    }

    fn lift(&mut self, value: &str) -> Option<String> {
        if !value.contains(ASSET_PLACEHOLDER_PREFIX) {
            return None;
        }
        let name = format!("--{}-asset-{}", self.class_prefix, content_hash(value));
        let reference = format!("var({name})");
        self.vars.insert(name, value.to_string());
        Some(reference)
    }

    pub fn lift_meta(&mut self, meta: &mut DynamicPropMeta) {
        match meta {
            DynamicPropMeta::Value(meta) => {
                for value in meta.scale_values.values_mut() {
                    if let Some(reference) = value.as_str().and_then(|text| self.lift(text)) {
                        *value = Value::String(reference);
                    }
                }
            }
            DynamicPropMeta::Declarations(meta) => {
                for value in meta.declaration_scale_values.values_mut().flat_map(|record| record.values_mut()) {
                    if let Some(reference) = self.lift(value) {
                        *value = reference;
                    }
                }
            }
        }
    }

    pub fn root_rule(&self) -> String {
        if self.vars.is_empty() {
            return String::new();
        }
        let declarations: String =
            self.vars.iter().map(|(name, value)| format!("  {name}: {value};\n")).collect();
        format!(":root {{\n{declarations}}}")
    }
}
