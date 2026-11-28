use std::collections::{BTreeMap, HashMap};

use serde::Serialize;
use serde_json::Value;

use crate::declarations::{DeclarationBinding, DeclarationNames, DECLARATIONS_KIND};
use crate::theme::{
    contextual_var_reference, css_keywords, is_strict_scale, ContextualVarsMap, FlatTheme,
    PropConfig,
};

#[derive(Debug, Clone, Serialize)]
#[serde(untagged)]
pub enum DynamicPropMeta {
    Value(ValuePropMeta),
    Declarations(DeclarationPropMeta),
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ValuePropMeta {
    pub var_name: String,
    pub slot_class: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub property: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub negative: bool,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub strict: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub keywords: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub properties: Vec<String>,
    pub transform_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub transform_id: Option<String>,
    pub transform_fn_source: Option<String>,
    pub scale_values: BTreeMap<String, Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current_var: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub production_conditions: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub declared_numeric: bool,
    #[serde(default, skip_serializing_if = "TableKeys::is_empty")]
    pub tables: TableKeys,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeclarationPropMeta {
    pub kind: &'static str,
    pub slot_class: String,
    pub member_vars: BTreeMap<String, String>,
    pub declaration_scale_values: BTreeMap<String, BTreeMap<String, String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub production_conditions: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "TableKeys::is_empty")]
    pub tables: TableKeys,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableKeys {
    #[serde(skip)]
    pub scale_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scale_values: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub keywords: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub declaration_scale_values: Option<String>,
}

impl TableKeys {
    pub fn is_empty(&self) -> bool {
        self.scale_values.is_none() && self.keywords.is_none() && self.declaration_scale_values.is_none()
    }
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeTables {
    pub scale_values: BTreeMap<String, BTreeMap<String, Value>>,
    pub keywords: BTreeMap<String, Vec<String>>,
    pub declaration_scale_values: BTreeMap<String, BTreeMap<String, BTreeMap<String, String>>>,
}

impl RuntimeTables {
    pub fn intern(&mut self, meta: &mut DynamicPropMeta) {
        match meta {
            DynamicPropMeta::Value(meta) => {
                if !meta.scale_values.is_empty() {
                    let name = meta.tables.scale_name.clone();
                    meta.tables.scale_values = file(&mut self.scale_values, name, &meta.scale_values);
                }
                if !meta.keywords.is_empty() {
                    let name = Some(meta.property.clone());
                    meta.tables.keywords = file(&mut self.keywords, name, &meta.keywords);
                }
            }
            DynamicPropMeta::Declarations(meta) => {
                if !meta.declaration_scale_values.is_empty() {
                    let name = meta.tables.scale_name.clone();
                    let table = &meta.declaration_scale_values;
                    meta.tables.declaration_scale_values = file(&mut self.declaration_scale_values, name, table);
                }
            }
        }
    }

    pub fn is_empty(&self) -> bool {
        self.scale_values.is_empty() && self.keywords.is_empty() && self.declaration_scale_values.is_empty()
    }
}

pub(crate) fn file<T: Clone + PartialEq + Serialize>(
    tables: &mut BTreeMap<String, T>,
    name: Option<String>,
    table: &T,
) -> Option<String> {
    let key = name.unwrap_or_else(|| {
        format!("#{:08x}", crate::ids::fnv1a_json(crate::ids::FNV_OFFSET, table) as u32)
    });
    match tables.entry(key) {
        std::collections::btree_map::Entry::Vacant(entry) => {
            let key = entry.key().clone();
            entry.insert(table.clone());
            Some(key)
        }
        std::collections::btree_map::Entry::Occupied(entry) => (entry.get() == table).then(|| entry.key().clone()),
    }
}

impl DynamicPropMeta {
    pub fn new(
        var_name: String,
        slot_class: String,
        config: &PropConfig,
        theme: &FlatTheme,
        contextual_vars: &ContextualVarsMap,
        numeric_properties: &rustc_hash::FxHashSet<String>,
        scales: &ScaleValues,
    ) -> Self {
        let strict = is_strict_scale(config, theme);
        Self::Value(ValuePropMeta {
            var_name,
            slot_class,
            property: contextual_vars.emitted_property(&config.property).into_owned(),
            negative: config.negative,
            strict,
            keywords: if strict {
                css_keywords(&config.property).map(str::to_string).collect()
            } else {
                Vec::new()
            },
            properties: config
                .properties
                .iter()
                .map(|property| contextual_vars.emitted_property(property).into_owned())
                .collect(),
            transform_name: config.transform.clone(),
            transform_id: config.transform_id.clone(),
            transform_fn_source: config.transform_fn_source.clone(),
            scale_values: scales.of(config, theme, contextual_vars),
            current_var: config
                .current_var
                .as_deref()
                .map(|current_var| contextual_vars.emitted_property(current_var).into_owned()),
            production_conditions: None,
            declared_numeric: config.declares_numeric(numeric_properties),
            tables: TableKeys {
                scale_name: match &config.scale {
                    Some(Value::String(name)) => Some(name.clone()),
                    _ => None,
                },
                ..TableKeys::default()
            },
        })
    }

    pub fn declarations(class_prefix: &str, prop_name: &str, binding: &DeclarationBinding) -> Self {
        let names = DeclarationNames::of(class_prefix, prop_name, binding);
        Self::Declarations(DeclarationPropMeta {
            kind: DECLARATIONS_KIND,
            slot_class: names.consuming_class(),
            member_vars: binding
                .members
                .iter()
                .map(|member| (member.name.clone(), names.member_var(member)))
                .collect(),
            declaration_scale_values: binding.records.as_ref().clone(),
            production_conditions: None,
            tables: TableKeys { scale_name: Some(binding.scale.clone()), ..TableKeys::default() },
        })
    }

    pub fn set_production_conditions(&mut self, conditions: Option<Vec<String>>) {
        match self {
            Self::Value(meta) => meta.production_conditions = conditions,
            Self::Declarations(meta) => meta.production_conditions = conditions,
        }
    }

    pub fn tables(&self) -> &TableKeys {
        match self {
            Self::Value(meta) => &meta.tables,
            Self::Declarations(meta) => &meta.tables,
        }
    }

    pub fn value(&self) -> Option<&ValuePropMeta> {
        match self {
            Self::Value(meta) => Some(meta),
            Self::Declarations(_) => None,
        }
    }
}

impl ValuePropMeta {
    fn slot_key(&self) -> (&[String], Option<&str>, [Option<&str>; 3]) {
        let destination = if self.properties.is_empty() {
            std::slice::from_ref(&self.property)
        } else {
            &self.properties
        };
        let transform = [
            self.transform_name.as_deref(),
            self.transform_id.as_deref(),
            self.transform_fn_source.as_deref(),
        ];
        (destination, self.current_var.as_deref(), transform)
    }
}

pub fn share_slots(metas: &mut HashMap<String, DynamicPropMeta>) {
    let mut props: Vec<&String> = metas.keys().collect();
    props.sort();
    let mut slots: HashMap<_, (&str, &str)> = HashMap::new();
    let mut shared: Vec<(String, String, String)> = Vec::new();
    for prop in props {
        let Some(meta) = metas[prop].value() else { continue };
        let (var_name, slot_class) = *slots
            .entry(meta.slot_key())
            .or_insert((meta.var_name.as_str(), meta.slot_class.as_str()));
        if var_name != meta.var_name {
            shared.push((prop.clone(), var_name.to_string(), slot_class.to_string()));
        }
    }
    for (prop, var_name, slot_class) in shared {
        if let Some(DynamicPropMeta::Value(meta)) = metas.get_mut(&prop) {
            meta.var_name = var_name;
            meta.slot_class = slot_class;
        }
    }
}

#[derive(Default)]
pub struct ScaleValues(std::cell::RefCell<rustc_hash::FxHashMap<String, BTreeMap<String, Value>>>);

impl ScaleValues {
    fn of(&self, config: &PropConfig, theme: &FlatTheme, contextual_vars: &ContextualVarsMap) -> BTreeMap<String, Value> {
        let Some(Value::String(name)) = &config.scale else {
            return scale_values(config, theme, contextual_vars);
        };
        if let Some(values) = self.0.borrow().get(name) {
            return values.clone();
        }
        let values = scale_values(config, theme, contextual_vars);
        self.0.borrow_mut().insert(name.clone(), values.clone());
        values
    }
}

fn scale_values(
    config: &PropConfig,
    theme: &FlatTheme,
    contextual_vars: &ContextualVarsMap,
) -> BTreeMap<String, Value> {
    match &config.scale {
        Some(Value::String(name)) => {
            let prefix = format!("{name}.");
            let mut values: BTreeMap<String, Value> = theme.iter().filter_map(|(key, value)| {
                key.strip_prefix(&prefix).map(|key| (key.to_string(), Value::String(value.clone())))
            }).collect();
            let vars = contextual_vars.scale(name);
            for var in vars {
                values
                    .entry(var.name.clone())
                    .or_insert_with(|| Value::String(contextual_var_reference(&var.var)));
            }
            for var in vars {
                values
                    .entry(var.var.clone())
                    .or_insert_with(|| Value::String(contextual_var_reference(&var.var)));
            }
            values
        }
        Some(Value::Object(values)) => {
            values.iter().map(|(key, value)| {
                let value = if value.is_string() || value.is_number() {
                    value.clone()
                } else {
                    Value::String(value.to_string())
                };
                (key.clone(), value)
            }).collect()
        }
        Some(Value::Array(values)) => {
            values.iter().filter_map(|value| match value {
                Value::String(text) => Some((text.clone(), value.clone())),
                Value::Number(number) => Some((number.to_string(), value.clone())),
                _ => None,
            }).collect()
        }
        _ => BTreeMap::new(),
    }
}
