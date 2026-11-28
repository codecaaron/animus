use crate::facts::DirectivePrologueFact;

pub type TextEdit = (usize, usize, String);

pub fn consumed_import_edits(
    source: &str,
    consumed_sources: &[&str],
    extracted_bindings: &[&str],
) -> (Vec<TextEdit>, Vec<(usize, usize)>) {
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

        if trimmed.starts_with("import") && trimmed.contains('{') && trimmed.contains("from") {
            if let Some((bindings, source_str)) = parse_named_import(trimmed) {
                if consumed_sources.contains(&source_str.as_str())
                    && bindings.iter().all(|b| extracted_bindings.contains(&b.as_str()))
                {
                    removals.push((line_start, next_line_start));
                }
            }
        }
        line_start = next_line_start;
    }

    let mut edits: Vec<TextEdit> =
        removals.iter().map(|&(start, end)| (start, end, String::new())).collect();
    if source.ends_with('\n') {
        edits.push((source.len(), source.len(), "\n".to_string()));
    } else if removals.last().is_some_and(|&(_, end)| end == source.len()) {
        let mut first = edits.len() - 1;
        while first > 0 && edits[first - 1].1 == edits[first].0 {
            first -= 1;
        }
        if edits[first].0 > 0 {
            edits[first].0 -= 1;
        }
    }

    (edits, removals)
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

pub fn directive_and_imports_edit(
    code: &str,
    import_lines: &str,
    needs_use_client: bool,
    prologue: Option<&DirectivePrologueFact>,
) -> TextEdit {
    match prologue {
        Some(prologue) => {
            let end = prologue.end as usize;
            let mut rest_start = end;
            rest_start += leading_line_terminator_len(&code[rest_start..]);
            if code[rest_start..].starts_with('\n') {
                rest_start += 1;
            }
            let mut text = String::from("\n");
            if needs_use_client && !prologue.has_use_client {
                text.push_str("'use client';\n");
            }
            text.push_str(import_lines);
            (end, rest_start, text)
        }
        None if needs_use_client => (0, 0, format!("'use client';\n{import_lines}")),
        None => (0, 0, import_lines.to_string()),
    }
}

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
