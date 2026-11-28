//! Stage-argument evaluation into JSON values, with per-property skips for
//! non-static values and captured `transform` functions.

use oxc::ast::ast::{
    Argument, ArrayExpressionElement, Declaration, Expression, ObjectExpression, ObjectPropertyKind,
    Program, PropertyKey, PropertyKind, Statement, UnaryOperator, VariableDeclarationKind,
};
use oxc::span::{GetSpan, Span};
use rustc_hash::{FxHashMap, FxHashSet};
use serde_json::Value;

use crate::flow::{Known, ObjectId, ReasonId, Region, RegionAtom, Uncertainty};
use crate::static_value::{StaticNumber, StaticValue, SystemFunction, Unevaluated, UnevaluatedKind};

#[derive(Debug)]
pub struct BailError {
    pub kind: UnevaluatedKind,
    pub reason: String,
}

impl BailError {
    fn new(kind: UnevaluatedKind, reason: impl Into<String>) -> Self {
        Self {
            kind,
            reason: reason.into(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct SkippedProperty {
    pub key: String,
    /// What evaluation could not settle there.
    pub kind: UnevaluatedKind,
    pub reason: String,
    /// Keys of the nested objects holding `key`, outermost first, relative
    /// to the evaluated object; empty at its top level. A selector key can
    /// itself contain a dot, so the keys stay apart.
    pub parent: Vec<String>,
    /// Source span of what was skipped: the value, or the key when the key
    /// itself is unsupported.
    pub span: Option<(u32, u32)>,
}

fn span_of(span: Span) -> Option<(u32, u32)> {
    Some((span.start, span.end))
}

pub const SELECTOR_UNSUPPORTED_SUBJECT: &str = "animus.selector.unsupported-subject";

pub const KEYFRAMES_UNREGISTERED_REFERENCE: &str = "animus.keyframes.unregistered-reference";

/// A selector key whose `&` lies only in quoted text. An at-rule key is no
/// selector, even with `&` in its prelude.
pub(crate) fn unsupported_selector_key(key: &str) -> bool {
    !key.starts_with('@') && key.contains('&') && !crate::selector_subject::has_subject(key)
}

fn unsupported_selector_skip(key: &str, span: Span) -> SkippedProperty {
    SkippedProperty {
        key: key.to_string(),
        kind: UnevaluatedKind::Selector,
        reason: format!(
            "selector '{key}' has no substitutable '&' subject outside quoted text ({SELECTOR_UNSUPPORTED_SUBJECT})"
        ),
        parent: Vec::new(),
        span: span_of(span),
    }
}

#[derive(Debug, Clone)]
pub struct CapturedTransform {
    pub key: String,
    pub span: Span,
}

pub fn eval_object_expr(
    obj: &ObjectExpression<'_>,
) -> Result<(StaticValue, Vec<SkippedProperty>, Vec<CapturedTransform>), BailError> {
    eval_object_expr_with_statics(obj, None)
}

pub fn eval_object_expr_with_statics(
    obj: &ObjectExpression<'_>,
    static_values: Option<Statics<'_>>,
) -> Result<(StaticValue, Vec<SkippedProperty>, Vec<CapturedTransform>), BailError> {
    eval_object_expr_scoped(obj, static_values, false)
}

fn eval_object_expr_scoped(
    obj: &ObjectExpression<'_>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Result<(StaticValue, Vec<SkippedProperty>, Vec<CapturedTransform>), BailError> {
    let mut map = StaticValue::Object(Vec::new());
    let mut skipped = Vec::new();
    let mut captured = Vec::new();
    // Keys a spread overwrote with an unevaluated node: each keeps its position
    // until a later known write fills it, and is dropped if none does.
    let mut tombstones = FxHashSet::default();

    for prop_kind in &obj.properties {
        match prop_kind {
            ObjectPropertyKind::ObjectProperty(prop) => {
                if prop.kind != PropertyKind::Init {
                    return Err(BailError::new(UnevaluatedKind::Accessor, "getter/setter in style object"));
                }
                let key = if prop.computed {
                    computed_key(&prop.key, static_values)?
                } else {
                    eval_property_key(&prop.key)?
                };
                // Eligibility is inherited by nested blocks, so only positions under
                // `animationName`/`animation` mint the unregistered-reference code.
                // `animation` is in because the shorthand can embed a keyframe name;
                // the kebab spellings sit outside the typed keyframe surface.
                let eligible = keyframes_eligible
                    || matches!(key.as_str(), "animationName" | "animation");

                // Without a coded skip, theme resolution drops the rule
                // silently.
                if unsupported_selector_key(&key) {
                    skipped.push(unsupported_selector_skip(&key, prop.key.span()));
                    continue;
                }

                let value = crate::chain_walk::unwrap_type_assertions(&prop.value);
                if key == "transform" {
                    match value {
                        Expression::ArrowFunctionExpression(arrow) => {
                            captured.push(CapturedTransform {
                                key: key.clone(),
                                span: arrow.span,
                            });
                            continue;
                        }
                        Expression::FunctionExpression(func) => {
                            captured.push(CapturedTransform {
                                key: key.clone(),
                                span: func.span,
                            });
                            continue;
                        }
                        _ => {}
                    }
                }

                if let Expression::ObjectExpression(inner_obj) = value {
                    match eval_object_expr_scoped(inner_obj, static_values, eligible) {
                        Ok((value, inner_skips, inner_captured)) => {
                            skipped.extend(inner_skips.into_iter().map(|mut skip| {
                                skip.parent.insert(0, key.clone());
                                skip
                            }));
                            for mut cap in inner_captured {
                                cap.key = format!("{}.{}", key, cap.key);
                                captured.push(cap);
                            }
                            tombstones.remove(&key);
                            map.insert(&key, value);
                        }
                        Err(bail) => {
                            skipped.push(SkippedProperty {
                                key,
                                kind: bail.kind,
                                reason: bail.reason,
                                parent: Vec::new(),
                                span: span_of(inner_obj.span),
                            });
                        }
                    }
                    continue;
                }

                match eval_expression_scoped(
                    &prop.value,
                    &mut skipped,
                    static_values,
                    eligible,
                ) {
                    Ok(value) => {
                        tombstones.remove(&key);
                        map.insert(&key, value);
                    }
                    Err(bail) => {
                        skipped.push(SkippedProperty {
                            key,
                            kind: bail.kind,
                            reason: bail.reason,
                            parent: Vec::new(),
                            span: span_of(prop.value.span()),
                        });
                    }
                }
            }
            ObjectPropertyKind::SpreadProperty(spread) => {
                // A stable static object spreads in authored order: a later
                // key overrides an earlier one and keeps its first position.
                // A lost key overrides too, so no earlier value stands for it.
                let mut spread_value = static_object_at(&spread.argument, static_values)?;
                for (mut path, unevaluated) in take_unevaluated_segments(&mut spread_value) {
                    let key = path.pop().unwrap_or_default();
                    if path.is_empty() {
                        map.insert(&key, StaticValue::Null);
                        tombstones.insert(key.clone());
                    }
                    skipped.push(SkippedProperty {
                        key,
                        kind: unevaluated.kind,
                        reason: unevaluated.clause,
                        parent: path,
                        span: span_of(spread.span),
                    });
                }
                if let StaticValue::Object(entries) = spread_value {
                    for (key, value) in entries {
                        tombstones.remove(&key);
                        map.insert(&key, value);
                    }
                }
            }
        }
    }

    if let StaticValue::Object(entries) = &mut map {
        entries.retain(|(key, _)| !tombstones.contains(key));
    }
    Ok((map, skipped, captured))
}

/// A computed key whose value is a constant string: a string or an
/// expression-free template literal, or a static binding or member that
/// holds a string. A key read from an unevaluated node bails with its reason.
fn computed_key(
    key: &PropertyKey<'_>,
    static_values: Option<Statics<'_>>,
) -> Result<String, BailError> {
    let unsupported = || BailError::new(UnevaluatedKind::ComputedKey, "computed property key in style object");
    let expr = key.as_expression().ok_or_else(unsupported)?;
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::StringLiteral(lit) => literal_string(lit).map(str::to_string).ok_or_else(unsupported),
        Expression::TemplateLiteral(tpl) if tpl.expressions.is_empty() => {
            tpl.quasis.first().and_then(cooked_text).map(str::to_string).ok_or_else(unsupported)
        }
        other => {
            let statics = static_values.ok_or_else(unsupported)?;
            if let Some(reason) = expression_clause(other, statics) {
                return Err(BailError::new(UnevaluatedKind::ComputedKey, format!("computed property key in style object — {reason}")));
            }
            match static_path_value(other, statics) {
                Some(StaticValue::String(text)) => Ok(text.clone()),
                _ => Err(unsupported()),
            }
        }
    }
}

/// The static value an identifier, or a member path from one, names:
/// `preset`, `presets.pixel`, `presets['pixel']`. `None` for anything else,
/// for an unsettled binding or a system function (`asset`,
/// `firstThatWorks`), and for a member an
/// unevaluated node stands for.
pub(crate) fn static_path_value<'v>(expr: &Expression<'_>, static_values: Statics<'v>) -> Option<&'v StaticValue> {
    let member_of = |parent: &'v StaticValue, key: &str| {
        parent.get(key).filter(|value| !matches!(value, StaticValue::Unevaluated(_)))
    };
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(ident) => match static_value(static_values, ident.name.as_str(), &[])? {
            Known::Exact(StaticValue::SystemFunction(_)) => None,
            Known::Exact(value) => Some(value),
            Known::Finite(_) | Known::Uncertain(_) => None,
        },
        Expression::StaticMemberExpression(member) => {
            member_of(static_path_value(&member.object, static_values)?, member.property.name.as_str())
        }
        Expression::ComputedMemberExpression(member) => {
            let key = match crate::chain_walk::unwrap_type_assertions(&member.expression) {
                Expression::StringLiteral(lit) => literal_string(lit)?.to_string(),
                other => static_path_value(other, static_values)?.as_str()?.to_string(),
            };
            member_of(static_path_value(&member.object, static_values)?, &key)
        }
        _ => None,
    }
}

/// The clause a diagnostic gives for an identifier or member path that
/// names no static value: its binding is unsettled, or it meets an
/// unevaluated node. Diagnostics only: no decision reads it.
fn expression_clause<'v>(expr: &Expression<'_>, static_values: Statics<'v>) -> Option<&'v str> {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(ident) => uncertain_clause(static_values, ident.name.as_str(), &[]),
        Expression::StaticMemberExpression(member) => expression_clause(&member.object, static_values).or_else(|| {
            match static_path_value(&member.object, static_values)?.get(member.property.name.as_str())? {
                StaticValue::Unevaluated(unevaluated) => Some(unevaluated.clause.as_str()),
                _ => None,
            }
        }),
        Expression::ComputedMemberExpression(member) => expression_clause(&member.object, static_values)
            .or_else(|| expression_clause(&member.expression, static_values)),
        _ => None,
    }
}

/// The static object a spread argument names, or why it names none. An
/// unsettled object names the use that may change it.
fn static_object_at(
    expr: &Expression<'_>,
    static_values: Option<Statics<'_>>,
) -> Result<StaticValue, BailError> {
    if let Some(reason) = static_values.and_then(|sv| expression_clause(expr, sv)) {
        return Err(BailError::new(UnevaluatedKind::Spread, format!("spread of {reason}")));
    }
    match static_values.and_then(|sv| static_path_value(expr, sv)) {
        Some(value @ StaticValue::Object(_)) => Ok(value.clone()),
        Some(_) => Err(BailError::new(UnevaluatedKind::Spread, "spread of a static value that is no object")),
        None => Err(BailError::new(UnevaluatedKind::Spread, "spread element in style object")),
    }
}

fn eval_property_key(key: &PropertyKey<'_>) -> Result<String, BailError> {
    match key {
        PropertyKey::StaticIdentifier(id) => Ok(id.name.to_string()),
        PropertyKey::StringLiteral(lit) => literal_string(lit).map(str::to_string).ok_or_else(lone_surrogate),
        // The name a number writes, `String(n)`, where the walk can spell it.
        PropertyKey::NumericLiteral(lit) => {
            js_number_key(lit.value).ok_or_else(|| BailError::new(UnevaluatedKind::ComputedKey, "number key whose name the walk cannot spell"))
        }
        _ => Err(BailError::new(UnevaluatedKind::ComputedKey, "non-static property key")),
    }
}

fn eval_expression(
    expr: &Expression<'_>,
    skips: &mut Vec<SkippedProperty>,
) -> Result<StaticValue, BailError> {
    eval_expression_with_statics(expr, skips, None)
}

pub(crate) fn eval_expression_with_statics(
    expr: &Expression<'_>,
    skips: &mut Vec<SkippedProperty>,
    static_values: Option<Statics<'_>>,
) -> Result<StaticValue, BailError> {
    eval_expression_scoped(expr, skips, static_values, false)
}

/// A numeric literal's value, as JSON spells it: an integer where it is
/// one, else a float. Infinity and NaN have no JSON spelling and no static
/// value; JavaScript writes them as text no CSS value takes.
pub(crate) fn json_number(value: f64) -> Option<serde_json::Number> {
    if !value.is_finite() {
        None
    } else if value.fract() == 0.0 && value.abs() < (i64::MAX as f64) {
        Some(serde_json::Number::from(value as i64))
    } else {
        serde_json::Number::from_f64(value)
    }
}

fn number(value: f64) -> Result<StaticValue, BailError> {
    json_number(value)
        .map(|number| StaticValue::Number(StaticNumber(number)))
        .ok_or_else(|| BailError::new(UnevaluatedKind::Unsupported, "a number JavaScript writes as Infinity"))
}

/// A string literal's text as JavaScript holds it. One with a lone surrogate
/// has none: no Rust string holds it, and no static text may stand for it.
pub(crate) fn literal_string<'a>(literal: &oxc::ast::ast::StringLiteral<'a>) -> Option<&'a str> {
    literal.value.as_str()
}

/// A template element's cooked text, as `literal_string` reads a string's:
/// none for one with a lone surrogate, or with an invalid escape.
pub(crate) fn cooked_text<'a>(quasi: &oxc::ast::ast::TemplateElement<'a>) -> Option<&'a str> {
    quasi.value.cooked.and_then(oxc::str::JSStr::as_str)
}

fn lone_surrogate() -> BailError {
    BailError::new(UnevaluatedKind::Unsupported, "a string with a lone surrogate")
}

/// A string literal's static value (`literal_string`).
fn string_value(literal: &oxc::ast::ast::StringLiteral<'_>) -> Result<StaticValue, BailError> {
    literal_string(literal).map(|text| StaticValue::String(text.to_string())).ok_or_else(lone_surrogate)
}

fn eval_expression_scoped(
    expr: &Expression<'_>,
    skips: &mut Vec<SkippedProperty>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Result<StaticValue, BailError> {
    let expr = crate::chain_walk::unwrap_type_assertions(expr);
    match expr {
        Expression::StringLiteral(lit) => string_value(lit),

        Expression::NumericLiteral(lit) => number(lit.value),

        Expression::BooleanLiteral(lit) => Ok(StaticValue::Bool(lit.value)),

        Expression::NullLiteral(_) => Ok(StaticValue::Null),

        Expression::UnaryExpression(unary) => {
            if unary.operator == oxc::syntax::operator::UnaryOperator::UnaryNegation {
                if let Expression::NumericLiteral(lit) = &unary.argument {
                    return number(-lit.value);
                }
            }
            Err(BailError::new(UnevaluatedKind::Operator, "non-static unary expression"))
        }

        Expression::ObjectExpression(obj) => {
            match eval_object_expr_scoped(obj, static_values, keyframes_eligible) {
                Ok((value, inner_skips, _captures)) => {
                    skips.extend(inner_skips);
                    Ok(value)
                }
                Err(bail) => Err(bail),
            }
        }

        Expression::ArrayExpression(arr) => {
            let mut values = Vec::new();
            for elem in &arr.elements {
                values.push(eval_array_element(elem)?);
            }
            Ok(StaticValue::Array(values))
        }

        Expression::TemplateLiteral(tpl) => {
            eval_static_template(tpl, static_values, keyframes_eligible).ok_or_else(|| {
                BailError::new(UnevaluatedKind::Template, "template literal with expressions (non-static)")
            })
        }

        Expression::Identifier(ident) => {
            if let Some(sv) = static_values {
                match static_value(sv, ident.name.as_str(), &[]) {
                    // A static something may change before the read is no
                    // value: the runtime reads whatever it holds then.
                    Some(Known::Finite(_) | Known::Uncertain(_)) => {
                        let clause = uncertain_clause(sv, ident.name.as_str(), &[]).unwrap_or_default();
                        return Err(BailError::new(
                            UnevaluatedKind::Reference,
                            format!("variable reference (non-static) — {clause}"),
                        ));
                    }
                    Some(Known::Exact(StaticValue::SystemFunction(_))) | None => {}
                    Some(Known::Exact(value)) => return Ok(value.clone()),
                }
            }
            Err(BailError::new(UnevaluatedKind::Reference, "variable reference (non-static)"))
        }
        Expression::CallExpression(call) => eval_system_call(call, skips, static_values, keyframes_eligible)
            .unwrap_or_else(|| Err(BailError::new(UnevaluatedKind::Call, "function call (non-static)"))),
        Expression::ArrowFunctionExpression(_) => {
            Err(BailError::new(UnevaluatedKind::Function, "arrow function (non-static)"))
        }
        Expression::FunctionExpression(_) => Err(BailError::new(UnevaluatedKind::Function, "function (non-static)")),
        Expression::TaggedTemplateExpression(_) => {
            Err(BailError::new(UnevaluatedKind::Template, "tagged template (non-static)"))
        }
        Expression::StaticMemberExpression(member) => {
            if let Some(value) = static_values.and_then(|sv| static_path_value(expr, sv)) {
                return Ok(value.clone());
            }
            if let Some(reason) = static_values.and_then(|sv| expression_clause(expr, sv)) {
                return Err(BailError::new(UnevaluatedKind::Reference, format!("member expression (non-static) — {reason}")));
            }
            Err(BailError::new(UnevaluatedKind::Reference, member_expression_skip_reason(
                &member.object,
                member.property.name.as_str(),
                static_values,
                keyframes_eligible,
            )))
        }
        Expression::ComputedMemberExpression(_) => static_values
            .and_then(|sv| static_path_value(expr, sv))
            .cloned()
            .ok_or_else(|| match static_values.and_then(|sv| expression_clause(expr, sv)) {
                Some(reason) => BailError::new(UnevaluatedKind::Reference, format!("member expression (non-static) — {reason}")),
                None => BailError::new(UnevaluatedKind::Reference, "member expression (non-static)"),
            }),

        _ => Err(BailError::new(expression_kind(expr), "unsupported expression type")),
    }
}

/// What kind of expression evaluation could not settle, by its form;
/// `Unsupported` only where no specific kind applies.
fn expression_kind(expr: &Expression<'_>) -> UnevaluatedKind {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::BinaryExpression(_)
        | Expression::LogicalExpression(_)
        | Expression::ConditionalExpression(_)
        | Expression::UnaryExpression(_)
        | Expression::UpdateExpression(_)
        | Expression::AssignmentExpression(_)
        | Expression::SequenceExpression(_)
        | Expression::AwaitExpression(_) => UnevaluatedKind::Operator,
        Expression::CallExpression(_) | Expression::NewExpression(_) | Expression::ChainExpression(_) => {
            UnevaluatedKind::Call
        }
        Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_) | Expression::ClassExpression(_) => {
            UnevaluatedKind::Function
        }
        Expression::TemplateLiteral(_) | Expression::TaggedTemplateExpression(_) => UnevaluatedKind::Template,
        Expression::Identifier(_)
        | Expression::StaticMemberExpression(_)
        | Expression::ComputedMemberExpression(_)
        | Expression::PrivateFieldExpression(_)
        | Expression::ThisExpression(_) => UnevaluatedKind::Reference,
        _ => UnevaluatedKind::Unsupported,
    }
}

fn member_expression_skip_reason(
    object: &Expression<'_>,
    property: &str,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> String {
    let Expression::Identifier(ident) = object else {
        return "member expression (non-static)".to_string();
    };
    let base = ident.name.as_str();
    let named = format!("member expression '{base}.{property}' (non-static)");
    // Callers without statics (array elements, module-statics collection)
    // never reach manifest diagnostics, so keyframe advice is unactionable.
    let Some(sv) = static_values else {
        return format!("{named} — evaluated without extraction-time statics");
    };
    let value = match static_value(sv, base, &[]) {
        Some(Known::Finite(_) | Known::Uncertain(_)) => {
            return format!("{named} — {}", uncertain_clause(sv, base, &[]).unwrap_or_default())
        }
        Some(Known::Exact(value)) => Some(value),
        None => None,
    };
    match value {
        Some(StaticValue::Object(_)) => format!(
            "{named} — '{base}' is a registered collection with no '{property}' member"
        ),
        Some(_) => format!("{named} — '{base}' is not an object binding"),
        None if keyframes_eligible => format!(
            "{named} — '{base}' is neither a registered keyframe collection nor an extraction-time static binding; if it is a keyframe collection, register it on the system between build() and seal() under the key '{base}' — the registration key must equal the export name ({KEYFRAMES_UNREGISTERED_REFERENCE})"
        ),
        None => format!("{named} — '{base}' is not an extraction-time static binding"),
    }
}

fn eval_array_element(elem: &ArrayExpressionElement<'_>) -> Result<StaticValue, BailError> {
    match elem {
        ArrayExpressionElement::StringLiteral(lit) => string_value(lit),
        ArrayExpressionElement::NumericLiteral(lit) => number(lit.value),
        ArrayExpressionElement::BooleanLiteral(lit) => Ok(StaticValue::Bool(lit.value)),
        ArrayExpressionElement::NullLiteral(_) => Ok(StaticValue::Null),
        ArrayExpressionElement::ObjectExpression(obj) => {
            eval_object_expr(obj).map(|(val, _skips, _captures)| val)
        }
        ArrayExpressionElement::ArrayExpression(arr) => {
            let mut values = Vec::new();
            for inner in &arr.elements {
                match inner {
                    ArrayExpressionElement::Elision(_) => values.push(StaticValue::Null),
                    ArrayExpressionElement::SpreadElement(_) => {
                        return Err(BailError::new(UnevaluatedKind::Spread, "spread in nested array"))
                    }
                    other => values.push(eval_array_element(other)?),
                }
            }
            Ok(StaticValue::Array(values))
        }
        ArrayExpressionElement::Identifier(_) => {
            Err(BailError::new(UnevaluatedKind::Reference, "variable reference in array (non-static)"))
        }
        ArrayExpressionElement::CallExpression(_) => {
            Err(BailError::new(UnevaluatedKind::Call, "function call in array (non-static)"))
        }
        ArrayExpressionElement::SpreadElement(_) => Err(BailError::new(UnevaluatedKind::Spread, "spread in array")),
        ArrayExpressionElement::Elision(_) => Ok(StaticValue::Null),
        other => Err(BailError::new(
            other.as_expression().map_or(UnevaluatedKind::Unsupported, expression_kind),
            "unsupported array element",
        )),
    }
}

#[derive(Debug)]
pub struct VariantStageConfig {
    pub prop: String,
    pub default_variant: Option<String>,
    pub base: Option<StaticValue>,
    /// The variants by name, in authored order.
    pub variants: StaticValue,
}

pub fn parse_variant_arg(
    obj: &ObjectExpression<'_>,
    static_values: Option<Statics<'_>>,
) -> Result<(VariantStageConfig, Vec<SkippedProperty>), BailError> {
    let mut prop = "variant".to_string();
    let mut default_variant = None;
    let mut base = None;
    let mut variants = StaticValue::Object(Vec::new());
    let mut all_skips = Vec::new();
    // A skip says why its value names no static one where it can tell.
    let skip = |key: &str, kind: UnevaluatedKind, reason: &str, value: &Expression<'_>| SkippedProperty {
        key: key.to_string(),
        kind,
        reason: match static_values.and_then(|sv| expression_clause(value, sv)) {
            Some(clause) => format!("{reason} — {clause}"),
            None => reason.to_string(),
        },
        parent: Vec::new(),
        span: span_of(value.span()),
    };

    for prop_kind in &obj.properties {
        if let ObjectPropertyKind::ObjectProperty(p) = prop_kind {
            let key = eval_property_key(&p.key)?;
            match key.as_str() {
                "prop" => match &p.value {
                    Expression::StringLiteral(lit) if let Some(text) = literal_string(lit) => prop = text.to_string(),
                    other => all_skips.push(skip("prop", expression_kind(other), "variant prop name (non-static)", other)),
                },
                "defaultVariant" => match &p.value {
                    Expression::StringLiteral(lit) if let Some(text) = literal_string(lit) => default_variant = Some(text.to_string()),
                    // A boolean variant's default names its key.
                    Expression::BooleanLiteral(lit) => default_variant = Some(lit.value.to_string()),
                    other => all_skips.push(skip(
                        "defaultVariant",
                        expression_kind(other),
                        "default variant name (non-static)",
                        other,
                    )),
                },
                "base" => {
                    if let Expression::ObjectExpression(obj) = &p.value {
                        let (val, skips, _captures) =
                            eval_object_expr_with_statics(obj, static_values)?;
                        all_skips.extend(skips.into_iter().map(|mut skip| {
                            skip.parent.insert(0, "base".to_string());
                            skip
                        }));
                        base = Some(val);
                    } else {
                        // A value that evaluates is no object; one that does
                        // not keeps the kind evaluation gave it.
                        match eval_expression_with_statics(&p.value, &mut Vec::new(), static_values) {
                            Ok(object @ StaticValue::Object(_)) => base = Some(object),
                            evaluated => {
                                let kind = evaluated.err().map_or(UnevaluatedKind::Unsupported, |bail| bail.kind);
                                all_skips.push(skip("base", kind, "variant base styles (non-static)", &p.value));
                            }
                        }
                    }
                }
                "variants" => {
                    if let Expression::ObjectExpression(obj) = &p.value {
                        for vprop in &obj.properties {
                            match vprop {
                                ObjectPropertyKind::ObjectProperty(vp) => {
                                    let vkey = eval_property_key(&vp.key)?;
                                    let mut skips = Vec::new();
                                    let vstyles = eval_expression_with_statics(
                                        &vp.value,
                                        &mut skips,
                                        static_values,
                                    )?;
                                    all_skips.extend(skips.into_iter().map(|mut skip| {
                                        skip.parent.splice(0..0, ["variants".to_string(), vkey.clone()]);
                                        skip
                                    }));
                                    variants.insert(&vkey, vstyles);
                                }
                                ObjectPropertyKind::SpreadProperty(spread) => {
                                    all_skips.push(SkippedProperty {
                                        span: span_of(spread.span),
                                        ..skip("variants", UnevaluatedKind::Spread, "variant map spread (non-static)", &spread.argument)
                                    });
                                }
                            }
                        }
                    } else {
                        match eval_expression_with_statics(&p.value, &mut Vec::new(), static_values) {
                            Ok(StaticValue::Object(entries)) => {
                                for (vkey, vstyles) in entries {
                                    variants.insert(&vkey, vstyles);
                                }
                            }
                            evaluated => {
                                let kind = evaluated.err().map_or(UnevaluatedKind::Unsupported, |bail| bail.kind);
                                all_skips.push(skip("variants", kind, "variant map (non-static)", &p.value));
                            }
                        }
                    }
                }
                _ => {}
            }
        } else if let ObjectPropertyKind::SpreadProperty(spread) = prop_kind {
            all_skips.push(SkippedProperty {
                span: span_of(spread.span),
                ..skip("variant config", UnevaluatedKind::Spread, "variant config spread (non-static)", &spread.argument)
            });
        }
    }

    Ok((
        VariantStageConfig {
            prop,
            default_variant,
            base,
            variants,
        },
        all_skips,
    ))
}

/// The variant config a static object holds, read as `parse_variant_arg`
/// reads one written inline, or why it is not one.
pub fn variant_config_of(value: &StaticValue) -> Result<VariantStageConfig, &'static str> {
    if !matches!(value, StaticValue::Object(_)) {
        return Err("it is not an object");
    }
    let prop = match value.get("prop") {
        None => "variant".to_string(),
        Some(StaticValue::String(prop)) => prop.clone(),
        Some(_) => return Err("its prop is not a static string"),
    };
    let default_variant = match value.get("defaultVariant") {
        None => None,
        Some(StaticValue::String(name)) => Some(name.clone()),
        // A boolean variant's default names its key.
        Some(StaticValue::Bool(flag)) => Some(flag.to_string()),
        Some(_) => return Err("its defaultVariant is not a static string"),
    };
    let base = match value.get("base") {
        None => None,
        Some(base @ StaticValue::Object(_)) => Some(base.clone()),
        Some(_) => return Err("its base is not a static object"),
    };
    let variants = match value.get("variants") {
        None => StaticValue::Object(Vec::new()),
        Some(variants @ StaticValue::Object(_)) => variants.clone(),
        Some(_) => return Err("its variants are not a static object"),
    };
    Ok(VariantStageConfig { prop, default_variant, base, variants })
}

#[allow(dead_code)]
pub fn parse_states_arg(
    obj: &ObjectExpression<'_>,
) -> Result<(StaticValue, Vec<SkippedProperty>), BailError> {
    let mut states = StaticValue::Object(Vec::new());
    let mut all_skips = Vec::new();

    for prop_kind in &obj.properties {
        match prop_kind {
            ObjectPropertyKind::ObjectProperty(p) => {
                let key = eval_property_key(&p.key)?;
                let mut skips = Vec::new();
                let styles = eval_expression(&p.value, &mut skips)?;
                all_skips.extend(skips);
                states.insert(&key, styles);
            }
            ObjectPropertyKind::SpreadProperty(_) => {
                return Err(BailError::new(UnevaluatedKind::Spread, "spread in states config"));
            }
        }
    }

    Ok((states, all_skips))
}

pub fn collect_static_values(program: &Program<'_>, module: &str) -> FxHashMap<String, StaticValue> {
    collect_static_values_impl(program, module, false, false)
}

/// The static values of a file in an installed or external package, where a
/// relative `asset()` specifier would resolve from the wrong origin.
pub fn collect_package_static_values(program: &Program<'_>, module: &str) -> FxHashMap<String, StaticValue> {
    collect_static_values_impl(program, module, false, true)
}

/// Rejects partially evaluated objects, so an inferred JSX value set can
/// never omit a runtime-reachable member.
pub fn collect_complete_static_values(program: &Program<'_>, module: &str) -> FxHashMap<String, StaticValue> {
    collect_static_values_impl(program, module, true, false)
}

fn collect_static_values_impl(
    program: &Program<'_>,
    module: &str,
    require_complete: bool,
    in_package: bool,
) -> FxHashMap<String, StaticValue> {
    // Style values may call `asset()`; JSX usage values never read it.
    let assets = if require_complete { FxHashMap::default() } else { system_function_bindings(program, in_package) };
    let mut values: FxHashMap<String, StaticValue> = assets.clone();
    let undefined_bound = !require_complete && module_binds(program, "undefined");

    for stmt in &program.body {
        let decl = match stmt {
            Statement::VariableDeclaration(decl) if decl.kind == VariableDeclarationKind::Const => {
                decl
            }
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(decl) = &export.declaration {
                    if decl.kind == VariableDeclarationKind::Const {
                        decl
                    } else {
                        continue;
                    }
                } else {
                    continue;
                }
            }
            _ => continue,
        };

        for declarator in &decl.declarations {
            let name = match &declarator.id {
                oxc::ast::ast::BindingPattern::BindingIdentifier(ident) => {
                    ident.name.to_string()
                }
                _ => continue,
            };

            if let Some(init) = &declarator.init {
                // Style values read earlier consts, as source order runs them;
                // JSX usage values keep reading literals only.
                let scope = if require_complete { &assets } else { &values };
                if let Some(val) = const_value(init, &name, Statics::of(scope, module), require_complete, undefined_bound) {
                    values.insert(name, val);
                }
            }
        }
    }

    values
}

/// A const initializer's static value, reading `scope`.
fn const_value(
    init: &Expression<'_>,
    name: &str,
    scope: Statics<'_>,
    require_complete: bool,
    undefined_bound: bool,
) -> Option<StaticValue> {
    match crate::chain_walk::unwrap_type_assertions(init) {
        Expression::ObjectExpression(obj) => {
            let (mut val, skips, captures) = eval_object_expr_scoped(obj, Some(scope), false).ok()?;
            if !require_complete {
                mark_lost_values(&mut val, &LostValueSource { obj, name, undefined_bound }, &skips, &captures);
                Some(val)
            } else {
                (skips.is_empty() && captures.is_empty()).then_some(val)
            }
        }
        init => {
            let mut skips = Vec::new();
            let val = eval_expression_with_statics(init, &mut skips, Some(scope)).ok()?;
            (!require_complete || skips.is_empty()).then_some(val)
        }
    }
}

/// The style value of module-scope const `name` when its initializer reads
/// no other const, as every style value was read before const initializers
/// read earlier consts. `None` when that initializer has no static value
/// then: a spread, member or computed key of another const.
pub(crate) fn pre_read_static(program: &Program<'_>, module: &str, name: &str, in_package: bool) -> Option<StaticValue> {
    let declarator = program.body.iter().find_map(|stmt| {
        let decl = match stmt {
            Statement::VariableDeclaration(decl) => decl,
            Statement::ExportDeclaration(export) => match &export.declaration {
                Declaration::VariableDeclaration(decl) => decl,
                _ => return None,
            },
            _ => return None,
        };
        (decl.kind == VariableDeclarationKind::Const).then_some(())?;
        decl.declarations.iter().find(|declarator| {
            matches!(&declarator.id, oxc::ast::ast::BindingPattern::BindingIdentifier(ident) if ident.name == name)
        })
    })?;
    let assets = system_function_bindings(program, in_package);
    const_value(declarator.init.as_ref()?, name, Statics::of(&assets, module), false, module_binds(program, "undefined"))
}

struct LostValueSource<'s, 'a> {
    obj: &'s ObjectExpression<'a>,
    name: &'s str,
    undefined_bound: bool,
}

/// Puts an unevaluated node where a const object holds what evaluation
/// could not carry statically (a skipped key, or a captured `transform`
/// callback, which only a `.props()` config loses), so whichever stage reads
/// the const can report it. Stage readers take the nodes with
/// `take_unevaluated` or `take_unevaluated_custom_props`; only serialized
/// statics strip them silently. A member read of one is a miss.
fn mark_lost_values(
    value: &mut StaticValue,
    source: &LostValueSource<'_, '_>,
    skips: &[SkippedProperty],
    captures: &[CapturedTransform],
) {
    let mut marks: Vec<(Vec<String>, &str, UnevaluatedKind, String)> = Vec::new();
    for capture in captures {
        let parent = capture.key.strip_suffix(".transform").map_or_else(Vec::new, |parent| parent.split('.').map(str::to_string).collect());
        marks.push((parent, "transform", UnevaluatedKind::CapturedTransform, format!("an inline function in const '{}'", source.name)));
    }
    for skip in skips {
        let absent = skip.key == "transform"
            && transform_value_at(source.obj, &skip.parent)
                .is_some_and(|expr| is_absent_value(expr, source.undefined_bound));
        if !absent {
            marks.push((skip.parent.clone(), &skip.key, skip.kind, format!("{} in const '{}'", skip.reason, source.name)));
        }
    }
    // Each object's lost keys, in order: a const may hold thousands of keys
    // and lose many of them, and each object is indexed once for all of its
    // own. Objects apart commute: a lost value is never an object, so one
    // that replaces another's holder erases it whichever comes first.
    let mut held: Vec<(Vec<String>, Vec<LostKey<'_>>)> = Vec::new();
    let mut held_at: FxHashMap<Vec<String>, usize> = FxHashMap::default();
    for (parent, key, kind, clause) in marks {
        let at = *held_at.entry(parent.clone()).or_insert_with(|| {
            held.push((parent, Vec::new()));
            held.len() - 1
        });
        held[at].1.push((key, kind, clause));
    }
    for (parent, keys) in held {
        mark_lost_keys(value, &parent, keys);
    }
}

/// A key a const lost, how, and the clause that says so.
type LostKey<'a> = (&'a str, UnevaluatedKind, String);

/// As `insert` of each key into the object at `parent`, `get_mut` by
/// `get_mut`: in place where it has the key, else last.
fn mark_lost_keys(value: &mut StaticValue, parent: &[String], keys: Vec<LostKey<'_>>) {
    let mut current = value;
    for segment in parent {
        match current.get_mut(segment) {
            Some(next) => current = next,
            None => return,
        }
    }
    let Some(entries) = current.entries_mut() else { return };
    let mut positions: FxHashMap<String, usize> = FxHashMap::default();
    for (at, (name, _)) in entries.iter().enumerate() {
        positions.entry(name.clone()).or_insert(at);
    }
    for (key, kind, clause) in keys {
        let lost = StaticValue::Unevaluated(Unevaluated { kind, clause });
        match positions.get(key) {
            Some(&at) => entries[at].1 = lost,
            None => {
                positions.insert(key.to_string(), entries.len());
                entries.push((key.to_string(), lost));
            }
        }
    }
}

/// A static binding some use may change before a style reads it: every
/// read refuses, uncertain as Flow's `Stable` exposure of the binding says
/// (`uncertainty`), and diagnostics name `reason`. `held` is the binding's
/// `pre_read_static` value, which serialized facts carry. `openings` are
/// the sites of every unread module's opening that may change it, the
/// first of which `reason` names.
#[derive(Debug, Clone)]
pub(crate) struct Unsettled {
    pub(crate) reason: String,
    pub(crate) uncertainty: Uncertainty,
    pub(crate) held: Option<StaticValue>,
    pub(crate) openings: Vec<String>,
}

thread_local! {
    /// The openings behind each read `uncertain_clause` refused since the
    /// last `take_refusing_openings`.
    static REFUSING_OPENINGS: std::cell::RefCell<std::collections::BTreeSet<String>> = Default::default();
}

/// The sites of the openings behind every read refused since the last call,
/// emptying the record: what a chain evaluated in between lost to them.
pub(crate) fn take_refusing_openings() -> std::collections::BTreeSet<String> {
    REFUSING_OPENINGS.with(|openings| std::mem::take(&mut *openings.borrow_mut()))
}

/// The static values a reader sees in one module, with the bindings that
/// are unsettled. Every read of a binding goes through `static_value`.
#[derive(Clone, Copy)]
pub struct Statics<'s> {
    values: &'s FxHashMap<String, StaticValue>,
    unsettled: Option<&'s FxHashMap<String, Unsettled>>,
    module: &'s str,
}

impl<'s> Statics<'s> {
    pub(crate) fn new(
        values: &'s FxHashMap<String, StaticValue>,
        unsettled: &'s FxHashMap<String, Unsettled>,
        module: &'s str,
    ) -> Self {
        Self { values, unsettled: Some(unsettled), module }
    }

    /// `module`'s static values, none of them unsettled.
    pub(crate) fn of(values: &'s FxHashMap<String, StaticValue>, module: &'s str) -> Self {
        Self { values, unsettled: None, module }
    }

    /// Statics that read nothing, so they name no module.
    pub(crate) fn empty() -> Statics<'static> {
        static EMPTY: std::sync::OnceLock<FxHashMap<String, StaticValue>> = std::sync::OnceLock::new();
        Statics { values: EMPTY.get_or_init(FxHashMap::default), unsettled: None, module: "" }
    }

    /// Whether `name` has a static value.
    pub(crate) fn contains(self, name: &str) -> bool {
        self.values.contains_key(name)
    }

    /// Whether no binding has a static value.
    pub(crate) fn is_empty(self) -> bool {
        self.values.is_empty()
    }
}

/// The unevaluated node on `path` within `value`, with the path to it, if
/// any; the path stops there, as a read does.
fn unevaluated_on<'v>(value: &'v StaticValue, path: &[&str]) -> Option<(&'v Unevaluated, Vec<String>)> {
    let mut current = value;
    let mut at = Vec::new();
    for segment in path {
        if let StaticValue::Unevaluated(unevaluated) = current {
            return Some((unevaluated, at));
        }
        current = current.get(segment)?;
        at.push((*segment).to_string());
    }
    match current {
        StaticValue::Unevaluated(unevaluated) => Some((unevaluated, at)),
        _ => None,
    }
}

/// What binding `name` holds at member `path` (spec §6.2 F1a), or `None`
/// for a binding with no static value or a path to no member. It is
/// `Exact` only where evaluation settled every node on the path and Flow
/// saw nothing that may change the binding. An unevaluated node is
/// uncertain at its path in the binding's object; an unsettled binding as
/// Flow's exposure of it says, joined with an unevaluated node of its held
/// value.
pub(crate) fn static_value<'s>(statics: Statics<'s>, name: &str, path: &[&str]) -> Option<Known<&'s StaticValue>> {
    let node = |unevaluated: &Unevaluated, at: Vec<String>| {
        Uncertainty::new(
            ReasonId::Unevaluated(unevaluated.kind),
            Region::of(RegionAtom::Path(ObjectId::new(statics.module, name), at)),
        )
    };
    if let Some(unsettled) = statics.unsettled.and_then(|unsettled| unsettled.get(name)) {
        let held = unsettled.held.as_ref().and_then(|held| unevaluated_on(held, path));
        return Some(Known::Uncertain(match held {
            Some((unevaluated, at)) => unsettled.uncertainty.clone().join(node(unevaluated, at)),
            None => unsettled.uncertainty.clone(),
        }));
    }
    let value = statics.values.get(name)?;
    if let Some((unevaluated, at)) = unevaluated_on(value, path) {
        return Some(Known::Uncertain(node(unevaluated, at)));
    }
    let mut current = value;
    for segment in path {
        current = current.get(segment)?;
    }
    Some(Known::Exact(current))
}

/// The clause a diagnostic gives where binding `name` at member `path` is
/// uncertain: the unsettled binding's use, or the unevaluated node's
/// clause. Diagnostics only: no decision reads it.
pub(crate) fn uncertain_clause<'s>(statics: Statics<'s>, name: &str, path: &[&str]) -> Option<&'s str> {
    if let Some(unsettled) = statics.unsettled.and_then(|unsettled| unsettled.get(name)) {
        REFUSING_OPENINGS.with(|openings| openings.borrow_mut().extend(unsettled.openings.iter().cloned()));
        return Some(&unsettled.reason);
    }
    unevaluated_on(statics.values.get(name)?, path).map(|(unevaluated, _)| unevaluated.clause.as_str())
}

/// A static value as JSON, for a stage's config and serialized facts. The
/// `asset` function is spelled as the object `{ "$animus.asset": scope }`,
/// as those outputs carry it; no unevaluated node remains where JSON is
/// written, since every reader takes them first.
pub(crate) fn plain(value: &StaticValue) -> Value {
    match value {
        StaticValue::Null | StaticValue::Unevaluated(_) => Value::Null,
        StaticValue::Bool(flag) => Value::Bool(*flag),
        StaticValue::Number(StaticNumber(number)) => Value::Number(number.clone()),
        StaticValue::String(text) => Value::String(text.clone()),
        StaticValue::Array(items) => Value::Array(items.iter().map(plain).collect()),
        StaticValue::Object(entries) => {
            Value::Object(entries.iter().map(|(key, value)| (key.clone(), plain(value))).collect())
        }
        StaticValue::SystemFunction(SystemFunction::Asset { in_project }) => {
            serde_json::json!({ ASSET_FUNCTION: if *in_project { ASSET_IN_PROJECT } else { ASSET_IN_PACKAGE } })
        }
        StaticValue::SystemFunction(SystemFunction::FirstThatWorks) => {
            serde_json::json!({ FIRST_THAT_WORKS_FUNCTION: true })
        }
        StaticValue::SystemFunction(SystemFunction::DefineVars) => {
            serde_json::json!({ DEFINE_VARS_FUNCTION: true })
        }
    }
}

/// How JSON spells the `defineVars` function from `@animus-ui/effect-ui`.
const DEFINE_VARS_FUNCTION: &str = "$animus.defineVarsFunction";

/// How JSON spells the `firstThatWorks` function, a local bound to
/// `@animus-ui/react`'s `firstThatWorks`.
const FIRST_THAT_WORKS_FUNCTION: &str = "$animus.firstThatWorksFunction";

/// How a style value spells a `firstThatWorks(…)` call: the one key of an
/// object holding its members, preferred first. No style key starts with `$`.
pub(crate) const FIRST_THAT_WORKS: &str = "$animus.firstThatWorks";

/// How JSON spells the `asset` function, a local bound to
/// `@animus-ui/react`'s `asset`, by its scope: in a project file the host
/// resolves a relative specifier as every relative `asset()` is resolved,
/// from the project root; in a package file that would be the wrong origin.
const ASSET_FUNCTION: &str = "$animus.asset";
const ASSET_IN_PROJECT: &str = "project";
const ASSET_IN_PACKAGE: &str = "package";

/// The placeholder `asset()` returns: the host substitutes the resolved URL.
pub(crate) const ASSET_PLACEHOLDER_PREFIX: &str = "animus-asset:";

/// A specifier `asset()` resolves against the declaring file's directory.
fn is_relative_specifier(specifier: &str) -> bool {
    specifier.starts_with("./") || specifier.starts_with("../")
}

/// A call through a local bound to a system function, or `.fallback(...)` on a
/// static CSS custom property descriptor from `kitVars` / `defineVars`; `None`
/// for any other call.
fn eval_system_call(
    call: &oxc::ast::ast::CallExpression<'_>,
    skips: &mut Vec<SkippedProperty>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Option<Result<StaticValue, BailError>> {
    if let Expression::StaticMemberExpression(member) = &call.callee {
        if member.property.name.as_str() == "fallback" {
            if let Some(StaticValue::String(var_name)) = static_values
                .and_then(|sv| static_path_value(&member.object, sv))
                .and_then(|descriptor| descriptor.get("name"))
            {
                if var_name.starts_with("--") {
                    return Some(eval_var_fallback_call(
                        call,
                        var_name,
                        skips,
                        static_values,
                        keyframes_eligible,
                    ));
                }
            }
        }
    }
    let Expression::Identifier(callee) = &call.callee else {
        return None;
    };
    let Known::Exact(&StaticValue::SystemFunction(function)) = static_value(static_values?, callee.name.as_str(), &[])?
    else {
        return None;
    };
    Some(match function {
        SystemFunction::Asset { in_project } => eval_asset_call(call, in_project),
        SystemFunction::FirstThatWorks => eval_first_that_works_call(call, skips, static_values, keyframes_eligible),
        SystemFunction::DefineVars => eval_define_vars_call(call, skips, static_values, keyframes_eligible),
    })
}

fn eval_var_fallback_call(
    call: &oxc::ast::ast::CallExpression<'_>,
    var_name: &str,
    skips: &mut Vec<SkippedProperty>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Result<StaticValue, BailError> {
    let [arg] = call.arguments.as_slice() else {
        return Err(BailError::new(UnevaluatedKind::Call, "var.fallback() requires a single fallback argument (non-static)"));
    };
    let Some(expr) = arg.as_expression() else {
        return Err(BailError::new(UnevaluatedKind::Call, "var.fallback() of a spread argument (non-static)"));
    };
    match eval_expression_scoped(expr, skips, static_values, keyframes_eligible)? {
        StaticValue::String(text) => Ok(StaticValue::String(format!("var({var_name}, {text})"))),
        StaticValue::Number(StaticNumber(num)) => Ok(StaticValue::String(format!("var({var_name}, {num})"))),
        _ => Err(BailError::new(UnevaluatedKind::Call, "var.fallback() argument must be a static string or number (non-static)")),
    }
}

fn to_kebab_case(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        if ch.is_ascii_uppercase() {
            out.push('-');
            out.push(ch.to_ascii_lowercase());
        } else {
            out.push(ch);
        }
    }
    out
}

fn var_descriptor_value(
    name: &str,
    syntax: &str,
    inherits: bool,
    external: bool,
    initial_value: Option<&str>,
) -> StaticValue {
    let mut entries = vec![
        ("name".to_string(), StaticValue::String(name.to_string())),
        ("ref".to_string(), StaticValue::String(format!("var({name})"))),
        ("syntax".to_string(), StaticValue::String(syntax.to_string())),
        ("inherits".to_string(), StaticValue::Bool(inherits)),
        ("external".to_string(), StaticValue::Bool(external)),
    ];
    if let Some(init) = initial_value {
        entries.push(("initialValue".to_string(), StaticValue::String(init.to_string())));
    }
    StaticValue::Object(entries)
}

fn eval_define_vars_call(
    call: &oxc::ast::ast::CallExpression<'_>,
    skips: &mut Vec<SkippedProperty>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Result<StaticValue, BailError> {
    let [scope_arg, defs_arg] = call.arguments.as_slice() else {
        return Err(BailError::new(UnevaluatedKind::Call, "defineVars() requires (scope, defs) arguments (non-static)"));
    };
    let (Some(scope_expr), Some(defs_expr)) = (scope_arg.as_expression(), defs_arg.as_expression()) else {
        return Err(BailError::new(UnevaluatedKind::Call, "defineVars() of a spread argument (non-static)"));
    };
    let StaticValue::String(scope) = eval_expression_scoped(scope_expr, skips, static_values, keyframes_eligible)? else {
        return Err(BailError::new(UnevaluatedKind::Call, "defineVars() scope must be a static string (non-static)"));
    };
    let StaticValue::Object(defs_entries) = eval_expression_scoped(defs_expr, skips, static_values, keyframes_eligible)? else {
        return Err(BailError::new(UnevaluatedKind::Call, "defineVars() definitions must be a static object (non-static)"));
    };
    let mut entries = Vec::with_capacity(defs_entries.len() + 1);
    for (key, def_val) in defs_entries {
        let css_name = format!("--{scope}-{}", to_kebab_case(&key));
        let syntax = def_val.get("syntax").and_then(StaticValue::as_str).unwrap_or("*");
        let inherits = matches!(def_val.get("inherits"), Some(StaticValue::Bool(true)));
        let initial_value = def_val.get("initialValue").and_then(StaticValue::as_str);
        entries.push((key, var_descriptor_value(&css_name, syntax, inherits, false, initial_value)));
    }
    entries.push(("$scope".to_string(), StaticValue::String(scope)));
    Ok(StaticValue::Object(entries))
}

fn kit_vars_static_value() -> StaticValue {
    let kv = |name: &str, syntax: &str, inherits: bool, initial: Option<&str>| {
        var_descriptor_value(name, syntax, inherits, true, initial)
    };
    let obj = |entries: Vec<(&str, StaticValue)>| {
        StaticValue::Object(entries.into_iter().map(|(k, v)| (k.to_string(), v)).collect())
    };
    obj(vec![
        ("accordion", obj(vec![
            ("panel", obj(vec![
                ("height", kv("--accordion-panel-height", "<length>", true, None)),
                ("width", kv("--accordion-panel-width", "<length>", true, None)),
            ])),
        ])),
        ("collapsible", obj(vec![
            ("panel", obj(vec![
                ("height", kv("--collapsible-panel-height", "<length>", true, None)),
                ("width", kv("--collapsible-panel-width", "<length>", true, None)),
            ])),
        ])),
        ("dialog", obj(vec![
            ("popup", obj(vec![
                ("nestedDialogs", kv("--nested-dialogs", "<number>", true, Some("0"))),
            ])),
        ])),
        ("drawer", obj(vec![
            ("popup", obj(vec![
                ("nestedDrawers", kv("--nested-drawers", "<number>", true, Some("0"))),
                ("height", kv("--drawer-height", "<length>", true, None)),
                ("frontmostHeight", kv("--drawer-frontmost-height", "<length>", true, None)),
                ("keyboardInset", kv("--drawer-keyboard-inset", "<length>", true, Some("0px"))),
                ("snapPointOffset", kv("--drawer-snap-point-offset", "<length>", true, None)),
                ("swipeMovementX", kv("--drawer-swipe-movement-x", "<length>", true, None)),
                ("swipeMovementY", kv("--drawer-swipe-movement-y", "<length>", true, None)),
                ("swipeProgress", kv("--drawer-swipe-progress", "<number>", true, Some("0"))),
                ("swipeStrength", kv("--drawer-swipe-strength", "<number>", true, Some("0"))),
            ])),
        ])),
        ("positioner", obj(vec![
            ("anchorWidth", kv("--anchor-width", "<length>", true, None)),
            ("anchorHeight", kv("--anchor-height", "<length>", true, None)),
            ("availableWidth", kv("--available-width", "<length>", true, None)),
            ("availableHeight", kv("--available-height", "<length>", true, None)),
            ("transformOrigin", kv("--transform-origin", "*", true, None)),
            ("width", kv("--positioner-width", "<length>", true, None)),
            ("height", kv("--positioner-height", "<length>", true, None)),
            ("popupWidth", kv("--popup-width", "<length>", true, None)),
            ("popupHeight", kv("--popup-height", "<length>", true, None)),
            ("arrowX", kv("--ui-kit-arrow-x", "<length>", true, None)),
            ("arrowY", kv("--ui-kit-arrow-y", "<length>", true, None)),
        ])),
        ("scrollArea", obj(vec![
            ("root", obj(vec![
                ("cornerWidth", kv("--scroll-area-corner-width", "<length>", true, None)),
                ("cornerHeight", kv("--scroll-area-corner-height", "<length>", true, None)),
            ])),
            ("viewport", obj(vec![
                ("overflowXStart", kv("--scroll-area-overflow-x-start", "<length>", false, Some("0px"))),
                ("overflowXEnd", kv("--scroll-area-overflow-x-end", "<length>", false, Some("0px"))),
                ("overflowYStart", kv("--scroll-area-overflow-y-start", "<length>", false, Some("0px"))),
                ("overflowYEnd", kv("--scroll-area-overflow-y-end", "<length>", false, Some("0px"))),
            ])),
            ("scrollbar", obj(vec![
                ("thumbWidth", kv("--scroll-area-thumb-width", "<length>", true, None)),
                ("thumbHeight", kv("--scroll-area-thumb-height", "<length>", true, None)),
            ])),
        ])),
        ("slider", obj(vec![
            ("thumb", obj(vec![
                ("position", kv("--slider-thumb-position", "<percentage>", true, None)),
            ])),
            ("indicator", obj(vec![
                ("start", kv("--slider-indicator-start", "<percentage>", true, None)),
                ("size", kv("--slider-indicator-size", "<percentage>", true, None)),
            ])),
        ])),
        ("tabs", obj(vec![
            ("indicator", obj(vec![
                ("left", kv("--active-tab-left", "<length>", true, None)),
                ("right", kv("--active-tab-right", "<length>", true, None)),
                ("top", kv("--active-tab-top", "<length>", true, None)),
                ("bottom", kv("--active-tab-bottom", "<length>", true, None)),
                ("width", kv("--active-tab-width", "<length>", true, None)),
                ("height", kv("--active-tab-height", "<length>", true, None)),
            ])),
        ])),
        ("toast", obj(vec![
            ("root", obj(vec![
                ("height", kv("--toast-height", "<length>", true, None)),
                ("frontmostHeight", kv("--toast-frontmost-height", "<length>", true, None)),
                ("index", kv("--toast-index", "<integer>", true, Some("0"))),
                ("offsetY", kv("--toast-offset-y", "<length>", true, Some("0px"))),
            ])),
        ])),
        ("virtualKeyboard", obj(vec![
            ("inset", kv("--keyboard-inset", "<length>", true, Some("0px"))),
        ])),
    ])
}

/// `asset('literal')`, as the placeholder it returns.
fn eval_asset_call(call: &oxc::ast::ast::CallExpression<'_>, relative_allowed: bool) -> Result<StaticValue, BailError> {
    let [Argument::StringLiteral(specifier)] = call.arguments.as_slice() else {
        return Err(BailError::new(UnevaluatedKind::Call, "asset() of a non-literal specifier (non-static)"));
    };
    let specifier = literal_string(specifier).ok_or_else(lone_surrogate)?;
    if is_relative_specifier(specifier) && !relative_allowed {
        return Err(BailError::new(UnevaluatedKind::Call, 
            "asset() of a relative specifier in a package file, which would resolve from the wrong origin (non-static)",
        ));
    }
    Ok(StaticValue::String(format!("{ASSET_PLACEHOLDER_PREFIX}{specifier}")))
}

/// `firstThatWorks(…)`, as the members it falls back through: each a static
/// string or number, two or more.
fn eval_first_that_works_call(
    call: &oxc::ast::ast::CallExpression<'_>,
    skips: &mut Vec<SkippedProperty>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Result<StaticValue, BailError> {
    let bail = |reason: &str| Err(BailError::new(UnevaluatedKind::Call, format!("firstThatWorks() {reason} (non-static)")));
    if call.arguments.len() < 2 {
        return bail("of fewer than two members");
    }
    let mut members = Vec::with_capacity(call.arguments.len());
    for argument in &call.arguments {
        let Some(expression) = argument.as_expression() else {
            return bail("of a spread member");
        };
        match eval_expression_scoped(expression, skips, static_values, keyframes_eligible) {
            Ok(member @ (StaticValue::String(_) | StaticValue::Number(_))) => members.push(member),
            Ok(_) => return bail("of a member that is no string or number"),
            Err(err) => return Err(BailError::new(err.kind, format!("firstThatWorks() member — {}", err.reason))),
        }
    }
    Ok(StaticValue::Object(vec![(FIRST_THAT_WORKS.to_string(), StaticValue::Array(members))]))
}

/// A template with no expression, or whose every expression is a static
/// string or number, as JavaScript evaluates it: its cooked text, and each
/// number as `String(n)` writes it. A text with no cooked value, or a number
/// this may not print as JavaScript does, keeps the template non-static.
fn eval_static_template(
    tpl: &oxc::ast::ast::TemplateLiteral<'_>,
    static_values: Option<Statics<'_>>,
    keyframes_eligible: bool,
) -> Option<StaticValue> {
    let mut parts = Vec::with_capacity(tpl.expressions.len());
    for expression in &tpl.expressions {
        let mut skips = Vec::new();
        let part = match eval_expression_scoped(expression, &mut skips, static_values, keyframes_eligible).ok()? {
            StaticValue::String(text) => text,
            StaticValue::Number(StaticNumber(number)) => js_number_text(&number)?,
            _ => return None,
        };
        parts.push(part);
    }
    let mut text = String::new();
    for (index, quasi) in tpl.quasis.iter().enumerate() {
        text.push_str(cooked_text(quasi)?);
        if let Some(part) = parts.get(index) {
            text.push_str(part);
        }
    }
    Some(StaticValue::String(text))
}

/// The name a property `key` writes, as `static_name` reads it but for a
/// number, which writes its `String(n)` where `js_number_key` proves it:
/// none where the walk cannot spell it, as for a key the code computes.
pub(crate) fn property_name<'a>(key: &PropertyKey<'a>) -> Option<std::borrow::Cow<'a, str>> {
    match key {
        PropertyKey::NumericLiteral(number) => js_number_key(number.value).map(std::borrow::Cow::Owned),
        key => key.static_name().and_then(oxc::ast::StaticPropertyName::into_cow_str),
    }
}

/// The property name a number key writes, JavaScript's `String(n)`, where
/// `js_number_text` proves it (`0x10` writes `16`).
pub(crate) fn js_number_key(value: f64) -> Option<String> {
    js_number_text(&json_number(value)?)
}

/// `number` as JavaScript's `String(n)` writes it, where its own text
/// provably is that: an integer within ±2^53, or a finite fraction printed
/// without an exponent that reads back as the same value.
pub(crate) fn js_number_text(number: &serde_json::Number) -> Option<String> {
    const SAFE: u64 = 1 << 53;
    if let Some(integer) = number.as_i64() {
        return (integer.unsigned_abs() <= SAFE).then(|| integer.to_string());
    }
    if let Some(integer) = number.as_u64() {
        return (integer <= SAFE).then(|| integer.to_string());
    }
    let value = number.as_f64()?;
    let text = number.to_string();
    (value.is_finite() && value.fract() != 0.0 && !text.contains(['e', 'E']) && text.parse::<f64>() == Ok(value)).then_some(text)
}

/// Whether a value holds an `asset()` placeholder with a relative
/// specifier, which only its own file may use.
pub(crate) fn carries_relative_asset(value: &StaticValue) -> bool {
    match value {
        StaticValue::String(text) => text
            .match_indices(ASSET_PLACEHOLDER_PREFIX)
            .any(|(at, prefix)| is_relative_specifier(&text[at + prefix.len()..])),
        StaticValue::Array(items) => items.iter().any(carries_relative_asset),
        StaticValue::Object(entries) => entries.iter().any(|(_, value)| carries_relative_asset(value)),
        _ => false,
    }
}

/// The module's locals imported as `asset` or `firstThatWorks` from
/// `@animus-ui/react`, bound to those functions; `asset` for a project or a
/// package file.
fn system_function_bindings(program: &Program<'_>, in_package: bool) -> FxHashMap<String, StaticValue> {
    let mut bindings = FxHashMap::default();
    for stmt in &program.body {
        let Statement::ImportDeclaration(import) = stmt else {
            continue;
        };
        if !import.source.value.as_str().is_some_and(crate::usage_facts::is_animus_system_specifier) {
            continue;
        }
        for specifier in import.specifiers.iter().flatten() {
            if let oxc::ast::ast::ImportDeclarationSpecifier::ImportSpecifier(named) = specifier {
                let value = match named.imported.name().as_str() {
                    "asset" => StaticValue::SystemFunction(SystemFunction::Asset { in_project: !in_package }),
                    "firstThatWorks" => StaticValue::SystemFunction(SystemFunction::FirstThatWorks),
                    "defineVars" => StaticValue::SystemFunction(SystemFunction::DefineVars),
                    "kitVars" => kit_vars_static_value(),
                    _ => continue,
                };
                bindings.insert(named.local.name.to_string(), value);
            }
        }
    }
    bindings
}

/// What a `.props()` value lost through const configs, as `(prop, reason)`;
/// `skipped` holds the losses inside a config, as per-property skips.
#[derive(Default)]
pub(crate) struct LostCustomProps {
    pub transforms: Vec<(String, String)>,
    pub configs: Vec<(String, String)>,
    pub skipped: Vec<(String, String)>,
}

/// Takes the unevaluated top-level custom prop configs and their
/// `transform` from a `.props()` value, then takes every other unevaluated
/// node as a skip.
pub(crate) fn take_unevaluated_custom_props(value: &mut StaticValue) -> LostCustomProps {
    let mut lost = LostCustomProps::default();
    if let Some(configs) = value.entries_mut() {
        configs.retain(|(prop, config)| match config {
            StaticValue::Unevaluated(unevaluated) => {
                lost.configs.push((prop.clone(), unevaluated.clause.clone()));
                false
            }
            _ => true,
        });
        for (prop, config) in configs.iter_mut() {
            let Some(entries) = config.entries_mut() else {
                continue;
            };
            let transform = entries
                .iter()
                .position(|(key, value)| key == "transform" && matches!(value, StaticValue::Unevaluated(_)));
            if let Some(at) = transform {
                // Removed as JSON's map removed it, the last entry taking its
                // place, since the order decides the config's class.
                if let (_, StaticValue::Unevaluated(unevaluated)) = entries.swap_remove(at) {
                    lost.transforms.push((prop.clone(), unevaluated.clause));
                }
            }
        }
    }
    lost.skipped = take_unevaluated(value);
    lost
}

/// Removes the unevaluated nodes from a stage value reached through a const,
/// returning each, as a dotted path, with its clause. A captured inline
/// `transform` is removed without a skip.
pub(crate) fn take_unevaluated(value: &mut StaticValue) -> Vec<(String, String)> {
    take_unevaluated_segments(value)
        .into_iter()
        .map(|(path, unevaluated)| (path.join("."), unevaluated.clause))
        .collect()
}

/// `take_unevaluated` with each path as its key segments, since a selector
/// key can itself contain a dot.
pub(crate) fn take_unevaluated_segments(value: &mut StaticValue) -> Vec<(Vec<String>, Unevaluated)> {
    let mut lost = Vec::new();
    collect_unevaluated(value, &[], &mut lost);
    lost
}

/// Each unevaluated node an object entry holds, with its key segments; an
/// array's items are read at the array's own path.
fn collect_unevaluated(value: &mut StaticValue, path: &[String], lost: &mut Vec<(Vec<String>, Unevaluated)>) {
    match value {
        StaticValue::Array(items) => items.iter_mut().for_each(|item| collect_unevaluated(item, path, lost)),
        value => {
            let Some(entries) = value.entries_mut() else { return };
            entries.retain_mut(|(key, child)| {
                let at = [path, std::slice::from_ref(key)].concat();
                match child {
                    StaticValue::Unevaluated(unevaluated) => {
                        if unevaluated.kind != UnevaluatedKind::CapturedTransform {
                            lost.push((at, unevaluated.clone()));
                        }
                        false
                    }
                    child => {
                        collect_unevaluated(child, &at, lost);
                        true
                    }
                }
            });
        }
    }
}

/// Removes every unevaluated node without reporting: serialized statics are
/// not a stage reader, so the stage that later reads one reports its losses.
pub(crate) fn strip_unevaluated(value: &mut StaticValue) {
    take_unevaluated_segments(value);
}

/// Whether a module-scope declaration or import binds `name`; chain and
/// const initializers are top-level, so only module scope can shadow there.
pub(crate) fn module_binds(program: &Program<'_>, name: &str) -> bool {
    let declares = |decl: &Declaration<'_>| match decl {
        Declaration::VariableDeclaration(var) => var
            .declarations
            .iter()
            .any(|d| d.id.get_binding_identifiers().iter().any(|id| id.name == name)),
        Declaration::FunctionDeclaration(func) => func.id.as_ref().is_some_and(|id| id.name == name),
        Declaration::ClassDeclaration(class) => class.id.as_ref().is_some_and(|id| id.name == name),
        Declaration::TSEnumDeclaration(decl) => decl.id.name == name,
        Declaration::TSImportEqualsDeclaration(decl) => decl.id.name == name,
        Declaration::TSNamespaceDeclaration(decl) => decl.id.name == name,
        // `declare module 'x' {}` names a module, and binds nothing.
        _ => false,
    };
    program.body.iter().any(|stmt| match stmt {
        Statement::ImportDeclaration(import) => import
            .specifiers
            .iter()
            .flatten()
            .any(|spec| spec.local().name == name),
        Statement::ExportDeclaration(export) => declares(&export.declaration),
        Statement::ExportDefaultDeclaration(export) => match &export.declaration {
            oxc::ast::ast::ExportDefaultDeclarationKind::FunctionDeclaration(func) => {
                func.id.as_ref().is_some_and(|id| id.name == name)
            }
            oxc::ast::ast::ExportDefaultDeclarationKind::ClassDeclaration(class) => {
                class.id.as_ref().is_some_and(|id| id.name == name)
            }
            _ => false,
        },
        other => other.as_declaration().is_some_and(declares),
    })
}

/// An explicitly absent transform: unshadowed `undefined` or `void 0`.
pub(crate) fn is_absent_value(expr: &Expression<'_>, undefined_bound: bool) -> bool {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(id) => id.name == "undefined" && !undefined_bound,
        Expression::UnaryExpression(unary) => {
            unary.operator == UnaryOperator::Void
                && matches!(unary.argument, Expression::NumericLiteral(_))
        }
        _ => false,
    }
}

/// The `transform` value the evaluator read in the object at `parent`
/// (a skip's keys), following its nested-object descent.
pub(crate) fn transform_value_at<'s, 'a>(
    obj: &'s ObjectExpression<'a>,
    parent: &[String],
) -> Option<&'s Expression<'a>> {
    let mut current = obj;
    for segment in parent {
        match crate::chain_walk::unwrap_type_assertions(last_property(current, segment)?) {
            Expression::ObjectExpression(inner) => current = inner,
            _ => return None,
        }
    }
    last_property(current, "transform")
}

fn last_property<'s, 'a>(obj: &'s ObjectExpression<'a>, key: &str) -> Option<&'s Expression<'a>> {
    obj.properties.iter().rev().find_map(|prop| match prop {
        ObjectPropertyKind::ObjectProperty(prop)
            if !prop.computed && eval_property_key(&prop.key).is_ok_and(|k| k == key) =>
        {
            Some(&prop.value)
        }
        _ => None,
    })
}

pub fn collect_static_exports(
    exports_pairs: &[(Option<String>, String)],
    static_values: &FxHashMap<String, Value>,
) -> FxHashMap<String, Value> {
    let mut exports = FxHashMap::default();

    for (local_name, exported_name) in exports_pairs {
        if let Some(local) = local_name {
            if let Some(value) = static_values.get(local) {
                exports.insert(exported_name.clone(), value.clone());
            }
        }
    }

    exports
}
