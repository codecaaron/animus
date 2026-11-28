use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;

use crate::facts::ChainFacts;
use crate::theme::{CssDeclaration, ResolveContext};

pub const RAW_ALIAS_STRING: &str = "animus.keyframes.raw-alias-string";

#[derive(Debug)]
pub struct KeyframeKeys(BTreeMap<String, Vec<(String, String)>>);

#[derive(Debug)]
pub struct RawAlias {
    pub key: String,
    pub candidates: Vec<(String, String)>,
}

impl KeyframeKeys {
    pub fn from_blocks(blocks: Option<&Value>) -> Self {
        let mut keys: BTreeMap<String, Vec<(String, String)>> = BTreeMap::new();
        for (collection, key, name) in crate::analyze_css::registered_names(blocks) {
            if let Some(name) = name {
                keys.entry(key.to_string()).or_default().push((format!("{collection}.{key}"), name.to_string()));
            }
        }
        Self(keys)
    }

    pub fn in_styles(&self, styles: &Value, ctx: &ResolveContext) -> Vec<(CssDeclaration, RawAlias)> {
        self.in_style_objects([styles], ctx)
    }

    pub fn in_chain(&self, chain: &ChainFacts, ctx: &ResolveContext) -> Vec<(CssDeclaration, RawAlias)> {
        let styles = chain.stages.iter().flat_map(|stage| -> Vec<&Value> {
            let Some(value) = &stage.value else { return Vec::new() };
            match stage.method.as_str() {
                "styles" => vec![value],
                "variant" => value
                    .get("base")
                    .into_iter()
                    .chain(value.get("variants").and_then(Value::as_object).into_iter().flat_map(|options| options.values()))
                    .collect(),
                "states" => value.as_object().into_iter().flat_map(|states| states.values()).collect(),
                "compound" => stage.second_value.iter().collect(),
                _ => Vec::new(),
            }
        });
        self.in_style_objects(styles, ctx)
    }

    fn in_style_objects<'v>(
        &self,
        styles: impl IntoIterator<Item = &'v Value>,
        ctx: &ResolveContext,
    ) -> Vec<(CssDeclaration, RawAlias)> {
        let mut found = Vec::new();
        if !self.0.is_empty() {
            let mut seen = BTreeSet::new();
            for styles in styles {
                self.walk(styles, ctx, &mut found, &mut seen);
            }
        }
        found
    }

    fn walk(
        &self,
        styles: &Value,
        ctx: &ResolveContext,
        found: &mut Vec<(CssDeclaration, RawAlias)>,
        seen: &mut BTreeSet<String>,
    ) {
        let Some(entries) = styles.as_object() else { return };
        for (key, value) in entries {
            let responsive = crate::theme::is_responsive_value(value, ctx.breakpoint_keys);
            if value.is_object() && !responsive {
                if admits_block(key, ctx) {
                    self.walk(value, ctx, found, seen);
                }
                continue;
            }
            if !self.writes_animation(key, ctx) {
                continue;
            }
            let written: Vec<&Value> = match value.as_object() {
                Some(by_breakpoint) => by_breakpoint.values().collect(),
                None => vec![value],
            };
            for value in written {
                for declaration in crate::theme::resolve_prop(key, value, ctx) {
                    for alias in self.raw_aliases(&declaration) {
                        if seen.insert(alias.key.clone()) {
                            found.push((declaration.clone(), alias));
                        }
                    }
                }
            }
        }
    }

    fn writes_animation(&self, key: &str, ctx: &ResolveContext) -> bool {
        let transforms = ctx.config.get(key).is_some_and(|config| {
            config.transform.is_some() || config.transform_fn_source.is_some() || config.callback.is_some()
        });
        !transforms && crate::theme::entry_properties(key, ctx.config).iter().any(|property| is_animation(property))
    }

    fn raw_aliases(&self, declaration: &CssDeclaration) -> Vec<RawAlias> {
        let shorthand = match declaration.property.as_str() {
            "animation" => true,
            "animation-name" => false,
            _ => return Vec::new(),
        };
        let mut found: Vec<RawAlias> = Vec::new();
        for name in animation_names(&declaration.value, shorthand) {
            if self.0.values().flatten().any(|(_, generated)| *generated == name) {
                continue;
            }
            let Some(candidates) = self.0.get(name.as_ref()) else { continue };
            if !found.iter().any(|alias| alias.key == name) {
                found.push(RawAlias { key: name.into_owned(), candidates: candidates.clone() });
            }
        }
        found
    }
}

fn is_animation(property: &str) -> bool {
    matches!(property, "animation" | "animation-name")
}

fn admits_block(key: &str, ctx: &ResolveContext) -> bool {
    if key.starts_with('_') {
        ctx.selector_aliases.contains_key(key) || ctx.condition_aliases.contains_key(key)
    } else if key.starts_with('@') {
        crate::theme::condition_from_raw_key(key).is_some()
    } else {
        crate::selector_subject::has_subject(key) || key.starts_with(':')
    }
}

const SHORTHAND_KEYWORDS: [&[&str]; 5] = [
    &["ease", "ease-in", "ease-out", "ease-in-out", "linear", "step-start", "step-end"],
    &["infinite"],
    &["normal", "reverse", "alternate", "alternate-reverse"],
    &["none", "forwards", "backwards", "both"],
    &["running", "paused"],
];
const TIMING: usize = 0;
const ITERATION: usize = 1;
const TIMING_FUNCTIONS: [&str; 3] = ["cubic-bezier", "steps", "linear"];

enum Part<'a> {
    Ident(Cow<'a, str>),
    Fills(usize),
    Other,
}

fn animation_names(value: &str, shorthand: bool) -> Vec<Cow<'_, str>> {
    use crate::css_tokens::Kind;
    let tokens = crate::css_tokens::tokenize(value);
    if shorthand && tokens.iter().any(|token| token.kind == Kind::Function && token.value.eq_ignore_ascii_case("var")) {
        return Vec::new();
    }
    let mut names = Vec::new();
    let mut depth = 0usize;
    let mut parts: Vec<Part<'_>> = Vec::new();
    let mut priority = false;
    for token in tokens {
        match token.kind {
            Kind::Whitespace => {}
            Kind::Delim(b')') => depth = depth.saturating_sub(1),
            _ if depth > 0 => {
                if matches!(token.kind, Kind::Function | Kind::Delim(b'(')) {
                    depth += 1;
                }
            }
            Kind::Function => {
                depth += 1;
                let timing = TIMING_FUNCTIONS.iter().any(|name| token.value.eq_ignore_ascii_case(name));
                parts.push(if timing { Part::Fills(TIMING) } else { Part::Other });
            }
            Kind::Delim(b'(') => depth += 1,
            _ if priority => {}
            Kind::Delim(b',') => names.extend(animation_name(std::mem::take(&mut parts), shorthand)),
            Kind::Delim(b'!') => priority = true,
            Kind::Ident => parts.push(Part::Ident(token.value)),
            Kind::Numeric if value[token.start..token.end].parse::<f64>().is_ok() => parts.push(Part::Fills(ITERATION)),
            _ => parts.push(Part::Other),
        }
    }
    names.extend(animation_name(parts, shorthand));
    names
}

fn animation_name(parts: Vec<Part<'_>>, shorthand: bool) -> Option<Cow<'_, str>> {
    if !shorthand {
        let [Part::Ident(name)] = <[Part<'_>; 1]>::try_from(parts).ok()? else { return None };
        return Some(name);
    }
    let mut filled = [false; SHORTHAND_KEYWORDS.len()];
    let mut fill = |slot: usize| !std::mem::replace(&mut filled[slot], true);
    for part in parts {
        match part {
            Part::Fills(slot) => {
                fill(slot);
            }
            Part::Ident(ident) => {
                let slot = SHORTHAND_KEYWORDS
                    .iter()
                    .position(|keywords| keywords.iter().any(|keyword| ident.eq_ignore_ascii_case(keyword)));
                if !slot.is_some_and(&mut fill) {
                    return Some(ident);
                }
            }
            Part::Other => {}
        }
    }
    None
}
