//! createTransform() extraction: finds `createTransform('name', fn)`
//! declarations, validates self-containment, and strips TS annotations.

use rustc_hash::{FxHashMap, FxHashSet};
use std::path::Path;

use oxc::allocator::Allocator;
use oxc::ast::ast::{
    Argument, CallExpression, Declaration, Expression, Program, Statement, VariableDeclarator,
};
use oxc::codegen::Codegen;
use oxc::parser::{Parser, ParserReturn};
use oxc::semantic::{Scoping, SemanticBuilder};
use oxc::span::SourceType;
use oxc::transformer::{TransformOptions, Transformer};

mod reference;
mod self_contained;

pub(crate) use reference::TransformReferences;
use self_contained::{configured_reference_rejections, external_symbol_diagnostic, validate_self_contained};

/// The function a component callback binds, as its declaring module wrote
/// it: what extraction may evaluate for known values, apart from the code
/// that delivers the callback at runtime.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CallbackDefinition {
    /// The definition's identity: its declaring module and binding, or for
    /// an inline callback the component and prop that declare it and where
    /// it is written.
    pub key: String,
    /// The readable name diagnostics report.
    pub name: String,
    /// The function's authored source text.
    pub source: String,
    /// The shared host functions its declaring module binds at top level; in
    /// that module the callback reads those bindings, not the host's.
    pub module_host_bindings: Vec<&'static str>,
}

/// The callback a custom prop binds, with the component whose `.props()`
/// declares that prop; an extension inherits both unchanged.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CallbackBinding {
    /// The declaring component's id, `file::binding`.
    pub declarer: String,
    pub definition: CallbackDefinition,
}

impl CallbackDefinition {
    /// The definition's JavaScript when it passes configured-source
    /// admission, so it can be evaluated in isolation; `None` keeps the
    /// callback on its runtime path only.
    pub(crate) fn isolated_source(&self) -> Option<String> {
        let source = strip_typescript(&self.source).ok()?;
        // Printed alone, a `function` expression gains a pair of parentheses.
        let source = match source.strip_prefix('(').and_then(|inner| inner.strip_suffix(')')) {
            Some(inner) if inner.starts_with("function") || inner.starts_with("async function") => {
                inner.to_string()
            }
            _ => source,
        };
        admit_configured_source(&self.name, &source).ok()?;
        // Admission reads names alone, so a host name its module rebinds
        // would evaluate the host function instead.
        if !self.module_host_bindings.is_empty()
            && self.free_names()?.iter().any(|name| self.module_host_bindings.contains(&name.as_str()))
        {
            return None;
        }
        Some(source)
    }

    /// The names the callback reads without binding them itself: in its
    /// declaring module these resolve to that module's bindings before any
    /// global. `None` when the source does not parse.
    pub(crate) fn free_names(&self) -> Option<Vec<String>> {
        let source = strip_typescript(&self.source).ok()?;
        let wrapper = format!("const __callback = ({source});");
        let allocator = Allocator::default();
        let parsed = Parser::new(&allocator, &wrapper, SourceType::mjs()).parse();
        if parsed.fatal_error || !parsed.diagnostics.is_empty() {
            return None;
        }
        let scoping = SemanticBuilder::new().build(&parsed.program).semantic.into_scoping();
        Some(scoping.root_unresolved_references().keys().map(|name| name.to_string()).collect())
    }
}

/// An extracted `createTransform('name', fn)` call.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedTransform {
    /// The transform name (first argument string literal).
    pub name: String,
    /// The callback source text; TypeScript-stripped unless validation failed.
    pub source: String,
    /// File path where the transform was found.
    pub file: String,
    /// The top-level binding declared by the call: the declaration's
    /// identity within its file, unlike the readable name.
    #[serde(skip)]
    pub(crate) binding: Option<String>,
    pub diagnostics: Vec<String>,
    /// Whether the transform passed validation (no external refs).
    pub valid: bool,
    /// Byte offset of the `createTransform(…)` call.
    #[serde(skip)]
    pub(crate) start: u32,
}

/// Scan a parsed program for `createTransform('name', fn)` calls.
pub fn extract_transforms(
    program: &Program<'_>,
    source: &str,
    file_path: &str,
    known_create_transform_bindings: &FxHashSet<String>,
) -> Vec<ExtractedTransform> {
    let mut candidates = Vec::new();

    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) => {
                for declarator in &decl.declarations {
                    if is_create_transform_declarator(declarator, known_create_transform_bindings) {
                        candidates.push(declarator);
                    }
                }
            }
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(decl) = &export.declaration {
                    for declarator in &decl.declarations {
                        if is_create_transform_declarator(
                            declarator,
                            known_create_transform_bindings,
                        ) {
                            candidates.push(declarator);
                        }
                    }
                }
            }
            _ => {}
        }
    }

    if candidates.is_empty() {
        return Vec::new();
    }

    let scoping = SemanticBuilder::new()
        .build(program)
        .semantic
        .into_scoping();
    candidates
        .into_iter()
        .filter_map(|declarator| {
            try_extract_transform(
                declarator,
                source,
                file_path,
                known_create_transform_bindings,
                &scoping,
            )
        })
        .collect()
}

fn is_create_transform_declarator(
    declarator: &VariableDeclarator<'_>,
    known_bindings: &FxHashSet<String>,
) -> bool {
    let Some(Expression::CallExpression(call)) = declarator.init.as_ref() else {
        return false;
    };
    is_create_transform_call(call, known_bindings)
}

fn try_extract_transform(
    declarator: &VariableDeclarator<'_>,
    source: &str,
    file_path: &str,
    known_bindings: &FxHashSet<String>,
    scoping: &Scoping,
) -> Option<ExtractedTransform> {
    let init = declarator.init.as_ref()?;
    let binding = declarator.id.get_identifier_name().map(|name| name.to_string());

    let call = match init {
        Expression::CallExpression(call) => call,
        _ => return None,
    };

    if !is_create_transform_call(call, known_bindings) {
        return None;
    }

    let name = match call.arguments.first() {
        Some(Argument::StringLiteral(lit)) if let Some(name) = lit.value.as_str() => name.to_string(),
        _ => {
            return Some(ExtractedTransform {
                name: String::new(),
                source: String::new(),
                file: file_path.to_string(),
                binding: binding.clone(),
                diagnostics: vec![
                    "[bail] createTransform requires a static string name as first argument"
                        .to_string(),
                ],
                valid: false,
                start: call.span.start,
            });
        }
    };

    let callback_arg = match call.arguments.get(1) {
        Some(arg) => arg,
        None => {
            return Some(ExtractedTransform {
                name: name.clone(),
                source: String::new(),
                file: file_path.to_string(),
                binding: binding.clone(),
                diagnostics: vec![
                    "[bail] createTransform requires a callback function as second argument"
                        .to_string(),
                ],
                valid: false,
                start: call.span.start,
            });
        }
    };

    let callback_span = match callback_arg {
        Argument::ArrowFunctionExpression(arrow) => arrow.span,
        Argument::FunctionExpression(func) => func.span,
        _ => {
            return Some(ExtractedTransform {
                name: name.clone(),
                source: String::new(),
                file: file_path.to_string(),
                binding: binding.clone(),
                diagnostics: vec![format!(
                    "[bail] Transform '{}': second argument must be a function expression",
                    name
                )],
                valid: false,
                start: call.span.start,
            });
        }
    };

    let callback_source = &source[callback_span.start as usize..callback_span.end as usize];

    let mut diagnostics = Vec::new();
    let valid = callback_arg
        .as_expression()
        .is_none_or(|callback| validate_self_contained(callback, &name, &mut diagnostics, scoping, source));

    let js_source = if valid {
        match strip_typescript(callback_source) {
            Ok(js) => js,
            Err(err) => {
                diagnostics.push(format!(
                    "[warn] Transform '{}': TS stripping failed ({}), using raw source",
                    name, err
                ));
                callback_source.to_string()
            }
        }
    } else {
        callback_source.to_string()
    };

    Some(ExtractedTransform {
        name,
        source: js_source,
        file: file_path.to_string(),
        binding,
        diagnostics,
        valid,
        start: call.span.start,
    })
}

/// The loader's per-definition evidence of which shared host functions a
/// configured callable reads as the host's, or that it reads a binding
/// outside itself. Without it, a configured source reading a host function is
/// not admitted; any other source keeps its text admission, which proves
/// nothing about the bindings its callable closes over.
#[derive(Debug, Default)]
pub enum TransformProvenance {
    /// None was supplied: an older loader or host.
    #[default]
    Absent,
    /// The supplied JSON is not the expected shape.
    Malformed(String),
    Supplied(FxHashMap<String, ProvenanceEntry>),
}

#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProvenanceEntry {
    #[serde(default)]
    host_globals: Vec<String>,
    rejection: Option<String>,
    /// Why, for each import its callable reads through the loader's module
    /// cell, when the cell is read for nothing else.
    #[serde(default)]
    import_reads: Vec<String>,
}

impl TransformProvenance {
    pub fn from_json(json: Option<&str>) -> Self {
        match json.map(str::trim) {
            None | Some("" | "null") => Self::Absent,
            Some(json) => serde_json::from_str(json)
                .map_or_else(|e: serde_json::Error| Self::Malformed(e.to_string()), Self::Supplied),
        }
    }

    /// Why definition `key`, whose admitted configured source reads no shared
    /// host function, may not be admitted: the loader showed its callable
    /// reading a binding outside itself.
    pub(crate) fn captured_rejection(&self, key: &str, name: &str) -> Option<String> {
        let Self::Supplied(entries) = self else { return None };
        let rejection = entries.get(key)?.rejection.as_deref()?;
        Some(format!("[bail] Transform '{name}': its callable {rejection}"))
    }

    /// Why definition `key` reads each import its callable reads through the
    /// loader's module cell, which its configured source shows only as the
    /// cell; empty when the loader showed the cell read for anything else.
    pub(crate) fn import_rejections(&self, key: &str, name: &str) -> Vec<String> {
        let Self::Supplied(entries) = self else { return Vec::new() };
        let Some(entry) = entries.get(key) else { return Vec::new() };
        entry.import_reads.iter().map(|reason| format!("[bail] Transform '{name}': its callable {reason}")).collect()
    }

    /// Why definition `key`, whose admitted configured source reads the
    /// unbound shared host functions `hosts`, may not read them as the
    /// host's, if it may not.
    pub(crate) fn host_rejection(&self, key: &str, name: &str, hosts: &[&str]) -> Option<String> {
        let entry = match self {
            Self::Supplied(entries) => entries.get(key),
            _ => None,
        };
        let host = hosts.iter().find(|host| {
            entry.is_none_or(|entry| entry.rejection.is_some() || !entry.host_globals.iter().any(|g| g == *host))
        })?;
        let why = match (self, entry) {
            (Self::Absent, _) => "no host-binding provenance was supplied (an older loader or host)".to_string(),
            (Self::Malformed(error), _) => format!("its host-binding provenance is malformed ({error})"),
            (Self::Supplied(_), None) => "the loader supplied no host-binding provenance for it".to_string(),
            (_, Some(ProvenanceEntry { rejection: Some(rejection), .. })) => format!("its callable {rejection}"),
            (_, Some(_)) => format!("its callable is not shown to read the host '{host}'"),
        };
        Some(format!("[bail] Transform '{name}': configured source reads '{host}', but {why}"))
    }
}

/// Admit a transform source configured by the loaded system, the text the
/// system captured with `fn.toString()`. It must be exactly one function
/// expression that parses as strict-mode module code, and every reference
/// in it must resolve inside the function or to a shared intrinsic: the
/// runtime registry emits it verbatim, where a free identifier throws.
pub fn admit_configured_source(name: &str, source: &str) -> Result<(), Vec<String>> {
    admit_configured_host_reads(name, source).map(drop)
}

/// What a module of a system bundled by the loader reads its imports from
/// (`system-loader`'s `linked`): a configured source captured from a
/// callable that reads an import reads this cell.
const LOADER_MODULE_CELL: &str = "__modules";

/// The reason a configured source named `name` is rejected for reading the
/// loader's module cell, among its other reasons.
pub(crate) fn module_cell_rejection(name: &str) -> String {
    external_symbol_diagnostic(name, LOADER_MODULE_CELL)
}

/// [`admit_configured_source`], returning the shared host functions the
/// admitted source reads unbound.
pub(crate) fn admit_configured_host_reads(name: &str, source: &str) -> Result<Vec<&'static str>, Vec<String>> {
    let rejected = |reason: &str| {
        Err(vec![format!(
            "[bail] Transform '{name}': configured source {reason}"
        )])
    };
    let wrapper = format!("const __configured = ({source});");
    let allocator = Allocator::default();
    let parsed = Parser::new(&allocator, &wrapper, SourceType::mjs()).parse();
    if parsed.fatal_error || !parsed.diagnostics.is_empty() {
        return rejected("does not parse as strict-mode JavaScript");
    }
    let semantic = SemanticBuilder::new()
        .with_check_syntax_error(true)
        .with_build_nodes(true)
        .build(&parsed.program);
    if !semantic.diagnostics.is_empty() {
        return rejected("does not parse as strict-mode JavaScript");
    }
    // One declarator initialized by one parenthesized function expression
    // that ends where the wrapper's `(` closes: a trailing line comment in
    // the source would otherwise swallow that `)` and still parse.
    let paren = match parsed.program.body.as_slice() {
        [Statement::VariableDeclaration(decl)] => match decl.declarations.as_slice() {
            [declarator] => match &declarator.init {
                Some(Expression::ParenthesizedExpression(paren)) => Some(paren),
                _ => None,
            },
            _ => None,
        },
        _ => None,
    };
    let callback_scope = paren
        .filter(|paren| paren.span.end as usize == wrapper.len() - 1)
        .and_then(|paren| match &paren.expression {
            Expression::ArrowFunctionExpression(arrow) => arrow.scope_id.get(),
            Expression::FunctionExpression(func) => func.scope_id.get(),
            _ => None,
        });
    let Some(callback_scope) = callback_scope else {
        return rejected("is not a single function expression");
    };

    let reasons = configured_reference_rejections(&semantic.semantic, callback_scope, name);
    if !reasons.is_empty() {
        return Err(reasons.into_iter().collect());
    }
    let unresolved = semantic.semantic.scoping().root_unresolved_references();
    Ok(animus_system_loader::executor::shared_host_globals()
        .iter()
        .copied()
        .filter(|name| unresolved.contains_key(*name))
        .collect())
}

fn is_create_transform_call(
    call: &CallExpression<'_>,
    known_bindings: &FxHashSet<String>,
) -> bool {
    match &call.callee {
        Expression::Identifier(ident) => {
            let name = ident.name.as_str();
            name == "createTransform" || known_bindings.contains(name)
        }
        _ => false,
    }
}

/// Strip TypeScript annotations from a callback source string.
fn strip_typescript(callback_source: &str) -> Result<String, String> {
    let wrapper = format!("const __x = {};", callback_source);
    let allocator = Allocator::default();
    let source_type = SourceType::from_path(Path::new("callback.ts"))
        .unwrap_or_else(|_| SourceType::ts());

    let ParserReturn {
        mut program,
        diagnostics: parse_errors,
        ..
    } = Parser::new(&allocator, &wrapper, source_type).parse();

    if !parse_errors.is_empty() {
        return Err(format!("parse error: {}", parse_errors[0]));
    }

    let semantic_ret = SemanticBuilder::new().build(&program);
    let scoping = semantic_ret.semantic.into_scoping();

    let options = TransformOptions::default();
    let transformer = Transformer::new(&allocator, Path::new("callback.ts"), &options);
    let _transform_ret = transformer.build_with_scoping(scoping, &mut program);

    // Extract the init expression from `const __x = <expr>;`
    let expr = program
        .body
        .first()
        .and_then(|stmt| match stmt {
            Statement::VariableDeclaration(decl) => decl.declarations.first(),
            _ => None,
        })
        .and_then(|declarator| declarator.init.as_ref())
        .ok_or_else(|| "could not find expression after transform".to_string())?;

    let mut codegen = Codegen::new();
    codegen.print_expression(expr);
    Ok(codegen.into_source_text())
}
