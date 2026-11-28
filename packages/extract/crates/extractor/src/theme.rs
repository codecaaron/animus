use std::borrow::Cow;
use std::cell::RefCell;

use rustc_hash::{FxHashMap, FxHashSet};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::css_tokens::{decoded_identifier, important_priority, tokenize, variable_reads, ImportantSpelling};
use crate::evaluator::{Admission, EvalError, TransformEvaluator};

pub(crate) const COLOR_FAMILY_PASS_THROUGH: &[&str] = &[
    "outlineColor",
    "caretColor",
    "accentColor",
    "textDecorationColor",
    "textEmphasisColor",
    "columnRuleColor",
    "backgroundColor",
    "floodColor",
    "lightingColor",
    "stopColor",
    "scrollbarColor",
    "borderBlockColor",
    "borderInlineColor",
    "borderBlockStartColor",
    "borderBlockEndColor",
    "borderInlineStartColor",
    "borderInlineEndColor",
];

fn prop_cascade_tier(prop_name: &str, config: &PropConfigMap) -> (usize, usize) {
    match config.get(prop_name) {
        Some(pc) => {
            let is_shorthand = crate::declarations::is_shorthand(&crate::css::css_property_name(&pc.property));
            if is_shorthand {
                if pc.properties.is_empty() {
                    (0, 0)
                } else {
                    (1, 1000 - pc.properties.len())
                }
            } else {
                (2, 0)
            }
        }
        None => (3, 0),
    }
}

pub(crate) fn entry_properties(key: &str, config: &PropConfigMap) -> Vec<String> {
    match config.get(key) {
        Some(pc) => match pc.declaration_binding() {
            Some(binding) => binding.members.iter().map(|member| member.css_property.clone()).collect(),
            None => pc.css_properties().iter().map(|property| crate::css::css_property_name(property)).collect(),
        },
        None if key.starts_with("--") => vec![key.to_string()],
        None if key.chars().all(|ch| ch.is_ascii_alphanumeric()) => vec![crate::css::css_property_name(key)],
        None => Vec::new(),
    }
}

fn entry_conditions<'a>(value: &'a Value, ctx: &ResolveContext) -> FxHashSet<&'a str> {
    match value.as_object() {
        Some(obj) if !obj.is_empty() && obj.keys().all(|key| key == "_" || ctx.breakpoint_keys.contains(key)) => {
            obj.keys().map(String::as_str).collect()
        }
        _ => FxHashSet::from_iter(["_"]),
    }
}

fn record_shared_properties(obj: &Map<String, Value>, path: &[String], ordered: &CascadeEntries<'_>, ctx: &ResolveContext) {
    if ctx.dropped_keys.is_none() {
        return;
    }
    let writes: Vec<_> = ordered
        .entries
        .iter()
        .zip(&ordered.properties)
        .filter(|(_, properties)| !properties.is_empty())
        .map(|((key, value), properties)| {
            let resets = crate::declarations::reset_set(properties.iter().map(String::as_str));
            (*key, properties, resets, entry_conditions(value, ctx))
        })
        .collect();
    let authored: rustc_hash::FxHashMap<&str, usize> =
        obj.keys().enumerate().map(|(at, key)| (key.as_str(), at)).collect();
    let authored = |key: &str| authored.get(key).copied();
    let mut resetting: rustc_hash::FxHashMap<&str, Vec<usize>> = rustc_hash::FxHashMap::default();
    for (at, (_, _, resets, _)) in writes.iter().enumerate() {
        for property in resets {
            resetting.entry(property).or_default().push(at);
        }
    }
    for (index, (earlier, earlier_properties, earlier_resets, earlier_conditions)) in writes.iter().enumerate() {
        let mut partners: Vec<usize> =
            earlier_resets.iter().flat_map(|property| &resetting[property]).copied().filter(|&at| at > index).collect();
        partners.sort_unstable();
        partners.dedup();
        for (later, later_properties, later_resets, later_conditions) in partners.into_iter().map(|at| &writes[at]) {
            if earlier_conditions.is_disjoint(later_conditions) {
                continue;
            }
            let shared: Vec<&str> = earlier_resets.intersection(later_resets).copied().collect();
            let Some(first_shared) = shared.first() else {
                continue;
            };
            let property = later_properties
                .iter()
                .chain(earlier_properties.iter())
                .find(|property| shared.contains(&property.as_str()))
                .map_or_else(|| first_shared.to_string(), String::clone);
            let rule = if earlier_resets == later_resets {
                if authored(earlier) < authored(later) { CascadeRule::AuthoredOrder } else { CascadeRule::PropRank }
            } else if earlier_resets.is_superset(later_resets) && authored(later) < authored(earlier) {
                CascadeRule::LonghandBeforeShorthand
            } else {
                continue;
            };
            record_dropped_key_at(
                ctx,
                path,
                DroppedStyleKey::SharedProperty {
                    overridden: earlier.to_string(),
                    winner: later.to_string(),
                    property,
                    rule,
                },
            );
        }
    }
}

fn cascade_order<'a>(obj: &'a Map<String, Value>, config: &PropConfigMap) -> CascadeEntries<'a> {
    let mut entries: Vec<(&String, &Value)> = obj.iter().collect();
    entries.sort_by_cached_key(|(key, _)| prop_cascade_tier(key, config));
    let mut properties: Vec<Vec<String>> = entries.iter().map(|(key, _)| entry_properties(key, config)).collect();
    let resets: Vec<_> =
        properties.iter().map(|set| crate::declarations::reset_set(set.iter().map(String::as_str))).collect();
    let broader = |a: usize, b: usize| {
        !resets[b].is_empty() && resets[a].len() > resets[b].len() && resets[a].is_superset(&resets[b])
    };
    let mut pending: Vec<usize> = (0..entries.len()).collect();
    let mut order = Vec::with_capacity(entries.len());
    while !pending.is_empty() {
        let free = pending.iter().position(|&entry| !pending.iter().any(|&other| broader(other, entry))).unwrap_or(0);
        order.push(pending.remove(free));
    }
    drop(resets);
    CascadeEntries {
        entries: order.iter().map(|&at| entries[at]).collect(),
        properties: order.iter().map(|&at| std::mem::take(&mut properties[at])).collect(),
    }
}

struct CascadeEntries<'a> {
    entries: Vec<(&'a String, &'a Value)>,
    properties: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct PropConfig {
    #[serde(default)]
    pub property: String,
    #[serde(default)]
    pub properties: Vec<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub negative: bool,
    #[serde(default)]
    pub scale: Option<Value>,
    #[serde(default)]
    pub transform: Option<String>,
    #[serde(default, rename = "transformId", skip_serializing_if = "Option::is_none")]
    pub transform_id: Option<String>,
    #[serde(default, rename = "currentVar")]
    pub current_var: Option<String>,
    #[serde(default, rename = "transformFnSource")]
    pub transform_fn_source: Option<String>,
    #[serde(skip)]
    pub callback: Option<crate::transforms::CallbackBinding>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub strict: Option<bool>,
    #[serde(flatten)]
    pub declaration: crate::declarations::DeclarationFields,
}

impl PropConfig {
    pub fn declaration_binding(&self) -> Option<&crate::declarations::DeclarationBinding> {
        self.declaration.binding.as_deref()
    }

    pub fn css_properties(&self) -> &[String] {
        if self.properties.is_empty() {
            std::slice::from_ref(&self.property)
        } else {
            &self.properties
        }
    }

    pub fn emitted_properties(&self, contextual_vars: &ContextualVarsMap) -> Vec<String> {
        let emitted = |property: &String| {
            contextual_vars.emitted_property(&crate::css::css_property_name(property)).into_owned()
        };
        self.css_properties().iter().map(emitted).collect()
    }

    pub fn custom_only(&self) -> bool {
        self.css_properties().iter().all(|property| property.starts_with("--"))
    }

    pub fn declares_numeric(&self, numeric: &FxHashSet<String>) -> bool {
        self.css_properties().iter().chain(&self.current_var).all(|property| numeric.contains(property))
    }

    pub fn bound_definition(&self) -> Option<(&str, &str)> {
        Some((self.transform_id.as_deref()?, self.transform.as_deref()?))
    }

    pub fn keys_typed(&self) -> bool {
        self.transform_fn_source.is_some() || self.bound_definition().is_some()
    }
}

pub fn key_unidentified_transforms(config: &mut PropConfigMap) {
    for prop in config.values_mut() {
        if prop.transform_id.is_none() && prop.transform_fn_source.is_none() {
            prop.transform_id = prop.transform.clone();
        }
    }
}

pub type PropConfigMap = FxHashMap<String, PropConfig>;

pub type FlatTheme = FxHashMap<String, String>;

pub type VariableMap = FxHashMap<String, String>;

pub use crate::property_names::{ContextualVar, ContextualVarsMap};

pub type SelectorAliasesMap = FxHashMap<String, String>;

#[derive(Debug, Clone, Deserialize)]
pub struct ConditionAliasEntry {
    pub value: String,
    pub order: u32,
    pub kind: String,
}

impl ConditionAliasEntry {
    pub fn to_condition(&self) -> Condition {
        match self.kind.as_str() {
            "container" => Condition::Container(self.value.clone()),
            "supports" => Condition::Supports(self.value.clone()),
            "scope" | "starting-style" => condition_from_raw_key(&self.value).unwrap_or_else(|| Condition::Media(self.value.clone())),
            _ => Condition::Media(self.value.clone()),
        }
    }
}

pub type ConditionAliasesMap = FxHashMap<String, ConditionAliasEntry>;

fn alias_condition(alias: &ConditionAliasEntry, contextual_vars: &ContextualVarsMap) -> Condition {
    match contextual_vars.rename_authored(&alias.value) {
        Cow::Borrowed(_) => alias.to_condition(),
        Cow::Owned(value) => ConditionAliasEntry { value, ..alias.clone() }.to_condition(),
    }
}

pub fn condition_from_raw_key(key: &str) -> Option<Condition> {
    if key.starts_with("@media") {
        Some(Condition::Media(key.to_string()))
    } else if key.starts_with("@container") {
        Some(Condition::Container(key.to_string()))
    } else if key.starts_with("@supports") {
        Some(Condition::Supports(key.to_string()))
    } else if key == "@scope" || key.starts_with("@scope ") || key.starts_with("@scope(") {
        let tail = key["@scope".len()..].trim_start();
        if tail.is_empty() || tail.starts_with("to") {
            Some(Condition::Scope(format!("@scope (&) {tail}").trim_end().to_string()))
        } else {
            Some(Condition::Scope(key.to_string()))
        }
    } else if key == "@starting-style" {
        Some(Condition::StartingStyle(key.to_string()))
    } else {
        None
    }
}

pub(crate) fn only_wraps_rules(key: &str, ctx: &ResolveContext) -> bool {
    let condition = condition_from_raw_key(key).or_else(|| ctx.condition_aliases.get(key).map(ConditionAliasEntry::to_condition));
    matches!(condition, Some(Condition::Scope(_) | Condition::StartingStyle(_)))
}

#[derive(Debug, Clone, PartialEq)]
pub struct TransformFailure {
    pub transform_name: String,
    pub prop: String,
    pub failure: EvalError,
    pub variant_origin: Option<(String, String)>,
}

pub type TransformFailureSink = RefCell<Vec<TransformFailure>>;

#[derive(Debug, Clone, PartialEq)]
pub struct StrictTokenMiss {
    pub prop: String,
    pub value: Value,
    pub rejected: Vec<(Option<String>, Value)>,
    pub variant_origin: Option<(String, Option<String>)>,
}

pub type StrictTokenMissSink = RefCell<Vec<StrictTokenMiss>>;

pub const UNRECOGNIZED_STYLE_KEY: &str = "animus.style.unrecognized-key";

pub const NON_BREAKPOINT_KEY: &str = "animus.style.non-breakpoint-key";

pub const KEYS_SHARE_PROPERTY: &str = "animus.style.keys-share-property";

pub const UNSUPPORTED_AT_RULE: &str = "animus.style.unsupported-at-rule";
pub const UNITLESS_CUSTOM_PROPERTY: &str = "animus.props.unitless-custom-property";

pub const NON_BLOCK_VALUE: &str = "animus.style.non-block-value";

pub const AT_RULE_SELECTOR_NESTING: &str = "animus.style.at-rule-selector-nesting";

pub const AT_RULE_PLACEMENT: &str = "animus.style.at-rule-placement";

pub const FONT_FACE_DROPPED: &str = "animus.style.font-face-dropped";

pub const FONT_FACE_PRELOAD_DROPPED: &str = "animus.style.font-face-preload-dropped";

pub const FONT_PRELOAD_UNMATCHED: &str = "animus.style.font-preload-unmatched";

pub const FONT_PRELOAD_INVALID: &str = "animus.style.font-preload-invalid";

pub const FONT_FACE_GENERIC_FIRST_WORD: &str = "animus.style.font-face-generic-first-word";

#[derive(Debug, Clone, PartialEq)]
pub enum DroppedStyleKey {
    UnregisteredAlias(String),
    NonResponsiveObject(NonBreakpointKeys),
    UnrecognizedKey(String),
    UnsupportedAtRule { key: String, block: Value },
    AtRulePlacement { key: String, within: String, lost: String, block: Value },
    FontFaceGenericFirstWord { face: String, family: String },
    FontFace { face: String, part: Option<String>, reason: String },
    FontFacePreload { face: String, reason: String },
    UnitlessCustomProperty { prop: String, value: Value, properties: Vec<String> },
    NonBlockValue { key: String, value: Value },
    AtRuleSelectorNesting { selector: String, key: String, block: Value },
    SharedProperty { overridden: String, winner: String, property: String, rule: CascadeRule },
}

#[derive(Debug, Clone, PartialEq)]
pub struct NonBreakpointKeys {
    pub prop: String,
    pub unknown: Vec<(String, Option<&'static str>)>,
    pub breakpoints: Vec<String>,
    pub styles: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CascadeRule {
    AuthoredOrder,
    PropRank,
    LonghandBeforeShorthand,
}

impl DroppedStyleKey {
    pub fn key(&self) -> &str {
        match self {
            Self::UnregisteredAlias(key)
            | Self::UnrecognizedKey(key)
            | Self::NonResponsiveObject(NonBreakpointKeys { prop: key, .. })
            | Self::UnsupportedAtRule { key, .. }
            | Self::AtRulePlacement { key, .. }
            | Self::UnitlessCustomProperty { prop: key, .. }
            | Self::NonBlockValue { key, .. }
            | Self::AtRuleSelectorNesting { key, .. } => key,
            Self::SharedProperty { winner, .. } => winner,
            Self::FontFace { face, .. }
            | Self::FontFacePreload { face, .. }
            | Self::FontFaceGenericFirstWord { face, .. } => face,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DroppedKey {
    pub dropped: DroppedStyleKey,
    pub variant_origin: Option<(String, Option<String>)>,
    pub path: Vec<String>,
}

pub type DroppedStyleKeySink = RefCell<Vec<DroppedKey>>;

pub struct ResolveContext<'a> {
    pub config: &'a PropConfigMap,
    pub theme: &'a FlatTheme,
    pub variable_map: &'a VariableMap,
    pub contextual_vars: &'a ContextualVarsMap,
    pub breakpoint_keys: &'a FxHashSet<String>,
    pub selector_aliases: &'a SelectorAliasesMap,
    pub condition_aliases: &'a ConditionAliasesMap,
    pub transform_evaluator: Option<&'a crate::evaluator::TransformEvaluator>,
    pub transform_failures: Option<&'a TransformFailureSink>,
    pub token_misses: Option<&'a StrictTokenMissSink>,
    pub dropped_keys: Option<&'a DroppedStyleKeySink>,
    pub numeric_properties: Option<&'a FxHashSet<String>>,
    pub numbers_take_px: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct CssDeclaration {
    pub property: String,
    pub value: String,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Condition {
    Breakpoint(String),
    Media(String),
    Container(String),
    Supports(String),
    Scope(String),
    StartingStyle(String),
}

impl Condition {
    pub fn prelude(&self) -> Option<&str> {
        match self {
            Condition::Breakpoint(_) => None,
            Condition::Media(q)
            | Condition::Container(q)
            | Condition::Supports(q)
            | Condition::Scope(q)
            | Condition::StartingStyle(q) => Some(q),
        }
    }

    pub fn is_scope(&self) -> bool {
        matches!(self, Condition::Scope(_))
    }
}

pub(crate) const SCOPE_ROOT: &str = ":where(:scope)";

pub(crate) fn condition_preludes(
    conditions: &[Condition],
    subject: &str,
    media_query: impl Fn(&str) -> Option<String>,
) -> Option<Vec<String>> {
    let mut scoped = false;
    conditions
        .iter()
        .map(|condition| match condition {
            Condition::Breakpoint(bp) => media_query(bp),
            Condition::Scope(prelude) => {
                let (start, limit) = scope_parts(prelude);
                let start_subject = if scoped { ":scope" } else { subject };
                scoped = true;
                let start = crate::selector_subject::substitute_subjects(&start, start_subject);
                let limit = limit.map(|limit| crate::selector_subject::substitute_subjects(&limit, ":scope"));
                Some(scope_prelude(&start, limit.as_deref()))
            }
            other => other.prelude().map(str::to_string),
        })
        .collect()
}

fn scope_parts(prelude: &str) -> (String, Option<String>) {
    let rest = prelude.strip_prefix("@scope").unwrap_or(prelude).trim_start();
    let (start, rest) = match parenthesized(rest) {
        Some((inner, after)) => (inner.trim().to_string(), after.trim_start()),
        None => ("&".to_string(), rest),
    };
    let limit = rest.strip_prefix("to").map(|limit| {
        let limit = limit.trim_start();
        parenthesized(limit).map_or_else(|| limit.trim().to_string(), |(inner, _)| inner.trim().to_string())
    });
    (start, limit)
}

fn scope_prelude(start: &str, limit: Option<&str>) -> String {
    match limit {
        Some(limit) => format!("@scope ({start}) to ({limit})"),
        None => format!("@scope ({start})"),
    }
}

fn parenthesized(text: &str) -> Option<(&str, &str)> {
    if !text.starts_with('(') {
        return None;
    }
    let mut depth = 0;
    let mut quote: Option<char> = None;
    let mut escaped = false;
    for (at, c) in text.char_indices() {
        if escaped {
            escaped = false;
            continue;
        }
        match (quote, c) {
            (_, '\\') => escaped = true,
            (Some(q), c) if c == q => quote = None,
            (Some(_), _) => {}
            (None, '"' | '\'') => quote = Some(c),
            (None, '(') => depth += 1,
            (None, ')') => {
                depth -= 1;
                if depth == 0 {
                    return Some((&text[1..at], &text[at + 1..]));
                }
            }
            _ => {}
        }
    }
    None
}

#[derive(Debug, Clone, PartialEq)]
pub enum ConditionEmitOrder {
    Breakpoint,
    Aliased(u32),
    Raw(usize),
}

#[derive(Debug, Clone, PartialEq)]
pub struct ConditionedGroup {
    pub conditions: Vec<Condition>,
    pub selector: Option<String>,
    pub declarations: Vec<CssDeclaration>,
    pub emit_order: ConditionEmitOrder,
    pub suppliers: Suppliers,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuthoredOrigin {
    pub block: usize,
    pub path: Vec<usize>,
}

#[derive(Debug, Clone, Default)]
pub struct Suppliers(pub Vec<(AuthoredOrigin, Vec<String>)>);

impl PartialEq for Suppliers {
    fn eq(&self, _: &Self) -> bool {
        true
    }
}

impl Suppliers {
    fn of(origin: Option<&AuthoredOrigin>, declarations: &[CssDeclaration]) -> Self {
        let mut suppliers = Self::default();
        suppliers.record(origin, declarations);
        suppliers
    }

    pub fn record(&mut self, origin: Option<&AuthoredOrigin>, declarations: &[CssDeclaration]) {
        let Some(origin) = origin else { return };
        for (_, properties) in &mut self.0 {
            properties.retain(|property| !declarations.iter().any(|d| &d.property == property));
        }
        let properties = declarations.iter().map(|d| d.property.clone());
        match self.0.iter_mut().find(|(known, _)| known == origin) {
            Some((_, known)) => known.extend(properties),
            None => self.0.push((origin.clone(), properties.collect())),
        }
    }

    pub fn absorb(&mut self, other: &Suppliers, declarations: &[CssDeclaration]) {
        for (origin, properties) in &other.0 {
            let written: Vec<CssDeclaration> =
                declarations.iter().filter(|d| properties.contains(&d.property)).cloned().collect();
            self.record(Some(origin), &written);
        }
    }
}

pub type SelectorGroup = (String, Vec<CssDeclaration>, Suppliers);

impl ConditionedGroup {
    pub fn breakpoint(bp: impl Into<String>, declarations: Vec<CssDeclaration>) -> Self {
        Self {
            conditions: vec![Condition::Breakpoint(bp.into())],
            selector: None,
            declarations,
            emit_order: ConditionEmitOrder::Breakpoint,
            suppliers: Suppliers::default(),
        }
    }

    pub fn single(condition: Condition, declarations: Vec<CssDeclaration>, emit_order: ConditionEmitOrder) -> Self {
        Self {
            conditions: vec![condition],
            selector: None,
            declarations,
            emit_order,
            suppliers: Suppliers::default(),
        }
    }
}

fn compose_selectors(outer: &str, inner_raw: &str) -> String {
    let outer_parts = split_top_level_commas(outer);
    let mut composed: Vec<String> = Vec::new();
    for inner_part in normalize_pseudo_branches(inner_raw) {
        for outer_part in &outer_parts {
            composed.push(crate::selector_subject::substitute_subjects(
                &inner_part,
                outer_part,
            ));
        }
    }
    composed.join(",")
}

#[derive(Clone, Default)]
struct NestFrame {
    selector: Option<String>,
    conditions: Vec<Condition>,
    emit_order: Option<ConditionEmitOrder>,
    block: usize,
    origin: Option<AuthoredOrigin>,
    keys: Vec<String>,
}

impl NestFrame {
    fn root(block: usize) -> Self {
        Self { block, ..Self::default() }
    }

    fn unconditioned(&self) -> bool {
        self.conditions.is_empty()
    }

    fn with_selector(&self, inner_raw: &str, key: &str, slot: usize) -> Self {
        let composed = match &self.selector {
            Some(outer) => compose_selectors(outer, inner_raw),
            None => normalize_pseudo_selector(inner_raw),
        };
        Self {
            selector: Some(composed),
            conditions: self.conditions.clone(),
            emit_order: self.emit_order.clone(),
            block: self.block,
            origin: Some(self.nested_origin(slot)),
            keys: self.nested_keys(key),
        }
    }

    fn with_condition(&self, condition: Condition, order: ConditionEmitOrder, key: &str, slot: usize) -> Self {
        let mut conditions = self.conditions.clone();
        let scope = condition.is_scope();
        let condition = match condition {
            Condition::Scope(prelude) => {
                let (start, limit) = scope_parts(&prelude);
                let anchor = self.selector.clone().unwrap_or_else(|| "&".to_string());
                let anchors = split_top_level_commas(&anchor);
                let start: Vec<String> = split_top_level_commas(&start)
                    .iter()
                    .flat_map(|branch| {
                        let branch = branch.trim();
                        anchors.iter().map(move |anchor| {
                            if crate::selector_subject::has_subject(branch) {
                                crate::selector_subject::substitute_subjects(branch, anchor.trim())
                            } else {
                                format!("{} {branch}", anchor.trim())
                            }
                        })
                    })
                    .collect();
                Condition::Scope(scope_prelude(&start.join(", "), limit.as_deref()))
            }
            other => other,
        };
        conditions.push(condition);
        Self {
            selector: if scope { None } else { self.selector.clone() },
            conditions,
            emit_order: Some(self.emit_order.clone().unwrap_or(order)),
            block: self.block,
            origin: Some(self.nested_origin(slot)),
            keys: self.nested_keys(key),
        }
    }

    fn nested_keys(&self, key: &str) -> Vec<String> {
        let mut keys = self.keys.clone();
        keys.push(key.to_string());
        keys
    }

    fn nested_origin(&self, slot: usize) -> AuthoredOrigin {
        let mut path = self.origin.as_ref().map_or_else(Vec::new, |origin| origin.path.clone());
        path.push(slot);
        AuthoredOrigin { block: self.block, path }
    }
}

fn key_slots(obj: &Map<String, Value>) -> FxHashMap<&str, usize> {
    obj.keys().enumerate().map(|(index, key)| (key.as_str(), index)).collect()
}

static NEXT_SOURCE_BLOCK: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

#[derive(Debug, Clone, Default, PartialEq)]
pub struct ResolvedStyles {
    pub declarations: Vec<CssDeclaration>,
    pub pseudo_selectors: Vec<SelectorGroup>,
    pub conditioned: Vec<ConditionedGroup>,
}

impl ResolvedStyles {
    pub fn all_declarations(&self) -> impl Iterator<Item = &CssDeclaration> {
        self.declarations
            .iter()
            .chain(self.pseudo_selectors.iter().flat_map(|(_, decls, _)| decls))
            .chain(self.conditioned.iter().flat_map(|group| &group.declarations))
    }

    pub fn retain_declarations(&mut self, mut keep: impl FnMut(&CssDeclaration) -> bool) {
        self.declarations.retain(&mut keep);
        for (_, decls, _) in &mut self.pseudo_selectors {
            decls.retain(&mut keep);
        }
        for group in &mut self.conditioned {
            group.declarations.retain(&mut keep);
        }
    }

    pub fn breakpoint_groups(&self) -> impl Iterator<Item = (&String, &Vec<CssDeclaration>)> {
        self.conditioned.iter().filter_map(|g| match (g.conditions.as_slice(), &g.selector) {
            ([Condition::Breakpoint(bp)], None) => Some((bp, &g.declarations)),
            _ => None,
        })
    }

    pub fn conditioned_emission_order(&self) -> Vec<&ConditionedGroup> {
        let mut groups: Vec<&ConditionedGroup> = self
            .conditioned
            .iter()
            .filter(|g| !matches!(g.emit_order, ConditionEmitOrder::Breakpoint))
            .collect();
        groups.sort_by_key(|g| match &g.emit_order {
            ConditionEmitOrder::Aliased(order) => (0usize, *order as usize),
            ConditionEmitOrder::Raw(idx) => (1usize, *idx),
            ConditionEmitOrder::Breakpoint => (2usize, 0usize),
        });
        groups
    }

    pub fn breakpoint_decls_mut(&mut self, bp: &str) -> &mut Vec<CssDeclaration> {
        let pos = self.conditioned.iter().position(|g| {
            matches!(
                (g.conditions.as_slice(), &g.selector),
                ([Condition::Breakpoint(b)], None) if b == bp
            )
        });
        let idx = match pos {
            Some(i) => i,
            None => {
                self.conditioned.push(ConditionedGroup::breakpoint(bp, vec![]));
                self.conditioned.len() - 1
            }
        };
        &mut self.conditioned[idx].declarations
    }
}

pub fn resolve_styles(
    styles: &Value,
    ctx: &ResolveContext,
    auto_content: bool,
) -> ResolvedStyles {
    let mut result = ResolvedStyles::default();

    let obj = match styles.as_object() {
        Some(o) => o,
        None => return result,
    };

    let ordered = cascade_order(obj, ctx.config);
    record_shared_properties(obj, &[], &ordered, ctx);
    let entries = ordered.entries;
    let slots = key_slots(obj);
    let slot = |key: &str| slots.get(key).copied().unwrap_or_default();
    let root = NestFrame::root(NEXT_SOURCE_BLOCK.fetch_add(1, std::sync::atomic::Ordering::Relaxed));

    let mut raw_condition_index = 0usize;

    for (key, value) in entries {
        if key.starts_with('_') {
            if let Some(alias_selector) = ctx.selector_aliases.get(key) {
                if let Some(nested_obj) = value.as_object() {
                    let frame = root.with_selector(alias_selector, key, slot(key));
                    let inject = auto_content && (key == "_before" || key == "_after");
                    resolve_block_entries(
                        nested_obj, ctx, &frame, auto_content, inject, &mut result, &mut raw_condition_index,
                    );
                } else {
                    record_non_block(ctx, &root.keys, key, value);
                }
            } else if let Some(cond_alias) = ctx.condition_aliases.get(key) {
                if let Some(nested_obj) = value.as_object() {
                    let frame = root.with_condition(
                        alias_condition(cond_alias, ctx.contextual_vars),
                        ConditionEmitOrder::Aliased(cond_alias.order),
                        key,
                        slot(key),
                    );
                    resolve_block_entries(
                        nested_obj, ctx, &frame, auto_content, false, &mut result, &mut raw_condition_index,
                    );
                } else {
                    record_non_block(ctx, &root.keys, key, value);
                }
            } else if writes_styles(value) {
                record_dropped_key(ctx, DroppedStyleKey::UnregisteredAlias(key.clone()));
            }
            continue;
        }

        if key.starts_with('@') {
            if let Some(condition) = condition_from_raw_key(&ctx.contextual_vars.rename_authored(key)) {
                let idx = raw_condition_index;
                raw_condition_index += 1;
                if let Some(nested_obj) = value.as_object() {
                    let frame = root.with_condition(condition, ConditionEmitOrder::Raw(idx), key, slot(key));
                    resolve_block_entries(
                        nested_obj, ctx, &frame, auto_content, false, &mut result, &mut raw_condition_index,
                    );
                } else {
                    record_non_block(ctx, &root.keys, key, value);
                }
            } else {
                record_dropped_key_at(ctx, &root.keys, DroppedStyleKey::UnsupportedAtRule { key: key.clone(), block: value.clone() });
            }
            continue;
        }

        if crate::selector_subject::has_subject(key) || key.starts_with(':') {
            if let Some(nested_obj) = value.as_object() {
                let frame = root.with_selector(key, key, slot(key));
                resolve_block_entries(
                    nested_obj, ctx, &frame, auto_content, false, &mut result, &mut raw_condition_index,
                );
            } else {
                record_non_block(ctx, &root.keys, key, value);
            }
            continue;
        }

        if omit_strict_token_miss(key, value, ctx) {
            continue;
        }
        record_unitless_number(key, value, ctx);

        if is_responsive_value(value, ctx.breakpoint_keys) {
            resolve_responsive_prop(key, value, ctx, &mut result);
            continue;
        }

        result.declarations.extend(resolve_entry(key, value, ctx));
    }

    result
}

#[allow(clippy::too_many_arguments)]
fn resolve_block_entries(
    obj: &Map<String, Value>,
    ctx: &ResolveContext,
    frame: &NestFrame,
    auto_content: bool,
    inject_content: bool,
    result: &mut ResolvedStyles,
    raw_condition_index: &mut usize,
) {
    let ordered = cascade_order(obj, ctx.config);
    record_shared_properties(obj, &frame.keys, &ordered, ctx);
    let entries = ordered.entries;
    let slots = key_slots(obj);
    let slot = |key: &str| slots.get(key).copied().unwrap_or_default();

    let child_groups_start = result.conditioned.len();

    let mut plain_decls: Vec<CssDeclaration> = Vec::new();

    for (key, value) in entries {
        if key.starts_with('_') {
            if let Some(alias_selector) = ctx.selector_aliases.get(key) {
                if let Some(nested_obj) = value.as_object() {
                    let child = frame.with_selector(alias_selector, key, slot(key));
                    let inject = auto_content && (key == "_before" || key == "_after");
                    resolve_block_entries(
                        nested_obj, ctx, &child, auto_content, inject, result, raw_condition_index,
                    );
                } else {
                    record_non_block(ctx, &frame.keys, key, value);
                }
            } else if let Some(cond_alias) = ctx.condition_aliases.get(key) {
                if let Some(nested_obj) = value.as_object() {
                    let child = frame.with_condition(
                        alias_condition(cond_alias, ctx.contextual_vars),
                        ConditionEmitOrder::Aliased(cond_alias.order),
                        key,
                        slot(key),
                    );
                    resolve_block_entries(
                        nested_obj, ctx, &child, auto_content, false, result, raw_condition_index,
                    );
                } else {
                    record_non_block(ctx, &frame.keys, key, value);
                }
            } else if writes_styles(value) {
                record_dropped_key(ctx, DroppedStyleKey::UnregisteredAlias(key.clone()));
            }
            continue;
        }

        if key.starts_with('@') {
            if let Some(condition) = condition_from_raw_key(&ctx.contextual_vars.rename_authored(key)) {
                let idx = *raw_condition_index;
                *raw_condition_index += 1;
                if let Some(nested_obj) = value.as_object() {
                    let child = frame.with_condition(condition, ConditionEmitOrder::Raw(idx), key, slot(key));
                    resolve_block_entries(
                        nested_obj, ctx, &child, auto_content, false, result, raw_condition_index,
                    );
                } else {
                    record_non_block(ctx, &frame.keys, key, value);
                }
            } else {
                record_dropped_key_at(ctx, &frame.keys, DroppedStyleKey::UnsupportedAtRule { key: key.clone(), block: value.clone() });
            }
            continue;
        }

        if crate::selector_subject::has_subject(key) || key.starts_with(':') {
            if let Some(nested_obj) = value.as_object() {
                let child = frame.with_selector(key, key, slot(key));
                resolve_block_entries(
                    nested_obj, ctx, &child, auto_content, false, result, raw_condition_index,
                );
            } else {
                record_non_block(ctx, &frame.keys, key, value);
            }
            continue;
        }

        if omit_strict_token_miss(key, value, ctx) {
            continue;
        }
        record_unitless_number(key, value, ctx);

        if is_responsive_value(value, ctx.breakpoint_keys) {
            if let Some(vobj) = value.as_object() {
                for (bp_key, bp_value) in vobj {
                    let declarations = resolve_prop(key, bp_value, ctx);
                    if bp_key == "_" {
                        plain_decls.extend(declarations);
                    } else if !declarations.is_empty() {
                        push_nested_breakpoint_group(result, frame, bp_key, declarations);
                    }
                }
            }
            continue;
        }

        plain_decls.extend(resolve_entry(key, value, ctx));
    }

    if inject_content && !plain_decls.iter().any(|d| d.property == "content") {
        plain_decls.insert(
            0,
            CssDeclaration {
                property: "content".to_string(),
                value: "\"\"".to_string(),
            },
        );
    }

    if frame.unconditioned() {
        if let Some(sel) = &frame.selector {
            let plain_decls = beneath_descendants(&result.pseudo_selectors, sel, plain_decls, frame.origin.as_ref());
            merge_pseudo_selectors(&mut result.pseudo_selectors, sel.clone(), plain_decls, frame.origin.as_ref());
        }
    } else if !plain_decls.is_empty() {
        result.conditioned.insert(
            child_groups_start,
            ConditionedGroup {
                conditions: frame.conditions.clone(),
                selector: frame.selector.clone(),
                suppliers: Suppliers::of(frame.origin.as_ref(), &plain_decls),
                declarations: plain_decls,
                emit_order: frame
                    .emit_order
                    .clone()
                    .unwrap_or(ConditionEmitOrder::Breakpoint),
            },
        );
    }
}

fn record_dropped_key(ctx: &ResolveContext, dropped: DroppedStyleKey) {
    record_dropped_key_at(ctx, &[], dropped);
}

fn record_dropped_key_at(ctx: &ResolveContext, path: &[String], dropped: DroppedStyleKey) {
    if let Some(sink) = ctx.dropped_keys {
        sink.borrow_mut().push(DroppedKey { dropped, variant_origin: None, path: path.to_vec() });
    }
}

fn record_unitless_number(key: &str, value: &Value, ctx: &ResolveContext) {
    let Some(prop) = ctx.config.get(key) else { return };
    if let Some(number) = unitless_custom_number(key, prop, value, ctx) {
        let properties = prop.css_properties().to_vec();
        record_dropped_key(ctx, DroppedStyleKey::UnitlessCustomProperty { prop: key.to_string(), value: number, properties });
    }
}

pub(crate) fn unitless_custom_number(prop_name: &str, prop: &PropConfig, value: &Value, ctx: &ResolveContext) -> Option<Value> {
    let transforms = prop.transform.is_some()
        || prop.transform_id.is_some()
        || prop.transform_fn_source.is_some()
        || prop.callback.is_some();
    let declared = ctx.numeric_properties.is_some_and(|numeric| prop.declares_numeric(numeric));
    if !prop.custom_only() || transforms || declared || prop.declaration_binding().is_some() {
        return None;
    }
    let entries: Vec<&Value> = match value {
        Value::Object(by_breakpoint) => by_breakpoint.values().collect(),
        other => vec![other],
    };
    entries.into_iter().find_map(|entry| {
        entry.as_f64().filter(|number| *number != 0.0)?;
        if lookup_scale_token(entry, prop, ctx.theme).is_some() {
            return None;
        }
        let bare = value_to_css_string(entry)?;
        let written = resolve_single_prop(prop_name, entry, ctx.config, ctx.theme, ctx.variable_map, ctx.contextual_vars, None, None);
        written.iter().any(|declaration| declaration.value == bare).then(|| entry.clone())
    })
}

fn writes_styles(value: &Value) -> bool {
    !matches!(value, Value::Null | Value::Bool(false))
}

fn record_non_block(ctx: &ResolveContext, path: &[String], key: &str, value: &Value) {
    if writes_styles(value) {
        record_dropped_key_at(ctx, path, DroppedStyleKey::NonBlockValue { key: key.to_string(), value: value.clone() });
    }
}

fn resolve_entry(key: &str, value: &Value, ctx: &ResolveContext) -> Vec<CssDeclaration> {
    let failures = || ctx.transform_failures.map_or(0, |sink| sink.borrow().len());
    let failures_before = failures();
    let declarations = resolve_prop(key, value, ctx);
    if declarations.is_empty() && is_style_block(value) && failures() == failures_before && ctx.dropped_keys.is_some() {
        if let Some((at_rule, block)) = value.as_object().into_iter().flatten().find(|(entry, _)| only_wraps_rules(entry, ctx)) {
            let within = format!("the value of '{key}'");
            let lost = format!("'{key}'");
            record_dropped_key(ctx, DroppedStyleKey::AtRulePlacement { key: at_rule.clone(), within, lost, block: block.clone() });
            return declarations;
        }
        let dropped = match value.as_object() {
            Some(entries) if ctx.config.contains_key(key) => (!entries.is_empty())
                .then(|| DroppedStyleKey::NonResponsiveObject(non_breakpoint_keys(key, entries, ctx, true))),
            _ => Some(DroppedStyleKey::UnrecognizedKey(key.to_string())),
        };
        if let Some(dropped) = dropped {
            record_dropped_key(ctx, dropped);
        }
    }
    declarations
}

pub(crate) fn non_breakpoint_keys(
    key: &str,
    entries: &Map<String, Value>,
    ctx: &ResolveContext,
    block: bool,
) -> NonBreakpointKeys {
    let alias_kind = |entry: &str| {
        if ctx.condition_aliases.contains_key(entry) {
            Some("condition")
        } else if ctx.selector_aliases.contains_key(entry) {
            Some("selector")
        } else {
            None
        }
    };
    let unknown = entries
        .keys()
        .filter(|entry| *entry != "_" && !ctx.breakpoint_keys.contains(*entry))
        .map(|entry| (entry.clone(), alias_kind(entry)))
        .collect();
    let width = |name: &String| ctx.theme.get(&format!("breakpoints.{name}")).and_then(|px| px.parse::<u32>().ok());
    let mut breakpoints: Vec<String> = ctx.breakpoint_keys.iter().cloned().collect();
    breakpoints.sort_by_cached_key(|name| (width(name), name.clone()));
    let styles = block && entries.keys().all(|entry| ctx.config.contains_key(entry) || is_css_property(entry));
    NonBreakpointKeys { prop: key.to_string(), unknown, breakpoints, styles }
}

fn push_nested_breakpoint_group(
    result: &mut ResolvedStyles,
    frame: &NestFrame,
    bp: &str,
    declarations: Vec<CssDeclaration>,
) {
    let mut conditions = frame.conditions.clone();
    conditions.push(Condition::Breakpoint(bp.to_string()));
    let emit_order = frame
        .emit_order
        .clone()
        .unwrap_or(ConditionEmitOrder::Breakpoint);
    let pos = result.conditioned.iter().position(|g| {
        g.conditions == conditions && g.selector == frame.selector && g.emit_order == emit_order
    });
    match pos {
        Some(i) => {
            let group = &mut result.conditioned[i];
            group.suppliers.record(frame.origin.as_ref(), &declarations);
            group.declarations.extend(declarations);
        }
        None => result.conditioned.push(ConditionedGroup {
            conditions,
            selector: frame.selector.clone(),
            suppliers: Suppliers::of(frame.origin.as_ref(), &declarations),
            declarations,
            emit_order,
        }),
    }
}

fn beneath_descendants(
    pseudo_selectors: &[SelectorGroup],
    selector: &str,
    declarations: Vec<CssDeclaration>,
    origin: Option<&AuthoredOrigin>,
) -> Vec<CssDeclaration> {
    let Some(origin) = origin else { return declarations };
    let Some((_, _, suppliers)) = pseudo_selectors.iter().find(|(s, _, _)| s == selector) else {
        return declarations;
    };
    let nested: FxHashSet<&str> = suppliers
        .0
        .iter()
        .filter(|(writer, _)| {
            writer.block == origin.block && writer.path.len() > origin.path.len() && writer.path.starts_with(&origin.path)
        })
        .flat_map(|(_, properties)| properties.iter().map(String::as_str))
        .collect();
    declarations.into_iter().filter(|declaration| !nested.contains(declaration.property.as_str())).collect()
}

pub fn merge_pseudo_selectors(
    pseudo_selectors: &mut Vec<SelectorGroup>,
    selector: String,
    new_declarations: Vec<CssDeclaration>,
    origin: Option<&AuthoredOrigin>,
) {
    if let Some((_, existing, suppliers)) = pseudo_selectors.iter_mut().find(|(s, _, _)| *s == selector) {
        suppliers.record(origin, &new_declarations);
        for new_decl in new_declarations {
            if let Some(pos) = existing.iter().position(|d| d.property == new_decl.property) {
                existing[pos] = new_decl;
            } else {
                existing.push(new_decl);
            }
        }
    } else {
        let suppliers = Suppliers::of(origin, &new_declarations);
        pseudo_selectors.push((selector, new_declarations, suppliers));
    }
}

pub fn merge_selector_group(pseudo_selectors: &mut Vec<SelectorGroup>, (selector, declarations, suppliers): &SelectorGroup) {
    merge_pseudo_selectors(pseudo_selectors, selector.clone(), declarations.clone(), None);
    if let Some((_, _, merged)) = pseudo_selectors.iter_mut().find(|(s, _, _)| s == selector) {
        merged.absorb(suppliers, declarations);
    }
}

pub(crate) fn is_responsive_value(value: &Value, breakpoint_keys: &FxHashSet<String>) -> bool {
    if let Some(obj) = value.as_object() {
        !obj.is_empty()
            && obj
                .keys()
                .all(|k| k == "_" || breakpoint_keys.contains(k))
    } else {
        false
    }
}

fn resolve_responsive_prop(prop_name: &str, value: &Value, ctx: &ResolveContext, result: &mut ResolvedStyles) {
    let obj = match value.as_object() {
        Some(o) => o,
        None => return,
    };

    for (bp_key, bp_value) in obj {
        let declarations = resolve_prop(prop_name, bp_value, ctx);
        if bp_key == "_" {
            result.declarations.extend(declarations);
        } else {
            result.breakpoint_decls_mut(bp_key).extend(declarations);
        }
    }
}

fn resolve_flat_styles(obj: &Map<String, Value>, ctx: &ResolveContext, nesting_under: Option<&[String]>) -> Vec<CssDeclaration> {
    let entries = cascade_order(obj, ctx.config).entries;

    let mut declarations = Vec::new();
    for (key, value) in entries {
        if omit_strict_token_miss(key, value, ctx) {
            continue;
        }
        let failures = || ctx.transform_failures.map_or(0, |sink| sink.borrow().len());
        let failures_before = failures();
        let resolved = resolve_prop(key, value, ctx);
        if let Some(path) = nesting_under {
            record_nesting(ctx, path, key, value, resolved.is_empty() && failures() == failures_before);
        }
        declarations.extend(resolved);
    }
    declarations
}

fn record_nesting(ctx: &ResolveContext, path: &[String], key: &str, value: &Value, emitted_nothing: bool) {
    if emitted_nothing && is_style_block(value) && only_wraps_rules(key, ctx) {
        if let [selector, frame] = path {
            if selector.starts_with("@keyframes") {
                let within = format!("the keyframe frame '{frame}' of '{selector}'");
                let lost = "its block".to_string();
                record_dropped_key_at(ctx, path, DroppedStyleKey::AtRulePlacement { key: key.to_string(), within, lost, block: value.clone() });
                return;
            }
        }
    }
    if emitted_nothing && is_style_block(value) {
        let selector = path.first().cloned().unwrap_or_default();
        record_dropped_key_at(
            ctx,
            path,
            DroppedStyleKey::AtRuleSelectorNesting { selector, key: key.to_string(), block: value.clone() },
        );
    }
}

fn resolve_descriptors(obj: &Map<String, Value>, ctx: &ResolveContext, path: &[String]) -> Vec<CssDeclaration> {
    let no_props = PropConfigMap::default();
    obj.iter()
        .flat_map(|(key, value)| {
            let resolved =
                resolve_single_prop(key, value, &no_props, ctx.theme, ctx.variable_map, ctx.contextual_vars, None, None);
            record_nesting(ctx, path, key, value, resolved.is_empty());
            resolved
        })
        .collect()
}

fn resolve_color_family_pass_through(
    value: &Value,
    theme: &FlatTheme,
    variable_map: &VariableMap,
    contextual_vars: &ContextualVarsMap,
) -> Option<String> {
    let Value::String(raw) = value else {
        return None;
    };

    let lookup_key = format!("colors.{}", raw);
    if let Some(theme_value) = theme.get(&lookup_key) {
        return Some(resolve_token_aliases(
            theme_value,
            theme,
            variable_map,
            contextual_vars,
        ));
    }

    if let Some(ctx) = resolve_contextual_var("colors", raw, contextual_vars) {
        return Some(ctx);
    }

    None
}

pub fn writes_current_var(value: &str, current_var: &str) -> bool {
    if !value.contains('(') {
        return true;
    }
    let destination = decoded_identifier(current_var);
    let tokens = tokenize(value);
    let reads_destination = variable_reads(&tokens).any(|name| name == destination);
    !reads_destination
}

fn with_priority<'v>(value: &'v Value, custom_only: bool) -> Cow<'v, Value> {
    match value {
        Value::String(text) if !custom_only => match important_priority(text) {
            Some((ImportantSpelling::Shorthand, end)) => Cow::Owned(Value::String(format!("{} !important", &text[..end]))),
            _ => Cow::Borrowed(value),
        },
        _ => Cow::Borrowed(value),
    }
}

fn split_priority(value: &Value) -> Option<(Value, &str)> {
    let Value::String(text) = value else {
        return None;
    };
    match important_priority(text)? {
        (ImportantSpelling::Important, end) => Some((Value::String(text[..end].to_string()), &text[end..])),
        (ImportantSpelling::Shorthand, _) => None,
    }
}

fn without_priority(value: &Value, custom_only: bool) -> Cow<'_, Value> {
    let value = with_priority(value, custom_only);
    let bare = split_priority(&value).map(|(bare, _)| bare);
    bare.map_or(value, Cow::Owned)
}

pub(crate) fn resolve_prop(key: &str, value: &Value, ctx: &ResolveContext) -> Vec<CssDeclaration> {
    if let Some(members) = first_that_works_members(value) {
        return resolve_first_that_works(key, members, ctx);
    }
    let mut declarations = resolve_single_prop(
        key,
        value,
        ctx.config,
        ctx.theme,
        ctx.variable_map,
        ctx.contextual_vars,
        ctx.transform_evaluator,
        ctx.transform_failures,
    );
    take_px(value, &mut declarations, ctx);
    declarations
}

fn is_style_block(value: &Value) -> bool {
    value.is_object() && first_that_works_members(value).is_none()
}

pub(crate) fn first_that_works_members(value: &Value) -> Option<&Vec<Value>> {
    let entries = value.as_object().filter(|entries| entries.len() == 1)?;
    entries.get(crate::eval::FIRST_THAT_WORKS)?.as_array()
}

fn resolve_first_that_works(key: &str, members: &[Value], ctx: &ResolveContext) -> Vec<CssDeclaration> {
    let mut by_property: Vec<(String, Vec<String>)> = Vec::new();
    for member in members {
        if omit_strict_token_miss(key, member, ctx) {
            continue;
        }
        for declaration in resolve_prop(key, member, ctx) {
            match by_property.iter_mut().find(|(property, _)| *property == declaration.property) {
                Some((_, values)) => values.push(declaration.value),
                None => by_property.push((declaration.property, vec![declaration.value])),
            }
        }
    }
    by_property
        .into_iter()
        .flat_map(|(property, values)| {
            fold_variable_fallbacks(values)
                .into_iter()
                .rev()
                .map(move |value| CssDeclaration { property: property.clone(), value })
        })
        .collect()
}

fn fold_variable_fallbacks(values: Vec<String>) -> Vec<String> {
    let Some(start) = values.iter().position(|value| bare_variable(value).is_some()) else {
        return values;
    };
    let end = values[start..]
        .iter()
        .position(|value| bare_variable(value).is_none())
        .map_or(values.len(), |at| start + at + 1);
    let folded = values[start..end].iter().rev().fold(None, |fallback: Option<String>, value| {
        Some(match (bare_variable(value), fallback) {
            (Some(name), Some(fallback)) => format!("var({name}, {fallback})"),
            _ => value.clone(),
        })
    });
    let mut kept = values[..start].to_vec();
    kept.extend(folded);
    kept
}

fn bare_variable(value: &str) -> Option<&str> {
    use crate::css_tokens::{tokenize, Kind};
    let tokens = tokenize(value);
    let mut significant = tokens.iter().filter(|token| token.kind != Kind::Whitespace);
    let (Some(function), Some(name), Some(close), None) =
        (significant.next(), significant.next(), significant.next(), significant.next())
    else {
        return None;
    };
    (function.kind == Kind::Function
        && function.value.eq_ignore_ascii_case("var")
        && name.kind == Kind::Ident
        && name.value.starts_with("--")
        && close.kind == Kind::Delim(b')'))
        .then(|| &value[name.start..name.end])
}

fn take_px(authored: &Value, declarations: &mut [CssDeclaration], ctx: &ResolveContext) {
    if !ctx.numbers_take_px || !authored.as_f64().is_some_and(|number| number != 0.0 && number.is_finite()) {
        return;
    }
    let Some(bare) = value_to_css_string(authored) else { return };
    for declaration in declarations {
        if declaration.value == bare
            && !declaration.property.starts_with("--")
            && !crate::css::is_unitless_css_property(&declaration.property)
        {
            declaration.value.push_str("px");
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn resolve_single_prop(
    prop_name: &str,
    value: &Value,
    config: &PropConfigMap,
    theme: &FlatTheme,
    variable_map: &VariableMap,
    contextual_vars: &ContextualVarsMap,
    evaluator: Option<&TransformEvaluator>,
    failures: Option<&TransformFailureSink>,
) -> Vec<CssDeclaration> {
    let found = config.get(prop_name);
    let value = &*with_priority(value, found.map_or(prop_name.starts_with("--"), PropConfig::custom_only));
    if found.is_none_or(|prop| prop.declaration_binding().is_none()) {
        if let Some((bare, priority)) = split_priority(value) {
            let mut declarations =
                resolve_single_prop(prop_name, &bare, config, theme, variable_map, contextual_vars, evaluator, failures);
            for declaration in &mut declarations {
                declaration.value.push_str(priority);
            }
            return declarations;
        }
    }
    let prop_config = match found {
        Some(c) => c,
        None => {
            if COLOR_FAMILY_PASS_THROUGH.contains(&prop_name) {
                if let Some(resolved) =
                    resolve_color_family_pass_through(value, theme, variable_map, contextual_vars)
                {
                    return vec![CssDeclaration {
                        property: crate::css::css_property_name(prop_name),
                        value: resolved,
                    }];
                }
            }
            if let Some(css_value) = value_to_css_string(value) {
                let resolved = resolve_token_aliases(
                    &contextual_vars.rename_authored(&css_value),
                    theme,
                    variable_map,
                    contextual_vars,
                );
                return vec![CssDeclaration {
                    property: contextual_vars.emitted_property(&crate::css::css_property_name(prop_name)).into_owned(),
                    value: resolved,
                }];
            }
            return vec![];
        }
    };

    if let Some(binding) = prop_config.declaration_binding() {
        return binding
            .record(value)
            .map(|record| {
                binding
                    .members
                    .iter()
                    .map(|member| CssDeclaration {
                        property: member.css_property.clone(),
                        value: record[&member.name].clone(),
                    })
                    .collect()
            })
            .unwrap_or_default();
    }

    let Some(resolved) = resolve_value(prop_name, value, prop_config, theme, evaluator, failures) else {
        return vec![];
    };
    let resolved = if value_to_css_string(value).as_deref() == Some(resolved.as_str()) {
        contextual_vars.rename_authored(&resolved).into_owned()
    } else {
        resolved
    };
    let resolved_value = finish_value(&resolved, value, prop_config, theme, variable_map, contextual_vars);

    let mut declarations: Vec<CssDeclaration> = prop_config
        .emitted_properties(contextual_vars)
        .into_iter()
        .map(|property| CssDeclaration { property, value: resolved_value.clone() })
        .collect();

    if let Some(current_var) = &prop_config.current_var {
        let current_var = contextual_vars.emitted_property(current_var);
        if writes_current_var(&resolved_value, &current_var) {
            declarations.push(CssDeclaration {
                property: current_var.into_owned(),
                value: resolved_value,
            });
        }
    }

    declarations
}

fn finish_value(
    resolved: &str,
    authored: &Value,
    config: &PropConfig,
    theme: &FlatTheme,
    variable_map: &VariableMap,
    contextual_vars: &ContextualVarsMap,
) -> String {
    let aliased = resolve_token_aliases(resolved, theme, variable_map, contextual_vars);
    match (authored, &config.scale) {
        (Value::String(text), Some(Value::String(scale))) if aliased == *text => {
            resolve_contextual_var(scale, text, contextual_vars).unwrap_or(aliased)
        }
        _ => aliased,
    }
}

fn resolve_contextual_var(
    scale_name: &str,
    value: &str,
    contextual_vars: &ContextualVarsMap,
) -> Option<String> {
    contextual_vars
        .in_scale(scale_name, value)
        .map(|var| contextual_var_reference(&var.var))
}

pub(crate) fn contextual_var_reference(name: &str) -> String {
    format!("var(--{})", name)
}

fn resolve_value(
    prop_name: &str,
    value: &Value,
    config: &PropConfig,
    theme: &FlatTheme,
    evaluator: Option<&TransformEvaluator>,
    failures: Option<&TransformFailureSink>,
) -> Option<String> {
    let (resolved, is_negative) = lookup_scale_token(value, config, theme)
        .map_or((None, false), |(token, negated)| (Some(token), negated));
    let final_value = resolved.as_ref().unwrap_or(value);
    if resolved.is_none() && is_css_wide_keyword(value) {
        return value_to_css_string(value);
    }

    let binding = config.bound_definition().or_else(|| {
        let definition = &config.callback.as_ref()?.definition;
        match evaluator?.admission(&definition.key) {
            Admission::Admitted => Some((definition.key.as_str(), definition.name.as_str())),
            Admission::RuntimeOnly(_) => None,
            Admission::Unsealed => {
                if let Some(failures) = failures {
                    failures.borrow_mut().push(TransformFailure {
                        transform_name: definition.name.clone(),
                        prop: prop_name.to_string(),
                        failure: EvalError::UnsealedBinding { key: definition.key.clone() },
                        variant_origin: None,
                    });
                }
                None
            }
        }
    });
    if let Some((transform_key, transform_name)) = binding {
        if let Some(eval) = evaluator {
            match eval.evaluate(transform_key, transform_name, final_value) {
                Ok(css) => {
                    return Some(if is_negative {
                        negate_css_value(&css)
                    } else {
                        css
                    });
                }
                Err(err) => {
                    if let Some(sink) = failures {
                        sink.borrow_mut().push(TransformFailure {
                            transform_name: transform_name.to_string(),
                            prop: prop_name.to_string(),
                            failure: err.clone(),
                            variant_origin: None,
                        });
                    }
                    if matches!(err, EvalError::InvalidResultShape { .. }) {
                        return None;
                    }
                }
            }
        } else if let Some(raw_str) = value_to_css_string(final_value) {
            let css = format!("__TRANSFORM__{}__{}__", transform_name, raw_str);
            return Some(if is_negative {
                negate_css_value(&css)
            } else {
                css
            });
        }
    }

    let css = value_to_css_string(final_value);
    if is_negative {
        css.map(|v| negate_css_value(&v))
    } else {
        css
    }
}

fn lookup_scale_token(value: &Value, config: &PropConfig, theme: &FlatTheme) -> Option<(Value, bool)> {
    if let Some(token) = lookup_scale_value(value, config, theme) {
        return Some((token, false));
    }
    if !config.negative {
        return None;
    }
    let number = value.as_f64().filter(|number| *number < 0.0)?;
    let absolute = value.as_i64().map_or_else(
        || serde_json::json!(-number),
        |integer| serde_json::json!(integer.unsigned_abs()),
    );
    lookup_scale_value(&absolute, config, theme).map(|token| (token, true))
}

fn is_css_wide_keyword(value: &Value) -> bool {
    value.as_str().is_some_and(|text| crate::css::CSS_WIDE_KEYWORDS.contains(&text))
}

pub(crate) fn skips_transforms(config: &PropConfig, value: &Value, ctx: &ResolveContext) -> bool {
    let skips = |entry: &Value| is_css_wide_keyword(entry) && lookup_scale_token(entry, config, ctx.theme).is_none();
    match value.as_object() {
        Some(entries) if is_responsive_value(value, ctx.breakpoint_keys) => entries.values().all(skips),
        _ => skips(value),
    }
}

pub(crate) fn extracts_callback_value(
    config: &PropConfig,
    key: &str,
    name: &str,
    value: &Value,
    ctx: &ResolveContext,
) -> bool {
    let Some(evaluator) = ctx.transform_evaluator else {
        return false;
    };
    let rewritten = |entry: &Value, css: &str| {
        finish_value(css, entry, config, ctx.theme, ctx.variable_map, ctx.contextual_vars) != css
            || config
                .css_properties()
                .iter()
                .any(|property| crate::css::unit_fallback_rewrites(css, &crate::css::css_property_name(property)))
    };
    let evaluated = |entry: &Value| {
        let entry = &*without_priority(entry, config.custom_only());
        if !(entry.is_string() || entry.is_number()) {
            return false;
        }
        let token = lookup_scale_token(entry, config, ctx.theme);
        if token.is_none() && is_css_wide_keyword(entry) {
            return true;
        }
        let input = token.as_ref().map_or(entry, |(token, _)| token);
        match evaluator.evaluate_callback(key, name, input) {
            Ok(scalar) => scalar.numeric || writes_token_reference(entry) || !rewritten(entry, &scalar.css),
            Err(EvalError::Unevaluable) => false,
            Err(_) => true,
        }
    };
    match value.as_object() {
        Some(entries) if is_responsive_value(value, ctx.breakpoint_keys) => {
            entries.values().all(evaluated)
        }
        _ => evaluated(value),
    }
}

pub(crate) fn writes_token_reference(value: &Value) -> bool {
    match value {
        Value::String(text) => text.contains('{'),
        Value::Object(entries) => entries.values().any(writes_token_reference),
        _ => false,
    }
}

pub(crate) fn extracts_configured_value(config: &PropConfig, value: &Value, ctx: &ResolveContext) -> bool {
    match (config.bound_definition(), ctx.transform_evaluator) {
        (Some((key, name)), Some(evaluator)) if evaluator.is_admitted(key) => {
            extracts_callback_value(config, key, name, value, ctx)
        }
        _ => true,
    }
}

fn omit_strict_token_miss(prop_name: &str, value: &Value, ctx: &ResolveContext) -> bool {
    let Some(miss) = ctx
        .config
        .get(prop_name)
        .and_then(|config| strict_token_miss_of(prop_name, config, value, ctx))
    else {
        return false;
    };
    if let Some(sink) = ctx.token_misses {
        sink.borrow_mut().push(miss);
    }
    true
}

pub(crate) fn strict_token_miss_of(
    prop_name: &str,
    config: &PropConfig,
    value: &Value,
    ctx: &ResolveContext,
) -> Option<StrictTokenMiss> {
    let rejected = strict_token_misses(config, value, ctx);
    (!rejected.is_empty()).then(|| StrictTokenMiss {
        prop: prop_name.to_string(),
        value: value.clone(),
        rejected,
        variant_origin: None,
    })
}

pub fn is_strict_scale(config: &PropConfig, theme: &FlatTheme) -> bool {
    config.strict == Some(true) && scale_is_populated(config, theme)
}

fn strict_token_misses(
    config: &PropConfig,
    value: &Value,
    ctx: &ResolveContext,
) -> Vec<(Option<String>, Value)> {
    if first_that_works_members(value).is_some() {
        return vec![];
    }
    if let Some(binding) = config.declaration_binding() {
        return match value.as_object() {
            Some(entries) if is_responsive_value(value, ctx.breakpoint_keys) => entries
                .iter()
                .filter(|(_, entry)| !entry.is_null() && binding.record(entry).is_none())
                .map(|(breakpoint, entry)| (Some(breakpoint.clone()), entry.clone()))
                .collect(),
            _ if binding.record(value).is_none() => vec![(None, value.clone())],
            _ => vec![],
        };
    }
    if config.strict != Some(true) {
        return vec![];
    }
    let miss = |entry: &Value| {
        is_strict_token_miss(&without_priority(entry, config.custom_only()), config, ctx.theme, ctx.contextual_vars)
    };
    let rejected: Vec<(Option<String>, Value)> = match value.as_object() {
        Some(entries) if is_responsive_value(value, ctx.breakpoint_keys) => entries
            .iter()
            .filter(|(_, entry)| miss(entry))
            .map(|(breakpoint, entry)| (Some(breakpoint.clone()), entry.clone()))
            .collect(),
        _ if miss(value) => vec![(None, value.clone())],
        _ => vec![],
    };
    if rejected.is_empty() || !scale_is_populated(config, ctx.theme) {
        return vec![];
    }
    rejected
}

fn scale_is_populated(config: &PropConfig, theme: &FlatTheme) -> bool {
    match &config.scale {
        Some(Value::String(name)) => {
            let prefix = format!("{name}.");
            theme.keys().any(|key| key.starts_with(&prefix))
        }
        Some(Value::Object(values)) => !values.is_empty(),
        Some(Value::Array(values)) => !values.is_empty(),
        _ => false,
    }
}

fn is_strict_token_miss(
    value: &Value,
    config: &PropConfig,
    theme: &FlatTheme,
    contextual_vars: &ContextualVarsMap,
) -> bool {
    lookup_scale_token(value, config, theme).is_none()
        && !is_contextual_token(value, config, contextual_vars)
        && !admitted_without_token(value, config)
}

fn is_contextual_token(value: &Value, config: &PropConfig, contextual_vars: &ContextualVarsMap) -> bool {
    match (value, &config.scale) {
        (Value::String(name), Some(Value::String(scale))) => {
            resolve_contextual_var(scale, name, contextual_vars).is_some()
        }
        _ => false,
    }
}

const CONTAINER_UNITS: &[&str] = &["cqw", "cqi", "cqh", "cqb", "cqmin", "cqmax"];
const SIZE_UNITS: &[&str] = &["px", "rem", "vh", "vw", "vmax", "vmin", "%"];

fn admitted_without_token(value: &Value, config: &PropConfig) -> bool {
    let zero_length = || crate::css::is_zero_length_property(&config.property);
    match value {
        Value::Number(number) => number.as_f64() == Some(0.0) && zero_length(),
        Value::String(text) => {
            (text == "0" && zero_length())
                || css_keywords(&config.property).any(|keyword| keyword == text)
                || text.contains('{')
                || is_number_with_unit(text, CONTAINER_UNITS)
                || (is_size_property(&config.property)
                    && (is_number_with_unit(text, SIZE_UNITS) || text.starts_with("calc(")))
        }
        _ => true,
    }
}

#[derive(Deserialize)]
struct CssKeywords {
    globals: Vec<String>,
    properties: FxHashMap<String, Vec<String>>,
    #[serde(rename = "propertyNames")]
    property_names: FxHashSet<String>,
}

fn css_keyword_table() -> &'static CssKeywords {
    static TABLE: std::sync::OnceLock<CssKeywords> = std::sync::OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("css_keywords.json"))
            .expect("css_keywords.json is generated valid JSON")
    })
}

pub(crate) fn is_css_property(key: &str) -> bool {
    css_keyword_table().property_names.contains(key)
}

pub fn css_keywords(property: &str) -> impl Iterator<Item = &'static str> {
    let table = css_keyword_table();
    table
        .globals
        .iter()
        .chain(table.properties.get(property).into_iter().flatten())
        .map(String::as_str)
}

fn is_number_with_unit(text: &str, units: &[&str]) -> bool {
    units
        .iter()
        .any(|unit| text.strip_suffix(unit).is_some_and(is_css_number))
}

fn is_css_number(text: &str) -> bool {
    let unsigned = text.strip_prefix(['-', '+']).unwrap_or(text);
    let (mantissa, exponent) = match unsigned.find(['e', 'E']) {
        Some(at) => (&unsigned[..at], Some(&unsigned[at + 1..])),
        None => (unsigned, None),
    };
    let digits = |part: &str| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit());
    let mantissa_ok = match mantissa.split_once('.') {
        Some((whole, fraction)) => (whole.is_empty() || digits(whole)) && digits(fraction),
        None => digits(mantissa),
    };
    mantissa_ok
        && exponent.is_none_or(|exponent| digits(exponent.strip_prefix(['-', '+']).unwrap_or(exponent)))
}

fn is_size_property(property: &str) -> bool {
    matches!(property, "left" | "right" | "top" | "bottom" | "inset" | "width" | "height")
        || ["Width", "Height", "-width", "-height"]
            .iter()
            .any(|suffix| property.ends_with(suffix))
}

fn lookup_scale_value(value: &Value, config: &PropConfig, theme: &FlatTheme) -> Option<Value> {
    let scale = config.scale.as_ref()?;
    let key = match value {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => return None,
    };
    if key.is_empty() {
        return None;
    }
    match scale {
        Value::String(name) => theme.get(&format!("{name}.{key}")).cloned().map(Value::String),
        Value::Object(values) => values.get(&key).cloned(),
        Value::Array(values) => values.iter().find(|candidate| match candidate {
            Value::String(entry) => *entry == key,
            Value::Number(entry) => entry.to_string() == key,
            _ => false,
        }).cloned(),
        _ => None,
    }
}

fn negate_css_value(val: &str) -> String {
    if val.contains('(') {
        format!("calc({val} * -1)")
    } else if val == "0" || val == "-0" {
        "0".to_string()
    } else if let Some(stripped) = val.strip_prefix('-') {
        stripped.to_string()
    } else {
        format!("-{}", val.strip_prefix('+').unwrap_or(val))
    }
}

pub fn unresolved_alias_spans(value: &str) -> Vec<String> {
    if !value.contains('{') {
        return Vec::new();
    }
    let mut spans = Vec::new();
    let bytes = value.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'{' {
            if let Some(rel) = value[i + 1..].find('}') {
                let end = i + 1 + rel;
                spans.push(value[i..=end].to_string());
                i = end + 1;
                continue;
            }
        }
        i += 1;
    }
    spans
}

fn alias_token_path(content: &str) -> String {
    dot_path_to_flat_key(content.split_once('/').map_or(content, |(path, _)| path))
}

fn expanded_tokens(literal: &str, theme: &FlatTheme, variable_map: &VariableMap) -> Vec<String> {
    unresolved_alias_spans(literal)
        .iter()
        .map(|span| alias_token_path(&span[1..span.len() - 1]))
        .filter(|key| !variable_map.contains_key(key) && theme.get(key).is_some_and(|literal| literal.contains('{')))
        .collect()
}

const ALIAS_EXPANSION_LIMIT: usize = 1 << 20;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UnresolvedAlias {
    Missing,
    Cycle(Vec<String>),
    TooLarge,
}

pub fn unresolved_alias(span: &str, theme: &FlatTheme, variable_map: &VariableMap) -> UnresolvedAlias {
    let content = span.strip_prefix('{').and_then(|rest| rest.strip_suffix('}')).unwrap_or(span);
    let start = alias_token_path(content);
    if variable_map.contains_key(&start) || !theme.get(&start).is_some_and(|literal| literal.contains('{')) {
        return UnresolvedAlias::Missing;
    }
    let next_of = |token: &str| {
        let mut next = expanded_tokens(&theme[token], theme, variable_map);
        next.reverse();
        next
    };
    let mut path = vec![(start.clone(), next_of(&start))];
    let mut on_path: FxHashSet<String> = FxHashSet::from_iter([start]);
    let mut done: FxHashSet<String> = FxHashSet::default();
    while let Some((_, pending)) = path.last_mut() {
        match pending.pop() {
            Some(next) if on_path.contains(&next) => {
                let mut cycle: Vec<String> = path.into_iter().map(|(token, _)| token).collect();
                cycle.push(next);
                return UnresolvedAlias::Cycle(cycle);
            }
            Some(next) if done.contains(&next) => {}
            Some(next) => {
                on_path.insert(next.clone());
                let pending = next_of(&next);
                path.push((next, pending));
            }
            None => {
                if let Some((token, _)) = path.pop() {
                    on_path.remove(&token);
                    done.insert(token);
                }
            }
        }
    }
    UnresolvedAlias::TooLarge
}

fn resolve_token_aliases(
    value: &str,
    theme: &FlatTheme,
    variable_map: &VariableMap,
    contextual_vars: &ContextualVarsMap,
) -> String {
    let mut literals = ResolvedLiterals::default();
    substitute_aliases(value, usize::MAX, &mut |content| {
        resolve_single_alias(content, theme, variable_map, contextual_vars, &mut literals)
    })
    .expect("a substitution without a size bound completes")
}

#[derive(Default)]
struct ResolvedLiterals(FxHashMap<String, Option<String>>);

impl ResolvedLiterals {
    fn resolve(
        &mut self,
        key: &str,
        theme: &FlatTheme,
        variable_map: &VariableMap,
        contextual_vars: &ContextualVarsMap,
    ) -> Option<String> {
        if let Some(resolved) = self.0.get(key) {
            return resolved.clone();
        }
        let mut chain = vec![key.to_string()];
        let mut on_chain: FxHashSet<String> = FxHashSet::from_iter([key.to_string()]);
        while let Some(token) = chain.last().cloned() {
            let literal = &theme[&token];
            let pending = expanded_tokens(literal, theme, variable_map)
                .into_iter()
                .find(|next| !self.0.contains_key(next));
            match pending {
                Some(next) if !on_chain.contains(&next) => {
                    on_chain.insert(next.clone());
                    chain.push(next);
                    continue;
                }
                Some(_) => {
                    self.0.insert(token.clone(), None);
                }
                None => {
                    let blocked =
                        expanded_tokens(literal, theme, variable_map).iter().any(|next| self.0[next].is_none());
                    let resolved = (!blocked)
                        .then(|| {
                            substitute_aliases(literal, ALIAS_EXPANSION_LIMIT, &mut |content| {
                                resolve_single_alias(content, theme, variable_map, contextual_vars, self)
                            })
                        })
                        .flatten();
                    self.0.insert(token.clone(), resolved);
                }
            }
            chain.pop();
            on_chain.remove(&token);
        }
        self.0.get(key).cloned().flatten()
    }
}

fn substitute_aliases(value: &str, limit: usize, alias: &mut dyn FnMut(&str) -> String) -> Option<String> {
    if !value.contains('{') {
        return (value.len() <= limit).then(|| value.to_string());
    }

    let mut result = String::with_capacity(value.len());
    let mut chars = value.char_indices().peekable();

    while let Some((i, ch)) = chars.next() {
        if ch == '{' {
            let mut end = None;
            let content_start = i + 1;
            while let Some(&(j, c)) = chars.peek() {
                chars.next();
                if c == '}' {
                    end = Some(j);
                    break;
                }
            }

            if let Some(end_idx) = end {
                result.push_str(&alias(&value[content_start..end_idx]));
                if result.len() > limit {
                    return None;
                }
            } else {
                result.push('{');
                result.push_str(&value[content_start..]);
                break;
            }
        } else {
            result.push(ch);
        }
    }

    (result.len() <= limit).then_some(result)
}

pub(crate) fn opacity_percentage(modifier: &str) -> Option<String> {
    let digits = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    let well_formed = match modifier.split_once('.') {
        Some((whole, fraction)) => digits(whole) && digits(fraction),
        None => digits(modifier),
    };
    let percentage: f64 = modifier.parse().ok().filter(|_| well_formed)?;
    (percentage <= 100.0).then(|| percentage.to_string())
}

fn resolve_single_alias(
    content: &str,
    theme: &FlatTheme,
    variable_map: &VariableMap,
    contextual_vars: &ContextualVarsMap,
    literals: &mut ResolvedLiterals,
) -> String {
    let (token_path, alpha) = match content.split_once('/') {
        Some((path, modifier)) => (
            path,
            opacity_percentage(modifier).or_else(|| modifier.parse::<u32>().ok().map(|integer| integer.to_string())),
        ),
        None => (content, None),
    };

    let flat_key = dot_path_to_flat_key(token_path);

    let resolved = if let Some(var_name) = variable_map.get(&flat_key) {
        format!("var({})", var_name)
    } else if let Some(literal) = theme.get(&flat_key) {
        if !literal.contains('{') {
            literal.clone()
        } else if let Some(resolved) = literals.resolve(&flat_key, theme, variable_map, contextual_vars) {
            resolved
        } else {
            return format!("{{{}}}", content);
        }
    } else if let Some(dot_idx) = token_path.find('.') {
        let scale_name = &token_path[..dot_idx];
        let var_name = &token_path[dot_idx + 1..];
        if let Some(ctx_resolved) = resolve_contextual_var(scale_name, var_name, contextual_vars) {
            ctx_resolved
        } else {
            return format!("{{{}}}", content);
        }
    } else {
        return format!("{{{}}}", content);
    };

    match alpha.as_deref() {
        Some("0") => "transparent".to_string(),
        Some("100") | None => resolved,
        Some(pct) => {
            format!("color-mix(in srgb, {} {}%, transparent)", resolved, pct)
        }
    }
}

fn dot_path_to_flat_key(path: &str) -> String {
    path.to_string()
}

fn value_to_css_string(value: &Value) -> Option<String> {
    match value {
        Value::String(s) => Some(s.clone()),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                if i == 0 {
                    Some("0".to_string())
                } else {
                    Some(i.to_string())
                }
            } else {
                Some(n.to_string())
            }
        }
        Value::Bool(b) => Some(b.to_string()),
        _ => None,
    }
}

fn scan_top_level_commas(selector: &str, mut on_comma: impl FnMut(usize) -> bool) {
    let mut paren_depth = 0usize;
    let mut bracket_depth = 0usize;
    let mut quote: Option<char> = None;
    let mut escaped = false;
    let mut stop = false;

    for (i, c) in selector.char_indices() {
        if escaped {
            escaped = false;
            continue;
        }
        match c {
            '\\' => escaped = true,
            _ if quote == Some(c) => quote = None,
            _ if quote.is_some() => {}
            '\'' | '"' => quote = Some(c),
            '(' => paren_depth += 1,
            ')' => paren_depth = paren_depth.saturating_sub(1),
            '[' => bracket_depth += 1,
            ']' => bracket_depth = bracket_depth.saturating_sub(1),
            ',' if paren_depth == 0 && bracket_depth == 0 => stop = !on_comma(i),
            _ => {}
        }
        if stop {
            return;
        }
    }
}

pub fn split_top_level_commas(selector: &str) -> Vec<&str> {
    let mut parts: Vec<&str> = Vec::new();
    let mut start = 0usize;
    scan_top_level_commas(selector, |i| {
        parts.push(&selector[start..i]);
        start = i + 1;
        true
    });
    parts.push(&selector[start..]);
    parts
}

pub fn first_top_level_branch(selector: &str) -> &str {
    let mut end = selector.len();
    scan_top_level_commas(selector, |i| {
        end = i;
        false
    });
    &selector[..end]
}

fn normalize_pseudo_selector(selector: &str) -> String {
    normalize_pseudo_branches(selector).join(",")
}

fn normalize_pseudo_branches(selector: &str) -> Vec<String> {
    split_top_level_commas(selector)
        .into_iter()
        .map(|part| {
            let trimmed = part.trim();
            let with_subject = if crate::selector_subject::has_subject(trimmed) {
                trimmed.to_string()
            } else {
                format!("&{}", trimmed)
            };
            match with_subject.as_str() {
                "&:before" | "&:after" | "&:first-line" | "&:first-letter" => {
                    format!("&:{}", &with_subject[1..])
                }
                _ => with_subject,
            }
        })
        .collect()
}

pub fn resolve_global_block(
    block: &Value,
    ctx: &ResolveContext,
) -> String {
    let ctx = &ResolveContext { numbers_take_px: true, ..*ctx };
    let selectors = match block.as_object() {
        Some(o) => o,
        None => return String::new(),
    };

    let mut rules: Vec<String> = Vec::new();
    let breakpoints = crate::analyze_css::extract_breakpoints(ctx.theme);

    for (selector, style_obj) in selectors {
        if selector.starts_with("@keyframes") {
            let Some(stops) = style_obj.as_object() else {
                record_non_block(ctx, &[], selector, style_obj);
                continue;
            };
            let mut frames: Vec<String> = Vec::new();
            for (pct, frame_styles) in stops {
                let Some(frame_obj) = frame_styles.as_object() else {
                    record_non_block(ctx, std::slice::from_ref(selector), pct, frame_styles);
                    continue;
                };
                let decls = resolve_flat_styles(frame_obj, ctx, Some(&[selector.clone(), pct.clone()]));
                if !decls.is_empty() {
                    let decl_str: String = decls
                        .iter()
                        .map(|d| format!("    {}: {};", d.property, d.value))
                        .collect::<Vec<_>>()
                        .join("\n");
                    frames.push(format!("  {} {{\n{}\n  }}", pct, decl_str));
                }
            }
            if !frames.is_empty() {
                rules.push(format!("{} {{\n{}\n}}", selector, frames.join("\n")));
            }
            continue;
        }

        if selector.starts_with('@') && !global_places_at_rule(selector) {
            record_dropped_key_at(ctx, &[], DroppedStyleKey::UnsupportedAtRule { key: selector.clone(), block: style_obj.clone() });
            continue;
        }
        let Some(style_map) = style_obj.as_object() else {
            record_non_block(ctx, &[], selector, style_obj);
            continue;
        };
        if selector.starts_with('@') {
            let path = std::slice::from_ref(selector);
            if matches!(condition_from_raw_key(selector), Some(Condition::StartingStyle(_))) {
                let dropped = DroppedStyleKey::AtRulePlacement {
                    key: selector.clone(),
                    within: "a global block's top level".to_string(),
                    lost: "its block".to_string(),
                    block: style_obj.clone(),
                };
                record_dropped_key_at(ctx, &[], dropped);
                continue;
            }
            let decls = if selector.starts_with("@font-face") {
                resolve_descriptors(style_map, ctx, path)
            } else {
                resolve_flat_styles(style_map, ctx, Some(path))
            };
            if !decls.is_empty() {
                rules.push(global_rule(selector, &decls, 0));
            }
            continue;
        }
        let recorded = ctx.dropped_keys.map_or(0, |sink| sink.borrow().len());
        let resolved = resolve_styles(style_obj, ctx, true);
        if let Some(sink) = ctx.dropped_keys {
            for dropped in &mut sink.borrow_mut()[recorded..] {
                dropped.path.insert(0, selector.clone());
            }
        }
        push_global_rules(&mut rules, selector, &resolved, &breakpoints);
    }

    rules.join("\n\n")
}

pub(crate) const GLOBAL_DECLARATION_AT_RULES: &[&str] = &[
    "font-face",
    "page",
    "property",
    "counter-style",
    "font-palette-values",
    "view-transition",
    "position-try",
    "color-profile",
];

fn global_places_at_rule(key: &str) -> bool {
    let declares = crate::css_tokens::identifier_at(key, 1)
        .is_some_and(|(name, _)| GLOBAL_DECLARATION_AT_RULES.iter().any(|placed| name.eq_ignore_ascii_case(placed)));
    declares || condition_from_raw_key(key).is_some()
}

fn global_rule(selector: &str, declarations: &[CssDeclaration], depth: usize) -> String {
    let pad = "  ".repeat(depth);
    let body: String = declarations
        .iter()
        .map(|d| format!("{pad}  {}: {};", d.property, d.value))
        .collect::<Vec<_>>()
        .join("\n");
    format!("{pad}{selector} {{\n{body}\n{pad}}}")
}

fn global_conditioned_rule(preludes: &[String], selector: &str, declarations: &[CssDeclaration]) -> String {
    let mut out = String::new();
    for (depth, prelude) in preludes.iter().enumerate() {
        out.push_str(&"  ".repeat(depth));
        out.push_str(prelude);
        out.push_str(" {\n");
    }
    out.push_str(&global_rule(selector, declarations, preludes.len()));
    for depth in (0..preludes.len()).rev() {
        out.push('\n');
        out.push_str(&"  ".repeat(depth));
        out.push('}');
    }
    out
}

fn push_global_rules(
    rules: &mut Vec<String>,
    selector: &str,
    resolved: &ResolvedStyles,
    breakpoints: &crate::css::BreakpointMap,
) {
    let branches = split_top_level_commas(selector)
        .iter()
        .map(|branch| branch.trim())
        .collect::<Vec<_>>()
        .join(", ");
    let subject = |nested: &Option<String>| match nested {
        Some(inner) => compose_selectors(&branches, inner),
        None => selector.to_string(),
    };
    let mut placed: Vec<(String, Option<&AuthoredOrigin>)> = Vec::new();
    if !resolved.declarations.is_empty() {
        placed.push((global_rule(selector, &resolved.declarations, 0), None));
    }
    for (nested, declarations, suppliers) in &resolved.pseudo_selectors {
        for (part, origin) in crate::css::supplied_parts(declarations, suppliers) {
            if !part.is_empty() {
                placed.push((global_rule(&subject(&Some(nested.clone())), &part, 0), origin));
            }
        }
    }
    let width = |bp: &str| breakpoints.breakpoints.get(bp).copied().unwrap_or(0);
    let mut by_width: Vec<&ConditionedGroup> = resolved
        .conditioned
        .iter()
        .filter(|g| matches!(g.conditions.as_slice(), [Condition::Breakpoint(_)]))
        .collect();
    by_width.sort_by_key(|g| match g.conditions.as_slice() {
        [Condition::Breakpoint(bp)] => (g.selector.is_some(), width(bp)),
        _ => (false, 0),
    });
    for group in by_width {
        let [Condition::Breakpoint(bp)] = group.conditions.as_slice() else {
            continue;
        };
        let Some(query) = breakpoints.media_query(bp) else {
            continue;
        };
        if group.selector.is_none() {
            if !group.declarations.is_empty() {
                placed.push((global_conditioned_rule(&[query], selector, &group.declarations), None));
            }
            continue;
        }
        for (part, origin) in crate::css::supplied_parts(&group.declarations, &group.suppliers) {
            if !part.is_empty() {
                placed.push((global_conditioned_rule(std::slice::from_ref(&query), &subject(&group.selector), &part), origin));
            }
        }
    }
    let scope_subject =
        if split_top_level_commas(selector).len() > 1 { format!(":is({branches})") } else { branches.clone() };
    for group in resolved.conditioned_emission_order() {
        let preludes = condition_preludes(&group.conditions, &scope_subject, |bp| breakpoints.media_query(bp));
        let Some(preludes) = preludes.filter(|p| !p.is_empty()) else {
            continue;
        };
        let rule = if group.conditions.iter().any(Condition::is_scope) {
            group.selector.as_deref().map_or_else(|| SCOPE_ROOT.to_string(), |nested| compose_selectors(SCOPE_ROOT, nested))
        } else {
            subject(&group.selector)
        };
        for (part, origin) in crate::css::supplied_parts(&group.declarations, &group.suppliers) {
            if !part.is_empty() {
                placed.push((global_conditioned_rule(&preludes, &rule, &part), origin));
            }
        }
    }
    let origins: Vec<Option<&AuthoredOrigin>> = placed.iter().map(|(_, origin)| *origin).collect();
    for index in crate::css::authored_emission_order(&origins) {
        rules.push(std::mem::take(&mut placed[index].0));
    }
}

pub fn resolve_unlayered_global_blocks(blocks: &Value, ctx: &ResolveContext) -> String {
    resolve_global_blocks(blocks, ctx, true, &mut FontPreloads::new(None), &mut |_, _, _| {})
}

pub type AfterGlobalBlock<'a> = dyn FnMut(&str, Option<&str>, Option<&str>) + 'a;

pub(crate) struct GlobalBlock<'a> {
    pub styles: &'a Value,
    pub faces: Option<&'a Value>,
    pub unlayered: bool,
    pub source: Option<&'a str>,
    pub declared_by: Option<&'a str>,
}

impl<'a> GlobalBlock<'a> {
    pub fn of(block: &'a Value) -> Self {
        match block.as_object() {
            Some(obj)
                if obj.get("styles").map(|s| s.is_object()).unwrap_or(false)
                    && obj.keys().all(|k| {
                        k == "styles" || k == "fontFaces" || k == "unlayered" || k == "source" || k == "sourceExport"
                    }) =>
            {
                GlobalBlock {
                    styles: obj.get("styles").unwrap(),
                    faces: obj.get("fontFaces"),
                    unlayered: obj.get("unlayered") == Some(&Value::Bool(true)),
                    source: obj.get("source").and_then(Value::as_str),
                    declared_by: obj.get("sourceExport").and_then(Value::as_str),
                }
            }
            _ => GlobalBlock { styles: block, faces: None, unlayered: false, source: None, declared_by: None },
        }
    }
}

pub fn resolve_global_blocks(
    blocks: &Value,
    ctx: &ResolveContext,
    unlayered: bool,
    preloads: &mut FontPreloads,
    after_block: &mut AfterGlobalBlock<'_>,
) -> String {
    let block_map = match blocks.as_object() {
        Some(o) => o,
        None => return String::new(),
    };

    let mut parts: Vec<String> = Vec::new();
    for (name, block) in block_map {
        let GlobalBlock { styles, faces, unlayered: block_unlayered, source, declared_by } = GlobalBlock::of(block);
        if block_unlayered != unlayered {
            continue;
        }
        if let Some(faces) = faces {
            let css = render_font_faces(faces, ctx, preloads);
            if !css.is_empty() {
                parts.push(css);
            }
        }
        let css = resolve_global_block(styles, ctx);
        if !css.is_empty() {
            parts.push(css);
        }
        after_block(name, source, declared_by);
    }

    parts.join("\n\n")
}

const FONT_FACE_DESCRIPTORS: [(&str, &str); 11] = [
    ("style", "font-style"),
    ("weight", "font-weight"),
    ("stretch", "font-stretch"),
    ("display", "font-display"),
    ("unicodeRange", "unicode-range"),
    ("sizeAdjust", "size-adjust"),
    ("ascentOverride", "ascent-override"),
    ("descentOverride", "descent-override"),
    ("lineGapOverride", "line-gap-override"),
    ("fontFeatureSettings", "font-feature-settings"),
    ("fontVariationSettings", "font-variation-settings"),
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FontPreload {
    pub href: String,
    #[serde(rename = "type", skip_serializing_if = "Option::is_none")]
    pub mime: Option<&'static str>,
    pub faces: Vec<PreloadedFace>,
    pub names: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fetchpriority: Option<FetchPriority>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FetchPriority {
    Low,
    Auto,
    High,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreloadedFace {
    pub family: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub weight: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub style: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unicode_range: Option<String>,
}

const UNLOADED_FONT_FORMATS: [&str; 3] = ["embedded-opentype", "eot", "svg"];

pub struct FontPreloads {
    selection: Option<Vec<Selection>>,
    pub list: Vec<FontPreload>,
}

struct Selection {
    written: String,
    invalid: Option<String>,
    family: String,
    weight: Option<f64>,
    style: Option<String>,
    unicode_range: Option<Vec<(u32, u32)>>,
    fetchpriority: Option<FetchPriority>,
    matched: bool,
}

impl Selection {
    fn found_match(&mut self) {
        self.matched = true;
    }

    fn of(entry: &Value) -> Self {
        let written = match entry {
            Value::String(family) => format!("'{family}'"),
            other => other.to_string(),
        };
        let mut selection = Selection {
            written,
            invalid: None,
            family: String::new(),
            weight: None,
            style: None,
            unicode_range: None,
            fetchpriority: None,
            matched: false,
        };
        match entry {
            Value::String(family) => selection.family = family.clone(),
            Value::Object(fields) => {
                match fields.get("family").and_then(Value::as_str) {
                    Some(family) => selection.family = family.to_string(),
                    None => selection.invalid = Some("it names no `family` string".into()),
                }
                match fields.get("weight") {
                    None => {}
                    Some(weight) => match weight.as_f64().and_then(in_weight_range).or_else(|| weight.as_str().and_then(one_weight)) {
                        Some(weight) => selection.weight = Some(weight),
                        None => {
                            selection.invalid = Some(format!(
                                "its `weight` {weight} is not one weight (a number from 1 to 1000, `normal` or \
                                 `bold`); a range selects nothing more, since one weight already selects every face \
                                 whose declared range contains it"
                            ))
                        }
                    },
                }
                selection.style = match fields.get("style") {
                    None => Some("normal".into()),
                    Some(Value::String(style)) if FONT_STYLES.contains(&style.trim().to_ascii_lowercase().as_str()) => {
                        Some(style.trim().to_ascii_lowercase())
                    }
                    Some(style) => {
                        selection.invalid = Some(format!("its `style` {style} is not `normal`, `italic` or `oblique`"));
                        None
                    }
                };
                match fields.get("unicodeRange") {
                    None => {}
                    Some(range) => match range.as_str().and_then(unicode_ranges) {
                        Some(ranges) => selection.unicode_range = Some(ranges),
                        None => {
                            selection.invalid = Some(format!(
                                "its `unicodeRange` {range} is not a unicode-range (such as `U+0000-00FF`, \
                                 `U+0400-045F, U+0490-0491` or `U+4??`)"
                            ))
                        }
                    },
                }
                match fields.get("fetchpriority") {
                    None => {}
                    Some(priority) => match FetchPriority::deserialize(priority) {
                        Ok(priority) => selection.fetchpriority = Some(priority),
                        Err(_) => {
                            selection.invalid =
                                Some(format!("its `fetchpriority` {priority} is not `high`, `low` or `auto`"))
                        }
                    },
                }
            }
            other => {
                selection.invalid = Some(format!(
                    "it is {other}, not a family name or `{{ family, weight?, style?, unicodeRange?, fetchpriority? }}`"
                ))
            }
        }
        selection
    }

    fn selects(&self, face: &PreloadedFace) -> bool {
        if self.invalid.is_some() || !self.family.trim().eq_ignore_ascii_case(&face.family) {
            return false;
        }
        let (weight, style, unicode_range) =
            (face.weight.as_deref(), face.style.as_deref(), face.unicode_range.as_deref());
        let weight_fits = self.weight.is_none_or(|wanted| {
            let declared: Option<Vec<f64>> = weight.map_or(Some(vec![400.0]), |declared| {
                declared.split_ascii_whitespace().map(one_weight).collect()
            });
            match declared.as_deref() {
                Some([one]) => *one == wanted,
                Some([low, high]) => *low <= wanted && wanted <= *high,
                _ => false,
            }
        });
        let style_fits = self.style.as_deref().is_none_or(|wanted| {
            let declared = style.map_or("normal".to_string(), |style| style.trim().to_ascii_lowercase());
            declared.split_ascii_whitespace().next() == Some(wanted)
        });
        let range_fits = self.unicode_range.as_deref().is_none_or(|wanted| {
            unicode_range.is_none_or(|declared| unicode_ranges(declared).is_some_and(|declared| covers(&declared, wanted)))
        });
        weight_fits && style_fits && range_fits
    }
}

fn unicode_ranges(text: &str) -> Option<Vec<(u32, u32)>> {
    let hex = |text: &str| {
        ((1..=6).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_hexdigit()))
            .then(|| u32::from_str_radix(text, 16).ok())
            .flatten()
    };
    let mut uncommented = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(open) = rest.find("/*") {
        uncommented.push_str(&rest[..open]);
        uncommented.push(' ');
        rest = rest[open + 2..].find("*/").map_or("", |close| &rest[open + 2 + close + 2..]);
    }
    uncommented.push_str(rest);
    uncommented
        .split(',')
        .map(|part| {
            let part = part.trim();
            let digits = part.strip_prefix("U+").or_else(|| part.strip_prefix("u+"))?;
            let (start, end) = match digits.split_once('-') {
                Some((start, end)) => (hex(start)?, hex(end)?),
                None if digits.contains('?') => {
                    let fixed = digits.trim_end_matches('?');
                    let wild = digits.len() - fixed.len();
                    if digits.len() > 6 || fixed.contains('?') {
                        return None;
                    }
                    let base = if fixed.is_empty() { 0 } else { hex(fixed)? } << (4 * wild);
                    (base, base | ((1 << (4 * wild)) - 1))
                }
                None => {
                    let point = hex(digits)?;
                    (point, point)
                }
            };
            (start <= end && end <= 0x10FFFF).then_some((start, end))
        })
        .collect()
}

fn covers(declared: &[(u32, u32)], wanted: &[(u32, u32)]) -> bool {
    let mut merged = declared.to_vec();
    merged.sort_unstable();
    let mut spans: Vec<(u32, u32)> = Vec::new();
    for (start, end) in merged {
        match spans.last_mut() {
            Some(last) if start <= last.1.saturating_add(1) => last.1 = last.1.max(end),
            _ => spans.push((start, end)),
        }
    }
    wanted.iter().all(|&(start, end)| spans.iter().any(|&(low, high)| low <= start && end <= high))
}

const FONT_STYLES: [&str; 3] = ["normal", "italic", "oblique"];

fn one_weight(text: &str) -> Option<f64> {
    match text.trim().to_ascii_lowercase().as_str() {
        "normal" => Some(400.0),
        "bold" => Some(700.0),
        number => number.parse::<f64>().ok().and_then(in_weight_range),
    }
}

fn in_weight_range(weight: f64) -> Option<f64> {
    (weight.is_finite() && (1.0..=1000.0).contains(&weight)).then_some(weight)
}

impl FontPreloads {
    pub fn new(selection: Option<&[Value]>) -> Self {
        FontPreloads { selection: selection.map(|entries| entries.iter().map(Selection::of).collect()), list: Vec::new() }
    }

    fn selects(&mut self, face: &PreloadedFace) -> Option<(bool, Option<FetchPriority>)> {
        let entries = self.selection.as_mut()?;
        let (mut any, mut priority) = (false, None);
        for entry in entries.iter_mut().filter(|entry| entry.selects(face)) {
            entry.found_match();
            any = true;
            priority = priority.max(entry.fetchpriority);
        }
        Some((any, priority))
    }

    fn add(&mut self, source: FontPreload, name: &str, declared: PreloadedFace, priority: Option<FetchPriority>) {
        match self.list.iter_mut().find(|known| known.href == source.href) {
            Some(known) => {
                if !known.names.iter().any(|had| had == name) {
                    known.names.push(name.to_string());
                }
                if !known.faces.contains(&declared) {
                    known.faces.push(declared);
                }
                known.fetchpriority = known.fetchpriority.max(priority);
            }
            None => self.list.push(FontPreload {
                faces: vec![declared],
                names: vec![name.to_string()],
                fetchpriority: priority,
                ..source
            }),
        }
    }

    pub fn unused(&self) -> impl Iterator<Item = (&str, Option<&str>)> {
        self.selection
            .iter()
            .flatten()
            .filter(|entry| !entry.matched)
            .map(|entry| (entry.written.as_str(), entry.invalid.as_deref()))
    }
}

fn font_mime(format: &str) -> Option<&'static str> {
    let lower = format.trim().trim_matches(['"', '\'']).to_ascii_lowercase();
    let word = lower.split_ascii_whitespace().next()?;
    match word.strip_suffix("-variations").unwrap_or(word) {
        "woff2" => Some("font/woff2"),
        "woff" => Some("font/woff"),
        "truetype" | "ttf" => Some("font/ttf"),
        "opentype" | "otf" => Some("font/otf"),
        _ => None,
    }
}

fn preload_source(sources: &[&Value]) -> Result<FontPreload, String> {
    let urls: Vec<(&str, Option<&str>)> = sources
        .iter()
        .filter_map(|entry| Some((entry.get("url")?.as_str()?, entry.get("format").and_then(Value::as_str))))
        .collect();
    let extension_of = |url: &str| -> Option<String> {
        let path = url.split(['?', '#']).next().unwrap_or(url);
        let ext = path.rsplit_once('.')?.1;
        (!ext.contains('/')).then(|| ext.to_ascii_lowercase())
    };
    let format_of = |&(url, format): &(&str, Option<&str>)| -> Option<String> {
        format.map(str::to_ascii_lowercase).or_else(|| extension_of(url))
    };
    if urls.is_empty() {
        return Err("it has no `url` source to preload".into());
    }
    let chosen = urls
        .iter()
        .find(|source| !format_of(source).is_some_and(|format| UNLOADED_FONT_FORMATS.contains(&format.as_str())))
        .ok_or("it has no `url` source in a format browsers load")?;
    let url = chosen.0;
    let lower = url.to_ascii_lowercase();
    if !(url.starts_with(crate::eval::ASSET_PLACEHOLDER_PREFIX)
        || url.starts_with('/')
        || lower.starts_with("https://")
        || lower.starts_with("http://"))
    {
        return Err(format!(
            "its source `{url}` is neither an asset() file nor a root-relative or absolute URL, and a host \
             moves a URL relative to the stylesheet"
        ));
    }
    let mime = chosen
        .1
        .and_then(font_mime)
        .or_else(|| extension_of(url).as_deref().and_then(font_mime));
    Ok(FontPreload { href: url.to_string(), mime, faces: Vec::new(), names: Vec::new(), fetchpriority: None })
}

fn render_font_faces(faces: &Value, ctx: &ResolveContext, preloads: &mut FontPreloads) -> String {
    let list = match faces.as_array() {
        Some(l) => l,
        None => return String::new(),
    };
    let mut blocks: Vec<String> = Vec::new();
    for (index, face) in list.iter().enumerate() {
        let obj = face.as_object();
        let family = obj.and_then(|obj| obj.get("family")).and_then(Value::as_str);
        let name = family.map_or_else(|| format!("#{}", index + 1), |family| format!("'{family}'"));
        let drop = |part: Option<String>, reason: String| {
            record_dropped_key_at(ctx, &[], DroppedStyleKey::FontFace { face: name.clone(), part, reason });
        };
        let preload_dropped = |reason: String| {
            record_dropped_key_at(ctx, &[], DroppedStyleKey::FontFacePreload { face: name.clone(), reason });
        };
        let Some(obj) = obj else {
            drop(None, format!("it is {face}, not an object"));
            continue;
        };
        let (sources, kept): (Vec<String>, Vec<&Value>) = obj
            .get("src")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .enumerate()
            .filter_map(|(at, entry)| {
                font_face_source(entry)
                    .map(|source| (source, entry))
                    .map_err(|reason| drop(Some(format!("source {}", at + 1)), reason))
                    .ok()
            })
            .unzip();
        let Some(family) = family else {
            drop(None, "it has no `family`".into());
            continue;
        };
        if sources.is_empty() {
            drop(None, "it has no source in `src`".into());
            continue;
        }
        let resolved = resolve_token_aliases(family, ctx.theme, ctx.variable_map, ctx.contextual_vars);
        let bare = resolved.trim().trim_matches(|c| c == '"' || c == '\'');
        let family = match family_name(&resolved) {
            Ok(printed) => {
                if starts_with_generic(bare) {
                    let warning = DroppedStyleKey::FontFaceGenericFirstWord { face: name.clone(), family: printed.clone() };
                    record_dropped_key_at(ctx, &[], warning);
                }
                printed
            }
            Err(what) => {
                drop(None, format!("its `family` {family:?} resolves to `{resolved}`, {what}, and a face declares one family name: use a token or literal that names one font"));
                continue;
            }
        };
        let mut decls = vec![format!("font-family: {family};"), format!("src: {};", sources.join(", "))];
        for (key, descriptor) in FONT_FACE_DESCRIPTORS {
            match obj.get(key) {
                Some(Value::String(value)) => decls.push(format!("{descriptor}: {value};")),
                Some(other) => drop(Some(format!("`{key}`")), format!("its value {other} is not a string")),
                None => {}
            }
        }
        let descriptor = |key: &str| obj.get(key).and_then(Value::as_str).map(str::to_string);
        let declared = PreloadedFace {
            family: family_identity(&resolved),
            weight: descriptor("weight"),
            style: descriptor("style"),
            unicode_range: descriptor("unicodeRange"),
        };
        let (asked, priority) = preloads.selects(&declared).unwrap_or_else(|| match obj.get("preload") {
            None | Some(Value::Bool(false)) => (false, None),
            Some(Value::Bool(true)) => (true, None),
            Some(other) => {
                preload_dropped(format!("its `preload` {other} is not a boolean"));
                (false, None)
            }
        });
        if asked {
            match preload_source(&kept) {
                Ok(preload) => preloads.add(preload, &name, declared, priority),
                Err(reason) => preload_dropped(reason),
            }
        }
        blocks.push(format!("@font-face {{ {} }}", decls.join(" ")));
    }
    blocks.join("\n")
}

fn font_face_source(entry: &Value) -> Result<String, String> {
    let url = match (entry.get("local").and_then(Value::as_str), entry.get("url").and_then(Value::as_str)) {
        (Some(name), None) => return Ok(format!("local({})", font_name(name))),
        (None, Some(url)) => url,
        (Some(_), Some(_)) => return Err(format!("{entry} names both a `local` font and a `url`")),
        (None, None) => return Err(format!("{entry} names neither a `local` font nor a `url`")),
    };
    let mut source = vec![format!("url({})", css_string(url))];
    if let Some(format) = entry.get("format").and_then(Value::as_str) {
        source.push(format!("format({})", css_string(format)));
    }
    if let Some(tech) = entry.get("tech").and_then(Value::as_str) {
        let keywords: Vec<&str> = tech.split(',').map(str::trim).collect();
        if !keywords.iter().all(|keyword| crate::css_tokens::is_plain_identifier(keyword)) {
            return Err(format!("its `tech` {tech:?} is not a list of identifiers"));
        }
        source.push(format!("tech({})", keywords.join(", ")));
    }
    Ok(source.join(" "))
}

const CSS_WIDE_KEYWORDS: [&str; 6] = ["inherit", "initial", "unset", "revert", "revert-layer", "default"];
const GENERIC_FAMILIES: [&str; 13] = [
    "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace",
    "ui-rounded", "emoji", "math", "fangsong",
];

fn font_name(name: &str) -> String {
    let words: Vec<Cow<'_, str>> = name.split_whitespace().map(crate::css_tokens::decoded_identifier).collect();
    let name = words.join(" ");
    let bare = |word: &Cow<'_, str>| {
        let lower = word.to_ascii_lowercase();
        crate::css_tokens::is_plain_identifier(word)
            && !CSS_WIDE_KEYWORDS.contains(&lower.as_str())
            && !GENERIC_FAMILIES.contains(&lower.as_str())
    };
    if !words.is_empty() && words.iter().all(bare) { name } else { css_string(&name) }
}

fn starts_with_generic(family: &str) -> bool {
    let mut words = family.split_whitespace();
    let first = words.next().map(|word| crate::css_tokens::decoded_identifier(word).to_ascii_lowercase());
    words.next().is_some() && first.is_some_and(|first| GENERIC_FAMILIES.contains(&first.as_str()))
}

fn family_name(family: &str) -> Result<String, &'static str> {
    use crate::css_tokens::Kind;
    let family = family.trim();
    let tokens = crate::css_tokens::tokenize(family);
    if tokens.iter().any(|token| token.kind == Kind::Function && token.value.eq_ignore_ascii_case("var")) {
        return Err("which reads a custom property, and none applies inside `@font-face`");
    }
    if split_top_level_commas(family).len() > 1 {
        return Err("a list of families");
    }
    let mut significant = tokens.iter().filter(|token| token.kind != Kind::Whitespace);
    if let (Some(only), None) = (significant.next(), significant.next()) {
        if only.kind == Kind::String {
            return Ok(family.to_string());
        }
    }
    Ok(font_name(family))
}

fn family_identity(family: &str) -> String {
    use crate::css_tokens::Kind;
    let family = family.trim();
    let tokens = crate::css_tokens::tokenize(family);
    let mut significant = tokens.iter().filter(|token| token.kind != Kind::Whitespace);
    if let (Some(only), None) = (significant.next(), significant.next()) {
        if only.kind == Kind::String {
            let quoted = &family[only.start..only.end];
            let quote = &quoted[..1];
            let text = quoted[1..].strip_suffix(quote).unwrap_or(&quoted[1..]);
            return crate::css_tokens::decoded_identifier(text).into_owned();
        }
    }
    family.split_whitespace().map(crate::css_tokens::decoded_identifier).collect::<Vec<_>>().join(" ")
}

fn css_string(text: &str) -> String {
    use std::fmt::Write;
    let mut quoted = String::with_capacity(text.len() + 2);
    quoted.push('\'');
    for c in text.chars() {
        match c {
            '\\' | '\'' => {
                quoted.push('\\');
                quoted.push(c);
            }
            c if c.is_ascii_control() => write!(quoted, "\\{:x} ", c as u32).unwrap(),
            _ => quoted.push(c),
        }
    }
    quoted.push('\'');
    quoted
}

pub fn resolve_keyframes_block(block: &Value, ctx: &ResolveContext) -> String {
    let ctx = &ResolveContext { numbers_take_px: true, ..*ctx };
    let obj = match block.as_object() {
        Some(o) => o,
        None => return String::new(),
    };

    let name = match obj.get("name").and_then(|v| v.as_str()) {
        Some(n) => n,
        None => return String::new(),
    };

    let frames = match obj.get("frames").and_then(|v| v.as_object()) {
        Some(f) => f,
        None => return String::new(),
    };

    let selector = format!("@keyframes {name}");
    let mut rendered_frames: Vec<String> = Vec::new();
    for (pct, frame_styles) in frames {
        let Some(frame_obj) = frame_styles.as_object() else {
            record_non_block(ctx, std::slice::from_ref(&selector), pct, frame_styles);
            continue;
        };
        let decls = resolve_flat_styles(frame_obj, ctx, Some(&[selector.clone(), pct.clone()]));
        if !decls.is_empty() {
            let decl_str: String = decls
                .iter()
                .map(|d| format!("    {}: {};", d.property, d.value))
                .collect::<Vec<_>>()
                .join("\n");
            rendered_frames.push(format!("  {} {{\n{}\n  }}", pct, decl_str));
        }
    }

    if rendered_frames.is_empty() {
        return String::new();
    }

    format!("@keyframes {} {{\n{}\n}}", name, rendered_frames.join("\n"))
}

pub fn resolve_position_try_block(block: &Value, ctx: &ResolveContext) -> String {
    let ctx = &ResolveContext { numbers_take_px: true, ..*ctx };
    let (Some(name), Some(descriptors)) =
        (block.get("name").and_then(Value::as_str), block.get("descriptors").and_then(Value::as_object))
    else {
        return String::new();
    };
    let selector = format!("@position-try {name}");
    let declarations = resolve_flat_styles(descriptors, ctx, Some(std::slice::from_ref(&selector)));
    if declarations.is_empty() {
        return String::new();
    }
    global_rule(&selector, &declarations, 0)
}

const VIEW_TRANSITION_SLOTS: [(&str, &str); 4] = [
    ("group", "view-transition-group"),
    ("imagePair", "view-transition-image-pair"),
    ("old", "view-transition-old"),
    ("new", "view-transition-new"),
];

pub fn resolve_view_transition_block(block: &Value, ctx: &ResolveContext) -> String {
    let (Some(name), Some(slots)) =
        (block.get("name").and_then(Value::as_str), block.get("slots").and_then(Value::as_object))
    else {
        return String::new();
    };
    let selectors: Map<String, Value> = VIEW_TRANSITION_SLOTS
        .iter()
        .filter_map(|(slot, pseudo)| Some((format!("::{pseudo}(*.{name})"), slots.get(*slot)?.clone())))
        .collect();
    resolve_global_block(&Value::Object(selectors), ctx)
}

pub type BlockResolver = fn(&Value, &ResolveContext) -> String;

pub fn resolve_registered_blocks(
    blocks: &Value,
    ctx: &ResolveContext,
    resolve: BlockResolver,
    after_block: &mut dyn FnMut(&str),
) -> String {
    let collections = blocks.as_object().into_iter().flat_map(|collections| collections.values());
    let mut parts: Vec<String> = Vec::new();
    for block in collections.filter_map(Value::as_object).flat_map(|collection| collection.values()) {
        let css = resolve(block, ctx);
        if !css.is_empty() {
            parts.push(css);
        }
        if let Some(name) = block.get("name").and_then(Value::as_str) {
            after_block(name);
        }
    }
    parts.join("\n\n")
}
