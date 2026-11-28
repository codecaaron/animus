use std::cell::Cell;
use std::sync::Arc;

use oxc::ast::ast::{ExportDefaultDeclarationKind, IdentifierReference, ModuleDeclaration, Program};
use oxc::ast_visit::Visit;
use oxc::semantic::{ScopeFlags, ScopeId as ParserScopeId, Scoping, SymbolId};
use oxc::syntax::module_record::{ImportImportName, ModuleRecord};
use rustc_hash::FxHashMap;

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct ModuleId(Arc<str>);

impl ModuleId {
    pub fn new(path: &str) -> Self {
        Self(Arc::from(path))
    }

    pub fn path(&self) -> &str {
        &self.0
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct LocalId(pub u32);

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct BindingId {
    pub module: ModuleId,
    pub local: LocalId,
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct ScopeId {
    pub module: ModuleId,
    pub ordinal: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct SiteId(pub u32);

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct ValueId {
    pub module: ModuleId,
    pub site: SiteId,
    pub result: u16,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Realm {
    Shared,
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Identity {
    Module(BindingId),
    Nested { scope: ScopeId, local: LocalId },
    Global { realm: Realm, name: String },
    #[allow(dead_code)]
    Provided { scope: ScopeId, provider: ValueId, key: String },
    #[allow(dead_code)]
    Anonymous(ValueId),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImportBinding {
    Named { specifier: String, imported: String },
    Default { specifier: String },
    Namespace { specifier: String },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BindingKind {
    Declared,
    Import(ImportBinding),
    DefaultCell,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Binding {
    pub name: String,
    pub span: (u32, u32),
    pub scope: Option<ScopeId>,
    pub kind: BindingKind,
    pub value: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DefaultExport {
    Snapshot { cell: LocalId, of: Option<LocalId> },
    Alias(LocalId),
    Declaration(LocalId),
}

#[derive(Debug)]
pub struct BindingTable {
    pub module: ModuleId,
    pub bindings: Vec<Binding>,
    module_names: FxHashMap<String, LocalId>,
    imports: FxHashMap<String, ImportBinding>,
    references: Vec<((u32, u32), Identity)>,
    pub default_export: Option<DefaultExport>,
}

pub(crate) struct IdentityInput<'s, 'a> {
    pub module: ModuleId,
    pub program: &'s Program<'a>,
    pub module_record: &'s ModuleRecord<'a>,
    pub scoping: &'s Scoping,
}

impl BindingTable {
    pub(crate) fn prepare(input: IdentityInput<'_, '_>) -> Self {
        let IdentityInput { module, program, module_record, scoping } = input;
        let mut walk = SourceWalk { scoping, module: &module, scopes: FxHashMap::default(), references: Vec::new() };
        walk.visit_program(program);
        if walk.references.len() != scoping.references_len() {
            panic!(
                "{}: the walk read {} references of the build's {}",
                module.path(),
                walk.references.len(),
                scoping.references_len()
            );
        }

        let root = scoping.root_scope_id();
        let scope_of = |symbol: SymbolId| {
            let scope = scoping.symbol_scope_id(symbol);
            (scope != root).then(|| ScopeId {
                module: module.clone(),
                ordinal: *walk.scopes.get(&scope).unwrap_or_else(|| {
                    panic!("{}: '{}' is declared in a scope the walk never opened", module.path(), scoping.symbol_name(symbol))
                }),
            })
        };

        let mut imports: FxHashMap<String, ImportBinding> = FxHashMap::default();
        for entry in &module_record.import_entries {
            let specifier = entry.module_request.name.to_string();
            let binding = match &entry.import_name {
                ImportImportName::Name(name) => ImportBinding::Named { specifier, imported: name.name.to_string() },
                ImportImportName::Default(_) => ImportBinding::Default { specifier },
                ImportImportName::NamespaceObject => ImportBinding::Namespace { specifier },
            };
            imports.entry(entry.local_name.name.to_string()).or_insert(binding);
        }

        let mut symbols: Vec<SymbolId> = scoping.symbol_ids().collect();
        symbols.sort_by_key(|&symbol| {
            let span = scoping.symbol_span(symbol);
            (span.start, span.end, symbol.index())
        });
        let mut locals = vec![LocalId(0); symbols.len()];
        let mut bindings = Vec::with_capacity(symbols.len() + 1);
        let mut scope_names: FxHashMap<(Option<u32>, &str), LocalId> = FxHashMap::default();
        for (index, &symbol) in symbols.iter().enumerate() {
            let name = scoping.symbol_name(symbol);
            let scope = scope_of(symbol);
            let local = local_id(index);
            locals[symbol.index()] = local;
            if scope_names.insert((scope.as_ref().map(|scope| scope.ordinal), name), local).is_some() {
                panic!("{}: two bindings named '{name}' in one scope", module.path());
            }
            let import = scope.is_none().then(|| imports.get(name)).flatten();
            let kind = import.map_or(BindingKind::Declared, |import| BindingKind::Import(import.clone()));
            let span = scoping.symbol_span(symbol);
            let value = runtime_value(scoping, symbol);
            bindings.push(Binding { name: name.to_string(), span: (span.start, span.end), scope, kind, value });
        }
        let module_names: FxHashMap<String, LocalId> = scope_names
            .into_iter()
            .filter(|((scope, _), _)| scope.is_none())
            .map(|((_, name), local)| (name.to_string(), local))
            .collect();

        let default_export = default_export(program, &module_names, &mut bindings);

        let mut references: Vec<((u32, u32), Identity)> = walk
            .references
            .into_iter()
            .map(|(span, read)| {
                let identity = match read {
                    Read::Global(name) => Identity::Global { realm: Realm::Shared, name },
                    Read::Binding(symbol) => {
                        let local = locals[symbol.index()];
                        match &bindings[local.0 as usize].scope {
                            None => Identity::Module(BindingId { module: module.clone(), local }),
                            Some(scope) => Identity::Nested { scope: scope.clone(), local },
                        }
                    }
                };
                (span, identity)
            })
            .collect();
        references.sort_by_key(|(span, _)| *span);
        if let Some(pair) = references.windows(2).find(|pair| pair[0].0 == pair[1].0) {
            panic!("{}: two references at {:?}", module.path(), pair[0].0);
        }

        Self { module, bindings, module_names, imports, references, default_export }
    }

    pub fn binding(&self, local: LocalId) -> &Binding {
        &self.bindings[local.0 as usize]
    }

    pub fn default_cells(&self) -> impl Iterator<Item = LocalId> + '_ {
        let cells = self.bindings.iter().enumerate().filter(|(_, binding)| binding.kind == BindingKind::DefaultCell);
        cells.map(|(index, _)| local_id(index))
    }

    pub fn held(&self, local: LocalId) -> LocalId {
        match self.default_export {
            Some(DefaultExport::Snapshot { cell, of: Some(of) }) if cell == local => of,
            _ => local,
        }
    }

    pub fn module_binding(&self, name: &str) -> Option<LocalId> {
        self.module_names.get(name).copied()
    }

    pub fn module_import(&self, name: &str) -> Option<&ImportBinding> {
        self.imports.get(name)
    }

    pub fn reference(&self, span: (u32, u32)) -> Option<&Identity> {
        self.references
            .binary_search_by_key(&span, |(at, _)| *at)
            .ok()
            .map(|index| &self.references[index].1)
    }
}

fn local_id(index: usize) -> LocalId {
    LocalId(u32::try_from(index).expect("fewer than 2^32 bindings in one module"))
}

enum Read {
    Binding(SymbolId),
    Global(String),
}

struct SourceWalk<'s> {
    scoping: &'s Scoping,
    module: &'s ModuleId,
    scopes: FxHashMap<ParserScopeId, u32>,
    references: Vec<((u32, u32), Read)>,
}

impl<'a> Visit<'a> for SourceWalk<'_> {
    fn enter_scope(&mut self, _flags: ScopeFlags, scope_id: &Cell<Option<ParserScopeId>>) {
        if let Some(scope) = scope_id.get() {
            let next = u32::try_from(self.scopes.len()).expect("fewer than 2^32 scopes in one module");
            self.scopes.entry(scope).or_insert(next);
        }
    }

    fn visit_identifier_reference(&mut self, ident: &IdentifierReference<'a>) {
        let span = (ident.span.start, ident.span.end);
        let reference = ident.reference_id.get().unwrap_or_else(|| {
            panic!("{}: the reference at {span:?} was never numbered", self.module.path());
        });
        let read = match self.scoping.get_reference(reference).symbol_id() {
            Some(symbol) if self.scoping.symbol_name(symbol) == ident.name.as_str() => Read::Binding(symbol),
            Some(_) => panic!("{}: the reference at {span:?} holds another build's numbering", self.module.path()),
            None => Read::Global(ident.name.to_string()),
        };
        self.references.push((span, read));
    }
}

fn default_export(
    program: &Program<'_>,
    module_names: &FxHashMap<String, LocalId>,
    bindings: &mut Vec<Binding>,
) -> Option<DefaultExport> {
    let mut synthetic = |span: oxc::span::Span| {
        let local = local_id(bindings.len());
        bindings.push(Binding {
            name: "default".to_string(),
            span: (span.start, span.end),
            scope: None,
            kind: BindingKind::DefaultCell,
            value: true,
        });
        local
    };
    for statement in &program.body {
        let Some(declaration) = statement.as_module_declaration() else { continue };
        match declaration {
            ModuleDeclaration::ExportDefaultDeclaration(export) => {
                let id = match &export.declaration {
                    ExportDefaultDeclarationKind::FunctionDeclaration(function) => function.id.as_ref(),
                    ExportDefaultDeclarationKind::ClassDeclaration(class) => class.id.as_ref(),
                    ExportDefaultDeclarationKind::TSInterfaceDeclaration(_) => return None,
                    _ => {
                        let named = export.declaration.as_expression().and_then(|expression| {
                            match crate::chain_walk::unwrap_type_assertions(expression) {
                                oxc::ast::ast::Expression::Identifier(id) => module_names.get(id.name.as_str()).copied(),
                                _ => None,
                            }
                        });
                        return Some(DefaultExport::Snapshot { cell: synthetic(export.span), of: named });
                    }
                };
                let named = id.and_then(|id| module_names.get(id.name.as_str()).copied());
                return Some(DefaultExport::Declaration(named.unwrap_or_else(|| synthetic(export.span))));
            }
            ModuleDeclaration::ExportNamedDeclaration(export) if !export.export_kind.is_type() => {
                let alias = export.specifiers.iter().find(|specifier| {
                    !specifier.export_kind.is_type() && specifier.exported.name() == "default"
                });
                if let Some(local) = alias.and_then(|specifier| module_names.get(specifier.local.name().as_str())) {
                    return Some(DefaultExport::Alias(*local));
                }
            }
            _ => {}
        }
    }
    None
}

pub(crate) fn reassigned(scoping: &Scoping, symbol: SymbolId) -> bool {
    use oxc::semantic::SymbolFlags;
    let runtime = |flags: SymbolFlags| flags.is_value() && !flags.is_ambient() && !flags.contains(SymbolFlags::Import);
    scoping.symbol_is_mutated(symbol) || scoping.symbol_redeclarations(symbol).iter().filter(|declaration| runtime(declaration.flags)).count() > 1
}

pub(crate) fn runtime_value(scoping: &Scoping, symbol: SymbolId) -> bool {
    let runtime = |flags: oxc::semantic::SymbolFlags| flags.is_value() && !flags.is_ambient();
    runtime(scoping.symbol_flags(symbol)) || scoping.symbol_redeclarations(symbol).iter().any(|declaration| runtime(declaration.flags))
}
