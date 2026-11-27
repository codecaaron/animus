//! Per-file fact extraction: chain discovery, stage evaluation and statics
//! over one stored AST, producing owned facts and adding no parse.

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
    /// Dotted key path within the stage object.
    pub key: String,
    /// User-authored function source text, copied from the input file.
    pub source: String,
    /// Where the authored function starts in its file: an inline callback's
    /// definition is keyed by it, so a callback JS replaces (a repeated prop
    /// or `transform` key, a later `.props()`) is its own definition.
    #[serde(skip)]
    pub start: u32,
    /// The callback the prop binds, with its declaring component; `None`
    /// until an inline callback is keyed to its component.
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
    /// Evaluated stage object (raw, pre-theme-resolution).
    pub value: Option<Value>,
    /// Second argument (compound styles object), when present.
    pub second_value: Option<Value>,
    pub skipped: Vec<(String, String)>,
    pub captured: Vec<CapturedTransformFact>,
    /// Whole-object evaluation bail for this stage, if any.
    pub eval_error: Option<String>,
    /// The identifier a `.variant(IDENT)` stage passed as its whole config.
    #[serde(skip)]
    pub config_identifier: Option<String>,
    /// `.props()` custom props whose `transform` callback extraction lost:
    /// `(prop, reason)`, from the evaluator's skips or a const config.
    #[serde(skip)]
    pub dropped_transforms: Vec<(String, String)>,
    /// `.props()` custom props whose whole config the evaluator skipped,
    /// directly (also present in `skipped`) or in a const config.
    #[serde(skip)]
    pub dropped_configs: Vec<(String, String)>,
    /// Where each skip in `skipped` the evaluator located sits, and its
    /// text as written.
    #[serde(skip)]
    pub skipped_sources: Vec<SkippedSource>,
    /// Each key of the stage's object literals whose block the theme
    /// resolver may drop, as written.
    #[serde(skip)]
    pub block_keys: Vec<KeySource>,
    /// The keys leading to each key in `skipped`, outermost first, ending
    /// with it: where `value` holds no static value for an authored one.
    #[serde(skip)]
    pub skipped_at: Vec<Vec<String>>,
}

/// A skipped value's start offset and source text, keyed by its skip.
#[derive(Debug, Clone)]
pub struct SkippedSource {
    pub key: String,
    pub reason: String,
    pub start: u32,
    pub text: String,
}

/// A property key's start offset, its whole property as written, and the
/// keys of the objects that hold it, outermost first.
#[derive(Debug, Clone)]
pub struct KeySource {
    pub key: String,
    pub start: u32,
    pub text: String,
    pub path: Vec<String>,
}

impl KeySource {
    /// `prop`, when the theme resolver may drop its block: an unsupported
    /// at-rule, or a selector or at-rule key, raw or an alias, whose value is
    /// not an object literal.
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

/// Every property of the object literals each named top-level `const`
/// builds, keyed by the declaration's binding, as written: where the global
/// blocks those declarations declare are located. A name an `export { local
/// as name }` gives a declaration finds it by its local binding; a value
/// `export { a as name } from` gives is another module's `a`, never a local.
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
    /// Records the keys of `obj`, and of the blocks it nests, whose block the
    /// theme resolver may drop (`KeySource::block_key`). An unsupported
    /// at-rule's own block is not read.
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

    /// Records a skip, with its source when the evaluator located it.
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
        self.skipped.push((skip.key, skip.reason));
    }

    /// Records each value evaluation left unsettled in `value`, taking it out.
    fn record_unevaluated(&mut self, value: &mut StaticValue) {
        for (path, unevaluated) in eval::take_unevaluated_segments(value) {
            self.skipped.push((path.join("."), unevaluated.clause));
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
    /// Any stage evaluation error drops the whole component from the
    /// manifest; this holds the first such error.
    pub fatal_error: Option<String>,
    /// The site of each unread module's opening behind a read the chain's
    /// evaluation was refused: what its dropped stages and skipped values
    /// lost to (`report_unread_openings`).
    #[serde(skip)]
    pub opened_by: BTreeSet<String>,
}

/// Directive-prologue boundary owned by the parser: OXC applies lexical
/// grammar and ASI, so emission must not re-infer it from bytes.
#[derive(Debug, Clone)]
pub struct DirectivePrologueFact {
    /// Byte offset just past the last directive's same-line trailing trivia.
    pub end: u32,
    /// True when any directive's raw text is exactly `use client`.
    pub has_use_client: bool,
    /// OXC-confirmed directive spans and comment-delimiter spans whose
    /// removal would invalidate this prologue fact.
    protected_ranges: Vec<(u32, u32)>,
}

impl DirectivePrologueFact {
    /// Remap this boundary across an import strip. Returns false when a
    /// removal destroys directive/comment structure or exceeds the source.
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

/// Extend a directive statement through comments attached to its line. OXC
/// supplies the boundary; this only retains trailing lexical trivia.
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
    /// Same-file static const values (feeds identifier resolution).
    #[serde(serialize_with = "serialize_statics")]
    pub statics: BTreeMap<String, StaticValue>,
    /// Raw JSX/createElement usage facts, component-agnostic; cross-file
    /// filtering happens later.
    pub usage: Vec<UsageFact>,
    /// Usage facts enriched with same-file and imported statics, which the
    /// analysis reads (`usage_for_analysis`); `usage` above stays the raw
    /// syntax classification. The manifest carries them as `proven`
    /// (`serialize_proven`).
    #[serde(rename = "proven", serialize_with = "crate::usage_facts::serialize_proven", skip_serializing_if = "Option::is_none")]
    pub(crate) usage_enriched: Option<Vec<UsageFact>>,
    /// Effect UI fluent call-chain usage facts (`Heading(h).size('lg')…`),
    /// read only when fluent-call mode is enabled so React manifests stay
    /// byte-identical.
    #[serde(skip)]
    pub(crate) fluent_usage: Vec<UsageFact>,
    /// Each attribute whose value is a parameter a literal-union type
    /// annotation declares: what would close its slot were annotations
    /// trusted, which slot provenance names and nothing else reads.
    #[serde(skip)]
    pub(crate) declared_hints: Vec<crate::usage_facts::DeclaredHint>,
    /// The identity of every binding and reference, from the semantic build
    /// the enriched usage reads.
    #[serde(skip)]
    pub bindings: Arc<crate::identity::BindingTable>,
    /// The module's runtime imports and exports, for linking.
    #[serde(skip)]
    pub module_record: Arc<crate::link::OwnedModuleRecord>,
    /// compose() families found in this file.
    pub compose: Vec<ComposeFamilyInfo>,
    /// composeKit() headless slot families found in this file.
    #[serde(skip)]
    pub kit_families: Vec<KitFamilyInfo>,
    /// Sources of `export * from '…'`.
    #[serde(skip)]
    pub star_exports: Vec<String>,
    /// Each module namespace exported by name, `export * as name from '…'`
    /// or an exported namespace import: name → source.
    #[serde(skip)]
    pub(crate) namespace_exports: BTreeMap<String, String>,
    /// The identifier `export default X;` names.
    #[serde(skip)]
    pub default_export_binding: Option<String>,
    /// The value references of each builder import the transform may strip
    /// (`animus`, `compose`, `composeWithContext`): it keeps an import while
    /// any reference lies outside the spans it replaces.
    #[serde(skip)]
    pub builder_import_references: Vec<crate::usage_facts::BuilderImportReferences>,
    /// The span of each use of `@animus-ui/react`'s `firstThatWorks` whose
    /// value a call site may write (`first_that_works_uses`): one inside a
    /// JSX value is read only by the runtime, which applies the preferred
    /// member alone.
    #[serde(skip)]
    pub first_that_works_uses: BTreeSet<(u32, u32)>,
    /// The components the host's adapter writes into this file that its
    /// original never declares, by name: MDX's usage source renders the
    /// document's content in such a wrapper. They render only what the file
    /// shows, so their tags leave usage identity as it is.
    #[serde(skip)]
    pub synthesized_components: BTreeSet<String>,
    /// The module's builder proof before its imports are resolved
    /// (`pure_builders::prove`); the analysis settles it into
    /// `pure_builder_edits`.
    #[serde(skip)]
    pub(crate) builder_proof: Option<crate::pure_builders::BuilderProof>,
    /// The edits that mark each proven Animus builder chain
    /// `/* @__PURE__ */` (`pure_builders::resolve`), so a bundler drops a
    /// system no runtime code reads.
    #[serde(skip)]
    pub pure_builder_edits: Vec<(u32, u32, String)>,
    /// Top-level `const X = Y;` bare-identifier aliases, assertion-peeled
    /// and `const` only.
    #[serde(skip)]
    pub aliases: BTreeMap<String, String>,
    /// Top-level `const X = Object.assign(Y, …)` declarations: X → Y. Usage
    /// identity does not follow them.
    #[serde(skip)]
    pub assigned_aliases: BTreeMap<String, String>,
    /// Byte offset of each `assigned_aliases` declaration.
    #[serde(skip)]
    pub(crate) assigned_alias_offsets: BTreeMap<String, u32>,
    /// Top-level `const X = Object.assign(T, …)` facades whose target `T` is
    /// a binding or a member path of one (`Root`, `Fam.Root`): X → T. X is
    /// T itself, with the sources' members written onto it.
    #[serde(skip)]
    pub(crate) assigned_targets: BTreeMap<String, String>,
    /// Byte range of each `assigned_targets` call: usage follows its target
    /// through the `const` it initializes.
    #[serde(skip)]
    pub(crate) assigned_target_calls: BTreeSet<(u32, u32)>,
    /// Top-level function components that spread their props into a tag,
    /// and those a top-level object literal holds, as `X.key`.
    #[serde(skip)]
    pub props_forwarding: BTreeMap<String, crate::usage_facts::PropsForwarding>,
    /// Top-level `const` declarations → the identifier their initializer is
    /// built from (`const ds = bundle.seal()` → `bundle`), assertion-peeled.
    #[serde(skip)]
    pub declaration_roots: BTreeMap<String, String>,
    /// The properties of each top-level declaration that declares a
    /// registered global block, by its binding (`declaration_keys`), which
    /// the engine fills for the module a block names as its source.
    #[serde(skip)]
    pub global_keys: BTreeMap<String, Vec<KeySource>>,
    /// Top-level `const X = { key: Ident }` objects: static key → identifier,
    /// only for keys no later spread, computed key, other property, or
    /// top-level statement write in this file (`X.key =`, `X[k] =`,
    /// `Object.assign(X, …)`) can replace.
    #[serde(skip)]
    pub object_members: BTreeMap<String, BTreeMap<String, String>>,
    /// Top-level `const` objects built from a literal or a fresh
    /// `Object.assign({}, …)` that copy or name another binding: how each
    /// writes its members, in source order.
    #[serde(skip)]
    pub(crate) facades: BTreeMap<String, Vec<FacadeEntry>>,
    /// Module-scope bindings that may hold an object, each with its first
    /// use that may change the object's members later or hand it to code the
    /// analysis does not follow. Keyed by name, or `ns.name` for a member of
    /// a namespace import.
    #[serde(skip)]
    pub(crate) unsafe_object_uses: BTreeMap<String, crate::usage_facts::ObjectUse>,
    /// Module-scope bindings whose `extend` member is called as a method,
    /// each with every such call, kept apart from `unsafe_object_uses`: a
    /// call that heads an extension the engine extracts is replaced with it
    /// by the transform, so nothing of it runs (`changing_uses`). Any other
    /// call survives and runs whatever `extend` the object holds.
    #[serde(skip)]
    pub(crate) extend_calls: BTreeMap<String, Vec<crate::usage_facts::ObjectUse>>,
    /// Module-scope bindings with a member called as a method, other than
    /// `extend`, each with every such call, kept apart from
    /// `unsafe_object_uses`: a call of a member that cannot run with the
    /// object as `this` hands the object nowhere (`changing_uses`).
    #[serde(skip)]
    pub(crate) method_calls: BTreeMap<String, Vec<crate::usage_facts::MethodCall>>,
    /// Each object binding the module passes whole to a module-scope
    /// function nothing writes, which the engine judges once every module's
    /// parameter readings are known: a hand-off to a parameter that does
    /// more than read joins `unsafe_object_uses` and `written_bindings`.
    #[serde(skip)]
    pub(crate) object_handoffs: Vec<crate::usage_facts::Handoff>,
    /// The bindings of `unsafe_object_uses` that are not namespaces, each
    /// with its first use that may write into the object: a member set or
    /// deleted, or the object handed on whole. Calling it, or a member of it
    /// as a method, writes nothing.
    #[serde(skip)]
    pub(crate) written_bindings: BTreeMap<String, crate::usage_facts::ObjectUse>,
    /// Every member of an import, namespace import or module-scope `const`
    /// whose value some use may write through, each with its first such
    /// use: one `written_namespaces` would record for a namespace, and a
    /// member a destructuring binds; a member a key names at runtime, or the
    /// object used whole, as `None`. Unlike `written_namespaces`, which keeps
    /// one use per namespace, it tells each member written apart.
    #[serde(skip)]
    pub(crate) written_member_uses: Vec<crate::usage_facts::WrittenMember>,
    /// Each use that hands a binding, or a member of one, to an
    /// `.asComponent()` terminal of the module's chains, with the write it
    /// is unless the call is Animus's: kept out of `written_bindings` and
    /// `written_member_uses` until the analysis knows which chains it
    /// replaces. `written_namespaces` records it as any other use.
    #[serde(skip)]
    pub(crate) wrapped_uses: Vec<crate::usage_facts::WrappedUse>,
    /// Each namespace import some use may write through, with the first
    /// such use and what it names: a member written or deleted, a member's
    /// value (`ui.Fam`, `icons[name]`) handed on, exported, or bound to a
    /// `const` that is then written or handed on, or the namespace used
    /// whole. Reading, storing, rendering or calling a member writes nothing.
    #[serde(skip)]
    pub(crate) written_namespaces: crate::usage_facts::WrittenNamespaces,
    /// How each of the module's functions treats an object passed to it.
    #[serde(skip)]
    pub(crate) param_readings: crate::usage_facts::ParamReadings,
    /// See `usage_facts::bounded_returns`.
    #[serde(skip)]
    pub(crate) bounded_returns: std::sync::Arc<BTreeSet<String>>,
    /// How the module runs code from a string (`reads eval`), which can
    /// load any module and change what it exports.
    #[serde(skip)]
    pub(crate) dynamic_code: Option<&'static str>,
    /// See `StringCode::trusts_promise`.
    #[serde(skip)]
    pub(crate) trusts_promise: bool,
    /// See `StringCode::replaces_promise`.
    #[serde(skip)]
    pub(crate) replaces_promise: bool,
    /// See `StringCode::global_let_goes`.
    #[serde(skip)]
    pub(crate) global_let_goes: Vec<String>,
    /// How the module lets a loader escape (`reads module.require`), which
    /// can load any module and change what it exports.
    #[serde(skip)]
    pub(crate) loader_escape: Option<&'static str>,
    /// Extensions of an `Object.member` parent, which are never chains.
    #[serde(skip)]
    pub member_parent_extensions: Vec<chain_walk::MemberParentExtension>,
    /// Chains rooted in an `Object.member` path, which are never chains.
    #[serde(skip)]
    pub member_rooted_chains: Vec<chain_walk::MemberRootedChain>,
    /// Chains written as top-level object-literal properties.
    #[serde(skip)]
    pub object_member_chains: Vec<chain_walk::ObjectMemberChain>,
    /// Namespace imports (`import * as ns from 'x'`): local → specifier.
    #[serde(skip)]
    pub namespace_imports: BTreeMap<String, String>,
    /// The same imports with their declarations, `imported` being `*`.
    #[serde(skip)]
    pub(crate) namespace_import_facts: Vec<ImportFact>,
    /// A terminal chain bound by `export default`, which is never a chain.
    #[serde(skip)]
    pub default_export_chain: Option<DefaultExportChain>,
    /// Chain-shaped calls on an identifier that no walked chain contains.
    #[serde(skip)]
    pub(crate) unwalked_chains: Vec<UnwalkedChainSite>,
    /// Top-level builders chains here continue, in declaration order.
    #[serde(skip)]
    pub(crate) staged_builders: Vec<chain_walk::StagedBuilder>,
    /// Named-import specifiers (alias augmentation inputs).
    pub imports: Vec<ImportFact>,
    /// Each local's first import in `imports`, indexed on the first lookup
    /// (`import_of`).
    #[serde(skip)]
    import_index: std::cell::OnceCell<rustc_hash::FxHashMap<String, usize>>,
    /// Named-export facts (re-export following for provenance/statics).
    pub exports: Vec<crate::usage_facts::ExportFact>,
    /// Bindings of extracted components whose every use is a JSX element of
    /// this module (see `confined_component_bindings`).
    #[serde(skip)]
    pub(crate) confined_components: BTreeSet<String>,
    /// Module-scope names (or dotted member paths) of possible components
    /// with a value reference usage tracking does not follow: passed to a
    /// call, a prop, an object or an array, or default-exported.
    #[serde(skip)]
    pub(crate) value_escapes: BTreeSet<String>,
    /// The `value_escapes` whose every reference is an extracted
    /// `.asComponent()` terminal's target: the terminal renders it with its
    /// sites' props, and hands the binding to nothing that may write it.
    #[serde(skip)]
    pub(crate) terminal_escapes: BTreeSet<String>,
    /// The `value_escapes` whose every escaping reference has a proof the
    /// engine may find that it hands nothing over (a read a facade literal
    /// holds, a hand-off to a function that only replaces the component's
    /// render with one that renders the same props), with those proofs: the
    /// engine drops an escape only where it finds each.
    #[serde(skip)]
    pub(crate) deferred_escapes: BTreeMap<String, BTreeSet<crate::usage_facts::Deferral>>,
    /// Module-scope function components whose renders stand in for the
    /// components they spread their props into.
    #[serde(skip)]
    pub(crate) spread_wrappers: BTreeMap<String, crate::usage_facts::SpreadWrapper>,
    /// Modules this file loads at runtime (`import()`, `require()`, wrapped
    /// or not, a context or a glob): their exports render where usage cannot
    /// follow.
    #[serde(skip)]
    pub(crate) module_loads: Vec<crate::loads::ModuleLoad>,
    /// Each `import` and `export … from` declaration the compiler keeps,
    /// bindings or not: the module it names runs when this one loads.
    #[serde(skip)]
    pub(crate) runtime_imports: Vec<crate::loads::ModuleLoad>,
    /// The specifiers of this file's bindingless runtime imports
    /// (`import './x'`): the host loads each for its effects, so each is
    /// probed (spec §2.2 A8).
    #[serde(skip)]
    pub(crate) bindingless_imports: Vec<String>,
    /// Top-level functions and classes, and `const` bindings of a function or
    /// class expression, or of React's `forwardRef` or `memo` of one, that
    /// nothing in the file writes: a tag that names one renders an ordinary
    /// component, not an Animus one. React renders a wrapper's `render`
    /// (`forwardRef`) or `type` (`memo`), which holds its callback only
    /// while nothing changes the wrapper.
    #[serde(skip)]
    pub(crate) ordinary_components: BTreeSet<String>,
    /// The `ordinary_components` React's `forwardRef` or `memo` builds, each
    /// with the name of a callback the module names, and the `const` aliases
    /// among them, each with the component it names: an object whose
    /// `render` or `type` React calls, or that one, so a write through one
    /// or a hand-on of one may change what it renders, and it renders what
    /// the named component does.
    #[serde(skip)]
    pub(crate) react_wrappers: BTreeMap<String, Option<String>>,
    /// Top-level `const` aliases of an import (`const Fields = SettingsGrid`)
    /// that nothing in the file writes, and that the file neither writes
    /// through nor hands on, each with the import it names: the alias is the
    /// component the import names, as a re-export of it is.
    #[serde(skip)]
    pub(crate) import_aliases: BTreeMap<String, String>,
    /// Top-level `const` bindings React's `createContext` builds: a tag
    /// naming one's `Provider` renders its children in place.
    #[serde(skip)]
    pub(crate) context_consts: BTreeSet<String>,
    /// Tags whose type a top-level function's own prop chooses at runtime.
    #[serde(skip)]
    pub(crate) prop_tags: Vec<crate::usage_facts::PropTag>,
    /// How the module uses each module-scope name it declares or imports.
    #[serde(skip)]
    pub(crate) name_uses: BTreeMap<String, crate::usage_facts::NameUses>,
    /// Each top-level `const` React's `lazy` binds to a literal import:
    /// the component it renders (`usage_facts::lazy_targets`).
    #[serde(skip)]
    pub(crate) lazy_targets: BTreeMap<String, crate::usage_facts::LazyTarget>,
    /// How the module uses each member of a namespace import (`ns.X`).
    #[serde(skip)]
    pub(crate) namespace_member_uses: BTreeMap<String, crate::usage_facts::NameUses>,
    /// The module calls `eval` directly, which can read any of its bindings
    /// by name.
    #[serde(skip)]
    pub(crate) direct_eval: bool,
    /// Calls that may hand an element or a parameter to code outside React.
    #[serde(skip)]
    pub(crate) opaque_calls: Vec<crate::usage_facts::OpaqueCall>,
    /// Top-level `const`s that hold elements, by binding.
    #[serde(skip)]
    pub(crate) element_consts: BTreeMap<String, crate::usage_facts::ElementConst>,
    /// Component elements that hand their children and props to their
    /// receiver.
    #[serde(skip)]
    pub(crate) opaque_tags: Vec<crate::usage_facts::OpaqueTag>,
    /// Exported top-level `const` array literals every reference here reads
    /// in place: their read methods are the built-in ones, unless a module
    /// that imports one uses it otherwise (`misused_imports`), or reaches
    /// its module through a namespace or a load, directly or through
    /// re-exports.
    #[serde(skip)]
    pub(crate) held_arrays: BTreeSet<String>,
    /// Imports this module uses other than by reading an array in place:
    /// an array one of them names is not held.
    #[serde(skip)]
    pub(crate) misused_imports: BTreeSet<String>,
    /// The classes the module declares at its top: a ref to an element of
    /// one reads the instance, its props included.
    #[serde(skip)]
    pub(crate) class_components: BTreeSet<String>,
    /// Whether the module writes a member of a built-in's prototype, or
    /// hands the prototype on: no built-in method is then proven anywhere,
    /// so usage is unproven, as for a direct `eval`.
    #[serde(skip)]
    pub(crate) patches_intrinsics: Option<crate::usage_facts::IntrinsicPatch>,
    /// Trusted globals let go to calls rooted at an import, with its
    /// specifier: each leaves no usage proven where the import reaches code
    /// the analysis reads, and is harmless where it does not, since code
    /// outside can read the global itself.
    #[serde(skip)]
    pub(crate) outside_let_goes: Vec<(u32, String)>,
    /// Stores by a static key into objects that may be a prototype every
    /// props object inherits (`({}).constructor.prototype.p = 12`, `o.p = 12`
    /// into a parameter), with the key: each leaves no usage proven where a
    /// render reads that key by name.
    #[serde(skip)]
    pub(crate) keyed_stores: Vec<(u32, String)>,
    /// Stores by a static key into a binding whose value the analysis does
    /// not follow (a parameter, a call result, an import), with the key:
    /// each leaves no usage proven where it names a variant or a state.
    #[serde(skip)]
    pub(crate) untraced_stores: Vec<(u32, String)>,
    /// The module writes into the global `Object` or lets it go as a value,
    /// so `Object.assign` may not be the built-in: no family built through
    /// it is followed anywhere.
    #[serde(skip)]
    pub(crate) rewrites_object: bool,
    /// Each top-level `const` whose initializer is a call, with the call
    /// written short (`Object.assign(RecordTable, compose(…))`): a member
    /// tag extraction cannot follow names the call that builds its object.
    #[serde(skip)]
    pub(crate) call_built: BTreeMap<String, String>,
    /// The top-level components that clone their own `children` input in
    /// place with `renderAsChild(children, …)`, whose config no usage lists,
    /// with nothing but what their callers wrote, never `asChild`, each
    /// with whether only its caller's `asChild` runs the clone: a site
    /// whose clone runs renders its child as it writes it only where it
    /// writes nothing else.
    #[serde(skip)]
    pub(crate) child_cloners: BTreeMap<String, bool>,
    /// Extracted createTransform() declarations: serialized with the facts
    /// for probes, and the source of their bail diagnostics. They are never
    /// registered with the evaluator.
    pub transforms: Vec<crate::transforms::ExtractedTransform>,
    /// `(file, binding)` of the `createTransform` declarations that
    /// supported `.props()` references here deliver in place, in this or an
    /// imported module; their isolated-evaluation bails do not apply.
    #[serde(skip)]
    pub(crate) captured_transform_bindings: BTreeSet<(String, String)>,
    pub parse_diagnostics: Vec<String>,
    /// 1-based `[line, column]` of each `createSystem(…)` call no binding
    /// resolves: a system file's root that can only fail where it loads.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub unbound_create_system_calls: Vec<(usize, usize)>,
    /// In MDX's TSX view, every reference to the Animus builder: MDX is
    /// analyzed for the components it renders, and declares no styles.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub builder_references: Vec<crate::usage_facts::BuilderReference>,
    /// The parser stopped at an unrecoverable error and yielded no chains,
    /// imports or exports: these facts describe nothing of the file.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub parse_panicked: bool,
}

#[derive(Debug, Clone)]
pub struct DefaultExportChain {
    /// The chain's root identifier, when it has one.
    pub root: Option<String>,
    /// 1-based source position of the chain expression.
    pub line: usize,
    pub column: usize,
}

#[derive(Debug, Clone)]
pub struct UnwalkedChainSite {
    pub chain: chain_walk::UnwalkedChain,
    /// 1-based line of the call.
    pub line: usize,
}

/// 1-based `[line, column]` of each `createSystem(…)` call no binding
/// resolves.
fn unbound_create_system_calls(ast: &OwnedAst) -> Vec<(usize, usize)> {
    crate::usage_facts::unbound_create_system_calls(ast.program())
        .into_iter()
        .map(|span| line_column(ast.source(), span.start))
        .collect()
}

/// Each top-level `const` a call initializes, with the call written short:
/// its callee as written, an identifier argument by name, a call argument
/// by its callee, any other argument as `…`. A context `createContext`
/// builds holds no Animus component, so it is left out.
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

/// In MDX's TSX view, each reference to the Animus builder: only MDX is
/// read for usage alone; elsewhere the builder is the point.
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

/// What a module says of itself before any static value is evaluated, the
/// part of `FileFacts` source ingestion and package discovery read: its
/// imports and exports, its parse's outcome and its chains. It serializes
/// as that subset of the `FileFacts` wire.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleFacts {
    pub path: String,
    pub chains: Vec<ModuleChain>,
    pub imports: Vec<ImportFact>,
    pub namespace_imports: Vec<ImportFact>,
    /// Each specifier the module loads at run time, written literally: an
    /// import of any form, a re-export, an `import()` or a load call.
    pub loads: Vec<String>,
    /// The module makes a load whose specifier is computed, so it may load
    /// any module.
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

/// A chain's descriptor and, for an extractable `.asClass()` chain only,
/// its `fatalError`: whether it is a resolver depends on evaluating it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleChain {
    pub descriptor: ChainDescriptor,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fatal_error: Option<Option<String>>,
}

/// A module's `ModuleFacts`. A module with an extractable `.asClass()`
/// chain is read in full, for that chain's evaluation.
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

/// The specifiers `program` loads at run time, written literally, and whether
/// it makes a load whose specifier is computed.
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

/// A module's chains in source order: the walked chains and each extension
/// of a namespace import's member (`Parts.Base.extend()`), a chain whose
/// parent the analysis resolves through the namespace. The other
/// member-parent extensions come back apart.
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

/// Where each line of a source starts, for a scan that asks the line of
/// many offsets: each lookup is a binary search, not a count from the
/// start of the file.
pub(crate) struct LineStarts(Vec<usize>);

impl LineStarts {
    pub(crate) fn of(source: &str) -> Self {
        Self(std::iter::once(0).chain(source.match_indices('\n').map(|(at, _)| at + 1)).collect())
    }

    /// The 1-based line a byte offset is on.
    pub(crate) fn line(&self, offset: usize) -> usize {
        self.0.partition_point(|&start| start <= offset)
    }

    /// The 1-based line and column, counted in characters, of a byte
    /// offset into `source`, the text these are the line starts of; none at
    /// an offset inside a character.
    pub(crate) fn line_column(&self, source: &str, offset: usize) -> Option<(usize, usize)> {
        let offset = offset.min(source.len());
        let line = self.line(offset);
        let column = source.get(self.0[line - 1]..offset)?.chars().count() + 1;
        Some((line, column))
    }
}

/// The engine's sources, each with its line starts, found when a file is
/// first asked about.
pub(crate) struct SourceLines<'s> {
    sources: &'s BTreeMap<String, String>,
    starts: rustc_hash::FxHashMap<&'s str, LineStarts>,
}

impl<'s> SourceLines<'s> {
    pub(crate) fn new(sources: &'s BTreeMap<String, String>) -> Self {
        Self { sources, starts: rustc_hash::FxHashMap::default() }
    }

    /// `file`'s source and line starts, where the analysis holds it.
    pub(crate) fn of(&mut self, file: &str) -> Option<(&'s str, &LineStarts)> {
        let (file, source) = self.sources.get_key_value(file)?;
        Some((source, self.starts.entry(file).or_insert_with(|| LineStarts::of(source))))
    }
}

/// 1-based line and column of a byte offset.
pub(crate) fn line_column(source: &str, offset: u32) -> (usize, usize) {
    let before = &source[..(offset as usize).min(source.len())];
    let line = before.matches('\n').count() + 1;
    let column = before.rsplit('\n').next().map_or(0, |l| l.chars().count()) + 1;
    (line, column)
}

/// The most imports `FileFacts::import_of` scans rather than indexes.
const SCANNED_IMPORTS: usize = 32;

impl FileFacts {
    /// The import that binds `local`: the first in `imports`, as a scan
    /// finds it. A module may import thousands of names, and the analysis
    /// asks after them by name; the imports never change once collected.
    pub(crate) fn import_of(&self, local: &str) -> Option<&ImportFact> {
        // A short list costs less to scan than to index.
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

    /// The uses of `path`, this module, that may change a module-scope
    /// object or hand it outside the analysis: `unsafe_object_uses`, each
    /// binding's first `.extend()` call that heads no extension chain among
    /// `evaluated`, which the transform replaces, and its first method call
    /// `settled` does not name, by binding and member, as one of a member
    /// that cannot run with the object as `this`.
    pub(crate) fn changing_uses<'a>(
        &'a self,
        path: &'a str,
        evaluated: &'a rustc_hash::FxHashSet<String>,
        settled: &'a dyn Fn(&str, &str) -> bool,
    ) -> impl Iterator<Item = (&'a String, &'a crate::usage_facts::ObjectUse)> + 'a {
        // An extension chain starts at its parent's name, where the call is.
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

/// Collect every ObjectExpression in the program keyed by its span —
/// the lookup table for stage-argument evaluation. Read-only descent.
fn index_objects<'a, 'b>(
    expr: &'b Expression<'a>,
    index: &mut BTreeMap<(u32, u32), &'b ObjectExpression<'a>>,
) {
    // Erased type wrappers index their operand, so span lookups resolve to
    // the inner object.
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

/// Identifier spans → names, so `.styles(BASE)` can resolve BASE from
/// same-file statics.
fn index_identifiers<'a>(expr: &Expression<'a>, index: &mut BTreeMap<(u32, u32), String>) {
    // Erased type wrappers: `styles(s as const)` resolves the same identifier
    // as `styles(s)`.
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
            // A static member path, as a stage argument names a member of a
            // static object: `styles(presets.pixel)`.
            if let Some(path) = member_path(expr) {
                index.insert((member.span.start, member.span.end), path);
            }
            index_identifiers(&member.object, index);
        }
        _ => {}
    }
}


/// The identifier an expression is built from, through calls, static
/// members and assertions: `createSystem().build()` → `createSystem`.
fn expression_root(expr: &Expression<'_>) -> Option<String> {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(id) => Some(id.name.to_string()),
        Expression::CallExpression(call) => expression_root(&call.callee),
        Expression::StaticMemberExpression(member) => expression_root(&member.object),
        _ => None,
    }
}

/// Statics as JSON, data only: no binding, member or item is the `asset`
/// function or a node evaluation could not settle.
fn serialize_statics<S: serde::Serializer>(
    statics: &BTreeMap<String, StaticValue>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    serializer.collect_map(statics.iter().filter_map(|(name, value)| Some((name, serialized(value)?))))
}

/// A static value as serialized facts carry it; `None` for the `asset`
/// function or an unevaluated node, which no JSON value stands for.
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

/// One member write of a facade object, in source order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum FacadeEntry {
    /// `...Y`, or `Y` as an `Object.assign` source: Y's own members, as they
    /// are when the object is built.
    Copy(String),
    /// `key: Y`, `key: Y.member` or shorthand `key`.
    Member {
        key: String,
        binding: String,
        member: Option<String>,
    },
    /// `key` set to a value no binding names: a literal or a call.
    Other(String),
    /// A later top-level `X.key = …`, on `line`: the member holds whatever
    /// it sets.
    Written { key: String, line: usize },
    /// A method, accessor or function value, by key when it has a static
    /// one: it runs with the object as `this` and can change its members.
    Code(Option<String>),
    /// A write that may set any member: a spread of an expression, a
    /// computed key, a `__proto__` key, a later `X[k] = …` or
    /// `Object.assign(X, …)`.
    Unknown,
}

/// `__proto__: …` sets the prototype, which can supply any member; the
/// shorthand `{ __proto__ }` and a computed key define an own member.
fn sets_prototype(p: &oxc::ast::ast::ObjectProperty<'_>) -> bool {
    !p.computed && !p.shorthand && p.key.static_name().is_some_and(|name| name == "__proto__")
}

/// The member writes of `const X = { … }` or `const X = Object.assign({ … },
/// …)`, or `None` for any other initializer. `Object.assign` sets each member
/// on its target, so a target with accessors or a prototype key lets any
/// copied member go elsewhere.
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
            // A component target, `Object.assign(Root, …)`, holds only what
            // the sources write; its own members are not followed.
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

/// The member writes of one object literal, in source order.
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

/// A binding, or a static member path of one, as written: `Root`,
/// `Fam.Root`.
fn member_path(expression: &Expression<'_>) -> Option<String> {
    match crate::chain_walk::unwrap_type_assertions(expression) {
        Expression::Identifier(id) => Some(id.name.to_string()),
        Expression::StaticMemberExpression(member) => {
            Some(format!("{}.{}", member_path(&member.object)?, member.property.name))
        }
        _ => None,
    }
}

/// `T` in `Object.assign(T, …)` when it is a binding or a member path of one,
/// with the call's byte range.
fn assigned_target(init: &Expression<'_>) -> Option<(String, (u32, u32))> {
    let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(init) else {
        return None;
    };
    if !is_object_assign(&call.callee) {
        return None;
    }
    Some((member_path(call.arguments.first()?.as_expression()?)?, (call.span.start, call.span.end)))
}

/// `Y` in `Object.assign(Y, …)`.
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

/// The builder chains written as object literal members, `{ Key: ds….asElement(…) }`,
/// which extraction reports instead of silently skipping.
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

/// What a module's own source says of the objects the member tables follow
/// (its facades, aliases, compose families and contexts) and of the uses
/// that may change them: read from its parse and semantic build alone, so
/// the relation of what may change can be built before any static value is
/// evaluated.
pub(crate) struct ObjectFacts {
    props_forwarding: BTreeMap<String, crate::usage_facts::PropsForwarding>,
    const_initializers: ConstInitializerFacts,
    compose: Vec<ComposeFamilyInfo>,
    kit_families: Vec<KitFamilyInfo>,
    uses: crate::usage_facts::ObjectUses,
}

/// `program`'s object facts, through its one semantic build.
pub(crate) fn object_facts(program: &Program<'_>, lowered: &crate::link::Lowered) -> ObjectFacts {
    let scoping = &lowered.scoping;
    let props_forwarding = crate::usage_facts::collect_props_forwarding(program, scoping);
    let const_initializers = collect_const_initializers(program, &props_forwarding);
    let compose = scan_compose_calls(program, scoping);
    let kit_families = scan_kit_calls(program, scoping);
    // The module's own bindings that can hold a family or facade, flagged
    // when a facade, whose top-level member writes its entries record.
    let object_consts: BTreeMap<&str, bool> = const_initializers
        .aliases
        .keys()
        .map(|name| (name.as_str(), false))
        .chain(compose.iter().filter_map(|family| Some((family.family_binding.as_deref()?, false))))
        .chain(kit_families.iter().filter_map(|family| Some((family.family_binding.as_deref()?, false))))
        .chain(const_initializers.facades.keys().map(|name| (name.as_str(), true)))
        .collect();
    // Assigned facades' targets (`Root`, `Fam.Root`): a write to one after
    // the facade is built changes the facade too.
    let assigned_targets: BTreeSet<&str> = const_initializers.targets.values().map(String::as_str).collect();
    // The components the module's `.asComponent()` terminals take.
    let wrapped = chain_walk::wrapped_components(program);
    let uses = crate::usage_facts::object_uses(program, scoping, &object_consts, &assigned_targets, wrapped, &lowered.identity_records, lowered.direct_eval);
    ObjectFacts { props_forwarding, const_initializers, compose, kit_families, uses }
}

/// The facts a module's parse and semantic build give alone, before any
/// static value is evaluated: its binding table and record, imports,
/// exports and loads, and the object facts the member tables follow. Fact
/// extraction completes them; until then every other field is empty, and
/// only the member tables' change relation may read them.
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
    // `export default X` of a module binding X names X.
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

/// Top-level `const` initializer facts: bare-identifier aliases, each
/// declaration's root identifier, and object literals' identifier members.
/// `let`/`var` are excluded: a mutable binding carries no static guarantee.
/// An object literal holding a function component that forwards its props
/// (`X.key` in `props_forwarding`) is a facade too.
fn collect_const_initializers(
    program: &Program<'_>,
    props_forwarding: &BTreeMap<String, crate::usage_facts::PropsForwarding>,
) -> ConstInitializerFacts {
    use oxc::ast::ast::{Declaration, Statement, VariableDeclarationKind};
    let mut facts = ConstInitializerFacts::default();
    // `Object.assign` is the built-in only where the module binds no `Object`.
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
    // Each target by the object it holds: `Alias` for `const Alias = Root`,
    // and a facade built onto `Root`, are `Root`.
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

/// What a facade's writes leave reading another binding once it is built:
/// each key's last read (`Root: R`, `Actions: Actions.Root`), dropped by a
/// later write of the key or a spread that may replace it, and each binding
/// a spread copies (`...Family`). A write that may set any member drops
/// both, since the member tables then record nothing of the object.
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

    /// Whether `value` (`R`, or `Actions.Root` read from `Actions`) is the
    /// read the object's last write of `key` holds.
    pub(crate) fn holds(&self, key: &str, value: &str) -> bool {
        self.members.get(key).is_some_and(|(binding, member)| match member {
            Some(member) => value.strip_prefix(binding.as_str()).and_then(|rest| rest.strip_prefix('.')) == Some(member.as_str()),
            None => value == binding,
        })
    }
}

/// An object literal's members that name an identifier: source order, so a
/// later spread, computed key or other write may replace an earlier member,
/// which then proves nothing.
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

/// The object an expression names, if it is a bare identifier.
fn written_object<'e>(expr: &'e Expression<'_>) -> Option<&'e str> {
    match crate::chain_walk::unwrap_type_assertions(expr) {
        Expression::Identifier(id) => Some(id.name.as_str()),
        _ => None,
    }
}

/// Top-level statement writes to recorded objects: `X.key = …` removes that
/// key; `X[expr] = …` and `Object.assign(X, …)` clear X. A facade records
/// each as a later write. Writes in nested scopes, through aliases or from
/// other modules are not seen.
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

/// Chain-fact extraction with supplemental statics (imported consts and
/// keyframes bindings); the supplement overwrites same-file values.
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
    // Alone, a module resolves only its own bindings.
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

/// A module's chain walk and usage facts, which read its own parse and
/// statics alone: the engine builds them on its workers before any chain
/// is evaluated.
pub(crate) struct FileUsage {
    walked: chain_walk::WalkedProgram,
    chains: Vec<ChainDescriptor>,
    member_parent_extensions: Vec<chain_walk::MemberParentExtension>,
    usage: Vec<crate::usage_facts::UsageFact>,
    enriched: crate::usage_facts::EnrichedUsage,
}

/// `ast`'s `FileUsage`, read with its usage statics: an import's overwrite
/// same-file ones.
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
    // The engine lowers every file and collects its usage first
    // (`collect_file_usage`); any other caller does both here.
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

    // An import's statics overwrite same-file ones, settled or not.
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
            // Refusals recorded before this chain are not its own.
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
                        // The runtime reads `prop || 'variant'`: an empty name is none.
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
                        // A whole config through a const: read where it holds
                        // exactly one static object.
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
                            // A stage argument something may change before the
                            // read refuses, by name or by member path.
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
                                // An inline callback is its own definition.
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
                                            // An explicitly absent transform is no skip and no loss.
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
        // Serialized facts carry no unevaluated node, and an unsettled
        // binding's held value.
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::owned_ast::{OwnedAst, ParseCounter};

    fn facts_for(source: &str) -> FileFacts {
        let counter = ParseCounter::new(0);
        let ast = OwnedAst::parse("test.tsx".into(), source.into(), &counter);
        let facts = extract_file_facts(&ast);
        assert_eq!(counter.load(std::sync::atomic::Ordering::SeqCst), 1);
        facts
    }

    /// Contract: the module facts list an extension of a namespace import's
    /// member (`Parts.Base.extend()`) among a module's chains, as the full
    /// facts do, whether or not the module is read in full for a resolver.
    #[test]
    fn module_facts_list_a_namespace_member_extension_as_a_chain() {
        for source in [
            "import * as Parts from './parts';\nexport const badge = Parts.Base.extend().styles({}).asClass();",
            "import * as Parts from './parts';\nexport const Card = Parts.Base.extend().styles({}).asElement('div');",
        ] {
            let counter = ParseCounter::new(0);
            let ast = OwnedAst::parse("test.tsx".into(), source.into(), &counter);
            let full: Vec<_> = extract_file_facts(&ast).chains.into_iter().map(|c| c.descriptor.binding).collect();
            let module: Vec<_> = extract_module_facts(&ast).chains.into_iter().map(|c| c.descriptor.binding).collect();
            assert_eq!(full.len(), 1, "{source}");
            assert_eq!(module, full, "{source}");
        }
    }

    #[test]
    fn records_every_builder_reference_in_mdx_and_none_in_strings() {
        let references = |source: &str| {
            let counter = ParseCounter::new(0);
            let ast = OwnedAst::parse("doc.mdx.tsx".into(), source.into(), &counter);
            extract_file_facts(&ast).builder_references.into_iter().map(|r| r.name).collect::<Vec<_>>()
        };
        // Wherever and however a builder method or style-declaring import
        // is named, it is recorded.
        for (source, expected) in [
            ("export const Hidden = () => { const Box = ns.ds.styles({}).asElement('div'); return <Box />; };", vec!["styles", "asElement"]),
            ("const el = <Panel render={() => ds.styles({})} />;", vec!["styles"]),
            ("const s = ds.styles; s({});", vec!["styles"]),
            ("ds['styles']({});", vec!["styles"]),
            ("ds.styles?.({});", vec!["styles"]),
            ("ds.styles`x`;", vec!["styles"]),
            ("const el = <div>{ds.variant({})}</div>;", vec!["variant"]),
            ("import { createSystem as makeSystem } from '@animus-ui/react';", vec!["import from @animus-ui/react"]),
            ("import * as animus from '@animus-ui/react';\nanimus.createGlobalStyles({});", vec!["import from @animus-ui/react"]),
            ("import animus from '@animus-ui/core/groups';", vec!["import from @animus-ui/core/groups"]),
            ("const { styles: s } = ds;\ns({});", vec!["styles"]),
            ("const { styles } = ds;", vec!["styles"]),
            ("let s;\n({ styles: s } = ds);", vec!["styles"]),
            ("ds\n  .styles({})\n  .asClass();", vec!["styles", "asClass"]),
        ] {
            assert_eq!(references(source), expected, "{source}");
        }
        // Text that only spells one is no reference.
        for source in [
            "export const example = \"ds.styles({})\";",
            "const el = <Panel title=\"ds.styles({})\" />;",
            "const el = <>{\"ds.styles({})\"}</>;",
            "const el = <>{`ds.styles({})`}</>;",
        ] {
            assert!(references(source).is_empty(), "{source}");
        }
        // Outside MDX's view nothing is recorded.
        let counter = ParseCounter::new(0);
        let ast = OwnedAst::parse("a.tsx".into(), "ds.styles({});".into(), &counter);
        assert!(extract_file_facts(&ast).builder_references.is_empty());
    }

    #[test]
    fn records_only_create_system_calls_no_binding_resolves() {
        let calls = |source: &str| facts_for(source).unbound_create_system_calls;
        // A bare call, at its callee.
        assert_eq!(calls("export const ds = createSystem().build();"), vec![(1, 19)]);
        // An escaped spelling names the same identifier.
        assert_eq!(calls(r"export const ds = create\u0053ystem().build();"), vec![(1, 19)]);
        // A comment or string spelling it is no call, and an alias is bound.
        assert!(calls(
            "import { createSystem as makeSystem } from '@animus-ui/react';\n\
             // createSystem()\nconst s = 'createSystem()';\n\
             export const ds = makeSystem().build();"
        )
        .is_empty());
        // A parameter, a declaration and an import each bind the name.
        assert!(calls("function build(createSystem) { return createSystem().build(); }").is_empty());
        assert!(calls("function createSystem() {}\nexport const ds = createSystem();").is_empty());
        assert!(calls(
            "import { createSystem } from '@animus-ui/react';\nexport const ds = createSystem();"
        )
        .is_empty());
    }

    #[test]
    fn directive_remap_rejects_out_of_bounds_removal_metadata() {
        let source = "'use client';\nconst x = 1;\n";
        let mut prologue = facts_for(source).directive_prologue.unwrap();
        assert!(!prologue.remap_after_strip(source.len(), &[(source.len(), source.len() + 1)],));
    }

    #[test]
    fn evaluates_stage_objects_eagerly() {
        let facts = facts_for(
            r#"
            import { ds } from './sys';
            export const Box = ds
              .styles({ display: 'flex', p: 16 })
              .variant({ prop: 'size', variants: { sm: { fontSize: 14 } } })
              .asElement('div');
            "#,
        );
        assert_eq!(facts.chains.len(), 1);
        let stages = &facts.chains[0].stages;
        assert_eq!(stages.len(), 2);
        assert_eq!(stages[0].method, "styles");
        let v = stages[0].value.as_ref().unwrap();
        assert_eq!(v["display"], "flex");
        assert_eq!(v["p"], 16);
        assert_eq!(stages[1].method, "variant");
        assert_eq!(
            stages[1].value.as_ref().unwrap()["variants"]["sm"]["fontSize"],
            14
        );
    }

    #[test]
    fn statics_resolve_and_skips_surface() {
        let facts = facts_for(
            r#"
            const GAP = 16;
            export const Box = ds.styles({ gap: GAP, color: dynamic() }).asElement('div');
            "#,
        );
        let stage = &facts.chains[0].stages[0];
        assert_eq!(stage.value.as_ref().unwrap()["gap"], 16);
        assert_eq!(stage.skipped.len(), 1);
        assert_eq!(stage.skipped[0].0, "color");
        assert_eq!(eval::plain(&facts.statics["GAP"]), Value::from(16));
    }

    /// Contract (spec §6.2 F1): no key inside a static value stands in for
    /// what evaluation could not read, so an authored key that spells one
    /// (`$animus.lost`, `$animus.capture`, `$animus.asset`) is plain data:
    /// it reads, spreads and serializes as written.
    #[test]
    fn an_authored_marker_spelling_is_plain_data() {
        let rows: [(&str, &str); 5] = [
            (
                "const preset = { '$animus.lost': 'authored', padding: 4 };\n\
                 export const A = ds.styles(preset).asElement('div');",
                r#"{"value": {"$animus.lost": "authored", "padding": 4}, "skipped": [], "statics": {"preset": {"$animus.lost": "authored", "padding": 4}}}"#,
            ),
            (
                "const preset = { '$animus.lost': 'authored', padding: 4 };\n\
                 export const A = ds.styles({ p: preset.padding }).asElement('div');",
                r#"{"value": {"p": 4}, "skipped": [], "statics": {"preset": {"$animus.lost": "authored", "padding": 4}}}"#,
            ),
            (
                "const nested = { ':hover': { '$animus.lost': 'authored', '$animus.capture': false, padding: 4 }, color: 'red' };\n\
                 export const A = ds.styles({ ...nested }).asElement('div');",
                r#"{"value": {":hover": {"$animus.lost": "authored", "$animus.capture": false, "padding": 4}, "color": "red"}, "skipped": [], "statics": {"nested": {":hover": {"$animus.lost": "authored", "$animus.capture": false, "padding": 4}, "color": "red"}}}"#,
            ),
            (
                "const odd = { '$animus.asset': 'other' };\n\
                 export const A = ds.styles({ ...odd, color: 'red' }).asElement('div');",
                r#"{"value": {"$animus.asset": "other", "color": "red"}, "skipped": [], "statics": {"odd": {"$animus.asset": "other"}}}"#,
            ),
            (
                "const cfg = { tone: { transform: { '$animus.lost': 'authored' }, property: 'color', scale: 'colors' } };\n\
                 export const A = ds.props(cfg).asElement('div');",
                r#"{"value": {"tone": {"transform": {"$animus.lost": "authored"}, "property": "color", "scale": "colors"}}, "skipped": [], "statics": {"cfg": {"tone": {"transform": {"$animus.lost": "authored"}, "property": "color", "scale": "colors"}}}}"#,
            ),
        ];
        for (source, expected) in rows {
            let facts = facts_for(source);
            let stage = &facts.chains[0].stages[0];
            let seen = serde_json::json!({
                "value": stage.value,
                "skipped": stage.skipped,
                "statics": serde_json::to_value(&facts).unwrap()["statics"],
            });
            // Compared as text, so key order counts.
            assert_eq!(seen.to_string(), serde_json::from_str::<Value>(expected).unwrap().to_string(), "{source}");
        }
    }

    /// Contract: serialized statics carry data only, so the `asset` function
    /// a module imports is no serialized static.
    #[test]
    fn serialized_statics_carry_no_asset_function() {
        let facts = facts_for(
            r#"
            import { asset } from '@animus-ui/react';
            const GAP = 16;
            export const Box = ds.styles({ gap: GAP }).asElement('div');
            "#,
        );
        let serialized = serde_json::to_value(&facts).unwrap();
        assert_eq!(serialized["statics"], serde_json::json!({ "GAP": 16 }));
    }

    #[test]
    fn local_const_ident_aliases_are_captured() {
        let facts = facts_for(
            r#"
            export const CardRoot = ds.styles({ display: 'flex' }).asElement('div');
            const Alias = CardRoot;
            export const Exported = Alias;
            const Peeled = (CardRoot as any);
            let Mutable = CardRoot;
            const NotAlias = pick(CardRoot);
            const Num = 3;
            "#,
        );
        assert_eq!(
            facts.aliases.get("Alias").map(String::as_str),
            Some("CardRoot")
        );
        assert_eq!(
            facts.aliases.get("Exported").map(String::as_str),
            Some("Alias")
        );
        assert_eq!(
            facts.aliases.get("Peeled").map(String::as_str),
            Some("CardRoot")
        );
        assert!(!facts.aliases.contains_key("Mutable"));
        assert!(!facts.aliases.contains_key("NotAlias"));
        assert!(!facts.aliases.contains_key("Num"));
    }

    #[test]
    fn raw_usage_keeps_identifiers_dynamic_and_conditionals_unenumerated() {
        let facts = facts_for(
            r#"
            const GAP = 24;
            export const App = ({ open }) => (
              <Box p={GAP} display={open ? 'block' : 'none'} />
            );
            "#,
        );
        let UsageFact::Element { attrs, .. } = &facts.usage[0] else {
            panic!("expected JSX element usage fact");
        };
        let identifier = attrs.iter().find(|attr| attr.name == "p").unwrap();
        assert!(identifier.static_value.is_none());
        assert!(identifier.enumerable_values.is_empty());
        assert!(identifier.dynamic);
        assert_eq!(
            identifier.dynamic_kind,
            Some(crate::jsx_scan::DynamicExpressionKind::Identifier)
        );

        let conditional = attrs.iter().find(|attr| attr.name == "display").unwrap();
        assert!(conditional.static_value.is_none());
        assert!(conditional.enumerable_values.is_empty());
        assert!(conditional.dynamic);
        assert_eq!(
            conditional.dynamic_kind,
            Some(crate::jsx_scan::DynamicExpressionKind::Conditional)
        );
    }

    #[test]
    fn compound_second_arg_evaluates() {
        let facts = facts_for(
            r#"
            export const Btn = ds
              .styles({ display: 'flex' })
              .compound({ size: 'sm', tone: 'loud' }, { fontSize: 12 })
              .asElement('button');
            "#,
        );
        let compound = &facts.chains[0].stages[1];
        assert_eq!(compound.method, "compound");
        assert_eq!(compound.value.as_ref().unwrap()["size"], "sm");
        assert_eq!(compound.second_value.as_ref().unwrap()["fontSize"], 12);
    }

    #[test]
    fn identifier_stage_arg_resolves_from_statics() {
        let facts = facts_for(
            r#"
            const BASE = { p: 4 };
            export const Box = ds.styles(BASE).asElement('div');
            "#,
        );
        let stage = &facts.chains[0].stages[0];
        assert_eq!(stage.value.as_ref().unwrap()["p"], 4);
        assert!(stage.eval_error.is_none());
        assert!(facts.chains[0].fatal_error.is_none());
    }

    fn skipped_of(source: &str, method: &str) -> Vec<String> {
        let facts = facts_for(source);
        let stage = facts.chains[0]
            .stages
            .iter()
            .find(|stage| stage.method == method)
            .unwrap();
        stage.skipped.iter().map(|(key, _)| key.clone()).collect()
    }

    #[test]
    fn every_stage_reports_what_a_const_could_not_carry() {
        let styles = facts_for(
            r#"
            const CONFIG = { gap: 16, color: someVar, _hover: { opacity: level } };
            export const Box = ds.styles(CONFIG).asElement('div');
            "#,
        );
        let stage = &styles.chains[0].stages[0];
        let value = stage.value.as_ref().unwrap();
        assert_eq!(value["gap"], 16);
        assert!(value.get("color").is_none(), "{value}");
        assert!(value["_hover"].get("opacity").is_none(), "{value}");
        let mut skipped: Vec<&str> = stage.skipped.iter().map(|(key, _)| key.as_str()).collect();
        skipped.sort_unstable();
        assert_eq!(skipped, ["_hover.opacity", "color"]);
        assert!(
            stage
                .skipped
                .iter()
                .all(|(_, reason)| reason.contains("in const 'CONFIG'")),
            "{:?}",
            stage.skipped
        );

        let variant = r#"
            const SMALL = { padding: 4, color: someVar };
            export const Box = ds
              .styles({})
              .variant({ prop: 'size', variants: { sm: SMALL } })
              .asElement('div');
            "#;
        assert_eq!(skipped_of(variant, "variant"), ["variants.sm.color"]);

        let compound = r#"
            const HOVER = { opacity: level };
            export const Box = ds
              .styles({})
              .variant({ prop: 'size', variants: { sm: {} } })
              .compound({ size: 'sm' }, { _hover: HOVER })
              .asElement('div');
            "#;
        assert_eq!(skipped_of(compound, "compound"), ["_hover.opacity"]);

        let props = r#"
            const SCALE = { sm: 4, lg: someVar };
            export const Box = ds
              .styles({})
              .props({ w: { property: 'width', scale: SCALE } })
              .asElement('div');
            "#;
        assert_eq!(skipped_of(props, "props"), ["w.scale.lg"]);

        let captured = r#"
            const C = { transform: (v) => v };
            export const Box = ds.styles(C).asElement('div');
            "#;
        assert!(skipped_of(captured, "styles").is_empty());
    }

    #[test]
    fn unresolvable_identifier_is_chain_fatal_with_v1_message() {
        let facts = facts_for(
            r#"
            export const Box = ds.styles(MYSTERY).asElement('div');
            "#,
        );
        let err = facts.chains[0].fatal_error.as_ref().unwrap();
        assert_eq!(
            err,
            "styles eval failed: identifier 'MYSTERY' not resolvable to static object"
        );
    }

    #[test]
    fn compound_second_arg_failure_is_chain_fatal() {
        let facts = facts_for(
            r#"
            export const Btn = ds
              .styles({ display: 'flex' })
              .compound({ size: 'sm' }, { ...spread })
              .asElement('button');
            "#,
        );
        let err = facts.chains[0].fatal_error.as_ref().unwrap();
        assert!(
            err.starts_with("compound styles eval failed:"),
            "got: {err}"
        );
        // Evaluation stopped at the failing stage.
        assert_eq!(facts.chains[0].stages.len(), 2);
    }

    #[test]
    fn variant_stage_uses_variant_parser_without_capture() {
        let facts = facts_for(
            r#"
            export const Box = ds
              .variant({ prop: 'size', variants: { sm: { transform: (v) => v } } })
              .asElement('div');
            "#,
        );
        let stage = &facts.chains[0].stages[0];
        assert_eq!(stage.method, "variant");
        assert!(stage.captured.is_empty());
        assert_eq!(stage.value.as_ref().unwrap()["prop"], "size");
    }

    /// Contract: an empty variant prop name is `variant`, as the runtime
    /// reads `prop || 'variant'`, written inline or through a const.
    #[test]
    fn an_empty_variant_prop_name_is_variant() {
        let facts = facts_for(
            r#"
            const sized = { prop: '', variants: { lg: { padding: 8 } } };
            export const Box = ds.variant({ prop: '', variants: { sm: { padding: 4 } } }).variant(sized).asElement('div');
            "#,
        );
        let props: Vec<&serde_json::Value> =
            facts.chains[0].stages.iter().filter_map(|stage| stage.value.as_ref()).map(|value| &value["prop"]).collect();
        assert_eq!(props, ["variant", "variant"]);
    }

    #[test]
    fn captured_transform_carries_owned_source() {
        let facts = facts_for(
            r#"
            export const Box = ds
              .props({ w: { property: 'width', transform: (v) => v * 4 } })
              .asElement('div');
            "#,
        );
        let stage = &facts.chains[0].stages[0];
        assert_eq!(stage.captured.len(), 1);
        assert_eq!(stage.captured[0].key, "w.transform");
        assert!(stage.captured[0].source.contains("v * 4"));
    }

    /// An inline callback reading a `btoa` its module declares is never
    /// isolated; the same callback reading the host function is.
    #[test]
    fn inline_callback_reading_a_module_bound_host_function_is_not_isolated() {
        for (preamble, isolated) in [("function btoa(s) { return s; }", false), ("", true)] {
            let facts = facts_for(&format!(
                "{preamble}\nexport const Box = ds.props({{ w: {{ property: 'width', transform: (v) => btoa(String(v)) }} }}).asElement('div');"
            ));
            let callback = facts.chains[0].stages[0].captured[0].callback.as_ref().unwrap();
            assert_eq!(callback.definition.isolated_source().is_some(), isolated, "{preamble:?}");
        }
    }

    fn captured_pairs(stage: &StageFacts) -> Vec<(&str, &str)> {
        stage
            .captured
            .iter()
            .map(|c| (c.key.as_str(), c.source.as_str()))
            .collect()
    }

    #[test]
    fn local_transform_references_keep_their_authored_reference() {
        let facts = facts_for(
            r#"
            import { createTransform as ct } from '@animus-ui/react';
            const double = (v) => v * 2;
            function half(v) { return v / 2; }
            const twice = double;
            const again = twice;
            const named = ct('double', (v) => `${v}px`);
            const viaExpression = (function (v) { return v; }) satisfies object;
            export const Box = ds
              .props({
                a: { property: 'width', transform: double },
                b: { property: 'height', transform: again as never },
                c: { property: 'minWidth', transform: half },
                d: { property: 'maxWidth', transform: named },
                e: { property: 'top', transform: viaExpression },
                f: { property: 'left', transform: (v) => v },
              })
              .asElement('div');
            export const Other = ds.props({ g: { property: 'width', transform: double } }).asElement('p');
            "#,
        );
        let stage = &facts.chains[0].stages[0];
        let mut captured = captured_pairs(stage);
        captured.sort();
        assert_eq!(
            captured,
            [
                ("a.transform", "double"),
                ("b.transform", "again"),
                ("c.transform", "half"),
                ("d.transform", "named"),
                ("e.transform", "viaExpression"),
                ("f.transform", "(v) => v"),
            ]
        );
        assert!(stage.skipped.is_empty(), "{:?}", stage.skipped);
        assert!(stage.dropped_transforms.is_empty(), "{:?}", stage.dropped_transforms);
        assert_eq!(
            captured_pairs(&facts.chains[1].stages[0]),
            [("g.transform", "double")]
        );
    }

    #[test]
    fn unsupported_transform_references_replace_their_generic_skip() {
        let facts = facts_for(
            r#"
            let shift = (v) => v;
            export const Box = ds
              .props({
                mut: { property: 'height', transform: shift },
                und: { property: 'inset', transform: nowhere },
              })
              .asElement('div');
            "#,
        );
        let stage = &facts.chains[0].stages[0];
        assert!(stage.captured.is_empty(), "{:?}", stage.captured);
        assert_eq!(
            stage.dropped_transforms,
            [
                ("mut".to_string(), "transform reference 'shift' is a mutable `let` binding".to_string()),
                ("und".to_string(), "transform reference 'nowhere' is not declared in this module".to_string()),
            ]
        );
        // The classified diagnostic replaces exactly the generic skip line.
        for (_, reason) in &stage.dropped_transforms {
            assert!(stage.skipped.contains(&("transform".to_string(), reason.clone())));
        }
    }

    #[test]
    fn css_transform_identifiers_outside_props_stay_skipped() {
        let facts = facts_for(
            r#"
            const rotate = (v) => v;
            export const Box = ds
              .styles({ transform: rotate })
              .props({ w: { property: 'width', transform: rotate, scale: rotate } })
              .asElement('div');
            "#,
        );
        let styles = &facts.chains[0].stages[0];
        assert!(styles.captured.is_empty());
        assert_eq!(styles.skipped.len(), 1);
        assert_eq!(styles.skipped[0].0, "transform");
        let props = &facts.chains[0].stages[1];
        assert_eq!(captured_pairs(props), [("w.transform", "rotate")]);
        assert_eq!(props.skipped.len(), 1, "{:?}", props.skipped);
        assert_eq!(props.skipped[0].0, "scale");
    }

    #[test]
    fn serialized_facts_tell_an_aborted_parse_from_a_recovered_one() {
        let chain = "export const Box = ds.styles({ display: 'block' }).asElement('div');\n";

        let aborted = facts_for(&chain.replace("= ds.", "= ds(."));
        assert!(aborted.chains.is_empty());
        assert!(!aborted.parse_diagnostics.is_empty());
        let wire = serde_json::to_value(&aborted).unwrap();
        assert_eq!(wire["parsePanicked"], true);

        let recovered = facts_for(&format!("{chain}return 1;\n"));
        assert_eq!(recovered.chains.len(), 1);
        assert!(!recovered.parse_diagnostics.is_empty());
        let wire = serde_json::to_value(&recovered).unwrap();
        assert!(wire.get("parsePanicked").is_none(), "{wire}");
    }
}
