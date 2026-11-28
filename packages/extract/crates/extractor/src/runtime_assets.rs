//! Runtime prop configs carry scale values to the browser, where an `asset()`
//! placeholder would load nothing. Each value holding one is replaced with a
//! root variable the global sheet declares, so the one substitution step every
//! emitted sheet passes through resolves, emits and watches the asset in every
//! host. A runtime transform therefore receives the `var()` reference.

use std::collections::BTreeMap;

use serde_json::Value;

use crate::css::content_hash;
use crate::dynamic_meta::DynamicPropMeta;

/// The prefix `asset()` gives the URL it stands for, until substitution.
pub const ASSET_PLACEHOLDER_PREFIX: &str = "animus-asset:";

/// The root variables lifted out of runtime configs, by name.
pub struct RuntimeAssetVars {
    class_prefix: String,
    vars: BTreeMap<String, String>,
}

impl RuntimeAssetVars {
    pub fn new(class_prefix: &str) -> Self {
        Self { class_prefix: class_prefix.to_string(), vars: BTreeMap::new() }
    }

    /// `value` as a runtime config should carry it.
    fn lift(&mut self, value: &str) -> Option<String> {
        if !value.contains(ASSET_PLACEHOLDER_PREFIX) {
            return None;
        }
        let name = format!("--{}-asset-{}", self.class_prefix, content_hash(value));
        let reference = format!("var({name})");
        self.vars.insert(name, value.to_string());
        Some(reference)
    }

    /// Replaces every scale value of `meta` that holds a placeholder.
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

    /// The rule declaring every lifted value; empty when there are none.
    pub fn root_rule(&self) -> String {
        if self.vars.is_empty() {
            return String::new();
        }
        let declarations: String =
            self.vars.iter().map(|(name, value)| format!("  {name}: {value};\n")).collect();
        format!(":root {{\n{declarations}}}")
    }
}
