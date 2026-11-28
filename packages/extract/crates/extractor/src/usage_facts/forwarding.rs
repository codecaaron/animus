use oxc::ast::ast::{
    AssignmentOperator, AssignmentTarget, BindingPattern, CallExpression, Class, Expression, Function,
    IdentifierReference, ImportDeclarationSpecifier, JSXElement, JSXElementName, MethodDefinitionKind,
    ObjectPropertyKind, Program, PropertyKey, PropertyKind, Statement, StaticMemberExpression,
};
use oxc::ast::AstKind;
use oxc::ast_visit::Visit;
use oxc::semantic::{ScopeId, Scoping, SymbolFlags, SymbolId};
use oxc::span::{GetSpan, Span};
use oxc::syntax::operator::{BinaryOperator, UnaryOperator};
use rustc_hash::{FxHashMap, FxHashSet};
use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet};
use std::rc::Rc;

use super::{
    is_erased_wrapper, ComponentBody, jsx_member_path, jsx_member_root, tag_origin, ElementConst, Inputs, IntrinsicPatch, MemberEffect,
    OpaqueCall, OpaqueTag, Polymorphic, PropKey, PropReach, SiteShape, SpreadArg, TagOrigin,
};
use crate::chain_walk::{unwrap_type_assertions, ChainDescriptor};
use crate::eval::js_number_key;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum InPlace {
    Rendered,
    Returned,
    Primitive,
    Discarded,
    Bound,
    KeptByReact,
    Builtin,
    Builder,
    Exported,
    Instance,
    Received,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct Held {
    inputs: Inputs<Name>,
    hookable: bool,
    tags: BTreeSet<Name>,
    imports: BTreeSet<SymbolId>,
}

type Name = u32;

#[derive(Default)]
struct Names {
    ids: FxHashMap<String, Name>,
    texts: Vec<String>,
}

impl Names {
    fn id(&mut self, name: &str) -> Name {
        if let Some(id) = self.ids.get(name) {
            return *id;
        }
        let id = self.texts.len() as Name;
        self.ids.insert(name.to_string(), id);
        self.texts.push(name.to_string());
        id
    }

    fn text(&self, id: Name) -> &str {
        &self.texts[id as usize]
    }

    fn texts(&self, ids: &BTreeSet<Name>) -> BTreeSet<String> {
        ids.iter().map(|id| self.text(*id).to_string()).collect()
    }
}

impl Held {
    fn is_empty(&self) -> bool {
        !self.inputs.any() && !self.has_elements()
    }

    fn has_elements(&self) -> bool {
        !self.tags.is_empty() || !self.imports.is_empty()
    }

    fn join(&mut self, other: &Held) -> bool {
        let inputs = if matches!((&self.inputs, &other.inputs), (Inputs::Named(_), Inputs::AllBut(_)) | (Inputs::AllBut(_), Inputs::Named(_))) {
            self.inputs = Inputs::Every;
            true
        } else {
            self.inputs.join(&other.inputs)
        };
        let mut grew = inputs || (!self.hookable && other.hookable);
        self.hookable |= other.hookable;
        for tag in &other.tags {
            grew |= self.tags.insert(*tag);
        }
        for import in &other.imports {
            grew |= self.imports.insert(*import);
        }
        grew
    }

    fn elements(&self) -> Held {
        Held { inputs: Inputs::None, hookable: self.hookable, tags: self.tags.clone(), imports: self.imports.clone() }
    }

    fn hooked(&self) -> Held {
        Held { hookable: true, ..self.clone() }
    }

    fn runs_hooks(&self) -> bool {
        self.hookable || self.inputs.any()
    }

    const INPUTS: Held = Held { inputs: Inputs::Every, hookable: false, tags: BTreeSet::new(), imports: BTreeSet::new() };

    fn member(&self, name: Name) -> Held {
        Held { inputs: self.inputs.member(name), ..self.clone() }
    }
}

enum Callee {
    Kept(InPlace),
    Converts { callbacks: bool },
    PassThrough { calls: &'static [usize] },
    State(Vec<SymbolId>),
    ClassState,
    Named(String),
    Local(ScopeId),
    HeldArray { callee: String, array: String },
    Stores(Option<SymbolId>),
    Unknown,
}

const ARRAY_READ_METHODS: [&str; 27] = [
    "at", "concat", "entries", "every", "filter", "find", "findIndex", "findLast", "findLastIndex", "flat", "flatMap",
    "forEach", "includes", "indexOf", "join", "keys", "lastIndexOf", "map", "reduce", "reduceRight", "slice", "some",
    "toReversed", "toSorted", "toSpliced", "values", "with",
];

const ARRAY_CALLBACK_METHODS: [(&str, usize); 12] = [
    ("every", 2), ("filter", 2), ("find", 2), ("findIndex", 2), ("findLast", 2), ("findLastIndex", 2),
    ("flatMap", 2), ("forEach", 2), ("map", 2), ("some", 2), ("reduce", 3), ("reduceRight", 3),
];

pub(super) const NATIVE_CONSTRUCTORS: [&str; 33] = [
    "Object", "Function", "Array", "String", "Number", "Boolean", "Symbol", "BigInt", "Date", "RegExp", "Map", "Set", "WeakMap", "WeakSet",
    "WeakRef", "Promise", "ArrayBuffer", "DataView", "Uint8Array", "Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError",
    "EvalError", "URIError", "AggregateError", "Node", "Element", "HTMLElement", "SVGElement", "Event", "Window",
];

const NEW_ARRAY_METHODS: [&str; 8] = ["filter", "map", "slice", "concat", "flat", "flatMap", "toSorted", "toReversed"];

const ARRAY_WRITE_METHODS: [&str; 4] = ["push", "unshift", "splice", "fill"];

const HOOK_KEYS: [&str; 9] =
    ["toString", "valueOf", "toLocaleString", "toJSON", "then", "__proto__", "@@iterator", "$$typeof", "_init"];

const INTRINSICS: [&str; 14] = [
    "Array", "Object", "Function", "String", "Number", "Boolean", "Symbol", "Promise", "Map", "Set", "RegExp",
    "Iterator", "Date", "Error",
];

const READ_GLOBALS: [&str; 1] = ["Boolean"];

const CONVERTING_GLOBALS: [&str; 9] = [
    "String", "Number", "isNaN", "isFinite", "parseInt", "parseFloat", "encodeURIComponent", "decodeURIComponent", "Symbol",
];

const SCHEDULING_GLOBALS: [&str; 5] = ["setTimeout", "setInterval", "queueMicrotask", "requestAnimationFrame", "requestIdleCallback"];

const MATH_METHODS: [&str; 37] = [
    "abs", "acos", "acosh", "asin", "asinh", "atan", "atan2", "atanh", "cbrt", "ceil", "clz32", "cos", "cosh", "exp", "expm1",
    "f16round", "floor", "fround", "hypot", "imul", "log", "log10", "log1p", "log2", "max", "min", "pow", "random", "round",
    "sign", "sin", "sinh", "sqrt", "sumPrecise", "tan", "tanh", "trunc",
];

const CONSOLE_METHODS: [&str; 21] = [
    "assert", "clear", "count", "countReset", "debug", "dir", "dirxml", "error", "group", "groupCollapsed", "groupEnd", "info",
    "log", "table", "time", "timeEnd", "timeLog", "timeStamp", "trace", "warn", "profile",
];

const TRUSTED_STATICS: [&str; 8] = ["is", "fromEntries", "isArray", "of", "from", "isFinite", "isNaN", "stringify"];

const TRUSTED_NAMESPACES: [&str; 4] = ["Math", "JSON", "Reflect", "console"];

const TRUSTED_GLOBALS: [&str; 9] = ["Math", "JSON", "Reflect", "console", "React", "ReactDOM", "Proxy", "WeakMap", "WeakSet"];

fn trusted_global(name: &str) -> bool {
    [&TRUSTED_GLOBALS[..], &INTRINSICS, &GLOBAL_OBJECTS, &READ_GLOBALS, &CONVERTING_GLOBALS, &SCHEDULING_GLOBALS]
        .iter()
        .any(|names| names.contains(&name))
}

pub(super) const GLOBAL_OBJECTS: [&str; 7] = ["globalThis", "window", "self", "global", "top", "parent", "frames"];

#[derive(Default)]
pub(super) struct Records {
    pub calls: Vec<OpaqueCall>,
    pub tags: Vec<OpaqueTag>,
    pub element_consts: BTreeMap<String, ElementConst>,
    pub held_arrays: BTreeSet<String>,
    pub misused_imports: BTreeSet<String>,
    pub classes: BTreeSet<String>,
    pub patches_intrinsics: Option<IntrinsicPatch>,
    pub outside_let_goes: Vec<(u32, String)>,
    pub keyed_stores: Vec<(u32, String)>,
    pub untraced_stores: Vec<(u32, String)>,
    pub rewrites_object: bool,
    pub child_cloners: BTreeMap<String, bool>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
enum Key {
    Held(SymbolId),
    Returns(ScopeId),
    Arguments(ScopeId),
    Receiver(u32),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
enum Unit {
    Statement(usize),
    Function(u32),
}

#[derive(Clone)]
struct Context<'a> {
    function: FunctionNode<'a>,
    ancestors: Vec<AstKind<'a>>,
    depth: usize,
    class: Vec<u32>,
    top: Rc<[String]>,
}

#[derive(Clone, Copy)]
enum FunctionNode<'a> {
    Function(&'a Function<'a>, oxc::syntax::scope::ScopeFlags),
    Arrow(&'a oxc::ast::ast::ArrowFunctionExpression<'a>),
}

pub(super) fn forwarding<'a>(
    program: &Program<'a>,
    scoping: &Scoping,
    chains: &[&ChainDescriptor],
    exported: &FxHashSet<&str>,
    aliases: &super::LocalAliases,
    identity_records: &FxHashSet<SymbolId>,
) -> Records {
    let mut module = Module::of(program, scoping, chains, exported);
    module.aliases = aliases.elements.clone();
    module.identity_records = identity_records.clone();
    let tops: Vec<Rc<[String]>> = program.body.iter().map(|statement| top_level_names(statement).into()).collect();
    let mut contexts: FxHashMap<u32, Context<'a>> = FxHashMap::default();
    let mut readers: FxHashMap<Key, FxHashSet<Unit>> = FxHashMap::default();
    let mut pending: Vec<Unit> = Vec::new();
    let mut queued: FxHashSet<Unit> = FxHashSet::default();
    let mut first = (0..program.body.len()).map(Unit::Statement);
    while let Some(unit) = first.next().or_else(|| pending.pop()) {
        queued.remove(&unit);
        module.unit = unit;
        match unit {
            Unit::Statement(index) => {
                let mut walk = Walk::new(&mut module, &mut contexts, Rc::clone(&tops[index]), Vec::new(), 0, Vec::new());
                walk.visit_statement(&program.body[index]);
            }
            Unit::Function(start) => {
                let Context { function, ancestors, depth, class, top } = contexts[&start].clone();
                let mut walk = Walk::new(&mut module, &mut contexts, top, ancestors, depth, class);
                match function {
                    FunctionNode::Function(function, flags) => walk.visit_function(function, flags),
                    FunctionNode::Arrow(arrow) => walk.visit_arrow_function_expression(arrow),
                }
            }
        }
        let reads = std::mem::take(&mut module.reads);
        for (reader, key) in reads.keys() {
            readers.entry(*key).or_default().insert(*reader);
        }
        for (key, at) in std::mem::take(&mut module.changed) {
            for reader in readers.get(&key).into_iter().flatten() {
                let stale = reads.get(&(*reader, key)).is_none_or(|read| *read < at);
                if stale && queued.insert(*reader) {
                    pending.push(*reader);
                }
            }
        }
    }
    module.finish()
}

struct Module<'s> {
    scoping: &'s Scoping,
    sources: FxHashMap<SymbolId, String>,
    namespaces: FxHashSet<SymbolId>,
    react: super::ReactImports,
    chain_spans: Vec<(u32, u32)>,
    arrays: Arrays,
    params: FxHashMap<ScopeId, Vec<SymbolId>>,
    param_inputs: FxHashMap<ScopeId, Vec<(SymbolId, ParamInput)>>,
    props_params: FxHashSet<SymbolId>,
    as_types: FxHashSet<SymbolId>,
    caller_params: FxHashSet<SymbolId>,
    as_child_params: FxHashSet<SymbolId>,
    reshaped_beyond_clones: FxHashSet<SymbolId>,
    slot_renders: FxHashSet<SymbolId>,
    child_cloners: BTreeMap<String, bool>,
    call_consts: FxHashMap<SymbolId, SymbolId>,
    functions: FxHashMap<SymbolId, ScopeId>,
    in_place: FxHashSet<SymbolId>,
    reshaped: FxHashSet<SymbolId>,
    setters: FxHashMap<SymbolId, Vec<SymbolId>>,
    hook_states: FxHashMap<u32, Vec<SymbolId>>,
    bound: FxHashSet<ScopeId>,
    classes: FxHashMap<u32, ClassFacts>,
    hookable_objects: FxHashSet<u32>,
    held: FxHashMap<SymbolId, Held>,
    returns: FxHashMap<ScopeId, Held>,
    arguments: FxHashMap<ScopeId, Held>,
    element_tags: FxHashMap<u32, BTreeSet<Name>>,
    aliases: FxHashMap<u32, Vec<(String, TagOrigin)>>,
    identity_records: FxHashSet<SymbolId>,
    names: Names,
    roots: FxHashSet<ScopeId>,
    unit: Unit,
    reads: FxHashMap<(Unit, Key), u64>,
    changed: Vec<(Key, u64)>,
    clock: u64,
    sinks: BTreeMap<(u32, Option<String>, Option<String>), Reached>,
    receivers: BTreeMap<u32, Receiver>,
    default: Held,
    patches_intrinsics: Option<IntrinsicPatch>,
    outside_let_goes: Vec<(u32, String)>,
    keyed_stores: Vec<(u32, String)>,
    untraced_stores: Vec<(u32, String)>,
    rewrites_object: bool,
    class_names: BTreeSet<String>,
}

struct Reached {
    top: Rc<[String]>,
    held: Held,
}

struct Receiver {
    tag: String,
    origin: TagOrigin,
    also: Vec<(String, TagOrigin)>,
    polymorphic: Polymorphic,
    site: SiteShape,
    exposed: bool,
    reached: Reached,
    props: BTreeMap<WalkProp, Held>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum WalkProp {
    Children,
    Named(Name),
    Spread,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Base {
    None,
    React,
    Other(Option<String>),
}

struct ClassFacts {
    base: Base,
    methods: FxHashMap<String, ScopeId>,
    members: FxHashSet<String>,
    accessors: FxHashSet<String>,
    written: FxHashSet<String>,
    this_escapes: bool,
    sealed: bool,
}

impl ClassFacts {
    fn closed(&self) -> bool {
        self.sealed && !self.this_escapes && matches!(self.base, Base::None | Base::React)
    }

    fn own_method(&self, name: &str) -> Option<ScopeId> {
        let unchanged = self.closed()
            && !self.written.contains(name)
            && !self.members.contains(name);
        self.methods.get(name).copied().filter(|_| unchanged)
    }

    fn react_state(&self) -> bool {
        let untouched = ["setState", "forceUpdate"]
            .iter()
            .all(|name| !self.methods.contains_key(*name) && !self.members.contains(*name) && !self.written.contains(*name));
        self.base == Base::React && self.closed() && untouched
    }

    fn plain_store(&self, name: &str) -> bool {
        self.closed() && !self.accessors.contains(name)
    }
}

impl<'s> Module<'s> {
    fn of(program: &Program<'_>, scoping: &'s Scoping, chains: &[&ChainDescriptor], exported: &FxHashSet<&str>) -> Self {
        let mut sources = FxHashMap::default();
        let mut namespaces = FxHashSet::default();
        let mut held = FxHashMap::default();
        let mut slot_renders = FxHashSet::default();
        for statement in &program.body {
            let Statement::ImportDeclaration(import) = statement else { continue };
            for specifier in import.specifiers.iter().flatten() {
                let Some(symbol) = specifier.local().symbol_id.get() else { continue };
                let source = animus_system_loader::specifier_text(import.source.value);
                sources.insert(symbol, source.to_string());
                if super::is_animus_system_specifier(&source)
                    && matches!(specifier, ImportDeclarationSpecifier::ImportSpecifier(named) if named.imported.name() == "renderAsChild")
                {
                    slot_renders.insert(symbol);
                }
                if matches!(specifier, ImportDeclarationSpecifier::ImportNamespaceSpecifier(_)) {
                    namespaces.insert(symbol);
                }
                if !REACT_MODULES.contains(&source.as_ref()) {
                    let imports = BTreeSet::from([symbol]);
                    held.insert(symbol, Held { imports, ..Held::default() });
                }
            }
        }
        let react = super::ReactImports::from(program, scoping, &REACT_MODULES);
        let react_imports = sources.iter().filter(|(_, source)| REACT_MODULES.contains(&source.as_str())).map(|(symbol, _)| *symbol).collect();
        let mut declarations = Declarations::new(scoping, &react, react_imports, &slot_renders);
        declarations.visit_program(program);
        declarations.settle_bound_reads();
        let uses = declarations.decided_uses();
        let arrays = Arrays::of(scoping, &declarations, &uses, &sources, &namespaces, exported);
        let exported_classes: FxHashSet<u32> = program
            .body
            .iter()
            .filter_map(|statement| match statement {
                Statement::ExportDeclaration(export) => match &export.declaration {
                    oxc::ast::ast::Declaration::ClassDeclaration(class) => Some(class.span.start),
                    _ => None,
                },
                Statement::ExportDefaultDeclaration(export) => match &export.declaration {
                    oxc::ast::ast::ExportDefaultDeclarationKind::ClassDeclaration(class) => Some(class.span.start),
                    _ => None,
                },
                _ => None,
            })
            .collect();
        for (symbol, class) in &declarations.class_bindings {
            let references = scoping.get_resolved_reference_ids(*symbol).len();
            let tags = declarations.tag_references.get(symbol).copied().unwrap_or(0);
            if let Some(facts) = declarations.classes.get_mut(class) {
                facts.sealed =
                    !exported_classes.contains(class) && !exported.contains(scoping.symbol_name(*symbol)) && references == tags;
            }
        }
        let arrays_named = declarations
            .named_stores
            .iter()
            .filter(|symbol| declarations.module_arrays.contains(symbol) || declarations.local_arrays.contains(symbol));
        for symbol in declarations.hookable_bindings.iter().chain(arrays_named) {
            held.entry(*symbol).or_insert_with(Held::default).hookable = true;
        }
        let reexports_react = program.body.iter().find_map(|statement| match statement {
            Statement::ExportFromDeclaration(export) if export.source.value.as_str().is_some_and(|source| REACT_MODULES.contains(&source)) => {
                Some(export.span.start)
            }
            Statement::ExportAllDeclaration(export) if export.source.value.as_str().is_some_and(|source| REACT_MODULES.contains(&source)) => {
                Some(export.span.start)
            }
            _ => None,
        });
        let may_hold_prototype = |symbol: SymbolId| {
            let flags = scoping.symbol_flags(symbol);
            !declarations.literal_bindings.contains(&symbol) && (!declares_itself(flags, SymbolFlags::Function | SymbolFlags::Class) || crate::identity::reassigned(scoping, symbol))
        };
        let redirected = declarations.built_in_writes.iter().filter(|(symbol, _)| may_hold_prototype(**symbol)).map(|(_, at)| *at).min();
        let unsourced = declarations.outside_let_goes.iter().find(|(_, import)| !sources.contains_key(import)).map(|(at, _)| *at);
        let patches_intrinsics = declarations
            .patches_intrinsics
            .or(reexports_react.map(|at| IntrinsicPatch { at, rule: "react-reexport" }))
            .or(redirected.map(|at| IntrinsicPatch { at, rule: "prototype-name-write" }))
            .or(unsourced.map(|at| IntrinsicPatch { at, rule: "trusted-let-go" }));
        let default_class = program.body.iter().any(|statement| {
            matches!(statement, Statement::ExportDefaultDeclaration(export) if matches!(&export.declaration,
                oxc::ast::ast::ExportDefaultDeclarationKind::ClassDeclaration(_) | oxc::ast::ast::ExportDefaultDeclarationKind::ClassExpression(_)))
        });
        let class_names = declarations
            .class_bindings
            .keys()
            .filter(|symbol| scoping.symbol_scope_id(**symbol) == scoping.root_scope_id())
            .map(|symbol| scoping.symbol_name(*symbol).to_string())
            .chain(default_class.then(|| "default".to_string()))
            .collect();
        let outside_let_goes =
            declarations.outside_let_goes.iter().filter_map(|(at, import)| Some((*at, sources.get(import)?.clone()))).collect();
        let mut first: FxHashMap<&str, u32> = FxHashMap::default();
        for (key, at, _) in declarations.untraced_stores.iter().filter(|(_, _, binding)| binding.is_none_or(&may_hold_prototype)) {
            first.entry(key.as_ref()).and_modify(|first| *first = (*first).min(*at)).or_insert(*at);
        }
        let mut untraced_stores: Vec<(u32, String)> = first.into_iter().map(|(key, at)| (at, key.to_string())).collect();
        untraced_stores.sort_unstable();
        let Declarations {
            params, param_inputs, functions, in_place, reshaped, reshaped_beyond_clones, setters, hook_states, classes, hookable_objects, keyed_stores,
            rewrites_object, mut call_consts, beyond_spreads, ..
        } = declarations;
        call_consts.retain(|symbol, _| {
            !beyond_spreads.contains(symbol)
                && !(scoping.symbol_scope_id(*symbol) == scoping.root_scope_id() && exported.contains(scoping.symbol_name(*symbol)))
        });
        Module {
            scoping,
            sources,
            namespaces,
            react,
            chain_spans: chains.iter().map(|chain| chain.span).collect(),
            arrays,
            params,
            slot_renders,
            child_cloners: BTreeMap::new(),
            call_consts,
            props_params: FxHashSet::default(),
            as_types: FxHashSet::default(),
            caller_params: FxHashSet::default(),
            as_child_params: FxHashSet::default(),
            reshaped_beyond_clones,
            param_inputs,
            bound: functions.values().copied().collect(),
            functions,
            in_place,
            reshaped,
            setters,
            hook_states,
            classes,
            hookable_objects,
            held,
            returns: FxHashMap::default(),
            arguments: FxHashMap::default(),
            element_tags: FxHashMap::default(),
            aliases: FxHashMap::default(),
            identity_records: FxHashSet::default(),
            names: Names::default(),
            roots: FxHashSet::default(),
            unit: Unit::Statement(0),
            reads: FxHashMap::default(),
            changed: Vec::new(),
            clock: 0,
            sinks: BTreeMap::new(),
            receivers: BTreeMap::new(),
            default: Held::default(),
            patches_intrinsics,
            outside_let_goes,
            keyed_stores,
            untraced_stores,
            rewrites_object,
            class_names,
        }
    }

    fn grew(&mut self, key: Key) {
        self.clock += 1;
        self.changed.push((key, self.clock));
    }

    fn hold(&mut self, symbol: SymbolId, value: &Held) {
        if self.held.entry(symbol).or_default().join(value) {
            self.grew(Key::Held(symbol));
        }
    }

    fn note_read(&mut self, key: Key) {
        self.reads.entry((self.unit, key)).or_insert(self.clock);
    }

    fn read(&mut self, symbol: SymbolId) -> Held {
        self.note_read(Key::Held(symbol));
        self.held.get(&symbol).cloned().unwrap_or_default()
    }

    fn hold_pattern(&mut self, pattern: &BindingPattern<'_>, value: &Held) {
        match pattern {
            BindingPattern::ObjectPattern(object) if matches!(value.inputs, Inputs::AllBut(_)) => {
                let mut named = BTreeSet::new();
                for property in &object.properties {
                    let held = match (property.computed, crate::eval::property_name(&property.key)) {
                        (false, Some(key)) => {
                            let name = self.names.id(&key);
                            named.insert(name);
                            value.member(name)
                        }
                        _ => value.clone(),
                    };
                    self.hold_pattern(&property.value, &held);
                }
                if let Some(rest) = &object.rest {
                    let mut held = value.clone();
                    if let Inputs::AllBut(except) = &mut held.inputs {
                        std::sync::Arc::make_mut(except).extend(named);
                    }
                    self.hold_pattern(&rest.argument, &held);
                }
            }
            BindingPattern::AssignmentPattern(assignment) => self.hold_pattern(&assignment.left, value),
            pattern => {
                for symbol in bindings(pattern) {
                    self.hold(symbol, value);
                }
            }
        }
    }

    fn give_back(&mut self, scope: ScopeId, value: &Held) {
        if self.returns.entry(scope).or_default().join(value) {
            self.grew(Key::Returns(scope));
        }
    }

    fn returned_by(&mut self, scope: ScopeId) -> Option<Held> {
        self.note_read(Key::Returns(scope));
        self.returns.get(&scope).cloned()
    }

    fn component_tag<'n, 'a>(&self, name: &'n JSXElementName<'a>) -> Option<(String, Option<&'n IdentifierReference<'a>>)> {
        let (tag, root) = match name {
            JSXElementName::IdentifierReference(id) => (id.name.to_string(), Some(&**id)),
            JSXElementName::MemberExpression(member) => (jsx_member_path(member)?, jsx_member_root(member)),
            _ => return None,
        };
        (!root.is_some_and(|root| self.react(root))).then_some((tag, root))
    }

    fn is_component_tag(&self, name: &JSXElementName<'_>) -> bool {
        match name {
            JSXElementName::IdentifierReference(id) => !self.react(id),
            JSXElementName::MemberExpression(member) => {
                jsx_member_root(member).is_none_or(|root| !self.react(root)) && jsx_member_path(member).is_some()
            }
            _ => false,
        }
    }

    fn built_array(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::ArrayExpression(_) => true,
            Expression::Identifier(id) => self.symbol(id).is_some_and(|symbol| self.arrays.built.contains(&symbol)),
            _ => false,
        }
    }

    fn top_join(&mut self, name: &str, value: &Held) {
        if !value.has_elements() {
            return;
        }
        let elements = value.elements();
        match self.scoping.get_root_binding(name.into()) {
            Some(symbol) => self.hold(symbol, &elements),
            None => {
                self.default.join(&elements);
            }
        }
    }

    fn taint(&mut self, scope: ScopeId, value: &Held) {
        if self.arguments.entry(scope).or_default().join(value) {
            self.grew(Key::Arguments(scope));
        }
        for index in 0..self.params.get(&scope).map_or(0, Vec::len) {
            let symbol = self.params[&scope][index];
            self.hold(symbol, value);
        }
    }

    fn seed_inputs(&mut self, scope: ScopeId) {
        if self.arguments.entry(scope).or_default().join(&Held::INPUTS) {
            self.grew(Key::Arguments(scope));
        }
        for index in 0..self.param_inputs.get(&scope).map_or(0, Vec::len) {
            let (symbol, input) = self.param_inputs[&scope][index].clone();
            match input {
                ParamInput::Props => self.props_params.insert(symbol),
                ParamInput::AsType => self.as_types.insert(symbol),
                ParamInput::AsChild => self.as_child_params.insert(symbol),
                _ => false,
            };
            if input.caller() {
                self.caller_params.insert(symbol);
            }
            let inputs = match input {
                ParamInput::Props => Inputs::all(),
                ParamInput::Every => Inputs::Every,
                ParamInput::AsType => Inputs::named(BTreeSet::from([self.names.id("as")])),
                ParamInput::AsChild => Inputs::named(BTreeSet::from([self.names.id("asChild")])),
                ParamInput::Named { key, .. } => Inputs::named(BTreeSet::from([self.names.id(&key)])),
                ParamInput::Rest(named) => Inputs::all_but(named.iter().map(|name| self.names.id(name)).collect()),
            };
            self.hold(symbol, &Held { inputs, ..Held::default() });
        }
    }

    fn sink(&mut self, at: u32, callee: Option<String>, held_array: Option<String>, top: &Rc<[String]>, value: &Held) {
        let entry = self.sinks.entry((at, callee, held_array)).or_insert_with(|| Reached { top: Rc::clone(top), held: Held::default() });
        entry.held.join(value);
    }

    fn symbol(&self, id: &IdentifierReference<'_>) -> Option<SymbolId> {
        super::symbol_of(self.scoping, id)
    }

    fn at_root(&self, symbol: SymbolId) -> bool {
        self.scoping.symbol_scope_id(symbol) == self.scoping.root_scope_id()
    }

    fn react(&self, id: &IdentifierReference<'_>) -> bool {
        match self.symbol(id) {
            Some(symbol) => self.react.functions.contains_key(&symbol) || self.react.namespaces.contains(&symbol),
            None => id.name == "React",
        }
    }

    fn react_name(&self, id: &IdentifierReference<'_>) -> Option<&str> {
        self.symbol(id).and_then(|symbol| self.react.functions.get(&symbol)).map(String::as_str)
    }

    fn children(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::Identifier(id) => self.react_name(id) == Some("Children"),
            Expression::StaticMemberExpression(member) => {
                member.property.name == "Children" && matches!(&member.object, Expression::Identifier(id) if self.react_namespace(id))
            }
            _ => false,
        }
    }

    fn react_namespace(&self, id: &IdentifierReference<'_>) -> bool {
        match self.symbol(id) {
            Some(symbol) => self.react.namespaces.contains(&symbol),
            None => id.name == "React",
        }
    }

    fn function_of(&self, id: &IdentifierReference<'_>) -> Option<(Option<String>, Option<ScopeId>)> {
        let symbol = self.symbol(id)?;
        if crate::identity::reassigned(self.scoping, symbol) {
            return None;
        }
        if self.sources.contains_key(&symbol) {
            return (!self.namespaces.contains(&symbol) && !self.react(id)).then(|| (Some(id.name.to_string()), None));
        }
        let scope = self.functions.get(&symbol).copied();
        if self.at_root(symbol) {
            let declared = scope.is_some() || declares_itself(self.scoping.symbol_flags(symbol), SymbolFlags::Function);
            return declared.then(|| (Some(id.name.to_string()), scope));
        }
        scope.map(|scope| (None, Some(scope)))
    }

    fn finish(self) -> Records {
        let (names, scoping) = (&self.names, self.scoping);
        let imported = |held: &Held| {
            let mut imports: Vec<String> = held.imports.iter().map(|symbol| scoping.symbol_name(*symbol).to_string()).collect();
            imports.sort_unstable();
            imports
        };
        let inputs = |held: &Held| held.inputs.map(|name| names.text(*name).to_string());
        let record = |Reached { top, held }: Reached| {
            let forwards_from = if held.inputs.any() { top.to_vec() } else { Vec::new() };
            (names.texts(&held.tags), imported(&held), forwards_from, inputs(&held))
        };
        let calls = self
            .sinks
            .into_iter()
            .filter(|(_, reached)| !reached.held.is_empty())
            .map(|((_, callee, held_array), reached)| {
                let (tags, imported_args, forwards_from, inputs) = record(reached);
                OpaqueCall { callee, held_array, tags, imported_args, forwards_from, inputs }
            })
            .collect();
        let tags = self
            .receivers
            .into_iter()
            .filter(|(_, receiver)| !receiver.reached.held.is_empty())
            .map(|(at, Receiver { tag, origin, also, polymorphic, site, exposed, reached, props })| {
                let key = |key: WalkProp| match key {
                    WalkProp::Children => PropKey::Children,
                    WalkProp::Named(name) => PropKey::Named(names.text(name).to_string()),
                    WalkProp::Spread => PropKey::Spread,
                };
                let (tags, imported_args, forwards_from, whole) = record(reached);
                let props = if props.len() == 1 {
                    let only = props.into_keys().next().map(key).unwrap_or(PropKey::Children);
                    vec![PropReach { key: only, tags: BTreeSet::new(), imported_args: Vec::new(), inputs: whole }]
                } else {
                    props
                        .into_iter()
                        .map(|(prop, held)| PropReach { key: key(prop), tags: names.texts(&held.tags), imported_args: imported(&held), inputs: inputs(&held) })
                        .collect()
                };
                OpaqueTag { tag, origin, also, polymorphic, site, at, exposed, tags, imported_args, forwards_from, props }
            })
            .collect();
        let sources = &self.sources;
        let element_const = |held: &Held| ElementConst { tags: names.texts(&held.tags), imports: imported(held) };
        let mut element_consts: BTreeMap<String, ElementConst> = self
            .held
            .iter()
            .filter(|(symbol, held)| {
                held.has_elements() && scoping.symbol_scope_id(**symbol) == scoping.root_scope_id() && !sources.contains_key(*symbol)
            })
            .map(|(symbol, held)| (scoping.symbol_name(*symbol).to_string(), element_const(held)))
            .collect();
        if self.default.has_elements() {
            element_consts.insert("default".to_string(), element_const(&self.default));
        }
        Records {
            calls,
            tags,
            element_consts,
            held_arrays: self.arrays.held_names,
            misused_imports: self.arrays.misused_imports,
            classes: self.class_names,
            patches_intrinsics: self.patches_intrinsics,
            outside_let_goes: self.outside_let_goes,
            keyed_stores: self.keyed_stores,
            untraced_stores: self.untraced_stores,
            rewrites_object: self.rewrites_object,
            child_cloners: self.child_cloners,
        }
    }
}

fn member_name(key: &PropertyKey<'_>) -> Option<String> {
    match key {
        PropertyKey::PrivateIdentifier(private) => Some(format!("#{}", private.name)),
        key => crate::eval::property_name(key).map(|name| name.to_string()),
    }
}

struct Declarations<'r> {
    scoping: &'r Scoping,
    react: &'r super::ReactImports,
    ancestors: Vec<AstKind<'r>>,
    params: FxHashMap<ScopeId, Vec<SymbolId>>,
    param_inputs: FxHashMap<ScopeId, Vec<(SymbolId, ParamInput)>>,
    arity: FxHashMap<ScopeId, (usize, bool)>,
    uses_arguments: FxHashSet<ScopeId>,
    functions: FxHashMap<SymbolId, ScopeId>,
    in_place: FxHashSet<SymbolId>,
    reshaped: FxHashSet<SymbolId>,
    reshaped_beyond_clones: FxHashSet<SymbolId>,
    slot_renders: &'r FxHashSet<SymbolId>,
    setters: FxHashMap<SymbolId, Vec<SymbolId>>,
    hook_states: FxHashMap<u32, Vec<SymbolId>>,
    module_arrays: FxHashSet<SymbolId>,
    local_arrays: FxHashSet<SymbolId>,
    derived_arrays: FxHashMap<SymbolId, SymbolId>,
    classes: FxHashMap<u32, ClassFacts>,
    class_bindings: FxHashMap<SymbolId, u32>,
    tag_references: FxHashMap<SymbolId, usize>,
    hookable_objects: FxHashSet<u32>,
    hookable_bindings: FxHashSet<SymbolId>,
    named_stores: FxHashSet<SymbolId>,
    literal_bindings: FxHashSet<SymbolId>,
    built_in_writes: FxHashMap<SymbolId, u32>,
    patches_intrinsics: Option<IntrinsicPatch>,
    outside_let_goes: Vec<(u32, SymbolId)>,
    primitive_consts: FxHashSet<SymbolId>,
    number_consts: FxHashSet<SymbolId>,
    string_consts: FxHashMap<SymbolId, &'r str>,
    primitive_functions: FxHashSet<SymbolId>,
    call_consts: FxHashMap<SymbolId, SymbolId>,
    beyond_spreads: FxHashSet<SymbolId>,
    keyed_stores: Vec<(u32, String)>,
    untraced_stores: Vec<(Cow<'r, str>, u32, Option<SymbolId>)>,
    bound_reads: Vec<(u32, SymbolId)>,
    const_flows: Vec<(SymbolId, SymbolId)>,
    bound_arguments: Vec<(u32, SymbolId, usize)>,
    argument_flows: Vec<(SymbolId, SymbolId, usize)>,
    positional_params: FxHashMap<ScopeId, Vec<Option<SymbolId>>>,
    plain_params: FxHashSet<SymbolId>,
    escaping_consts: FxHashSet<SymbolId>,
    rewrites_object: bool,
    react_imports: FxHashSet<SymbolId>,
    uses: Vec<u8>,
    blind_calls: Vec<(SymbolId, &'r str, &'r CallExpression<'r>)>,
    unwritten: Vec<u8>,
    depth: usize,
}

impl<'r> Declarations<'r> {
    fn element_config(&self, span: Span) -> bool {
        let mut up = self.ancestors.iter().rev();
        let (current, parent) = match super::peel_wrappers(span, &mut up) {
            (current, Some(AstKind::SpreadElement(spread))) if spread.argument.span() == current => {
                let Some(AstKind::ObjectExpression(object)) = up.next() else { return false };
                super::peel_wrappers(object.span, &mut up)
            }
            (current, Some(AstKind::ObjectProperty(property))) if !property.computed && property.value.span() == current => {
                let Some(AstKind::ObjectExpression(object)) = up.next() else { return false };
                super::peel_wrappers(object.span, &mut up)
            }
            other => other,
        };
        matches!(parent, Some(AstKind::CallExpression(call))
            if call.arguments.get(1).is_some_and(|argument| argument.span() == current)
                && (matches!(unwrap_type_assertions(&call.callee), Expression::Identifier(callee)
                        if self.symbol(callee).is_some_and(|symbol| self.slot_renders.contains(&symbol)))
                    || self.react.names(self.scoping, &call.callee, &["cloneElement", "createElement"], true)))
    }

    fn new(scoping: &'r Scoping, react: &'r super::ReactImports, react_imports: FxHashSet<SymbolId>, slot_renders: &'r FxHashSet<SymbolId>) -> Self {
        Declarations {
            scoping,
            react,
            slot_renders,
            reshaped_beyond_clones: FxHashSet::default(),
            ancestors: Vec::new(),
            params: FxHashMap::default(),
            param_inputs: FxHashMap::default(),
            arity: FxHashMap::default(),
            uses_arguments: FxHashSet::default(),
            functions: FxHashMap::default(),
            in_place: FxHashSet::default(),
            reshaped: FxHashSet::default(),
            setters: FxHashMap::default(),
            hook_states: FxHashMap::default(),
            module_arrays: FxHashSet::default(),
            local_arrays: FxHashSet::default(),
            derived_arrays: FxHashMap::default(),
            classes: FxHashMap::default(),
            class_bindings: FxHashMap::default(),
            tag_references: FxHashMap::default(),
            hookable_objects: FxHashSet::default(),
            hookable_bindings: FxHashSet::default(),
            named_stores: FxHashSet::default(),
            literal_bindings: FxHashSet::default(),
            built_in_writes: FxHashMap::default(),
            patches_intrinsics: None,
            outside_let_goes: Vec::new(),
            primitive_consts: FxHashSet::default(),
            string_consts: FxHashMap::default(),
            call_consts: FxHashMap::default(),
            beyond_spreads: FxHashSet::default(),
            number_consts: FxHashSet::default(),
            primitive_functions: FxHashSet::default(),
            keyed_stores: Vec::new(),
            untraced_stores: Vec::new(),
            bound_reads: Vec::new(),
            const_flows: Vec::new(),
            bound_arguments: Vec::new(),
            argument_flows: Vec::new(),
            positional_params: FxHashMap::default(),
            plain_params: FxHashSet::default(),
            escaping_consts: FxHashSet::default(),
            rewrites_object: false,
            react_imports,
            uses: vec![0; scoping.symbols_len()],
            blind_calls: Vec::new(),
            unwritten: vec![0; scoping.symbols_len()],
            depth: 0,
        }
    }

    fn decided_uses(&mut self) -> Vec<u8> {
        let mut uses = std::mem::take(&mut self.uses);
        for (symbol, name, call) in std::mem::take(&mut self.blind_calls) {
            let used = if self.callback_blind(name, call) { Use::Read } else { Use::Other };
            uses[symbol.index()] |= used.bit();
        }
        uses
    }

    fn may_hold_array(&mut self, symbol: SymbolId) -> bool {
        let flags = self.scoping.symbol_flags(symbol);
        if flags.intersects(SymbolFlags::Import | SymbolFlags::TypeImport | SymbolFlags::ConstVariable) {
            return true;
        }
        if !flags.intersects(SymbolFlags::Variable) {
            return false;
        }
        let known = &mut self.unwritten[symbol.index()];
        if *known == 0 {
            *known = if crate::identity::reassigned(self.scoping, symbol) { 2 } else { 1 };
        }
        *known == 1
    }

    fn callback_blind(&self, name: &str, call: &CallExpression<'_>) -> bool {
        let Some(&(_, position)) = ARRAY_CALLBACK_METHODS.iter().find(|(method, _)| *method == name) else { return true };
        let scope = match call.arguments.first().and_then(|argument| argument.as_expression()).map(unwrap_type_assertions) {
            None => return true,
            Some(Expression::Identifier(id)) => super::symbol_of(self.scoping, id)
                .filter(|symbol| !crate::identity::reassigned(self.scoping, *symbol))
                .and_then(|symbol| self.functions.get(&symbol).copied()),
            Some(expression) => function_scope(expression),
        };
        scope.is_some_and(|scope| {
            let (count, rest) = self.arity.get(&scope).copied().unwrap_or((usize::MAX, true));
            count <= position && !rest && !self.uses_arguments.contains(&scope)
        })
    }

    fn symbol(&self, id: &IdentifierReference<'_>) -> Option<SymbolId> {
        super::symbol_of(self.scoping, id)
    }

    fn array_source(&self, init: &Expression<'_>) -> Option<SymbolId> {
        let Expression::CallExpression(call) = init else { return None };
        let Expression::StaticMemberExpression(member) = unwrap_type_assertions(&call.callee) else { return None };
        let Expression::Identifier(array) = unwrap_type_assertions(&member.object) else { return None };
        let source = self.symbol(array)?;
        (NEW_ARRAY_METHODS.contains(&member.property.name.as_str())
            && (self.module_arrays.contains(&source) || self.local_arrays.contains(&source)))
        .then_some(source)
    }

    fn declare_params(&mut self, scope: ScopeId, params: &oxc::ast::ast::FormalParameters<'_>) {
        self.params.insert(scope, params.iter_bindings().flat_map(bindings).collect());
        self.param_inputs.insert(scope, param_inputs(params));
        self.arity.insert(scope, (params.items.len(), params.rest.is_some()));
        let positional: Vec<Option<SymbolId>> = params
            .items
            .iter()
            .map(|parameter| match &parameter.pattern {
                BindingPattern::BindingIdentifier(id) => id.symbol_id.get(),
                _ => None,
            })
            .collect();
        self.plain_params.extend(positional.iter().flatten());
        self.positional_params.insert(scope, positional);
    }

    fn count_tag(&mut self, name: &JSXElementName<'_>) {
        if let JSXElementName::IdentifierReference(id) = name {
            if let Some(symbol) = self.symbol(id) {
                *self.tag_references.entry(symbol).or_default() += 1;
            }
        }
    }

    fn logical_assignment(&self, span: Span) -> Option<(Span, usize)> {
        let mut current = span;
        for (depth, kind) in self.ancestors.iter().rev().enumerate() {
            match kind {
                kind if is_erased_wrapper(kind) => current = kind.span(),
                AstKind::AssignmentExpression(assignment) if assignment.left.span() == current && assignment.operator.is_logical() => {
                    return Some((assignment.span, depth + 1));
                }
                _ => return None,
            }
        }
        None
    }

    fn consumption(&self, span: Span, skip: usize) -> Consumption {
        use oxc::syntax::operator::LogicalOperator;
        let mut up = self.ancestors.iter().rev().skip(skip);
        let mut current = span;
        loop {
            let (at, parent) = super::peel_wrappers(current, &mut up);
            current = match parent {
                Some(AstKind::LogicalExpression(logical)) if matches!(logical.operator, LogicalOperator::Coalesce | LogicalOperator::Or) => logical.span,
                Some(AstKind::StaticMemberExpression(member)) if member.object.span() == at => return Self::read_unless_written(member.span, up),
                Some(AstKind::ComputedMemberExpression(member)) if member.object.span() == at => return Self::read_unless_written(member.span, up),
                Some(AstKind::BinaryExpression(binary))
                    if binary.operator == BinaryOperator::Instanceof
                        && !(binary.left.span() == at
                            && matches!(unwrap_type_assertions(&binary.right), Expression::Identifier(id)
                                if NATIVE_CONSTRUCTORS.contains(&id.name.as_str()) && self.symbol(id).is_none())) =>
                {
                    return Consumption::LetGo;
                }
                Some(
                    AstKind::ExpressionStatement(_)
                    | AstKind::BinaryExpression(_)
                    | AstKind::IfStatement(_)
                    | AstKind::WhileStatement(_)
                    | AstKind::DoWhileStatement(_)
                    | AstKind::ForStatement(_),
                ) => return Consumption::Consumed,
                Some(AstKind::UnaryExpression(unary))
                    if matches!(
                        unary.operator,
                        UnaryOperator::Typeof | UnaryOperator::LogicalNot | UnaryOperator::UnaryNegation | UnaryOperator::UnaryPlus | UnaryOperator::BitwiseNot
                    ) =>
                {
                    return Consumption::Consumed;
                }
                Some(AstKind::ConditionalExpression(conditional)) if conditional.test.span() == at => return Consumption::Consumed,
                Some(AstKind::CallExpression(call)) => {
                    let Some(position) = call.arguments.iter().position(|argument| argument.span() == at) else { return Consumption::LetGo };
                    if self.read_only_built_in(&call.callee) {
                        return Consumption::Consumed;
                    }
                    let spread = call.arguments.iter().take(position).any(|argument| argument.is_spread());
                    return match unwrap_type_assertions(&call.callee) {
                        Expression::Identifier(callee) if !spread => self.symbol(callee).map_or(Consumption::LetGo, |function| Consumption::Argument(function, position)),
                        _ => Consumption::LetGo,
                    };
                }
                Some(AstKind::TemplateLiteral(_)) if !matches!(up.next(), Some(AstKind::TaggedTemplateExpression(_))) => {
                    return Consumption::Consumed;
                }
                Some(AstKind::VariableDeclarator(declarator)) => {
                    let exported = matches!((up.next(), up.next()), (Some(AstKind::VariableDeclaration(_)), Some(AstKind::ExportDeclaration(_))));
                    return match &declarator.id {
                        BindingPattern::BindingIdentifier(id) if !exported => id
                            .symbol_id
                            .get()
                            .filter(|symbol| self.scoping.symbol_flags(*symbol).is_const_variable())
                            .map_or(Consumption::LetGo, Consumption::Bound),
                        _ => Consumption::LetGo,
                    };
                }
                _ => return Consumption::LetGo,
            };
        }
    }

    fn read_unless_written<'b>(span: Span, up: impl Iterator<Item = &'b AstKind<'b>>) -> Consumption {
        match super::member_effect(span, up) {
            None => Consumption::Consumed,
            Some(_) => Consumption::LetGo,
        }
    }

    fn read_only_built_in(&self, callee: &Expression<'_>) -> bool {
        match unwrap_type_assertions(callee) {
            Expression::Identifier(id) => matches!(id.name.as_str(), "String" | "Number" | "Boolean") && self.symbol(id).is_none(),
            Expression::StaticMemberExpression(member) => match unwrap_type_assertions(&member.object) {
                Expression::Identifier(object) if self.symbol(object).is_none() => {
                    matches!((object.name.as_str(), member.property.name.as_str()), ("Object", "keys" | "values" | "entries") | ("Array", "isArray"))
                }
                _ => false,
            },
            _ => false,
        }
    }

    fn parameter(&self, function: SymbolId, position: usize) -> Option<SymbolId> {
        let scope = *self.functions.get(&function)?;
        if crate::identity::reassigned(self.scoping, function) || self.uses_arguments.contains(&scope) {
            return None;
        }
        *self.positional_params.get(&scope)?.get(position)?
    }

    fn settle_bound_reads(&mut self) {
        for (at, function, position) in std::mem::take(&mut self.bound_arguments) {
            match self.parameter(function, position) {
                Some(parameter) => self.bound_reads.push((at, parameter)),
                None => self.patch(at, "prototype-use"),
            }
        }
        if self.bound_reads.is_empty() {
            return;
        }
        let mut escaping = std::mem::take(&mut self.escaping_consts);
        for (used, function, position) in std::mem::take(&mut self.argument_flows) {
            match self.parameter(function, position) {
                Some(parameter) => self.const_flows.push((used, parameter)),
                None => {
                    escaping.insert(used);
                }
            }
        }
        let mut into: FxHashMap<SymbolId, Vec<SymbolId>> = FxHashMap::default();
        for (used, initialized) in &self.const_flows {
            into.entry(*initialized).or_default().push(*used);
        }
        let mut pending: Vec<SymbolId> = escaping.iter().copied().collect();
        while let Some(binding) = pending.pop() {
            for used in into.get(&binding).into_iter().flatten() {
                if escaping.insert(*used) {
                    pending.push(*used);
                }
            }
        }
        if let Some(at) = self.bound_reads.iter().find(|(_, binding)| escaping.contains(binding)).map(|(at, _)| *at) {
            self.patch(at, "prototype-use");
        }
    }

    fn reshapes(&self, span: Span) -> bool {
        let mut up = self.ancestors.iter().rev();
        match super::peel_wrappers(span, &mut up) {
            (_, Some(AstKind::BinaryExpression(binary)))
                if matches!(binary.operator, BinaryOperator::StrictEquality | BinaryOperator::StrictInequality) =>
            {
                false
            }
            (current, Some(AstKind::StaticMemberExpression(member))) if member.object.span() == current => {
                matches!(Self::read_unless_written(member.span, up), Consumption::LetGo)
            }
            (current, Some(AstKind::ComputedMemberExpression(member))) if member.object.span() == current => {
                matches!(Self::read_unless_written(member.span, up), Consumption::LetGo)
            }
            _ => true,
        }
    }

    fn member(&mut self, span: Span, object: &Expression<'_>, key: Option<Cow<'r, str>>, computed: bool, bracket: Option<&Expression<'_>>) {
        let name = key.as_deref();
        let index = name.is_none() && bracket.is_some_and(|bracket| self.numeric(bracket));
        let effect = super::member_effect(span, self.ancestors.iter().rev());
        let written = matches!(effect, Some(MemberEffect::Assigned | MemberEffect::Deleted));
        let prototype = match name {
            Some("prototype") => self.intrinsic(object),
            Some("__proto__") => true,
            Some("getPrototypeOf" | "setPrototypeOf") => {
                !self.module_binding(object) && !matches!(self.ancestors.last(), Some(AstKind::CallExpression(call)) if call.callee.span() == span)
            }
            _ => false,
        };
        let global = matches!(unwrap_type_assertions(object), Expression::Identifier(id) if GLOBAL_OBJECTS.contains(&id.name.as_str()) && self.symbol(id).is_none());
        let called = matches!(self.ancestors.last(), Some(AstKind::CallExpression(call)) if call.callee.span() == span)
            || matches!(self.ancestors.last(), Some(AstKind::NewExpression(call)) if call.callee.span() == span);
        let reflection = matches!(unwrap_type_assertions(object), Expression::Identifier(id) if self.symbol(id).is_none() && name.is_some_and(|name| writer(&id.name, name)));
        let unseen = match name {
            Some("eval" | "Function") => global,
            Some("constructor") => called,
            _ => reflection && !called,
        };
        if unseen {
            self.patch(span.start, if reflection && !called { "writer-let-go" } else { "string-code" });
        } else if let (None, false, Some((at, skip))) = (name, index, if written { self.logical_assignment(span) } else { Some((span, 0)) }) {
            match self.consumption(at, skip) {
                Consumption::Consumed => {}
                Consumption::Bound(binding) => self.bound_reads.push((span.start, binding)),
                Consumption::Argument(function, position) => self.bound_arguments.push((span.start, function, position)),
                Consumption::LetGo => self.patch(span.start, "prototype-use"),
            }
        } else if prototype && self.reshapes(span) {
            self.patch(span.start, "prototype-use");
        } else if self.prototype_let_go(span, object, name, index) {
            self.patch(span.start, "prototype-let-go");
        }
        if written {
            if !self.stores_no_trusted_callable(span) || (computed && !self.unshared(object)) {
                self.written_into(object, computed || name.is_some_and(stored_name));
            }
            if let Some(MemberEffect::Assigned) = effect {
                let held = match bracket {
                    Some(Expression::Identifier(id)) => self.symbol(id).and_then(|symbol| self.string_consts.get(&symbol).copied()),
                    _ => None,
                };
                match key.or_else(|| held.map(Cow::Borrowed)) {
                    Some(key) => self.store_key(span.start, object, key),
                    None if self.platform(object) => self.patch(span.start, "unread-key-store"),
                    None => {}
                }
            }
        }
    }

    fn store_key(&mut self, at: u32, object: &Expression<'_>, key: Cow<'r, str>) {
        if !self.unshared(object) && self.maybe_prototype(object) {
            self.keyed_stores.push((at, key.into_owned()));
        } else if let Some(binding) = self.store_root(object) {
            self.untraced_stores.push((key, at, binding));
        }
    }

    fn store_root(&self, object: &Expression<'_>) -> Option<Option<SymbolId>> {
        match unwrap_type_assertions(object) {
            Expression::Identifier(id) => Some(self.symbol(id)),
            Expression::StaticMemberExpression(_) => Some(None),
            _ => None,
        }
    }

    fn unshared(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::ObjectExpression(_)
            | Expression::ArrayExpression(_)
            | Expression::FunctionExpression(_)
            | Expression::ArrowFunctionExpression(_)
            | Expression::ClassExpression(_) => true,
            Expression::Identifier(_) | Expression::StaticMemberExpression(_) => self.platform(object),
            _ => false,
        }
    }

    fn maybe_prototype(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::Identifier(_) => false,
            Expression::StaticMemberExpression(member) => {
                matches!(member.property.name.as_str(), "prototype" | "constructor" | "__proto__") || self.maybe_prototype(&member.object)
            }
            _ => true,
        }
    }

    fn prototype_let_go(&self, span: Span, object: &Expression<'_>, name: Option<&str>, index: bool) -> bool {
        let reaches = match name {
            Some("prototype") => true,
            None => !index && self.reaches_prototypes(object),
            _ => false,
        };
        if reaches && self.let_go(span, 0) {
            return true;
        }
        let called = |call: &&CallExpression<'_>| call.callee.span() == span;
        match (name, self.ancestors.last()) {
            (_, Some(AstKind::CallExpression(call))) if called(call) && self.prototype_value(object) => self.let_go(call.span, 1),
            (Some("call" | "bind" | "apply"), _) => matches!(unwrap_type_assertions(object), Expression::StaticMemberExpression(member)
                if member.property.name == "getPrototypeOf" && !self.module_binding(&member.object)),
            _ => false,
        }
    }

    fn named_global(&self, object: &Expression<'_>, name: &str) -> bool {
        match unwrap_type_assertions(object) {
            Expression::Identifier(id) => id.name == name && self.symbol(id).is_none(),
            Expression::StaticMemberExpression(member) => {
                member.property.name == name
                    && matches!(&member.object, Expression::Identifier(id) if GLOBAL_OBJECTS.contains(&id.name.as_str()) && self.symbol(id).is_none())
            }
            _ => false,
        }
    }

    fn fresh_array(&self, expression: &Expression<'_>) -> bool {
        match unwrap_type_assertions(expression) {
            Expression::ArrayExpression(_) => true,
            Expression::NewExpression(new) => self.named_global(&new.callee, "Array"),
            Expression::CallExpression(call) => match unwrap_type_assertions(&call.callee) {
                Expression::StaticMemberExpression(member) => match member.property.name.as_str() {
                    "keys" | "values" | "entries" => self.named_global(&member.object, "Object"),
                    "from" | "of" => self.named_global(&member.object, "Array"),
                    "filter" | "map" | "slice" | "concat" | "flat" | "flatMap" | "toSorted" | "toReversed" | "fill" => self.fresh_array(&member.object),
                    _ => false,
                },
                _ => false,
            },
            _ => false,
        }
    }

    fn accumulator(
        &self,
        span: Span,
        params: &oxc::ast::ast::FormalParameters<'_>,
        body: ComponentBody<'_, '_>,
    ) -> Option<SymbolId> {
        let (current, Some(AstKind::CallExpression(call))) = super::peel_wrappers(span, &mut self.ancestors.iter().rev()) else {
            return None;
        };
        let reduces = matches!(unwrap_type_assertions(&call.callee), Expression::StaticMemberExpression(member)
            if matches!(member.property.name.as_str(), "reduce" | "reduceRight") && self.fresh_array(&member.object));
        let starts = call.arguments.get(1).and_then(|argument| argument.as_expression()).map(unwrap_type_assertions);
        if !reduces
            || call.arguments.len() != 2
            || call.arguments[0].span() != current
            || !matches!(starts, Some(Expression::ObjectExpression(_) | Expression::ArrayExpression(_)))
        {
            return None;
        }
        let parameter = params.items.first().filter(|parameter| parameter.initializer.is_none())?;
        let BindingPattern::BindingIdentifier(id) = &parameter.pattern else { return None };
        let symbol = id.symbol_id.get().filter(|symbol| !crate::identity::reassigned(self.scoping, *symbol))?;
        let returned = |value: Option<&Expression<'_>>| match value.map(unwrap_type_assertions) {
            None | Some(Expression::ObjectExpression(_) | Expression::ArrayExpression(_)) => true,
            Some(Expression::Identifier(returned)) => self.symbol(returned) == Some(symbol),
            Some(_) => false,
        };
        every_return(body, &returned).then_some(symbol)
    }

    fn reaches_prototypes(&self, object: &Expression<'_>) -> bool {
        self.intrinsic(object)
            || matches!(unwrap_type_assertions(object), Expression::Identifier(id) if GLOBAL_OBJECTS.contains(&id.name.as_str()) && self.symbol(id).is_none())
            || Self::named_link(object)
    }

    fn named_link(object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::StaticMemberExpression(member) => {
                matches!(member.property.name.as_str(), "prototype" | "constructor" | "__proto__") || Self::named_link(&member.object)
            }
            Expression::ComputedMemberExpression(member) => Self::named_link(&member.object),
            _ => false,
        }
    }

    fn prototype_value(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::StaticMemberExpression(member) => matches!(member.property.name.as_str(), "prototype" | "__proto__"),
            Expression::ComputedMemberExpression(member) => {
                member.static_property_name().and_then(oxc::str::JSStr::as_str).is_some_and(|name| matches!(name, "prototype" | "__proto__"))
            }
            _ => false,
        }
    }

    fn global_object_binding(&self, object: &Expression<'_>) -> bool {
        self.named_global(object, "Object")
            || matches!(unwrap_type_assertions(object), Expression::ComputedMemberExpression(member)
                if member.static_property_name().and_then(oxc::str::JSStr::as_str).is_none_or(|name| name == "Object")
                    && matches!(&member.object, Expression::Identifier(id) if GLOBAL_OBJECTS.contains(&id.name.as_str()) && self.symbol(id).is_none()))
    }

    fn module_binding(&self, object: &Expression<'_>) -> bool {
        matches!(unwrap_type_assertions(object), Expression::Identifier(id)
            if self.symbol(id).is_some_and(|symbol| !self.scoping.symbol_flags(symbol).intersects(SymbolFlags::Import)))
    }

    fn let_go(&self, span: Span, skip: usize) -> bool {
        match super::peel_wrappers(span, &mut self.ancestors.iter().rev().skip(skip)) {
            (_, Some(AstKind::StaticMemberExpression(_))) => false,
            (current, Some(AstKind::ComputedMemberExpression(member))) => member.object.span() != current,
            (current, Some(AstKind::CallExpression(call))) => call.callee.span() != current,
            (_, Some(AstKind::BinaryExpression(_) | AstKind::UnaryExpression(_))) => false,
            (current, Some(AstKind::AssignmentExpression(assignment))) => assignment.left.span() != current,
            _ => true,
        }
    }

    fn platform(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::Identifier(id) => self.symbol(id).is_none(),
            Expression::StaticMemberExpression(member) => {
                !matches!(member.property.name.as_str(), "prototype" | "constructor" | "__proto__") && self.platform(&member.object)
            }
            _ => false,
        }
    }

    fn stores_no_trusted_callable(&self, span: Span) -> bool {
        use oxc::syntax::operator::AssignmentOperator;
        let mut up = self.ancestors.iter().rev();
        match super::peel_wrappers(span, &mut up) {
            (current, Some(AstKind::AssignmentExpression(assignment))) if assignment.left.span() == current => {
                match assignment.operator {
                    AssignmentOperator::Assign
                    | AssignmentOperator::LogicalOr
                    | AssignmentOperator::LogicalAnd
                    | AssignmentOperator::LogicalNullish => self.no_trusted_callable(&assignment.right),
                    _ => true,
                }
            }
            (_, Some(AstKind::UpdateExpression(_))) => true,
            _ => false,
        }
    }

    fn no_trusted_callable(&self, value: &Expression<'_>) -> bool {
        match unwrap_type_assertions(value) {
            Expression::ArrayExpression(_) => true,
            Expression::ObjectExpression(object) => object.properties.iter().all(|property| match property {
                ObjectPropertyKind::ObjectProperty(property) => {
                    property.kind == PropertyKind::Init
                        && !property.computed
                        && crate::eval::property_name(&property.key).is_some_and(|key| !trusted_name(&key) || self.no_trusted_callable(&property.value))
                }
                ObjectPropertyKind::SpreadProperty(_) => false,
            }),
            value => self.primitive(value),
        }
    }

    fn primitive(&self, value: &Expression<'_>) -> bool {
        self.primitive_by(value, true)
    }

    fn numeric(&self, value: &Expression<'_>) -> bool {
        use oxc::syntax::operator::BinaryOperator;
        match unwrap_type_assertions(value) {
            Expression::NumericLiteral(_) | Expression::BigIntLiteral(_) | Expression::UpdateExpression(_) => true,
            Expression::BinaryExpression(binary) => {
                binary.operator.is_bitwise() || (binary.operator.is_arithmetic() && binary.operator != BinaryOperator::Addition)
            }
            Expression::UnaryExpression(unary) => unary.operator.is_arithmetic() || unary.operator.is_bitwise(),
            Expression::Identifier(id) => self.symbol(id).is_some_and(|symbol| self.number_consts.contains(&symbol)),
            _ => false,
        }
    }

    fn primitive_by(&self, value: &Expression<'_>, calls: bool) -> bool {
        use oxc::syntax::operator::AssignmentOperator;
        let primitive = |value: &Expression<'_>| self.primitive_by(value, calls);
        match unwrap_type_assertions(value) {
            Expression::StringLiteral(_)
            | Expression::NumericLiteral(_)
            | Expression::BigIntLiteral(_)
            | Expression::BooleanLiteral(_)
            | Expression::NullLiteral(_)
            | Expression::TemplateLiteral(_)
            | Expression::UnaryExpression(_)
            | Expression::BinaryExpression(_)
            | Expression::PrivateInExpression(_)
            | Expression::UpdateExpression(_) => true,
            Expression::Identifier(id) => match self.symbol(id) {
                None => matches!(id.name.as_str(), "undefined" | "NaN" | "Infinity"),
                Some(symbol) => self.primitive_consts.contains(&symbol),
            },
            Expression::AssignmentExpression(assignment) => match assignment.operator {
                AssignmentOperator::Assign => primitive(&assignment.right),
                AssignmentOperator::LogicalOr | AssignmentOperator::LogicalAnd | AssignmentOperator::LogicalNullish => false,
                _ => true,
            },
            Expression::ConditionalExpression(conditional) => primitive(&conditional.consequent) && primitive(&conditional.alternate),
            Expression::LogicalExpression(logical) => primitive(&logical.left) && primitive(&logical.right),
            Expression::SequenceExpression(sequence) => sequence.expressions.last().is_some_and(primitive),
            Expression::CallExpression(call) => match unwrap_type_assertions(&call.callee) {
                Expression::Identifier(callee) => match self.symbol(callee) {
                    None => matches!(callee.name.as_str(), "String" | "Number" | "Boolean"),
                    Some(symbol) => calls && self.primitive_functions.contains(&symbol),
                },
                Expression::StaticMemberExpression(member) => {
                    member.property.name == "join" && matches!(unwrap_type_assertions(&member.object), Expression::ArrayExpression(_))
                }
                _ => false,
            },
            _ => false,
        }
    }

    fn only_inspected(&self, span: Span) -> bool {
        let mut up = self.ancestors.iter().rev();
        match super::peel_wrappers(span, &mut up) {
            (_, Some(AstKind::UnaryExpression(unary))) => unary.operator == UnaryOperator::Typeof,
            (current, Some(AstKind::BinaryExpression(binary))) => {
                binary.operator == BinaryOperator::Instanceof && binary.right.span() == current
            }
            _ => false,
        }
    }

    fn import_receiver(&self, span: Span) -> Option<SymbolId> {
        let call = match self.chain(span) {
            (_, _, _, Some(AstKind::CallExpression(call))) => call,
            (0, _, false, _) => self.inline_argument_of(span)?,
            _ => return None,
        };
        let mut root = &call.callee;
        loop {
            root = match unwrap_type_assertions(root) {
                Expression::StaticMemberExpression(member) => &member.object,
                Expression::CallExpression(inner) => &inner.callee,
                Expression::Identifier(id) => {
                    let symbol = self.symbol(id)?;
                    return self.scoping.symbol_flags(symbol).intersects(SymbolFlags::Import).then_some(symbol);
                }
                _ => return None,
            };
        }
    }

    fn inline_argument_of(&self, span: Span) -> Option<&'r CallExpression<'r>> {
        let mut up = self.ancestors.iter().rev();
        let mut current = span;
        loop {
            current = match super::peel_wrappers(current, &mut up).1? {
                AstKind::CallExpression(call) => return Some(*call),
                AstKind::ObjectProperty(_) => up.next()?.span(),
                AstKind::ArrowFunctionExpression(arrow) => arrow.span,
                AstKind::ReturnStatement(_) => loop {
                    match up.next()? {
                        AstKind::ArrowFunctionExpression(arrow) => break arrow.span,
                        AstKind::Function(function) => break function.span,
                        _ => {}
                    }
                },
                _ => return None,
            };
        }
    }

    fn written_into(&mut self, object: &Expression<'_>, built_in: bool) {
        if let Expression::ConditionalExpression(conditional) = unwrap_type_assertions(object) {
            self.written_into(&conditional.consequent, built_in);
            self.written_into(&conditional.alternate, built_in);
            return;
        }
        let at = object.span().start;
        if self.global_object_binding(object) {
            self.rewrites_object = true;
        }
        if !self.owned(object) {
            self.patch(at, "unowned-write");
        } else if let (true, Expression::ThisExpression(_)) = (built_in, unwrap_type_assertions(object)) {
            self.patch(at, "prototype-name-write");
        } else if let (true, Expression::Identifier(id)) = (built_in, unwrap_type_assertions(object)) {
            if let Some(symbol) = self.symbol(id) {
                self.built_in_writes.entry(symbol).or_insert(at);
            }
        }
    }

    fn patch(&mut self, at: u32, rule: &'static str) {
        self.patches_intrinsics.get_or_insert(IntrinsicPatch { at, rule });
    }

    fn owned(&self, object: &Expression<'_>) -> bool {
        match unwrap_type_assertions(object) {
            Expression::ThisExpression(_) => matches!(self.this_class(), Some((_, false))),
            Expression::ObjectExpression(_)
            | Expression::ArrayExpression(_)
            | Expression::FunctionExpression(_)
            | Expression::ArrowFunctionExpression(_)
            | Expression::ClassExpression(_) => true,
            Expression::Identifier(id) => {
                self.symbol(id).is_some_and(|symbol| !self.scoping.symbol_flags(symbol).intersects(SymbolFlags::Import))
            }
            _ => false,
        }
    }

    fn intrinsic(&self, expression: &Expression<'_>) -> bool {
        intrinsic(expression, |id| self.symbol(id).is_none())
    }

    fn this_class(&self) -> Option<(u32, bool)> {
        let mut member: Option<bool> = None;
        for (index, kind) in self.ancestors.iter().enumerate().rev() {
            match kind {
                AstKind::Function(_) => match self.ancestors.get(index.wrapping_sub(1)) {
                    Some(AstKind::MethodDefinition(method)) => member = Some(method.r#static),
                    _ => return None,
                },
                AstKind::PropertyDefinition(property) => member = member.or(Some(property.r#static)),
                AstKind::StaticBlock(_) => member = Some(true),
                AstKind::Class(class) => return member.map(|statics| (class.span.start, statics)),
                _ => {}
            }
        }
        None
    }

    fn chain(&self, span: Span) -> (usize, Option<&'r str>, bool, Option<&AstKind<'r>>) {
        let (mut members, mut first) = (0, None);
        let mut up = self.ancestors.iter().rev();
        let mut current = span;
        loop {
            let (at, parent) = super::peel_wrappers(current, &mut up);
            let member = match parent {
                Some(AstKind::StaticMemberExpression(member)) if member.object.span() == at => {
                    if members == 0 {
                        first = Some(member.property.name.as_str());
                    }
                    member.span
                }
                Some(AstKind::ComputedMemberExpression(member)) if member.object.span() == at => {
                    if members == 0 {
                        first = member.static_property_name().and_then(oxc::str::JSStr::as_str);
                    }
                    member.span
                }
                Some(AstKind::CallExpression(call)) if call.callee.span() == at => return (members, first, true, parent),
                Some(AstKind::NewExpression(call)) if call.callee.span() == at => return (members, first, true, parent),
                parent => return (members, first, false, parent),
            };
            members += 1;
            current = member;
        }
    }

    fn harmless_value(&self, parent: Option<&AstKind<'r>>, span: Span, object: bool) -> bool {
        match parent {
            None => true,
            Some(AstKind::UnaryExpression(unary)) => matches!(unary.operator, UnaryOperator::Typeof | UnaryOperator::LogicalNot),
            Some(AstKind::BinaryExpression(binary)) => {
                binary.operator.is_equality()
                    || (matches!(binary.operator, BinaryOperator::Instanceof | BinaryOperator::In) && binary.right.span() == span)
            }
            Some(AstKind::LogicalExpression(logical)) => {
                logical.operator == oxc::syntax::operator::LogicalOperator::And && logical.left.span() == span
            }
            Some(AstKind::IfStatement(_) | AstKind::ConditionalExpression(_) | AstKind::WhileStatement(_)) => true,
            Some(AstKind::Class(class)) => class.heritage.as_ref().is_some_and(|heritage| heritage.expression.span() == span),
            Some(AstKind::JSXOpeningElement(_) | AstKind::JSXClosingElement(_) | AstKind::JSXMemberExpression(_)) => true,
            Some(AstKind::CallExpression(call)) => match unwrap_type_assertions(&call.callee) {
                Expression::StaticMemberExpression(member) => {
                    (ARRAY_READ_METHODS.contains(&member.property.name.as_str()) && (!object || self.fresh_array(&member.object)))
                        || matches!(&member.object, Expression::Identifier(object) if self.symbol(object).is_some_and(|symbol| self.react_imports.contains(&symbol)))
                }
                Expression::Identifier(callee) => match self.symbol(callee) {
                    None => true,
                    Some(symbol) => self.react_imports.contains(&symbol),
                },
                _ => false,
            },
            _ => false,
        }
    }

    fn redirects(&self, id: &IdentifierReference<'_>) -> bool {
        let value = id.reference_id.get().is_some_and(|reference| self.scoping.get_reference(reference).is_value());
        if !value {
            return false;
        }
        let name = id.name.as_str();
        let reached = match self.symbol(id) {
            None => !matches!(name, "undefined" | "NaN" | "Infinity" | "arguments"),
            Some(symbol) => self.react_imports.contains(&symbol),
        };
        if !reached {
            return false;
        }
        let (members, first, called, parent) = self.chain(id.span);
        let react = self.symbol(id).is_some() || matches!(name, "React" | "ReactDOM");
        let let_go = match members {
            _ if called => false,
            0 => react || trusted_global(name),
            1 if !react => GLOBAL_OBJECTS.contains(&name) && first.is_none_or(trusted_global),
            _ if !react => GLOBAL_OBJECTS.contains(&name) && matches!(first, Some("React" | "ReactDOM")),
            _ => first.is_none_or(|first| !react_value(first)),
        };
        let object = react || GLOBAL_OBJECTS.contains(&name) || TRUSTED_NAMESPACES.contains(&name);
        let_go && !self.harmless_value(parent, id.span, object)
    }

}

fn declares_itself(flags: SymbolFlags, kinds: SymbolFlags) -> bool {
    flags.intersects(kinds) && !flags.intersects(SymbolFlags::Variable)
}

enum Consumption {
    Consumed,
    Bound(SymbolId),
    Argument(SymbolId, usize),
    LetGo,
}

struct LiteralShape {
    plain: bool,
    hookable: bool,
}

impl LiteralShape {
    fn of(object: &oxc::ast::ast::ObjectExpression<'_>) -> Self {
        let mut shape = LiteralShape { plain: true, hookable: false };
        for property in &object.properties {
            match property {
                ObjectPropertyKind::ObjectProperty(property) => {
                    let name = crate::eval::property_name(&property.key).filter(|_| !property.computed);
                    let sets_prototype = !property.shorthand && name.as_deref() == Some("__proto__");
                    shape.plain &= property.kind == PropertyKind::Init && !sets_prototype;
                    shape.hookable |= matches!(property.kind, PropertyKind::Get | PropertyKind::Set)
                        || property.computed
                        || name.is_some_and(|name| HOOK_KEYS.contains(&name.as_ref()));
                }
                ObjectPropertyKind::SpreadProperty(_) => shape.hookable = true,
            }
        }
        shape
    }
}

fn writer(object: &str, name: &str) -> bool {
    match object {
        "Object" => matches!(name, "assign" | "defineProperty" | "defineProperties" | "setPrototypeOf"),
        "Reflect" => matches!(name, "set" | "defineProperty" | "deleteProperty" | "setPrototypeOf"),
        _ => false,
    }
}

fn array_calls(name: &str) -> &'static [usize] {
    if name == "toSorted" || ARRAY_CALLBACK_METHODS.iter().any(|(method, _)| *method == name) {
        &[0]
    } else {
        &[]
    }
}

fn built_in_name(name: &str) -> bool {
    ARRAY_READ_METHODS.contains(&name)
        || ARRAY_WRITE_METHODS.contains(&name)
        || HOOK_KEYS.contains(&name)
        || MATH_METHODS.contains(&name)
        || CONSOLE_METHODS.contains(&name)
        || TRUSTED_STATICS.contains(&name)
        || matches!(name, "constructor" | "call" | "apply" | "bind")
}

fn top_level_callee(scoping: &Scoping, expression: &Expression<'_>) -> Option<SymbolId> {
    let Expression::CallExpression(call) = unwrap_type_assertions(expression) else { return None };
    let Expression::Identifier(callee) = unwrap_type_assertions(&call.callee) else { return None };
    super::symbol_of(scoping, callee).filter(|symbol| scoping.symbol_scope_id(*symbol) == scoping.root_scope_id())
}

pub(super) fn literal_keys(expression: &Expression<'_>, data_only: bool, into: &mut Vec<String>, unbound: &dyn Fn(&IdentifierReference<'_>) -> bool) -> bool {
    let keys = |expression: &Expression<'_>, into: &mut Vec<String>| literal_keys(expression, data_only, into, unbound);
    match unwrap_type_assertions(expression) {
        Expression::ObjectExpression(object) => object.properties.iter().all(|property| match property {
            ObjectPropertyKind::ObjectProperty(property) if !property.computed => {
                let data = !matches!(unwrap_type_assertions(&property.value), Expression::FunctionExpression(_) | Expression::ClassExpression(_));
                (data || !data_only)
                    && crate::eval::property_name(&property.key)
                        .filter(|name| name != "__proto__")
                        .map(|name| into.push(name.to_string()))
                        .is_some()
            }
            ObjectPropertyKind::SpreadProperty(spread) => keys(&spread.argument, into),
            ObjectPropertyKind::ObjectProperty(_) => false,
        }),
        Expression::ConditionalExpression(conditional) => keys(&conditional.consequent, into) && keys(&conditional.alternate, into),
        Expression::LogicalExpression(logical) => keys(&logical.right, into) && keys(&logical.left, into),
        Expression::NullLiteral(_) | Expression::BooleanLiteral(_) => true,
        Expression::Identifier(id) => id.name == "undefined" && unbound(id),
        _ => false,
    }
}

fn intrinsic(expression: &Expression<'_>, unbound: impl Fn(&IdentifierReference<'_>) -> bool) -> bool {
    match unwrap_type_assertions(expression) {
        Expression::Identifier(id) => INTRINSICS.contains(&id.name.as_str()) && unbound(id),
        Expression::StaticMemberExpression(member) => {
            INTRINSICS.contains(&member.property.name.as_str())
                && matches!(&member.object, Expression::Identifier(id) if GLOBAL_OBJECTS.contains(&id.name.as_str()) && unbound(id))
        }
        _ => false,
    }
}

fn stored_name(name: &str) -> bool {
    built_in_name(name) || trusted_global(name) || REACT_CHILDREN_METHODS.contains(&name)
}

const REACT_CHILDREN_METHODS: [&str; 5] = ["map", "forEach", "count", "only", "toArray"];

fn trusted_name(name: &str) -> bool {
    stored_name(name)
        || !matches!(react_function(name), Callee::Unknown)
        || writer("Object", name)
        || writer("Reflect", name)
        || matches!(name, "prototype" | "getPrototypeOf" | "Children" | "setState" | "forceUpdate")
}

fn react_value(name: &str) -> bool {
    !matches!(react_function(name), Callee::Unknown) || matches!(name, "Component" | "PureComponent" | "version")
}

fn current_call<'e, 'a>(expression: Option<&'e Expression<'a>>) -> Option<&'e CallExpression<'a>> {
    match expression.map(unwrap_type_assertions) {
        Some(Expression::CallExpression(call)) => Some(call),
        _ => None,
    }
}

fn decorated(class: &Class<'_>) -> bool {
    !class.decorators.is_empty()
        || class.body.body.iter().any(|element| match element {
            oxc::ast::ast::ClassElement::MethodDefinition(method) => {
                !method.decorators.is_empty() || method.value.params.items.iter().any(|parameter| !parameter.decorators.is_empty())
            }
            oxc::ast::ast::ClassElement::PropertyDefinition(property) => !property.decorators.is_empty(),
            oxc::ast::ast::ClassElement::AccessorProperty(property) => !property.decorators.is_empty(),
            _ => false,
        })
}

fn own_function(ancestors: &[AstKind<'_>]) -> Option<ScopeId> {
    ancestors.iter().rev().find_map(|kind| match kind {
        AstKind::Function(function) => function.scope_id.get(),
        _ => None,
    })
}

pub(super) fn every_return(body: ComponentBody<'_, '_>, test: &dyn Fn(Option<&Expression<'_>>) -> bool) -> bool {
    struct Returns<'t> {
        test: &'t dyn Fn(Option<&Expression<'_>>) -> bool,
        every: bool,
    }
    impl<'a> Visit<'a> for Returns<'_> {
        fn visit_return_statement(&mut self, statement: &oxc::ast::ast::ReturnStatement<'a>) {
            self.every = self.every && (self.test)(statement.argument.as_ref());
        }
        fn visit_expression(&mut self, _expression: &Expression<'a>) {}
        fn visit_function(&mut self, _function: &Function<'a>, _flags: oxc::syntax::scope::ScopeFlags) {}
        fn visit_class(&mut self, _class: &Class<'a>) {}
    }
    if let ComponentBody::Arrow(body) = body {
        if let Some(value) = body.as_expression() {
            return test(Some(value));
        }
    }
    let mut returns = Returns { test, every: test(None) };
    body.visit(&mut returns);
    returns.every
}

fn function_scope(expression: &Expression<'_>) -> Option<ScopeId> {
    match expression {
        Expression::ArrowFunctionExpression(arrow) => arrow.scope_id.get(),
        Expression::FunctionExpression(function) => function.scope_id.get(),
        _ => None,
    }
}

impl<'a> Visit<'a> for Declarations<'a> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        self.ancestors.push(kind);
    }

    fn leave_node(&mut self, kind: AstKind<'a>) {
        self.ancestors.pop();
        let (id, body) = match kind {
            AstKind::Function(function) if !function.generator && !function.r#async => {
                (function.id.as_ref(), function.body.as_deref().map(ComponentBody::Function))
            }
            AstKind::VariableDeclarator(declarator) => match (&declarator.id, declarator.init.as_ref().map(unwrap_type_assertions)) {
                (BindingPattern::BindingIdentifier(id), Some(Expression::ArrowFunctionExpression(arrow))) if !arrow.r#async => {
                    (Some(&**id), Some(ComponentBody::Arrow(&arrow.body)))
                }
                (BindingPattern::BindingIdentifier(id), Some(Expression::FunctionExpression(function)))
                    if !function.generator && !function.r#async =>
                {
                    (Some(&**id), function.body.as_deref().map(ComponentBody::Function))
                }
                _ => return,
            },
            _ => return,
        };
        let (Some(symbol), Some(body)) = (id.and_then(|id| id.symbol_id.get()), body) else { return };
        if !crate::identity::reassigned(self.scoping, symbol) && every_return(body, &|value| value.is_none_or(|value| self.primitive_by(value, false))) {
            self.primitive_functions.insert(symbol);
        }
    }

    fn visit_class(&mut self, class: &Class<'a>) {
        let base = match class.heritage.as_ref().map(|heritage| unwrap_type_assertions(&heritage.expression)) {
            None => Base::None,
            Some(base) if self.react.names(self.scoping, base, &["Component", "PureComponent"], true) => Base::React,
            Some(Expression::Identifier(id)) => Base::Other(self.symbol(id).filter(|symbol| {
                self.scoping.symbol_scope_id(*symbol) == self.scoping.root_scope_id() && !crate::identity::reassigned(self.scoping, *symbol)
            }).map(|_| id.name.to_string())),
            Some(_) => Base::Other(None),
        };
        let mut facts = ClassFacts {
            base,
            methods: FxHashMap::default(),
            members: FxHashSet::default(),
            accessors: FxHashSet::default(),
            written: FxHashSet::default(),
            this_escapes: false,
            sealed: false,
        };
        for element in &class.body.body {
            match element {
                oxc::ast::ast::ClassElement::MethodDefinition(method) if !method.r#static => {
                    let Some(name) = member_name(&method.key).filter(|_| !method.computed) else {
                        facts.this_escapes = true;
                        continue;
                    };
                    match method.kind {
                        MethodDefinitionKind::Method => match method.value.scope_id.get() {
                            Some(scope) if facts.methods.insert(name.clone(), scope).is_none() => {}
                            _ => {
                                facts.members.insert(name);
                            }
                        },
                        MethodDefinitionKind::Get | MethodDefinitionKind::Set => {
                            facts.accessors.insert(name.clone());
                            facts.members.insert(name);
                        }
                        MethodDefinitionKind::Constructor => {}
                    }
                }
                oxc::ast::ast::ClassElement::PropertyDefinition(property) if !property.r#static => {
                    match member_name(&property.key).filter(|_| !property.computed) {
                        Some(name) => {
                            facts.members.insert(name);
                        }
                        None => facts.this_escapes = true,
                    }
                }
                oxc::ast::ast::ClassElement::AccessorProperty(_) => facts.this_escapes = true,
                _ => {}
            }
        }
        self.classes.insert(class.span.start, facts);
        if let Some(symbol) = class.id.as_ref().and_then(|id| id.symbol_id.get()) {
            self.class_bindings.insert(symbol, class.span.start);
        }
        oxc::ast_visit::walk::walk_class(self, class);
    }

    fn visit_this_expression(&mut self, this: &oxc::ast::ast::ThisExpression) {
        let Some((class, statics)) = self.this_class() else { return };
        if statics {
            if let Some(facts) = self.classes.get_mut(&class) {
                facts.this_escapes = true;
            }
            return;
        }
        let mut up = self.ancestors.iter().rev();
        let (current, parent) = super::peel_wrappers(this.span, &mut up);
        let (member, name) = match parent {
            Some(AstKind::StaticMemberExpression(member)) if member.object.span() == current => {
                (member.span, Some(member.property.name.to_string()))
            }
            Some(AstKind::PrivateFieldExpression(member)) if member.object.span() == current => {
                (member.span, Some(format!("#{}", member.field.name)))
            }
            _ => (this.span, None),
        };
        let Some(facts) = self.classes.get_mut(&class) else { return };
        match name {
            Some(name) if name == "constructor" => facts.this_escapes = true,
            Some(name) => {
                if matches!(super::member_effect(member, up), Some(MemberEffect::Assigned | MemberEffect::Deleted)) {
                    facts.written.insert(name);
                }
            }
            None => facts.this_escapes = true,
        }
    }

    fn visit_jsx_opening_element(&mut self, opening: &oxc::ast::ast::JSXOpeningElement<'a>) {
        self.count_tag(&opening.name);
        oxc::ast_visit::walk::walk_jsx_opening_element(self, opening);
    }

    fn visit_jsx_closing_element(&mut self, closing: &oxc::ast::ast::JSXClosingElement<'a>) {
        self.count_tag(&closing.name);
        oxc::ast_visit::walk::walk_jsx_closing_element(self, closing);
    }

    fn visit_binding_property(&mut self, property: &oxc::ast::ast::BindingProperty<'a>) {
        let unread = matches!(&property.value, BindingPattern::BindingIdentifier(id) if id.symbol_id.get().is_some_and(|symbol| {
            self.scoping.symbol_scope_id(symbol) != self.scoping.root_scope_id() && self.scoping.get_resolved_reference_ids(symbol).is_empty()
        }));
        if (property.computed && !unread) || crate::eval::property_name(&property.key).is_some_and(|key| matches!(key.as_ref(), "prototype" | "__proto__")) {
            self.patch(property.span.start, "prototype-let-go");
        }
        oxc::ast_visit::walk::walk_binding_property(self, property);
    }

    fn visit_assignment_target_property_property(&mut self, property: &oxc::ast::ast::AssignmentTargetPropertyProperty<'a>) {
        if property.computed || crate::eval::property_name(&property.name).is_some_and(|key| matches!(key.as_ref(), "prototype" | "__proto__")) {
            self.patch(property.span.start, "prototype-let-go");
        }
        oxc::ast_visit::walk::walk_assignment_target_property_property(self, property);
    }

    fn visit_assignment_target_property_identifier(&mut self, property: &oxc::ast::ast::AssignmentTargetPropertyIdentifier<'a>) {
        if matches!(property.binding.name.as_str(), "prototype" | "__proto__") {
            self.patch(property.span.start, "prototype-let-go");
        }
        oxc::ast_visit::walk::walk_assignment_target_property_identifier(self, property);
    }

    fn visit_static_member_expression(&mut self, member: &StaticMemberExpression<'a>) {
        self.member(member.span, &member.object, Some(Cow::Borrowed(member.property.name.as_str())), false, None);
        oxc::ast_visit::walk::walk_static_member_expression(self, member);
    }

    fn visit_computed_member_expression(&mut self, member: &oxc::ast::ast::ComputedMemberExpression<'a>) {
        let (name, computed) = match &member.expression {
            Expression::NumericLiteral(number) => match number.raw.as_ref().map(|raw| raw.as_str()) {
                Some(raw) if raw.len() < 16 && raw.bytes().all(|byte| byte.is_ascii_digit()) && (raw == "0" || !raw.starts_with('0')) => {
                    (Some(Cow::Borrowed(raw)), false)
                }
                _ => match js_number_key(number.value) {
                    Some(name) => (Some(Cow::Owned(name)), false),
                    None => (None, true),
                },
            },
            _ => (member.static_property_name().and_then(oxc::str::JSStr::as_str).map(Cow::Borrowed), true),
        };
        self.member(member.span, &member.object, name, computed, Some(&member.expression));
        oxc::ast_visit::walk::walk_computed_member_expression(self, member);
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        let callee = unwrap_type_assertions(&call.callee).as_member_expression();
        if let Some(member) = callee.filter(|member| {
            member.static_property_name().and_then(oxc::str::JSStr::as_str).is_some_and(|name| name.len() > 4 && name.starts_with("__") && name.ends_with("__"))
        }) {
            self.written_into(member.object(), true);
        }
        if callee.is_some_and(|member| member.static_property_name().is_some_and(|name| name == "getPrototypeOf") && !self.module_binding(member.object()))
            && self.reshapes(call.span)
        {
            self.patch(call.span.start, "prototype-use");
        }
        if let Some((Expression::Identifier(object), Some(name))) = callee.map(|member| (member.object(), member.static_property_name().and_then(oxc::str::JSStr::as_str))) {
            if self.symbol(object).is_none() && writer(&object.name, name) {
                match call.arguments.first().map(|argument| argument.as_expression()) {
                    Some(Some(target))
                        if (object.name.as_str(), name) == ("Object", "assign")
                            && call.arguments.iter().skip(1).all(|source| source.as_expression().is_some_and(|source| self.no_trusted_callable(source))) =>
                    {
                        for source in call.arguments.iter().skip(1).filter_map(|argument| argument.as_expression()) {
                            if let Expression::ObjectExpression(literal) = unwrap_type_assertions(source) {
                                for property in &literal.properties {
                                    if let ObjectPropertyKind::ObjectProperty(property) = property {
                                        match crate::eval::property_name(&property.key) {
                                            Some(key) => self.store_key(call.span.start, target, key),
                                            None => self.written_into(target, true),
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Some(Some(target)) => self.written_into(target, true),
                    Some(None) => self.patch(call.span.start, "spread-target"),
                    None => {}
                }
            }
        }
        if matches!(call.callee, Expression::Super(_)) && call.arguments.len() > 1 {
            if let Some((class, _)) = self.this_class() {
                if let Some(facts) = self.classes.get_mut(&class) {
                    facts.this_escapes = true;
                }
            }
        }
        oxc::ast_visit::walk::walk_call_expression(self, call);
    }

    fn visit_object_expression(&mut self, object: &oxc::ast::ast::ObjectExpression<'a>) {
        if LiteralShape::of(object).hookable {
            self.hookable_objects.insert(object.span.start);
        }
        oxc::ast_visit::walk::walk_object_expression(self, object);
    }

    fn visit_assignment_expression(&mut self, assignment: &oxc::ast::ast::AssignmentExpression<'a>) {
        if let Some(member) = assignment.left.as_member_expression() {
            if let Expression::Identifier(object) = unwrap_type_assertions(member.object()) {
                if let Some(symbol) = self.symbol(object) {
                    match member {
                        oxc::ast::ast::MemberExpression::ComputedMemberExpression(computed) => {
                            if !matches!(computed.expression, Expression::NumericLiteral(_)) {
                                self.hookable_bindings.insert(symbol);
                            }
                        }
                        member => {
                            if member.static_property_name().and_then(oxc::str::JSStr::as_str).is_some_and(|name| HOOK_KEYS.contains(&name)) {
                                self.hookable_bindings.insert(symbol);
                            } else {
                                self.named_stores.insert(symbol);
                            }
                        }
                    }
                }
            }
        }
        oxc::ast_visit::walk::walk_assignment_expression(self, assignment);
    }

    fn visit_identifier_reference(&mut self, id: &IdentifierReference<'a>) {
        let symbol = self.symbol(id);
        if let Some(symbol) = symbol {
            let mut up = self.ancestors.iter().rev();
            let (at, parent) = super::peel_wrappers(id.span, &mut up);
            if !matches!(parent, Some(AstKind::JSXSpreadAttribute(spread)) if spread.argument.span() == at) {
                self.beyond_spreads.insert(symbol);
            }
            let plain = match (at, parent) {
                (current, Some(AstKind::JSXSpreadAttribute(spread))) => spread.argument.span() == current,
                (current, Some(AstKind::StaticMemberExpression(member))) => {
                    member.object.span() == current && super::member_effect(member.span, up).is_none()
                }
                _ => false,
            };
            if !plain {
                self.reshaped.insert(symbol);
                if !self.element_config(id.span) {
                    self.reshaped_beyond_clones.insert(symbol);
                }
            }
        }
        if let Some(symbol) = symbol.filter(|symbol| self.may_hold_array(*symbol)) {
            match array_use(&self.ancestors, id.span) {
                ArrayUse::Is(used) => self.uses[symbol.index()] |= used.bit(),
                ArrayUse::Callback(name, call) => self.blind_calls.push((symbol, name, call)),
            }
        }
        if id.name == "arguments" && symbol.is_none() {
            self.uses_arguments.extend(own_function(&self.ancestors));
        }
        if !id.reference_id.get().is_some_and(|reference| self.scoping.get_reference(reference).is_value()) {
            return;
        }
        if let Some(symbol) = symbol.filter(|symbol| self.scoping.symbol_flags(*symbol).is_const_variable() || self.plain_params.contains(symbol)) {
            match self.consumption(id.span, 0) {
                Consumption::Consumed => {}
                Consumption::Bound(other) => self.const_flows.push((symbol, other)),
                Consumption::Argument(function, position) => self.argument_flows.push((symbol, function, position)),
                Consumption::LetGo => {
                    self.escaping_consts.insert(symbol);
                }
            }
        }
        let runs_strings = matches!(id.name.as_str(), "eval" | "Function") && symbol.is_none();
        if runs_strings {
            if !self.only_inspected(id.span) {
                self.patch(id.span.start, "string-code");
            }
        } else if self.redirects(id) {
            if id.name == "Object" {
                self.rewrites_object = true;
            }
            match self.import_receiver(id.span) {
                Some(import) => self.outside_let_goes.push((id.span.start, import)),
                None => self.patch(id.span.start, "trusted-let-go"),
            }
        }
    }

    fn visit_new_target(&mut self, _target: &oxc::ast::ast::NewTarget) {
        if let Some((class, _)) = self.this_class() {
            if let Some(facts) = self.classes.get_mut(&class) {
                facts.this_escapes = true;
            }
        }
    }

    fn visit_function(&mut self, function: &Function<'a>, flags: oxc::syntax::scope::ScopeFlags) {
        if let Some(scope) = function.scope_id.get() {
            self.declare_params(scope, &function.params);
            if let Some(symbol) = function.id.as_ref().and_then(|id| id.symbol_id.get()).filter(|_| function.body.is_some()) {
                self.functions.insert(symbol, scope);
            }
        }
        if let Some(body) = &function.body {
            self.literal_bindings.extend(self.accumulator(function.span, &function.params, ComponentBody::Function(body)));
        }
        self.depth += 1;
        oxc::ast_visit::walk::walk_function(self, function, flags);
        self.depth -= 1;
    }

    fn visit_arrow_function_expression(&mut self, arrow: &oxc::ast::ast::ArrowFunctionExpression<'a>) {
        if let Some(scope) = arrow.scope_id.get() {
            self.declare_params(scope, &arrow.params);
        }
        self.literal_bindings.extend(self.accumulator(arrow.span, &arrow.params, ComponentBody::Arrow(&arrow.body)));
        self.depth += 1;
        oxc::ast_visit::walk::walk_arrow_function_expression(self, arrow);
        self.depth -= 1;
    }

    fn visit_variable_declarator(&mut self, declarator: &oxc::ast::ast::VariableDeclarator<'a>) {
        if let Some(init) = &declarator.init {
            let init = unwrap_type_assertions(init);
            if let BindingPattern::BindingIdentifier(id) = &declarator.id {
                if let Some(symbol) = id.symbol_id.get() {
                    self.functions.extend(function_scope(init).map(|scope| (symbol, scope)));
                    if let Expression::ClassExpression(class) = init {
                        self.class_bindings.insert(symbol, class.span.start);
                    }
                    let constant = !crate::identity::reassigned(self.scoping, symbol);
                    let literal = matches!(init, Expression::ObjectExpression(_) | Expression::ClassExpression(_))
                        || function_scope(init).is_some()
                        || self.fresh_array(init)
                        || matches!(init, Expression::CallExpression(call) if self.react.calls(self.scoping, &call.callee, &["useRef", "createRef"]));
                    if constant && literal {
                        self.literal_bindings.insert(symbol);
                    }
                    if constant && self.primitive(init) {
                        self.primitive_consts.insert(symbol);
                    }
                    if constant && self.numeric(init) && self.scoping.symbol_flags(symbol).contains(SymbolFlags::ConstVariable) {
                        self.number_consts.insert(symbol);
                    }
                    if let Some(string) = super::static_string(init).filter(|_| constant) {
                        self.string_consts.insert(symbol, string);
                    }
                    if let Some(callee) = top_level_callee(self.scoping, init).filter(|_| constant) {
                        self.call_consts.insert(symbol, callee);
                    }
                    let derived = self.array_source(init);
                    match init {
                        Expression::ArrayExpression(_) if constant && self.depth == 0 => {
                            self.module_arrays.insert(symbol);
                        }
                        Expression::ArrayExpression(_) if constant => {
                            self.local_arrays.insert(symbol);
                        }
                        _ if constant && derived.is_some() => {
                            (if self.depth == 0 { &mut self.module_arrays } else { &mut self.local_arrays }).insert(symbol);
                            self.derived_arrays.extend(derived.map(|source| (symbol, source)));
                        }
                        _ => {}
                    }
                    let plain = match init {
                        Expression::ArrayExpression(_) => true,
                        Expression::ObjectExpression(object) => {
                            let shape = LiteralShape::of(object);
                            if shape.hookable {
                                self.hookable_bindings.insert(symbol);
                            }
                            shape.plain
                        }
                        _ => false,
                    };
                    if self.depth > 0 && constant && plain {
                        self.in_place.insert(symbol);
                    }
                }
            }
            if let (BindingPattern::ArrayPattern(pattern), Expression::CallExpression(call)) = (&declarator.id, init) {
                const STATE_HOOKS: [&str; 5] = ["useState", "useReducer", "useTransition", "useOptimistic", "useActionState"];
                if self.react.names(self.scoping, &call.callee, &STATE_HOOKS, true) {
                    let states: Vec<SymbolId> = pattern.elements.first().into_iter().flatten().flat_map(bindings).collect();
                    for element in pattern.elements.iter().skip(1).flatten() {
                        if let BindingPattern::BindingIdentifier(id) = element {
                            if let Some(symbol) = id.symbol_id.get() {
                                self.setters.insert(symbol, states.clone());
                            }
                        }
                    }
                    self.hook_states.insert(call.span.start, states);
                }
            }
        }
        oxc::ast_visit::walk::walk_variable_declarator(self, declarator);
    }
}

struct Walk<'m, 's, 'a> {
    module: &'m mut Module<'s>,
    contexts: &'m mut FxHashMap<u32, Context<'a>>,
    top: Rc<[String]>,
    ancestors: Vec<AstKind<'a>>,
    depth: usize,
    class: Vec<u32>,
}

enum Place {
    Carry,
    Becomes(Held),
    Kept(#[allow(dead_code)] InPlace),
    Handed,
}

impl<'m, 's, 'a> Walk<'m, 's, 'a> {
    fn new(
        module: &'m mut Module<'s>,
        contexts: &'m mut FxHashMap<u32, Context<'a>>,
        top: Rc<[String]>,
        ancestors: Vec<AstKind<'a>>,
        depth: usize,
        class: Vec<u32>,
    ) -> Self {
        Walk { module, contexts, top, ancestors, depth, class }
    }

    fn enter_unit(&mut self, start: u32, function: FunctionNode<'a>) -> Unit {
        if !self.contexts.contains_key(&start) {
            let context = Context { function, ancestors: self.ancestors.clone(), depth: self.depth, class: self.class.clone(), top: Rc::clone(&self.top) };
            self.contexts.insert(start, context);
        }
        std::mem::replace(&mut self.module.unit, Unit::Function(start))
    }
}

impl<'a> Walk<'_, '_, 'a> {
    fn sink(&mut self, at: u32, callee: Option<String>, value: &Held) {
        self.module.sink(at, callee, None, &self.top, value);
    }

    fn top_join(&mut self, at: u32, value: &Held) {
        self.declared_hooks(at, value);
        for name in self.top.iter() {
            self.module.top_join(name, value);
        }
    }

    fn declared_hooks(&mut self, at: u32, value: &Held) {
        if value.hookable && !value.is_empty() {
            self.sink(at, None, value);
        }
    }

    fn react_callee(&self, callee: &Expression<'_>) -> bool {
        let root = match unwrap_type_assertions(callee) {
            Expression::StaticMemberExpression(member) => member.get_first_object(),
            callee => callee,
        };
        matches!(unwrap_type_assertions(root), Expression::Identifier(id) if self.module.react(id))
    }

    fn clone_props(&mut self, props: &Expression<'_>) -> bool {
        let mut inputs_only = |expression: &Expression<'_>| match unwrap_type_assertions(expression) {
            Expression::Identifier(id) => self.module.symbol(id).is_some_and(|symbol| {
                let held = self.module.read(symbol);
                !held.has_elements() && !held.hookable
            }),
            _ => false,
        };
        match unwrap_type_assertions(props) {
            Expression::Identifier(_) => inputs_only(props),
            Expression::ObjectExpression(object) => object.properties.iter().all(|property| match property {
                ObjectPropertyKind::SpreadProperty(spread) => inputs_only(&spread.argument),
                ObjectPropertyKind::ObjectProperty(property) => {
                    !property.computed
                        && property.kind == PropertyKind::Init
                        && crate::eval::property_name(&property.key).is_some_and(|name| plain_key(&name))
                        && match unwrap_type_assertions(&property.value) {
                            Expression::Identifier(_) => inputs_only(&property.value),
                            Expression::StaticMemberExpression(member) => {
                                let mut root = &member.object;
                                while let Expression::StaticMemberExpression(inner) = unwrap_type_assertions(root) {
                                    root = &inner.object;
                                }
                                inputs_only(root)
                            }
                            Expression::StringLiteral(_)
                            | Expression::NumericLiteral(_)
                            | Expression::BooleanLiteral(_)
                            | Expression::NullLiteral(_)
                            | Expression::ArrowFunctionExpression(_)
                            | Expression::FunctionExpression(_) => true,
                            _ => false,
                        }
                }
            }),
            _ => false,
        }
    }

    fn child_clone(&mut self, call: &CallExpression<'_>) -> Option<bool> {
        if call.arguments.len() > 2 {
            return None;
        }
        let children = self.module.names.id("children");
        let held = match call.arguments.first()?.as_expression().map(unwrap_type_assertions)? {
            Expression::Identifier(id) => self.module.read(self.module.symbol(id)?),
            Expression::StaticMemberExpression(member) if member.property.name == "children" => {
                let Expression::Identifier(id) = unwrap_type_assertions(&member.object) else { return None };
                if !self.untouched(id, &self.module.props_params) && !self.untouched(id, &self.module.caller_params) {
                    return None;
                }
                self.module.read(self.module.symbol(id)?).member(children)
            }
            _ => return None,
        };
        let only_children = held.inputs == Inputs::named(BTreeSet::from([children])) && !held.has_elements() && !held.hookable;
        (only_children && call.arguments.get(1).is_none_or(|props| props.as_expression().is_some_and(|props| self.callers_only(props))))
            .then(|| self.as_child_gated(call.span))
    }

    fn clones_children(&mut self, gated: bool) {
        let top = Rc::clone(&self.top);
        for name in top.iter() {
            let entry = self.module.child_cloners.entry(name.clone()).or_insert(gated);
            *entry &= gated;
        }
    }

    fn as_child_gated(&self, span: Span) -> bool {
        let as_child = |test: &Expression<'_>| match unwrap_type_assertions(test) {
            Expression::Identifier(id) => self.unchanged(id, &self.module.as_child_params),
            Expression::StaticMemberExpression(member) => {
                member.property.name == "asChild"
                    && matches!(unwrap_type_assertions(&member.object), Expression::Identifier(id) if self.untouched(id, &self.module.props_params))
            }
            _ => false,
        };
        let within = |outer: Span| outer.start <= span.start && span.end <= outer.end;
        for kind in self.ancestors.iter().rev() {
            match kind {
                AstKind::ConditionalExpression(conditional) if within(conditional.consequent.span()) && as_child(&conditional.test) => return true,
                AstKind::IfStatement(statement) if within(statement.consequent.span()) && as_child(&statement.test) => return true,
                AstKind::LogicalExpression(logical)
                    if logical.operator == oxc::syntax::operator::LogicalOperator::And && within(logical.right.span()) && as_child(&logical.left) =>
                {
                    return true;
                }
                AstKind::Function(_) | AstKind::ArrowFunctionExpression(_) => return false,
                _ => {}
            }
        }
        false
    }

    fn untouched(&self, id: &IdentifierReference<'_>, among: &FxHashSet<SymbolId>) -> bool {
        self.unchanged(id, among) && self.module.symbol(id).is_some_and(|symbol| !self.module.reshaped_beyond_clones.contains(&symbol))
    }

    fn callers_only(&self, props: &Expression<'_>) -> bool {
        let caller = |expression: &Expression<'_>| match unwrap_type_assertions(expression) {
            Expression::Identifier(id) => self.untouched(id, &self.module.caller_params),
            Expression::StaticMemberExpression(member) => {
                member.property.name != "asChild"
                    && matches!(unwrap_type_assertions(&member.object), Expression::Identifier(id) if self.untouched(id, &self.module.props_params))
            }
            _ => false,
        };
        match unwrap_type_assertions(props) {
            Expression::ObjectExpression(object) => object.properties.iter().all(|property| match property {
                ObjectPropertyKind::SpreadProperty(spread) => caller(&spread.argument),
                ObjectPropertyKind::ObjectProperty(property) => {
                    !property.computed
                        && property.kind == PropertyKind::Init
                        && crate::eval::property_name(&property.key).is_some_and(|name| plain_key(&name))
                        && caller(&property.value)
                }
            }),
            props => caller(props),
        }
    }

    fn renders_slot(&self, call: &CallExpression<'_>) -> bool {
        matches!(unwrap_type_assertions(&call.callee), Expression::Identifier(id)
            if self.module.symbol(id).is_some_and(|symbol| self.module.slot_renders.contains(&symbol)))
    }

    fn react_call(&self, call: &CallExpression<'_>, name: &str) -> bool {
        match unwrap_type_assertions(&call.callee) {
            Expression::Identifier(id) => self.module.react_name(id) == Some(name),
            Expression::StaticMemberExpression(member) => member.property.name == name && self.react_callee(&call.callee),
            _ => false,
        }
    }

    fn creates_element(&self, call: &CallExpression<'_>) -> bool {
        self.react_call(call, "createElement")
    }

    fn caller_type(&self, expression: &Expression<'_>) -> Option<bool> {
        match unwrap_type_assertions(expression) {
            Expression::StringLiteral(name) => (!name.value.contains('-')).then_some(false),
            Expression::Identifier(id) => self.unchanged(id, &self.module.as_types).then_some(true),
            Expression::StaticMemberExpression(member) => (member.property.name == "as"
                && matches!(unwrap_type_assertions(&member.object), Expression::Identifier(id) if self.unchanged(id, &self.module.props_params)))
            .then_some(true),
            Expression::LogicalExpression(logical)
                if matches!(logical.operator, oxc::syntax::operator::LogicalOperator::Coalesce | oxc::syntax::operator::LogicalOperator::Or) =>
            {
                Some(self.caller_type(&logical.left)? | self.caller_type(&logical.right)?)
            }
            Expression::ConditionalExpression(conditional) => {
                Some(self.caller_type(&conditional.consequent)? | self.caller_type(&conditional.alternate)?)
            }
            _ => None,
        }
    }

    fn host_element(&self, expression: &Expression<'_>) -> bool {
        match unwrap_type_assertions(expression) {
            Expression::JSXElement(element) => {
                matches!(&element.opening_element.name, JSXElementName::Identifier(name) if !name.name.contains('-'))
                    && !names_attribute(&element.opening_element, &["is"])
            }
            Expression::CallExpression(call) => {
                self.creates_element(call)
                    && call.arguments.first().and_then(|argument| argument.as_expression()).is_some_and(|kind| self.caller_type(kind) == Some(false))
                    && plain_config(call)
            }
            _ => false,
        }
    }

    fn names_caller_type(&self, name: &JSXElementName<'_>) -> bool {
        matches!(name, JSXElementName::IdentifierReference(id) if self.unchanged(id, &self.module.as_types))
    }

    fn unchanged(&self, id: &IdentifierReference<'_>, among: &FxHashSet<SymbolId>) -> bool {
        self.module.symbol(id).is_some_and(|symbol| among.contains(&symbol) && !crate::identity::reassigned(self.module.scoping, symbol))
    }

    fn hands_on_as(&mut self, at: u32, value: &Held) {
        let as_input = Held { inputs: Inputs::named(BTreeSet::from([self.module.names.id("as")])), ..Held::default() };
        self.sink(at, None, &as_input);
        if value.has_elements() {
            self.sink(at, None, &value.elements());
        }
    }

    fn clones(&self, call: &CallExpression<'_>) -> bool {
        self.react_call(call, "cloneElement") || self.renders_slot(call)
    }

    fn class_facts(&self) -> Option<&ClassFacts> {
        self.class.last().and_then(|class| self.module.classes.get(class))
    }

    fn top_class(&self) -> bool {
        self.class.len() == 1 && self.depth == 0
    }

    fn declared_root(&self) -> bool {
        if self.depth != 0 {
            return false;
        }
        self.ancestors.iter().rev().all(|kind| match kind {
            kind if is_erased_wrapper(kind) => true,
            AstKind::VariableDeclarator(_)
            | AstKind::VariableDeclaration(_)
            | AstKind::ExportDeclaration(_)
            | AstKind::ExportNamedDeclaration(_)
            | AstKind::ExportDefaultDeclaration(_) => true,
            AstKind::MethodDefinition(_) | AstKind::ClassBody(_) | AstKind::Class(_) => self.class.len() == 1,
            AstKind::CallExpression(call) => self.module.react.names(self.module.scoping, &call.callee, &["memo", "forwardRef"], true),
            _ => false,
        })
    }

    fn callee_of(&self, callee: &Expression<'_>) -> Callee {
        let module = &self.module;
        match unwrap_type_assertions(callee) {
            Expression::Super(_) => match self.class_facts().map(|facts| &facts.base) {
                Some(Base::React) => Callee::Kept(InPlace::KeptByReact),
                Some(Base::Other(Some(name))) => Callee::Named(name.clone()),
                _ => Callee::Unknown,
            },
            Expression::Identifier(id) => match module.symbol(id) {
                None if READ_GLOBALS.contains(&id.name.as_str()) => Callee::Kept(InPlace::Builtin),
                None if CONVERTING_GLOBALS.contains(&id.name.as_str()) => Callee::Converts { callbacks: false },
                None if SCHEDULING_GLOBALS.contains(&id.name.as_str()) => Callee::PassThrough { calls: &[0] },
                None => Callee::Unknown,
                Some(symbol) if crate::identity::reassigned(module.scoping, symbol) => Callee::Unknown,
                Some(_) if module.react(id) => module.react_name(id).map_or(Callee::Unknown, react_function),
                Some(symbol) if module.setters.contains_key(&symbol) => Callee::State(module.setters[&symbol].clone()),
                Some(symbol) if module.slot_renders.contains(&symbol) => Callee::PassThrough { calls: &[] },
                Some(symbol) if module.sources.contains_key(&symbol) => Callee::Named(id.name.to_string()),
                Some(symbol) => match module.functions.get(&symbol) {
                    Some(scope) if !module.at_root(symbol) => Callee::Local(*scope),
                    Some(_) => Callee::Named(id.name.to_string()),
                    None if module.at_root(symbol) && declares_itself(module.scoping.symbol_flags(symbol), SymbolFlags::Function | SymbolFlags::Class) =>
                    {
                        Callee::Named(id.name.to_string())
                    }
                    None => Callee::Unknown,
                },
            },
            Expression::StaticMemberExpression(member) => {
                let name = member.property.name.as_str();
                if name == "bind" {
                    return Callee::Unknown;
                }
                if module.built_array(&member.object) {
                    if !ARRAY_WRITE_METHODS.contains(&name) {
                        return Callee::PassThrough { calls: array_calls(name) };
                    }
                    return match unwrap_type_assertions(&member.object) {
                        Expression::Identifier(id) => match module.symbol(id) {
                            Some(symbol) if module.at_root(symbol) => Callee::Unknown,
                            symbol => Callee::Stores(symbol),
                        },
                        _ => Callee::Stores(None),
                    };
                }
                if let Some((callee, array)) = self.held_array_method(member) {
                    return Callee::HeldArray { callee, array };
                }
                match unwrap_type_assertions(&member.object) {
                    Expression::ThisExpression(_) if matches!(name, "setState" | "forceUpdate") => {
                        if self.class_facts().is_some_and(ClassFacts::react_state) { Callee::ClassState } else { Callee::Unknown }
                    }
                    Expression::ThisExpression(_) => {
                        self.class_facts().and_then(|facts| facts.own_method(name)).map_or(Callee::Unknown, Callee::Local)
                    }
                    Expression::CallExpression(root) => match unwrap_type_assertions(&root.callee) {
                        Expression::Identifier(id) if matches!(module.react_name(id), Some("createRoot" | "hydrateRoot")) => {
                            Callee::Kept(InPlace::KeptByReact)
                        }
                        _ => Callee::Unknown,
                    },
                    _ if module.children(&member.object) => {
                        if REACT_CHILDREN_METHODS.contains(&name) { Callee::PassThrough { calls: &[1] } } else { Callee::Unknown }
                    }
                    Expression::Identifier(object) if module.react_namespace(object) => react_function(name),
                    Expression::Identifier(object) if module.react(object) => Callee::Unknown,
                    Expression::Identifier(object) => match module.symbol(object) {
                        None if (object.name == "Math" && MATH_METHODS.contains(&name)) || (object.name == "console" && CONSOLE_METHODS.contains(&name)) => {
                            Callee::Converts { callbacks: false }
                        }
                        None if matches!((object.name.as_str(), name), ("JSON", "stringify")) => Callee::Converts { callbacks: true },
                        None if matches!((object.name.as_str(), name), ("Object", "is") | ("Array", "isArray") | ("Number", "isFinite" | "isNaN")) => {
                            Callee::Kept(InPlace::Builtin)
                        }
                        None if matches!((object.name.as_str(), name), ("Object", "keys" | "entries" | "values" | "fromEntries") | ("Array", "of")) => {
                            Callee::PassThrough { calls: &[] }
                        }
                        None if (object.name.as_str(), name) == ("Array", "from") => Callee::PassThrough { calls: &[1] },
                        None => Callee::Unknown,
                        Some(symbol) if module.namespaces.contains(&symbol) => Callee::Named(format!("{}.{name}", object.name)),
                        Some(_) => Callee::Unknown,
                    },
                    _ => Callee::Unknown,
                }
            }
            _ => Callee::Unknown,
        }
    }

    fn this_position(&self, call: &CallExpression<'a>) -> Option<usize> {
        let Expression::StaticMemberExpression(member) = unwrap_type_assertions(&call.callee) else { return None };
        match member.property.name.as_str() {
            "from" => Some(2),
            "map" | "forEach" if self.module.children(&member.object) => Some(2),
            name if ARRAY_CALLBACK_METHODS.iter().any(|(method, _)| *method == name) && !name.starts_with("reduce") => Some(1),
            _ => None,
        }
    }

    fn held_array_method(&self, member: &StaticMemberExpression<'_>) -> Option<(String, String)> {
        let Expression::Identifier(object) = unwrap_type_assertions(&member.object) else { return None };
        let symbol = self.module.symbol(object)?;
        (self.module.arrays.held.contains(&symbol) && ARRAY_READ_METHODS.contains(&member.property.name.as_str()))
            .then(|| (format!("{}.{}", object.name, member.property.name), object.name.to_string()))
    }

    fn callbacks(&mut self, call: &CallExpression<'a>, current: Option<Span>, calls: &[usize], value: &Held) {
        for (position, argument) in call.arguments.iter().enumerate() {
            let higher = calls.contains(&position);
            let Some(expression) = argument.as_expression().map(unwrap_type_assertions) else {
                if !calls.is_empty() {
                    self.sink(call.span.start, None, value);
                }
                continue;
            };
            if position == 0
                && self.clones(call)
                && Some(expression.span()) != current
                && !(self.host_element(expression) && plain_config(call))
            {
                if value.has_elements() {
                    self.sink(call.span.start, None, &value.elements());
                }
                continue;
            }
            if position == 0 && self.creates_element(call) {
                if let Some(caller_as) = self.caller_type(expression) {
                    if caller_as {
                        self.hands_on_as(call.span.start, value);
                    }
                    continue;
                }
            }
            match expression {
                expression if Some(expression.span()) == current => {}
                Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_) => {
                    if let Some(scope) = function_scope(expression) {
                        self.module.taint(scope, value);
                    }
                }
                Expression::Identifier(id) => match self.module.function_of(id) {
                    Some((name, scope)) => {
                        if let Some(scope) = scope {
                            self.module.taint(scope, value);
                        }
                        if name.is_some() {
                            self.sink(call.span.start, name, value);
                        }
                    }
                    None if higher && may_be_function(expression) => self.sink(call.span.start, None, value),
                    None => {}
                },
                expression if higher && may_be_function(expression) => self.sink(call.span.start, None, value),
                _ => {}
            }
        }
    }

    fn climb(&mut self, span: Span, value: &Held) {
        self.climb_from(self.ancestors.len(), span, false, value);
    }

    fn climb_from(&mut self, mut at: usize, span: Span, mut returning: bool, value: &Held) {
        if value.is_empty() {
            return;
        }
        let mut current = span;
        while at > 0 {
            at -= 1;
            let parent = self.ancestors[at];
            match self.place(at, parent, current, returning, value) {
                Place::Carry => current = parent.span(),
                Place::Becomes(next) => return self.climb_from(at, parent.span(), returning, &next),
                Place::Kept(_) => return,
                Place::Handed => {
                    self.sink(parent.span().start, None, value);
                    return;
                }
            }
            if self.returned(at, current, value).is_some() {
                return;
            }
            match parent {
                AstKind::ReturnStatement(_) => returning = true,
                AstKind::Function(_) | AstKind::ArrowFunctionExpression(_) => returning = false,
                _ => {}
            }
        }
    }

    fn returned(&mut self, at: usize, current: Span, value: &Held) -> Option<InPlace> {
        let scope = match self.ancestors[at] {
            AstKind::Function(function) if function.span == current => function.scope_id.get()?,
            AstKind::ArrowFunctionExpression(arrow) if arrow.span == current => arrow.scope_id.get()?,
            _ => return None,
        };
        let method = match at.checked_sub(1).and_then(|index| self.ancestors.get(index)) {
            Some(AstKind::MethodDefinition(method)) => Some(method.key.static_name().is_some_and(|name| name == "render")),
            _ => None,
        };
        if let Some(render) = method {
            self.module.give_back(scope, value);
            self.top_join(current.start, value);
            return Some(if render { InPlace::Rendered } else { InPlace::Returned });
        }
        if self.module.roots.contains(&scope) {
            self.top_join(current.start, value);
            return Some(InPlace::Rendered);
        }
        if self.module.bound.contains(&scope) {
            self.module.give_back(scope, value);
            return Some(InPlace::Returned);
        }
        None
    }

    fn converted(value: &Held) -> Place {
        if value.runs_hooks() {
            Place::Handed
        } else {
            Place::Kept(InPlace::Primitive)
        }
    }

    fn iterated(value: &Held) -> Place {
        if value.runs_hooks() {
            Place::Handed
        } else {
            Place::Carry
        }
    }

    fn member_read(&mut self, at: usize, span: Span, name: Option<&str>, value: &Held) -> Place {
        match (Self::read_through(value), name) {
            (Place::Carry, name) if matches!(value.inputs, Inputs::AllBut(_)) && !self.is_callee(at, span) => Place::Becomes(match name {
                Some(name) => value.member(self.module.names.id(name)),
                None => Held { inputs: Inputs::Every, ..value.clone() },
            }),
            (place, _) => place,
        }
    }

    fn is_callee(&self, at: usize, span: Span) -> bool {
        let mut span = span;
        let mut parent = at.wrapping_sub(1);
        while let Some(kind) = self.ancestors.get(parent).filter(|kind| is_erased_wrapper(kind)) {
            span = kind.span();
            parent = parent.wrapping_sub(1);
        }
        match self.ancestors.get(parent) {
            Some(AstKind::CallExpression(call)) => call.callee.span() == span,
            Some(AstKind::TaggedTemplateExpression(_)) => true,
            _ => false,
        }
    }

    fn read_through(value: &Held) -> Place {
        if value.hookable {
            Place::Handed
        } else {
            Place::Carry
        }
    }

    fn place(&mut self, at: usize, parent: AstKind<'a>, current: Span, returning: bool, value: &Held) -> Place {
        match parent {
            AstKind::IfStatement(_)
            | AstKind::BlockStatement(_)
            | AstKind::SwitchStatement(_)
            | AstKind::SwitchCase(_)
            | AstKind::LabeledStatement(_)
            | AstKind::TryStatement(_)
            | AstKind::CatchClause(_)
            | AstKind::WhileStatement(_)
            | AstKind::DoWhileStatement(_)
            | AstKind::ForStatement(_)
            | AstKind::ForInStatement(_)
            | AstKind::ForOfStatement(_)
                if returning =>
            {
                Place::Carry
            }
            kind if is_erased_wrapper(&kind) => Place::Carry,
            AstKind::ObjectProperty(property) if property.computed && property.key.span() == current => Self::converted(value),
            AstKind::ObjectExpression(object) if self.module.hookable_objects.contains(&object.span.start) && !value.hookable => {
                Place::Becomes(value.hooked())
            }
            AstKind::Function(function) if function.r#async && value.runs_hooks() => Place::Handed,
            AstKind::ArrowFunctionExpression(arrow) if arrow.r#async && value.runs_hooks() => Place::Handed,
            AstKind::ChainExpression(_)
            | AstKind::ArrayExpression(_)
            | AstKind::ObjectExpression(_)
            | AstKind::ObjectProperty(_)
            | AstKind::LogicalExpression(_)
            | AstKind::JSXExpressionContainer(_)
            | AstKind::JSXAttribute(_)
            | AstKind::JSXOpeningElement(_)
            | AstKind::JSXFragment(_)
            | AstKind::FunctionBody(_)
            | AstKind::Function(_)
            | AstKind::ArrowFunctionExpression(_)
            | AstKind::ReturnStatement(_) => Place::Carry,
            AstKind::SpreadElement(_) if matches!(self.ancestors.get(at.wrapping_sub(1)), Some(AstKind::ObjectExpression(_))) => {
                Self::read_through(value)
            }
            AstKind::JSXSpreadAttribute(_) => Self::read_through(value),
            AstKind::AwaitExpression(_) | AstKind::SpreadElement(_) | AstKind::JSXSpreadChild(_) => Self::iterated(value),
            AstKind::StaticMemberExpression(member) if member.object.span() == current => {
                self.member_read(at, member.span, Some(member.property.name.as_str()), value)
            }
            AstKind::ComputedMemberExpression(member) if member.object.span() == current => {
                self.member_read(at, member.span, member.static_property_name().and_then(oxc::str::JSStr::as_str), value)
            }
            AstKind::PrivateFieldExpression(member) if member.object.span() == current => Self::read_through(value),
            AstKind::ComputedMemberExpression(_) => Self::converted(value),
            AstKind::ConditionalExpression(conditional) if conditional.test.span() == current => Place::Kept(InPlace::Primitive),
            AstKind::ConditionalExpression(_) => Place::Carry,
            AstKind::SequenceExpression(sequence) => {
                if sequence.expressions.last().map(GetSpan::span) == Some(current) {
                    Place::Carry
                } else {
                    Place::Kept(InPlace::Discarded)
                }
            }
            AstKind::TemplateLiteral(_) => {
                if matches!(self.ancestors.get(at.wrapping_sub(1)), Some(AstKind::TaggedTemplateExpression(_))) {
                    Place::Handed
                } else {
                    Self::converted(value)
                }
            }
            AstKind::BinaryExpression(binary) => match binary.operator {
                BinaryOperator::Instanceof if binary.left.span() == current => {
                    if intrinsic(&binary.right, |id| self.module.symbol(id).is_none()) {
                        Place::Kept(InPlace::Primitive)
                    } else {
                        Place::Handed
                    }
                }
                BinaryOperator::StrictEquality | BinaryOperator::StrictInequality => Place::Kept(InPlace::Primitive),
                BinaryOperator::In if binary.right.span() == current => Place::Kept(InPlace::Primitive),
                _ => Self::converted(value),
            },
            AstKind::UnaryExpression(unary) => match unary.operator {
                UnaryOperator::UnaryNegation | UnaryOperator::UnaryPlus | UnaryOperator::BitwiseNot => Self::converted(value),
                UnaryOperator::Delete => Place::Kept(InPlace::Discarded),
                _ => Place::Kept(InPlace::Primitive),
            },
            AstKind::UpdateExpression(_) => Self::converted(value),
            AstKind::PrivateInExpression(_)
            | AstKind::IfStatement(_)
            | AstKind::WhileStatement(_)
            | AstKind::DoWhileStatement(_)
            | AstKind::ForStatement(_)
            | AstKind::SwitchStatement(_)
            | AstKind::SwitchCase(_) => Place::Kept(InPlace::Primitive),
            AstKind::ExpressionStatement(_)
            | AstKind::BlockStatement(_)
            | AstKind::LabeledStatement(_)
            | AstKind::TryStatement(_)
            | AstKind::CatchClause(_) => Place::Kept(InPlace::Discarded),
            AstKind::ExportDefaultDeclaration(_) => {
                self.declared_hooks(current.start, value);
                self.module.top_join("default", value);
                Place::Kept(InPlace::Exported)
            }
            AstKind::ExportNamedDeclaration(_) | AstKind::ExportDeclaration(_) | AstKind::ExportSpecifier(_) => {
                Place::Kept(InPlace::Exported)
            }
            AstKind::JSXElement(element) => self.element(at, element, current, value),
            AstKind::CallExpression(call) => self.call(call, current, value),
            AstKind::VariableDeclarator(declarator) => {
                if declarator.init.as_ref().map(GetSpan::span) != Some(current) {
                    return Place::Kept(InPlace::Discarded);
                }
                let using = matches!(self.ancestors.get(at.wrapping_sub(1)), Some(AstKind::VariableDeclaration(declaration)) if declaration.kind.is_using());
                let read = match &declarator.id {
                    BindingPattern::BindingIdentifier(_) => Place::Carry,
                    BindingPattern::ArrayPattern(_)
                        if !matches!(current_call(declarator.init.as_ref()), Some(call) if self.react_callee(&call.callee)) =>
                    {
                        Self::iterated(value)
                    }
                    _ => Self::read_through(value),
                };
                if using || matches!(read, Place::Handed) {
                    return Place::Handed;
                }
                self.module.hold_pattern(&declarator.id, value);
                if self.depth == 0 {
                    self.top_join(current.start, value);
                }
                Place::Kept(InPlace::Bound)
            }
            AstKind::AssignmentPattern(pattern) => {
                if pattern.right.span() == current {
                    self.module.hold_pattern(&pattern.left, value);
                }
                Place::Kept(InPlace::Bound)
            }
            AstKind::FormalParameter(parameter) => {
                self.module.hold_pattern(&parameter.pattern, value);
                Place::Kept(InPlace::Bound)
            }
            AstKind::AssignmentExpression(assignment) => {
                let logical = assignment.operator == AssignmentOperator::Assign || assignment.operator.is_logical();
                if assignment.right.span() != current {
                    return if logical { Place::Kept(InPlace::Discarded) } else { Self::converted(value) };
                }
                if !logical {
                    return Self::converted(value);
                }
                self.store(&assignment.left, value)
            }
            AstKind::ForOfStatement(statement) if statement.right.span() == current => {
                if value.runs_hooks() {
                    return Place::Handed;
                }
                self.store_for(&statement.left, value)
            }
            AstKind::ForInStatement(statement) if statement.right.span() == current => Place::Kept(InPlace::Primitive),
            AstKind::Class(class) if class.heritage.as_ref().is_some_and(|heritage| heritage.expression.span() == current) => {
                Place::Handed
            }
            AstKind::PropertyDefinition(property) if property.computed && property.key.span() == current => Self::converted(value),
            AstKind::MethodDefinition(method) if method.computed && method.key.span() == current => Self::converted(value),
            AstKind::PropertyDefinition(_) if !self.class.is_empty() && value.has_elements() => Place::Handed,
            AstKind::PropertyDefinition(_) | AstKind::MethodDefinition(_) | AstKind::ClassBody(_) | AstKind::Class(_)
                if !self.class.is_empty() =>
            {
                Place::Kept(InPlace::Instance)
            }
            _ => Place::Handed,
        }
    }

    fn store(&mut self, target: &AssignmentTarget<'a>, value: &Held) -> Place {
        match target {
            AssignmentTarget::AssignmentTargetIdentifier(id) => match self.module.symbol(id) {
                Some(symbol) if !self.module.at_root(symbol) => {
                    self.module.hold(symbol, value);
                    Place::Kept(InPlace::Bound)
                }
                _ => Place::Handed,
            },
            target => {
                let Some(member) = target.as_member_expression() else {
                    return Place::Handed;
                };
                let name = match member {
                    oxc::ast::ast::MemberExpression::PrivateFieldExpression(private) => Some(format!("#{}", private.field.name)),
                    member => member.static_property_name().and_then(oxc::str::JSStr::as_str).map(str::to_string),
                };
                match unwrap_type_assertions(member.object()) {
                    Expression::ThisExpression(_)
                        if !value.has_elements()
                            && name.as_deref().is_some_and(|name| self.class_facts().is_some_and(|facts| facts.plain_store(name))) =>
                    {
                        Place::Kept(InPlace::Instance)
                    }
                    Expression::Identifier(id) => match self.module.symbol(id).filter(|symbol| self.module.in_place.contains(symbol)) {
                        Some(symbol) => {
                            self.module.hold(symbol, value);
                            Place::Kept(InPlace::Bound)
                        }
                        None => Place::Handed,
                    },
                    _ => Place::Handed,
                }
            }
        }
    }

    fn store_for(&mut self, left: &oxc::ast::ast::ForStatementLeft<'a>, value: &Held) -> Place {
        match left {
            oxc::ast::ast::ForStatementLeft::VariableDeclaration(declaration) => {
                if declaration.kind.is_using() {
                    return Place::Handed;
                }
                for declarator in &declaration.declarations {
                    self.module.hold_pattern(&declarator.id, value);
                }
                Place::Kept(InPlace::Bound)
            }
            target => match target.as_assignment_target() {
                Some(target) => self.store(target, value),
                None => Place::Handed,
            },
        }
    }

    fn element(&mut self, at: usize, element: &JSXElement<'a>, current: Span, value: &Held) -> Place {
        let opening = &element.opening_element;
        if opening.name.span() == current || element.closing_element.as_ref().is_some_and(|closing| closing.name.span() == current) {
            return Place::Kept(InPlace::Discarded);
        }
        let through = match (self.ancestors.get(at + 1), self.ancestors.get(at + 2)) {
            (Some(AstKind::JSXOpeningElement(_)), Some(kind)) => Some(*kind),
            _ => None,
        };
        let is = opening.attributes.iter().any(|attribute| {
            matches!(attribute, oxc::ast::ast::JSXAttributeItem::Attribute(attribute)
                if matches!(&attribute.name, oxc::ast::ast::JSXAttributeName::Identifier(name) if name.name == "is"))
        });
        let host = match &opening.name {
            JSXElementName::Identifier(id) => Some(id.name.contains('-') || is),
            JSXElementName::NamespacedName(_) => Some(is),
            _ => None,
        };
        if value.hookable {
            return Place::Handed;
        }
        if let Some(custom) = host {
            if custom && through.is_some() {
                return Place::Handed;
            }
            return Place::Carry;
        }
        if self.names_caller_type(&opening.name) {
            self.hands_on_as(element.span.start, value);
            return Place::Carry;
        }
        let provider = matches!(&opening.name, JSXElementName::MemberExpression(member) if member.property.name == "Provider");
        let in_value = match through {
            Some(AstKind::JSXAttribute(attribute)) => {
                matches!(&attribute.name, oxc::ast::ast::JSXAttributeName::Identifier(name) if name.name == "value")
            }
            Some(AstKind::JSXSpreadAttribute(_)) => true,
            _ => false,
        };
        if provider && in_value {
            return Place::Handed;
        }
        let key = match through {
            Some(AstKind::JSXAttribute(attribute)) => match &attribute.name {
                oxc::ast::ast::JSXAttributeName::Identifier(name) => WalkProp::Named(self.module.names.id(&name.name)),
                oxc::ast::ast::JSXAttributeName::NamespacedName(name) => {
                    WalkProp::Named(self.module.names.id(&format!("{}:{}", name.namespace.name, name.name.name)))
                }
            },
            Some(AstKind::JSXSpreadAttribute(_)) => WalkProp::Spread,
            _ => WalkProp::Children,
        };
        if let Some(receiver) = self.module.receivers.get_mut(&element.span.start) {
            receiver.props.entry(key).or_default().join(value);
            if receiver.reached.held.join(value) {
                self.module.grew(Key::Receiver(element.span.start));
            }
            return Place::Kept(InPlace::Received);
        }
        let named = match &opening.name {
            JSXElementName::IdentifierReference(id) => Some((id.name.to_string(), Some(&**id))),
            JSXElementName::MemberExpression(member) => jsx_member_path(member).map(|path| (path, jsx_member_root(member))),
            _ => None,
        };
        let Some((tag, root)) = named else { return Place::Handed };
        if root.is_some_and(|root| self.module.react(root)) {
            return Place::Carry;
        }
        let origin = root.map_or(TagOrigin::Nested, |root| tag_origin(self.module.scoping, root));
        let polymorphic = opening
            .attributes
            .iter()
            .map(|attribute| match attribute {
                oxc::ast::ast::JSXAttributeItem::SpreadAttribute(_) => Polymorphic::Open,
                oxc::ast::ast::JSXAttributeItem::Attribute(attribute) => match &attribute.name {
                    oxc::ast::ast::JSXAttributeName::Identifier(name) if name.name == "as" => {
                        match crate::jsx_scan::eval_jsx_attribute_value(&attribute.value) {
                            crate::jsx_scan::PropValueResult::Static(serde_json::Value::String(tag)) if !tag.contains('-') => {
                                Polymorphic::Host
                            }
                            _ => Polymorphic::Open,
                        }
                    }
                    oxc::ast::ast::JSXAttributeName::Identifier(name) if name.name == "asChild" || name.name == "is" => Polymorphic::Open,
                    _ => Polymorphic::No,
                },
            })
            .max()
            .unwrap_or(Polymorphic::No);
        let site = self.site_shape(element);
        let exposed = names_attribute(opening, &["ref"]);
        let reached = Reached { top: Rc::clone(&self.top), held: value.clone() };
        let (tag, origin, also) = match self.module.aliases.get(&element.span.start) {
            Some(tags) if !tags.is_empty() => (tags[0].0.clone(), tags[0].1, tags[1..].to_vec()),
            _ => (tag, origin, Vec::new()),
        };
        let props = BTreeMap::from([(key, value.clone())]);
        self.module.receivers.insert(element.span.start, Receiver { tag, origin, also, polymorphic, site, exposed, reached, props });
        self.module.grew(Key::Receiver(element.span.start));
        Place::Kept(InPlace::Received)
    }

    fn site_shape(&self, element: &JSXElement<'a>) -> SiteShape {
        use oxc::ast::ast::{JSXAttributeItem, JSXAttributeName, JSXChild};
        let mut site = SiteShape::default();
        for attribute in &element.opening_element.attributes {
            match attribute {
                JSXAttributeItem::SpreadAttribute(spread) => site.spreads.push(self.spread_arg(&spread.argument)),
                JSXAttributeItem::Attribute(attribute) => match &attribute.name {
                    JSXAttributeName::Identifier(name) if name.name == "as" => {
                        let host = matches!(crate::jsx_scan::eval_jsx_attribute_value(&attribute.value),
                            crate::jsx_scan::PropValueResult::Static(serde_json::Value::String(tag)) if !tag.contains('-'));
                        site.as_open |= !host;
                    }
                    JSXAttributeName::Identifier(name) if name.name == "is" => site.as_open = true,
                    JSXAttributeName::Identifier(name) if name.name == "asChild" => {
                        let child = match super::written_children(&element.children)[..] {
                            [JSXChild::Element(child)] => match &child.opening_element.name {
                                JSXElementName::Identifier(id) => Some(id.name.to_string()),
                                JSXElementName::IdentifierReference(id) => Some(id.name.to_string()),
                                JSXElementName::MemberExpression(member) => jsx_member_path(member),
                                _ => None,
                            },
                            _ => None,
                        };
                        site.as_child = Some(child);
                    }
                    _ => {}
                },
            }
        }
        site.own_children = self.own_children(element);
        site
    }

    fn own_children(&self, element: &JSXElement<'a>) -> bool {
        use oxc::ast::ast::{JSXAttributeItem, JSXAttributeName, JSXChild, JSXExpression};
        let attribute = element.opening_element.attributes.iter().any(|attribute| {
            matches!(attribute, JSXAttributeItem::Attribute(attribute) if matches!(&attribute.name, JSXAttributeName::Identifier(name) if name.name == "children"))
        });
        if attribute {
            return false;
        }
        let child = match super::written_children(&element.children)[..] {
            [] => return true,
            [JSXChild::ExpressionContainer(container)] => &container.expression,
            _ => return false,
        };
        let (JSXExpression::Identifier(id), Some(BindingPattern::ObjectPattern(object))) = (child, self.own_param()) else {
            return false;
        };
        let Some(symbol) = self.module.symbol(id) else { return false };
        !crate::identity::reassigned(self.module.scoping, symbol)
            && object.properties.iter().any(|property| {
                !property.computed
                    && property.key.static_name().is_some_and(|key| key == "children")
                    && matches!(&property.value, BindingPattern::BindingIdentifier(binding) if binding.symbol_id.get() == Some(symbol))
            })
    }

    fn own_param(&self) -> Option<&'a BindingPattern<'a>> {
        self.ancestors.iter().find_map(|kind| {
            let (scope, params) = match kind {
                AstKind::Function(function) => (function.scope_id.get()?, &function.params),
                AstKind::ArrowFunctionExpression(arrow) => (arrow.scope_id.get()?, &arrow.params),
                _ => return None,
            };
            if !self.module.roots.contains(&scope) {
                return None;
            }
            Some(&params.items.first()?.pattern)
        })
    }

    fn spread_arg(&self, argument: &Expression<'a>) -> SpreadArg {
        let mut listed = Vec::new();
        if literal_keys(argument, false, &mut listed, &|id| self.module.symbol(id).is_none()) {
            return SpreadArg::Keys(listed);
        }
        let returned = |callee: SymbolId| SpreadArg::Returned(self.module.scoping.symbol_name(callee).to_string());
        if let Some(callee) = top_level_callee(self.module.scoping, argument) {
            return returned(callee);
        }
        let Expression::Identifier(id) = unwrap_type_assertions(argument) else { return SpreadArg::Other };
        let Some(symbol) = self.module.symbol(id) else { return SpreadArg::Other };
        if let Some(callee) = self.module.call_consts.get(&symbol) {
            return returned(*callee);
        }
        let own = self.own_param().and_then(|pattern| match pattern {
            BindingPattern::BindingIdentifier(binding) => binding.symbol_id.get(),
            BindingPattern::ObjectPattern(object) => super::object_rest(object).and_then(|(_, rest)| rest.symbol_id.get()),
            _ => None,
        });
        match (own, self.top.as_ref()) {
            (Some(own), [name]) if own == symbol && !self.module.reshaped.contains(&symbol) => SpreadArg::Props(name.clone()),
            _ => SpreadArg::Other,
        }
    }

    fn call(&mut self, call: &CallExpression<'a>, current: Span, value: &Held) -> Place {
        if self.module.chain_spans.iter().any(|(start, end)| *start <= call.span.start && call.span.end <= *end) {
            return Place::Kept(InPlace::Builder);
        }
        if call.callee.span() == current {
            return self.called(call, value);
        }
        let callee = self.callee_of(&call.callee);
        let position = call.arguments.iter().position(|argument| argument.span() == current);
        if self.renders_slot(call) {
            match self.child_clone(call) {
                Some(gated) => self.clones_children(gated),
                None => return Place::Handed,
            }
        }
        let config = position == Some(1)
            && (self.clones(call) || self.creates_element(call))
            && call.arguments.get(1).and_then(|argument| argument.as_expression()).is_some_and(|props| self.clone_props(props));
        if value.hookable
            && !config
            && matches!(callee, Callee::Kept(_) | Callee::PassThrough { .. } | Callee::Converts { .. } | Callee::State(_) | Callee::ClassState)
        {
            return Place::Handed;
        }
        if matches!(call.callee, Expression::Super(_)) && position.is_some_and(|position| position > 0) {
            return Place::Handed;
        }
        let converts = match &callee {
            Callee::PassThrough { calls } => position.is_some_and(|position| !calls.contains(&position)),
            Callee::HeldArray { callee, .. } => {
                let name = callee.rsplit('.').next().unwrap_or_default();
                position.is_some_and(|position| !array_calls(name).contains(&position))
            }
            Callee::Converts { callbacks } => !(*callbacks && position == Some(1)),
            _ => false,
        };
        if converts && value.inputs.any() && !self.react_callee(&call.callee) && !self.renders_slot(call) {
            return Place::Handed;
        }
        if position == Some(0) && self.clones(call) {
            let literal = call.arguments.get(1).is_none_or(|props| {
                matches!(props.as_expression().map(unwrap_type_assertions), Some(Expression::ObjectExpression(object)) if plain_object(object))
            });
            let callers = call.arguments.len() <= 2
                && call.arguments.get(1).is_none_or(|props| props.as_expression().is_some_and(|props| self.clone_props(props)));
            if !literal && !callers {
                return Place::Handed;
            }
        }
        if self.this_position(call).is_some_and(|this| call.arguments.get(this).is_some_and(|argument| argument.span() == current)) {
            return Place::Handed;
        }
        match callee {
            Callee::Kept(reason) => Place::Kept(reason),
            Callee::Unknown => Place::Handed,
            Callee::Converts { callbacks } => {
                if callbacks {
                    self.callbacks(call, Some(current), &[1], value);
                }
                Place::Kept(InPlace::Primitive)
            }
            Callee::Named(name) => {
                self.sink(call.span.start, Some(name), value);
                Place::Carry
            }
            Callee::Local(scope) => {
                self.module.taint(scope, value);
                Place::Carry
            }
            Callee::PassThrough { calls } => {
                self.callbacks(call, Some(current), calls, value);
                if config && value.hookable {
                    Place::Becomes(Held { hookable: false, ..value.clone() })
                } else {
                    Place::Carry
                }
            }
            Callee::State(states) => {
                for symbol in &states {
                    self.module.hold(*symbol, value);
                }
                Place::Kept(InPlace::KeptByReact)
            }
            Callee::ClassState => Place::Kept(InPlace::KeptByReact),
            Callee::HeldArray { callee, array } => self.array_method(call, current, Some((callee, array)), value),
            Callee::Stores(array) => {
                if let Some(symbol) = array {
                    self.module.hold(symbol, value);
                }
                Place::Carry
            }
        }
    }

    fn array_method(&mut self, call: &CallExpression<'a>, current: Span, held: Option<(String, String)>, value: &Held) -> Place {
        let name = match unwrap_type_assertions(&call.callee) {
            Expression::StaticMemberExpression(member) => member.property.name.as_str(),
            _ => "",
        };
        self.callbacks(call, Some(current), array_calls(name), value);
        if let Some((callee, array)) = held {
            self.module.sink(call.span.start, Some(callee), Some(array), &self.top, value);
        }
        Place::Carry
    }

    fn called(&mut self, call: &CallExpression<'a>, value: &Held) -> Place {
        let callee = unwrap_type_assertions(&call.callee);
        let Expression::StaticMemberExpression(member) = callee else {
            if callee.is_member_expression() {
                return Place::Handed;
            }
            return Place::Carry;
        };
        let this = matches!(member.object, Expression::ThisExpression(_));
        match member.property.name.as_str() {
            "setState" | "forceUpdate" if this && self.class_facts().is_some_and(ClassFacts::react_state) => {
                return Place::Kept(InPlace::KeptByReact);
            }
            name if this && self.class_facts().and_then(|facts| facts.own_method(name)).is_some() => {
                return Place::Kept(InPlace::Instance);
            }
            _ => {}
        }
        if matches!(member.property.name.as_str(), "join" | "toString" | "toLocaleString") && value.runs_hooks() {
            return Place::Handed;
        }
        if self.module.built_array(&member.object) {
            return self.array_method(call, member.object.span(), None, value);
        }
        if let Some(held) = self.held_array_method(member) {
            return self.array_method(call, member.object.span(), Some(held), value);
        }
        Place::Handed
    }

    fn enter_function(&mut self, scope: Option<ScopeId>) {
        if let Some(scope) = scope.filter(|_| self.declared_root()) {
            if self.module.roots.insert(scope) {
                self.module.seed_inputs(scope);
            }
        }
        self.depth += 1;
    }
}

fn may_be_function(expression: &Expression<'_>) -> bool {
    !matches!(
        expression,
        Expression::StringLiteral(_)
            | Expression::NumericLiteral(_)
            | Expression::BigIntLiteral(_)
            | Expression::BooleanLiteral(_)
            | Expression::NullLiteral(_)
            | Expression::RegExpLiteral(_)
            | Expression::TemplateLiteral(_)
            | Expression::ArrayExpression(_)
            | Expression::ObjectExpression(_)
            | Expression::JSXElement(_)
            | Expression::JSXFragment(_)
            | Expression::UnaryExpression(_)
            | Expression::BinaryExpression(_)
            | Expression::UpdateExpression(_)
    ) && !matches!(expression, Expression::Identifier(id) if id.name == "undefined")
}

fn react_function(name: &str) -> Callee {
    match name {
        "createPortal" | "render" | "hydrate" | "hydrateRoot" | "renderToString" | "renderToStaticMarkup"
        | "renderToPipeableStream" | "renderToReadableStream" => Callee::Kept(InPlace::KeptByReact),
        "useReducer" => Callee::PassThrough { calls: &[0, 2] },
        "useOptimistic" | "useDebugValue" => Callee::PassThrough { calls: &[1] },
        "useActionState" | "useFormState" => Callee::PassThrough { calls: &[0] },
        "createElement" | "forwardRef" | "lazy" => Callee::PassThrough { calls: &[0] },
        "memo" => Callee::PassThrough { calls: &[0, 1] },
        "useState" | "useRef" | "useContext" | "useMemo" | "useCallback" | "useEffect" | "useLayoutEffect"
        | "useInsertionEffect" | "useId" | "useDeferredValue" | "useTransition" | "useSyncExternalStore"
        | "useFormStatus" | "startTransition" | "flushSync" | "createContext" | "createRef" | "cloneElement"
        | "isValidElement" | "use" | "createRoot" | "Fragment" | "StrictMode" | "Suspense" => {
            Callee::PassThrough { calls: &[] }
        }
        _ => Callee::Unknown,
    }
}

impl<'a> Visit<'a> for Walk<'_, '_, 'a> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        self.ancestors.push(kind);
    }

    fn leave_node(&mut self, _kind: AstKind<'a>) {
        self.ancestors.pop();
    }

    fn visit_function(&mut self, function: &Function<'a>, flags: oxc::syntax::scope::ScopeFlags) {
        let node = FunctionNode::Function(self.alloc(function), flags);
        let outer = self.enter_unit(function.span.start, node);
        self.enter_function(function.scope_id.get());
        oxc::ast_visit::walk::walk_function(self, function, flags);
        self.depth -= 1;
        self.module.unit = outer;
    }

    fn visit_arrow_function_expression(&mut self, arrow: &oxc::ast::ast::ArrowFunctionExpression<'a>) {
        let outer = self.enter_unit(arrow.span.start, FunctionNode::Arrow(self.alloc(arrow)));
        self.enter_function(arrow.scope_id.get());
        oxc::ast_visit::walk::walk_arrow_function_expression(self, arrow);
        self.depth -= 1;
        self.module.unit = outer;
    }

    fn visit_class(&mut self, class: &Class<'a>) {
        self.class.push(class.span.start);
        if self.top_class() {
            if let Some(Base::Other(name)) = self.class_facts().map(|facts| facts.base.clone()) {
                self.sink(class.span.start, name, &Held::INPUTS);
            }
        }
        if decorated(class) {
            self.sink(class.span.start, None, &Held::INPUTS);
        }
        oxc::ast_visit::walk::walk_class(self, class);
        self.class.pop();
    }

    fn visit_variable_declarator(&mut self, declarator: &oxc::ast::ast::VariableDeclarator<'a>) {
        let top_level = self.ancestors.iter().all(|kind| {
            matches!(kind, AstKind::VariableDeclaration(_) | AstKind::ExportNamedDeclaration(_) | AstKind::ExportDeclaration(_))
        });
        if !top_level {
            oxc::ast_visit::walk::walk_variable_declarator(self, declarator);
            return;
        }
        let own: Rc<[String]> = match &declarator.id {
            BindingPattern::BindingIdentifier(id) => Rc::from([id.name.to_string()]),
            _ => Rc::from([]),
        };
        let statement = std::mem::replace(&mut self.top, own);
        oxc::ast_visit::walk::walk_variable_declarator(self, declarator);
        self.top = statement;
    }

    fn visit_identifier_reference(&mut self, id: &IdentifierReference<'a>) {
        let tag = match self.ancestors.last() {
            Some(AstKind::JSXOpeningElement(opening)) => opening.name.span() == id.span,
            Some(AstKind::JSXClosingElement(_) | AstKind::JSXMemberExpression(_)) => true,
            _ => false,
        };
        if tag {
            return;
        }
        let Some(reference) = id.reference_id.get() else { return };
        if !self.module.scoping.get_reference(reference).is_read() {
            return;
        }
        let value = match super::binding_of(self.module.scoping, reference) {
            Some(symbol) if self.module.identity_records.contains(&symbol) => None,
            Some(symbol) => {
                let mut value = self.module.read(symbol);
                if let Some(scope) = self.module.functions.get(&symbol).copied() {
                    if let Some(returns) = self.module.returned_by(scope) {
                        value.join(&returns);
                    }
                }
                Some(value)
            }
            None if id.name == "arguments" => {
                own_function(&self.ancestors).and_then(|scope| {
                    self.module.note_read(Key::Arguments(scope));
                    self.module.arguments.get(&scope).cloned()
                })
            }
            None => None,
        };
        if let Some(value) = value {
            self.climb(id.span, &value);
        }
    }

    fn visit_this_expression(&mut self, this: &oxc::ast::ast::ThisExpression) {
        if !self.class.is_empty() {
            self.climb(this.span, &Held::INPUTS);
        }
    }

    fn visit_jsx_element(&mut self, element: &JSXElement<'a>) {
        let component = self.module.is_component_tag(&element.opening_element.name);
        oxc::ast_visit::walk::walk_jsx_element(self, element);
        if component {
            if !self.module.element_tags.contains_key(&element.span.start) {
                let mut tags = ElementTags { module: &*self.module, tags: BTreeSet::new() };
                tags.visit_jsx_element(element);
                let tags = tags.tags.iter().map(|tag| self.module.names.id(tag)).collect();
                self.module.element_tags.insert(element.span.start, tags);
            }
            let mut value = Held { tags: self.module.element_tags[&element.span.start].clone(), ..Held::default() };
            self.module.note_read(Key::Receiver(element.span.start));
            if let Some(receiver) = self.module.receivers.get(&element.span.start) {
                value.join(&receiver.reached.held);
            }
            self.climb(element.span, &value);
        }
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        oxc::ast_visit::walk::walk_call_expression(self, call);
        let (states, calls): (Option<Vec<SymbolId>>, &[usize]) = match unwrap_type_assertions(&call.callee) {
            Expression::Identifier(id) => match self.module.symbol(id) {
                Some(symbol) if self.module.setters.contains_key(&symbol) && !crate::identity::reassigned(self.module.scoping, symbol) => {
                    (Some(self.module.setters[&symbol].clone()), &[0])
                }
                _ => (None, &[]),
            },
            Expression::StaticMemberExpression(member)
                if matches!(member.object, Expression::ThisExpression(_))
                    && member.property.name == "setState"
                    && self.class_facts().is_some_and(ClassFacts::react_state) =>
            {
                self.callbacks(call, None, &[0], &Held::INPUTS);
                (None, &[])
            }
            _ => (None, &[]),
        };
        let (states, calls) = match (states, self.module.hook_states.get(&call.span.start)) {
            (None, Some(states)) => match self.callee_of(&call.callee) {
                Callee::PassThrough { calls } => (Some(states.clone()), calls),
                _ => (None, &[][..]),
            },
            other => (other.0, calls),
        };
        if let Some(states) = states {
            let mut state = Held::default();
            for symbol in states {
                state.join(&self.module.read(symbol));
            }
            if !state.is_empty() {
                self.callbacks(call, None, calls, &state);
            }
        }
        let scope = match unwrap_type_assertions(&call.callee) {
            Expression::StaticMemberExpression(member) if matches!(member.object, Expression::ThisExpression(_)) => {
                self.class_facts().and_then(|facts| facts.own_method(&member.property.name))
            }
            _ => None,
        };
        if let Some(returns) = scope.and_then(|scope| self.module.returned_by(scope)) {
            self.climb(call.span, &returns);
        }
    }
}

struct Arrays {
    built: FxHashSet<SymbolId>,
    held: FxHashSet<SymbolId>,
    held_names: BTreeSet<String>,
    misused_imports: BTreeSet<String>,
}

impl Arrays {
    fn of(
        scoping: &Scoping,
        declarations: &Declarations<'_>,
        uses: &[u8],
        sources: &FxHashMap<SymbolId, String>,
        namespaces: &FxHashSet<SymbolId>,
        exported: &FxHashSet<&str>,
    ) -> Self {
        let imports: Vec<SymbolId> = sources.keys().copied().filter(|symbol| !namespaces.contains(symbol)).collect();
        let name = |symbol: &SymbolId| scoping.symbol_name(*symbol).to_string();
        let allowed = |symbol: &SymbolId, kinds: &[Use]| uses[symbol.index()] & !kinds.iter().fold(0, |bits, kind| bits | kind.bit()) == 0;
        let (exported_arrays, private_arrays): (Vec<SymbolId>, Vec<SymbolId>) = declarations
            .module_arrays
            .iter()
            .filter(|symbol| !(declarations.derived_arrays.contains_key(symbol) && exported.contains(scoping.symbol_name(**symbol))))
            .partition(|symbol| exported.contains(scoping.symbol_name(**symbol)));
        let mut built: FxHashSet<SymbolId> = private_arrays
            .into_iter()
            .filter(|symbol| allowed(symbol, &[Use::Read, Use::Write, Use::Rendered]))
            .chain(declarations.local_arrays.iter().copied().filter(|symbol| allowed(symbol, &[Use::Read, Use::Write, Use::Rendered, Use::Returned])))
            .collect();
        loop {
            let unbuilt: Vec<SymbolId> = built
                .iter()
                .copied()
                .filter(|symbol| declarations.derived_arrays.get(symbol).is_some_and(|source| !built.contains(source)))
                .collect();
            if unbuilt.is_empty() {
                break;
            }
            for symbol in unbuilt {
                built.remove(&symbol);
            }
        }
        let held: FxHashSet<SymbolId> =
            exported_arrays.iter().chain(&imports).copied().filter(|symbol| allowed(symbol, &[Use::Read])).collect();
        Arrays {
            built,
            held_names: exported_arrays.iter().filter(|symbol| held.contains(symbol)).map(name).collect(),
            misused_imports: imports.iter().filter(|symbol| !held.contains(symbol)).map(name).collect(),
            held,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Use {
    Read,
    Write,
    Rendered,
    Returned,
    Other,
}

impl Use {
    fn bit(self) -> u8 {
        1 << self as u8
    }
}

enum ArrayUse<'a> {
    Is(Use),
    Callback(&'a str, &'a CallExpression<'a>),
}

fn array_use<'a>(ancestors: &[AstKind<'a>], span: Span) -> ArrayUse<'a> {
    let mut up = ancestors.iter().rev();
    let (current, parent) = super::peel_wrappers(span, &mut up);
    ArrayUse::Is(match parent {
        Some(AstKind::ExportSpecifier(_) | AstKind::SpreadElement(_)) => Use::Read,
        Some(AstKind::ForOfStatement(statement)) if statement.right.span() == current => Use::Read,
        Some(AstKind::StaticMemberExpression(member)) if member.object.span() == current => {
            let name = member.property.name.as_str();
            let mut call = up.clone();
            match super::member_effect(member.span, up) {
                None if name == "length" => Use::Read,
                Some(MemberEffect::Method) if ARRAY_READ_METHODS.contains(&name) => {
                    match super::peel_wrappers(member.span, &mut call) {
                        (_, Some(AstKind::CallExpression(call))) if ARRAY_CALLBACK_METHODS.iter().any(|(method, _)| *method == name) => {
                            return ArrayUse::Callback(name, call);
                        }
                        (_, Some(AstKind::CallExpression(_))) => Use::Read,
                        _ => Use::Other,
                    }
                }
                Some(MemberEffect::Method) if ARRAY_WRITE_METHODS.contains(&name) => Use::Write,
                _ => Use::Other,
            }
        }
        Some(AstKind::ComputedMemberExpression(member)) if member.object.span() == current => {
            if super::member_effect(member.span, up).is_none() {
                Use::Read
            } else {
                Use::Other
            }
        }
        Some(AstKind::JSXExpressionContainer(_)) => match up.next() {
            Some(AstKind::JSXElement(element))
                if matches!(element.opening_element.name, JSXElementName::Identifier(_) | JSXElementName::NamespacedName(_)) =>
            {
                Use::Rendered
            }
            _ => Use::Other,
        },
        Some(AstKind::ReturnStatement(_)) => Use::Returned,
        _ => Use::Other,
    })
}

struct ElementTags<'m, 's> {
    module: &'m Module<'s>,
    tags: BTreeSet<String>,
}

impl<'a> Visit<'a> for ElementTags<'_, '_> {
    fn visit_jsx_opening_element(&mut self, opening: &oxc::ast::ast::JSXOpeningElement<'a>) {
        match self.module.aliases.get(&opening.span.start) {
            Some(tags) => self.tags.extend(tags.iter().map(|(tag, _)| tag.clone())),
            None => self.tags.extend(self.module.component_tag(&opening.name).map(|(tag, _)| tag)),
        }
        oxc::ast_visit::walk::walk_jsx_opening_element(self, opening);
    }
}

const REACT_MODULES: [&str; 8] = [
    "react", "preact", "preact/compat", "react-dom", "react-dom/client", "react-dom/server", "react/jsx-runtime",
    "react/jsx-dev-runtime",
];

fn top_level_names(statement: &Statement<'_>) -> Vec<String> {
    use oxc::ast::ast::{BindingPattern, Declaration, ExportDefaultDeclarationKind};
    let declaration = match statement {
        Statement::ExportDeclaration(export) => Some(&export.declaration),
        Statement::ExportDefaultDeclaration(export) => {
            let id = match &export.declaration {
                ExportDefaultDeclarationKind::FunctionDeclaration(function) => function.id.as_ref(),
                ExportDefaultDeclarationKind::ClassDeclaration(class) => class.id.as_ref(),
                _ => None,
            };
            return id.map(|id| id.name.to_string()).into_iter().chain(["default".to_string()]).collect();
        }
        statement => statement.as_declaration(),
    };
    match declaration {
        Some(Declaration::FunctionDeclaration(function)) => function.id.iter().map(|id| id.name.to_string()).collect(),
        Some(Declaration::ClassDeclaration(class)) => class.id.iter().map(|id| id.name.to_string()).collect(),
        Some(Declaration::VariableDeclaration(variables)) => variables
            .declarations
            .iter()
            .filter_map(|declarator| match &declarator.id {
                BindingPattern::BindingIdentifier(id) => Some(id.name.to_string()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

#[derive(Debug, Clone)]
enum ParamInput {
    Props,
    Every,
    Named { key: String, bare: bool },
    Rest(Vec<String>),
    AsType,
    AsChild,
}

impl ParamInput {
    fn caller(&self) -> bool {
        match self {
            ParamInput::Named { key, bare } => *bare && key != "asChild",
            ParamInput::Rest(named) => named.iter().any(|key| key == "asChild"),
            _ => false,
        }
    }
}

fn param_inputs(params: &oxc::ast::ast::FormalParameters<'_>) -> Vec<(SymbolId, ParamInput)> {
    fn first(pattern: &BindingPattern<'_>, into: &mut Vec<(SymbolId, ParamInput)>) {
        match pattern {
            BindingPattern::ObjectPattern(object) => {
                let mut named = Vec::new();
                for property in &object.properties {
                    let input = match (property.computed, crate::eval::property_name(&property.key)) {
                        (false, Some(key)) => {
                            named.push(key.to_string());
                            let host_default = match &property.value {
                                BindingPattern::BindingIdentifier(_) => true,
                                BindingPattern::AssignmentPattern(assignment) => {
                                    matches!(&assignment.left, BindingPattern::BindingIdentifier(_))
                                        && matches!(&assignment.right, Expression::StringLiteral(name) if !name.value.contains('-'))
                                }
                                _ => false,
                            };
                            let false_default = match &property.value {
                                BindingPattern::BindingIdentifier(_) => true,
                                BindingPattern::AssignmentPattern(assignment) => {
                                    matches!(&assignment.left, BindingPattern::BindingIdentifier(_))
                                        && matches!(&assignment.right, Expression::BooleanLiteral(literal) if !literal.value)
                                }
                                _ => false,
                            };
                            if key == "as" && host_default {
                                ParamInput::AsType
                            } else if key == "asChild" && false_default {
                                ParamInput::AsChild
                            } else {
                                ParamInput::Named { key: key.to_string(), bare: matches!(&property.value, BindingPattern::BindingIdentifier(_)) }
                            }
                        }
                        _ => ParamInput::Every,
                    };
                    into.extend(bindings(&property.value).into_iter().map(|symbol| (symbol, input.clone())));
                }
                if let Some(rest) = &object.rest {
                    into.extend(bindings(&rest.argument).into_iter().map(|symbol| (symbol, ParamInput::Rest(named.clone()))));
                }
            }
            BindingPattern::AssignmentPattern(assignment) => first(&assignment.left, into),
            BindingPattern::BindingIdentifier(_) => into.extend(bindings(pattern).into_iter().map(|symbol| (symbol, ParamInput::Props))),
            pattern => into.extend(bindings(pattern).into_iter().map(|symbol| (symbol, ParamInput::Every))),
        }
    }
    let mut inputs = Vec::new();
    for (index, parameter) in params.items.iter().enumerate() {
        let input = match index {
            0 => {
                first(&parameter.pattern, &mut inputs);
                continue;
            }
            1 => ParamInput::Named { key: "ref".to_string(), bare: false },
            _ => ParamInput::Every,
        };
        inputs.extend(bindings(&parameter.pattern).into_iter().map(|symbol| (symbol, input.clone())));
    }
    if let Some(rest) = &params.rest {
        inputs.extend(bindings(&rest.rest.argument).into_iter().map(|symbol| (symbol, ParamInput::Every)));
    }
    inputs
}

fn plain_config(call: &CallExpression<'_>) -> bool {
    call.arguments.get(1).is_none_or(|config| match config.as_expression().map(unwrap_type_assertions) {
        Some(Expression::NullLiteral(_)) => true,
        Some(Expression::ObjectExpression(object)) => plain_object(object),
        _ => false,
    })
}

fn plain_object(object: &oxc::ast::ast::ObjectExpression<'_>) -> bool {
    object.properties.iter().all(|property| {
        matches!(property, ObjectPropertyKind::ObjectProperty(property)
            if !property.computed && crate::eval::property_name(&property.key).is_some_and(|name| plain_key(&name)))
    })
}

fn names_attribute(opening: &oxc::ast::ast::JSXOpeningElement<'_>, names: &[&str]) -> bool {
    opening.attributes.iter().any(|attribute| match attribute {
        oxc::ast::ast::JSXAttributeItem::SpreadAttribute(_) => true,
        oxc::ast::ast::JSXAttributeItem::Attribute(attribute) => {
            matches!(&attribute.name, oxc::ast::ast::JSXAttributeName::Identifier(name) if names.contains(&name.name.as_str()))
        }
    })
}

fn plain_key(name: &str) -> bool {
    !matches!(name, "ref" | "as" | "asChild" | "is")
}

fn bindings(pattern: &BindingPattern<'_>) -> Vec<SymbolId> {
    let mut bound = Vec::new();
    super::bound_symbols(pattern, &mut bound);
    bound
}
