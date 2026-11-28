//! JSX usage scan: system prop usages, variant/state usage, and compose()
//! families, read from the stored AST without adding a parse.

use serde_json::Value;

mod compose;
mod system_props;
mod usage;
mod value_eval;

pub use compose::{scan_compose_calls, scan_kit_calls, ComposeFamilyInfo, KitFamilyInfo, RequireRoot};
pub use system_props::scan_jsx;
pub use usage::{
    scan_jsx_usage, ComponentUsageConfig, OpenSite, StateUsage, UsageScanResult, VariantUsage, VariantValue, WrittenProp,
};

pub(crate) use usage::{
    classify_jsx_attribute_as_variant_value, create_element_literals, create_element_props, is_component_like_identifier, value_variant,
    is_prototype_setter,
    jsx_member_path,
};
pub(crate) use value_eval::{dynamic_expression, eval_jsx_attribute_value, eval_property_key, eval_static_expression, make_json_number};

#[derive(Debug, Clone, serde::Serialize)]
pub struct SystemPropUsage {
    pub prop_name: String,
    pub value: Value,
    #[allow(dead_code)]
    pub binding: String,
    /// Each use that writes the value: its byte offset and the binding it
    /// renders.
    pub uses: Vec<(u32, String)>,
}

/// Records a written value once per key, with every use that writes it
/// once: both branches of `{...(c ? { p: 1 } : { p: 1 })}` are one use.
pub(crate) fn record_written(
    usages: &mut Vec<SystemPropUsage>,
    recorded: &mut rustc_hash::FxHashMap<String, usize>,
    key: String,
    at: u32,
    usage: SystemPropUsage,
) {
    match recorded.entry(key) {
        std::collections::hash_map::Entry::Occupied(index) => {
            let uses = &mut usages[*index.get()].uses;
            if !uses.iter().any(|(written, binding)| *written == at && *binding == usage.binding) {
                uses.push((at, usage.binding));
            }
        }
        std::collections::hash_map::Entry::Vacant(slot) => {
            slot.insert(usages.len());
            usages.push(SystemPropUsage { uses: vec![(at, usage.binding.clone())], ..usage });
        }
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct DynamicPropUsage {
    pub prop_name: String,
    pub binding: String,
    /// The attribute that writes the runtime value, where one does: the
    /// first site the scan reads for this binding and prop.
    #[serde(skip)]
    pub at: Option<u32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum DynamicExpressionKind {
    Identifier,
    Member,
    Call,
    Conditional,
    Logical,
    Template,
    Binary,
    ResponsiveObjectDynamic,
    Array,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
pub struct UsageSpan {
    pub start: u32,
    pub end: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct UsageResidueSite {
    pub binding: String,
    pub prop_name: String,
    pub kind: DynamicExpressionKind,
    pub span: UsageSpan,
}

pub(crate) enum PropValueResult {
    Static(Value),
    Dynamic {
        kind: DynamicExpressionKind,
        span: UsageSpan,
    },
    Skip,
}

pub struct CustomPropScanResult {
    pub static_usages: Vec<SystemPropUsage>,
    pub dynamic_usages: Vec<DynamicPropUsage>,
}
