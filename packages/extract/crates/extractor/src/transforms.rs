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

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CallbackDefinition {
    pub key: String,
    pub name: String,
    pub source: String,
    pub module_host_bindings: Vec<&'static str>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CallbackBinding {
    pub declarer: String,
    pub definition: CallbackDefinition,
}

impl CallbackDefinition {
    pub(crate) fn isolated_source(&self) -> Option<String> {
        let source = strip_typescript(&self.source).ok()?;
        let source = match source.strip_prefix('(').and_then(|inner| inner.strip_suffix(')')) {
            Some(inner) if inner.starts_with("function") || inner.starts_with("async function") => {
                inner.to_string()
            }
            _ => source,
        };
        admit_configured_source(&self.name, &source).ok()?;
        if !self.module_host_bindings.is_empty()
            && self.free_names()?.iter().any(|name| self.module_host_bindings.contains(&name.as_str()))
        {
            return None;
        }
        Some(source)
    }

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

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedTransform {
    pub name: String,
    pub source: String,
    pub file: String,
    #[serde(skip)]
    pub(crate) binding: Option<String>,
    pub diagnostics: Vec<String>,
    pub valid: bool,
    #[serde(skip)]
    pub(crate) start: u32,
}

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

#[derive(Debug, Default)]
pub enum TransformProvenance {
    #[default]
    Absent,
    Malformed(String),
    Supplied(FxHashMap<String, ProvenanceEntry>),
}

#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProvenanceEntry {
    #[serde(default)]
    host_globals: Vec<String>,
    rejection: Option<String>,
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

    pub(crate) fn captured_rejection(&self, key: &str, name: &str) -> Option<String> {
        let Self::Supplied(entries) = self else { return None };
        let rejection = entries.get(key)?.rejection.as_deref()?;
        Some(format!("[bail] Transform '{name}': its callable {rejection}"))
    }

    pub(crate) fn import_rejections(&self, key: &str, name: &str) -> Vec<String> {
        let Self::Supplied(entries) = self else { return Vec::new() };
        let Some(entry) = entries.get(key) else { return Vec::new() };
        entry.import_reads.iter().map(|reason| format!("[bail] Transform '{name}': its callable {reason}")).collect()
    }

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

pub fn admit_configured_source(name: &str, source: &str) -> Result<(), Vec<String>> {
    admit_configured_host_reads(name, source).map(drop)
}

const LOADER_MODULE_CELL: &str = "__modules";

pub(crate) fn module_cell_rejection(name: &str) -> String {
    external_symbol_diagnostic(name, LOADER_MODULE_CELL)
}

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
