use oxc::allocator::Allocator;
use oxc::ast::ast::{Expression, ObjectExpression, ObjectPropertyKind};
use oxc::span::{GetSpan, SourceType, Span};
use serde_json::Value;

use crate::chain_walk::{unwrap_type_assertions, ChainStage};

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Written {
    Equals(Value),
    Contains(String),
    Any,
    Key,
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Seek {
    pub key: Option<String>,
    pub written: Written,
    pub breakpoint: Option<String>,
    pub origin: Option<(String, Option<String>)>,
}

#[derive(Debug, Clone)]
pub(crate) struct ValueSite {
    pub seek: Seek,
    pub stages: Vec<ChainStage>,
}

pub(crate) struct Found {
    pub start: u32,
    pub end: u32,
    pub key: Option<String>,
}

impl Seek {
    pub(crate) fn value(key: Option<&str>, written: Written) -> Self {
        Self { key: key.map(str::to_string), written, breakpoint: None, origin: None }
    }

    fn matches(&self, expr: &Expression<'_>) -> bool {
        let literal = || {
            crate::eval::eval_expression_with_statics(unwrap_type_assertions(expr), &mut Vec::new(), None)
                .ok()
                .map(|value| crate::eval::plain(&value))
        };
        match &self.written {
            Written::Any | Written::Key => true,
            Written::Equals(wanted) => literal().is_some_and(|found| same_value(&found, wanted)),
            Written::Contains(text) => literal().is_some_and(|found| found.as_str().is_some_and(|found| found.contains(text.as_str()))),
        }
    }
}

fn same_value(found: &Value, wanted: &Value) -> bool {
    match (found.as_f64(), wanted.as_f64()) {
        (Some(found), Some(wanted)) => found == wanted,
        _ => found == wanted,
    }
}

impl ValueSite {
    pub(crate) fn find(&self, source: &str) -> Option<Found> {
        self.find_keyed(source).or_else(|| match (&self.seek.key, &self.seek.written) {
            (Some(_), Written::Contains(_)) => {
                Self { seek: Seek { key: None, ..self.seek.clone() }, stages: self.stages.clone() }.find_keyed(source)
            }
            _ => None,
        })
    }

    fn find_keyed(&self, source: &str) -> Option<Found> {
        self.stages.iter().find_map(|stage| {
            let span = if stage.method == "compound" { stage.second_arg_span? } else { stage.arg_span };
            self.in_stage(&stage.method, source, span)
        })
    }

    fn in_stage(&self, method: &str, source: &str, (start, end): (u32, u32)) -> Option<Found> {
        let text = source.get(start as usize..end as usize)?;
        let allocator = Allocator::default();
        let parsed = oxc::parser::Parser::new(&allocator, text, SourceType::tsx()).parse_expression().ok()?;
        let Expression::ObjectExpression(argument) = unwrap_type_assertions(&parsed) else { return None };
        let roots: Vec<&Expression<'_>> = match (&self.seek.origin, method) {
            (Some((axis, option)), "variant") => {
                let names = property(argument, "prop").map_or(Some("variant".to_string()), literal_text);
                if names.as_deref() != Some(axis.as_str()) {
                    return None;
                }
                match option {
                    Some(option) => property(argument, "variants")
                        .and_then(as_object)
                        .and_then(|options| property(options, option))
                        .into_iter()
                        .collect(),
                    None => property(argument, "base").into_iter().collect(),
                }
            }
            (Some(_), _) => return None,
            (None, "styles" | "compound") => return self.in_object(argument).map(|found| found.shifted(start)),
            (None, "states") => properties(argument).map(|(_, value)| value).collect(),
            (None, "variant") => property(argument, "base")
                .into_iter()
                .chain(property(argument, "variants").and_then(as_object).into_iter().flat_map(|options| properties(options).map(|(_, value)| value)))
                .collect(),
            _ => return None,
        };
        roots.into_iter().filter_map(as_object).find_map(|root| self.in_object(root)).map(|found| found.shifted(start))
    }

    fn in_object(&self, object: &ObjectExpression<'_>) -> Option<Found> {
        for (key, key_span, value) in members(object) {
            if self.seek.written == Written::Key && self.seek.key.as_deref() == Some(key.as_str()) {
                return Some(Found { start: key_span.start, end: key_span.end, key: None });
            }
            if self.seek.key.as_deref().is_none_or(|wanted| wanted == key) {
                let candidate = match &self.seek.breakpoint {
                    Some(breakpoint) => as_object(value).and_then(|entries| property(entries, breakpoint)),
                    None => Some(value),
                };
                if let Some(candidate) = candidate.filter(|candidate| self.seek.matches(candidate)) {
                    let span = candidate.span();
                    return Some(Found { start: span.start, end: span.end, key: Some(key) });
                }
            }
            if let Some(found) = as_object(value).and_then(|nested| self.in_object(nested)) {
                return Some(found);
            }
        }
        None
    }
}

impl Found {
    fn shifted(self, by: u32) -> Self {
        Self { start: self.start + by, end: self.end + by, key: self.key }
    }
}

fn members<'o, 'a>(object: &'o ObjectExpression<'a>) -> impl Iterator<Item = (String, Span, &'o Expression<'a>)> {
    object.properties.iter().filter_map(|member| match member {
        ObjectPropertyKind::ObjectProperty(member) if !member.computed => {
            Some((crate::eval::property_name(&member.key)?.into_owned(), member.key.span(), &member.value))
        }
        _ => None,
    })
}

fn properties<'o, 'a>(object: &'o ObjectExpression<'a>) -> impl Iterator<Item = (String, &'o Expression<'a>)> {
    members(object).map(|(key, _, value)| (key, value))
}

fn property<'o, 'a>(object: &'o ObjectExpression<'a>, name: &str) -> Option<&'o Expression<'a>> {
    properties(object).find(|(key, _)| key == name).map(|(_, value)| value)
}

fn as_object<'o, 'a>(expr: &'o Expression<'a>) -> Option<&'o ObjectExpression<'a>> {
    match unwrap_type_assertions(expr) {
        Expression::ObjectExpression(object) => Some(object),
        _ => None,
    }
}

fn literal_text(expr: &Expression<'_>) -> Option<String> {
    crate::eval::eval_expression_with_statics(unwrap_type_assertions(expr), &mut Vec::new(), None)
        .ok()
        .and_then(|value| crate::eval::plain(&value).as_str().map(str::to_string))
}
