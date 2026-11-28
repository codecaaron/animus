use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use oxc::ast::ast::{CommentKind, Expression, ObjectExpression, ObjectPropertyKind, Program, PropertyKey};
use oxc::span::GetSpan;
use serde::Serialize;
use serde_json::Value;

use crate::chain_walk::{self, ChainDescriptor};
use crate::eval;
use crate::flow::Known;
use crate::static_value::StaticValue;
use crate::jsx_scan::{scan_compose_calls, scan_kit_calls, ComposeFamilyInfo, KitFamilyInfo};
use crate::owned_ast::OwnedAst;
use crate::transforms::{CallbackBinding, CallbackDefinition, TransformReferences};
use crate::usage_facts::{collect_import_facts, ImportFact, UsageFact};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CapturedTransformFact {
    pub key: String,
    pub source: String,
    #[serde(skip)]
    pub start: u32,
    #[serde(skip)]
    pub callback: Option<CallbackBinding>,
}

type EvaluatedStageObject = (
    Option<StaticValue>,
    Vec<eval::SkippedProperty>,
    Vec<CapturedTransformFact>,
    Option<String>,
);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StageFacts {
    pub method: String,
    pub value: Option<Value>,
    pub second_value: Option<Value>,
    pub skipped: Vec<SkippedFact>,
    pub captured: Vec<CapturedTransformFact>,
    pub eval_error: Option<String>,
    #[serde(skip)]
    pub config_identifier: Option<String>,
    #[serde(skip)]
    pub dropped_transforms: Vec<(String, String)>,
    #[serde(skip)]
    pub dropped_configs: Vec<(String, String)>,
    #[serde(skip)]
    pub skipped_sources: Vec<SkippedSource>,
    #[serde(skip)]
    pub block_keys: Vec<KeySource>,
    #[serde(skip)]
    pub skipped_at: Vec<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SkippedFact {
    pub property: String,
    pub reason: String,
    pub code: &'static str,
}

impl SkippedFact {
    pub(crate) fn new(property: String, reason: String, kind: crate::static_value::UnevaluatedKind) -> Self {
        Self { property, reason, code: kind.code() }
    }
}

#[derive(Debug, Clone)]
pub struct SkippedSource {
    pub key: String,
    pub reason: String,
    pub start: u32,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct KeySource {
    pub key: String,
    pub start: u32,
    pub text: String,
    pub path: Vec<String>,
}

impl KeySource {
    fn block_key(prop: &oxc::ast::ast::ObjectProperty<'_>, source: &str, path: &[String]) -> Option<Self> {
        let key = match &prop.key {
            PropertyKey::StringLiteral(literal) if !prop.computed => literal.value.as_str()?,
            PropertyKey::StaticIdentifier(identifier) if !prop.computed => identifier.name.as_str(),
            _ => return None,
        };
        let unsupported = key.starts_with('@') && crate::theme::condition_from_raw_key(key).is_none();
        let block_key = key.starts_with(['@', '_', ':']) || crate::selector_subject::has_subject(key);
        let block = matches!(chain_walk::unwrap_type_assertions(&prop.value), Expression::ObjectExpression(_));
        if unsupported || (block_key && !block) { Self::of(prop, key, source, path) } else { None }
    }

    fn of(prop: &oxc::ast::ast::ObjectProperty<'_>, key: &str, source: &str, path: &[String]) -> Option<Self> {
        let text = source.get(prop.span.start as usize..prop.span.end as usize)?;
        Some(Self { key: key.to_string(), start: prop.key.span().start, text: text.to_string(), path: path.to_vec() })
    }
}

pub fn declaration_keys(program: &Program<'_>, source: &str, names: &BTreeSet<String>) -> BTreeMap<String, Vec<KeySource>> {
    use oxc::ast::ast::{BindingPattern, Declaration, Statement, VariableDeclaration};
    let reexported: BTreeSet<String> = program
        .body
        .iter()
        .filter_map(|statement| match statement {
            Statement::ExportFromDeclaration(export) if export.export_kind.is_value() => Some(&export.specifiers),
            _ => None,
        })
        .flatten()
        .filter(|specifier| specifier.export_kind.is_value())
        .map(|specifier| specifier.exported.name().to_string())
        .collect();
    let mut wanted: BTreeMap<String, String> =
        names.difference(&reexported).map(|name| (name.clone(), name.clone())).collect();
    for statement in &program.body {
        let Statement::ExportNamedDeclaration(export) = statement else { continue };
        for specifier in &export.specifiers {
            let exported = specifier.exported.name().to_string();
            if names.contains(&exported) {
                wanted.insert(specifier.local.name().to_string(), exported);
            }
        }
    }
    fn walk(expr: &Expression<'_>, source: &str, path: &mut Vec<String>, found: &mut Vec<KeySource>) {
        match chain_walk::unwrap_type_assertions(expr) {
            Expression::ObjectExpression(obj) => {
                for prop in &obj.properties {
                    let ObjectPropertyKind::ObjectProperty(prop) = prop else { continue };
                    let key = match &prop.key {
                        PropertyKey::StringLiteral(literal) if !prop.computed => literal.value.as_str(),
                        PropertyKey::StaticIdentifier(identifier) if !prop.computed => Some(identifier.name.as_str()),
                        _ => None,
                    };
                    if let Some(found_key) = key.and_then(|key| KeySource::of(prop, key, source, path)) {
                        found.push(found_key);
                    }
                    path.push(key.unwrap_or_default().to_string());
                    walk(&prop.value, source, path, found);
                    path.pop();
                }
            }
            Expression::CallExpression(call) => {
                for argument in &call.arguments {
                    if let Some(argument) = argument.as_expression() {
                        walk(argument, source, path, found);
                    }
                }
            }
            Expression::ArrayExpression(array) => {
                for element in &array.elements {
                    if let Some(element) = element.as_expression() {
                        walk(element, source, path, found);
                    }
                }
            }
            _ => {}
        }
    }
    let mut keys = BTreeMap::new();
    let mut declare = |declaration: &VariableDeclaration<'_>| {
        for declarator in &declaration.declarations {
            let (BindingPattern::BindingIdentifier(binding), Some(init)) = (&declarator.id, &declarator.init) else {
                continue;
            };
            if let Some(name) = wanted.get(binding.name.as_str()) {
                let mut found = Vec::new();
                walk(init, source, &mut Vec::new(), &mut found);
                keys.insert(name.clone(), found);
            }
        }
    };
    for statement in &program.body {
        match statement {
            Statement::VariableDeclaration(declaration) => declare(declaration),
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(declaration) = &export.declaration {
                    declare(declaration);
                }
            }
            _ => {}
        }
    }
    keys
}

impl StageFacts {
    fn record_block_keys(&mut self, obj: &ObjectExpression<'_>, source: &str, path: &mut Vec<String>) {
        for prop in &obj.properties {
            let ObjectPropertyKind::ObjectProperty(prop) = prop else { continue };
            if let Some(found) = KeySource::block_key(prop, source, path) {
                self.block_keys.push(found);
            } else if let Expression::ObjectExpression(nested) = chain_walk::unwrap_type_assertions(&prop.value) {
                path.push(crate::eval::property_name(&prop.key).map(|name| name.to_string()).unwrap_or_default());
                self.record_block_keys(nested, source, path);
                path.pop();
            }
        }
    }

    fn record_skip(&mut self, mut skip: eval::SkippedProperty, source: &str) {
        if let Some(text) = skip.span.and_then(|(start, end)| source.get(start as usize..end as usize)) {
            self.skipped_sources.push(SkippedSource {
                key: skip.key.clone(),
                reason: skip.reason.clone(),
                start: skip.span.map_or(0, |(start, _)| start),
                text: text.to_string(),
            });
        }
        skip.parent.push(skip.key.clone());
        self.skipped_at.push(skip.parent);
        self.skipped.push(SkippedFact::new(skip.key, skip.reason, skip.kind));
    }

    fn record_unevaluated(&mut self, value: &mut StaticValue) {
        for (path, unevaluated) in eval::take_unevaluated_segments(value) {
            self.skipped.push(SkippedFact::new(path.join("."), unevaluated.clause, unevaluated.kind));
            self.skipped_at.push(path);
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChainFacts {
    pub class_name: String,
    pub descriptor: ChainDescriptor,
    pub stages: Vec<StageFacts>,
    pub fatal_error: Option<String>,
    #[serde(skip)]
    pub opened_by: BTreeSet<String>,
}

#[derive(Debug, Clone)]
pub struct DirectivePrologueFact {
    pub end: u32,
    pub has_use_client: bool,
    protected_ranges: Vec<(u32, u32)>,
}

impl DirectivePrologueFact {
    pub(crate) fn remap_after_strip(
        &mut self,
        source_len: usize,
        removals: &[(usize, usize)],
    ) -> bool {
        let original_end = self.end as usize;
        if original_end > source_len {
            return false;
        }

        let invalidated = removals.iter().any(|&(removed_start, removed_end)| {
            removed_start > removed_end
                || removed_end > source_len
                || self
                    .protected_ranges
                    .iter()
                    .any(|&(protected_start, protected_end)| {
                        removed_start < protected_end as usize
                            && (protected_start as usize) < removed_end
                    })
        });
        if invalidated {
            return false;
        }

        let Some(removed_before_end) =
            removals
                .iter()
                .try_fold(0usize, |total, &(removed_start, removed_end)| {
                    if removed_start >= original_end {
                        Some(total)
                    } else {
                        let bounded_end = removed_end.min(original_end);
                        total.checked_add(bounded_end.saturating_sub(removed_start))
                    }
                })
        else {
            return false;
        };
        let Some(remapped_end) = original_end.checked_sub(removed_before_end) else {
            return false;
        };
        let Ok(remapped_end) = u32::try_from(remapped_end) else {
            return false;
        };
        self.end = remapped_end;
        true
    }
}

fn is_ecmascript_horizontal_whitespace(ch: char) -> bool {
    matches!(
        ch,
        '\u{0009}' | '\u{000B}' | '\u{000C}' | '\u{0020}' | '\u{00A0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200A}' | '\u{202F}' | '\u{205F}' | '\u{3000}' | '\u{FEFF}'
    )
}

fn is_ecmascript_line_terminator(ch: char) -> bool {
    matches!(ch, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

fn extend_directive_trailing_trivia(source: &str, statement_end: u32) -> u32 {
    let mut end = statement_end as usize;

    loop {
        while let Some(ch) = source[end..].chars().next() {
            if !is_ecmascript_horizontal_whitespace(ch) {
                break;
            }
            end += ch.len_utf8();
        }

        if source[end..].starts_with("//") {
            end += 2;
            while let Some(ch) = source[end..].chars().next() {
                if is_ecmascript_line_terminator(ch) {
                    break;
                }
                end += ch.len_utf8();
            }
            return end as u32;
        }

        if source[end..].starts_with("/*") {
            let comment_start = end;
            let Some(relative_close) = source[end + 2..].find("*/") else {
                return source.len() as u32;
            };
            end += relative_close + 4;
            if source[comment_start..end]
                .chars()
                .any(is_ecmascript_line_terminator)
            {
                return end as u32;
            }
            continue;
        }

        return end as u32;
    }
}

fn directive_prologue_protected_ranges(
    program: &Program<'_>,
    prologue_end: u32,
) -> Vec<(u32, u32)> {
    let mut ranges = program
        .directives
        .iter()
        .map(|directive| (directive.span.start, directive.span.end))
        .collect::<Vec<_>>();

    for comment in program
        .comments
        .iter()
        .filter(|comment| comment.span.start < prologue_end)
    {
        let start_delimiter_end = comment.span.start.saturating_add(2).min(comment.span.end);
        if comment.span.start < start_delimiter_end {
            ranges.push((comment.span.start, start_delimiter_end));
        }
        if matches!(
            comment.kind,
            CommentKind::SingleLineBlock | CommentKind::MultiLineBlock
        ) && comment.span.end.saturating_sub(comment.span.start) >= 4
        {
            ranges.push((comment.span.end - 2, comment.span.end));
        }
    }

    ranges
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileFacts {
    pub path: String,
    #[serde(skip)]
    pub directive_prologue: Option<DirectivePrologueFact>,
    pub chains: Vec<ChainFacts>,
    #[serde(serialize_with = "serialize_statics")]
    pub statics: BTreeMap<String, StaticValue>,
    pub usage: Vec<UsageFact>,
    #[serde(rename = "proven", serialize_with = "crate::usage_facts::serialize_proven", skip_serializing_if = "Option::is_none")]
    pub(crate) usage_enriched: Option<Vec<UsageFact>>,
    #[serde(skip)]
    pub(crate) fluent_usage: Vec<UsageFact>,
    #[serde(skip)]
    pub(crate) declared_hints: Vec<crate::usage_facts::DeclaredHint>,
    #[serde(skip)]
    pub bindings: Arc<crate::identity::BindingTable>,
    #[serde(skip)]
    pub module_record: Arc<crate::link::OwnedModuleRecord>,
    pub compose: Vec<ComposeFamilyInfo>,
    #[serde(skip)]
    pub kit_families: Vec<KitFamilyInfo>,
    #[serde(skip)]
    pub star_exports: Vec<String>,
    #[serde(skip)]
    pub(crate) namespace_exports: BTreeMap<String, String>,
    #[serde(skip)]
    pub default_export_binding: Option<String>,
    #[serde(skip)]
    pub builder_import_references: Vec<crate::usage_facts::BuilderImportReferences>,
    #[serde(skip)]
    pub first_that_works_uses: BTreeSet<(u32, u32)>,
    #[serde(skip)]
    pub synthesized_components: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) builder_proof: Option<crate::pure_builders::BuilderProof>,
    #[serde(skip)]
    pub pure_builder_edits: Vec<(u32, u32, String)>,
    #[serde(skip)]
    pub aliases: BTreeMap<String, String>,
    #[serde(skip)]
    pub assigned_aliases: BTreeMap<String, String>,
    #[serde(skip)]
    pub(crate) assigned_alias_offsets: BTreeMap<String, u32>,
    #[serde(skip)]
    pub(crate) assigned_targets: BTreeMap<String, String>,
    #[serde(skip)]
    pub(crate) assigned_target_calls: BTreeSet<(u32, u32)>,
    #[serde(skip)]
    pub props_forwarding: BTreeMap<String, crate::usage_facts::PropsForwarding>,
    #[serde(skip)]
    pub declaration_roots: BTreeMap<String, String>,
    #[serde(skip)]
    pub global_keys: BTreeMap<String, Vec<KeySource>>,
    #[serde(skip)]
    pub registered_uses: Vec<crate::registered_uses::RegisteredUse>,
    #[serde(skip)]
    pub object_members: BTreeMap<String, BTreeMap<String, String>>,
    #[serde(skip)]
    pub(crate) facades: BTreeMap<String, Vec<FacadeEntry>>,
    #[serde(skip)]
    pub(crate) unsafe_object_uses: BTreeMap<String, crate::usage_facts::ObjectUse>,
    #[serde(skip)]
    pub(crate) extend_calls: BTreeMap<String, Vec<crate::usage_facts::ObjectUse>>,
    #[serde(skip)]
    pub(crate) method_calls: BTreeMap<String, Vec<crate::usage_facts::MethodCall>>,
    #[serde(skip)]
    pub(crate) object_handoffs: Vec<crate::usage_facts::Handoff>,
    #[serde(skip)]
    pub(crate) written_bindings: BTreeMap<String, crate::usage_facts::ObjectUse>,
    #[serde(skip)]
    pub(crate) written_member_uses: Vec<crate::usage_facts::WrittenMember>,
    #[serde(skip)]
    pub(crate) wrapped_uses: Vec<crate::usage_facts::WrappedUse>,
    #[serde(skip)]
    pub(crate) written_namespaces: crate::usage_facts::WrittenNamespaces,
    #[serde(skip)]
    pub(crate) param_readings: crate::usage_facts::ParamReadings,
    #[serde(skip)]
    pub(crate) bounded_returns: std::sync::Arc<BTreeSet<String>>,
    #[serde(skip)]
    pub(crate) dynamic_code: Option<&'static str>,
    #[serde(skip)]
    pub(crate) trusts_promise: bool,
    #[serde(skip)]
    pub(crate) replaces_promise: bool,
    #[serde(skip)]
    pub(crate) global_let_goes: Vec<String>,
    #[serde(skip)]
    pub(crate) loader_escape: Option<&'static str>,
    #[serde(skip)]
    pub member_parent_extensions: Vec<chain_walk::MemberParentExtension>,
    #[serde(skip)]
    pub member_rooted_chains: Vec<chain_walk::MemberRootedChain>,
    #[serde(skip)]
    pub object_member_chains: Vec<chain_walk::ObjectMemberChain>,
    #[serde(skip)]
    pub namespace_imports: BTreeMap<String, String>,
    #[serde(skip)]
    pub(crate) namespace_import_facts: Vec<ImportFact>,
    #[serde(skip)]
    pub default_export_chain: Option<DefaultExportChain>,
    #[serde(skip)]
    pub(crate) unwalked_chains: Vec<UnwalkedChainSite>,
    #[serde(skip)]
    pub(crate) staged_builders: Vec<chain_walk::StagedBuilder>,
    pub imports: Vec<ImportFact>,
    #[serde(skip)]
    import_index: std::cell::OnceCell<rustc_hash::FxHashMap<String, usize>>,
    pub exports: Vec<crate::usage_facts::ExportFact>,
    #[serde(skip)]
    pub(crate) confined_components: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) value_escapes: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) terminal_escapes: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) deferred_escapes: BTreeMap<String, BTreeSet<crate::usage_facts::Deferral>>,
    #[serde(skip)]
    pub(crate) spread_wrappers: BTreeMap<String, crate::usage_facts::SpreadWrapper>,
    #[serde(skip)]
    pub(crate) module_loads: Vec<crate::loads::ModuleLoad>,
    #[serde(skip)]
    pub(crate) runtime_imports: Vec<crate::loads::ModuleLoad>,
    #[serde(skip)]
    pub(crate) bindingless_imports: Vec<String>,
    #[serde(skip)]
    pub(crate) ordinary_components: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) react_wrappers: BTreeMap<String, Option<String>>,
    #[serde(skip)]
    pub(crate) import_aliases: BTreeMap<String, String>,
    #[serde(skip)]
    pub(crate) context_consts: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) prop_tags: Vec<crate::usage_facts::PropTag>,
    #[serde(skip)]
    pub(crate) name_uses: BTreeMap<String, crate::usage_facts::NameUses>,
    #[serde(skip)]
    pub(crate) lazy_targets: BTreeMap<String, crate::usage_facts::LazyTarget>,
    #[serde(skip)]
    pub(crate) namespace_member_uses: BTreeMap<String, crate::usage_facts::NameUses>,
    #[serde(skip)]
    pub(crate) direct_eval: bool,
    #[serde(skip)]
    pub(crate) opaque_calls: Vec<crate::usage_facts::OpaqueCall>,
    #[serde(skip)]
    pub(crate) element_consts: BTreeMap<String, crate::usage_facts::ElementConst>,
    #[serde(skip)]
    pub(crate) opaque_tags: Vec<crate::usage_facts::OpaqueTag>,
    #[serde(skip)]
    pub(crate) held_arrays: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) misused_imports: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) class_components: BTreeSet<String>,
    #[serde(skip)]
    pub(crate) patches_intrinsics: Option<crate::usage_facts::IntrinsicPatch>,
    #[serde(skip)]
    pub(crate) outside_let_goes: Vec<(u32, String)>,
    #[serde(skip)]
    pub(crate) keyed_stores: Vec<(u32, String)>,
    #[serde(skip)]
    pub(crate) untraced_stores: Vec<(u32, String)>,
    #[serde(skip)]
    pub(crate) rewrites_object: bool,
    #[serde(skip)]
    pub(crate) call_built: BTreeMap<String, String>,
    #[serde(skip)]
    pub(crate) child_cloners: BTreeMap<String, bool>,
    pub transforms: Vec<crate::transforms::ExtractedTransform>,
    #[serde(skip)]
    pub(crate) captured_transform_bindings: BTreeSet<(String, String)>,
    pub parse_diagnostics: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub unbound_create_system_calls: Vec<(usize, usize)>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub builder_references: Vec<crate::usage_facts::BuilderReference>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub parse_panicked: bool,
}

#[derive(Debug, Clone)]
pub struct DefaultExportChain {
    pub root: Option<String>,
    pub line: usize,
    pub column: usize,
}

#[derive(Debug, Clone)]
pub struct UnwalkedChainSite {
    pub chain: chain_walk::UnwalkedChain,
    pub line: usize,
}

fn unbound_create_system_calls(ast: &OwnedAst) -> Vec<(usize, usize)> {
    crate::usage_facts::unbound_create_system_calls(ast.program())
        .into_iter()
        .map(|span| line_column(ast.source(), span.start))
        .collect()
}

fn call_built(program: &Program<'_>) -> BTreeMap<String, String> {
    use oxc::ast::ast::{BindingPattern, Declaration, Statement};
    let text = |span: oxc::span::Span| program.source_text.get(span.start as usize..span.end as usize).unwrap_or("…");
    let short = |call: &oxc::ast::ast::CallExpression<'_>| {
        let arguments: Vec<String> = call
            .arguments
            .iter()
            .map(|argument| match argument.as_expression().map(crate::chain_walk::unwrap_type_assertions) {
                Some(Expression::Identifier(id)) => id.name.to_string(),
                Some(Expression::CallExpression(inner)) => format!("{}(…)", text(inner.callee.span())),
                _ => "…".to_string(),
            })
            .collect();
        format!("{}({})", text(call.callee.span()), arguments.join(", "))
    };
    let mut built = BTreeMap::new();
    for statement in &program.body {
        let declaration = match statement {
            Statement::VariableDeclaration(declaration) => declaration,
            Statement::ExportDeclaration(export) => match &export.declaration {
                Declaration::VariableDeclaration(declaration) => declaration,
                _ => continue,
            },
            _ => continue,
        };
        if !declaration.kind.is_const() {
            continue;
        }
        for declarator in &declaration.declarations {
            let (BindingPattern::BindingIdentifier(id), Some(init)) = (&declarator.id, &declarator.init) else { continue };
            if let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(init) {
                let context = match &call.callee {
                    Expression::Identifier(callee) => callee.name == "createContext",
                    Expression::StaticMemberExpression(callee) => callee.property.name == "createContext",
                    _ => false,
                };
                if !context {
                    built.insert(id.name.to_string(), short(call));
                }
            }
        }
    }
    built
}

fn builder_references(ast: &OwnedAst) -> Vec<crate::usage_facts::BuilderReference> {
    if !ast.is_mdx_view() {
        return Vec::new();
    }
    crate::usage_facts::builder_references(ast.program())
        .into_iter()
        .map(|(span, name)| {
            let (line, column) = line_column(ast.source(), span.start);
            crate::usage_facts::BuilderReference { line, column, name }
        })
        .collect()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleFacts {
    pub path: String,
    pub chains: Vec<ModuleChain>,
    pub imports: Vec<ImportFact>,
    pub namespace_imports: Vec<ImportFact>,
    pub loads: Vec<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub computed_load: bool,
    pub exports: Vec<crate::usage_facts::ExportFact>,
    pub parse_diagnostics: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub unbound_create_system_calls: Vec<(usize, usize)>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub builder_references: Vec<crate::usage_facts::BuilderReference>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub parse_panicked: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleChain {
    pub descriptor: ChainDescriptor,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fatal_error: Option<Option<String>>,
}

pub fn extract_module_facts(ast: &OwnedAst) -> ModuleFacts {
    let resolver =
        |descriptor: &ChainDescriptor| descriptor.terminal == chain_walk::TerminalKind::AsClass && descriptor.extractable;
    let walked = chain_walk::walk_program_facts(ast.program());
    let namespaces = crate::usage_facts::collect_namespace_import_facts(ast.module_record());
    let (chains, _) =
        module_chains(walked.chains, walked.member_parents, |root| namespaces.iter().any(|import| import.local == root));
    let (loads, computed_load) = runtime_loads(ast.program());
    if chains.iter().any(resolver) {
        let full = extract_file_facts(ast);
        return ModuleFacts {
            path: full.path,
            chains: full
                .chains
                .into_iter()
                .map(|chain| ModuleChain {
                    fatal_error: resolver(&chain.descriptor).then_some(chain.fatal_error),
                    descriptor: chain.descriptor,
                })
                .collect(),
            imports: full.imports,
            namespace_imports: namespaces,
            loads,
            computed_load,
            exports: full.exports,
            parse_diagnostics: full.parse_diagnostics,
            unbound_create_system_calls: full.unbound_create_system_calls,
            builder_references: full.builder_references,
            parse_panicked: full.parse_panicked,
        };
    }
    ModuleFacts {
        path: ast.path.clone(),
        chains: chains.into_iter().map(|descriptor| ModuleChain { descriptor, fatal_error: None }).collect(),
        imports: collect_import_facts(ast.module_record()),
        namespace_imports: namespaces,
        loads,
        computed_load,
        exports: crate::usage_facts::collect_export_facts(ast.program()),
        parse_diagnostics: ast.diagnostics.clone(),
        unbound_create_system_calls: unbound_create_system_calls(ast),
        builder_references: builder_references(ast),
        parse_panicked: ast.panicked,
    }
}

fn runtime_loads(program: &Program<'_>) -> (Vec<String>, bool) {
    use crate::loads::{LoadKind, LoadTarget};
    let mut specifiers = BTreeSet::new();
    let mut computed = false;
    for load in crate::loads::collect(program) {
        if matches!(load.kind, LoadKind::Import { runtime: false, .. } | LoadKind::Reexport { runtime: false }) {
            continue;
        }
        match load.target {
            LoadTarget::Specifier(specifier) => {
                specifiers.insert(specifier);
            }
            _ => computed = true,
        }
    }
    (specifiers.into_iter().collect(), computed)
}

fn module_chains(
    mut chains: Vec<ChainDescriptor>,
    member_parents: Vec<(chain_walk::MemberParentExtension, ChainDescriptor)>,
    is_namespace: impl Fn(&str) -> bool,
) -> (Vec<ChainDescriptor>, Vec<chain_walk::MemberParentExtension>) {
    let mut extensions = Vec::new();
    for (extension, chain) in member_parents {
        let root = extension.object.split('.').next().unwrap_or(&extension.object);
        if is_namespace(root) {
            chains.push(chain);
        } else {
            extensions.push(extension);
        }
    }
    chains.sort_by_key(|chain| chain.span.0);
    (chains, extensions)
}

pub(crate) struct LineStarts(Vec<usize>);

impl LineStarts {
    pub(crate) fn of(source: &str) -> Self {
        Self(std::iter::once(0).chain(source.match_indices('\n').map(|(at, _)| at + 1)).collect())
    }

    pub(crate) fn line(&self, offset: usize) -> usize {
        self.0.partition_point(|&start| start <= offset)
    }

    pub(crate) fn line_column(&self, source: &str, offset: usize) -> Option<(usize, usize)> {
        let offset = offset.min(source.len());
        let line = self.line(offset);
        let column = source.get(self.0[line - 1]..offset)?.chars().count() + 1;
        Some((line, column))
    }
}

pub(crate) struct SourceLines<'s> {
    sources: &'s BTreeMap<String, String>,
    starts: rustc_hash::FxHashMap<&'s str, LineStarts>,
}

impl<'s> SourceLines<'s> {
    pub(crate) fn new(sources: &'s BTreeMap<String, String>) -> Self {
        Self { sources, starts: rustc_hash::FxHashMap::default() }
    }

    pub(crate) fn of(&mut self, file: &str) -> Option<(&'s str, &LineStarts)> {
        let (file, source) = self.sources.get_key_value(file)?;
        Some((source, self.starts.entry(file).or_insert_with(|| LineStarts::of(source))))
    }
}

pub(crate) fn line_column(source: &str, offset: u32) -> (usize, usize) {
    let before = &source[..(offset as usize).min(source.len())];
    let line = before.matches('\n').count() + 1;
    let column = before.rsplit('\n').next().map_or(0, |l| l.chars().count()) + 1;
    (line, column)
}

const SCANNED_IMPORTS: usize = 32;

impl FileFacts {
    pub(crate) fn import_of(&self, local: &str) -> Option<&ImportFact> {
        if self.imports.len() <= SCANNED_IMPORTS {
            return self.imports.iter().find(|import| import.local == local);
        }
        let index = self.import_index.get_or_init(|| {
            let mut first = rustc_hash::FxHashMap::default();
            for (at, import) in self.imports.iter().enumerate() {
                first.entry(import.local.clone()).or_insert(at);
            }
            first
        });
        let import = index.get(local).map(|&at| &self.imports[at]);
        debug_assert!(
            import.map(std::ptr::from_ref) == self.imports.iter().find(|import| import.local == local).map(std::ptr::from_ref),
            "the indexed import of {local:?} is the scan's"
        );
        import
    }

    pub(crate) fn usage_for_analysis(&self) -> &[UsageFact] {
        self.usage_enriched.as_deref().unwrap_or(&self.usage)
    }

    pub(crate) fn changing_uses<'a>(
        &'a self,
        path: &'a str,
        evaluated: &'a rustc_hash::FxHashSet<String>,
        settled: &'a dyn Fn(&str, &str) -> bool,
    ) -> impl Iterator<Item = (&'a String, &'a crate::usage_facts::ObjectUse)> + 'a {
        let replaced = move |call: &crate::usage_facts::ObjectUse| {
            self.chains.iter().any(|chain| {
                chain.descriptor.extends_from.is_some()
                    && call.at == Some(chain.descriptor.span.0)
                    && evaluated.contains(&format!("{path}::{}", chain.descriptor.binding))
            })
        };
        let extends = self
            .extend_calls
            .iter()
            .filter(|(name, _)| !self.unsafe_object_uses.contains_key(*name))
            .filter_map(move |(name, calls)| Some((name, calls.iter().find(|call| !replaced(call))?)));
        let methods = self
            .method_calls
            .iter()
            .filter(|(name, _)| !self.unsafe_object_uses.contains_key(*name))
            .filter_map(move |(name, calls)| Some((name, &calls.iter().find(|call| !settled(name, &call.member))?.used)));
        self.unsafe_object_uses.iter().chain(extends).chain(methods)
    }
}

fn index_objects<'a, 'b>(
    expr: &'b Expression<'a>,
    index: &mut BTreeMap<(u32, u32), &'b ObjectExpression<'a>>,
) {
    match chain_walk::unwrap_type_assertions(expr) {
        Expression::ObjectExpression(obj) => {
            index.insert((obj.span.start, obj.span.end), obj.as_ref());
            for prop in &obj.properties {
                if let oxc::ast::ast::ObjectPropertyKind::ObjectProperty(p) = prop {
                    index_objects(&p.value, index);
                }
            }
        }
        Expression::CallExpression(call) => {
            index_objects(&call.callee, index);
            for arg in &call.arguments {
                if let Some(e) = arg.as_expression() {
                    index_objects(e, index);
                }
            }
        }
        Expression::StaticMemberExpression(member) => {
            index_objects(&member.object, index);
        }
        Expression::ArrayExpression(arr) => {
            for el in &arr.elements {
                if let Some(e) = el.as_expression() {
                    index_objects(e, index);
                }
            }
        }
        _ => {}
    }
}

fn build_object_index<'a, 'b>(
    program: &'b Program<'a>,
) -> BTreeMap<(u32, u32), &'b ObjectExpression<'a>> {
    use oxc::ast::ast::{Declaration, Statement};
    let mut index = BTreeMap::new();
    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) => {
                for d in &decl.declarations {
                    if let Some(init) = &d.init {
                        index_objects(init, &mut index);
                    }
                }
            }
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(decl) = &export.declaration {
                    for d in &decl.declarations {
                        if let Some(init) = &d.init {
                            index_objects(init, &mut index);
                        }
                    }
                }
            }
            _ => {}
        }
    }
    index
}

fn index_identifiers<'a>(expr: &Expression<'a>, index: &mut BTreeMap<(u32, u32), String>) {
    match chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(id) => {
            index.insert((id.span.start, id.span.end), id.name.to_string());
        }
        Expression::CallExpression(call) => {
            index_identifiers(&call.callee, index);
            for arg in &call.arguments {
                if let Some(e) = arg.as_expression() {
                    index_identifiers(e, index);
                }
            }
        }
        Expression::StaticMemberExpression(member) => {
            if let Some(path) = member_path(expr) {
                index.insert((member.span.start, member.span.end), path);
            }
            index_identifiers(&member.object, index);
        }
        _ => {}
    }
}

fn expression_root(expr: &Expression<'_>) -> Option<String> {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(id) => Some(id.name.to_string()),
        Expression::CallExpression(call) => expression_root(&call.callee),
        Expression::StaticMemberExpression(member) => expression_root(&member.object),
        _ => None,
    }
}

fn serialize_statics<S: serde::Serializer>(
    statics: &BTreeMap<String, StaticValue>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    serializer.collect_map(statics.iter().filter_map(|(name, value)| Some((name, serialized(value)?))))
}

fn serialized(value: &StaticValue) -> Option<Value> {
    Some(match value {
        StaticValue::SystemFunction(_) | StaticValue::Unevaluated(_) => return None,
        StaticValue::Array(items) => Value::Array(items.iter().filter_map(serialized).collect()),
        StaticValue::Object(entries) => Value::Object(
            entries.iter().filter_map(|(key, value)| Some((key.clone(), serialized(value)?))).collect(),
        ),
        scalar => eval::plain(scalar),
    })
}

#[derive(Default)]
struct ConstInitializerFacts {
    aliases: BTreeMap<String, String>,
    assigned: BTreeMap<String, String>,
    assigned_at: BTreeMap<String, u32>,
    targets: BTreeMap<String, String>,
    target_calls: BTreeSet<(u32, u32)>,
    roots: BTreeMap<String, String>,
    objects: BTreeMap<String, BTreeMap<String, String>>,
    facades: BTreeMap<String, Vec<FacadeEntry>>,
    chains: Vec<chain_walk::ObjectMemberChain>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum FacadeEntry {
    Copy(String),
    Member {
        key: String,
        binding: String,
        member: Option<String>,
    },
    Other(String),
    Written { key: String, line: usize },
    Code(Option<String>),
    Unknown,
}

fn sets_prototype(p: &oxc::ast::ast::ObjectProperty<'_>) -> bool {
    !p.computed && !p.shorthand && p.key.static_name().is_some_and(|name| name == "__proto__")
}

fn facade_entries(init: &Expression<'_>, native_object: bool) -> Option<Vec<FacadeEntry>> {
    use oxc::ast::ast::PropertyKind;
    let accessor_or_prototype = |object: &ObjectExpression<'_>| {
        object.properties.iter().any(|property| match property {
            oxc::ast::ast::ObjectPropertyKind::ObjectProperty(p) => {
                p.kind != PropertyKind::Init || sets_prototype(p)
            }
            oxc::ast::ast::ObjectPropertyKind::SpreadProperty(_) => false,
        })
    };
    match crate::chain_walk::unwrap_type_assertions(init) {
        Expression::ObjectExpression(object) => {
            let mut entries = Vec::new();
            literal_entries(object, &mut entries);
            Some(entries)
        }
        Expression::CallExpression(call) if native_object && is_object_assign(&call.callee) => {
            let mut entries = Vec::new();
            match crate::chain_walk::unwrap_type_assertions(call.arguments.first()?.as_expression()?) {
                Expression::ObjectExpression(target) => {
                    if accessor_or_prototype(target) {
                        return None;
                    }
                    literal_entries(target, &mut entries);
                }
                target if member_path(target).is_some() => {}
                _ => return None,
            }
            for argument in call.arguments.iter().skip(1) {
                match argument.as_expression().map(crate::chain_walk::unwrap_type_assertions) {
                    Some(Expression::Identifier(id)) => entries.push(FacadeEntry::Copy(id.name.to_string())),
                    Some(Expression::ObjectExpression(object)) => literal_entries(object, &mut entries),
                    _ => entries.push(FacadeEntry::Unknown),
                }
            }
            Some(entries)
        }
        _ => None,
    }
}

fn literal_entries(object: &ObjectExpression<'_>, entries: &mut Vec<FacadeEntry>) {
    use oxc::ast::ast::{ObjectPropertyKind, PropertyKind};
    for property in &object.properties {
        let p = match property {
            ObjectPropertyKind::SpreadProperty(spread) => {
                entries.push(match crate::chain_walk::unwrap_type_assertions(&spread.argument) {
                    Expression::Identifier(id) => FacadeEntry::Copy(id.name.to_string()),
                    _ => FacadeEntry::Unknown,
                });
                continue;
            }
            ObjectPropertyKind::ObjectProperty(p) => p,
        };
        let code = p.method
            || p.kind != PropertyKind::Init
            || matches!(crate::chain_walk::unwrap_type_assertions(&p.value), Expression::FunctionExpression(_));
        let Some(key) = crate::eval::property_name(&p.key).filter(|_| !p.computed) else {
            entries.push(if code { FacadeEntry::Code(None) } else { FacadeEntry::Unknown });
            continue;
        };
        if sets_prototype(p) {
            entries.push(FacadeEntry::Unknown);
            continue;
        }
        let key = key.to_string();
        if code {
            entries.push(FacadeEntry::Code(Some(key)));
            continue;
        }
        let value = match crate::chain_walk::unwrap_type_assertions(&p.value) {
            Expression::Identifier(id) => Some((id.name.to_string(), None)),
            Expression::StaticMemberExpression(member) => match &member.object {
                Expression::Identifier(object) => {
                    Some((object.name.to_string(), Some(member.property.name.to_string())))
                }
                _ => None,
            },
            _ => None,
        };
        entries.push(match value {
            Some((binding, member)) => FacadeEntry::Member { key, binding, member },
            None => FacadeEntry::Other(key),
        });
    }
}

fn member_path(expression: &Expression<'_>) -> Option<String> {
    match crate::chain_walk::unwrap_type_assertions(expression) {
        Expression::Identifier(id) => Some(id.name.to_string()),
        Expression::StaticMemberExpression(member) => {
            Some(format!("{}.{}", member_path(&member.object)?, member.property.name))
        }
        _ => None,
    }
}

fn assigned_target(init: &Expression<'_>) -> Option<(String, (u32, u32))> {
    let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(init) else {
        return None;
    };
    if !is_object_assign(&call.callee) {
        return None;
    }
    Some((member_path(call.arguments.first()?.as_expression()?)?, (call.span.start, call.span.end)))
}

fn object_assign_target<'a>(init: &'a Expression<'_>) -> Option<&'a str> {
    let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(init) else {
        return None;
    };
    let Expression::StaticMemberExpression(callee) = &call.callee else {
        return None;
    };
    if !callee.object.is_specific_id("Object") || callee.property.name != "assign" {
        return None;
    }
    match crate::chain_walk::unwrap_type_assertions(call.arguments.first()?.as_expression()?) {
        Expression::Identifier(target) => Some(target.name.as_str()),
        _ => None,
    }
}

fn object_member_chains(name: &str, init: &Expression<'_>, chains: &mut Vec<chain_walk::ObjectMemberChain>) {
    let Expression::ObjectExpression(object) = crate::chain_walk::unwrap_type_assertions(init) else {
        return;
    };
    for property in &object.properties {
        let oxc::ast::ast::ObjectPropertyKind::ObjectProperty(p) = property else {
            continue;
        };
        let Some(key) = crate::eval::property_name(&p.key).filter(|_| !p.computed) else {
            continue;
        };
        let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(&p.value) else {
            continue;
        };
        let terminal = match &call.callee {
            Expression::StaticMemberExpression(member) => {
                crate::chain_walk::terminal_kind(&member.property.name).is_some()
            }
            _ => false,
        };
        if let (true, Some(root)) = (terminal, expression_root(&p.value)) {
            chains.push(chain_walk::ObjectMemberChain {
                object: name.to_string(),
                key: key.to_string(),
                root,
            });
        }
    }
}

pub(crate) struct ObjectFacts {
    props_forwarding: BTreeMap<String, crate::usage_facts::PropsForwarding>,
    const_initializers: ConstInitializerFacts,
    compose: Vec<ComposeFamilyInfo>,
    kit_families: Vec<KitFamilyInfo>,
    uses: crate::usage_facts::ObjectUses,
}

pub(crate) fn object_facts(program: &Program<'_>, lowered: &crate::link::Lowered) -> ObjectFacts {
    let scoping = &lowered.scoping;
    let props_forwarding = crate::usage_facts::collect_props_forwarding(program, scoping);
    let const_initializers = collect_const_initializers(program, &props_forwarding);
    let compose = scan_compose_calls(program, scoping);
    let kit_families = scan_kit_calls(program, scoping);
    let object_consts: BTreeMap<&str, bool> = const_initializers
        .aliases
        .keys()
        .map(|name| (name.as_str(), false))
        .chain(compose.iter().filter_map(|family| Some((family.family_binding.as_deref()?, false))))
        .chain(kit_families.iter().filter_map(|family| Some((family.family_binding.as_deref()?, false))))
        .chain(const_initializers.facades.keys().map(|name| (name.as_str(), true)))
        .collect();
    let assigned_targets: BTreeSet<&str> = const_initializers.targets.values().map(String::as_str).collect();
    let wrapped = chain_walk::wrapped_components(program);
    let uses = crate::usage_facts::object_uses(program, scoping, &object_consts, &assigned_targets, wrapped, &lowered.identity_records, lowered.direct_eval);
    ObjectFacts { props_forwarding, const_initializers, compose, kit_families, uses }
}

pub(crate) fn structural_facts(ast: &OwnedAst, lowered: &crate::link::Lowered, objects: ObjectFacts) -> FileFacts {
    let source = ast.source();
    let ObjectFacts { props_forwarding, const_initializers, compose, kit_families, uses } = objects;
    let crate::usage_facts::ObjectUses {
        context_consts,
        unsafe_object_uses,
        extend_calls,
        method_calls,
        object_handoffs,
        written_namespaces,
        written_bindings,
        written_member_uses,
        wrapped_uses,
    } = uses;
    let bindings = &lowered.bindings;
    let namespace_import_facts = crate::usage_facts::collect_namespace_import_facts(ast.module_record());
    let default_export_binding = match bindings.default_export {
        Some(crate::identity::DefaultExport::Snapshot { of: Some(of), .. }) => Some(bindings.binding(of).name.clone()),
        _ => None,
    };
    FileFacts {
        path: ast.path.clone(),
        directive_prologue: None,
        chains: Vec::new(),
        statics: BTreeMap::new(),
        usage: Vec::new(),
        usage_enriched: Some(Vec::new()),
        fluent_usage: Vec::new(),
        declared_hints: Vec::new(),
        bindings: Arc::clone(&lowered.bindings),
        module_record: Arc::clone(&lowered.record),
        compose,
        kit_families,
        star_exports: crate::usage_facts::collect_star_exports(ast.module_record()),
        namespace_exports: crate::usage_facts::collect_namespace_exports(ast.module_record()),
        default_export_binding,
        builder_import_references: Vec::new(),
        first_that_works_uses: BTreeSet::new(),
        synthesized_components: BTreeSet::new(),
        builder_proof: None,
        pure_builder_edits: Vec::new(),
        aliases: const_initializers.aliases,
        assigned_aliases: const_initializers.assigned,
        assigned_alias_offsets: const_initializers.assigned_at,
        assigned_targets: const_initializers.targets,
        assigned_target_calls: const_initializers.target_calls,
        props_forwarding,
        declaration_roots: const_initializers.roots,
        global_keys: BTreeMap::new(),
        registered_uses: Vec::new(),
        object_members: const_initializers.objects,
        facades: const_initializers.facades,
        unsafe_object_uses,
        extend_calls,
        method_calls,
        object_handoffs,
        written_bindings,
        written_member_uses,
        wrapped_uses,
        written_namespaces,
        param_readings: Arc::clone(&lowered.readings),
        bounded_returns: Arc::clone(&lowered.bounded_returns),
        dynamic_code: lowered.dynamic_code,
        trusts_promise: lowered.trusts_promise,
        replaces_promise: lowered.replaces_promise,
        global_let_goes: lowered.global_let_goes.clone(),
        loader_escape: lowered.loader_escape,
        member_parent_extensions: Vec::new(),
        member_rooted_chains: Vec::new(),
        object_member_chains: const_initializers.chains,
        namespace_imports: namespace_import_facts.iter().map(|import| (import.local.clone(), import.source.clone())).collect(),
        namespace_import_facts,
        default_export_chain: None,
        unwalked_chains: Vec::new(),
        staged_builders: Vec::new(),
        imports: collect_import_facts(ast.module_record()),
        import_index: Default::default(),
        exports: crate::usage_facts::collect_export_facts(ast.program()),
        confined_components: BTreeSet::new(),
        value_escapes: BTreeSet::new(),
        terminal_escapes: BTreeSet::new(),
        deferred_escapes: BTreeMap::new(),
        spread_wrappers: BTreeMap::new(),
        module_loads: lowered.loads.iter().filter_map(|load| load.module_load(source)).collect(),
        runtime_imports: lowered.loads.iter().filter_map(|load| load.runtime_import(source)).collect(),
        bindingless_imports: lowered
            .loads
            .iter()
            .filter(|load| load.kind == crate::loads::LoadKind::Import { runtime: true, bindingless: true })
            .filter_map(|load| load.specifier().map(str::to_string))
            .collect(),
        ordinary_components: BTreeSet::new(),
        react_wrappers: BTreeMap::new(),
        import_aliases: BTreeMap::new(),
        context_consts,
        prop_tags: Vec::new(),
        name_uses: BTreeMap::new(),
        namespace_member_uses: BTreeMap::new(),
        lazy_targets: BTreeMap::new(),
        direct_eval: false,
        opaque_calls: Vec::new(),
        element_consts: BTreeMap::new(),
        held_arrays: BTreeSet::new(),
        misused_imports: BTreeSet::new(),
        class_components: BTreeSet::new(),
        patches_intrinsics: None,
        outside_let_goes: Vec::new(),
        keyed_stores: Vec::new(),
        untraced_stores: Vec::new(),
        rewrites_object: false,
        call_built: BTreeMap::new(),
        child_cloners: BTreeMap::new(),
        opaque_tags: Vec::new(),
        transforms: Vec::new(),
        captured_transform_bindings: BTreeSet::new(),
        parse_diagnostics: ast.diagnostics.clone(),
        unbound_create_system_calls: Vec::new(),
        builder_references: Vec::new(),
        parse_panicked: ast.panicked,
    }
}

fn collect_const_initializers(
    program: &Program<'_>,
    props_forwarding: &BTreeMap<String, crate::usage_facts::PropsForwarding>,
) -> ConstInitializerFacts {
    use oxc::ast::ast::{Declaration, Statement, VariableDeclarationKind};
    let mut facts = ConstInitializerFacts::default();
    let native_object = !crate::eval::module_binds(program, "Object");
    let mut record = |decl: &oxc::ast::ast::VariableDeclaration<'_>| {
        if decl.kind != VariableDeclarationKind::Const {
            return;
        }
        for d in &decl.declarations {
            let (Some(name), Some(init)) = (d.id.get_identifier_name(), &d.init) else {
                continue;
            };
            if let Expression::Identifier(target) =
                crate::chain_walk::unwrap_type_assertions(init)
            {
                facts.aliases.insert(name.to_string(), target.name.to_string());
            }
            if let Some(target) = object_assign_target(init).filter(|_| native_object) {
                facts.assigned.insert(name.to_string(), target.to_string());
                facts.assigned_at.insert(name.to_string(), d.span.start);
            }
            let target = assigned_target(init).filter(|_| native_object);
            if let Some(root) = expression_root(init) {
                facts.roots.insert(name.to_string(), root);
            }
            object_member_chains(&name, init, &mut facts.chains);
            let Some(entries) = facade_entries(init, native_object) else {
                continue;
            };
            if matches!(crate::chain_walk::unwrap_type_assertions(init), Expression::ObjectExpression(_)) {
                facts.objects.insert(name.to_string(), identifier_members(&entries));
            }
            if target.is_some()
                || entries.iter().any(|entry| match entry {
                    FacadeEntry::Copy(_) | FacadeEntry::Member { .. } => true,
                    FacadeEntry::Other(key) => props_forwarding.contains_key(&format!("{name}.{key}")),
                    _ => false,
                })
            {
                facts.facades.insert(name.to_string(), entries);
            }
            if let Some((target, call)) = target {
                facts.targets.insert(name.to_string(), target);
                facts.target_calls.insert(call);
            }
        }
    };
    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) => record(decl),
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(decl) = &export.declaration {
                    record(decl);
                }
            }
            _ => {}
        }
    }
    invalidate_top_level_writes(program, &mut facts.objects, &mut facts.facades);
    let canonical = |path: &str| {
        let (root, rest) = path.split_once('.').map_or((path, None), |(root, rest)| (root, Some(rest)));
        let mut current = root;
        let mut seen = BTreeSet::new();
        while let Some(next) = facts.aliases.get(current).or_else(|| facts.assigned.get(current)) {
            if !seen.insert(current) {
                return path.to_string();
            }
            current = next;
        }
        rest.map_or_else(|| current.to_string(), |rest| format!("{current}.{rest}"))
    };
    facts.targets = facts.targets.iter().map(|(name, target)| (name.clone(), canonical(target))).collect();
    facts
}

#[derive(Default)]
pub(crate) struct FollowedReads {
    pub members: BTreeMap<String, (String, Option<String>)>,
    pub copies: BTreeSet<String>,
}

impl FollowedReads {
    pub(crate) fn of(entries: &[FacadeEntry]) -> Self {
        let mut reads = Self::default();
        for entry in entries {
            match entry {
                FacadeEntry::Member { key, binding, member } => {
                    reads.members.insert(key.clone(), (binding.clone(), member.clone()));
                }
                FacadeEntry::Other(key) | FacadeEntry::Written { key, .. } | FacadeEntry::Code(Some(key)) => {
                    reads.members.remove(key);
                }
                FacadeEntry::Copy(name) => {
                    reads.members.clear();
                    reads.copies.insert(name.clone());
                }
                FacadeEntry::Unknown | FacadeEntry::Code(None) => reads = Self::default(),
            }
        }
        reads
    }

    pub(crate) fn holds(&self, key: &str, value: &str) -> bool {
        self.members.get(key).is_some_and(|(binding, member)| match member {
            Some(member) => value.strip_prefix(binding.as_str()).and_then(|rest| rest.strip_prefix('.')) == Some(member.as_str()),
            None => value == binding,
        })
    }
}

fn identifier_members(entries: &[FacadeEntry]) -> BTreeMap<String, String> {
    let mut members = BTreeMap::new();
    for entry in entries {
        match entry {
            FacadeEntry::Member { key, binding, member: None } => {
                members.insert(key.clone(), binding.clone());
            }
            FacadeEntry::Member { key, .. }
            | FacadeEntry::Other(key)
            | FacadeEntry::Written { key, .. }
            | FacadeEntry::Code(Some(key)) => {
                members.remove(key);
            }
            FacadeEntry::Copy(_) | FacadeEntry::Unknown | FacadeEntry::Code(None) => members.clear(),
        }
    }
    members
}

pub(crate) fn is_object_assign(callee: &Expression<'_>) -> bool {
    matches!(
        callee,
        Expression::StaticMemberExpression(member)
            if member.property.name == "assign"
                && matches!(&member.object, Expression::Identifier(id) if id.name == "Object")
    )
}

fn written_object<'e>(expr: &'e Expression<'_>) -> Option<&'e str> {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(id) => Some(id.name.as_str()),
        _ => None,
    }
}

fn invalidate_top_level_writes(
    program: &Program<'_>,
    objects: &mut BTreeMap<String, BTreeMap<String, String>>,
    facades: &mut BTreeMap<String, Vec<FacadeEntry>>,
) {
    use oxc::ast::ast::{AssignmentTarget, Statement};
    let line = |span: oxc::span::Span| {
        let start = (span.start as usize).min(program.source_text.len());
        program.source_text[..start].matches('\n').count() + 1
    };
    let mut write = |object: Option<&str>, key: Option<&str>, line: usize| {
        let Some(object) = object else { return };
        if let Some(members) = objects.get_mut(object) {
            match key {
                Some(key) => {
                    members.remove(key);
                }
                None => members.clear(),
            }
        }
        if let Some(entries) = facades.get_mut(object) {
            entries.push(key.map_or(FacadeEntry::Unknown, |key| FacadeEntry::Written { key: key.to_string(), line }));
        }
    };
    for stmt in &program.body {
        let Statement::ExpressionStatement(statement) = stmt else {
            continue;
        };
        match crate::chain_walk::unwrap_type_assertions(&statement.expression) {
            Expression::AssignmentExpression(assignment) => match &assignment.left {
                AssignmentTarget::StaticMemberExpression(member) => {
                    write(written_object(&member.object), Some(member.property.name.as_str()), line(statement.span));
                }
                AssignmentTarget::ComputedMemberExpression(member) => {
                    write(written_object(&member.object), None, line(statement.span));
                }
                _ => {}
            },
            Expression::CallExpression(call) if is_object_assign(&call.callee) => {
                let target = call.arguments.first().and_then(|arg| arg.as_expression());
                write(target.and_then(written_object), None, line(statement.span));
            }
            _ => {}
        }
    }
}

fn build_identifier_index<'a>(program: &Program<'a>) -> BTreeMap<(u32, u32), String> {
    use oxc::ast::ast::{Declaration, Statement};
    let mut index = BTreeMap::new();
    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) => {
                for d in &decl.declarations {
                    if let Some(init) = &d.init {
                        index_identifiers(init, &mut index);
                    }
                }
            }
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(decl) = &export.declaration {
                    for d in &decl.declarations {
                        if let Some(init) = &d.init {
                            index_identifiers(init, &mut index);
                        }
                    }
                }
            }
            _ => {}
        }
    }
    index
}

fn eval_stage_object(
    obj: &ObjectExpression<'_>,
    statics: eval::Statics<'_>,
    source: &str,
) -> EvaluatedStageObject {
    match eval::eval_object_expr_with_statics(obj, Some(statics)) {
        Ok((value, skipped, captured)) => (
            Some(value),
            skipped,
            captured
                .into_iter()
                .map(|c| CapturedTransformFact {
                    key: c.key,
                    source: source[c.span.start as usize..c.span.end as usize].to_string(),
                    start: c.span.start,
                    callback: None,
                })
                .collect(),
            None,
        ),
        Err(bail) => (None, Vec::new(), Vec::new(), Some(bail.reason)),
    }
}

fn default_export_chain(program: &Program<'_>, source: &str, start: u32) -> DefaultExportChain {
    use oxc::ast::ast::Statement;
    let root = program.body.iter().find_map(|stmt| match stmt {
        Statement::ExportDefaultDeclaration(export) => {
            export.declaration.as_expression().and_then(expression_root)
        }
        _ => None,
    });
    let (line, column) = line_column(source, start);
    DefaultExportChain { root, line, column }
}

pub fn extract_file_facts(ast: &OwnedAst) -> FileFacts {
    extract_file_facts_with_prefix(ast, crate::ids::CLASS_PREFIX)
}

pub fn extract_file_facts_with_prefix(ast: &OwnedAst, prefix: &str) -> FileFacts {
    extract_file_facts_enriched(ast, prefix, &rustc_hash::FxHashMap::default())
}

pub fn extract_file_facts_enriched(
    ast: &OwnedAst,
    prefix: &str,
    extra_statics: &rustc_hash::FxHashMap<String, StaticValue>,
) -> FileFacts {
    extract_file_facts_enriched_with_usage_statics(
        ast,
        prefix,
        extra_statics,
        &rustc_hash::FxHashMap::default(),
    )
}

pub fn extract_file_facts_enriched_with_usage_statics(
    ast: &OwnedAst,
    prefix: &str,
    extra_statics: &rustc_hash::FxHashMap<String, StaticValue>,
    extra_usage_statics: &rustc_hash::FxHashMap<String, StaticValue>,
) -> FileFacts {
    let program = ast.program();
    let local_statics = eval::collect_static_values(program, &ast.path);
    let local_usage_statics = eval::collect_complete_static_values(program, &ast.path);
    let imports = collect_import_facts(ast.module_record());
    let exports = crate::usage_facts::collect_export_facts(program);
    let inputs = crate::analyze_css::CssInputs::default();
    let mut references = TransformReferences::new(&inputs);
    references.add(&ast.path, program, &imports, &exports);
    extract_file_facts_from_static_maps(
        ast,
        prefix,
        &local_statics,
        &local_usage_statics,
        extra_statics,
        extra_usage_statics,
        &rustc_hash::FxHashMap::default(),
        &rustc_hash::FxHashMap::default(),
        &references,
        None,
        None,
    )
}

pub(crate) struct FileUsage {
    walked: chain_walk::WalkedProgram,
    chains: Vec<ChainDescriptor>,
    member_parent_extensions: Vec<chain_walk::MemberParentExtension>,
    usage: Vec<crate::usage_facts::UsageFact>,
    enriched: crate::usage_facts::EnrichedUsage,
}

pub(crate) fn collect_file_usage(
    ast: &OwnedAst,
    lowered: crate::link::Lowered,
    structural: &FileFacts,
    local_usage_statics: &rustc_hash::FxHashMap<String, StaticValue>,
    extra_usage_statics: &rustc_hash::FxHashMap<String, StaticValue>,
) -> FileUsage {
    let program = ast.program();
    let mut walked = chain_walk::walk_program_facts(program);
    let (chains, member_parent_extensions) = module_chains(
        std::mem::take(&mut walked.chains),
        std::mem::take(&mut walked.member_parents),
        |root| structural.namespace_imports.contains_key(root),
    );
    let mut usage_statics = local_usage_statics.clone();
    for (k, v) in extra_usage_statics {
        usage_statics.insert(k.clone(), v.clone());
    }
    let descriptors: Vec<&ChainDescriptor> = chains.iter().collect();
    let usage = crate::usage_facts::collect_usage_facts(program);
    let enriched = crate::usage_facts::collect_enriched_usage(
        lowered.scoping,
        program,
        ast.module_record(),
        &lowered.identity_records,
        &usage_statics,
        &ast.path,
        &descriptors,
        &structural.exports,
        &structural.compose,
        &structural.kit_families,
        &structural.facades,
        &structural.assigned_target_calls,
        lowered.direct_eval,
    );
    FileUsage { walked, chains, member_parent_extensions, usage, enriched }
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn extract_file_facts_from_static_maps(
    ast: &OwnedAst,
    prefix: &str,
    local_statics: &rustc_hash::FxHashMap<String, StaticValue>,
    local_usage_statics: &rustc_hash::FxHashMap<String, StaticValue>,
    extra_statics: &rustc_hash::FxHashMap<String, StaticValue>,
    extra_usage_statics: &rustc_hash::FxHashMap<String, StaticValue>,
    local_unsettled: &rustc_hash::FxHashMap<String, eval::Unsettled>,
    extra_unsettled: &rustc_hash::FxHashMap<String, eval::Unsettled>,
    references: &TransformReferences<'_>,
    structural: Option<FileFacts>,
    usage: Option<FileUsage>,
) -> FileFacts {
    let program = ast.program();
    let (structural, usage) = match usage {
        Some(usage) => (structural.expect("a module's usage comes with its structural facts"), usage),
        None => {
            let lowered = crate::link::Lowered::of(ast);
            let structural =
                structural.unwrap_or_else(|| structural_facts(ast, &lowered, object_facts(program, &lowered)));
            let usage = collect_file_usage(ast, lowered, &structural, local_usage_statics, extra_usage_statics);
            (structural, usage)
        }
    };
    let FileUsage { walked, chains: walked_chains, member_parent_extensions, usage, enriched } = usage;
    let source = ast.source();
    let directive_prologue = program.directives.last().map(|last| {
        let end = extend_directive_trailing_trivia(source, last.span.end);
        DirectivePrologueFact {
            end,
            has_use_client: program
                .directives
                .iter()
                .any(|directive| directive.directive == "use client"),
            protected_ranges: directive_prologue_protected_ranges(program, end),
        }
    });

    let mut statics_fx = local_statics.clone();
    let mut unsettled_fx = local_unsettled.clone();
    for (k, v) in extra_statics {
        statics_fx.insert(k.clone(), v.clone());
        unsettled_fx.remove(k);
    }
    for (k, unsettled) in extra_unsettled {
        unsettled_fx.insert(k.clone(), unsettled.clone());
        statics_fx.remove(k);
    }
    let statics = eval::Statics::new(&statics_fx, &unsettled_fx, &ast.path);
    let object_index = build_object_index(program);
    let undefined_bound = eval::module_binds(program, "undefined");

    let identifier_index = build_identifier_index(program);

    let create_transform_locals: rustc_hash::FxHashSet<String> = structural
        .imports
        .iter()
        .filter(|imp| imp.imported == "createTransform")
        .map(|imp| imp.local.clone())
        .collect();
    let mut captured_transform_bindings = BTreeSet::new();
    let chains: Vec<ChainFacts> = walked_chains
        .into_iter()
        .map(|descriptor| {
            let declarer = format!("{}::{}", ast.path, descriptor.binding);
            eval::take_refusing_openings();
            let mut stages: Vec<StageFacts> = Vec::new();
            let mut fatal_error: Option<String> = None;
            for stage in &descriptor.stages {
                if fatal_error.is_some() {
                    break;
                }
                let mut facts = StageFacts {
                    method: stage.method.clone(),
                    value: None,
                    second_value: None,
                    skipped: Vec::new(),
                    captured: Vec::new(),
                    eval_error: None,
                    config_identifier: None,
                    dropped_transforms: Vec::new(),
                    dropped_configs: Vec::new(),
                    skipped_sources: Vec::new(),
                    block_keys: Vec::new(),
                    skipped_at: Vec::new(),
                };
                let key = &stage.arg_span;
                if let Some(obj) = object_index.get(key) {
                    facts.record_block_keys(obj, source, &mut Vec::new());
                }
                if let Some(obj) = stage.second_arg_span.and_then(|span| object_index.get(&span)) {
                    facts.record_block_keys(obj, source, &mut Vec::new());
                }
                if stage.method == "variant" {
                    let set_config = |facts: &mut StageFacts, cfg: eval::VariantStageConfig| {
                        let prop = if cfg.prop.is_empty() { "variant".to_string() } else { cfg.prop };
                        let mut value = StaticValue::Object(vec![
                            ("prop".to_string(), StaticValue::String(prop)),
                            ("defaultVariant".to_string(), cfg.default_variant.map_or(StaticValue::Null, StaticValue::String)),
                            ("base".to_string(), cfg.base.unwrap_or(StaticValue::Null)),
                            ("variants".to_string(), cfg.variants),
                        ]);
                        facts.record_unevaluated(&mut value);
                        facts.value = Some(eval::plain(&value));
                    };
                    match object_index.get(key) {
                        Some(obj) => match eval::parse_variant_arg(obj, Some(statics)) {
                            Ok((cfg, skips)) => {
                                for skip in skips {
                                    facts.record_skip(skip, source);
                                }
                                set_config(&mut facts, cfg);
                            }
                            Err(bail) => {
                                facts.eval_error =
                                    Some(format!("variant eval failed: {}", bail.reason));
                            }
                        },
                        None => match identifier_index.get(key) {
                            Some(name) => {
                                let mut segments = name.split('.');
                                let binding = segments.next().unwrap_or_default();
                                let path: Vec<&str> = segments.collect();
                                let read = match eval::static_value(statics, binding, &path) {
                                    Some(Known::Exact(value)) => eval::variant_config_of(value),
                                    Some(Known::Finite(_) | Known::Uncertain(_)) => Err(eval::uncertain_clause(statics, binding, &path)
                                        .unwrap_or("its value may change before the build reads it")),
                                    None => Err("it is not a module-level const of static values"),
                                };
                                match read {
                                    Ok(cfg) => set_config(&mut facts, cfg),
                                    Err(reason) => {
                                        facts.config_identifier = Some(name.clone());
                                        facts.eval_error = Some(format!("variant eval failed: {reason}"));
                                    }
                                }
                            }
                            None => {
                                facts.eval_error =
                                    Some("variant eval failed: failed to parse variant config".to_string());
                            }
                        },
                    }
                } else {
                    let evaluated = match object_index.get(key) {
                        Some(obj) => {
                            let (value, skipped, captured, err) =
                                eval_stage_object(obj, statics, source);
                            match err {
                                None => Ok((value, skipped, captured)),
                                Some(e) => Err(e),
                            }
                        }
                        None => match identifier_index.get(key) {
                            Some(name) => {
                                let mut segments = name.split('.');
                                let binding = segments.next().unwrap_or_default();
                                let path: Vec<&str> = segments.collect();
                                match eval::static_value(statics, binding, &path) {
                                    Some(Known::Finite(_) | Known::Uncertain(_)) => Err(eval::uncertain_clause(
                                        statics, binding, &path,
                                    )
                                    .unwrap_or_default()
                                    .to_string()),
                                    Some(Known::Exact(value)) => Ok((Some(value.clone()), Vec::new(), Vec::new())),
                                    None => Err(format!(
                                        "identifier '{}' not resolvable to static object",
                                        name
                                    )),
                                }
                            }
                            None => Err("failed to parse object expression".to_string()),
                        },
                    };
                    match evaluated {
                        Ok((value, skipped, captured)) => {
                            let props = stage.method == "props";
                            facts.captured = captured;
                            if props {
                                let module_host_bindings = references.host_bindings(&ast.path);
                                for capture in &mut facts.captured {
                                    let prop = capture.key.split('.').next().unwrap_or_default();
                                    capture.callback = Some(CallbackBinding {
                                        declarer: declarer.clone(),
                                        definition: CallbackDefinition {
                                            key: format!("{}#{}.{prop}@{}", ast.path, descriptor.binding, capture.start),
                                            name: "inline".to_string(),
                                            source: capture.source.clone(),
                                            module_host_bindings: module_host_bindings.clone(),
                                        },
                                    });
                                }
                            }
                            for mut skip in skipped {
                                if props {
                                    match skip.parent.as_slice() {
                                        [] => facts
                                            .dropped_configs
                                            .push((skip.key.clone(), skip.reason.clone())),
                                        [prop] if skip.key == "transform" => {
                                            let transform = object_index
                                                .get(key)
                                                .and_then(|obj| eval::transform_value_at(obj, std::slice::from_ref(prop)));
                                            if transform.is_some_and(|expr| eval::is_absent_value(expr, undefined_bound)) {
                                                continue;
                                            }
                                            if let Some(Expression::Identifier(reference)) =
                                                transform.map(chain_walk::unwrap_type_assertions)
                                            {
                                                match references.resolve(&ast.path, &reference.name) {
                                                    Ok(resolved) => {
                                                        captured_transform_bindings.extend(resolved.created);
                                                        facts.captured.push(CapturedTransformFact {
                                                            key: format!("{prop}.transform"),
                                                            source: reference.name.to_string(),
                                                            start: reference.span.start,
                                                            callback: resolved.definition.map(|definition| {
                                                                CallbackBinding { declarer: declarer.clone(), definition }
                                                            }),
                                                        });
                                                        continue;
                                                    }
                                                    Err(reason) => skip.reason = reason,
                                                }
                                            }
                                            facts
                                                .dropped_transforms
                                                .push((prop.to_string(), skip.reason.clone()));
                                        }
                                        _ => {}
                                    }
                                }
                                facts.record_skip(skip, source);
                            }
                            facts.value = None;
                            if let Some(mut value) = value {
                                if props {
                                    let lost = eval::take_unevaluated_custom_props(&mut value);
                                    facts.dropped_transforms.extend(lost.transforms);
                                    facts.dropped_configs.extend(lost.configs);
                                    facts.skipped.extend(lost.skipped);
                                } else {
                                    facts.record_unevaluated(&mut value);
                                }
                                facts.value = Some(eval::plain(&value));
                            }
                        }
                        Err(e) => {
                            let label = if stage.method == "compound" {
                                "compound condition eval failed"
                            } else {
                                facts.eval_error =
                                    Some(format!("{} eval failed: {}", stage.method, e));
                                fatal_error = facts.eval_error.clone();
                                stages.push(facts);
                                continue;
                            };
                            facts.eval_error = Some(format!("{}: {}", label, e));
                            fatal_error = facts.eval_error.clone();
                            stages.push(facts);
                            continue;
                        }
                    }
                    if stage.method == "compound" {
                        if let Some(sspan) = stage.second_arg_span {
                            match object_index.get(&sspan) {
                                Some(obj) => match eval::eval_object_expr_with_statics(
                                    obj,
                                    Some(statics),
                                ) {
                                    Ok((mut v, skips, _captures)) => {
                                        let lost = eval::take_unevaluated(&mut v);
                                        facts.second_value = Some(eval::plain(&v));
                                        for skip in skips {
                                            facts.record_skip(skip, source);
                                        }
                                        facts.skipped.extend(lost);
                                    }
                                    Err(bail) => {
                                        facts.eval_error = Some(format!(
                                            "compound styles eval failed: {}",
                                            bail.reason
                                        ));
                                    }
                                },
                                None => {
                                    facts.eval_error = Some(
                                        "compound styles eval failed: failed to parse object expression"
                                            .to_string(),
                                    );
                                }
                            }
                        }
                    }
                }
                if facts.eval_error.is_some() && fatal_error.is_none() {
                    fatal_error = facts.eval_error.clone();
                }
                let is_fatal = facts.eval_error.is_some();
                stages.push(facts);
                if is_fatal {
                    break;
                }
            }
            ChainFacts {
                class_name: crate::ids::class_name_for(&ast.path, &descriptor.binding, prefix),
                descriptor,
                stages,
                fatal_error,
                opened_by: eval::take_refusing_openings(),
            }
        })
        .collect();

    let transforms =
        crate::transforms::extract_transforms(program, source, &ast.path, &create_transform_locals);
    let crate::usage_facts::EnrichedUsage {
        usage: usage_enriched,
        fluent_usage,
        declared_hints,
        confined: confined_components,
        escapes: value_escapes,
        terminal_escapes,
        deferred_escapes,
        spread_wrappers,
        ordinary_components,
        react_wrappers,
        import_aliases,
        prop_tags,
        name_uses,
        namespace_member_uses,
        direct_eval,
        lazy_targets,
        opaque_calls,
        element_consts,
        opaque_tags,
        held_arrays,
        misused_imports,
        class_components,
        patches_intrinsics,
        outside_let_goes,
        keyed_stores,
        untraced_stores,
        rewrites_object,
        child_cloners,
        builder_import_references,
        first_that_works_uses,
        builder_proof,
    } = enriched;

    FileFacts {
        directive_prologue,
        chains,
        statics: statics_fx
            .into_iter()
            .chain(unsettled_fx.into_iter().filter_map(|(name, unsettled)| Some((name, unsettled.held?))))
            .map(|(name, mut value)| {
                eval::strip_unevaluated(&mut value);
                (name, value)
            })
            .collect(),
        usage,
        usage_enriched: Some(usage_enriched),
        fluent_usage,
        declared_hints,
        builder_import_references,
        first_that_works_uses,
        synthesized_components: BTreeSet::new(),
        builder_proof,
        pure_builder_edits: Vec::new(),
        member_parent_extensions,
        member_rooted_chains: walked.member_rooted,
        default_export_chain: walked
            .default_export
            .map(|start| default_export_chain(program, source, start)),
        unwalked_chains: walked
            .unwalked
            .into_iter()
            .map(|chain| {
                let (line, _) = line_column(source, chain.start);
                UnwalkedChainSite { chain, line }
            })
            .collect(),
        staged_builders: walked.staged_builders,
        transforms,
        captured_transform_bindings,
        confined_components,
        value_escapes,
        terminal_escapes,
        deferred_escapes,
        spread_wrappers,
        ordinary_components,
        react_wrappers,
        import_aliases,
        prop_tags,
        name_uses,
        namespace_member_uses,
        direct_eval,
        lazy_targets,
        opaque_calls,
        element_consts,
        opaque_tags,
        held_arrays,
        misused_imports,
        class_components,
        patches_intrinsics,
        outside_let_goes,
        keyed_stores,
        untraced_stores,
        rewrites_object,
        call_built: call_built(ast.program()),
        child_cloners,
        unbound_create_system_calls: unbound_create_system_calls(ast),
        builder_references: builder_references(ast),
        ..structural
    }
}
