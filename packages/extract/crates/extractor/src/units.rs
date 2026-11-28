use std::borrow::Cow;
use std::cell::{Cell, RefCell};
use std::rc::Rc;
use std::sync::LazyLock;

use rustc_hash::FxHashMap;
use serde::Deserialize;

use crate::css_tokens::{important_priority, tokenize, Kind};

#[derive(Deserialize)]
#[serde(tag = "type")]
enum Node {
    Group {
        combinator: String,
        #[serde(rename = "disallowEmpty")]
        disallow_empty: bool,
        terms: Vec<Node>,
    },
    Multiplier {
        min: usize,
        max: usize,
        comma: bool,
        term: Box<Node>,
    },
    Keyword {
        name: String,
    },
    Type {
        name: String,
    },
    Property {
        name: String,
    },
    Function {
        name: String,
    },
    Token {
        value: String,
    },
    Comma,
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct ValueGrammar {
    properties: FxHashMap<String, Node>,
    references: FxHashMap<String, Node>,
}

static GRAMMAR: LazyLock<ValueGrammar> = LazyLock::new(|| {
    serde_json::from_str(include_str!("value_grammar.json")).expect("value_grammar.json is generated valid JSON")
});

const MATH_FUNCTIONS: &[&str] = &[
    "calc", "min", "max", "clamp", "round", "mod", "rem", "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "pow",
    "sqrt", "hypot", "log", "exp", "abs", "sign", "progress", "random", "sibling-index", "sibling-count",
];

const SUBSTITUTIONS: &[&str] = &["var", "env", "attr", "inherit", "if"];

const WORK_BUDGET: usize = 1_000_000;

enum Part<'a> {
    Number { end: usize, integer: bool, zero: bool, text: &'a str },
    Dimension,
    Percentage,
    Ident(Cow<'a, str>),
    Function(Cow<'a, str>),
    Substitution,
    Delim(u8),
    Other,
}

pub(crate) fn with_units<'v>(property: &str, value: &'v str) -> Cow<'v, str> {
    if property.starts_with("--") || !value.bytes().any(|b| b.is_ascii_digit()) {
        return Cow::Borrowed(value);
    }
    if let Some(ends) = GRAMMAR.properties.get(property).and_then(|node| grammar_units(node, value)) {
        return with_px(value, &ends);
    }
    if crate::css::is_unitless_css_property(property) {
        return Cow::Borrowed(value);
    }
    with_px(value, &bare_number_ends(value))
}

fn with_px<'v>(value: &'v str, ends: &[usize]) -> Cow<'v, str> {
    if ends.is_empty() {
        return Cow::Borrowed(value);
    }
    let mut out = String::with_capacity(value.len() + 2 * ends.len());
    let mut from = 0;
    for &end in ends {
        out.push_str(&value[from..end]);
        out.push_str("px");
        from = end;
    }
    out.push_str(&value[from..]);
    Cow::Owned(out)
}

fn bare_number_ends(value: &str) -> Vec<usize> {
    let continues_word = |b: u8| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'#' | b'-' | b'+');
    let bytes = value.as_bytes();
    let digits = |from: usize| bytes[from..].iter().take_while(|b| b.is_ascii_digit()).count();
    let mut ends = Vec::new();
    let mut depth = 0usize;
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'(' => depth += 1,
            b')' => depth = depth.saturating_sub(1),
            _ if depth > 0 => {}
            quote @ (b'"' | b'\'') => {
                i += 1;
                while i < bytes.len() && bytes[i] != quote {
                    i += 1 + usize::from(bytes[i] == b'\\');
                }
            }
            _ if i > 0 && continues_word(bytes[i - 1]) => {}
            _ => {
                let sign = usize::from(matches!(bytes[i], b'-' | b'+'));
                let whole = digits(i + sign);
                if whole > 0 {
                    let mut end = i + sign + whole;
                    if bytes.get(end) == Some(&b'.') {
                        end += 1 + digits(end + 1);
                    }
                    if !bytes.get(end).is_some_and(|b| b.is_ascii_alphabetic() || *b == b'%') {
                        ends.push(end);
                    }
                    i = end;
                    continue;
                }
            }
        }
        i += 1;
    }
    ends
}

fn parts(value: &str) -> Option<Vec<Part<'_>>> {
    let tokens = tokenize(value);
    let mut parts = Vec::new();
    let mut index = 0;
    while index < tokens.len() {
        let token = &tokens[index];
        index += 1;
        let part = match token.kind {
            Kind::Whitespace => continue,
            Kind::Numeric => {
                let text = &value[token.start..token.end];
                match text.parse::<f64>() {
                    Ok(number) => Part::Number {
                        end: token.end,
                        integer: !text.contains(['.', 'e', 'E']),
                        zero: number == 0.0,
                        text,
                    },
                    Err(_) if text.ends_with('%') => Part::Percentage,
                    Err(_) => Part::Dimension,
                }
            }
            Kind::Ident => Part::Ident(token.value.clone()),
            Kind::Function => {
                let mut depth = 1;
                while depth > 0 {
                    let inner = tokens.get(index)?;
                    index += 1;
                    match inner.kind {
                        Kind::Function | Kind::Delim(b'(') => depth += 1,
                        Kind::Delim(b')') => depth -= 1,
                        _ => {}
                    }
                }
                if SUBSTITUTIONS.iter().any(|name| token.value.eq_ignore_ascii_case(name)) {
                    Part::Substitution
                } else {
                    Part::Function(token.value.clone())
                }
            }
            Kind::Delim(byte @ (b'/' | b',')) => Part::Delim(byte),
            Kind::Delim(_) | Kind::AtKeyword => return None,
            Kind::Hash | Kind::String | Kind::Url => Part::Other,
        };
        parts.push(part);
    }
    Some(parts)
}

fn grammar_units(node: &Node, value: &str) -> Option<Vec<usize>> {
    let matched = important_priority(value).map_or(value, |(_, end)| &value[..end]);
    let parts = parts(matched)?;
    if parts.len() < 2 {
        return None;
    }
    let numbers: Vec<usize> = parts
        .iter()
        .filter_map(|part| match part {
            Part::Number { end, .. } => Some(*end),
            _ => None,
        })
        .collect();
    if numbers.len() > 64 {
        return None;
    }
    let mut bits = Vec::with_capacity(parts.len());
    let mut next = 0;
    for part in &parts {
        bits.push(if matches!(part, Part::Number { .. }) {
            next += 1;
            1u64 << (next - 1)
        } else {
            0
        });
    }
    let matcher = Matcher { parts: &parts, bits: &bits, memo: Default::default(), work: Cell::new(0) };
    let ends = matcher.matched(node, 0)?;
    let reading = ends.iter().find(|(end, _)| *end == parts.len())?.1;
    if reading.second.is_some() {
        return Some(Vec::new());
    }
    Some(
        numbers
            .iter()
            .enumerate()
            .filter(|(index, _)| reading.first & (1 << index) != 0)
            .map(|(_, end)| *end)
            .collect(),
    )
}

#[derive(Clone, Copy)]
struct Reading {
    units: u32,
    first: u64,
    second: Option<u64>,
}

const BARE: Reading = Reading { units: 0, first: 0, second: None };

impl Reading {
    fn of(mask: u64) -> Self {
        Reading { units: mask.count_ones(), first: mask, second: None }
    }

    fn masks(&self) -> impl Iterator<Item = u64> {
        std::iter::once(self.first).chain(self.second)
    }

    fn admit(&mut self, mask: u64) {
        if mask != self.first && self.second.is_none() {
            self.second = Some(mask);
        }
    }

    fn merge(&mut self, other: Reading) {
        if other.units < self.units {
            *self = other;
        } else if other.units == self.units {
            other.masks().for_each(|mask| self.admit(mask));
        }
    }

    fn then(&self, other: &Reading) -> Reading {
        let mut joined: Option<Reading> = None;
        for left in self.masks() {
            for right in other.masks() {
                let mask = left | right;
                match &mut joined {
                    Some(reading) => reading.admit(mask),
                    None => joined = Some(Reading::of(mask)),
                }
            }
        }
        joined.unwrap_or(BARE)
    }
}

type Ends = Vec<(usize, Reading)>;

fn admit(ends: &mut Ends, end: usize, reading: Reading) {
    match ends.iter_mut().find(|(at, _)| *at == end) {
        Some((_, known)) => known.merge(reading),
        None => ends.push((end, reading)),
    }
}

struct Matcher<'p, 'a> {
    parts: &'p [Part<'a>],
    bits: &'p [u64],
    memo: RefCell<FxHashMap<(usize, usize, u64), Rc<Ends>>>,
    work: Cell<usize>,
}

const WHOLE: u64 = u64::MAX;

impl Matcher<'_, '_> {
    fn spend(&self, amount: usize) -> Option<()> {
        self.work.set(self.work.get() + amount);
        (self.work.get() <= WORK_BUDGET).then_some(())
    }

    fn matched(&self, node: &Node, start: usize) -> Option<Rc<Ends>> {
        let key = (std::ptr::from_ref(node) as usize, start, WHOLE);
        if let Some(known) = self.memo.borrow().get(&key) {
            return Some(Rc::clone(known));
        }
        self.memo.borrow_mut().insert(key, Rc::new(Vec::new()));
        let mut ends = self.matched_uncached(node, start)?;
        if matches!(self.parts.get(start), Some(Part::Substitution)) {
            admit(&mut ends, start + 1, BARE);
        }
        self.spend(ends.len() + 1)?;
        let ends = Rc::new(ends);
        self.memo.borrow_mut().insert(key, Rc::clone(&ends));
        Some(ends)
    }

    fn matched_uncached(&self, node: &Node, start: usize) -> Option<Ends> {
        Some(match node {
            Node::Group { combinator, disallow_empty, terms } => {
                let mut ends = match combinator.as_str() {
                    " " => self.sequence(terms, start)?,
                    "|" => {
                        let mut ends = Ends::new();
                        for term in terms {
                            for &(end, reading) in self.matched(term, start)?.iter() {
                                admit(&mut ends, end, reading);
                            }
                        }
                        ends
                    }
                    "&&" => (*self.permuted(node, terms, 0, start, true)?).clone(),
                    "||" => (*self.permuted(node, terms, 0, start, false)?).clone(),
                    _ => Ends::new(),
                };
                if *disallow_empty {
                    ends.retain(|(end, _)| *end > start);
                }
                ends
            }
            Node::Multiplier { min, max, comma, term } => self.repeated(term, *min, *max, *comma, start)?,
            Node::Keyword { name } => self.leaf(start, |part| match part {
                Part::Ident(ident) => ident.eq_ignore_ascii_case(name).then_some(false),
                Part::Number { text, .. } => (*text == name).then_some(false),
                _ => None,
            }),
            Node::Type { name } => self.typed(name, start)?,
            Node::Property { name } => match GRAMMAR.references.get(&format!("<'{name}'>")) {
                Some(reference) => (*self.matched(reference, start)?).clone(),
                None => Ends::new(),
            },
            Node::Function { name } => self.leaf(start, |part| function_named(part, name).then_some(false)),
            Node::Token { value } => match value.as_str() {
                "/" => self.leaf(start, |part| matches!(part, Part::Delim(b'/')).then_some(false)),
                "," => self.leaf(start, |part| matches!(part, Part::Delim(b',')).then_some(false)),
                _ => Ends::new(),
            },
            Node::Comma => self.leaf(start, |part| matches!(part, Part::Delim(b',')).then_some(false)),
            Node::Other => Ends::new(),
        })
    }

    fn sequence(&self, terms: &[Node], start: usize) -> Option<Ends> {
        let mut frontier: Ends = vec![(start, BARE)];
        for term in terms {
            let mut next = Ends::new();
            for (at, reading) in &frontier {
                for (end, step) in self.matched(term, *at)?.iter() {
                    admit(&mut next, *end, reading.then(step));
                }
            }
            self.spend(next.len() + 1)?;
            frontier = next;
            if frontier.is_empty() {
                break;
            }
        }
        Some(frontier)
    }

    fn repeated(&self, term: &Node, min: usize, max: usize, comma: bool, start: usize) -> Option<Ends> {
        let mut ends = Ends::new();
        if min == 0 {
            admit(&mut ends, start, BARE);
        }
        let limit = if max == 0 { self.parts.len() + 1 } else { max.min(self.parts.len() + 1) };
        let mut frontier: Ends = vec![(start, BARE)];
        for count in 1..=limit {
            let mut next = Ends::new();
            for (at, reading) in &frontier {
                let from = if comma && count > 1 {
                    match self.parts.get(*at) {
                        Some(Part::Delim(b',')) => at + 1,
                        _ => continue,
                    }
                } else {
                    *at
                };
                for (end, step) in self.matched(term, from)?.iter() {
                    admit(&mut next, *end, reading.then(step));
                }
            }
            self.spend(next.len() + 1)?;
            if next.is_empty() {
                break;
            }
            if count >= min {
                for (end, reading) in &next {
                    admit(&mut ends, *end, *reading);
                }
            }
            frontier = next;
        }
        Some(ends)
    }

    fn permuted(&self, node: &Node, terms: &[Node], used: u64, start: usize, all: bool) -> Option<Rc<Ends>> {
        if terms.len() > 16 {
            return Some(Rc::new(Ends::new()));
        }
        let key = (std::ptr::from_ref(node) as usize, start, used);
        if let Some(known) = self.memo.borrow().get(&key) {
            return Some(Rc::clone(known));
        }
        let full = (1u64 << terms.len()) - 1;
        let mut ends = Ends::new();
        if used == full || (!all && used != 0) {
            admit(&mut ends, start, BARE);
        }
        if used != full {
            for (index, term) in terms.iter().enumerate() {
                if used & (1 << index) != 0 {
                    continue;
                }
                for (middle, first) in self.matched(term, start)?.iter() {
                    for (end, rest) in self.permuted(node, terms, used | (1 << index), *middle, all)?.iter() {
                        admit(&mut ends, *end, first.then(rest));
                    }
                }
            }
        }
        self.spend(ends.len() + 1)?;
        let ends = Rc::new(ends);
        self.memo.borrow_mut().insert(key, Rc::clone(&ends));
        Some(ends)
    }

    fn leaf(&self, start: usize, accepts: impl Fn(&Part<'_>) -> Option<bool>) -> Ends {
        self.parts
            .get(start)
            .and_then(accepts)
            .map(|px| vec![(start + 1, if px { Reading::of(self.bits[start]) } else { BARE })])
            .unwrap_or_default()
    }

    fn typed(&self, name: &str, start: usize) -> Option<Ends> {
        let math = |part: &Part<'_>| matches!(part, Part::Function(function) if MATH_FUNCTIONS.iter().any(|math| function.eq_ignore_ascii_case(math)));
        let length = |part: &Part<'_>| match part {
            Part::Number { zero, .. } => Some(!zero),
            Part::Dimension => Some(false),
            part => math(part).then_some(false),
        };
        Some(match name {
            "number" | "number-token" => {
                self.leaf(start, |part| (matches!(part, Part::Number { .. }) || math(part)).then_some(false))
            }
            "integer" => {
                self.leaf(start, |part| (matches!(part, Part::Number { integer: true, .. }) || math(part)).then_some(false))
            }
            "zero" => self.leaf(start, |part| matches!(part, Part::Number { zero: true, .. }).then_some(false)),
            "length" => self.leaf(start, length),
            "length-percentage" => self.leaf(start, |part| match part {
                Part::Percentage => Some(false),
                part => length(part),
            }),
            "percentage" => self.leaf(start, |part| (matches!(part, Part::Percentage) || math(part)).then_some(false)),
            "angle" | "time" | "frequency" | "resolution" | "flex" | "decibel" | "semitones" | "dimension" => {
                self.leaf(start, |part| (matches!(part, Part::Dimension) || math(part)).then_some(false))
            }
            "custom-ident" | "ident" | "dashed-ident" | "custom-property-name" => {
                self.leaf(start, |part| matches!(part, Part::Ident(_)).then_some(false))
            }
            _ => {
                if let Some(reference) = GRAMMAR.references.get(&format!("<{name}>")) {
                    return Some((*self.matched(reference, start)?).clone());
                }
                if let Some(function) = name.strip_suffix("()") {
                    return Some(self.leaf(start, |part| function_named(part, function).then_some(false)));
                }
                self.leaf(start, |part| matches!(part, Part::Ident(_) | Part::Function(_) | Part::Other).then_some(false))
            }
        })
    }
}

fn function_named(part: &Part<'_>, name: &str) -> bool {
    matches!(part, Part::Function(function) if function.eq_ignore_ascii_case(name))
}

#[cfg(test)]
mod tests {
    use super::with_units;

    #[test]
    fn the_unit_fallback_leaves_number_valued_declarations_unchanged() {
        for (property, written, rendered) in [
            ("font-variation-settings", "\"wght\" 400", "\"wght\" 400"),
            ("counter-increment", "item 2", "item 2"),
            ("font-size-adjust", "0.5", "0.5"),
            ("initial-letter", "3 2", "3 2"),
            ("hyphenate-limit-chars", "6 3 2", "6 3 2"),
            ("math-depth", "2", "2"),
            ("reading-order", "2", "2"),
            ("max-lines", "3", "3"),
            ("line-height", "1.5", "1.5"),
            ("tab-size", "4", "4"),
            ("flex", "1 1 0", "1 1 0"),
            ("flex", "1 1 100", "1 1 100"),
            ("font", "bold 16 Arial", "bold 16px Arial"),
            ("font", "400 16/1.5 Inter, sans-serif", "400 16px/1.5 Inter, sans-serif"),
            ("columns", "3 200", "3 200"),
            ("columns", "200 3", "200 3"),
            ("width", "100", "100px"),
            ("margin", "0 8", "0px 8px"),
            ("margin", "var(--gap) 8", "var(--gap) 8px"),
            ("font", "14 var(--font-sans)", "14px var(--font-sans)"),
            (
                "font",
                "400 16/1.5 system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans\", \"Liberation Sans\", Arial, sans-serif, \"Apple Color Emoji\", \"Segoe UI Emoji\", \"Segoe UI Symbol\", \"Noto Color Emoji\"",
                "400 16px/1.5 system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans\", \"Liberation Sans\", Arial, sans-serif, \"Apple Color Emoji\", \"Segoe UI Emoji\", \"Segoe UI Symbol\", \"Noto Color Emoji\"",
            ),
        ] {
            assert_eq!(with_units(property, written), rendered, "{property}: {written}");
        }
    }

    #[test]
    fn the_extractor_and_the_run_time_add_units_to_the_same_numbers() {
        let cases: Vec<(String, String)> =
            serde_json::from_str(include_str!("../../../../properties/unit-scan-cases.json")).unwrap();
        for (written, rendered) in cases {
            assert_eq!(with_units("margin", &written), rendered, "margin: {written}");
        }
    }
}
