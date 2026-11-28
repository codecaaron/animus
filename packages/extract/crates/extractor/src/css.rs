//! `@layer`-structured CSS generation with deterministic ordering: sorted
//! component ids, sorted declarations, topological cascade ranks.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fmt::Write;
use std::sync::{Arc, LazyLock};

use rustc_hash::{FxHashMap, FxHashSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::declarations::{breakpoint_of, record_key, DeclarationBinding, DeclarationNames};
use crate::theme::{AuthoredOrigin, Condition, ConditionedGroup, CssDeclaration, PropConfigMap, ResolveContext, ResolvedStyles, SelectorGroup, Suppliers, TransformFailure, TransformFailureSink, first_top_level_branch, is_responsive_value, resolve_styles, split_top_level_commas, unresolved_alias_spans};

/// The unitless property names, the style-key vendor prefixes and the
/// single-length properties of `@animus-ui/properties`, written by
/// `packages/extract/scripts/property-table.ts`.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PropertyTable {
    unitless: FxHashSet<String>,
    vendor_prefixes: Vec<(String, String)>,
    zero_lengths: FxHashSet<String>,
}

static PROPERTY_TABLE: LazyLock<PropertyTable> = LazyLock::new(|| {
    serde_json::from_str(include_str!("property_table.json"))
        .expect("property_table.json is generated valid JSON")
});

/// Whether a strict scale on `property`, a style key, admits zero beside its
/// keys: only where the property's value is a single length.
pub(crate) fn is_zero_length_property(property: &str) -> bool {
    PROPERTY_TABLE.zero_lengths.contains(property)
}

/// The CSS property a style key names: a custom property
/// (`--leadingVisual-size`) exactly as written, a vendor-prefixed key
/// (`WebkitLineClamp`, `msFlex`) with its leading hyphen, and any other
/// camelCase key hyphenated.
pub(crate) fn css_property_name(key: &str) -> String {
    if key.starts_with("--") {
        return key.to_string();
    }
    // A key's name depends on the key and the property table alone.
    thread_local! {
        static NAMES: std::cell::RefCell<rustc_hash::FxHashMap<String, String>> = Default::default();
    }
    if let Some(name) = NAMES.with(|names| names.borrow().get(key).cloned()) {
        return name;
    }
    let name = uncached_css_property_name(key);
    NAMES.with(|names| {
        let mut names = names.borrow_mut();
        // A long-lived process sees ever more keys: start over at a bound.
        if names.len() >= 4096 {
            names.clear();
        }
        names.insert(key.to_string(), name.clone());
    });
    name
}

fn uncached_css_property_name(key: &str) -> String {
    let vendor = PROPERTY_TABLE.vendor_prefixes.iter().find_map(|(vendor, prefix)| {
        let rest = key.strip_prefix(vendor.as_str())?;
        rest.starts_with(|c: char| c.is_uppercase()).then_some((prefix, rest))
    });
    match vendor {
        Some((prefix, rest)) => format!("{prefix}{}", hyphenated(rest)),
        None => hyphenated(key),
    }
}

/// A camelCase name with each capital but a leading one lowercased behind a
/// hyphen: the rest of a property key, and generated variable and class
/// name segments (`--animus-gutter`), which are not property names.
pub(crate) fn hyphenated(s: &str) -> String {
    let mut result = String::with_capacity(s.len() + 4);
    for (i, ch) in s.chars().enumerate() {
        if ch.is_uppercase() {
            if i > 0 {
                result.push('-');
            }
            result.push(ch.to_lowercase().next().unwrap());
        } else {
            result.push(ch);
        }
    }
    result
}

/// A prop or member name as a runtime slot-name segment: injective, and
/// ended by `_`, its only `_`, so nothing appended after it (`--keep`,
/// `-{breakpoint}`, a member or a key) makes two slots' names equal. A name
/// of ASCII letters and digits reads as its kebab spelling, with a leading
/// hyphen when it starts uppercase (`stackSm` → `stack-sm_`, `WebkitBoxFlex`
/// → `-webkit-box-flex_`); any other name is `--` and the hex of its UTF-8
/// bytes (`a-b` → `--612d62_`).
pub fn slot_segment(name: &str) -> String {
    let mut segment = String::with_capacity(name.len() + 4);
    if is_plain_name(name) {
        for ch in name.chars() {
            if ch.is_ascii_uppercase() {
                segment.push('-');
            }
            segment.push(ch.to_ascii_lowercase());
        }
    } else {
        segment.push_str("--");
        for byte in name.bytes() {
            let _ = write!(segment, "{byte:02x}");
        }
    }
    segment.push('_');
    segment
}

/// Compound `index`'s class under the component class `class`, which the
/// runtime derives the same way, so a config omits it wherever it equals this.
pub fn compound_class(class: &str, index: usize) -> String {
    format!("{class}--compound-{index}")
}

/// A value prop's slot variable and slot class under `scope` (empty for a
/// system prop's). The runtime derives the same pair from the scope a config
/// ships, so a config omits the pair wherever it equals this one.
pub fn slot_names(prefix: &str, prop: &str, scope: &str) -> (String, String) {
    let segment = slot_segment(prop);
    (format!("--{prefix}-{segment}{scope}"), format!("{prefix}-dyn-{segment}{scope}"))
}

/// A component's binding as the slot-name segment after its prop's: as
/// written when it is ASCII letters and digits (`Button` → `Button_`), and
/// otherwise as `slot_segment` writes such a name (`Track$1` →
/// `--547261636b2431_`).
pub fn binding_segment(binding: &str) -> String {
    if is_plain_name(binding) { format!("{binding}_") } else { slot_segment(binding) }
}

pub(crate) fn is_plain_name(name: &str) -> bool {
    name.starts_with(|ch: char| ch.is_ascii_alphabetic()) && name.chars().all(|ch| ch.is_ascii_alphanumeric())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CssSheets {
    pub declaration: String,
    #[serde(default)]
    pub global: String,
    pub base: String,
    pub variants: String,
    pub compounds: String,
    pub states: String,
    pub system: String,
    pub custom: String,
}

impl CssSheets {
    /// The sheet holding a layer's block; `None` for a layer the engine
    /// writes no sheet for.
    pub fn of_layer(&self, layer: &str) -> Option<&String> {
        [
            ("global", &self.global),
            ("base", &self.base),
            ("variants", &self.variants),
            ("compounds", &self.compounds),
            ("states", &self.states),
            ("system", &self.system),
            ("custom", &self.custom),
        ]
        .into_iter()
        .find_map(|(name, sheet)| (layer_name(name) == layer).then_some(sheet))
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PerComponentSheets {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub variants: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compounds: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub states: Option<String>,
    /// Rules a compose family emits for this child slot, in the variants
    /// layer's `composed` sublayer.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub composed_variants: Option<String>,
    /// Rules a compose family emits for this child slot, after the flat
    /// compound rules.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub composed_compounds: Option<String>,
}

pub struct CssFragmentStore {
    pub base: Vec<(String, String)>,
    pub variants: Vec<(String, String)>,
    pub compounds: Vec<(String, String)>,
    pub states: Vec<(String, String)>,
    pub base_index: FxHashMap<String, usize>,
    pub variants_index: FxHashMap<String, usize>,
    pub compounds_index: FxHashMap<String, usize>,
    pub states_index: FxHashMap<String, usize>,
    pub total_base_bytes: usize,
    pub total_variants_bytes: usize,
    pub total_compounds_bytes: usize,
    pub total_states_bytes: usize,
}

impl Default for CssFragmentStore {
    fn default() -> Self {
        Self::new()
    }
}

impl CssFragmentStore {
    pub fn new() -> Self {
        Self {
            base: Vec::new(),
            variants: Vec::new(),
            compounds: Vec::new(),
            states: Vec::new(),
            base_index: FxHashMap::default(),
            variants_index: FxHashMap::default(),
            compounds_index: FxHashMap::default(),
            states_index: FxHashMap::default(),
            total_base_bytes: 0,
            total_variants_bytes: 0,
            total_compounds_bytes: 0,
            total_states_bytes: 0,
        }
    }

    pub fn to_per_component_map(&self) -> HashMap<String, PerComponentSheets> {
        let mut map: HashMap<String, PerComponentSheets> = HashMap::new();
        for (id, css) in &self.base {
            map.entry(id.clone()).or_default().base = Some(css.clone());
        }
        for (id, css) in &self.variants {
            map.entry(id.clone()).or_default().variants = Some(css.clone());
        }
        for (id, css) in &self.compounds {
            map.entry(id.clone()).or_default().compounds = Some(css.clone());
        }
        for (id, css) in &self.states {
            map.entry(id.clone()).or_default().states = Some(css.clone());
        }
        map
    }

    pub fn concat_base(&self) -> String {
        let mut out = String::with_capacity(self.total_base_bytes);
        for (_, css) in &self.base {
            out.push_str(css);
        }
        out
    }

    pub fn concat_variants(&self) -> String {
        let mut out = String::with_capacity(self.total_variants_bytes);
        for (_, css) in &self.variants {
            out.push_str(css);
        }
        out
    }

    pub fn concat_compounds(&self) -> String {
        let mut out = String::with_capacity(self.total_compounds_bytes);
        for (_, css) in &self.compounds {
            out.push_str(css);
        }
        out
    }

    pub fn concat_states(&self) -> String {
        let mut out = String::with_capacity(self.total_states_bytes);
        for (_, css) in &self.states {
            out.push_str(css);
        }
        out
    }
}

#[derive(Debug, Clone)]
pub struct BreakpointMap {
    pub breakpoints: FxHashMap<String, u32>,
}

impl BreakpointMap {
    pub fn new(breakpoints: FxHashMap<String, u32>) -> Self {
        Self { breakpoints }
    }

    pub fn media_query(&self, bp: &str) -> Option<String> {
        self.breakpoints
            .get(bp)
            .map(|px| format!("@media (min-width: {}px)", px))
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ComponentCss {
    pub class_name: String,
    pub base: Option<ResolvedStyles>,
    pub variants: Vec<VariantCss>,
    /// The order the variant rules are written in, as (axis, option), with
    /// `None` for the axis's default rule; empty for each axis's options
    /// then its default, in `variants` order. An extension sets it: what it
    /// inherits unchanged keeps its parent's order, and what it adds or
    /// changes follows.
    pub variant_order: Vec<(String, Option<String>)>,
    pub compounds: Vec<ResolvedStyles>,
    pub states: Vec<(String, ResolvedStyles)>,
}

impl ComponentCss {
    /// The variant rules in the order they are written: each rule's
    /// selector class and styles.
    pub fn variant_rules(&self) -> Vec<(String, &ResolvedStyles)> {
        self.ordered_variant_rules()
            .into_iter()
            .map(|(variant, option, styles)| {
                let suffix = option.unwrap_or("default");
                (format!("{}--{}-{}", self.class_name, variant.prop, suffix), styles)
            })
            .collect()
    }

    /// Each variant rule in the order it is written: its axis, its option
    /// (`None` for the axis's default rule) and its styles.
    pub fn ordered_variant_rules(&self) -> Vec<(&VariantCss, Option<&str>, &ResolvedStyles)> {
        let natural = natural_variant_order(&self.variants);
        let mut written: FxHashSet<(&str, Option<&str>)> = FxHashSet::default();
        let mut rules = Vec::new();
        // An entry no longer present (a pruned option) writes nothing, and
        // a rule the order leaves out still follows, in `variants` order.
        for (prop, option) in self.variant_order.iter().chain(&natural) {
            let Some(variant) = self.variants.iter().find(|variant| variant.prop == *prop) else { continue };
            let Some((name, styles)) = (match option {
                Some(option) => variant.options.iter().find(|(name, _)| name == option),
                None => variant.default_option.as_ref().and_then(|default| variant.options.iter().find(|(name, _)| name == default)),
            }) else {
                continue;
            };
            let option = option.as_ref().map(|_| name.as_str());
            if !written.insert((variant.prop.as_str(), option)) {
                continue;
            }
            rules.push((variant, option, styles));
        }
        rules
    }
}

/// Each axis's options, then its default rule, in `variants` order.
pub fn natural_variant_order(variants: &[VariantCss]) -> Vec<(String, Option<String>)> {
    variants
        .iter()
        .flat_map(|variant| {
            variant
                .options
                .iter()
                .map(|(name, _)| (variant.prop.clone(), Some(name.clone())))
                .chain(variant.default_option.as_ref().map(|_| (variant.prop.clone(), None)))
        })
        .collect()
}

#[derive(Debug, Clone, PartialEq)]
pub struct VariantCss {
    pub prop: String,
    pub options: Vec<(String, ResolvedStyles)>,
    pub default_option: Option<String>,
}

/// Layers are namespaced under `anm-` so they cannot collide with another
/// framework's layer names; a dash (not a dot) keeps the layers flat.
const LAYER_PREFIX: &str = "anm";

/// `.{class}` with the class name serialized as a CSS identifier, so a
/// binding (`trackClass$1`) or option name (`md:flex-row`) holding a
/// character CSS reads as syntax stays one class: the element's class
/// attribute carries the raw name. Plain names come back unchanged.
fn class_selector(class: &str) -> String {
    let mut selector = String::with_capacity(class.len() + 1);
    selector.push('.');
    let after_hyphen = class.starts_with('-');
    for (index, c) in class.chars().enumerate() {
        let leading_digit = c.is_ascii_digit() && (index == 0 || (index == 1 && after_hyphen));
        match c {
            '\0' => selector.push('\u{fffd}'),
            c if c.is_ascii_control() || leading_digit => write!(selector, "\\{:x} ", c as u32).unwrap(),
            '-' if class.len() == 1 => selector.push_str("\\-"),
            c if c.is_ascii_alphanumeric() || matches!(c, '-' | '_') || !c.is_ascii() => selector.push(c),
            c => {
                selector.push('\\');
                selector.push(c);
            }
        }
    }
    selector
}

pub fn layer_name(name: &str) -> String {
    format!("{}-{}", LAYER_PREFIX, name)
}

pub fn wrap_layer(name: &str, content: &str) -> String {
    format!("@layer {} {{\n{}}}\n", layer_name(name), content)
}

/// The cascade layer order, outermost first. Its one definition is
/// `ANIMUS_LAYERS` in `packages/extract/pipeline/assemble-stylesheet.ts`;
/// `packages/extract/scripts/layer-order.ts --write` writes it here.
pub fn layer_order() -> &'static [String] {
    static ORDER: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();
    ORDER.get_or_init(|| {
        serde_json::from_str(include_str!("layer_order.json")).expect("layer_order.json is generated valid JSON")
    })
}

/// The leading statement that fixes the layer order before any block.
fn layer_declaration() -> String {
    format!("@layer {};", layer_order().join(", "))
}

/// `components` arrive in emission order, each with its `file::binding` id.
pub fn generate_css_sheets_ordered(
    components: &[(String, ComponentCss)],
    breakpoints: &BreakpointMap,
) -> (CssSheets, CssFragmentStore) {
    let mut fragments = CssFragmentStore::new();
    // Copies of one definition share a class and prune alike: the first
    // writes their CSS.
    let mut written: FxHashSet<&str> = FxHashSet::default();

    for (id, component) in components {
        if !written.insert(component.class_name.as_str()) {
            continue;
        }
        if let Some(base) = &component.base {
            let mut frag = String::with_capacity(512);
            write_rule_block(&mut frag, &component.class_name, base, breakpoints);
            if !frag.is_empty() {
                fragments.total_base_bytes += frag.len();
                let idx = fragments.base.len();
                fragments.base_index.insert(id.clone(), idx);
                fragments.base.push((id.clone(), frag));
            }
        }

        if !component.variants.is_empty() {
            let mut frag = String::with_capacity(512);
            for (selector, styles) in component.variant_rules() {
                write_rule_block(&mut frag, &selector, styles, breakpoints);
            }
            if !frag.is_empty() {
                fragments.total_variants_bytes += frag.len();
                let idx = fragments.variants.len();
                fragments.variants_index.insert(id.clone(), idx);
                fragments.variants.push((id.clone(), frag));
            }
        }

        if !component.compounds.is_empty() {
            let mut frag = String::with_capacity(512);
            for (index, styles) in component.compounds.iter().enumerate() {
                let selector = compound_class(&component.class_name, index);
                write_rule_block(&mut frag, &selector, styles, breakpoints);
            }
            if !frag.is_empty() {
                fragments.total_compounds_bytes += frag.len();
                let idx = fragments.compounds.len();
                fragments.compounds_index.insert(id.clone(), idx);
                fragments.compounds.push((id.clone(), frag));
            }
        }

        if !component.states.is_empty() {
            let mut frag = String::with_capacity(512);
            for (state_name, styles) in &component.states {
                let selector = format!("{}--{}", component.class_name, state_name);
                write_rule_block(&mut frag, &selector, styles, breakpoints);
            }
            if !frag.is_empty() {
                fragments.total_states_bytes += frag.len();
                let idx = fragments.states.len();
                fragments.states_index.insert(id.clone(), idx);
                fragments.states.push((id.clone(), frag));
            }
        }
    }

    let declaration = format!("{}\n", layer_declaration());

    let base_content = fragments.concat_base();
    let base = if !base_content.is_empty() {
        wrap_layer("base", &base_content)
    } else {
        String::new()
    };

    let variants_content = fragments.concat_variants();
    let variants = if !variants_content.is_empty() {
        wrap_layer("variants", &variants_content)
    } else {
        String::new()
    };

    let compounds_content = fragments.concat_compounds();
    let compounds = if !compounds_content.is_empty() {
        wrap_layer("compounds", &compounds_content)
    } else {
        String::new()
    };

    let states_content = fragments.concat_states();
    let states = if !states_content.is_empty() {
        wrap_layer("states", &states_content)
    } else {
        String::new()
    };

    let sheets = CssSheets {
        declaration,
        global: String::new(),
        base,
        variants,
        compounds,
        states,
        system: String::new(),
        custom: String::new(),
    };

    (sheets, fragments)
}

fn write_rule_block(
    output: &mut String,
    selector: &str,
    styles: &ResolvedStyles,
    breakpoints: &BreakpointMap,
) {
    write_style_rules(output, &[class_selector(selector)], styles, breakpoints);
}

pub(crate) fn pseudo_sort_order(selector: &str) -> u32 {
    let first = crate::selector_subject::subject_suffix(
        first_top_level_branch(selector),
    )
    .trim();
    let exact = match first {
        ":link" => 10,
        ":visited" => 20,
        ":hover" => 30,
        ":focus-within" => 40,
        ":focus" => 50,
        ":focus-visible" => 60,
        ":active" => 70,
        ":target" => 80,
        _ if first.contains(":checked") || first.contains("[aria-checked") || first.contains("[data-checked") => 100,
        _ if first.contains(":invalid") || first.contains("[aria-invalid") || first.contains("[data-invalid") => 110,
        _ if first.contains(":required") || first.contains("[aria-required") => 120,
        _ if first.contains(":read-only") || first.contains("[aria-readonly") || first.contains("[data-readonly") => 130,
        _ if first.contains("[aria-expanded") || first.contains("[data-expanded") => 140,
        _ if first.contains("[aria-selected") || first.contains("[data-selected") => 150,
        _ if first.contains("[aria-pressed") || first.contains("[data-pressed") => 160,
        _ if first.contains(":disabled") || first.contains("[disabled") || first.contains("[aria-disabled") || first.contains("[data-disabled") => 200,
        "::before" => 300,
        "::after" => 310,
        "::placeholder" => 320,
        "::selection" => 330,
        ":first-child" => 400,
        ":last-child" => 410,
        _ if first.contains("nth-child(even)") => 420,
        _ if first.contains("nth-child(odd)") => 430,
        ":empty" => 440,
        _ => 900,
    };
    if exact != 900 {
        return exact;
    }
    const KNOWN_HEADS: &[(&str, u32)] = &[
        (":focus-within", 40),
        (":focus-visible", 60),
        (":first-child", 400),
        (":last-child", 410),
        ("::placeholder", 320),
        ("::selection", 330),
        ("::before", 300),
        ("::after", 310),
        (":visited", 20),
        (":hover", 30),
        (":active", 70),
        (":target", 80),
        (":focus", 50),
        (":empty", 440),
        (":link", 10),
    ];
    let mut best: Option<(usize, u32)> = None;
    for (head, ord) in KNOWN_HEADS {
        if first.starts_with(head)
            && first.len() > head.len()
            && best.is_none_or(|(len, _)| head.len() > len)
        {
            best = Some((head.len(), *ord));
        }
    }
    best.map_or(900, |(_, ord)| ord)
}

fn format_pseudo_selector(class: &str, pseudo: &str) -> String {
    format_composed_pseudo(&class_selector(class), pseudo)
}

fn write_declarations(output: &mut String, selector: &str, declarations: &[CssDeclaration]) {
    writeln!(output, "  {} {{", selector).unwrap();
    for decl in declarations {
        writeln!(output, "    {}: {};", decl.property, decl.value).unwrap();
    }
    writeln!(output, "  }}").unwrap();
}

fn write_declarations_indented(
    output: &mut String,
    selector: &str,
    declarations: &[CssDeclaration],
    indent: usize,
) {
    let pad = " ".repeat(indent);
    writeln!(output, "{}{} {{", pad, selector).unwrap();
    for decl in declarations {
        writeln!(output, "{}  {}: {};", pad, decl.property, decl.value).unwrap();
    }
    writeln!(output, "{}}}", pad).unwrap();
}

fn write_condition_blocks(
    output: &mut String,
    inner_selectors: &[String],
    styles: &ResolvedStyles,
    breakpoints: &BreakpointMap,
) {
    for group in styles.conditioned_emission_order() {
        write_condition_block(output, inner_selectors, group, &group.declarations, breakpoints);
    }
}

fn write_condition_block(
    output: &mut String,
    inner_selectors: &[String],
    group: &ConditionedGroup,
    declarations: &[CssDeclaration],
    breakpoints: &BreakpointMap,
) {
    if declarations.is_empty() {
        return;
    }
    // A scope's start names each rule's own selector, so each inner selector
    // takes a wrapper of its own, and within it the rule is the scope root.
    let subjects: Vec<Option<&String>> = if group.conditions.iter().any(crate::theme::Condition::is_scope) {
        inner_selectors.iter().map(Some).collect()
    } else {
        vec![None]
    };
    for subject in subjects {
        let preludes = match subject {
            Some(subject) => crate::theme::condition_preludes(&group.conditions, subject, |bp| breakpoints.media_query(bp)),
            None => group
                .conditions
                .iter()
                .map(|condition| match condition {
                    crate::theme::Condition::Breakpoint(bp) => breakpoints.media_query(bp),
                    other => other.prelude().map(str::to_string),
                })
                .collect(),
        };
        let Some(preludes) = preludes.filter(|preludes| !preludes.is_empty()) else {
            return;
        };
        for (depth, prelude) in preludes.iter().enumerate() {
            writeln!(output, "{}{} {{", "  ".repeat(depth + 1), prelude).unwrap();
        }
        let decl_indent = 2 * (preludes.len() + 1);
        let inners: Vec<String> = match subject {
            Some(_) => vec![crate::theme::SCOPE_ROOT.to_string()],
            None => inner_selectors.to_vec(),
        };
        for inner in &inners {
            let sel = match &group.selector {
                Some(s) => format_composed_pseudo(inner, s),
                None => inner.clone(),
            };
            write_declarations_indented(output, &sel, declarations, decl_indent);
        }
        for depth in (0..preludes.len()).rev() {
            writeln!(output, "{}}}", "  ".repeat(depth + 1)).unwrap();
        }
    }
}

pub struct ComposeFamilyRef<'a> {
    pub root_class: &'a str,
    pub child_slots: Vec<(&'a str, &'a str)>, // (binding_name, class_name)
    pub shared_keys: &'a [String],
}

/// Composed variant rules per child slot, as (child class, rules), in
/// emission order.
pub fn generate_composed_variant_css<'a>(
    families: &[ComposeFamilyRef<'a>],
    components: &[ComponentCss],
    breakpoints: &BreakpointMap,
) -> Vec<(&'a str, String)> {
    let mut rules_by_child = Vec::new();

    let class_map: FxHashMap<&str, &ComponentCss> = components
        .iter()
        .map(|css| (css.class_name.as_str(), css))
        .collect();

    for family in families {
        let root_css = class_map.get(family.root_class);

        for &(_, child_class) in &family.child_slots {
            let Some(child_css) = class_map.get(child_class) else {
                continue;
            };

            // The shared axes' rules follow the child's own rule order, so an
            // extension's own options win inside the family as they do
            // outside it. The root's default selects one of the child's
            // options, so its rule closes the run of that axis's rules that
            // holds the option, wherever the child's own default rule sits:
            // within a run only one rule can apply.
            let mut output = String::new();
            let mut pending: Option<(&str, &ResolvedStyles)> = None;
            let rules = child_css
                .ordered_variant_rules()
                .into_iter()
                .filter(|(variant, _, _)| family.shared_keys.contains(&variant.prop));
            for (variant, option, styles) in rules {
                let Some(option_name) = option else { continue };
                if let Some((prop, default_styles)) = pending.filter(|(prop, _)| *prop != variant.prop) {
                    write_composed_default_inheritance_rule(&mut output, family.root_class, child_class, prop, default_styles, breakpoints);
                    pending = None;
                }
                write_composed_rule_pair(
                    &mut output,
                    family.root_class,
                    child_class,
                    &variant.prop,
                    option_name,
                    styles,
                    breakpoints,
                );
                let root_default = root_css
                    .and_then(|root| root.variants.iter().find(|v| v.prop == variant.prop))
                    .and_then(|root_variant| root_variant.default_option.as_deref());
                if root_default == Some(option_name) {
                    pending = Some((&variant.prop, styles));
                }
            }
            if let Some((prop, default_styles)) = pending {
                write_composed_default_inheritance_rule(&mut output, family.root_class, child_class, prop, default_styles, breakpoints);
            }
            if !output.is_empty() {
                rules_by_child.push((child_class, output));
            }
        }
    }

    rules_by_child
}

fn write_composed_rule_pair(
    output: &mut String,
    root_class: &str,
    child_class: &str,
    variant_prop: &str,
    option_name: &str,
    styles: &ResolvedStyles,
    breakpoints: &BreakpointMap,
) {
    let variant_class = format!("{}--{}-{}", root_class, variant_prop, option_name);
    let child_variant_class = format!("{}--{}-{}", child_class, variant_prop, option_name);

    let inheritance_selector = format!("{} {}", class_selector(&variant_class), class_selector(child_class));
    let override_selector = format!(
        "{} {}{}",
        class_selector(root_class),
        class_selector(child_class),
        class_selector(&child_variant_class)
    );

    write_style_rules(
        output,
        &[inheritance_selector, override_selector],
        styles,
        breakpoints,
    );
}

fn write_composed_default_inheritance_rule(
    output: &mut String,
    root_class: &str,
    child_class: &str,
    variant_prop: &str,
    styles: &ResolvedStyles,
    breakpoints: &BreakpointMap,
) {
    let default_class = format!("{}--{}-default", root_class, variant_prop);
    let inheritance_selector = format!("{} {}", class_selector(&default_class), class_selector(child_class));
    write_style_rules(
        output,
        std::slice::from_ref(&inheritance_selector),
        styles,
        breakpoints,
    );
}

/// One rule of a style block, with the declarations it writes.
enum StyleRule<'a> {
    Plain(&'a [CssDeclaration]),
    Selector(&'a str, Cow<'a, [CssDeclaration]>),
    Breakpoint(&'a str, &'a [CssDeclaration]),
    BreakpointSelector(&'a str, &'a str, Cow<'a, [CssDeclaration]>),
    Conditioned(&'a ConditionedGroup, Cow<'a, [CssDeclaration]>),
}

/// A style block's rules for each of `selectors`: its own declarations, its
/// selector groups ranked, its breakpoints by width, then its conditions,
/// except that the rules of its selector and at-rule keys, raw or aliases,
/// keep their authored order (`authored_emission_order`).
fn write_style_rules(
    output: &mut String,
    selectors: &[String],
    styles: &ResolvedStyles,
    breakpoints: &BreakpointMap,
) {
    let width = |bp: &str| breakpoints.breakpoints.get(bp).copied().unwrap_or(0);
    let mut rules: Vec<(StyleRule, Option<&AuthoredOrigin>)> = Vec::new();
    if !styles.declarations.is_empty() {
        rules.push((StyleRule::Plain(&styles.declarations), None));
    }

    let mut pseudos: Vec<&SelectorGroup> = styles.pseudo_selectors.iter().collect();
    pseudos.sort_by_key(|(sel, _, _)| pseudo_sort_order(sel));
    for (pseudo, declarations, suppliers) in pseudos {
        for (part, origin) in supplied_parts(declarations, suppliers) {
            rules.push((StyleRule::Selector(pseudo, part), origin));
        }
    }

    let mut responsive: Vec<(&String, &Vec<CssDeclaration>)> = styles.breakpoint_groups().collect();
    responsive.sort_by_key(|(bp_name, _)| width(bp_name));
    for (bp_name, declarations) in responsive {
        rules.push((StyleRule::Breakpoint(bp_name, declarations), None));
    }

    let mut responsive_selectors: Vec<(&String, &String, &ConditionedGroup)> = styles
        .conditioned
        .iter()
        .filter_map(|g| match (g.conditions.as_slice(), &g.selector) {
            ([Condition::Breakpoint(bp)], Some(sel)) => Some((bp, sel, g)),
            _ => None,
        })
        .collect();
    responsive_selectors.sort_by_key(|(bp_name, _, _)| width(bp_name));
    for (bp_name, pseudo, group) in responsive_selectors {
        for (part, origin) in supplied_parts(&group.declarations, &group.suppliers) {
            rules.push((StyleRule::BreakpointSelector(bp_name, pseudo, part), origin));
        }
    }

    for group in styles.conditioned_emission_order() {
        for (part, origin) in supplied_parts(&group.declarations, &group.suppliers) {
            rules.push((StyleRule::Conditioned(group, part), origin));
        }
    }

    let origins: Vec<Option<&AuthoredOrigin>> = rules.iter().map(|(_, origin)| *origin).collect();
    for index in authored_emission_order(&origins) {
        write_style_rule(output, selectors, &rules[index].0, breakpoints);
    }
}

fn write_style_rule(output: &mut String, selectors: &[String], rule: &StyleRule, breakpoints: &BreakpointMap) {
    match rule {
        StyleRule::Plain(declarations) => {
            for selector in selectors {
                write_declarations(output, selector, declarations);
            }
        }
        StyleRule::Selector(pseudo, declarations) => {
            if !declarations.is_empty() {
                for selector in selectors {
                    write_declarations(output, &format_composed_pseudo(selector, pseudo), declarations);
                }
            }
        }
        StyleRule::Breakpoint(bp_name, declarations) => {
            if let (Some(mq), false) = (breakpoints.media_query(bp_name), declarations.is_empty()) {
                writeln!(output, "  {} {{", mq).unwrap();
                for selector in selectors {
                    write_declarations_indented(output, selector, declarations, 4);
                }
                writeln!(output, "  }}").unwrap();
            }
        }
        StyleRule::BreakpointSelector(bp_name, pseudo, declarations) => {
            if let (Some(mq), false) = (breakpoints.media_query(bp_name), declarations.is_empty()) {
                writeln!(output, "  {} {{", mq).unwrap();
                for selector in selectors {
                    write_declarations_indented(output, &format_composed_pseudo(selector, pseudo), declarations, 4);
                }
                writeln!(output, "  }}").unwrap();
            }
        }
        StyleRule::Conditioned(group, declarations) => {
            write_condition_block(output, selectors, group, declarations, breakpoints);
        }
    }
}

/// A group's declarations by the authored key that wrote each last. A group
/// one key wrote stays whole; one that several keys share splits, so each
/// writer's declarations keep that writer's slot.
pub(crate) fn supplied_parts<'a>(
    declarations: &'a [CssDeclaration],
    suppliers: &'a Suppliers,
) -> Vec<(Cow<'a, [CssDeclaration]>, Option<&'a AuthoredOrigin>)> {
    let writers = &suppliers.0;
    if writers.len() < 2 {
        return vec![(Cow::Borrowed(declarations), writers.first().map(|(origin, _)| origin))];
    }
    let writer = |d: &CssDeclaration| {
        writers.iter().position(|(_, properties)| properties.contains(&d.property)).unwrap_or(0)
    };
    writers
        .iter()
        .enumerate()
        .filter_map(|(index, (origin, _))| {
            let part: Vec<CssDeclaration> = declarations.iter().filter(|d| writer(d) == index).cloned().collect();
            (!part.is_empty()).then_some((Cow::Owned(part), Some(origin)))
        })
        .collect()
}

/// The order a block's rules are written in, as indexes into their default
/// order. In each source block, the rules its selector and at-rule keys
/// produced trade the slots they fill by default, sorted by their keys'
/// authored positions. Declarations and breakpoints keep their slots.
pub(crate) fn authored_emission_order(origins: &[Option<&AuthoredOrigin>]) -> Vec<usize> {
    let mut order: Vec<usize> = (0..origins.len()).collect();
    let blocks: BTreeSet<usize> = origins.iter().flatten().map(|origin| origin.block).collect();
    for block in blocks {
        let slots: Vec<usize> =
            (0..origins.len()).filter(|&i| origins[i].is_some_and(|origin| origin.block == block)).collect();
        let mut by_path = slots.clone();
        by_path.sort_by(|&a, &b| origins[a].map(|o| &o.path).cmp(&origins[b].map(|o| &o.path)));
        for (&slot, &rule) in slots.iter().zip(&by_path) {
            order[slot] = rule;
        }
    }
    order
}

pub type CompoundConditions = BTreeMap<String, Value>;

pub type CompoundConfig = (CompoundConditions, String);

pub type CompoundConditionMap<'a> = FxHashMap<&'a str, &'a [CompoundConfig]>;

/// `compound_conditions` aligns positionally with `ComponentCss::compounds`.
/// Returns compounds-layer content per child slot, as (child class, rules),
/// with no layer wrapper; flat rules precede.
/// A child's runtime writes classes for its own props only, so the shared half
/// of a compound must chain on the root class or the rule never activates.
pub fn generate_composed_compound_css<'a>(
    families: &[ComposeFamilyRef<'a>],
    components: &[ComponentCss],
    compound_conditions: &CompoundConditionMap,
    breakpoints: &BreakpointMap,
) -> Vec<(&'a str, String)> {
    let mut rules_by_child = Vec::new();

    let class_map: FxHashMap<&str, &ComponentCss> = components
        .iter()
        .map(|css| (css.class_name.as_str(), css))
        .collect();

    for family in families {
        let root_css = class_map.get(family.root_class).copied();

        for &(_, child_class) in &family.child_slots {
            let Some(child_css) = class_map.get(child_class) else {
                continue;
            };
            let Some(configs) = compound_conditions.get(child_class) else {
                continue;
            };
            let mut output = String::new();
            for (styles, (conditions, _)) in child_css.compounds.iter().zip(configs.iter()) {
                let Some(selector) = composed_compound_selector(
                    family.root_class,
                    root_css,
                    child_css,
                    family.shared_keys,
                    conditions,
                ) else {
                    continue;
                };
                write_style_rules(
                    &mut output,
                    std::slice::from_ref(&selector),
                    styles,
                    breakpoints,
                );
            }
            if !output.is_empty() {
                rules_by_child.push((child_class, output));
            }
        }
    }

    rules_by_child
}

fn composed_compound_selector(
    root_class: &str,
    root_css: Option<&ComponentCss>,
    child_css: &ComponentCss,
    shared_keys: &[String],
    conditions: &CompoundConditions,
) -> Option<String> {
    let child_class = child_css.class_name.as_str();
    let mut root_chain = String::new();
    let mut child_chain = String::new();
    let mut child_exclusions = String::new();
    let mut any_shared = false;

    for (axis, value) in conditions {
        let shared = shared_keys.iter().any(|key| key == axis);
        any_shared |= shared;
        let (owner, owner_css) = if shared {
            (root_class, root_css)
        } else {
            (child_class, Some(child_css))
        };
        let values = compound_axis_values(value);
        let mut alternatives: Vec<String> = values
            .iter()
            .map(|option| class_selector(&format!("{owner}--{axis}-{option}")))
            .collect();
        if alternatives.is_empty() {
            return None;
        }
        let owner_default = owner_css
            .and_then(|css| css.variants.iter().find(|variant| variant.prop == *axis))
            .and_then(|variant| variant.default_option.as_deref());
        if owner_default.is_some_and(|option| values.iter().any(|v| v == option)) {
            alternatives.push(class_selector(&format!("{owner}--{axis}-default")));
        }

        if shared {
            root_chain.push_str(&compound_axis_group(&alternatives));
            for (option, _) in declared_options(child_css, axis) {
                if !values.iter().any(|v| v == option) {
                    write!(
                        child_exclusions,
                        ":not({})",
                        class_selector(&format!("{child_class}--{axis}-{option}"))
                    )
                    .unwrap();
                }
            }
        } else {
            child_chain.push_str(&compound_axis_group(&alternatives));
        }
    }
    if !any_shared {
        return None;
    }

    Some(format!(
        "{} {}{}{}",
        root_chain,
        class_selector(child_class),
        child_chain,
        child_exclusions
    ))
}

/// Bare class for one value, `:is(…)` for several: `:is()` takes its most
/// specific argument's specificity, so both forms cost one class.
fn compound_axis_group(alternatives: &[String]) -> String {
    match alternatives {
        [only] => only.clone(),
        _ => format!(":is({})", alternatives.join(",")),
    }
}

/// A pruned shared-key option would drop its `:not(…)` and let the ancestor
/// form match a slot it must lose to; the reconciler keeps them all marked.
fn declared_options<'a>(css: &'a ComponentCss, prop: &str) -> &'a [(String, ResolvedStyles)] {
    css.variants
        .iter()
        .find(|variant| variant.prop == prop)
        .map_or(&[][..], |variant| variant.options.as_slice())
}

fn compound_axis_values(value: &Value) -> Vec<String> {
    fn class_fragment(value: &Value) -> Option<String> {
        match value {
            Value::String(option) => Some(option.clone()),
            Value::Number(option) => Some(option.to_string()),
            _ => None,
        }
    }
    match value {
        Value::Array(options) => options.iter().filter_map(class_fragment).collect(),
        single => class_fragment(single).into_iter().collect(),
    }
}

fn format_composed_pseudo(selector: &str, pseudo: &str) -> String {
    let anchor_one = |part: &str| -> String {
        if crate::selector_subject::has_subject(part) {
            crate::selector_subject::substitute_subjects(part, selector)
        } else {
            format!("{}{}", selector, part)
        }
    };
    if first_top_level_branch(pseudo).len() == pseudo.len() {
        return anchor_one(pseudo);
    }
    let branches = split_top_level_commas(pseudo);
    if let Some(grouped) = crate::selector_group::grouped_alternatives(selector, &branches) {
        return grouped;
    }
    branches.into_iter().map(anchor_one).collect::<Vec<_>>().join(", ")
}

pub fn content_hash(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:08x}", hash as u32)
}

pub fn make_class_name(binding: &str, hash_input: &str, prefix: &str) -> String {
    format!("{}-{}-{}", prefix, binding, content_hash(hash_input))
}

#[derive(Debug, Clone)]
pub struct UtilityInput {
    pub prop_name: String,
    pub value: Value,
}

pub struct UtilityOutput {
    pub css: String,
    pub class_map: HashMap<String, HashMap<String, String>>,
}

pub fn serialize_value_key(value: &Value) -> String {
    match value {
        Value::Number(n) => n.to_string(),
        Value::String(s) => s.clone(),
        Value::Object(obj) => {
            let mut pairs: Vec<String> = obj
                .iter()
                .map(|(k, v)| format!("{}:{}", k, serialize_value_key(v)))
                .collect();
            pairs.sort();
            pairs.join("|")
        }
        _ => format!("{}", value),
    }
}

/// A callback-bound prop's static key, which keeps the authored type: a
/// string is its JSON literal, a number its decimal text, and a responsive
/// value `{…}` holds its `"breakpoint":key` entries in key order, so no two
/// values share a key. Must stay in step with the runtime's `typedValueKey`.
pub fn typed_value_key(value: &Value) -> String {
    let quote = |text: &str| serde_json::to_string(text).unwrap_or_default();
    match value {
        Value::String(text) => quote(text),
        Value::Object(entries) => {
            let mut keys: Vec<&String> = entries.keys().collect();
            keys.sort();
            let pairs: Vec<String> = keys
                .into_iter()
                .map(|key| format!("{}:{}", quote(key), typed_value_key(&entries[key])))
                .collect();
            format!("{{{}}}", pairs.join(","))
        }
        other => serialize_value_key(other),
    }
}

/// Whether the runtime derives the build's lookup key from this literal:
/// a string free of escapes and entities, a boolean, a number both print
/// with the same digits (the build switches to exponents below 1e-5), or a
/// responsive object of those. The untyped key joins `key:value` pairs
/// sorted as text, which orders a key before its extension (`sm2` before
/// `sm`) unlike the runtime's key sort, so it admits no such pair.
fn runtime_derives_key(value: &Value, typed: bool) -> bool {
    let scalar = |value: &Value| match value {
        Value::Bool(_) => true,
        Value::String(text) => !text.contains(['&', '\\']),
        Value::Number(number) => number
            .as_f64()
            .is_some_and(|n| n == 0.0 || (1e-5..9_007_199_254_740_992.0).contains(&n.abs())),
        _ => false,
    };
    match value {
        Value::Object(entries) => {
            let extends = |key: &String| entries.keys().any(|other| other != key && other.starts_with(key.as_str()));
            entries.values().all(scalar) && (typed || !entries.keys().any(extends))
        }
        value => scalar(value),
    }
}

fn canonical_css_for_hash(styles: &ResolvedStyles) -> String {
    let mut out = String::new();

    let mut decls = styles.declarations.clone();
    decls.sort_by(|a, b| a.property.cmp(&b.property));
    for d in &decls {
        write!(out, "{}:{};", d.property, d.value).unwrap();
    }

    let mut responsive: Vec<(&String, &Vec<CssDeclaration>)> =
        styles.breakpoint_groups().collect();
    responsive.sort_by_key(|(a, _)| *a);
    for (bp, bp_decls) in &responsive {
        write!(out, "@{}{{", bp).unwrap();
        let mut sorted = (*bp_decls).clone();
        sorted.sort_by(|a, b| a.property.cmp(&b.property));
        for d in &sorted {
            write!(out, "{}:{};", d.property, d.value).unwrap();
        }
        write!(out, "}}").unwrap();
    }

    fn hash_stack_key(g: &ConditionedGroup) -> String {
        g.conditions
            .iter()
            .map(|c| match c {
                crate::theme::Condition::Breakpoint(bp) => format!("bp:{}", bp),
                other => other.prelude().unwrap_or("").to_string(),
            })
            .collect::<Vec<_>>()
            .join("|")
    }
    let mut conditioned: Vec<&ConditionedGroup> = styles
        .conditioned
        .iter()
        .filter(|g| {
            !(g.selector.is_none()
                && matches!(
                    g.conditions.as_slice(),
                    [crate::theme::Condition::Breakpoint(_)]
                ))
        })
        .collect();
    conditioned.sort_by(|a, b| {
        hash_stack_key(a)
            .cmp(&hash_stack_key(b))
            .then_with(|| a.selector.cmp(&b.selector))
    });
    for g in &conditioned {
        let sel = g.selector.as_deref().unwrap_or("");
        write!(out, "@cond:{}|{}{{", hash_stack_key(g), sel).unwrap();
        let mut sorted = g.declarations.clone();
        sorted.sort_by(|a, b| a.property.cmp(&b.property));
        for d in &sorted {
            write!(out, "{}:{};", d.property, d.value).unwrap();
        }
        write!(out, "}}").unwrap();
    }

    out
}

fn write_utility_rule(
    layer_body: &mut String,
    class_name: &str,
    styles: &ResolvedStyles,
    breakpoints: &BreakpointMap,
) {
    if !styles.declarations.is_empty() {
        write_declarations(layer_body, &class_selector(class_name), &styles.declarations);
    }

    let mut sorted_pseudos: Vec<&SelectorGroup> = styles.pseudo_selectors.iter().collect();
    sorted_pseudos.sort_by_key(|(sel, _, _)| pseudo_sort_order(sel));
    for (pseudo, declarations, _) in sorted_pseudos {
        if !declarations.is_empty() {
            write_declarations(
                layer_body,
                &format_pseudo_selector(class_name, pseudo),
                declarations,
            );
        }
    }

    let mut sorted_responsive: Vec<(&String, &Vec<CssDeclaration>)> =
        styles.breakpoint_groups().collect();
    sorted_responsive.sort_by_key(|(bp_name, _)| {
        breakpoints.breakpoints.get(bp_name.as_str()).copied().unwrap_or(0)
    });
    for (bp_name, declarations) in sorted_responsive {
        if let Some(mq) = breakpoints.media_query(bp_name) {
            if !declarations.is_empty() {
                writeln!(layer_body, "  {} {{", mq).unwrap();
                write_declarations_indented(
                    layer_body,
                    &class_selector(class_name),
                    declarations,
                    4,
                );
                writeln!(layer_body, "  }}").unwrap();
            }
        }
    }

    write_condition_blocks(layer_body, &[class_selector(class_name)], styles, breakpoints);
}

type UtilityClassMap = HashMap<String, HashMap<String, String>>;

/// Utility class namespaces, one per cascade layer: a class defined in both
/// layers would carry custom-layer precedence onto every system consumer.
/// Both sort after `dcl`/`dyn`, so the layer's name tie-break is unchanged.
const SYSTEM_UTILITY_NAMESPACE: &str = "u";
const CUSTOM_UTILITY_NAMESPACE: &str = "uc";

/// One utility class per distinct canonical CSS within a layer; the class
/// map records which class a `(prop, value)` usage resolved to.
fn add_utility_class(
    usage: &UtilityInput,
    ctx: &ResolveContext,
    seen: &mut FxHashMap<String, (String, ResolvedStyles)>,
    class_map: &mut UtilityClassMap,
    naming: UtilityNaming<'_>,
    namespace: &str,
    value_key: fn(&Value) -> String,
) {
    let style_obj = serde_json::json!({ &usage.prop_name: usage.value.clone() });
    // A usage value is no style block, so it reports no dropped key.
    let usage_ctx = ResolveContext { dropped_keys: None, ..*ctx };
    let mut resolved = resolve_styles(&style_obj, &usage_ctx, true);
    // An alias that names no token was reported at the usage; its
    // declaration is dropped, as in a style object.
    resolved.retain_declarations(|declaration| unresolved_alias_spans(&declaration.value).is_empty());

    debug_assert!(
        resolved
            .conditioned
            .iter()
            .all(|group| group.selector.is_none()),
        "utility input for '{}' resolved a selector-bearing conditioned group — \
         utility class hashes would become selector-join-sensitive",
        usage.prop_name
    );

    if let Some(class_name) = intern_utility_class(resolved, seen, naming, namespace) {
        class_map
            .entry(usage.prop_name.clone())
            .or_default()
            .insert(value_key(&usage.value), class_name);
    }
}

/// How a layer's utility classes are named: `{prefix}-{namespace}-{hash}`,
/// or short under the prefix production names classes short with.
#[derive(Clone, Copy)]
struct UtilityNaming<'a> {
    class_prefix: &'a str,
    short: Option<&'a str>,
}

impl UtilityNaming<'_> {
    fn name(self, namespace: &str, canonical: &str) -> String {
        match self.short {
            Some(prefix) => crate::ids::short_utility_name(
                prefix,
                namespace == CUSTOM_UTILITY_NAMESPACE,
                crate::ids::content_hash_u32(canonical),
            ),
            None => format!("{}-{namespace}-{}", self.class_prefix, content_hash(canonical)),
        }
    }
}

/// The layer's class for `resolved`, shared by every usage with the same
/// canonical CSS; `None` when it declares nothing.
fn intern_utility_class(
    resolved: ResolvedStyles,
    seen: &mut FxHashMap<String, (String, ResolvedStyles)>,
    naming: UtilityNaming<'_>,
    namespace: &str,
) -> Option<String> {
    let canonical = canonical_css_for_hash(&resolved);
    if canonical.is_empty() {
        return None;
    }
    let entry =
        seen.entry(canonical).or_insert_with_key(|canonical| (naming.name(namespace, canonical), resolved));
    Some(entry.0.clone())
}

/// The CSS-wide keywords, which a literal value applies to its property as
/// written: no transform sees one.
pub const CSS_WIDE_KEYWORDS: [&str; 5] = ["initial", "inherit", "unset", "revert", "revert-layer"];

/// Rule kinds within one condition of a layer: declaration consuming rules
/// precede atomic rules, so a same-condition atomic outranks a declaration.
const DECLARATION_RULE: u8 = 0;
const ATOMIC_RULE: u8 = 1;

/// Each rule orders by its readable name, which a short utility name keeps
/// as its key, so the cascade is the same under either.
fn render_utility_layer(
    seen: FxHashMap<String, (String, ResolvedStyles)>,
    breakpoints: &BreakpointMap,
    (layer_name, namespace): (&str, &str),
    slot_entries: Option<Vec<(String, ResolvedStyles, String)>>,
    declarations: &DeclarationUsage,
    class_prefix: &str,
) -> String {
    let readable = UtilityNaming { class_prefix, short: None };
    let mut entries: Vec<(u8, String, String, ResolvedStyles)> = seen
        .into_iter()
        .map(|(canonical, (name, styles))| (ATOMIC_RULE, readable.name(namespace, &canonical), name, styles))
        .collect();
    for (slot_class, slot_styles, _slot_css_prop) in slot_entries.into_iter().flatten() {
        entries.push((ATOMIC_RULE, slot_class.clone(), slot_class, slot_styles));
    }
    entries.extend(
        declaration_consuming_rules(declarations, breakpoints, class_prefix)
            .into_iter()
            .map(|(kind, name, styles)| (kind, name.clone(), name, styles)),
    );
    let binding_classes = render_binding_classes(declarations, class_prefix);

    let mut css = String::new();
    if entries.is_empty() && binding_classes.is_empty() {
        return css;
    }
    writeln!(css, "@layer {} {{", layer_name).unwrap();
    // Binding classes declare only variables, so their position is inert.
    css.push_str(&binding_classes);
    let bp_order = |s: &ResolvedStyles| -> u32 {
        if !s.declarations.is_empty() { return 0; }
        if let Some((bp_name, _)) = s.breakpoint_groups().next() {
            return *breakpoints.breakpoints.get(bp_name.as_str()).unwrap_or(&0);
        }
        0
    };
    // A rule precedes every rule whose properties its own contain, so a
    // longhand beats each shorthand that resets it on the same element
    // (`utility_rule_key`; the border sides precede its aspects). The
    // condition, then the rule kind, order the rest: a breakpoint
    // declaration still follows a base atomic rule. The prop-order file
    // ranks system props by the same key (`authoring_rank`).
    entries.sort_by_cached_key(|(kind, key, _, styles)| {
        let declarations = match styles.breakpoint_groups().next() {
            Some((_, decls)) if styles.declarations.is_empty() => decls,
            _ => &styles.declarations,
        };
        let properties: Vec<&str> = declarations.iter().map(|d| d.property.as_str()).collect();
        (crate::declarations::utility_rule_key(&properties), bp_order(styles), *kind, key.clone())
    });
    for (_, _, class_name, styles) in &entries {
        write_utility_rule(&mut css, class_name, styles, breakpoints);
    }
    writeln!(css, "}}").unwrap();
    css
}

/// One consuming rule per member and condition: the base rule, and per
/// breakpoint a rule its media query gates. An unset variable reads as
/// `revert-layer`, so a value without a base key adopts an ancestor's shared
/// members or else leaves lower layers in force.
fn declaration_consuming_rules(
    declarations: &DeclarationUsage,
    breakpoints: &BreakpointMap,
    class_prefix: &str,
) -> Vec<(u8, String, ResolvedStyles)> {
    let mut sorted_bps: Vec<(&String, &u32)> = breakpoints.breakpoints.iter().collect();
    sorted_bps.sort_by_key(|(name, px)| (**px, (*name).clone()));
    let mut rules = Vec::new();
    for (consuming, used) in &declarations.props {
        let names = DeclarationNames::of(class_prefix, &used.prop, &used.binding);
        for member in &used.binding.members {
            let read = |suffix: &str| CssDeclaration {
                property: member.css_property.clone(),
                value: format!("var({}{suffix}, revert-layer)", names.member_var(member)),
            };
            rules.push((
                DECLARATION_RULE,
                consuming.clone(),
                ResolvedStyles { declarations: vec![read("")], pseudo_selectors: vec![], conditioned: vec![] },
            ));
            for (bp, _) in &sorted_bps {
                rules.push((
                    DECLARATION_RULE,
                    format!("{consuming}-{bp}"),
                    ResolvedStyles {
                        declarations: vec![],
                        pseudo_selectors: vec![],
                        conditioned: vec![ConditionedGroup::breakpoint(bp.to_string(), vec![read(&format!("-{bp}"))])],
                    },
                ));
            }
        }
    }
    rules
}

/// The classes declaring member variables for the keys literal usages
/// select. A breakpoint's binding class needs no media wrapper: only that
/// breakpoint's consuming rule reads its variables.
fn render_binding_classes(declarations: &DeclarationUsage, class_prefix: &str) -> String {
    let mut css = String::new();
    for used in declarations.props.values() {
        let names = DeclarationNames::of(class_prefix, &used.prop, &used.binding);
        for (key, breakpoint) in &used.keys {
            let suffix = breakpoint.as_deref().map(|bp| format!("-{bp}")).unwrap_or_default();
            let record = &used.binding.records[key];
            let declarations: Vec<CssDeclaration> = used
                .binding
                .members
                .iter()
                .map(|member| CssDeclaration {
                    property: format!("{}{suffix}", names.member_var(member)),
                    value: record[&member.name].clone(),
                })
                .collect();
            write_declarations(&mut css, &class_selector(&names.binding_class(key, breakpoint.as_deref())), &declarations);
        }
    }
    css
}

/// The resolved system utility classes; their layer renders once the variable
/// slots joining it are decided, which can depend on the class map.
pub struct ResolvedUtilities {
    seen: FxHashMap<String, (String, ResolvedStyles)>,
    class_map: UtilityClassMap,
    typed: BTreeSet<String>,
    declarations: DeclarationUsage,
    class_prefix: String,
}

/// The declaration props a layer renders consuming rules for, keyed by
/// consuming class, which carries the prop and its declaring identity.
#[derive(Default)]
pub struct DeclarationUsage {
    pub props: BTreeMap<String, DeclarationUse>,
}

pub struct DeclarationUse {
    pub prop: String,
    pub binding: Arc<DeclarationBinding>,
    /// The `(key, breakpoint)` binding classes literal usages apply.
    pub keys: BoundKeys,
}

/// `(key, breakpoint)` pairs; `None` is the base.
pub type BoundKeys = BTreeSet<(String, Option<String>)>;

impl DeclarationUsage {
    fn entry(&mut self, class_prefix: &str, prop: &str, binding: &Arc<DeclarationBinding>) -> &mut DeclarationUse {
        let consuming = DeclarationNames::of(class_prefix, prop, binding).consuming_class();
        self.props.entry(consuming).or_insert_with(|| DeclarationUse {
            prop: prop.to_string(),
            binding: Arc::clone(binding),
            keys: BTreeSet::new(),
        })
    }

    /// Adds a runtime slot's consuming rules, which bind no key statically.
    pub fn consume(&mut self, class_prefix: &str, prop: &str, binding: &Arc<DeclarationBinding>) {
        self.entry(class_prefix, prop, binding);
    }
}

/// The value key function for a prop whose keys are typed or not.
fn value_key(typed: bool) -> fn(&Value) -> String {
    if typed { typed_value_key } else { serialize_value_key }
}

impl ResolvedUtilities {
    /// Whether `value` of `prop` has a class the runtime finds under its key.
    pub fn has_class(&self, prop: &str, value: &Value) -> bool {
        let typed = self.typed.contains(prop);
        runtime_derives_key(value, typed)
            && self.class_map.get(prop).is_some_and(|classes| classes.contains_key(&value_key(typed)(value)))
    }

    /// The system props whose keys are typed, which the runtime reads as one
    /// list to key its lookups.
    pub fn typed_props(&self) -> &BTreeSet<String> {
        &self.typed
    }

    pub fn has_declarations(&self) -> bool {
        !self.declarations.props.is_empty()
    }

    /// `runtime_declarations` are the declaration props with a runtime slot,
    /// whose consuming rules render whether or not a literal binds a key.
    pub fn render(
        mut self,
        breakpoints: &BreakpointMap,
        slot_entries: Option<Vec<(String, ResolvedStyles, String)>>,
        runtime_declarations: &[(String, Arc<DeclarationBinding>)],
    ) -> UtilityOutput {
        for (prop, binding) in runtime_declarations {
            self.declarations.consume(&self.class_prefix, prop, binding);
        }
        let css = render_utility_layer(
            self.seen,
            breakpoints,
            (&layer_name("system"), SYSTEM_UTILITY_NAMESPACE),
            slot_entries,
            &self.declarations,
            &self.class_prefix,
        );
        UtilityOutput { css, class_map: self.class_map }
    }
}

/// A literal declaration value's classes: the consuming classes it activates
/// and one binding class per entry. A key outside the scale gets no class.
fn add_declaration_class(
    usage: &UtilityInput,
    binding: &Arc<DeclarationBinding>,
    ctx: &ResolveContext,
    class_map: &mut UtilityClassMap,
    usage_record: &mut DeclarationUsage,
    class_prefix: &str,
) {
    let names = DeclarationNames::of(class_prefix, &usage.prop_name, binding);
    let entries: Vec<(Option<&str>, &Value)> = match usage.value.as_object() {
        Some(entries) if is_responsive_value(&usage.value, ctx.breakpoint_keys) => entries
            .iter()
            .filter(|(_, entry)| !entry.is_null())
            .map(|(key, entry)| (breakpoint_of(key), entry))
            .collect(),
        _ => vec![(None, &usage.value)],
    };
    let mut keys = Vec::with_capacity(entries.len());
    for (breakpoint, entry) in entries {
        let Some(key) = record_key(entry).filter(|key| binding.records.contains_key(key)) else {
            return;
        };
        keys.push((key, breakpoint.map(str::to_string)));
    }
    if keys.is_empty() {
        return;
    }
    let consuming = names.consuming_class();
    let mut classes = vec![consuming.clone()];
    for (key, breakpoint) in &keys {
        if let Some(bp) = breakpoint {
            classes.push(format!("{consuming}-{bp}"));
        }
        classes.push(names.binding_class(key, breakpoint.as_deref()));
    }
    class_map
        .entry(usage.prop_name.clone())
        .or_default()
        .insert(serialize_value_key(&usage.value), classes.join(" "));
    usage_record.entry(class_prefix, &usage.prop_name, binding).keys.extend(keys);
}

pub fn resolve_utility_classes(
    usages: &[UtilityInput],
    ctx: &ResolveContext,
    class_prefix: &str,
    short: Option<&str>,
) -> ResolvedUtilities {
    let mut class_map = UtilityClassMap::new();
    let mut seen = FxHashMap::default();
    let mut declarations = DeclarationUsage::default();
    let typed: BTreeSet<String> =
        ctx.config.iter().filter(|(_, prop)| prop.keys_typed()).map(|(name, _)| name.clone()).collect();
    for usage in usages {
        let binding = ctx.config.get(&usage.prop_name).and_then(|prop| prop.declaration.binding.as_ref());
        if let Some(binding) = binding {
            add_declaration_class(usage, binding, ctx, &mut class_map, &mut declarations, class_prefix);
            continue;
        }
        add_utility_class(
            usage,
            ctx,
            &mut seen,
            &mut class_map,
            UtilityNaming { class_prefix, short },
            SYSTEM_UTILITY_NAMESPACE,
            value_key(typed.contains(&usage.prop_name)),
        );
    }
    ResolvedUtilities { seen, class_map, typed, declarations, class_prefix: class_prefix.to_string() }
}

/// Custom utility CSS, each usage resolved through its owning component's own
/// custom configuration; the class maps are keyed by that component.
pub struct CustomUtilityOutput {
    pub css: String,
    pub class_map: HashMap<String, UtilityClassMap>,
    /// Per component, the callback props whose class map keys are typed.
    pub typed: HashMap<String, BTreeSet<String>>,
}

/// The resolved custom utility classes, rendered like `ResolvedUtilities`.
pub struct ResolvedCustomUtilities {
    seen: FxHashMap<String, (String, ResolvedStyles)>,
    class_map: HashMap<String, UtilityClassMap>,
    typed: HashMap<String, BTreeSet<String>>,
    declarations: DeclarationUsage,
    class_prefix: String,
}

impl ResolvedCustomUtilities {
    /// Whether `value` of `owner`'s `prop` has a class the runtime finds under
    /// its key, typed for a callback prop.
    pub fn has_class(&self, owner: &str, prop: &str, value: &Value) -> bool {
        let typed = self.typed.get(owner).is_some_and(|props| props.contains(prop));
        runtime_derives_key(value, typed)
            && self
                .class_map
                .get(owner)
                .and_then(|classes| classes.get(prop))
                .is_some_and(|classes| classes.contains_key(&value_key(typed)(value)))
    }

    pub fn has_declarations(&self) -> bool {
        !self.declarations.props.is_empty()
    }

    pub fn render(
        mut self,
        breakpoints: &BreakpointMap,
        slot_entries: Option<Vec<(String, ResolvedStyles, String)>>,
        runtime_declarations: &[(String, Arc<DeclarationBinding>)],
    ) -> CustomUtilityOutput {
        for (prop, binding) in runtime_declarations {
            self.declarations.consume(&self.class_prefix, prop, binding);
        }
        let css = render_utility_layer(
            self.seen,
            breakpoints,
            (&layer_name("custom"), CUSTOM_UTILITY_NAMESPACE),
            slot_entries,
            &self.declarations,
            &self.class_prefix,
        );
        CustomUtilityOutput { css, class_map: self.class_map, typed: self.typed }
    }
}

pub fn resolve_custom_prop_classes(
    usages: &[(String, UtilityInput)],
    configs: &FxHashMap<&str, &PropConfigMap>,
    ctx: &ResolveContext,
    class_prefix: &str,
    short: Option<&str>,
    mut resolved: impl FnMut(&str, Vec<TransformFailure>),
) -> ResolvedCustomUtilities {
    let mut class_map: HashMap<String, UtilityClassMap> = HashMap::new();
    let mut typed: HashMap<String, BTreeSet<String>> = HashMap::new();
    let mut seen = FxHashMap::default();
    let mut declarations = DeclarationUsage::default();
    for (owner, usage) in usages {
        let Some(config) = configs.get(owner.as_str()) else {
            continue;
        };
        // Each usage's failures reach `resolved` with its owner.
        let failures = TransformFailureSink::default();
        let owner_ctx = ResolveContext {
            config,
            transform_failures: ctx.transform_failures.map(|_| &failures),
            ..*ctx
        };
        let classes = class_map.entry(owner.clone()).or_default();
        let binding = config.get(&usage.prop_name).and_then(|prop| prop.declaration.binding.as_ref());
        if let Some(binding) = binding {
            add_declaration_class(usage, binding, &owner_ctx, classes, &mut declarations, class_prefix);
            resolved(owner, failures.into_inner());
            continue;
        }
        let typed_keys = config.get(&usage.prop_name).is_some_and(|c| c.keys_typed());
        add_utility_class(
            usage,
            &owner_ctx,
            &mut seen,
            classes,
            UtilityNaming { class_prefix, short },
            CUSTOM_UTILITY_NAMESPACE,
            value_key(typed_keys),
        );
        if typed_keys && classes.contains_key(&usage.prop_name) {
            typed.entry(owner.clone()).or_default().insert(usage.prop_name.clone());
        }
        resolved(owner, failures.into_inner());
    }
    ResolvedCustomUtilities { seen, class_map, typed, declarations, class_prefix: class_prefix.to_string() }
}

/// Whether CSS post-processing leaves a bare number on `css_property`
/// unitless: the shared table's unitless properties.
pub(crate) fn is_unitless_css_property(css_property: &str) -> bool {
    PROPERTY_TABLE.unitless.contains(css_property)
}

/// Whether CSS post-processing would append `px` to `value` on
/// `css_property`, as the pipeline's unit fallback does to a bare number
/// outside parentheses.
pub(crate) fn unit_fallback_rewrites(value: &str, css_property: &str) -> bool {
    if is_unitless_css_property(css_property) || css_property.starts_with("--") {
        return false;
    }
    // A digit run after one of these continues a word (`#b1b1b7`, `ss01`,
    // `U+0025`); must match `WORD_CHAR` in `packages/extract/pipeline/unit-fallback.ts`.
    let continues_word =
        |b: u8| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'#' | b'-' | b'+');
    let bytes = value.as_bytes();
    let mut depth = 0;
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'(' => depth += 1,
            b')' => depth -= 1,
            _ if depth > 0 => {}
            quote @ (b'"' | b'\'') => {
                i += 1;
                while i < bytes.len() && bytes[i] != quote {
                    i += 1 + usize::from(bytes[i] == b'\\');
                }
            }
            _ if i > 0 && continues_word(bytes[i - 1]) => {}
            _ => {
                // `[+-]?\d+\.?\d*`, kept as authored only before a letter or `%`.
                let sign = usize::from(matches!(bytes[i], b'-' | b'+'));
                let digits = |from: usize| bytes[from..].iter().take_while(|b| b.is_ascii_digit()).count();
                let whole = digits(i + sign);
                if whole > 0 {
                    let mut end = i + sign + whole;
                    if bytes.get(end) == Some(&b'.') {
                        end += 1 + digits(end + 1);
                    }
                    if !bytes.get(end).is_some_and(|b| b.is_ascii_alphabetic() || *b == b'%') {
                        return true;
                    }
                    i = end;
                    continue;
                }
            }
        }
        i += 1;
    }
    false
}

use crate::dynamic_meta::DynamicPropMeta;

/// The conditions each slot variable's rules serve: `_` for the base and a
/// breakpoint's name for its own. A variable without an entry serves every
/// condition.
pub type SlotConditions = HashMap<String, BTreeSet<String>>;

/// Whether the rules of slot variable `var` serve `condition`.
fn slot_serves(conditions: &SlotConditions, var: &str, condition: &str) -> bool {
    conditions.get(var).is_none_or(|served| served.contains(condition))
}

pub fn build_variable_slot_entries(
    dynamic_props: &HashMap<String, DynamicPropMeta>,
    breakpoints: &BreakpointMap,
    conditions: &SlotConditions,
) -> Vec<(String, ResolvedStyles, String)> {
    let mut entries = Vec::new();

    let mut sorted_bps: Vec<(&String, &u32)> = breakpoints.breakpoints.iter().collect();
    sorted_bps.sort_by_key(|(_, px)| *px);

    // A declaration prop's consuming rules render in the declaration band,
    // and props sharing a slot (`share_slots`) render it once.
    let mut rendered = FxHashSet::default();
    for meta in dynamic_props.values().filter_map(DynamicPropMeta::value) {
        if !rendered.insert(meta.slot_class.as_str()) {
            continue;
        }
        let serves = |condition: &str| slot_serves(conditions, &meta.var_name, condition);
        let css_property = css_property_name(&meta.property);
        let declarations = |var: &str, write_current_var: bool| {
            let value = format!("var({var})");
            let mut declarations: Vec<CssDeclaration> = if meta.properties.is_empty() {
                vec![CssDeclaration { property: css_property.clone(), value: value.clone() }]
            } else {
                meta.properties
                    .iter()
                    .map(|p| CssDeclaration { property: css_property_name(p), value: value.clone() })
                    .collect()
            };
            if let Some(current_var) = meta.current_var.as_ref().filter(|_| write_current_var) {
                declarations.push(CssDeclaration { property: current_var.clone(), value });
            }
            declarations
        };
        // A prop with `current_var` writes it as its static path does, and a
        // second slot leaves it alone for a value that reads it, which would
        // otherwise make the variable cyclic.
        let slots: &[(String, bool)] = &match meta.current_var {
            Some(_) => vec![(meta.slot_class.clone(), true), (format!("{}--keep", meta.slot_class), false)],
            None => vec![(meta.slot_class.clone(), false)],
        };

        for (slot_class, write_current_var) in slots {
            if serves(crate::usage_facts::BASE_CONDITION) {
                let styles = ResolvedStyles {
                    declarations: declarations(&meta.var_name, *write_current_var),
                    pseudo_selectors: vec![],
                    conditioned: vec![],
                };
                entries.push((slot_class.clone(), styles, css_property.clone()));
            }

            // One class per breakpoint: the runtime applies only the breakpoints
            // the callsite provides, so unset ones cannot leak into the cascade.
            for (bp_name, _) in sorted_bps.iter().filter(|(bp_name, _)| serves(bp_name)) {
                let bp_var = breakpoint_var(&meta.var_name, bp_name);
                let bp_styles = ResolvedStyles {
                    declarations: vec![],
                    pseudo_selectors: vec![],
                    conditioned: vec![ConditionedGroup::breakpoint(
                        bp_name.to_string(),
                        declarations(&bp_var, *write_current_var),
                    )],
                };
                entries.push((format!("{slot_class}-{bp_name}"), bp_styles, css_property.clone()));
            }
        }
    }

    entries
}

/// The variable a slot's breakpoint class reads, and the runtime writes.
fn breakpoint_var(var_name: &str, breakpoint: &str) -> String {
    format!("{var_name}-{breakpoint}")
}

/// `@property` rules registering every variable a value slot reads, its base
/// and each breakpoint's, as non-inheriting: a parent's runtime value never
/// reaches a descendant, and recalculation skips them. Each reader is the
/// slot's own rule, on the element that carries both its class and the
/// inline variable. A declaration prop's member variables, which a
/// descendant reads, and a `current_var` stay unregistered. A browser
/// without `@property` ignores the rules and inherits as before.
pub fn slot_property_registrations<'a>(
    metas: impl IntoIterator<Item = &'a DynamicPropMeta>,
    breakpoints: &BreakpointMap,
    conditions: &SlotConditions,
) -> String {
    let mut names = BTreeSet::new();
    for meta in metas.into_iter().filter_map(DynamicPropMeta::value) {
        let serves = |condition: &str| slot_serves(conditions, &meta.var_name, condition);
        if serves(crate::usage_facts::BASE_CONDITION) {
            names.insert(meta.var_name.clone());
        }
        for bp_name in breakpoints.breakpoints.keys().filter(|bp_name| serves(bp_name)) {
            names.insert(breakpoint_var(&meta.var_name, bp_name));
        }
    }
    names.iter().map(|name| format!("@property {name} {{ syntax: \"*\"; inherits: false; }}\n")).collect()
}
