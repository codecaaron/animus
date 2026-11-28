use std::fmt::Write as _;
use std::path::Path;

use oxc::allocator::Allocator;
use oxc::ast::ast::{ExportDefaultDeclarationKind, Expression, ImportDeclarationSpecifier, Statement};
use oxc::ast::AstKind;
use oxc::parser::{Parser, ParserReturn};
use oxc::semantic::SemanticBuilder;
use oxc::span::{GetSpan, SourceType};
use rustc_hash::{FxHashMap, FxHashSet};

use super::{js_quoted, module_export_name, stub_key};

pub(crate) fn source_type(path: &str) -> SourceType {
    SourceType::from_path(Path::new(path))
        .unwrap_or_else(|_| SourceType::mjs())
        .with_module(true)
}

fn module_key(path: &str, spec: &str, specifier_map: &FxHashMap<(String, String), String>) -> String {
    specifier_map
        .get(&(path.to_string(), spec.to_string()))
        .cloned()
        .unwrap_or_else(|| stub_key(spec))
}

pub(crate) type ModuleRefs = FxHashMap<String, usize>;

pub(crate) fn module_ref(refs: &ModuleRefs, key: &str) -> String {
    match refs.get(key) {
        Some(at) => format!("__modules['#'][{at}]"),
        None => format!("__modules['{}']", js_quoted(key)),
    }
}

fn export_read(refs: &ModuleRefs, key: &str, name: &str) -> String {
    format!("{}['{}']", module_ref(refs, key), js_quoted(name))
}

pub(crate) fn evaluation_order(modules: &FxHashMap<String, Vec<String>>, entry_path: &str) -> Vec<String> {
    let requests = |path: &str| -> Vec<String> {
        modules[path].iter().filter(|target| modules.contains_key(*target)).cloned().collect()
    };
    let mut paths: Vec<&String> = modules.keys().collect();
    paths.sort();
    let mut seen: FxHashSet<String> = FxHashSet::default();
    let mut order: Vec<String> = Vec::new();
    for root in std::iter::once(entry_path).chain(paths.iter().map(|path| path.as_str())) {
        if !modules.contains_key(root) || !seen.insert(root.to_string()) {
            continue;
        }
        let mut stack: Vec<(String, Vec<String>, usize)> = vec![(root.to_string(), requests(root), 0)];
        while let Some((node, children, index)) = stack.last_mut() {
            if let Some(child) = children.get(*index).cloned() {
                *index += 1;
                if seen.insert(child.clone()) {
                    let grandchildren = requests(&child);
                    stack.push((child, grandchildren, 0));
                }
            } else {
                order.push(node.clone());
                stack.pop();
            }
        }
    }
    order
}

#[derive(Clone)]
pub(crate) enum ExportTarget {
    Local(String),
    Indirect { from: String, name: String },
    Namespace { from: String },
}

pub(crate) const PRELUDE: &str = "Object.defineProperty(__modules, '#import', { value: (read) => ({ get value() { return read(); }, \
     set value(_) { throw new TypeError('Assignment to constant variable.'); } }) });\n\
     Object.defineProperty(__modules, '#fields', { value: (data) => { const fields = []; \
     for (let at = 0; at < data.length;) { const colon = data.indexOf(':', at); \
     const end = colon + 1 + Number(data.slice(at, colon)); fields.push(data.slice(colon + 1, end)); at = end; } \
     return fields; } });\n\
     Object.defineProperty(__modules, '#register', { value: (places, data) => { const keys = __modules['#fields'](data); \
     for (let i = 0; i < places.length; i++) __modules['#'][places[i]] = __modules[keys[i]] = {}; } });\n\
     Object.defineProperty(__modules, '#reads', { value: (ns, data) => { const fields = __modules['#fields'](data); \
     for (let i = 0; i < fields.length; i += 4) { const kind = fields[i + 1], read = fields[i + 3]; \
     const at = kind[0] === '#' ? Number(fields[i + 2]) : fields[i + 2]; \
     const get = kind[0] === '#' \
     ? (kind[1] === '*' ? () => __modules['#'][at] : () => __modules['#'][at][read]) \
     : (kind[1] === '*' ? () => __modules[at] : () => __modules[at][read]); \
     Object.defineProperty(ns, fields[i], { enumerable: true, get }); } } });\n\
     Object.defineProperty(__modules, '#run', { value: [] });\n";

pub(crate) fn push_field(data: &mut String, field: &str) {
    let _ = write!(data, "{}:{}", field.encode_utf16().count(), field);
}

pub(crate) enum Getter {
    Local(String),
    Module { module: String, name: Option<String> },
}

#[derive(Default)]
pub(crate) struct ModuleReads(String);

impl ModuleReads {
    pub fn push(&mut self, refs: &ModuleRefs, export: &str, module: &str, name: Option<&str>) {
        let place = refs.get(module).map(|at| at.to_string());
        let kind = match (&place, name) {
            (Some(_), Some(_)) => "#.",
            (Some(_), None) => "#*",
            (None, Some(_)) => "@.",
            (None, None) => "@*",
        };
        push_field(&mut self.0, export);
        push_field(&mut self.0, kind);
        push_field(&mut self.0, place.as_deref().unwrap_or(module));
        push_field(&mut self.0, name.unwrap_or(""));
    }

    pub fn flush(&mut self, bundle: &mut String, exports: &str) {
        if !self.0.is_empty() {
            let _ = writeln!(bundle, "__modules['#reads']({exports}, '{}');", js_quoted(&self.0));
            self.0.clear();
        }
    }
}

fn default_binding_name(scoping: &oxc::semantic::Scoping) -> String {
    let taken: FxHashSet<&str> =
        scoping.symbol_names().chain(scoping.root_unresolved_references().keys().map(|name| name.as_str())).collect();
    std::iter::once("__default".to_string())
        .chain((1..).map(|n| format!("__default{n}")))
        .find(|name| !taken.contains(name.as_str()))
        .expect("an unbounded sequence holds a free name")
}

pub(crate) struct LinkedModule {
    pub exports: Vec<(String, ExportTarget)>,
    pub stars: Vec<String>,
    pub imports: Vec<(String, String)>,
    pub requests: Vec<String>,
    pub link: String,
    pub body: String,
    pub import_refs: Vec<(usize, usize, String)>,
    pieces: Vec<Piece>,
}

enum Cell {
    Export { from: String, name: String },
    Namespace { from: String },
}

enum Piece {
    Text(String),
    Read { cell: std::rc::Rc<Cell>, write: bool, shorthand: Option<String>, local: String },
}

struct Edit {
    start: usize,
    end: usize,
    text: String,
    read: Option<Piece>,
}

pub(crate) type Retarget<'r> = &'r dyn Fn(&str, &str) -> Option<(String, String)>;

impl LinkedModule {
    pub fn render(&mut self, refs: &ModuleRefs, retarget: Retarget<'_>) {
        self.body.clear();
        self.import_refs.clear();
        for piece in &self.pieces {
            match piece {
                Piece::Text(text) => self.body.push_str(text),
                Piece::Read { cell, write, shorthand, local } => {
                    let cell = match &**cell {
                        Cell::Export { from, name } => match retarget(from, name) {
                            Some((module, export)) => export_read(refs, &module, &export),
                            None => export_read(refs, from, name),
                        },
                        Cell::Namespace { from } => module_ref(refs, from),
                    };
                    let read = if *write {
                        format!("__modules['#import'](() => {cell}).value")
                    } else {
                        format!("(0, {cell})")
                    };
                    let start = self.body.len();
                    if let Some(key) = shorthand {
                        let _ = write!(self.body, "{key}: ");
                    }
                    self.body.push_str(&read);
                    self.import_refs.push((start, self.body.len(), local.clone()));
                }
            }
        }
    }
}

pub(crate) fn rewrite_module_for_linking(
    source: &str,
    canonical_path: &str,
    specifier_map: &FxHashMap<(String, String), String>,
    refs: &ModuleRefs,
) -> Result<LinkedModule, String> {
    let allocator = Allocator::default();
    let ParserReturn { program, .. } =
        Parser::new(&allocator, source, source_type(canonical_path)).parse();
    let semantic = SemanticBuilder::new().with_build_nodes(true).build(&program).semantic;
    rewrite_analysed(source, &program, &semantic, canonical_path, specifier_map, refs)
}

pub(crate) fn rewrite_analysed(
    source: &str,
    program: &oxc::ast::ast::Program<'_>,
    semantic: &oxc::semantic::Semantic<'_>,
    canonical_path: &str,
    specifier_map: &FxHashMap<(String, String), String>,
    refs: &ModuleRefs,
) -> Result<LinkedModule, String> {
    let scoping = semantic.scoping();
    let key = |spec: &str| module_key(canonical_path, spec, specifier_map);
    let reserved = |what: &str| {
        Err(format!(
            "module '{canonical_path}' declares `__modules`{what}, which the system loader reserves for \
             the modules it links; rename the binding"
        ))
    };
    let cells: Vec<oxc::semantic::ScopeId> = scoping
        .symbol_ids()
        .filter(|&symbol| scoping.symbol_name(symbol) == "__modules")
        .map(|symbol| scoping.symbol_scope_id(symbol))
        .collect();
    if cells.contains(&scoping.root_scope_id()) {
        return reserved("");
    }

    let mut edits: Vec<Edit> = Vec::new();
    let mut removed: Vec<(usize, usize)> = Vec::new();
    let mut imported = FxHashMap::default();
    let mut import_targets: FxHashMap<String, ExportTarget> = FxHashMap::default();
    let mut module = LinkedModule {
        exports: Vec::new(),
        stars: Vec::new(),
        imports: Vec::new(),
        requests: program
            .body
            .iter()
            .filter_map(|stmt| match stmt {
                Statement::ImportDeclaration(decl) => Some(decl.source.value),
                Statement::ExportFromDeclaration(decl) => Some(decl.source.value),
                Statement::ExportAllDeclaration(decl) => Some(decl.source.value),
                _ => None,
            })
            .map(|specifier| key(&crate::specifier_text(specifier)))
            .collect(),
        link: String::new(),
        body: String::new(),
        import_refs: Vec::new(),
        pieces: Vec::new(),
    };
    let mut local_exports: Vec<(String, String)> = Vec::new();
    let default_name = default_binding_name(scoping);
    let mut remove = |edits: &mut Vec<Edit>, start: u32, end: u32| {
        removed.push((start as usize, end as usize));
        edits.push(Edit { start: start as usize, end: end as usize, text: String::new(), read: None });
    };

    for stmt in &program.body {
        match stmt {
            Statement::ImportDeclaration(decl) => {
                let from = key(&crate::specifier_text(decl.source.value));
                for specifier in decl.specifiers.iter().flatten() {
                    let name = match specifier {
                        ImportDeclarationSpecifier::ImportSpecifier(named) => module_export_name(&named.imported),
                        ImportDeclarationSpecifier::ImportDefaultSpecifier(_) => "default".to_string(),
                        ImportDeclarationSpecifier::ImportNamespaceSpecifier(namespace) => {
                            let local = &namespace.local;
                            import_targets.insert(local.name.to_string(), ExportTarget::Namespace { from: from.clone() });
                            imported.insert(local.symbol_id(), std::rc::Rc::new(Cell::Namespace { from: from.clone() }));
                            continue;
                        }
                    };
                    let local = specifier.local();
                    module.imports.push((from.clone(), name.clone()));
                    import_targets.insert(
                        local.name.to_string(),
                        ExportTarget::Indirect { from: from.clone(), name: name.clone() },
                    );
                    imported.insert(local.symbol_id(), std::rc::Rc::new(Cell::Export { from: from.clone(), name: name.clone() }));
                }
                remove(&mut edits, decl.span.start, decl.span.end);
            }
            Statement::ExportFromDeclaration(decl) => {
                let from = key(&crate::specifier_text(decl.source.value));
                for es in &decl.specifiers {
                    module.exports.push((
                        module_export_name(&es.exported),
                        ExportTarget::Indirect { from: from.clone(), name: module_export_name(&es.local) },
                    ));
                }
                remove(&mut edits, decl.span.start, decl.span.end);
            }
            Statement::ExportDeclaration(decl) => {
                edits.push(Edit {
                    start: decl.span.start as usize,
                    end: decl.declaration.span().start as usize,
                    text: String::new(),
                    read: None,
                });
                collect_declaration_export_names(&decl.declaration, &mut local_exports);
            }
            Statement::ExportNamedDeclaration(decl) => {
                for es in &decl.specifiers {
                    local_exports.push((module_export_name(&es.exported), module_export_name(&es.local)));
                }
                remove(&mut edits, decl.span.start, decl.span.end);
            }
            Statement::ExportDefaultDeclaration(decl) => {
                let start = decl.declaration.span().start;
                let prefix = Edit { start: decl.span.start as usize, end: start as usize, text: String::new(), read: None };
                match &decl.declaration {
                    ExportDefaultDeclarationKind::FunctionDeclaration(function) => match &function.id {
                        Some(id) => local_exports.push(("default".to_string(), id.name.to_string())),
                        None => {
                            edits.push(Edit {
                                start: function.params.span.start as usize,
                                end: function.params.span.start as usize,
                                text: format!(" {default_name}"),
                                read: None,
                            });
                            let _ = writeln!(
                                module.link,
                                "Object.defineProperty({default_name}, 'name', {{ value: 'default', configurable: true }});"
                            );
                            local_exports.push(("default".to_string(), default_name.clone()));
                        }
                    },
                    ExportDefaultDeclarationKind::ClassDeclaration(class) if class.id.is_some() => {
                        let id = class.id.as_ref().map(|id| id.name.to_string()).unwrap_or_default();
                        local_exports.push(("default".to_string(), id));
                    }
                    kind => {
                        let anonymous = match kind {
                            ExportDefaultDeclarationKind::ClassDeclaration(_) => true,
                            kind => kind.as_expression().is_some_and(|expr| match expr.get_inner_expression() {
                                Expression::ArrowFunctionExpression(_) => true,
                                Expression::FunctionExpression(function) => function.id.is_none(),
                                Expression::ClassExpression(class) => class.id.is_none(),
                                _ => false,
                            }),
                        };
                        let opening = if anonymous { "{ default: " } else { "" };
                        edits.push(Edit { text: format!("const {default_name} = {opening}"), ..prefix });
                        if anonymous {
                            let end = decl.declaration.span().end as usize;
                            edits.push(Edit { start: end, end, text: " }.default".to_string(), read: None });
                        }
                        if matches!(kind, ExportDefaultDeclarationKind::ClassDeclaration(_)) {
                            edits.push(Edit {
                                start: decl.span.end as usize,
                                end: decl.span.end as usize,
                                text: ";".to_string(),
                                read: None,
                            });
                        }
                        local_exports.push(("default".to_string(), default_name.clone()));
                        continue;
                    }
                }
                edits.push(prefix);
            }
            Statement::ExportAllDeclaration(decl) => {
                let from = key(&crate::specifier_text(decl.source.value));
                match &decl.exported {
                    Some(exported) => {
                        module.exports.push((module_export_name(exported), ExportTarget::Namespace { from }))
                    }
                    None => module.stars.push(from),
                }
                remove(&mut edits, decl.span.start, decl.span.end);
            }
            _ => {}
        }
    }
    for (exported, local) in local_exports {
        let target = import_targets.get(&local).cloned().unwrap_or(ExportTarget::Local(local));
        module.exports.push((exported, target));
    }

    for (&symbol, cell) in &imported {
        for reference in scoping.get_resolved_references(symbol) {
            let at = reference.scope_id();
            if cells.iter().any(|&scope| at == scope || scoping.scope_is_descendant_of(at, scope)) {
                return reserved(" where it reads an import");
            }
            let node = reference.node_id();
            let span = semantic.nodes().get_node(node).span();
            let (start, end) = (span.start as usize, span.end as usize);
            if removed.iter().any(|&(s, e)| s <= start && end <= e) {
                continue;
            }
            let shorthand = match semantic.nodes().parent_kind(node) {
                AstKind::ObjectProperty(property) if property.shorthand => Some(source[start..end].to_string()),
                AstKind::AssignmentTargetPropertyIdentifier(_) => Some(source[start..end].to_string()),
                _ => None,
            };
            let read = Piece::Read {
                cell: std::rc::Rc::clone(cell),
                write: reference.is_write(),
                shorthand,
                local: scoping.symbol_name(symbol).to_string(),
            };
            edits.push(Edit { start, end, text: String::new(), read: Some(read) });
        }
    }

    edits.sort_by_key(|edit| (edit.start, edit.end));
    let mut at = 0;
    for edit in edits {
        module.pieces.push(Piece::Text(source[at..edit.start].to_string()));
        module.pieces.push(edit.read.unwrap_or(Piece::Text(edit.text)));
        at = edit.end;
    }
    module.pieces.push(Piece::Text(source[at..].to_string()));
    module.render(refs, &|_, _| None);
    Ok(module)
}

pub(crate) fn collect_declaration_export_names(
    declaration: &oxc::ast::ast::Declaration<'_>,
    exports: &mut Vec<(String, String)>,
) {
    match declaration {
        oxc::ast::ast::Declaration::VariableDeclaration(var_decl) => {
            for declarator in &var_decl.declarations {
                collect_binding_names(&declarator.id, exports);
            }
        }
        oxc::ast::ast::Declaration::FunctionDeclaration(fn_decl) => {
            if let Some(id) = &fn_decl.id {
                let name = id.name.to_string();
                exports.push((name.clone(), name));
            }
        }
        oxc::ast::ast::Declaration::ClassDeclaration(class_decl) => {
            if let Some(id) = &class_decl.id {
                let name = id.name.to_string();
                exports.push((name.clone(), name));
            }
        }
        _ => {}
    }
}

fn collect_binding_names(
    pattern: &oxc::ast::ast::BindingPattern<'_>,
    exports: &mut Vec<(String, String)>,
) {
    match pattern {
        oxc::ast::ast::BindingPattern::BindingIdentifier(id) => {
            let name = id.name.to_string();
            exports.push((name.clone(), name));
        }
        oxc::ast::ast::BindingPattern::ObjectPattern(obj) => {
            for prop in &obj.properties {
                collect_binding_names(&prop.value, exports);
            }
        }
        oxc::ast::ast::BindingPattern::ArrayPattern(arr) => {
            for elem in arr.elements.iter().flatten() {
                collect_binding_names(elem, exports);
            }
        }
        oxc::ast::ast::BindingPattern::AssignmentPattern(assign) => {
            collect_binding_names(&assign.left, exports);
        }
    }
}

pub(crate) fn close_stub_stars(
    mut known: Vec<crate::module_table::Terminal<String>>,
    openings: Vec<crate::module_table::Opening>,
    name: &str,
    has: impl Fn(&str) -> bool,
) -> crate::module_table::ExportLookup<String> {
    use crate::module_table::{ExportLookup, OpeningReason, Terminal};
    let provided = !known.is_empty()
        || openings.iter().any(|opening| matches!(&opening.reason, OpeningReason::OutsideStar(stub) if has(stub)));
    for opening in openings {
        match opening.reason {
            OpeningReason::OutsideStar(stub) if provided && !has(&stub) => {}
            OpeningReason::OutsideStar(stub) => {
                let terminal = Terminal::External { module: stub, export: Some(name.to_string()) };
                if !known.contains(&terminal) {
                    known.push(terminal);
                }
            }
            OpeningReason::UnresolvedRequest(_) => {}
        }
    }
    match known.len() {
        0 => ExportLookup::Absent,
        1 => ExportLookup::Resolved(known.remove(0)),
        _ => ExportLookup::Ambiguous(known),
    }
}

pub(crate) struct Linker<'a> {
    table: crate::module_table::ModuleTable<String>,
    keys: Vec<String>,
    index: FxHashMap<String, crate::module_table::ModuleIndex>,
    stubs: &'a FxHashMap<String, FxHashSet<String>>,
}

impl<'a> Linker<'a> {
    pub fn with_routes(
        modules: &FxHashMap<String, LinkedModule>,
        routed: &FxHashMap<String, LinkedModule>,
        stubs: &'a FxHashMap<String, FxHashSet<String>>,
    ) -> Self {
        let modules: FxHashMap<&String, &LinkedModule> = modules.iter().chain(routed.iter()).collect();
        use crate::module_table::{Import, ImportName, ModuleRecord, ModuleTable, Request};
        let mut keys: Vec<String> = modules.keys().map(|key| (*key).clone()).collect();
        keys.sort();
        let index: FxHashMap<String, usize> = keys.iter().enumerate().map(|(at, key)| (key.clone(), at)).collect();
        let mut records: Vec<ModuleRecord<String>> = Vec::with_capacity(keys.len());
        for key in &keys {
            let linked = modules[key];
            let mut requests: Vec<Request> = Vec::new();
            let mut numbered: FxHashMap<Request, usize> = FxHashMap::default();
            let mut request = |from: &str| {
                let target = match index.get(from) {
                    Some(&at) => Request::Module(at),
                    None if stubs.contains_key(from) => Request::Outside(from.to_string()),
                    None => Request::Unresolved(from.to_string()),
                };
                *numbered.entry(target).or_insert_with_key(|target| {
                    requests.push(target.clone());
                    requests.len() - 1
                })
            };
            let mut record = ModuleRecord {
                requests: Vec::new(),
                imports: Vec::new(),
                local_exports: Vec::new(),
                indirect_exports: Vec::new(),
                namespace_exports: Vec::new(),
                star_exports: Vec::new(),
                default_cells: Vec::new(),
            };
            for (exported, target) in &linked.exports {
                match target {
                    ExportTarget::Local(local) => record.local_exports.push((exported.clone(), local.clone())),
                    ExportTarget::Indirect { from, name } => {
                        record.indirect_exports.push((exported.clone(), request(from), name.clone()));
                    }
                    ExportTarget::Namespace { from } => record.namespace_exports.push((exported.clone(), request(from))),
                }
            }
            for star in &linked.stars {
                record.star_exports.push(request(star));
            }
            for (from, name) in &linked.imports {
                record.imports.push(Import { local: String::new(), request: request(from), name: ImportName::Name(name.clone()) });
            }
            record.requests = requests;
            records.push(record);
        }
        Self { table: ModuleTable::new(records), keys, index, stubs }
    }

    pub(crate) fn resolve(&self, module: usize, name: &str) -> crate::module_table::ExportLookup<String> {
        use crate::module_table::ExportLookup;
        match self.table.resolve_export(module, name) {
            ExportLookup::Incomplete { known, openings } => {
                close_stub_stars(known, openings, name, |stub| self.stubs[stub].contains(name))
            }
            lookup => lookup,
        }
    }

    pub(crate) fn read(&self, terminal: &crate::module_table::Terminal<String>, asked: &str) -> Option<Getter> {
        use crate::module_table::Terminal;
        match terminal {
            Terminal::Local { module, binding } => {
                let exports = &self.table.record(*module).local_exports;
                let name = exports
                    .iter()
                    .find(|(exported, local)| exported == asked && local == binding)
                    .or_else(|| exports.iter().find(|(_, local)| local == binding))
                    .map(|(exported, _)| exported)?;
                Some(Getter::Module { module: self.keys[*module].clone(), name: Some(name.clone()) })
            }
            Terminal::Namespace(module) => Some(Getter::Module { module: self.keys[*module].clone(), name: None }),
            Terminal::External { module, export } => Some(Getter::Module { module: module.clone(), name: export.clone() }),
        }
    }

    pub(crate) fn index_of(&self, key: &str) -> Option<usize> {
        self.index.get(key).copied()
    }

    pub fn getters(&self, module: &str) -> Vec<(String, Getter)> {
        use crate::module_table::{ExportLookup, OpeningReason};
        let at = self.index[module];
        let record = self.table.record(at);
        let exported = self.table.exported_names(at);
        let mut names = exported.names;
        for opening in &exported.openings {
            if let OpeningReason::OutsideStar(stub) = &opening.reason {
                let mut stub_names: Vec<&String> = self.stubs[stub].iter().filter(|name| *name != "default").collect();
                stub_names.sort();
                for name in stub_names {
                    if !names.contains(name) {
                        names.push(name.clone());
                    }
                }
            }
        }
        let mut getters = Vec::new();
        for name in names {
            if let Some((_, local)) = record.local_exports.iter().find(|(exported, _)| *exported == name) {
                getters.push((name, Getter::Local(local.clone())));
            } else if let ExportLookup::Resolved(terminal) = self.resolve(at, &name) {
                if let Some(read) = self.read(&terminal, &name) {
                    getters.push((name, read));
                }
            }
        }
        getters.sort_by(|(a, _), (b, _)| a.encode_utf16().cmp(b.encode_utf16()));
        getters
    }
}

pub(crate) fn routed_module(
    record: &crate::module_table::ModuleRecord<String, String>,
    path: &str,
    specifier_map: &FxHashMap<(String, String), String>,
) -> LinkedModule {
    use crate::module_table::ImportName;
    let key = |request: usize| module_key(path, &record.requests[request], specifier_map);
    let mut exports: Vec<(String, ExportTarget)> =
        record.local_exports.iter().map(|(name, local)| (name.clone(), ExportTarget::Local(local.clone()))).collect();
    exports.extend(
        record
            .indirect_exports
            .iter()
            .map(|(name, request, imported)| (name.clone(), ExportTarget::Indirect { from: key(*request), name: imported.clone() })),
    );
    exports.extend(
        record.namespace_exports.iter().map(|(name, request)| (name.clone(), ExportTarget::Namespace { from: key(*request) })),
    );
    LinkedModule {
        exports,
        stars: record.star_exports.iter().map(|&request| key(request)).collect(),
        imports: record
            .imports
            .iter()
            .filter_map(|import| match &import.name {
                ImportName::Name(name) => Some((key(import.request), name.clone())),
                ImportName::Namespace => None,
            })
            .collect(),
        requests: (0..record.requests.len()).map(key).collect(),
        link: String::new(),
        body: String::new(),
        import_refs: Vec::new(),
        pieces: Vec::new(),
    }
}
