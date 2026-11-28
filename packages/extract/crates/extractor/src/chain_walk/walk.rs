use oxc::ast::ast::{
    BindingPattern, CallExpression, Declaration, Expression, IdentifierReference,
    ModuleExportName, ObjectPropertyKind, Program, Statement, VariableDeclarationKind, VariableDeclarator,
};
use oxc::ast_visit::Visit;
use oxc::span::GetSpan;
use rustc_hash::{FxHashMap, FxHashSet};

use super::expr::{match_static_member, static_member_path, unwrap_type_assertions};
use super::terminal::{extract_forward, extract_terminal_arg, first_arg_span, second_arg_span_fn, TerminalArg};
use super::{
    ChainDescriptor, ChainStage, MemberParentExtension, MemberRootedChain, StageKey, StagedBuilder,
    TerminalKind, UnwalkedChain,
};

const BAIL_METHODS: &[&str] = &[];
pub(crate) const CHAIN_METHODS: &[&str] = &["styles", "variant", "compound", "states", "system", "props", "contract"];

fn object_keys<'e>(expr: Option<&'e Expression<'_>>) -> impl Iterator<Item = (String, u32)> + 'e {
    let object = match expr.map(unwrap_type_assertions) {
        Some(Expression::ObjectExpression(object)) => Some(object),
        _ => None,
    };
    object.into_iter().flat_map(|object| object.properties.iter()).filter_map(|member| match member {
        ObjectPropertyKind::ObjectProperty(member) if !member.computed => {
            Some((crate::eval::property_name(&member.key)?.into_owned(), member.key.span().start))
        }
        _ => None,
    })
}

fn object_member<'e, 'a>(expr: &'e Expression<'a>, name: &str) -> Option<&'e Expression<'a>> {
    let Expression::ObjectExpression(object) = unwrap_type_assertions(expr) else { return None };
    object.properties.iter().find_map(|member| match member {
        ObjectPropertyKind::ObjectProperty(member)
            if !member.computed && crate::eval::property_name(&member.key).is_some_and(|key| key == name) =>
        {
            Some(&member.value)
        }
        _ => None,
    })
}

fn stage_keys(method: &str, argument: Option<&Expression<'_>>) -> Vec<StageKey> {
    let Some(argument) = argument else { return Vec::new() };
    let (axis, keyed) = match method {
        "states" => (None, Some(argument)),
        "variant" => {
            let axis = match object_member(argument, "prop").map(unwrap_type_assertions) {
                None => Some("variant".to_string()),
                Some(Expression::StringLiteral(literal)) => crate::eval::literal_string(literal).map(str::to_string),
                Some(_) => None,
            };
            let Some(axis) = axis else { return Vec::new() };
            (Some(axis), object_member(argument, "variants"))
        }
        _ => return Vec::new(),
    };
    object_keys(keyed).map(|(name, at)| StageKey { axis: axis.clone(), name, at }).collect()
}

enum WalkedChain {
    Chain(ChainDescriptor),
    MemberParent(MemberParentExtension, ChainDescriptor),
    MemberRooted(MemberRootedChain),
}

pub struct WalkedProgram {
    pub chains: Vec<ChainDescriptor>,
    pub member_parents: Vec<(MemberParentExtension, ChainDescriptor)>,
    pub member_rooted: Vec<MemberRootedChain>,
    pub default_export: Option<u32>,
    pub unwalked: Vec<UnwalkedChain>,
    pub staged_builders: Vec<StagedBuilder>,
}

enum ChainRoot {
    Identifier(String),
    Member { object: String, member: String },
}

type StagedBuilders<'p, 'a> = FxHashMap<&'p str, (&'p Expression<'a>, (u32, u32), bool)>;

fn staged_builders<'p, 'a>(program: &'p Program<'a>) -> StagedBuilders<'p, 'a> {
    let mut builders = StagedBuilders::default();
    let mut exported: FxHashSet<&str> = FxHashSet::default();
    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) if decl.kind == VariableDeclarationKind::Const => {
                for declarator in &decl.declarations {
                    let (BindingPattern::BindingIdentifier(id), Some(init)) =
                        (&declarator.id, &declarator.init)
                    else {
                        continue;
                    };
                    let init = unwrap_type_assertions(init);
                    if is_builder_chain(init) {
                        let sole = decl.declarations.len() == 1;
                        builders.insert(id.name.as_str(), (init, (decl.span.start, decl.span.end), sole));
                    }
                }
            }
            Statement::ExportNamedDeclaration(export) => {
                for specifier in &export.specifiers {
                    if let ModuleExportName::IdentifierReference(local) = &specifier.local {
                        exported.insert(local.name.as_str());
                    }
                }
            }
            Statement::ExportDefaultDeclaration(export) => {
                if let Some(Expression::Identifier(id)) =
                    export.declaration.as_expression().map(unwrap_type_assertions)
                {
                    exported.insert(id.name.as_str());
                }
            }
            _ => {}
        }
    }
    builders.retain(|name, _| !exported.contains(name));
    builders
}

fn staged_builder_facts(program: &Program<'_>, builders: &StagedBuilders<'_, '_>) -> Vec<StagedBuilder> {
    let mut references = References {
        counts: builders.keys().map(|name| (*name, 0)).collect(),
    };
    references.visit_program(program);
    let mut facts: Vec<(u32, StagedBuilder)> = builders
        .iter()
        .map(|(name, &(init, statement, sole))| {
            let mut stages = Vec::new();
            let (mut extractable, mut bail_reason, mut extend) = (true, None, false);
            let followed_builder = walk_chain_backwards(
                init,
                &mut stages,
                &mut extractable,
                &mut bail_reason,
                &mut extend,
                builders,
            )
            .and_then(|(_, _, followed)| followed);
            let fact = StagedBuilder {
                name: name.to_string(),
                statement: sole.then_some(statement),
                followed_builder,
                references: references.counts[name],
            };
            (statement.0, fact)
        })
        .collect();
    facts.sort_by_key(|(start, _)| *start);
    facts.into_iter().map(|(_, fact)| fact).collect()
}

struct References<'n> {
    counts: FxHashMap<&'n str, usize>,
}

impl<'a> Visit<'a> for References<'_> {
    fn visit_identifier_reference(&mut self, id: &IdentifierReference<'a>) {
        if let Some(count) = self.counts.get_mut(id.name.as_str()) {
            *count += 1;
        }
    }
}

fn is_builder_chain(expr: &Expression<'_>) -> bool {
    let mut current = expr;
    loop {
        let Expression::CallExpression(call) = current else {
            return false;
        };
        let Some((object, method)) = match_static_member(&call.callee) else {
            return false;
        };
        let stage = CHAIN_METHODS.contains(&method) || (method == "extend" && call.arguments.is_empty());
        if !stage {
            return false;
        }
        match object {
            Expression::Identifier(_) => return true,
            next => current = next,
        }
    }
}

pub fn walk_program(program: &Program<'_>) -> Vec<ChainDescriptor> {
    walk_program_facts(program).chains
}

pub fn walk_program_facts(program: &Program<'_>) -> WalkedProgram {
    let builders = staged_builders(program);
    let DeclaredChains { chains, member_parents, member_rooted, default_export_span } = declared_chains(program, &builders);
    let staged_builders = staged_builder_facts(program, &builders);
    let mut unwalked = UnwalkedChains {
        taken: chains
            .iter()
            .map(|chain| chain.span)
            .chain(default_export_span)
            .chain(continued_builder_spans(&chains, &staged_builders, &builders))
            .collect(),
        enclosing: None,
        found: Vec::new(),
    };
    for stmt in &program.body {
        unwalked.enclosing = statement_binding(stmt);
        unwalked.visit_statement(stmt);
    }
    let bound = binding_counts(program);
    for chain in &mut unwalked.found {
        chain.root_bound_once = bound.get(chain.root.as_str()) == Some(&1);
    }
    WalkedProgram {
        chains,
        member_parents,
        member_rooted,
        default_export: default_export_span.map(|(start, _)| start),
        unwalked: unwalked.found,
        staged_builders,
    }
}

struct DeclaredChains {
    chains: Vec<ChainDescriptor>,
    member_parents: Vec<(MemberParentExtension, ChainDescriptor)>,
    member_rooted: Vec<MemberRootedChain>,
    default_export_span: Option<(u32, u32)>,
}

fn declared_chains(program: &Program<'_>, builders: &StagedBuilders<'_, '_>) -> DeclaredChains {
    let mut chains = Vec::new();
    let mut member_parents = Vec::new();
    let mut member_rooted = Vec::new();
    let mut default_export_span = None;
    let mut record = |declarator: &VariableDeclarator<'_>| match try_extract_chain(declarator, builders) {
        Some(WalkedChain::Chain(chain)) => chains.push(chain),
        Some(WalkedChain::MemberParent(extension, chain)) => member_parents.push((extension, chain)),
        Some(WalkedChain::MemberRooted(chain)) => member_rooted.push(chain),
        None => {}
    };
    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) => {
                decl.declarations.iter().for_each(&mut record);
            }
            Statement::ExportDefaultDeclaration(export) => {
                if let Some(Expression::CallExpression(call)) = export
                    .declaration
                    .as_expression()
                    .map(unwrap_type_assertions)
                {
                    if let Some(WalkedChain::Chain(_)) =
                        try_walk_chain(call, "default".to_string(), &StagedBuilders::default())
                    {
                        default_export_span = Some((call.span.start, call.span.end));
                    }
                }
            }
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(decl) = &export.declaration {
                    decl.declarations.iter().for_each(&mut record);
                }
            }
            _ => {}
        }
    }
    DeclaredChains { chains, member_parents, member_rooted, default_export_span }
}

pub fn wrapped_components(program: &Program<'_>) -> FxHashMap<(u32, u32), String> {
    let builders = staged_builders(program);
    let declared = declared_chains(program, &builders);
    declared
        .chains
        .into_iter()
        .chain(declared.member_parents.into_iter().map(|(_, chain)| chain))
        .filter_map(|chain| Some((chain.target?, chain.binding)))
        .collect()
}

fn continued_builder_spans(
    chains: &[ChainDescriptor],
    staged: &[StagedBuilder],
    builders: &StagedBuilders<'_, '_>,
) -> Vec<(u32, u32)> {
    use oxc::span::GetSpan;
    let mut pending: Vec<&str> = chains.iter().filter_map(|chain| chain.followed_builder.as_deref()).collect();
    let mut continued: FxHashSet<&str> = FxHashSet::default();
    while let Some(name) = pending.pop() {
        if !continued.insert(name) {
            continue;
        }
        if let Some(next) = staged.iter().find(|b| b.name == name).and_then(|b| b.followed_builder.as_deref()) {
            pending.push(next);
        }
    }
    continued
        .into_iter()
        .filter_map(|name| builders.get(name))
        .map(|(init, _, _)| (init.span().start, init.span().end))
        .collect()
}

struct UnwalkedChains {
    taken: Vec<(u32, u32)>,
    enclosing: Option<String>,
    found: Vec<UnwalkedChain>,
}

impl<'a> Visit<'a> for UnwalkedChains {
    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        let span = call.span;
        if self.taken.iter().any(|&(start, end)| start <= span.start && span.end <= end) {
            return;
        }
        let Some((root, methods)) = chain_shape(call) else {
            oxc::ast_visit::walk::walk_call_expression(self, call);
            return;
        };
        self.found.push(UnwalkedChain {
            root,
            methods,
            enclosing: self.enclosing.clone(),
            start: span.start,
            root_bound_once: false,
        });
        let mut current = Some(call);
        while let Some(link) = current {
            for argument in &link.arguments {
                self.visit_argument(argument);
            }
            current = match_static_member(&link.callee).and_then(|(object, _)| {
                match unwrap_type_assertions(object) {
                    Expression::CallExpression(inner) => Some(inner.as_ref()),
                    _ => None,
                }
            });
        }
    }
}

fn binding_counts(program: &Program<'_>) -> FxHashMap<String, usize> {
    struct Bindings(FxHashMap<String, usize>);
    impl<'a> Visit<'a> for Bindings {
        fn visit_binding_identifier(&mut self, id: &oxc::ast::ast::BindingIdentifier<'a>) {
            *self.0.entry(id.name.to_string()).or_default() += 1;
        }
    }
    let mut bindings = Bindings(FxHashMap::default());
    bindings.visit_program(program);
    bindings.0
}

fn chain_shape(call: &CallExpression<'_>) -> Option<(String, Vec<String>)> {
    let mut methods = Vec::new();
    let mut current = call;
    loop {
        let (object, method) = match_static_member(&current.callee)?;
        let known = CHAIN_METHODS.contains(&method)
            || matches!(method, "asElement" | "asPart" | "asComponent" | "asClass")
            || (method == "extend" && current.arguments.is_empty());
        if !known {
            return None;
        }
        methods.push(method.to_string());
        match unwrap_type_assertions(object) {
            Expression::Identifier(id) => {
                methods.reverse();
                return Some((id.name.to_string(), methods));
            }
            Expression::CallExpression(inner) => current = inner,
            _ => return None,
        }
    }
}

fn statement_binding(stmt: &Statement<'_>) -> Option<String> {
    let declaration = match stmt {
        Statement::ExportDeclaration(export) => &export.declaration,
        Statement::ExportDefaultDeclaration(_) => return Some("default".to_string()),
        other => other.as_declaration()?,
    };
    match declaration {
        Declaration::VariableDeclaration(decl) => match &decl.declarations.first()?.id {
            BindingPattern::BindingIdentifier(id) => Some(id.name.to_string()),
            _ => None,
        },
        Declaration::FunctionDeclaration(function) => Some(function.id.as_ref()?.name.to_string()),
        Declaration::ClassDeclaration(class) => Some(class.id.as_ref()?.name.to_string()),
        _ => None,
    }
}

fn try_extract_chain(
    declarator: &VariableDeclarator<'_>,
    builders: &StagedBuilders<'_, '_>,
) -> Option<WalkedChain> {
    let init = declarator.init.as_ref()?;
    let binding = match &declarator.id {
        BindingPattern::BindingIdentifier(id) => id.name.to_string(),
        _ => return None,
    };
    let call = match unwrap_type_assertions(init) {
        Expression::CallExpression(call) => call.as_ref(),
        _ => return None,
    };
    try_walk_chain(call, binding, builders)
}

pub fn terminal_kind(method_name: &str) -> Option<TerminalKind> {
    match method_name {
        "asElement" => Some(TerminalKind::AsElement),
        "asPart" => Some(TerminalKind::AsPart),
        "asComponent" => Some(TerminalKind::AsComponent),
        "asClass" => Some(TerminalKind::AsClass),
        _ => None,
    }
}

fn try_walk_chain(
    call: &CallExpression<'_>,
    binding: String,
    builders: &StagedBuilders<'_, '_>,
) -> Option<WalkedChain> {
    let (object, method_name) = match_static_member(&call.callee)?;

    let terminal = terminal_kind(method_name)?;

    let mut stages = Vec::new();
    let mut extractable = true;
    let mut bail_reason: Option<String> = None;

    let tag = match extract_terminal_arg(call, &terminal) {
        TerminalArg::Resolved(tag) => tag,
        TerminalArg::Unresolvable(reason) => {
            extractable = false;
            bail_reason = Some(format!("{}: {}", method_name, reason));
            String::new()
        }
    };
    let (forward, target) = match terminal {
        TerminalKind::AsComponent => {
            let forward = extract_forward(call).unwrap_or_else(|reason| {
                extractable = false;
                bail_reason.get_or_insert(format!("asComponent options: {reason}"));
                None
            });
            let target = call.arguments.first().map(|argument| {
                let span = oxc::span::GetSpan::span(argument);
                (span.start, span.end)
            });
            (forward, target)
        }
        _ => (None, None),
    };
    let mut has_extend_marker = false;
    let chain_end = call.span;

    let (chain_start, root, followed_builder) = walk_chain_backwards(
        object,
        &mut stages,
        &mut extractable,
        &mut bail_reason,
        &mut has_extend_marker,
        builders,
    )?;

    let (extends_from, member_parent) = match root {
        ChainRoot::Identifier(name) if has_extend_marker => (Some(name), None),
        ChainRoot::Identifier(_) if !stages.is_empty() => (None, None),
        ChainRoot::Member { object, member } if has_extend_marker => (
            Some(format!("{object}.{member}")),
            Some(MemberParentExtension { binding: binding.clone(), object, member, start: chain_start }),
        ),
        ChainRoot::Member { object, member } if !stages.is_empty() && !object.contains('.') => {
            return Some(WalkedChain::MemberRooted(MemberRootedChain {
                binding,
                object,
                member,
                start: chain_start,
            }));
        }
        ChainRoot::Identifier(_) | ChainRoot::Member { .. } => return None,
    };

    stages.reverse();

    let chain = ChainDescriptor {
        binding,
        terminal,
        tag,
        stages,
        extractable,
        bail_reason,
        span: (chain_start, chain_end.end),
        extends_from,
        followed_builder,
        forward,
        target,
    };
    Some(match member_parent {
        Some(extension) => WalkedChain::MemberParent(extension, chain),
        None => WalkedChain::Chain(chain),
    })
}

fn walk_chain_backwards(
    expr: &Expression<'_>,
    stages: &mut Vec<ChainStage>,
    extractable: &mut bool,
    bail_reason: &mut Option<String>,
    has_extend_marker: &mut bool,
    builders: &StagedBuilders<'_, '_>,
) -> Option<(u32, ChainRoot, Option<String>)> {
    match expr {
        Expression::Identifier(id) => match builders.get(id.name.as_str()) {
            Some(&(init, (_, declared_end), _))
                if declared_end <= id.span.start && !*has_extend_marker =>
            {
                let (_, root, _) = walk_chain_backwards(
                    init,
                    stages,
                    extractable,
                    bail_reason,
                    has_extend_marker,
                    builders,
                )?;
                Some((id.span.start, root, Some(id.name.to_string())))
            }
            _ => Some((id.span.start, ChainRoot::Identifier(id.name.to_string()), None)),
        },
        Expression::StaticMemberExpression(member) => Some((
            member.span.start,
            ChainRoot::Member {
                object: static_member_path(&member.object)?,
                member: member.property.name.to_string(),
            },
            None,
        )),
        Expression::CallExpression(call) => {
            let (object, method_name) = match_static_member(&call.callee)?;

            if method_name == "extend" {
                if call.arguments.is_empty() {
                    *has_extend_marker = true;
                } else {
                    *extractable = false;
                    if bail_reason.is_none() {
                        *bail_reason = Some("extend with arguments is not supported".to_string());
                    }
                }
            } else {
                if BAIL_METHODS.contains(&method_name) {
                    *extractable = false;
                    if bail_reason.is_none() {
                        *bail_reason = Some(format!("{} stage not supported", method_name));
                    }
                }
                if CHAIN_METHODS.contains(&method_name) || BAIL_METHODS.contains(&method_name) {
                    if let Some(arg_span) = first_arg_span(call) {
                        let second_arg_span = if method_name == "compound" {
                            second_arg_span_fn(call)
                        } else {
                            None
                        };
                        let method_at = match &call.callee {
                            Expression::StaticMemberExpression(member) => member.property.span.start,
                            _ => arg_span.start,
                        };
                        stages.push(ChainStage {
                            method: method_name.to_string(),
                            arg_span: (arg_span.start, arg_span.end),
                            second_arg_span: second_arg_span.map(|s| (s.start, s.end)),
                            method_at,
                            keys: stage_keys(method_name, call.arguments.first().and_then(|arg| arg.as_expression())),
                        });
                    }
                } else {
                    *extractable = false;
                    if bail_reason.is_none() {
                        *bail_reason = Some(format!("unknown chain method: {}", method_name));
                    }
                }
            }

            walk_chain_backwards(object, stages, extractable, bail_reason, has_extend_marker, builders)
        }
        other => match unwrap_type_assertions(other) {
            name @ Expression::Identifier(_) => {
                let (_, root, followed) =
                    walk_chain_backwards(name, stages, extractable, bail_reason, has_extend_marker, builders)?;
                Some((oxc::span::GetSpan::span(other).start, root, followed))
            }
            _ => None,
        },
    }
}
