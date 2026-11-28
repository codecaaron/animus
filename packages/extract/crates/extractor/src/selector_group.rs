use crate::css_tokens::{tokenize, Kind, Token};
use crate::selector_subject::has_subject;

pub(crate) fn grouped_alternatives(anchor: &str, branches: &[&str]) -> Option<String> {
    if branches.len() < 2 || pseudo_element_at(&tokenize(anchor)).is_some() {
        return None;
    }
    let mut cores = Vec::with_capacity(branches.len());
    let mut shared: Option<(usize, &str)> = None;
    for branch in branches {
        let suffix = attached_suffix(branch)?;
        let (count, element_at) = attached_simple_selectors(suffix)?;
        let key = (count, &suffix[element_at..]);
        if shared.is_some_and(|seen| seen != key) {
            return None;
        }
        shared = Some(key);
        cores.push(&suffix[..element_at]);
    }
    Some(format!("{anchor}:is({}){}", cores.join(", "), shared?.1))
}

fn attached_suffix(branch: &str) -> Option<&str> {
    if !has_subject(branch) {
        return Some(branch);
    }
    let rest = branch.trim().strip_prefix('&')?;
    (!has_subject(rest)).then_some(rest)
}

fn attached_simple_selectors(suffix: &str) -> Option<(usize, usize)> {
    let tokens = tokenize(suffix);
    let element_at = pseudo_element_at(&tokens);
    let mut count = 0;
    let mut i = 0;
    while i < tokens.len() && Some(tokens[i].start) != element_at {
        match (tokens[i].kind, tokens.get(i + 1)) {
            (Kind::Delim(b':'), Some(name)) if name.kind == Kind::Ident && parses_with_layer(&name.value) => i += 2,
            (Kind::Delim(b'['), _) => {
                let close = i + tokens[i..].iter().position(|token| token.kind == Kind::Delim(b']'))?;
                if !plain_attribute(&tokens[i + 1..close]) {
                    return None;
                }
                i = close + 1;
            }
            _ => return None,
        }
        count += 1;
    }
    (count > 0).then_some((count, element_at.unwrap_or(suffix.len())))
}

fn pseudo_element_at(tokens: &[Token]) -> Option<usize> {
    tokens
        .windows(2)
        .find(|pair| pair[0].kind == Kind::Delim(b':') && pair[1].kind == Kind::Delim(b':'))
        .map(|pair| pair[0].start)
}

const LAYER_PSEUDO_CLASSES: &[&str] = &[
    "active", "any-link", "checked", "default", "defined", "disabled", "empty", "enabled", "first-child",
    "first-of-type", "focus", "focus-visible", "focus-within", "hover", "in-range", "indeterminate", "invalid",
    "last-child", "last-of-type", "link", "only-child", "only-of-type", "optional", "out-of-range",
    "placeholder-shown", "read-only", "read-write", "required", "root", "scope", "target", "valid", "visited",
];

fn parses_with_layer(name: &str) -> bool {
    LAYER_PSEUDO_CLASSES.iter().any(|known| name.eq_ignore_ascii_case(known))
}

fn plain_attribute(inside: &[Token]) -> bool {
    let mut tokens = inside.iter().filter(|token| token.kind != Kind::Whitespace);
    if tokens.next().is_none_or(|name| name.kind != Kind::Ident) {
        return false;
    }
    let Some(first) = tokens.next() else { return true };
    let matcher = match first.kind {
        Kind::Delim(b'=') => true,
        Kind::Delim(b'~' | b'|' | b'^' | b'$' | b'*') => tokens.next().is_some_and(|equals| equals.kind == Kind::Delim(b'=') && equals.start == first.end),
        _ => false,
    };
    if !matcher || tokens.next().is_none_or(|value| !matches!(value.kind, Kind::String | Kind::Ident)) {
        return false;
    }
    match tokens.next() {
        None => true,
        Some(flag) => flag.kind == Kind::Ident && flag.value.eq_ignore_ascii_case("i") && tokens.next().is_none(),
    }
}
