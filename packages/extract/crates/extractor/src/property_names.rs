use std::borrow::Cow;

use rustc_hash::FxHashMap;
use serde::{Deserialize, Deserializer};

use crate::css_tokens::{identifier_at, tokenize, Kind};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContextualVar {
    pub name: String,
    pub var: String,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum WireEntry {
    Named(String),
    Renamed { name: String, var: String },
}

#[derive(Debug, Clone, Default)]
pub struct ContextualVarsMap {
    by_scale: FxHashMap<String, Vec<ContextualVar>>,
    finals: FxHashMap<String, String>,
    aliases: FxHashMap<String, String>,
    renames: bool,
}

impl<'de> Deserialize<'de> for ContextualVarsMap {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let wire = FxHashMap::<String, Vec<WireEntry>>::deserialize(deserializer)?;
        let mut map = Self::default();
        let mut finals: FxHashMap<String, String> = FxHashMap::default();
        for entries in wire.values() {
            for entry in entries {
                let (name, var) = match entry {
                    WireEntry::Named(name) => (name, name),
                    WireEntry::Renamed { name, var } => (name, var),
                };
                if let Some(other) = finals.insert(name.clone(), var.clone()) {
                    if other != *var {
                        return Err(serde::de::Error::custom(format!(
                            "contextual variable '{name}' has two final names, '{other}' and '{var}'"
                        )));
                    }
                }
            }
        }
        for (scale, entries) in wire {
            let vars = entries
                .into_iter()
                .map(|entry| match entry {
                    WireEntry::Named(name) => ContextualVar { var: name.clone(), name },
                    WireEntry::Renamed { name, var } => ContextualVar { name, var },
                })
                .collect();
            map.insert(scale, vars);
        }
        Ok(map)
    }
}

impl ContextualVarsMap {
    pub fn insert(&mut self, scale: String, vars: Vec<ContextualVar>) {
        for var in &vars {
            self.finals.insert(var.name.clone(), var.var.clone());
        }
        self.by_scale.insert(scale, vars);
        self.rebuild_aliases();
    }

    pub fn add_generated(&mut self, generated: FxHashMap<String, String>) {
        for (name, final_name) in generated {
            self.finals.entry(name).or_insert(final_name);
        }
        self.rebuild_aliases();
    }

    fn rebuild_aliases(&mut self) {
        self.renames = self.finals.iter().any(|(name, final_name)| name != final_name);
        self.aliases = self
            .finals
            .iter()
            .filter(|(_, final_name)| !self.finals.contains_key(*final_name))
            .map(|(name, final_name)| (final_name.clone(), name.clone()))
            .collect();
    }

    pub fn scales(&self) -> impl Iterator<Item = (&str, &[ContextualVar])> {
        self.by_scale.iter().map(|(scale, vars)| (scale.as_str(), vars.as_slice()))
    }

    pub fn scale(&self, scale: &str) -> &[ContextualVar] {
        self.by_scale.get(scale).map_or(&[], Vec::as_slice)
    }

    pub fn identity<'a>(&'a self, spelling: &'a str) -> Option<&'a str> {
        if self.finals.contains_key(spelling) {
            Some(spelling)
        } else {
            self.aliases.get(spelling).map(String::as_str)
        }
    }

    pub fn in_scale(&self, scale: &str, spelling: &str) -> Option<&ContextualVar> {
        let identity = self.identity(spelling)?;
        self.scale(scale).iter().find(|var| var.name == identity)
    }

    pub fn emitted_property<'a>(&self, property: &'a str) -> Cow<'a, str> {
        if !property.starts_with(['-', '\\']) {
            return Cow::Borrowed(property);
        }
        match identifier_at(property, 0) {
            Some((name, end)) if end == property.len() => {
                match name.strip_prefix("--").and_then(|name| self.final_of(name)) {
                    Some(final_name) => Cow::Owned(format!("--{final_name}")),
                    None => Cow::Borrowed(property),
                }
            }
            _ => Cow::Borrowed(property),
        }
    }

    fn final_of(&self, spelling: &str) -> Option<&str> {
        let final_name = self.finals.get(self.identity(spelling)?)?;
        (final_name != spelling).then_some(final_name.as_str())
    }

    pub fn rename_authored<'a>(&self, css: &'a str) -> Cow<'a, str> {
        debug_assert_eq!(self.renames, self.finals.iter().any(|(name, final_name)| name != final_name));
        if !self.renames || !(css.contains("--") || css.contains('\\')) {
            return Cow::Borrowed(css);
        }
        let mut out = String::new();
        let mut copied = 0;
        for token in tokenize(css) {
            if token.kind != Kind::Ident {
                continue;
            }
            let Some(final_name) = token.value.strip_prefix("--").and_then(|name| self.final_of(name)) else {
                continue;
            };
            out.push_str(&css[copied..token.start]);
            out.push_str("--");
            out.push_str(final_name);
            copied = token.end;
        }
        if copied == 0 {
            return Cow::Borrowed(css);
        }
        out.push_str(&css[copied..]);
        Cow::Owned(out)
    }
}
