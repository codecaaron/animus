//! Theme and scale resolution: evaluated style values and the flat theme
//! produce CSS declarations, shorthand tiers ordered before longhands.

use std::borrow::Cow;
use std::cell::RefCell;

use rustc_hash::{FxHashMap, FxHashSet};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::css_tokens::{decoded_identifier, important_priority, tokenize, variable_reads, ImportantSpelling};
use crate::evaluator::{Admission, EvalError, TransformEvaluator};

// Not registered in propConfig, but typed against the `colors` scale in TS:
// their string values resolve through that scale at every position.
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

/// The CSS properties a style-object entry sets: a registered prop's, or the
/// property a raw key names; none for a selector or condition key.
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

/// The conditions an entry's value sets: its breakpoint keys when it is an
/// object of them, else the base (`_`).
fn entry_conditions<'a>(value: &'a Value, ctx: &ResolveContext) -> FxHashSet<&'a str> {
    match value.as_object() {
        Some(obj) if !obj.is_empty() && obj.keys().all(|key| key == "_" || ctx.breakpoint_keys.contains(key)) => {
            obj.keys().map(String::as_str).collect()
        }
        _ => FxHashSet::from_iter(["_"]),
    }
}

/// Reports two keys of one block, in cascade order, that set one CSS
/// property at one condition when the result is surprising: one key sets
/// exactly what the other does, so it has no effect, or a longhand is
/// written before the shorthand that covers it, which plain CSS would let
/// reset it. A shorthand followed by its longhand is the override idiom:
/// both contribute as CSS order says, and nothing is reported.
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
    // Only writes that reset a property in common share one: each write's
    // later partners among those, in the order a pass over every pair
    // meets them.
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
            // Named by the narrower key's own property where it can be.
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

/// A style object's entries in cascade order: by tier, except that an entry
/// moves ahead of every entry whose properties it strictly contains,
/// whatever their tiers, so a longhand always beats its shorthand. Entries
/// keep their relative order otherwise; selectors and conditions never move
/// past each other.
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
        // Strict containment is acyclic, so some entry is always free.
        let free = pending.iter().position(|&entry| !pending.iter().any(|&other| broader(other, entry))).unwrap_or(0);
        order.push(pending.remove(free));
    }
    drop(resets);
    CascadeEntries {
        entries: order.iter().map(|&at| entries[at]).collect(),
        properties: order.iter().map(|&at| std::mem::take(&mut properties[at])).collect(),
    }
}

/// A style object's entries in cascade order ([`cascade_order`]), with the
/// CSS properties each writes ([`entry_properties`]), computed once.
struct CascadeEntries<'a> {
    entries: Vec<(&'a String, &'a Value)>,
    properties: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct PropConfig {
    /// Empty for a declaration prop, whose records name its properties.
    #[serde(default)]
    pub property: String,
    #[serde(default)]
    pub properties: Vec<String>,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub negative: bool,
    #[serde(default)]
    pub scale: Option<Value>,
    /// The bound transform's readable name, for diagnostics.
    #[serde(default)]
    pub transform: Option<String>,
    /// The registry key of the bound definition; `None` binds nothing.
    #[serde(default, rename = "transformId", skip_serializing_if = "Option::is_none")]
    pub transform_id: Option<String>,
    #[serde(default, rename = "currentVar")]
    pub current_var: Option<String>,
    /// The callback as an expression of the declaring chain's module: the
    /// captured inline function or reference, or for an inherited callback
    /// a read from the extended parent's runtime component.
    #[serde(default, rename = "transformFnSource")]
    pub transform_fn_source: Option<String>,
    /// The component callback the prop binds. Once its definition passes
    /// admission, extraction evaluates known values through it, while
    /// `transform_fn_source` still delivers the callback for the rest.
    #[serde(skip)]
    pub callback: Option<crate::transforms::CallbackBinding>,
    /// `Some(true)` limits values to the scale. Custom props default to it;
    /// a system config that predates the field keeps raw values.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub strict: Option<bool>,
    #[serde(flatten)]
    pub declaration: crate::declarations::DeclarationFields,
}

impl PropConfig {
    /// The bound records of a declaration prop; `None` for a value prop.
    pub fn declaration_binding(&self) -> Option<&crate::declarations::DeclarationBinding> {
        self.declaration.binding.as_deref()
    }

    /// The CSS properties the prop sets: its `properties`, or else its
    /// `property`.
    pub fn css_properties(&self) -> &[String] {
        if self.properties.is_empty() {
            std::slice::from_ref(&self.property)
        } else {
            &self.properties
        }
    }

    /// The properties a value of a value prop declares, as emitted, its
    /// current variable aside.
    pub fn emitted_properties(&self, contextual_vars: &ContextualVarsMap) -> Vec<String> {
        let emitted = |property: &String| {
            contextual_vars.emitted_property(&crate::css::css_property_name(property)).into_owned()
        };
        self.css_properties().iter().map(emitted).collect()
    }

    /// Whether every property the prop sets is a custom property.
    pub fn custom_only(&self) -> bool {
        self.css_properties().iter().all(|property| property.starts_with("--"))
    }

    /// Whether every property the prop sets, its `current_var` included, is
    /// a custom property registered with a numeric syntax, so a number needs
    /// no unit.
    pub fn declares_numeric(&self, numeric: &FxHashSet<String>) -> bool {
        self.css_properties().iter().chain(&self.current_var).all(|property| numeric.contains(property))
    }

    /// The bound definition's registry key and readable name.
    pub fn bound_definition(&self) -> Option<(&str, &str)> {
        Some((self.transform_id.as_deref()?, self.transform.as_deref()?))
    }

    /// Whether its static lookup keys keep the authored value's type: a
    /// callback, inline or configured, can tell `100` from `"100"`.
    pub fn keys_typed(&self) -> bool {
        self.transform_fn_source.is_some() || self.bound_definition().is_some()
    }
}

/// A configuration that predates identities keys each definition by its
/// readable name; bind its props to those keys.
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
            // Read as the raw key reads it, so a bare `@scope` scopes to `&`.
            "scope" | "starting-style" => condition_from_raw_key(&self.value).unwrap_or_else(|| Condition::Media(self.value.clone())),
            _ => Condition::Media(self.value.clone()),
        }
    }
}

pub type ConditionAliasesMap = FxHashMap<String, ConditionAliasEntry>;

/// An alias's condition, with declared contextual variables in a style query
/// given their final names.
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
        // No scope root: nested CSS would scope to the parent rule's element,
        // which is the rule's own subject here.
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

/// Whether `key`, raw or an alias, is `@scope` or `@starting-style`: an
/// at-rule whose block only wraps a style rule, so it has no place inside a
/// keyframe frame or a prop's value.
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

/// An authored value whose entries name nothing on a strict, populated scale;
/// the whole prop is omitted.
#[derive(Debug, Clone, PartialEq)]
pub struct StrictTokenMiss {
    pub prop: String,
    pub value: Value,
    /// Each rejected entry, with its breakpoint key when the value is responsive.
    pub rejected: Vec<(Option<String>, Value)>,
    /// The variant axis and option (`None` for its base) the value was
    /// resolved under, so an inherited declaration can be told apart.
    pub variant_origin: Option<(String, Option<String>)>,
}

pub type StrictTokenMissSink = RefCell<Vec<StrictTokenMiss>>;

/// A style-object key whose block no rule emits, so its styling is lost.
pub const UNRECOGNIZED_STYLE_KEY: &str = "animus.style.unrecognized-key";

/// A prop's value written as an object with a key that is neither `_` nor a
/// theme breakpoint, in a style block or at a render: no rule applies it.
pub const NON_BREAKPOINT_KEY: &str = "animus.style.non-breakpoint-key";

/// Two keys of one style block that set one CSS property at one condition.
pub const KEYS_SHARE_PROPERTY: &str = "animus.style.keys-share-property";

/// A style-object at-rule key other than `@media`, `@container`,
/// `@supports`, `@scope` and `@starting-style`, or at a global block's top
/// level other than these, `@keyframes` and `GLOBAL_DECLARATION_AT_RULES`,
/// whose block is not emitted.
pub const UNSUPPORTED_AT_RULE: &str = "animus.style.unsupported-at-rule";
/// A number on a prop that writes only custom properties and binds no
/// transform: a custom property has no unit context, so it stays unitless.
pub const UNITLESS_CUSTOM_PROPERTY: &str = "animus.props.unitless-custom-property";

/// A selector or at-rule key, raw or an alias, given a value that is not a
/// block of styles, so it emits nothing.
pub const NON_BLOCK_VALUE: &str = "animus.style.non-block-value";

/// A block nested under a global block's top-level at-rule selector, which
/// holds declarations only.
pub const AT_RULE_SELECTOR_NESTING: &str = "animus.style.at-rule-selector-nesting";

/// `@scope` or `@starting-style` where no rule can be wrapped: inside a
/// keyframe frame, or among a prop's values.
pub const AT_RULE_PLACEMENT: &str = "animus.style.at-rule-placement";

/// A typed font face, or a source or descriptor of one, that is left out:
/// one with no family or no source, a source that names neither a `local`
/// font nor a `url`, or a descriptor whose value is not a string.
pub const FONT_FACE_DROPPED: &str = "animus.style.font-face-dropped";

/// A typed font face emitted without the preload it asks for: `preload` is
/// not a boolean, or the face has no `url` source to preload.
pub const FONT_FACE_PRELOAD_DROPPED: &str = "animus.style.font-face-preload-dropped";

/// An entry of the host's `fontPreloads` option that no typed font face
/// matches, so nothing preloads for it.
pub const FONT_PRELOAD_UNMATCHED: &str = "animus.style.font-preload-unmatched";

/// An entry of the host's `fontPreloads` option that is neither a family name
/// nor `{ family, weight?, style? }` with one weight and one style.
pub const FONT_PRELOAD_INVALID: &str = "animus.style.font-preload-invalid";

/// A typed font face's family of several words that starts with a generic
/// family (`serif Pro`): Lightning CSS unquotes it, and browsers then drop
/// the face.
pub const FONT_FACE_GENERIC_FIRST_WORD: &str = "animus.style.font-face-generic-first-word";

/// A style-object key given an object that resolves to nothing.
#[derive(Debug, Clone, PartialEq)]
pub enum DroppedStyleKey {
    /// `_name` is neither a registered selector nor a condition alias.
    UnregisteredAlias(String),
    /// A registered prop given an object whose keys are not all breakpoints.
    NonResponsiveObject(NonBreakpointKeys),
    /// Any other key, such as an HTML element name written without `&`.
    UnrecognizedKey(String),
    /// An at-rule extraction does not support, with the block it holds.
    UnsupportedAtRule { key: String, block: Value },
    /// `@scope` or `@starting-style` placed where no rule can be wrapped
    /// (`within`: a keyframe frame, or a prop's value), with its block and
    /// what is not emitted for it (`lost`).
    AtRulePlacement { key: String, within: String, lost: String, block: Value },
    /// A typed font face whose `family` of several words starts with a
    /// generic family: emitted, but Lightning CSS unquotes it.
    FontFaceGenericFirstWord { face: String, family: String },
    /// The typed font face named `face`, or a part of it (`part`: a source
    /// or a descriptor), that is left out, and why.
    FontFace { face: String, part: Option<String>, reason: String },
    /// The typed font face named `face`, emitted without the preload it
    /// asks for, and why.
    FontFacePreload { face: String, reason: String },
    /// A prop that writes only the custom `properties` was given the number
    /// `value`, which no unit or transform establishes: it is written
    /// unitless.
    UnitlessCustomProperty { prop: String, value: Value, properties: Vec<String> },
    /// A selector or at-rule key, raw or an alias, given `value`, which is
    /// not a block of styles.
    NonBlockValue { key: String, value: Value },
    /// A block under `selector`, a global block's top-level at-rule
    /// selector, which holds declarations only.
    AtRuleSelectorNesting { selector: String, key: String, block: Value },
    /// Two keys of one block set `property` at one condition with a result
    /// worth knowing, and only `winner`, the later in cascade order, takes
    /// effect there.
    SharedProperty { overridden: String, winner: String, property: String, rule: CascadeRule },
}

/// A prop's object value with keys that are not breakpoints: each such key
/// with the kind of alias it is, if one (`unknown`), the theme's breakpoints
/// by width, and whether every key is a prop, so the object reads as a block
/// of styles.
#[derive(Debug, Clone, PartialEq)]
pub struct NonBreakpointKeys {
    pub prop: String,
    pub unknown: Vec<(String, Option<&'static str>)>,
    pub breakpoints: Vec<String>,
    pub styles: bool,
}

/// Why the later of two keys on one property follows the other.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum CascadeRule {
    /// Both keys set the same properties and rank alike: the later authored
    /// wins, and the other has no effect.
    AuthoredOrder,
    /// Both keys set the same properties, and a raw CSS property follows the
    /// system's props: the other has no effect.
    PropRank,
    /// A longhand written before its shorthand: plain CSS would let the
    /// shorthand reset it, but the longhand follows its shorthand.
    LonghandBeforeShorthand,
}

impl DroppedStyleKey {
    /// The key as written; for two keys, the one that takes effect.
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

/// A dropped key with the variant axis and option (`None` for its base) it
/// was resolved under, so an inherited declaration can be told apart, and
/// the keys of the objects that hold it within its block, outermost first,
/// where the resolver knows them.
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
    /// The custom properties the theme registers with a numeric syntax.
    pub numeric_properties: Option<&'a FxHashSet<String>>,
    /// A non-zero authored number takes `px` here: set for global blocks and
    /// keyframes, whose CSS the pipeline's unit fallback never reads. Unlike
    /// that fallback, zero and authored strings stay as written.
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
    /// `@scope (<start>) [to (<end>)]`; an `&` in the prelude stands for the
    /// rule's own subject, which emission substitutes.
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

/// A scoped rule's own element, the scope root, as nested CSS reads `&`
/// inside `@scope` (CSS Cascade 6 §3.5.3): with no specificity of its own.
pub(crate) const SCOPE_ROOT: &str = ":where(:scope)";

/// The preludes wrapping a rule whose own selector is `subject`, outermost
/// first; `None` when one cannot be written. Within a scope (CSS Cascade 6
/// §3.5), only the outermost scope's start says `&` for `subject`: a limit,
/// and a scope nested in another, say it for the enclosing scope root,
/// `:scope`.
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

/// `@scope (<start>) [to (<limit>)]` as (start, limit); a missing start is
/// `&`, the rule the scope is written in.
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

/// The text inside a leading `(…)`, and what follows it; quotes and nested
/// parentheses are skipped.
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

/// Where an authored selector or at-rule key placed a group: the
/// `resolve_styles` call that resolved it and, per nesting level, the key's
/// authored position in its object.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuthoredOrigin {
    pub block: usize,
    pub path: Vec<usize>,
}

/// The authored keys a group's declarations came from, each with the
/// properties it wrote last, in the order they first wrote. Provenance orders
/// emission; it never makes two groups' styles differ.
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

    /// `origin` wrote `declarations` last: each property moves to it.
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

    /// Applies `other`'s writes after this group's own.
    pub fn absorb(&mut self, other: &Suppliers, declarations: &[CssDeclaration]) {
        for (origin, properties) in &other.0 {
            let written: Vec<CssDeclaration> =
                declarations.iter().filter(|d| properties.contains(&d.property)).cloned().collect();
            self.record(Some(origin), &written);
        }
    }
}

/// A selector group: its selector, declarations and their suppliers.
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
    /// The authored keys from the block's root to this frame.
    keys: Vec<String>,
}

impl NestFrame {
    fn root(block: usize) -> Self {
        Self { block, ..Self::default() }
    }

    /// Whether no condition wraps this frame.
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
        // A scope's start takes in the selector the scope is written under,
        // and a start without `&` is relative to it, as nested CSS reads it.
        // Inside, nesting starts again from the scope root.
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

/// Each key's authored position in its object: the slot a selector or
/// at-rule key's rules keep, raw or an alias.
fn key_slots(obj: &Map<String, Value>) -> FxHashMap<&str, usize> {
    obj.keys().enumerate().map(|(index, key)| (key.as_str(), index)).collect()
}

/// Each `resolve_styles` call is one source block: only its own groups trade
/// emission slots.
static NEXT_SOURCE_BLOCK: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

#[derive(Debug, Clone, Default, PartialEq)]
pub struct ResolvedStyles {
    pub declarations: Vec<CssDeclaration>,
    /// Unconditioned selector groups live only here; a conditioned group with
    /// an empty stack would change class-hash coverage and byte-identity.
    pub pseudo_selectors: Vec<SelectorGroup>,
    pub conditioned: Vec<ConditionedGroup>,
}

impl ResolvedStyles {
    /// Every declaration, in each group.
    pub fn all_declarations(&self) -> impl Iterator<Item = &CssDeclaration> {
        self.declarations
            .iter()
            .chain(self.pseudo_selectors.iter().flat_map(|(_, decls, _)| decls))
            .chain(self.conditioned.iter().flat_map(|group| &group.declarations))
    }

    /// Keeps, in each group, the declarations `keep` admits.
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

    pub fn breakpoint_selector_groups(
        &self,
    ) -> impl Iterator<Item = (&String, &String, &Vec<CssDeclaration>)> {
        self.conditioned.iter().filter_map(|g| match (g.conditions.as_slice(), &g.selector) {
            ([Condition::Breakpoint(bp)], Some(sel)) => Some((bp, sel, &g.declarations)),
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

        // Before selectors: an at-rule's prelude can hold `&`, as `@scope (&)`.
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

    // This block's own declarations must precede its children's groups, or
    // the breakpoint override is cascade-dead at equal specificity.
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
            // A block nested here that names the same selector, such as
            // `'&': { … }`, follows this block's own rule, so a property it
            // already wrote keeps its value.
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

/// Records a key dropped from the object that `path`, the keys from its
/// block's root, leads to.
fn record_dropped_key_at(ctx: &ResolveContext, path: &[String], dropped: DroppedStyleKey) {
    if let Some(sink) = ctx.dropped_keys {
        sink.borrow_mut().push(DroppedKey { dropped, variant_origin: None, path: path.to_vec() });
    }
}

/// Records, once per key, a number that `key`'s prop writes unitless.
fn record_unitless_number(key: &str, value: &Value, ctx: &ResolveContext) {
    let Some(prop) = ctx.config.get(key) else { return };
    if let Some(number) = unitless_custom_number(key, prop, value, ctx) {
        let properties = prop.css_properties().to_vec();
        record_dropped_key(ctx, DroppedStyleKey::UnitlessCustomProperty { prop: key.to_string(), value: number, properties });
    }
}

/// The first number of `value`, or of its breakpoints, that a prop writing
/// only custom properties, with no transform and not all registered with a
/// numeric syntax, emits as written: no unit context applies, so it stays
/// unitless. Zero is a length without a unit,
/// and a key of the prop's scale writes that key's value, whatever it is.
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

/// Whether a key's value writes styles: `null` and `false` write none on
/// purpose, as `condition && { … }` does when the condition is false.
fn writes_styles(value: &Value) -> bool {
    !matches!(value, Value::Null | Value::Bool(false))
}

/// A key that needs a block of styles, given a value that writes styles but
/// is not a block, emits nothing and is reported.
fn record_non_block(ctx: &ResolveContext, path: &[String], key: &str, value: &Value) {
    if writes_styles(value) {
        record_dropped_key_at(ctx, path, DroppedStyleKey::NonBlockValue { key: key.to_string(), value: value.clone() });
    }
}

/// One non-responsive entry's declarations. An object value that yields
/// none, and failed no transform (which reports itself), is a dropped key.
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
        // A prop's empty object writes nothing, so it loses nothing.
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

/// The keys of `entries`, a prop's object value, that are not breakpoints.
/// Written in a style block (`block`), an object whose every key is a prop
/// or a CSS property reads as a block of styles.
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

/// `declarations` without the properties a block nested under `origin`
/// already wrote to `selector`'s group.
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

/// Merges a group another resolution produced, keeping who wrote each
/// declaration.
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

/// The declarations of a block that holds declarations only. Under a global
/// block's top-level at-rule selector, `nesting_under` holds the keys from
/// that selector to `obj`, and each nested block is reported, since it emits
/// nothing.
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

/// A block under a global block's top-level at-rule selector, the first of
/// `path`, that emitted nothing, and failed no transform (which reports
/// itself).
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

/// A `@font-face` block's declarations: each key names a descriptor, never a
/// system prop, so no prop's scale, strictness or transform applies and the
/// keys keep their authored order. Token references resolve as on any key
/// that names no prop. A nested block is reported under `selector`.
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

/// Whether a prop with `current_var` also writes `value` to it: a value that
/// reads the variable, directly or inside another `var()`'s fallback, leaves
/// it alone, since writing it would make the variable cyclic wherever that
/// read is used. A read is a function token whose decoded name is `var` in
/// any case, with the decoded variable name as its first argument; comments,
/// quoted strings and `url()` read nothing. The runtime resolver keeps an
/// identical predicate.
pub fn writes_current_var(value: &str, current_var: &str) -> bool {
    if !value.contains('(') {
        return true;
    }
    let destination = decoded_identifier(current_var);
    let tokens = tokenize(value);
    let reads_destination = variable_reads(&tokens).any(|name| name == destination);
    !reads_destination
}

/// The value a prop's properties read: a trailing `!` is `!important`, so
/// `'hidden!'` reads as `'hidden !important'` everywhere the long form does.
/// A value only custom properties read is never rewritten.
fn with_priority<'v>(value: &'v Value, custom_only: bool) -> Cow<'v, Value> {
    match value {
        Value::String(text) if !custom_only => match important_priority(text) {
            Some((ImportantSpelling::Shorthand, end)) => Cow::Owned(Value::String(format!("{} !important", &text[..end]))),
            _ => Cow::Borrowed(value),
        },
        _ => Cow::Borrowed(value),
    }
}

/// A [`with_priority`] value's `!important` apart from the value it applies
/// to: the bare value, and the priority as written. A shorthand left as
/// written is no priority.
fn split_priority(value: &Value) -> Option<(Value, &str)> {
    let Value::String(text) = value else {
        return None;
    };
    match important_priority(text)? {
        (ImportantSpelling::Important, end) => Some((Value::String(text[..end].to_string()), &text[end..])),
        (ImportantSpelling::Shorthand, _) => None,
    }
}

/// The value a prop's lookups read: its priority belongs to the declaration.
fn without_priority(value: &Value, custom_only: bool) -> Cow<'_, Value> {
    let value = with_priority(value, custom_only);
    let bare = split_priority(&value).map(|(bare, _)| bare);
    bare.map_or(value, Cow::Owned)
}

/// A prop's declarations under `ctx`; it reports only through `ctx`'s sinks.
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

/// Whether a value is an object of styles: a `firstThatWorks(…)` value is
/// an object that holds a single value's members instead.
fn is_style_block(value: &Value) -> bool {
    value.is_object() && first_that_works_members(value).is_none()
}

/// The members of a `firstThatWorks(…)` value, preferred first.
pub(crate) fn first_that_works_members(value: &Value) -> Option<&Vec<Value>> {
    let entries = value.as_object().filter(|entries| entries.len() == 1)?;
    entries.get(crate::eval::FIRST_THAT_WORKS)?.as_array()
}

/// Each member resolves as the prop's value would, a strict token miss
/// omitted and reported; each property then declares its values in reverse,
/// so the last one a browser supports, the most preferred, wins.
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

/// Values preferred first, with the first run of bare `var(--…)` values
/// folded into one, falling back through the run to the value after it:
/// `var(--a)`, `var(--b)`, `red` is `var(--a, var(--b, red))`. A variable
/// that is not set makes its declaration invalid at computed-value time, not
/// an earlier one apply, so the run cannot be separate declarations. Values
/// after the folded one never apply and are dropped.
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

/// The custom property a value names, as written, when it is exactly one
/// `var()` of it with no fallback: the function name in any case, as CSS
/// reads it, and whitespace and comments around the name ignored.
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

/// A bare number `authored` resolved to unchanged takes `px` where `ctx`
/// asks for it, unless its property is unitless or custom; zero stays bare.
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
    // The bare value resolves through the prop's tokens, strictness and
    // transform, and each declaration it makes carries the priority. A
    // declaration prop's records are looked up as written.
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
                // Authored text is renamed before any token substitution, so
                // a token's own final name is never renamed again.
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
    // Only the authored value is renamed: a scale token or transform result
    // passes through as resolved.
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

/// The CSS a resolved value becomes: token aliases resolve, and a result
/// equal to the authored value may name a contextual variable of the prop's
/// scale.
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

/// The CSS a contextual variable token resolves to.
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
    // A CSS-wide keyword is a cascade instruction, not a value: no transform
    // sees it. A scale key spelled like one resolved above, as a token.
    if resolved.is_none() && is_css_wide_keyword(value) {
        return value_to_css_string(value);
    }

    // A name bound to no definition was reported at its declaration; a
    // component callback binds its definition once admitted.
    let binding = config.bound_definition().or_else(|| {
        let definition = &config.callback.as_ref()?.definition;
        match evaluator?.admission(&definition.key) {
            Admission::Admitted => Some((definition.key.as_str(), definition.name.as_str())),
            // A callback admission could not compile applies at runtime.
            Admission::RuntimeOnly(_) => None,
            // Never evaluated through a registry changed after definitions
            // exist (spec §7.4 D10).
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
    // As at runtime, the bound transform takes every value that reaches it:
    // a scale's token, or a value missing a non-strict scale.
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
                // A throw, or a decline where no runtime slot exists (the
                // usage gate keeps JSX declines away), is reported and
                // applies the raw value.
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

/// Authored keys win; only an admitted negative falls back to its positive
/// counterpart, returned with `true` so the caller negates it.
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

/// Whether `value` is one of the CSS-wide keywords, which no transform sees.
fn is_css_wide_keyword(value: &Value) -> bool {
    value.as_str().is_some_and(|text| crate::css::CSS_WIDE_KEYWORDS.contains(&text))
}

/// Whether every entry of `value` is a CSS-wide keyword no scale key
/// resolves, so no transform sees any of it.
pub(crate) fn skips_transforms(config: &PropConfig, value: &Value, ctx: &ResolveContext) -> bool {
    let skips = |entry: &Value| is_css_wide_keyword(entry) && lookup_scale_token(entry, config, ctx.theme).is_none();
    match value.as_object() {
        Some(entries) if is_responsive_value(value, ctx.breakpoint_keys) => entries.values().all(skips),
        _ => skips(value),
    }
}

/// Whether extraction can resolve every entry of `value` through the prop's
/// admitted callback with the meaning the runtime gives it; otherwise the
/// whole value stays on the runtime path. An isolated evaluation can exhaust
/// its budget or read the host, and extraction or its CSS post-processing
/// can rewrite a string result the runtime applies verbatim, such as a bare
/// number or token syntax the callback produced. A token reference written
/// in the value resolves as it does in a style object. A throw or an invalid
/// result keeps its build-time policy.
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

/// Whether `value`, or an entry of a responsive one, writes a token reference.
pub(crate) fn writes_token_reference(value: &Value) -> bool {
    match value {
        Value::String(text) => text.contains('{'),
        Value::Object(entries) => entries.values().any(writes_token_reference),
        _ => false,
    }
}

/// [`extracts_callback_value`] for a value whose lookup the runtime makes:
/// a prop bound to an admitted configured definition follows the runtime's
/// result; any other value extracts as before.
pub(crate) fn extracts_configured_value(config: &PropConfig, value: &Value, ctx: &ResolveContext) -> bool {
    match (config.bound_definition(), ctx.transform_evaluator) {
        (Some((key, name)), Some(evaluator)) if evaluator.is_admitted(key) => {
            extracts_callback_value(config, key, name, value, ctx)
        }
        _ => true,
    }
}

/// Records a strict-scale miss; a miss omits every entry of the prop, so no
/// breakpoint keeps a partial contribution.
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

/// The miss `value` makes on `prop_name`'s strict, populated scale, if any.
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

/// The runtime rejects a value only where extraction would omit it.
pub fn is_strict_scale(config: &PropConfig, theme: &FlatTheme) -> bool {
    config.strict == Some(true) && scale_is_populated(config, theme)
}

/// The entries of `value` that a strict, populated scale rejects; empty when
/// the prop admits the whole value or keeps raw values.
fn strict_token_misses(
    config: &PropConfig,
    value: &Value,
    ctx: &ResolveContext,
) -> Vec<(Option<String>, Value)> {
    // A `firstThatWorks(…)` value's members are judged one by one where it
    // resolves; a missed member drops alone.
    if first_that_works_members(value).is_some() {
        return vec![];
    }
    // A declaration prop is strict by nature: only its scale's keys apply.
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

/// An empty or absent scale admits raw values whatever its strictness.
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

/// A contextual variable declared on the prop's named scale is one of its tokens.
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

/// Values a strict prop's public type admits beside its tokens: zero on a
/// property whose value is a single length, the CSS-wide and per-property
/// keywords of `css_keywords.json`, container units, token references, and
/// the lengths size properties take. Must stay in step with the runtime
/// resolver's rule.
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

/// Generated from the public strict types and checked against
/// those types by `packages/extract/scripts/css-keywords.ts`.
fn css_keyword_table() -> &'static CssKeywords {
    static TABLE: std::sync::OnceLock<CssKeywords> = std::sync::OnceLock::new();
    TABLE.get_or_init(|| {
        serde_json::from_str(include_str!("css_keywords.json"))
            .expect("css_keywords.json is generated valid JSON")
    })
}

/// Whether `key` names a CSS property the public types know.
pub(crate) fn is_css_property(key: &str) -> bool {
    css_keyword_table().property_names.contains(key)
}

/// The CSS-wide keywords followed by `property`'s own keywords.
pub fn css_keywords(property: &str) -> impl Iterator<Item = &'static str> {
    let table = css_keyword_table();
    table
        .globals
        .iter()
        .chain(table.properties.get(property).into_iter().flatten())
        .map(String::as_str)
}

/// A CSS `<number>`, exponent included, followed by one of `units`.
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
        // Keyed as the runtime keys an array scale's entries, so `"8"` and `8`
        // agree on both paths.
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

/// Brace spans surviving resolution are unresolved token aliases: the resolver
/// passes them through verbatim and resolved values never contain braces.
pub fn unresolved_alias_spans(value: &str) -> Vec<String> {
    if !value.contains('{') {
        return Vec::new();
    }
    let mut spans = Vec::new();
    let bytes = value.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        // '{' and '}' are ASCII; UTF-8 continuation bytes can't collide.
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

/// The token path a brace alias's content names: `colors.primary/40`
/// names `colors.primary`.
fn alias_token_path(content: &str) -> String {
    dot_path_to_flat_key(content.split_once('/').map_or(content, |(path, _)| path))
}

/// The theme tokens a literal's aliases expand through: those no variable
/// stands for whose own literal holds aliases.
fn expanded_tokens(literal: &str, theme: &FlatTheme, variable_map: &VariableMap) -> Vec<String> {
    unresolved_alias_spans(literal)
        .iter()
        .map(|span| alias_token_path(&span[1..span.len() - 1]))
        .filter(|key| !variable_map.contains_key(key) && theme.get(key).is_some_and(|literal| literal.contains('{')))
        .collect()
}

/// The most bytes resolution expands one theme literal's aliases to. A
/// chain of any length resolves, but a literal that repeats an alias can
/// double at every link; past this bound the alias stays unresolved.
const ALIAS_EXPANSION_LIMIT: usize = 1 << 20;

/// Why a brace alias stayed unresolved.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum UnresolvedAlias {
    /// It names no token.
    Missing,
    /// Its expansion reaches an alias cycle: the token paths from its own
    /// to the first one met twice (`a → b → c → b`).
    Cycle(Vec<String>),
    /// Its expansion grows past `ALIAS_EXPANSION_LIMIT` bytes.
    TooLarge,
}

/// Why `span`, a brace alias resolution left in a value, stayed unresolved.
/// Resolution leaves an alias of a theme token whose literal holds aliases
/// unresolved only when its expansion reaches a cycle or the size bound.
pub fn unresolved_alias(span: &str, theme: &FlatTheme, variable_map: &VariableMap) -> UnresolvedAlias {
    let content = span.strip_prefix('{').and_then(|rest| rest.strip_suffix('}')).unwrap_or(span);
    let start = alias_token_path(content);
    if variable_map.contains_key(&start) || !theme.get(&start).is_some_and(|literal| literal.contains('{')) {
        return UnresolvedAlias::Missing;
    }
    // Depth first without recursion, so a chain of any length is walked:
    // each token on the path, with the tokens its literal expands through
    // still to visit.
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

/// Theme literals that hold aliases, each resolved once per resolution:
/// `None` for one whose expansion reaches an alias cycle or grows past
/// `ALIAS_EXPANSION_LIMIT`, which stays unresolved.
#[derive(Default)]
struct ResolvedLiterals(FxHashMap<String, Option<String>>);

impl ResolvedLiterals {
    /// `key`'s literal, which holds aliases, with them resolved. A chain of
    /// any length resolves without recursion: a literal resolves once every
    /// literal it expands through has.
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
                    // One unresolved literal it expands through leaves it unresolved too.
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

/// `value` with each `{…}` alias replaced by what `alias` makes of its
/// content; an unclosed `{` keeps the rest of the value as written. `None`
/// once the result grows past `limit` bytes.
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

    // Text after the last alias counts toward the bound too.
    (result.len() <= limit).then_some(result)
}

/// A colour token's opacity modifier: a percentage from 0 to 100, decimals
/// allowed (`/2.6`), as the text it writes; `None` for anything else.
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
    // A malformed modifier keeps its old reading: an integer, or none.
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
        // A literal can itself hold aliases, a contextual variable among
        // them, when the theme was built before they resolved there. One
        // whose expansion reaches an alias cycle or the size bound stays
        // unresolved (`unresolved_alias`).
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
    // Checked after the match so the side-effecting callback never runs
    // from inside a match guard.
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
        // ',' is ASCII, so `i + 1` is a char boundary.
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
        // An at-rule selector (`@font-face`, `@page`) holds declarations
        // only, as before; a block nested under one is reported.
        if selector.starts_with('@') {
            let path = std::slice::from_ref(selector);
            // Declarations straight under `@starting-style` style nothing.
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
        // The resolver components use: nested `&` selectors, aliases,
        // breakpoints and at-rule conditions, with the global's selector as
        // the subject; `_before`/`_after` gain `content` as on a component.
        // What the selector's block drops is held by the selector's key.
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

/// The at-rules whose block holds declarations, which a global block's top
/// level emits as written.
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

/// Whether a global block's top level places the at-rule `key`: one of
/// `GLOBAL_DECLARATION_AT_RULES`, or a condition, which resolves as before.
/// Any other, such as `@charset` or `@import`, would print as a block that
/// is no valid CSS, and a host's minifier can drop the rest of the sheet
/// with it.
fn global_places_at_rule(key: &str) -> bool {
    let declares = crate::css_tokens::identifier_at(key, 1)
        .is_some_and(|(name, _)| GLOBAL_DECLARATION_AT_RULES.iter().any(|placed| name.eq_ignore_ascii_case(placed)));
    declares || condition_from_raw_key(key).is_some()
}

/// One rule, its declarations indented under it, at `depth` levels deep.
fn global_rule(selector: &str, declarations: &[CssDeclaration], depth: usize) -> String {
    let pad = "  ".repeat(depth);
    let body: String = declarations
        .iter()
        .map(|d| format!("{pad}  {}: {};", d.property, d.value))
        .collect::<Vec<_>>()
        .join("\n");
    format!("{pad}{selector} {{\n{body}\n{pad}}}")
}

/// A rule wrapped in each prelude, outermost first.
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

/// A global's rules in the order components emit them: the base rule, then
/// the rules of its selector and at-rule keys, raw or aliases, in their
/// authored order, with its plain breakpoints by width in their own slots
/// (`authored_emission_order`).
fn push_global_rules(
    rules: &mut Vec<String>,
    selector: &str,
    resolved: &ResolvedStyles,
    breakpoints: &crate::css::BreakpointMap,
) {
    // Each branch trimmed, or `a , b` would compose to the descendant `a :hover`.
    let branches = split_top_level_commas(selector)
        .iter()
        .map(|branch| branch.trim())
        .collect::<Vec<_>>()
        .join(", ");
    let subject = |nested: &Option<String>| match nested {
        Some(inner) => compose_selectors(&branches, inner),
        None => selector.to_string(),
    };
    // Each rule with the authored key that placed it, in default order.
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
    // A scope's `&` is the global's selector, a list kept whole.
    let scope_subject =
        if split_top_level_commas(selector).len() > 1 { format!(":is({branches})") } else { branches.clone() };
    for group in resolved.conditioned_emission_order() {
        let preludes = condition_preludes(&group.conditions, &scope_subject, |bp| breakpoints.media_query(bp));
        let Some(preludes) = preludes.filter(|p| !p.is_empty()) else {
            continue;
        };
        // Within a scope the rule is the scope root.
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

/// The global blocks that emit inside `anm-global`, in registration order.
pub fn resolve_all_global_blocks(
    blocks: &Value,
    ctx: &ResolveContext,
) -> String {
    resolve_global_blocks(blocks, ctx, false, &mut FontPreloads::new(None), &mut |_, _, _| {})
}

/// The global blocks registered `unlayered`, which emit outside every
/// cascade layer, in registration order.
pub fn resolve_unlayered_global_blocks(blocks: &Value, ctx: &ResolveContext) -> String {
    resolve_global_blocks(blocks, ctx, true, &mut FontPreloads::new(None), &mut |_, _, _| {})
}

/// Called with a global block's registration key, declaring module and
/// declaring binding once the block has resolved.
pub type AfterGlobalBlock<'a> = dyn FnMut(&str, Option<&str>, Option<&str>) + 'a;

/// A registered global block: its styles, font faces, layering, and the
/// module and declaration that declare it. A block written as bare styles
/// has none of the rest.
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

/// Resolves the layered (`unlayered: false`) or unlayered blocks, calling
/// `after_block` after each, so what its resolution reported can be
/// attributed to it. The faces they emit that ask for a preload add theirs
/// to `preloads`.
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
        // `sourceExport` names the declaration in `source` that declares the
        // block; the registration name is no binding, so without it the block
        // has no declaration.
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

/// The typed font-face descriptors, in the order they print, as (key, CSS
/// descriptor).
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

/// A font file an emitted face asks the document to start loading before its
/// stylesheet applies: its `url` as authored, an asset() placeholder
/// included, which the host substitutes as it does the face's own `url()`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FontPreload {
    pub href: String,
    /// The MIME type of the source's format, where it names a known one.
    #[serde(rename = "type", skip_serializing_if = "Option::is_none")]
    pub mime: Option<&'static str>,
    /// The faces that preload it, as a host's `fontPreloads` reads them.
    pub faces: Vec<PreloadedFace>,
    /// The same faces, named as their reports name them.
    pub names: Vec<String>,
    /// The strongest `fetchpriority` the host's entries selecting its faces
    /// give; none where no entry gives one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fetchpriority: Option<FetchPriority>,
}

/// A preload's `fetchpriority`, weakest first.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FetchPriority {
    Low,
    Auto,
    High,
}

/// A face that preloads a file: its family, as a host's `fontPreloads`
/// matches it, and the descriptors that tell it from the family's other
/// faces, as it declares them.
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

/// The formats no current browser loads, by `format` or by extension: a
/// browser skips such a source and loads the next.
const UNLOADED_FONT_FORMATS: [&str; 3] = ["embedded-opentype", "eot", "svg"];

/// The font files global blocks' faces preload, once per URL. A host that
/// selects faces (its `fontPreloads` option) decides which preload, in place
/// of each face's own `preload` flag: one declaration of a face serves every
/// product, and only some products render it.
pub struct FontPreloads {
    /// The host's entries; `None` keeps each face's flag.
    selection: Option<Vec<Selection>>,
    pub list: Vec<FontPreload>,
}

/// One `fontPreloads` entry: a family name, or `{ family, weight?, style?,
/// unicodeRange?, fetchpriority? }`.
struct Selection {
    /// The entry as the host wrote it, for its reports.
    written: String,
    /// Why the entry selects nothing, when it is malformed.
    invalid: Option<String>,
    family: String,
    /// One weight a face's declared weight must contain; `None`, any weight.
    weight: Option<f64>,
    /// The style a face must declare; an object without one asks for
    /// `normal`, and a bare family name for any style.
    style: Option<String>,
    /// The code points a face's declared `unicode-range` must cover; `None`,
    /// any range.
    unicode_range: Option<Vec<(u32, u32)>>,
    /// The `fetchpriority` the preloads of the faces it selects carry.
    fetchpriority: Option<FetchPriority>,
    matched: bool,
}

impl Selection {
    /// Records that a face matches this entry.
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

    /// Whether `face` is one this entry selects.
    fn selects(&self, face: &PreloadedFace) -> bool {
        if self.invalid.is_some() || !self.family.trim().eq_ignore_ascii_case(&face.family) {
            return false;
        }
        let (weight, style, unicode_range) =
            (face.weight.as_deref(), face.style.as_deref(), face.unicode_range.as_deref());
        let weight_fits = self.weight.is_none_or(|wanted| {
            // A face declares one weight or a range; none is `normal`.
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
            // `oblique 10deg` is oblique.
            let declared = style.map_or("normal".to_string(), |style| style.trim().to_ascii_lowercase());
            declared.split_ascii_whitespace().next() == Some(wanted)
        });
        // A face without a unicode-range covers every code point.
        let range_fits = self.unicode_range.as_deref().is_none_or(|wanted| {
            unicode_range.is_none_or(|declared| unicode_ranges(declared).is_some_and(|declared| covers(&declared, wanted)))
        });
        weight_fits && style_fits && range_fits
    }
}

/// A CSS `unicode-range` value as code point ranges: `U+0041`,
/// `U+0000-00FF` and `U+4??`, comma-separated; `None` when it is not one.
fn unicode_ranges(text: &str) -> Option<Vec<(u32, u32)>> {
    let hex = |text: &str| {
        ((1..=6).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_hexdigit()))
            .then(|| u32::from_str_radix(text, 16).ok())
            .flatten()
    };
    // A comment separates tokens as whitespace does; one left open runs to
    // the end.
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

/// Whether the code point ranges `declared` cover every range in `wanted`.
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

/// A single font weight: a number from 1 to 1000, `normal` or `bold`.
fn one_weight(text: &str) -> Option<f64> {
    match text.trim().to_ascii_lowercase().as_str() {
        "normal" => Some(400.0),
        "bold" => Some(700.0),
        number => number.parse::<f64>().ok().and_then(in_weight_range),
    }
}

/// `weight` when CSS accepts it as a font weight: finite, from 1 to 1000.
fn in_weight_range(weight: f64) -> Option<f64> {
    (weight.is_finite() && (1.0..=1000.0).contains(&weight)).then_some(weight)
}

impl FontPreloads {
    pub fn new(selection: Option<&[Value]>) -> Self {
        FontPreloads { selection: selection.map(|entries| entries.iter().map(Selection::of).collect()), list: Vec::new() }
    }

    /// Whether the host selects `face`, when it selects faces, and the
    /// strongest `fetchpriority` the entries selecting it give.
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

    /// Preloads `source` for the face `declared`, which reports name `name`:
    /// one preload per href, for every face that asks for it, at the
    /// strongest priority any of them gives.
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

    /// The host's entries that select nothing, as written, and why: a
    /// malformed one, or one no face matches.
    pub fn unused(&self) -> impl Iterator<Item = (&str, Option<&str>)> {
        self.selection
            .iter()
            .flatten()
            .filter(|entry| !entry.matched)
            .map(|entry| (entry.written.as_str(), entry.invalid.as_deref()))
    }
}

/// The MIME type of a font format or file extension, by its family: a
/// variable-font hint names its family's first (`woff2-variations`,
/// `woff2 supports variations`).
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

/// The source a face with `preload: true` preloads: the one the browser's
/// `@font-face` loads, its first `url` source in a format browsers load (by
/// `format`, or by extension where it gives none), so the file is fetched
/// once; why not, when it has none, or that source is relative to the
/// stylesheet, which each host relocates.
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

/// A global block's typed font faces, each a `@font-face` rule: the family,
/// the sources in order, then the descriptors. A face with no family or no
/// source, a source that is neither a `local` name nor a `url`, and a
/// descriptor that is not a string are reported and left out. An emitted
/// face with `preload: true`, or one the host's `fontPreloads` selects in
/// place of the flags, adds its preload source to `preloads`, once per URL;
/// one with no `url` source to preload is reported.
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

/// One `src` entry: `local(…)` for an installed font, else `url('…')` with
/// its `format('…')` and `tech(…)` hints; why not, for an entry naming
/// neither or both, or a `tech` that is not a list of identifiers.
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

/// The keywords a font name written bare would read as, not as a name: the
/// CSS-wide keywords and the generic families.
const CSS_WIDE_KEYWORDS: [&str; 6] = ["inherit", "initial", "unset", "revert", "revert-layer", "default"];
const GENERIC_FAMILIES: [&str; 13] = [
    "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif", "ui-monospace",
    "ui-rounded", "emoji", "math", "fangsong",
];

/// A font's name as `local()` and a face's `font-family` take it: its words,
/// escapes decoded, joined by one space; bare when every word is a plain
/// identifier other than a keyword (`Arial`, `Helvetica Neue`), else quoted.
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

/// Whether a family name of several words starts with a generic family
/// (`serif Pro`): Lightning CSS unquotes such a name, and a browser then
/// reads the generic and drops the face.
fn starts_with_generic(family: &str) -> bool {
    let mut words = family.split_whitespace();
    let first = words.next().map(|word| crate::css_tokens::decoded_identifier(word).to_ascii_lowercase());
    words.next().is_some() && first.is_some_and(|first| GENERIC_FAMILIES.contains(&first.as_str()))
}

/// A face's family as its one `<family-name>`: a single CSS string as
/// written, else the name `font_name` prints. What else it is, when it
/// cannot be one name: a list of families, or a custom property's value,
/// which no `@font-face` descriptor reads.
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

/// The family a face names, as CSS reads its `font-family`: a single CSS
/// string's text, whitespace kept; else its words, decoded and joined by one
/// space, as `font_name` prints them.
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

/// `text` as a single-quoted CSS string: a quote and a backslash are
/// escaped, and every control character as its code point.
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

/// A registered keyframes block's rule. Each frame holds declarations only,
/// so a frame given no block, and a block nested in a frame, are reported
/// under the block's `@keyframes` selector.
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

/// A registered position try's rule: its descriptors under its generated
/// name, a bare number taking `px` as in keyframes.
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

/// The pseudo-element each view-transition slot styles.
const VIEW_TRANSITION_SLOTS: [(&str, &str); 4] = [
    ("group", "view-transition-group"),
    ("imagePair", "view-transition-image-pair"),
    ("old", "view-transition-old"),
    ("new", "view-transition-new"),
];

/// A registered view transition's rules: each slot's styles on its
/// pseudo-element, scoped to the transition's class, resolved as a global
/// block's selectors are, conditions included.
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

/// How one registered block, of any kind, resolves to its CSS.
pub type BlockResolver = fn(&Value, &ResolveContext) -> String;

/// Each block of each registered collection (`{ export: { key: block } }`),
/// resolved by `resolve`, with `after_block` called by the block's name once
/// it has resolved, so what its resolution reported can be attributed to it.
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

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    macro_rules! map {
        ($( $key:expr => $val:expr ),* $(,)?) => {{
            let mut m = FxHashMap::default();
            $( m.insert($key.to_string(), $val); )*
            m
        }};
    }

    macro_rules! set {
        ($( $val:expr ),* $(,)?) => {{
            let mut s = FxHashSet::default();
            $( s.insert($val.to_string()); )*
            s
        }};
    }

    /// The runtime resolver keeps an identical predicate and pins these
    /// same resolved values; the source each one comes from is noted.
    #[test]
    fn a_value_reading_its_own_current_var_skips_the_write() {
        for (resolved, writes) in [
            ("var(--current-bg)", false),                                      // 'current-bg'
            ("color-mix(in srgb, var(--current-bg) 85%, transparent)", false), // '{colors.current-bg/85}'
            ("var(--current-bg, red)", false),
            ("var(--current-bg,red)", false),
            ("var( --current-bg )", false),
            ("VAR(--current-bg)", false),
            ("Var(\n  --current-bg ,red)", false),
            ("var(--current-bg /* c */)", false),
            ("var(/* c */ --current-bg\t,\x0cred)", false),
            ("var(\u{feff}--current-bg)", true),
            ("var(--current-bg\u{85})", true),
            ("var(--color-ink)", true),                                        // 'ink'
            ("#0af", true),
            ("var(--current-bg-alt)", true),
            ("var(--Current-bg)", true),
            ("var(--other, var(--current-bg))", false),
            ("VAR(--other, VAR(--current-bg))", false),
            ("var(--other, calc(var(--current-bg) + 1px))", false),
            (r"var(--\63 urrent-bg)", false),
            (r"var(--\000063urrent-bg)", false),
            (r"v\61r(--current-bg)", false),
            ("myvar(--current-bg)", true),
            ("myvar(var(--current-bg))", false),
            ("var(/**/--current-bg/**/, blue)", false),
            ("var/**/(--current-bg)", true),
            ("\"var(--current-bg)\" red", true),
            ("var(--current-bg, var(--other))", false),
            ("var(--other, var(--current-bg)) var(--current-bg)", false),
            ("calc(var(--other, 1px) + var(--current-bg))", false),
            ("var(--other, \"(\") var(--current-bg)", false),
            ("/* var(--current-bg) */ red", true),
        ] {
            assert_eq!(writes_current_var(resolved, "--current-bg"), writes, "{resolved}");
        }
    }

    fn test_config() -> PropConfigMap {
        let mut config = FxHashMap::default();
        config.insert(
            "p".to_string(),
            PropConfig {
                property: "padding".to_string(),
                properties: vec![],
                negative: false,
                scale: Some(Value::String("space".to_string())),
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "px".to_string(),
            PropConfig {
                property: "padding".to_string(),
                properties: vec!["paddingLeft".to_string(), "paddingRight".to_string()],
                negative: false,
                scale: Some(Value::String("space".to_string())),
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "py".to_string(),
            PropConfig {
                property: "padding".to_string(),
                properties: vec!["paddingTop".to_string(), "paddingBottom".to_string()],
                negative: false,
                scale: Some(Value::String("space".to_string())),
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "pl".to_string(),
            PropConfig {
                property: "paddingLeft".to_string(),
                properties: vec![],
                negative: false,
                scale: Some(Value::String("space".to_string())),
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "width".to_string(),
            PropConfig {
                property: "width".to_string(),
                properties: vec![],
                negative: false,
                scale: None,
                transform: Some("size".to_string()),
                transform_id: Some("size".to_string()),
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "color".to_string(),
            PropConfig {
                property: "color".to_string(),
                properties: vec![],
                negative: false,
                scale: Some(Value::String("colors".to_string())),
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "display".to_string(),
            PropConfig {
                property: "display".to_string(),
                properties: vec![],
                negative: false,
                scale: None,
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config.insert(
            "borderRadius".to_string(),
            PropConfig {
                property: "borderRadius".to_string(),
                properties: vec![],
                negative: false,
                scale: Some(Value::String("radii".to_string())),
                transform: Some("size".to_string()),
                transform_id: Some("size".to_string()),
                current_var: None,
                transform_fn_source: None,
                callback: None,
                strict: None,
                declaration: Default::default(),
            },
        );
        config
    }

    fn test_theme() -> FlatTheme {
        map! {
            "space.0" => "0".to_string(),
            "space.8" => "0.5rem".to_string(),
            "space.16" => "1rem".to_string(),
            "space.24" => "1.5rem".to_string(),
            "space.32" => "2rem".to_string(),
            "colors.background" => "var(--colors-background)".to_string(),
            "colors.primary" => "var(--colors-primary)".to_string(),
            "radii.4" => "4px".to_string(),
        }
    }

    fn empty_variable_map() -> VariableMap {
        FxHashMap::default()
    }

    fn empty_selector_aliases() -> SelectorAliasesMap {
        FxHashMap::default()
    }

    fn test_bp_keys() -> FxHashSet<String> {
        set!["_", "xs", "sm", "md", "lg", "xl"]
    }

    struct TestCtxOwner {
        config: PropConfigMap,
        theme: FlatTheme,
        variable_map: VariableMap,
        contextual_vars: ContextualVarsMap,
        breakpoint_keys: FxHashSet<String>,
        selector_aliases: SelectorAliasesMap,
        condition_aliases: ConditionAliasesMap,
    }

    impl TestCtxOwner {
        fn new() -> Self {
            Self {
                config: test_config(),
                theme: test_theme(),
                variable_map: empty_variable_map(),
                contextual_vars: ContextualVarsMap::default(),
                breakpoint_keys: test_bp_keys(),
                selector_aliases: empty_selector_aliases(),
                condition_aliases: ConditionAliasesMap::default(),
            }
        }

        fn with_aliases(mut self) -> Self {
            self.selector_aliases = test_selector_aliases();
            self.breakpoint_keys = FxHashSet::default();
            self
        }

        fn with_conditions(mut self) -> Self {
            self.condition_aliases = test_condition_aliases();
            self.selector_aliases = test_selector_aliases();
            self
        }

        fn ctx(&self) -> ResolveContext<'_> {
            ResolveContext {
                config: &self.config,
                theme: &self.theme,
                variable_map: &self.variable_map,
                contextual_vars: &self.contextual_vars,
                breakpoint_keys: &self.breakpoint_keys,
                selector_aliases: &self.selector_aliases,
                condition_aliases: &self.condition_aliases,
                transform_evaluator: None,
                transform_failures: None,
                token_misses: None,
                dropped_keys: None,
                numeric_properties: None,
                numbers_take_px: false,
            }
        }
    }

    fn test_condition_aliases() -> ConditionAliasesMap {
        let mut m = ConditionAliasesMap::default();
        m.insert(
            "_motionReduce".to_string(),
            ConditionAliasEntry {
                value: "@media (prefers-reduced-motion: reduce)".to_string(),
                order: 500,
                kind: "media".to_string(),
            },
        );
        m.insert(
            "_cardSm".to_string(),
            ConditionAliasEntry {
                value: "@container card (min-width: 400px)".to_string(),
                order: 510,
                kind: "container".to_string(),
            },
        );
        m.insert(
            "_hasGrid".to_string(),
            ConditionAliasEntry {
                value: "@supports (display: grid)".to_string(),
                order: 520,
                kind: "supports".to_string(),
            },
        );
        m
    }

    #[test]
    fn resolve_scale_lookup() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "p": 8 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations.len(), 1);
        assert_eq!(resolved.declarations[0].property, "padding");
        assert_eq!(resolved.declarations[0].value, "0.5rem");
    }

    #[test]
    fn resolve_color_variable() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "color": "background" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "color");
        assert_eq!(resolved.declarations[0].value, "var(--colors-background)");
    }

    #[test]
    fn resolve_size_transform_placeholder() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "width": 1 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "width");
        assert_eq!(resolved.declarations[0].value, "__TRANSFORM__size__1__");
    }

    #[test]
    fn resolve_multi_property() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "px": 16 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations.len(), 2);
        assert_eq!(resolved.declarations[0].property, "padding-left");
        assert_eq!(resolved.declarations[0].value, "1rem");
        assert_eq!(resolved.declarations[1].property, "padding-right");
        assert_eq!(resolved.declarations[1].value, "1rem");
    }

    #[test]
    fn resolve_no_scale_passthrough() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "display": "flex" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "display");
        assert_eq!(resolved.declarations[0].value, "flex");
    }

    #[test]
    fn resolve_pseudo_selector() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "&:hover": { "color": "primary" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations.len(), 0);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        assert_eq!(resolved.pseudo_selectors[0].0, "&:hover");
        assert_eq!(resolved.pseudo_selectors[0].1[0].value, "var(--colors-primary)");
    }

    #[test]
    fn resolve_responsive() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "p": { "_": 8, "sm": 16 } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations.len(), 1);
        assert_eq!(resolved.declarations[0].value, "0.5rem");
        let bps: Vec<_> = resolved.breakpoint_groups().collect();
        assert_eq!(bps.len(), 1);
        assert_eq!(bps[0].0, "sm");
        assert_eq!(bps[0].1[0].value, "1rem");
    }

    #[test]
    fn resolve_unknown_prop_passthrough() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "cursor": "pointer" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "cursor");
        assert_eq!(resolved.declarations[0].value, "pointer");
    }

    #[test]
    fn resolve_scale_with_transform_placeholder() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "borderRadius": 4 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "border-radius");
        assert_eq!(resolved.declarations[0].value, "__TRANSFORM__size__4px__");
    }

    fn resolve_with_failing_transform(source: &str) -> (ResolvedStyles, Vec<TransformFailure>) {
        let owner = TestCtxOwner::new();
        let mut admission = crate::evaluator::TransformAdmission::new();
        admission.admit_configured("size", source).unwrap();
        let evaluator = admission.seal();
        let sink = TransformFailureSink::default();
        let mut ctx = owner.ctx();
        ctx.transform_evaluator = Some(&evaluator);
        ctx.transform_failures = Some(&sink);
        let styles = json!({ "width": 5 });
        let resolved = resolve_styles(&styles, &ctx, true);
        let failures = sink.borrow().clone();
        (resolved, failures)
    }

    /// Contract (spec §7.4 D10): a transform binding never evaluates through
    /// a registry changed after definitions exist. A callback the sealed
    /// registry lacks is an unsealed binding: it is reported, and nothing is
    /// evaluated.
    #[test]
    fn a_callback_the_sealed_registry_lacks_is_an_unsealed_binding() {
        let mut owner = TestCtxOwner::new();
        let definition = crate::transforms::CallbackDefinition {
            key: "a.tsx#A.tone".to_string(),
            name: "inline".to_string(),
            source: "(v) => v + 'px'".to_string(),
            module_host_bindings: Vec::new(),
        };
        owner.config.insert(
            "tone".to_string(),
            PropConfig {
                property: "width".to_string(),
                properties: vec![],
                negative: false,
                scale: None,
                transform: None,
                transform_id: None,
                current_var: None,
                transform_fn_source: Some(definition.source.clone()),
                callback: Some(crate::transforms::CallbackBinding { declarer: "a.tsx::A".to_string(), definition }),
                strict: None,
                declaration: Default::default(),
            },
        );
        let evaluator = crate::evaluator::TransformAdmission::new().seal();
        let sink = TransformFailureSink::default();
        let mut ctx = owner.ctx();
        ctx.transform_evaluator = Some(&evaluator);
        ctx.transform_failures = Some(&sink);
        let resolved = resolve_styles(&json!({ "tone": 5 }), &ctx, true);

        assert_eq!(
            *sink.borrow(),
            vec![TransformFailure {
                transform_name: "inline".to_string(),
                prop: "tone".to_string(),
                failure: EvalError::UnsealedBinding { key: "a.tsx#A.tone".to_string() },
                variant_origin: None,
            }]
        );
        assert!(resolved.declarations.iter().all(|declaration| !declaration.value.contains("px")), "{resolved:?}");
    }

    #[test]
    fn object_transform_result_drops_declaration_and_records_invalid_shape() {
        let (resolved, failures) = resolve_with_failing_transform("(v) => ({ w: v })");
        assert!(resolved.declarations.is_empty(), "{:?}", resolved.declarations);
        assert_eq!(
            failures,
            vec![TransformFailure {
                transform_name: "size".to_string(),
                prop: "width".to_string(),
                failure: EvalError::InvalidResultShape { shape: "object".to_string() },
                variant_origin: None,
            }]
        );
    }

    #[test]
    fn nan_transform_result_drops_declaration_and_records_non_finite_shape() {
        let (resolved, failures) = resolve_with_failing_transform("(v) => NaN");
        assert!(resolved.declarations.is_empty(), "{:?}", resolved.declarations);
        assert_eq!(failures.len(), 1, "{:?}", failures);
        assert_eq!(
            failures[0].failure,
            EvalError::InvalidResultShape { shape: "non-finite-number".to_string() }
        );
    }

    #[test]
    fn throwing_transform_keeps_raw_value_fallback_and_records_throw() {
        let (resolved, failures) =
            resolve_with_failing_transform("(v) => { throw new Error('kaboom') }");
        assert_eq!(resolved.declarations.len(), 1, "{:?}", resolved.declarations);
        assert_eq!(resolved.declarations[0].property, "width");
        assert_eq!(resolved.declarations[0].value, "5");
        assert_eq!(failures.len(), 1, "{:?}", failures);
        assert_eq!(failures[0].transform_name, "size");
        assert_eq!(failures[0].prop, "width");
        match &failures[0].failure {
            EvalError::Throw { message } => {
                assert!(message.contains("kaboom"), "{}", message)
            }
            other => panic!("expected Throw, got {:?}", other),
        }
    }

    #[test]
    fn strict_scale_admission_matches_the_runtime_rule() {
        let mut owner = TestCtxOwner::new();
        let p = owner.config.get_mut("p").unwrap();
        p.strict = Some(true);
        p.negative = true;
        owner.contextual_vars.insert(
            "space".to_string(),
            vec![ContextualVar { name: "gutter".to_string(), var: "gutter".to_string() }],
        );
        let property = |name: &str| PropConfig { property: name.to_string(), ..owner.config["p"].clone() };
        let ctx = owner.ctx();
        let miss = |config: &PropConfig, value: Value| !strict_token_misses(config, &value, &ctx).is_empty();
        let p = &owner.config["p"];
        for admitted in [
            json!(8), json!(-8), json!("8"), json!(0), json!("0"), json!("inherit"),
            json!("-moz-initial"), json!("revert-layer"), json!("gutter"), json!("2cqi"),
            json!("-1.5cqmin"), json!("1e2cqi"), json!("{space.8}"), json!({ "_": 8, "sm": -16 }),
        ] {
            assert!(!miss(p, admitted.clone()), "{admitted} should be admitted");
        }
        for rejected in [
            json!(13), json!(-13), json!("2.5rem"), json!("var(--x)"), json!("#fff"),
            json!("-17"), json!("10px"), json!("lg"), json!("auto"), json!("1e2"),
            json!({ "_": 8, "sm": 13 }), json!({ "_": 8, "sm": "lg" }),
        ] {
            assert!(miss(p, rejected.clone()), "{rejected} should miss");
        }
        assert!(!miss(&property("margin"), json!("auto")));
        assert!(!miss(&property("color"), json!("currentColor")));
        assert!(miss(&property("color"), json!("currentcolor")));
        assert!(miss(&property("color"), json!("banana")));
        let width = property("maxWidth");
        for admitted in ["10px", "1e2px", ".5E-1rem", "calc(1px + 2px)", "fit-content"] {
            assert!(!miss(&width, json!(admitted)), "{admitted} should be admitted");
        }
        for rejected in ["min(1px, 2px)", "1.px", "0x10px", "1e2.5px", "stretch"] {
            assert!(miss(&width, json!(rejected)), "{rejected} should miss");
        }
        assert!(miss(&width, json!(12)));
        assert!(miss(&PropConfig { negative: false, ..p.clone() }, json!(-8)));
        assert!(!miss(&PropConfig { strict: Some(false), ..p.clone() }, json!(13)));
        assert!(!miss(&PropConfig { strict: None, ..p.clone() }, json!(13)));
        let empty = PropConfig { scale: Some(Value::String("sizes".to_string())), ..p.clone() };
        assert!(!miss(&empty, json!(13)));
        let array = PropConfig { scale: Some(json!([8, "auto-fit"])), negative: false, ..p.clone() };
        assert!(!miss(&array, json!("8")));
        assert!(!miss(&array, json!(8)));
        assert!(miss(&array, json!(16)));
        // Zero is admitted only where the property's value is a single length;
        // elsewhere the scale wins.
        let unzeroed = |name: &str| PropConfig { scale: Some(json!({ "page": "24px" })), ..property(name) };
        for name in ["margin", "padding", "gap"] {
            for zero in [json!(0), json!("0")] {
                assert!(!miss(&unzeroed(name), zero.clone()), "{zero} on {name} should be admitted");
            }
        }
        for name in ["gridTemplateRows", "gridTemplateColumns", "opacity", "textDecoration"] {
            for zero in [json!(0), json!("0")] {
                assert!(miss(&unzeroed(name), zero.clone()), "{zero} on {name} should miss");
            }
        }
    }

    #[test]
    fn strict_scale_miss_omits_every_entry_of_the_prop() {
        let mut owner = TestCtxOwner::new();
        owner.config.get_mut("p").unwrap().strict = Some(true);
        let sink = StrictTokenMissSink::default();
        let mut ctx = owner.ctx();
        ctx.token_misses = Some(&sink);
        let styles = json!({ "p": { "_": 8, "sm": 13 }, "px": 8, "&:hover": { "p": 13 } });
        let resolved = resolve_styles(&styles, &ctx, false);
        let all: Vec<&CssDeclaration> = resolved
            .declarations
            .iter()
            .chain(resolved.conditioned.iter().flat_map(|g| &g.declarations))
            .chain(resolved.pseudo_selectors.iter().flat_map(|(_, d, _)| d))
            .collect();
        assert!(all.iter().all(|d| d.property != "padding"), "{all:?}");
        assert!(all.iter().any(|d| d.property == "padding-left"), "{all:?}");
        let misses = sink.borrow();
        assert_eq!(
            misses.iter().map(|m| (m.prop.as_str(), m.rejected.clone())).collect::<Vec<_>>(),
            vec![
                ("p", vec![(Some("sm".to_string()), json!(13))]),
                ("p", vec![(None, json!(13))]),
            ]
        );
    }

    fn test_variable_map() -> VariableMap {
        map! {
            "colors.primary" => "--color-primary".to_string(),
            "colors.background" => "--color-background".to_string(),
            "colors.pink.600" => "--color-pink-600".to_string(),
        }
    }

    #[test]
    fn dot_path_conversion() {
        assert_eq!(dot_path_to_flat_key("colors.primary"), "colors.primary");
        assert_eq!(dot_path_to_flat_key("colors.pink.600"), "colors.pink.600");
        assert_eq!(dot_path_to_flat_key("colors.gradient.pink.soft"), "colors.gradient.pink.soft");
        assert_eq!(dot_path_to_flat_key("space.8"), "space.8");
    }

    #[test]
    fn alias_basic_variable_resolution() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("{colors.primary}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "var(--color-primary)");
    }

    #[test]
    fn alias_literal_resolution() {
        let theme = test_theme();
        let vars = empty_variable_map();
        let result = resolve_token_aliases("{space.8}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "0.5rem");
    }

    #[test]
    fn alias_in_compound_value() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("1px solid {colors.primary}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "1px solid var(--color-primary)");
    }

    #[test]
    fn alias_multiple_in_one_value() {
        let theme = test_theme();
        let vars = empty_variable_map();
        let result = resolve_token_aliases("{space.8} {space.16}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "0.5rem 1rem");
    }

    #[test]
    fn alias_alpha_50() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("{colors.primary/50}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "color-mix(in srgb, var(--color-primary) 50%, transparent)");
    }

    #[test]
    fn alias_alpha_100_identity() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("{colors.primary/100}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "var(--color-primary)");
    }

    #[test]
    fn alias_alpha_0_transparent() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("{colors.primary/0}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "transparent");
    }

    #[test]
    fn alias_nested_dot_path() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("{colors.pink.600}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "var(--color-pink-600)");
    }

    #[test]
    fn alias_unresolved_passthrough() {
        let theme = test_theme();
        let vars = empty_variable_map();
        let result = resolve_token_aliases("{colors.nonexistent}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "{colors.nonexistent}");
    }

    #[test]
    fn alias_no_braces_passthrough() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("1px solid red", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "1px solid red");
    }

    #[test]
    fn alias_alpha_in_compound() {
        let theme = test_theme();
        let vars = test_variable_map();
        let result = resolve_token_aliases("0 4px 12px {colors.primary/20}", &theme, &vars, &ContextualVarsMap::default());
        assert_eq!(result, "0 4px 12px color-mix(in srgb, var(--color-primary) 20%, transparent)");
    }

    fn test_selector_aliases() -> SelectorAliasesMap {
        map! {
            "_hover" => "&:hover".to_string(),
            "_active" => "&:active".to_string(),
            "_disabled" => "&:disabled, &[disabled], &[aria-disabled=\"true\"], &[data-disabled]".to_string(),
            "_before" => "&::before".to_string(),
            "_after" => "&::after".to_string(),
            "_focus" => "&:focus".to_string(),
        }
    }

    #[test]
    fn resolve_selector_alias_hover() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "_hover": { "color": "primary" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations.len(), 0);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        assert_eq!(resolved.pseudo_selectors[0].0, "&:hover");
        assert_eq!(resolved.pseudo_selectors[0].1[0].value, "var(--colors-primary)");
    }

    #[test]
    fn resolve_selector_alias_disabled_compound() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "_disabled": { "p": 8 } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        assert!(resolved.pseudo_selectors[0].0.contains(":disabled"));
        assert!(resolved.pseudo_selectors[0].0.contains("[data-disabled]"));
        assert_eq!(resolved.pseudo_selectors[0].1[0].property, "padding");
        assert_eq!(resolved.pseudo_selectors[0].1[0].value, "0.5rem");
    }

    #[test]
    fn resolve_before_content_autodefault() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "_before": { "display": "block" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        assert_eq!(resolved.pseudo_selectors[0].0, "&::before");
        assert_eq!(resolved.pseudo_selectors[0].1[0].property, "content");
        assert_eq!(resolved.pseudo_selectors[0].1[0].value, "\"\"");
        assert_eq!(resolved.pseudo_selectors[0].1[1].property, "display");
    }

    #[test]
    fn resolve_after_explicit_content_no_autodefault() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "_after": { "content": "\"→\"", "display": "block" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let content_count = resolved.pseudo_selectors[0].1.iter().filter(|d| d.property == "content").count();
        assert_eq!(content_count, 1);
        assert_eq!(resolved.pseudo_selectors[0].1.iter().find(|d| d.property == "content").unwrap().value, "\"→\"");
    }

    #[test]
    fn raw_before_no_content_autodefault() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "&::before": { "display": "block" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let has_content = resolved.pseudo_selectors[0].1.iter().any(|d| d.property == "content");
        assert!(!has_content, "Raw &::before should not auto-inject content");
    }

    #[test]
    fn merge_alias_and_raw_same_selector() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({
            "_hover": { "color": "primary" },
            "&:hover": { "p": 8 }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        assert_eq!(resolved.pseudo_selectors[0].0, "&:hover");
        assert!(resolved.pseudo_selectors[0].1.iter().any(|d| d.property == "color"));
        assert!(resolved.pseudo_selectors[0].1.iter().any(|d| d.property == "padding"));
    }

    #[test]
    fn unknown_alias_key_ignored() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "_groupHover": { "color": "primary" }, "p": 8 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 0);
        assert_eq!(resolved.declarations.len(), 1);
    }

    #[test]
    fn variant_level_before_no_content_autodefault() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({ "_before": { "color": "primary" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), false);
        let has_content = resolved.pseudo_selectors[0].1.iter().any(|d| d.property == "content");
        assert!(!has_content, "Variant-level _before should not auto-inject content");
    }

    #[test]
    fn prop_cascade_tier_ordering() {
        let config = test_config();
        let p_tier = prop_cascade_tier("p", &config);
        let px_tier = prop_cascade_tier("px", &config);
        let pl_tier = prop_cascade_tier("pl", &config);
        let unknown_tier = prop_cascade_tier("cursor", &config);

        assert!(p_tier < px_tier, "true shorthand (p) should sort before multi-target (px)");
        assert!(px_tier < pl_tier, "multi-target (px) should sort before longhand (pl)");
        assert!(pl_tier < unknown_tier, "longhand (pl) should sort before unknown (cursor)");
    }

    #[test]
    fn prop_cascade_tier_multi_target_specificity() {
        let config = test_config();
        let px_tier = prop_cascade_tier("px", &config);
        let py_tier = prop_cascade_tier("py", &config);
        assert_eq!(px_tier, py_tier, "px and py should have equal cascade tier");
    }

    #[test]
    fn shorthand_before_longhand_in_resolve() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "px": 16, "pl": 8 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);

        assert_eq!(resolved.declarations.len(), 3);

        let pl_positions: Vec<usize> = resolved.declarations.iter()
            .enumerate()
            .filter(|(_, d)| d.property == "padding-left")
            .map(|(i, _)| i)
            .collect();
        assert_eq!(pl_positions.len(), 2, "should have two padding-left declarations");

        assert_eq!(resolved.declarations[pl_positions[0]].value, "1rem");
        assert_eq!(resolved.declarations[pl_positions[1]].value, "0.5rem");
    }

    #[test]
    fn shorthand_before_longhand_reversed_source_order() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "pl": 8, "px": 16 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);

        assert_eq!(resolved.declarations.len(), 3);
        assert_eq!(resolved.declarations[0].property, "padding-left");
        assert_eq!(resolved.declarations[0].value, "1rem");
        assert_eq!(resolved.declarations[1].property, "padding-right");
        assert_eq!(resolved.declarations[1].value, "1rem");
        assert_eq!(resolved.declarations[2].property, "padding-left");
        assert_eq!(resolved.declarations[2].value, "0.5rem");
    }

    #[test]
    fn true_shorthand_before_multi_target_before_longhand() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "pl": 8, "px": 16, "p": 24 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);

        assert_eq!(resolved.declarations[0].property, "padding");
        assert_eq!(resolved.declarations[0].value, "1.5rem");
        assert_eq!(resolved.declarations[1].property, "padding-left");
        assert_eq!(resolved.declarations[1].value, "1rem");
        assert_eq!(resolved.declarations[2].property, "padding-right");
        assert_eq!(resolved.declarations[2].value, "1rem");
        assert_eq!(resolved.declarations[3].property, "padding-left");
        assert_eq!(resolved.declarations[3].value, "0.5rem");
    }

    #[test]
    fn color_family_pass_through_resolves_in_aliased_block() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({
            "_hover": { "outlineColor": "primary" }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        let hover_decls = &resolved.pseudo_selectors[0].1;
        assert_eq!(hover_decls[0].property, "outline-color");
        assert_eq!(hover_decls[0].value, "var(--colors-primary)");
    }

    #[test]
    fn color_family_pass_through_resolves_in_raw_pseudo_block() {
        let owner = TestCtxOwner::new();
        let styles = json!({
            "&:hover": { "outlineColor": "primary" }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        let hover_decls = &resolved.pseudo_selectors[0].1;
        assert_eq!(hover_decls[0].property, "outline-color");
        assert_eq!(hover_decls[0].value, "var(--colors-primary)");
    }

    #[test]
    fn color_family_pass_through_at_top_level_resolves() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "outlineColor": "primary" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "outline-color");
        assert_eq!(resolved.declarations[0].value, "var(--colors-primary)");
    }

    #[test]
    fn background_color_pass_through_resolves_at_top_level() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "backgroundColor": "primary" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "background-color");
        assert_eq!(resolved.declarations[0].value, "var(--colors-primary)");
    }

    #[test]
    fn background_color_non_token_value_passes_through_literally() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "backgroundColor": "rgb(1 2 3)" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "background-color");
        assert_eq!(resolved.declarations[0].value, "rgb(1 2 3)");
    }

    #[test]
    fn font_faces_render_ahead_of_selector_rules_in_wrapped_blocks() {
        let owner = TestCtxOwner::new();
        let blocks = json!({
            "globals": {
                "styles": { "body": { "color": "red" } },
                "fontFaces": [{
                    "family": "Inter",
                    "src": [{ "url": "/fonts/inter.woff2", "format": "woff2" }],
                    "weight": "100 900",
                    "display": "swap"
                }]
            }
        });
        let css = resolve_all_global_blocks(&blocks, &owner.ctx());
        let face = css.find("@font-face").expect("font-face rendered");
        let rule = css.find("body").expect("selector rule rendered");
        assert!(face < rule, "font-face must precede selector rules:\n{css}");
        assert!(css.contains(
            "@font-face { font-family: Inter; src: url('/fonts/inter.woff2') format('woff2'); font-weight: 100 900; font-display: swap; }"
        ), "unexpected font-face rendering:\n{css}");
    }

    #[test]
    fn font_face_urls_pass_through_byte_exact() {
        let owner = TestCtxOwner::new();
        let blocks = json!({
            "globals": {
                "styles": {},
                "fontFaces": [{
                    "family": "Inter",
                    "src": [{ "url": "./assets/inter.woff2" }]
                }]
            }
        });
        let css = resolve_all_global_blocks(&blocks, &owner.ctx());
        assert!(css.contains("src: url('./assets/inter.woff2');"));
    }

    #[test]
    fn font_face_asset_placeholder_passes_through_byte_exact() {
        let owner = TestCtxOwner::new();
        let blocks = json!({
            "globals": {
                "styles": {},
                "fontFaces": [{
                    "family": "Inter",
                    "src": [{
                        "url": "animus-asset:@acme/tokens/fonts/inter.woff2",
                        "format": "woff2"
                    }]
                }]
            }
        });
        let css = resolve_all_global_blocks(&blocks, &owner.ctx());
        assert!(
            css.contains(
                "src: url('animus-asset:@acme/tokens/fonts/inter.woff2') format('woff2');"
            ),
            "placeholder must survive byte-exact:\n{css}"
        );
    }

    #[test]
    fn font_face_family_resolves_font_scale_token() {
        let mut owner = TestCtxOwner::new();
        owner
            .theme
            .insert("fonts.body".to_string(), "Inter".to_string());
        let blocks = json!({
            "globals": {
                "styles": {},
                "fontFaces": [{
                    "family": "{fonts.body}",
                    "src": [{ "url": "/fonts/inter.woff2" }]
                }]
            }
        });
        let css = resolve_all_global_blocks(&blocks, &owner.ctx());
        assert!(
            css.contains("font-family: Inter;"),
            "family token unresolved:\n{css}"
        );
    }

    #[test]
    fn bare_numbers_take_px_except_on_unitless_properties_and_font_face_descriptors() {
        let owner = TestCtxOwner::new();
        let global = json!({
            "body": { "padding": 8, "lineHeight": 1.5, "zIndex": 2, "opacity": 0.5, "margin": 0 },
            "@keyframes grow": { "to": { "top": 10 } },
            "@font-face": { "fontFamily": "Mona", "src": "local(Arial)", "sizeAdjust": 104 }
        });
        let keyframes = json!({ "name": "rise", "frames": { "to": { "height": 4 } } });
        let css = format!(
            "{}\n{}",
            resolve_global_block(&global, &owner.ctx()),
            resolve_keyframes_block(&keyframes, &owner.ctx())
        );
        for declaration in [
            "padding: 8px;",
            "line-height: 1.5;",
            "z-index: 2;",
            "opacity: 0.5;",
            "margin: 0;",
            "top: 10px;",
            "size-adjust: 104;",
            "height: 4px;",
        ] {
            assert!(css.contains(declaration), "{declaration} missing:\n{css}");
        }
    }

    #[test]
    fn font_face_descriptors_bypass_props_of_the_same_name() {
        let mut owner = TestCtxOwner::new();
        for (prop, scale) in [("fontFamily", "fonts"), ("fontWeight", "fontWeights")] {
            let config = json!({ "property": prop, "scale": scale, "strict": true });
            owner.config.insert(prop.to_string(), serde_json::from_value(config).unwrap());
        }
        owner.theme.insert("fonts.body".to_string(), "Inter".to_string());
        owner.theme.insert("fontWeights.bold".to_string(), "700".to_string());
        let block = json!({
            "@font-face": { "fontFamily": "Mona Sans", "src": "local(Arial)", "fontWeight": "bold" }
        });
        let css = resolve_global_block(&block, &owner.ctx());
        assert_eq!(
            css,
            "@font-face {\n  font-family: Mona Sans;\n  src: local(Arial);\n  font-weight: bold;\n}"
        );
    }

    #[test]
    fn legacy_bare_selector_map_blocks_resolve_unchanged() {
        let owner = TestCtxOwner::new();
        let wrapped = json!({
            "globals": { "styles": { "body": { "color": "red" } }, "fontFaces": [] }
        });
        let legacy = json!({ "globals": { "body": { "color": "red" } } });
        let wrapped_css = resolve_all_global_blocks(&wrapped, &owner.ctx());
        let legacy_css = resolve_all_global_blocks(&legacy, &owner.ctx());
        assert_eq!(wrapped_css, legacy_css);
        assert!(!legacy_css.contains("@font-face"));
    }

    #[test]
    fn dotted_literal_on_non_color_prop_stays_untouched() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "fontFamily": "brand.sans" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "font-family");
        assert_eq!(resolved.declarations[0].value, "brand.sans");
    }

    #[test]
    fn color_family_pass_through_resolves_in_responsive_slot() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "outlineColor": { "_": "primary", "sm": "background" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations[0].property, "outline-color");
        assert_eq!(resolved.declarations[0].value, "var(--colors-primary)");
        let sm: Vec<(&String, &Vec<CssDeclaration>)> = resolved.breakpoint_groups().collect();
        assert_eq!(sm.len(), 1);
        assert_eq!(sm[0].0, "sm");
        assert_eq!(sm[0].1[0].property, "outline-color");
        assert_eq!(sm[0].1[0].value, "var(--colors-background)");
    }

    #[test]
    fn color_family_unknown_scale_key_falls_through_to_literal() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({
            "_hover": { "outlineColor": "nonexistent" }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        let hover_decls = &resolved.pseudo_selectors[0].1;
        assert_eq!(hover_decls[0].property, "outline-color");
        assert_eq!(hover_decls[0].value, "nonexistent");
    }

    #[test]
    fn non_color_pass_through_in_aliased_stays_literal() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({
            "_hover": { "cursor": "pointer" }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        let hover_decls = &resolved.pseudo_selectors[0].1;
        assert_eq!(hover_decls[0].property, "cursor");
        assert_eq!(hover_decls[0].value, "pointer");
    }

    #[test]
    fn registered_color_prop_in_aliased_still_resolves() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({
            "_hover": { "color": "primary" }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        let hover_decls = &resolved.pseudo_selectors[0].1;
        assert_eq!(hover_decls[0].property, "color");
        assert_eq!(hover_decls[0].value, "var(--colors-primary)");
    }

    #[test]
    fn color_family_brace_syntax_still_resolves_in_aliased_block() {
        let owner = TestCtxOwner::new().with_aliases();
        let styles = json!({
            "_hover": { "outlineColor": "{colors.primary}" }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        let hover_decls = &resolved.pseudo_selectors[0].1;
        assert_eq!(hover_decls[0].property, "outline-color");
        assert_eq!(hover_decls[0].value, "var(--colors-primary)");
    }

    fn only_cond(resolved: &ResolvedStyles) -> &ConditionedGroup {
        assert_eq!(resolved.conditioned.len(), 1, "expected one conditioned group");
        &resolved.conditioned[0]
    }

    #[test]
    fn raw_container_block_resolves_kind_and_prelude() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@container (min-width: 400px)": { "p": 16 } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions, vec![Condition::Container("@container (min-width: 400px)".to_string())]);
        assert!(g.selector.is_none());
        assert_eq!(g.declarations.len(), 1);
        assert_eq!(g.declarations[0].property, "padding");
        assert_eq!(g.declarations[0].value, "1rem");
        assert!(matches!(g.emit_order, ConditionEmitOrder::Raw(0)));
    }

    #[test]
    fn raw_named_container_prelude_preserved_verbatim() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@container card (min-width: 400px)": { "display": "grid" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions[0].prelude(), Some("@container card (min-width: 400px)"));
        assert_eq!(g.declarations[0].value, "grid");
    }

    #[test]
    fn container_unit_transits_pass_through_verbatim() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@container card (min-width: 400px)": { "width": "50cqw" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.declarations[0].property, "width");
        assert_eq!(g.declarations[0].value, "__TRANSFORM__size__50cqw__");
    }

    #[test]
    fn empty_container_block_emits_no_group() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@container (min-width: 400px)": {} });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.conditioned.is_empty());
    }

    #[test]
    fn raw_media_feature_block_resolves() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@media (prefers-reduced-motion: reduce)": { "display": "none" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions, vec![Condition::Media("@media (prefers-reduced-motion: reduce)".to_string())]);
        assert_eq!(g.declarations[0].value, "none");
    }

    #[test]
    fn raw_supports_block_resolves_tokens_and_shorthands() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@supports (display: grid)": { "color": "primary", "p": 8 } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions, vec![Condition::Supports("@supports (display: grid)".to_string())]);
        assert!(g.declarations.iter().any(|d| d.property == "color" && d.value == "var(--colors-primary)"));
        assert!(g.declarations.iter().any(|d| d.property == "padding" && d.value == "0.5rem"));
    }

    #[test]
    fn unknown_at_rule_prefix_ignored() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "@containr card (min-width: 400px)": { "p": 8 }, "p": 4 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.conditioned.is_empty());
        assert_eq!(resolved.declarations.len(), 1);
    }

    #[test]
    fn registered_media_alias_resolves() {
        let owner = TestCtxOwner::new().with_conditions();
        let styles = json!({ "_motionReduce": { "color": "primary" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions, vec![Condition::Media("@media (prefers-reduced-motion: reduce)".to_string())]);
        assert_eq!(g.declarations[0].value, "var(--colors-primary)");
        assert!(matches!(g.emit_order, ConditionEmitOrder::Aliased(500)));
    }

    #[test]
    fn registered_container_alias_resolves() {
        let owner = TestCtxOwner::new().with_conditions();
        let styles = json!({ "_cardSm": { "display": "grid" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions, vec![Condition::Container("@container card (min-width: 400px)".to_string())]);
        assert!(matches!(g.emit_order, ConditionEmitOrder::Aliased(510)));
    }

    #[test]
    fn registered_supports_alias_resolves() {
        let owner = TestCtxOwner::new().with_conditions();
        let styles = json!({ "_hasGrid": { "display": "grid" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let g = only_cond(&resolved);
        assert_eq!(g.conditions, vec![Condition::Supports("@supports (display: grid)".to_string())]);
        assert!(matches!(g.emit_order, ConditionEmitOrder::Aliased(520)));
    }

    #[test]
    fn unregistered_condition_alias_ignored() {
        let owner = TestCtxOwner::new().with_conditions();
        let styles = json!({ "_notRegistered": { "p": 8 }, "p": 4 });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.conditioned.is_empty());
        assert_eq!(resolved.declarations.len(), 1);
    }

    #[test]
    fn selector_alias_wins_over_condition_alias_same_name() {
        let mut owner = TestCtxOwner::new().with_conditions();
        owner.selector_aliases.insert("_dual".to_string(), "&:hover".to_string());
        owner.condition_aliases.insert(
            "_dual".to_string(),
            ConditionAliasEntry { value: "@media print".to_string(), order: 530, kind: "media".to_string() },
        );
        let styles = json!({ "_dual": { "color": "primary" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.pseudo_selectors.len(), 1);
        assert!(resolved.conditioned.is_empty());
    }

    #[test]
    fn value_position_condition_key_produces_no_condition_group() {
        let owner = TestCtxOwner::new().with_conditions();
        let styles = json!({ "p": { "_motionReduce": 12 } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.conditioned.is_empty());
    }

    #[test]
    fn container_establishment_longhands_emit_as_pass_through_declarations() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "containerType": "inline-size", "containerName": "card" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.conditioned.is_empty());
        let decls: Vec<(&str, &str)> = resolved
            .declarations
            .iter()
            .map(|d| (d.property.as_str(), d.value.as_str()))
            .collect();
        assert!(decls.contains(&("container-type", "inline-size")), "{decls:?}");
        assert!(decls.contains(&("container-name", "card")), "{decls:?}");
    }

    #[test]
    fn container_establishment_shorthand_emits_as_pass_through_declaration() {
        let owner = TestCtxOwner::new();
        let styles = json!({ "container": "card / inline-size" });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.declarations.len(), 1);
        assert_eq!(resolved.declarations[0].property, "container");
        assert_eq!(resolved.declarations[0].value, "card / inline-size");
    }

    #[test]
    fn condition_emission_order_alias_before_raw_and_by_registry() {
        let owner = TestCtxOwner::new().with_conditions();
        let styles = json!({
            "@supports (display: grid)": { "display": "grid" },
            "@container (min-width: 400px)": { "p": 8 },
            "_cardSm": { "display": "grid" },
            "_motionReduce": { "display": "none" },
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let ordered = resolved.conditioned_emission_order();
        assert_eq!(ordered.len(), 4);
        assert!(matches!(ordered[0].emit_order, ConditionEmitOrder::Aliased(500)));
        assert!(matches!(ordered[1].emit_order, ConditionEmitOrder::Aliased(510)));
        assert_eq!(ordered[2].conditions[0].prelude(), Some("@supports (display: grid)"));
        assert_eq!(ordered[3].conditions[0].prelude(), Some("@container (min-width: 400px)"));
    }

    #[test]
    fn nested_alias_in_alias_composes_selector() {
        let owner = TestCtxOwner::new();
        let mut aliases = SelectorAliasesMap::default();
        aliases.insert("_hover".into(), "&:hover".into());
        aliases.insert("_before".into(), "&::before".into());
        aliases.insert("_active".into(), "&:active".into());
        let owner = TestCtxOwner { selector_aliases: aliases, ..owner };
        let styles = json!({ "_hover": { "_before": { "opacity": 1 } }, "_active": { "_before": { "opacity": 0.5 } } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let hover: Vec<_> = resolved.pseudo_selectors.iter().filter(|(s, _, _)| s == "&:hover::before").collect();
        assert_eq!(hover.len(), 1, "composed :hover::before entry: {:?}", resolved.pseudo_selectors);
        assert_eq!(hover[0].1[0].property, "content");
        assert!(hover[0].1.iter().any(|d| d.property == "opacity" && d.value == "1"));
        let hi = resolved.pseudo_selectors.iter().position(|(s, _, _)| s == "&:hover::before").unwrap();
        let ai = resolved.pseudo_selectors.iter().position(|(s, _, _)| s == "&:active::before").unwrap();
        assert!(hi < ai);
        assert!(!resolved.pseudo_selectors.iter().any(|(s, d, _)| s == "&:hover" && d.iter().any(|x| x.property == "opacity")));
    }

    #[test]
    fn nested_raw_descendant_with_alias_and_reverse() {
        let owner = TestCtxOwner::new();
        let mut aliases = SelectorAliasesMap::default();
        aliases.insert("_hover".into(), "&:hover".into());
        let owner = TestCtxOwner { selector_aliases: aliases, ..owner };
        let styles = json!({
            "& .icon": { "_hover": { "color": "primary" } },
            "_hover": { "& .icon2": { "color": "primary" } }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.pseudo_selectors.iter().any(|(s, d, _)| s == "& .icon:hover" && d[0].value == "var(--colors-primary)"));
        assert!(resolved.pseudo_selectors.iter().any(|(s, _, _)| s == "&:hover .icon2"));
    }

    #[test]
    fn nested_condition_inside_selector_and_reverse() {
        let owner = TestCtxOwner::new();
        let mut aliases = SelectorAliasesMap::default();
        aliases.insert("_hover".into(), "&:hover".into());
        let owner = TestCtxOwner { selector_aliases: aliases, ..owner };
        let styles = json!({
            "_hover": { "@container (min-width: 400px)": { "p": 16 } },
            "@supports (display: grid)": { "_hover": { "p": 8 } }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.conditioned.len(), 2);
        let container = resolved.conditioned.iter().find(|g| matches!(g.conditions.as_slice(), [Condition::Container(_)])).unwrap();
        assert_eq!(container.selector.as_deref(), Some("&:hover"));
        assert_eq!(container.declarations[0].value, "1rem");
        let supports = resolved.conditioned.iter().find(|g| matches!(g.conditions.as_slice(), [Condition::Supports(_)])).unwrap();
        assert_eq!(supports.selector.as_deref(), Some("&:hover"));
        assert_eq!(supports.declarations[0].value, "0.5rem");
    }

    #[test]
    fn nested_stacked_conditions_outermost_first() {
        let owner = TestCtxOwner::new();
        let styles = json!({
            "@supports (display: grid)": { "@container (min-width: 400px)": { "display": "grid" } }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert_eq!(resolved.conditioned.len(), 1);
        let g = &resolved.conditioned[0];
        assert!(matches!(g.conditions.as_slice(), [Condition::Supports(_), Condition::Container(_)]));
        assert_eq!(g.emit_order, ConditionEmitOrder::Raw(0));
        assert!(g.selector.is_none());
    }

    #[test]
    fn nested_responsive_map_inside_condition_block() {
        let owner = TestCtxOwner::new();
        let styles = json!({
            "@container (min-width: 400px)": { "fontSize": { "_": "14px", "sm": "16px" } }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        let base = resolved.conditioned.iter().find(|g| g.conditions.len() == 1).unwrap();
        assert!(base.declarations.iter().any(|d| d.property == "font-size" && d.value == "14px"));
        let nested = resolved.conditioned.iter().find(|g| g.conditions.len() == 2).unwrap();
        assert!(matches!(&nested.conditions[1], Condition::Breakpoint(bp) if bp == "sm"));
        assert_eq!(nested.declarations[0].value, "16px");
        assert_eq!(nested.emit_order, ConditionEmitOrder::Raw(0));
        let base_idx = resolved.conditioned.iter().position(|g| g.conditions.len() == 1).unwrap();
        let nested_idx = resolved.conditioned.iter().position(|g| g.conditions.len() == 2).unwrap();
        assert!(base_idx < nested_idx, "base group must precede its breakpoint override");
    }

    #[test]
    fn nested_responsive_map_inside_selector_block() {
        let owner = TestCtxOwner::new();
        let mut aliases = SelectorAliasesMap::default();
        aliases.insert("_hover".into(), "&:hover".into());
        let owner = TestCtxOwner { selector_aliases: aliases, ..owner };
        let styles = json!({ "_hover": { "p": { "_": 8, "sm": 16 } } });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.pseudo_selectors.iter().any(|(s, d, _)| s == "&:hover" && d[0].value == "0.5rem"));
        let groups: Vec<_> = resolved.breakpoint_selector_groups().collect();
        assert_eq!(groups.len(), 1);
        assert_eq!(groups[0].0, "sm");
        assert_eq!(groups[0].1, "&:hover");
        assert_eq!(groups[0].2[0].value, "1rem");
    }

    #[test]
    fn split_top_level_commas_tracks_depth_and_quotes() {
        assert_eq!(split_top_level_commas(":hover,:focus"), vec![":hover", ":focus"]);
        assert_eq!(
            split_top_level_commas(":is(:focus-visible, [data-focus-visible])"),
            vec![":is(:focus-visible, [data-focus-visible])"]
        );
        assert_eq!(
            split_top_level_commas("[data-label=\"a,b\"]"),
            vec!["[data-label=\"a,b\"]"]
        );
        assert_eq!(
            split_top_level_commas("[data-label='a,b'],x"),
            vec!["[data-label='a,b']", "x"]
        );
        assert_eq!(
            split_top_level_commas(":has(+ [data-part=\"trailing\"]),:last-child"),
            vec![":has(+ [data-part=\"trailing\"])", ":last-child"]
        );
        assert_eq!(split_top_level_commas("a\\,b"), vec!["a\\,b"]);
        assert_eq!(split_top_level_commas(""), vec![""]);
        assert_eq!(split_top_level_commas("a,"), vec!["a", ""]);
    }

    #[test]
    fn split_top_level_commas_swallows_the_tail_of_unbalanced_input() {
        assert_eq!(split_top_level_commas("[a=\"x,y"), vec!["[a=\"x,y"]);
        assert_eq!(split_top_level_commas(":is(a,b"), vec![":is(a,b"]);
        assert_eq!(split_top_level_commas("a\\"), vec!["a\\"]);
        assert_eq!(split_top_level_commas("a),b"), vec!["a)", "b"]);
    }

    #[test]
    fn first_top_level_branch_matches_the_full_split() {
        for input in [
            ":hover,:focus",
            ":is(:hover, [data-disabled]),x",
            " p + ul, ul + p",
            "[data-label=\"a,b\"]",
            "",
            "a,",
            "[a=\"x,y",
        ] {
            assert_eq!(
                first_top_level_branch(input),
                split_top_level_commas(input)[0],
                "input: {input:?}"
            );
        }
    }

    #[test]
    fn normalize_pseudo_selector_keeps_descendant_combinators() {
        assert_eq!(
            normalize_pseudo_selector("& p + ul, & ul + p"),
            "& p + ul,& ul + p"
        );
        assert_eq!(normalize_pseudo_selector("& strong, & b"), "& strong,& b");
        assert_eq!(
            normalize_pseudo_selector("& tr > *:last-child, & tr > *:has(+ [data-part=\"trailing\"])"),
            "& tr > *:last-child,& tr > *:has(+ [data-part=\"trailing\"])"
        );
    }

    #[test]
    fn normalize_pseudo_selector_ampersand_adjacent_list_has_no_artifact_space() {
        assert_eq!(
            normalize_pseudo_selector("&:hover, &[data-x]"),
            "&:hover,&[data-x]"
        );
        assert_eq!(
            normalize_pseudo_selector("&:disabled, &[disabled]"),
            "&:disabled,&[disabled]"
        );
        assert_eq!(
            normalize_pseudo_selector(
                "&:disabled, &[disabled], &[aria-disabled=\"true\"], &[data-disabled]"
            ),
            "&:disabled,&[disabled],&[aria-disabled=\"true\"],&[data-disabled]"
        );
    }

    #[test]
    fn normalize_pseudo_selector_preserves_functional_and_quoted_commas() {
        assert_eq!(
            normalize_pseudo_selector("& [data-part=\"add-row\"] :is(:focus-visible, [data-focus-visible])"),
            "& [data-part=\"add-row\"] :is(:focus-visible, [data-focus-visible])"
        );
        assert_eq!(
            normalize_pseudo_selector("&[data-pinned]:is([data-active=\"true\"], [data-mode=\"edit\"])"),
            "&[data-pinned]:is([data-active=\"true\"], [data-mode=\"edit\"])"
        );
        assert_eq!(
            normalize_pseudo_selector("&[data-label=\"a,b\"]"),
            "&[data-label=\"a,b\"]"
        );
    }

    #[test]
    fn compose_selectors_does_not_cartesian_functional_arguments() {
        assert_eq!(
            compose_selectors("&:hover", "& .x:is(a, b)"),
            "&:hover .x:is(a, b)"
        );
        assert_eq!(
            compose_selectors("&:hover,&:focus", "& .a, & .b"),
            "&:hover .a,&:focus .a,&:hover .b,&:focus .b"
        );
        assert_eq!(
            compose_selectors("& .icon", "&:hover"),
            "& .icon:hover"
        );
    }

    #[test]
    fn nested_depth_eight_composes_without_loss() {
        let owner = TestCtxOwner::new();
        let styles = json!({
            "&:a1": { "&:a2": { "&:a3": { "&:a4": { "&:a5": { "&:a6": { "&:a7": { "&:a8": { "color": "primary" } } } } } } } }
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), true);
        assert!(resolved.pseudo_selectors.iter().any(|(s, d, _)| s == "&:a1:a2:a3:a4:a5:a6:a7:a8" && d[0].value == "var(--colors-primary)"));
    }

    /// `tone` is declared under a prefix; `acme-tone` is declared too, so it
    /// is never an alias; `gap`'s final spelling `acme-gap` is. The theme's
    /// `colors.brand` already holds a final name, as system load leaves it.
    fn prefixed_owner() -> TestCtxOwner {
        let mut owner = TestCtxOwner::new();
        owner.contextual_vars = serde_json::from_str(
            r#"{"colors":[{"name":"tone","var":"acme-tone"},{"name":"acme-tone","var":"acme-acme-tone"}],
                "space":[{"name":"gap","var":"acme-gap"}]}"#,
        )
        .unwrap();
        owner.theme.insert("colors.brand".into(), "var(--acme-tone, red)".into());
        let base = owner.config["color"].clone();
        owner.config.insert(
            "tint".into(),
            PropConfig { property: "--tone".into(), current_var: Some("--tone".into()), ..base },
        );
        owner
    }

    fn declarations_of(resolved: &ResolvedStyles) -> Vec<String> {
        resolved.declarations.iter().map(|d| format!("{}: {}", d.property, d.value)).collect()
    }

    #[test]
    fn declared_names_take_their_final_name_wherever_they_are_written() {
        let owner = prefixed_owner();
        let styles = json!({
            "color": "tone",
            "p": "acme-gap",
            "outlineColor": "tone",
            "caretColor": "brand",
            "--tone": "red",
            "--acme-tone": "blue",
            "--other": "var(--tone, var(--gap, 1px))",
            "transition": "--tone 1s, --other 2s",
            "content": "\"var(--tone)\"",
            "tint": "red",
            "--mix": "{colors.brand}",
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), false);
        let declarations = declarations_of(&resolved);
        for expected in [
            "color: var(--acme-tone)",
            "padding: var(--acme-gap)",
            "outline-color: var(--acme-tone)",
            "caret-color: var(--acme-tone, red)",
            "--acme-tone: red",
            "--acme-acme-tone: blue",
            "--other: var(--acme-tone, var(--acme-gap, 1px))",
            "transition: --acme-tone 1s, --other 2s",
            "content: \"var(--tone)\"",
            "--mix: var(--acme-tone, red)",
        ] {
            assert!(declarations.iter().any(|d| d == expected), "missing `{expected}` in {declarations:#?}");
        }
        assert!(
            !declarations.iter().any(|d| d.starts_with("--tone") || d.contains("acme-acme-acme")),
            "{declarations:#?}"
        );
        assert!(declarations.iter().any(|d| d == "--acme-tone: red"), "{declarations:#?}");
    }

    #[test]
    fn a_strict_scale_admits_the_declared_and_the_final_spelling() {
        let mut owner = prefixed_owner();
        owner.config.get_mut("p").unwrap().strict = Some(true);
        let ctx = owner.ctx();
        let p = &owner.config["p"];
        for admitted in [json!("gap"), json!("acme-gap")] {
            assert!(strict_token_misses(p, &admitted, &ctx).is_empty(), "{admitted}");
        }
        assert!(!strict_token_misses(p, &json!("acme-acme-gap"), &ctx).is_empty());
    }

    #[test]
    fn a_style_query_names_the_final_property() {
        let owner = prefixed_owner();
        let styles = json!({ "@container style(--tone: dark)": { "--gap": "2px" } });
        let resolved = resolve_styles(&styles, &owner.ctx(), false);
        let group = &resolved.conditioned[0];
        assert_eq!(group.conditions, [Condition::Container("@container style(--acme-tone: dark)".into())]);
        assert_eq!(group.declarations[0].property, "--acme-gap");
    }

    /// Contract: a `firstThatWorks` value declares its preferred member
    /// last, so it wins where supported, and folds its first run of bare
    /// `var()` members into one nested fallback, dropping what follows it.
    #[test]
    fn first_that_works_declares_the_preferred_member_last_and_folds_a_variable_run() {
        let owner = TestCtxOwner::new();
        let styles = json!({
            "position": { "$animus.firstThatWorks": ["sticky", "-webkit-sticky", "fixed"] },
            "outlineColor": { "$animus.firstThatWorks": ["color-mix(in srgb, red 20%, blue)", "var(--a)", "var(--b)", "red", "green"] },
            // CSS reads a function name in any case.
            "color": { "$animus.firstThatWorks": ["VAR(--missing)", "red"] },
        });
        assert_eq!(
            declarations_of(&resolve_styles(&styles, &owner.ctx(), false)),
            [
                "color: var(--missing, red)",
                "position: fixed",
                "position: -webkit-sticky",
                "position: sticky",
                "outline-color: var(--a, var(--b, red))",
                "outline-color: color-mix(in srgb, red 20%, blue)",
            ]
        );
    }

    #[test]
    fn a_keyframe_sets_the_final_property() {
        let owner = prefixed_owner();
        let block = json!({ "name": "pulse", "frames": { "to": { "--tone": "var(--gap)" } } });
        assert_eq!(
            resolve_keyframes_block(&block, &owner.ctx()),
            "@keyframes pulse {\n  to {\n    --acme-tone: var(--acme-gap);\n  }\n}"
        );
    }

    #[test]
    fn the_legacy_string_form_resolves_exactly_as_before() {
        let mut owner = TestCtxOwner::new();
        owner.contextual_vars = serde_json::from_str(r#"{"colors":["tone"],"space":["gap"]}"#).unwrap();
        let styles = json!({
            "color": "tone",
            "p": "gap",
            "--tone": "red",
            "--other": "var(--tone, var(--gap, 1px))",
            "transition": "--tone 1s",
            "@container style(--tone: dark)": { "--gap": "2px" },
        });
        let resolved = resolve_styles(&styles, &owner.ctx(), false);
        assert_eq!(
            declarations_of(&resolved),
            [
                "padding: var(--gap)",
                "color: var(--tone)",
                "--tone: red",
                "--other: var(--tone, var(--gap, 1px))",
                "transition: --tone 1s",
            ]
        );
        assert_eq!(
            resolved.conditioned[0].conditions,
            [Condition::Container("@container style(--tone: dark)".into())]
        );
    }
}
