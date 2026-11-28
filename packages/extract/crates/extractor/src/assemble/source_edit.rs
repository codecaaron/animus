//! Source-text surgery: consumed-import stripping and directive-prologue
//! placement. The line-based quirks are the contract, pinned by the tests.

use crate::facts::DirectivePrologueFact;

/// Remove import lines whose source is consumed and whose bindings were all
/// extracted.
pub fn strip_consumed_imports(
    source: &str,
    consumed_sources: &[&str],
    extracted_bindings: &[&str],
) -> String {
    strip_consumed_imports_with_removals(source, consumed_sources, extracted_bindings).0
}

/// The strip plus the byte ranges removed from its input; the ranges are
/// observation-only and do not affect the output.
pub fn strip_consumed_imports_with_removals(
    source: &str,
    consumed_sources: &[&str],
    extracted_bindings: &[&str],
) -> (String, Vec<(usize, usize)>) {
    let mut result = String::with_capacity(source.len());
    let mut removals = Vec::new();
    let mut line_start = 0usize;

    for line in source.split('\n') {
        let line_end = line_start + line.len();
        let next_line_start = if line_end < source.len() {
            line_end + 1
        } else {
            line_end
        };
        let trimmed = line.trim();
        let mut remove = false;

        if trimmed.starts_with("import") && trimmed.contains('{') && trimmed.contains("from") {
            if let Some((bindings, source_str)) = parse_named_import(trimmed) {
                if consumed_sources.contains(&source_str.as_str()) {
                    let all_extracted =
                        bindings.iter().all(|b| extracted_bindings.contains(&b.as_str()));
                    if all_extracted {
                        remove = true;
                    }
                }
            }
        }

        if remove {
            removals.push((line_start, next_line_start));
        } else {
            result.push_str(line);
            result.push('\n');
        }
        line_start = next_line_start;
    }

    if !source.ends_with('\n') && result.ends_with('\n') {
        result.pop();
    }

    (result, removals)
}

fn leading_line_terminator_len(source: &str) -> usize {
    if source.starts_with("\r\n") {
        2
    } else if source.starts_with('\r') || source.starts_with('\n') {
        1
    } else if source.starts_with('\u{2028}') || source.starts_with('\u{2029}') {
        3
    } else {
        0
    }
}

/// Split a post-strip source into directive prologue and body. The whole
/// prologue stays above injected imports; one blank line after it is cut.
pub fn directive_prefix_and_body(
    result: String,
    needs_use_client: bool,
    prologue: Option<&DirectivePrologueFact>,
) -> (String, String) {
    match prologue {
        Some(prologue) => {
            let end = prologue.end as usize;
            let mut rest_start = end;
            rest_start += leading_line_terminator_len(&result[rest_start..]);
            if result[rest_start..].starts_with('\n') {
                rest_start += 1;
            }
            let mut prefix = result[..end].to_string();
            prefix.push('\n');
            if needs_use_client && !prologue.has_use_client {
                prefix.push_str("'use client';\n");
            }
            let rest = result[rest_start..].to_string();
            (prefix, rest)
        }
        None if needs_use_client => ("'use client';\n".to_string(), result),
        None => (String::new(), result),
    }
}

/// Parse a single-line `import { a, b as c } from 's'`; a multi-line import
/// never matches. Returns the imported names (left of `as`) and the source.
fn parse_named_import(line: &str) -> Option<(Vec<String>, String)> {
    let rest = line.strip_prefix("import")?.trim_start();
    let brace_start = rest.find('{')?;
    let brace_end = rest.find('}')?;
    if brace_end <= brace_start {
        return None;
    }
    let names_str = &rest[brace_start + 1..brace_end];
    let bindings: Vec<String> = names_str
        .split(',')
        .map(|s| s.split_whitespace().next().unwrap_or("").to_string())
        .filter(|s| !s.is_empty())
        .collect();
    let after = &rest[brace_end + 1..];
    let from_idx = after.find("from")?;
    let spec = after[from_idx + 4..].trim();
    let quote = spec.chars().next()?;
    if quote != '\'' && quote != '"' {
        return None;
    }
    let end = spec[1..].find(quote)? + 1;
    Some((bindings, spec[1..end].to_string()))
}

/// Removal spans over the original source: a line goes when it parses as a
/// named import from a consumed source and all its names were extracted.
pub fn consumed_import_removals(
    source: &str,
    consumed_sources: &[&str],
    extracted_bindings: &[&str],
) -> Vec<(u32, u32)> {
    let mut out = Vec::new();
    let mut offset = 0usize;
    for line in source.split('\n') {
        let line_len = line.len();
        let trimmed = line.trim();
        if trimmed.starts_with("import") && trimmed.contains('{') && trimmed.contains("from") {
            if let Some((bindings, src)) = parse_named_import(trimmed) {
                if consumed_sources.contains(&src.as_str())
                    && bindings
                        .iter()
                        .all(|b| extracted_bindings.contains(&b.as_str()))
                {
                    // Include the line's newline when it has one.
                    let end = if offset + line_len < source.len() {
                        offset + line_len + 1
                    } else {
                        offset + line_len
                    };
                    out.push((offset as u32, end as u32));
                }
            }
        }
        offset += line_len + 1;
    }
    out
}

/// Prepend text plus the spans it replaces. An existing prologue, comments
/// included, stays above the injected imports; one blank line after it is cut.
pub fn directive_and_imports(
    source: &str,
    import_lines: &str,
    needs_use_client: bool,
    prologue: Option<&DirectivePrologueFact>,
) -> (String, Vec<(u32, u32)>) {
    match prologue {
        Some(prologue) => {
            let end = prologue.end as usize;
            let mut consumed_end = end;
            consumed_end += leading_line_terminator_len(&source[consumed_end..]);
            if source[consumed_end..].starts_with('\n') {
                consumed_end += 1;
            }
            let mut prefix = source[..end].to_string();
            prefix.push('\n');
            if needs_use_client && !prologue.has_use_client {
                prefix.push_str("'use client';\n");
            }
            (
                format!("{prefix}{import_lines}"),
                vec![(0, consumed_end as u32)],
            )
        }
        None if needs_use_client => (format!("'use client';\n{import_lines}"), Vec::new()),
        None => (import_lines.to_string(), Vec::new()),
    }
}
