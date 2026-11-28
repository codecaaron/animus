use std::collections::BTreeMap;

use animus_system_loader::module_table::{ExportLookup, ImportName, ModuleIndex, Terminal};
use oxc::ast::ast::{CallExpression, ExportSpecifier, Expression, IdentifierReference, Program, StaticMemberExpression};
use oxc::ast_visit::Visit;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::analyze_css::CssInputs;
use crate::facts::FileFacts;
use crate::identity::LocalId;
use crate::link::ProjectLinks;

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct RegisteredUse {
    pub collection: String,
    pub key: Option<String>,
}

struct Uses<'l> {
    locals: &'l FxHashMap<String, String>,
    found: Vec<RegisteredUse>,
}

impl Uses<'_> {
    fn collection(&self, name: &str) -> Option<String> {
        self.locals.get(name).cloned()
    }
}

impl<'a> Visit<'a> for Uses<'_> {
    fn visit_static_member_expression(&mut self, member: &StaticMemberExpression<'a>) {
        if let Expression::Identifier(object) = member.object.get_inner_expression() {
            if let Some(collection) = self.collection(&object.name) {
                self.found.push(RegisteredUse { collection, key: Some(member.property.name.to_string()) });
                return;
            }
        }
        oxc::ast_visit::walk::walk_static_member_expression(self, member);
    }

    fn visit_identifier_reference(&mut self, ident: &IdentifierReference<'a>) {
        if let Some(collection) = self.collection(&ident.name) {
            self.found.push(RegisteredUse { collection, key: None });
        }
    }

    fn visit_export_specifier(&mut self, _: &ExportSpecifier<'a>) {}

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        if let Expression::StaticMemberExpression(callee) = call.callee.get_inner_expression() {
            if callee.property.name == "registerViewTransitions" {
                self.visit_expression(&callee.object);
                return;
            }
        }
        oxc::ast_visit::walk::walk_call_expression(self, call);
    }
}

pub(crate) fn scan(program: &Program<'_>, locals: &FxHashMap<String, String>) -> Vec<RegisteredUse> {
    let mut uses = Uses { locals, found: Vec::new() };
    uses.visit_program(program);
    uses.found.sort();
    uses.found.dedup();
    uses.found
}

fn terminals(lookup: ExportLookup<LocalId>) -> Vec<Terminal<LocalId>> {
    match lookup {
        ExportLookup::Resolved(terminal) => vec![terminal],
        ExportLookup::Ambiguous(known) | ExportLookup::Incomplete { known, .. } => known,
        ExportLookup::Absent => Vec::new(),
    }
}

pub(crate) fn unbounded<'c>(
    collections: &FxHashSet<&'c str>,
    files: &BTreeMap<String, FileFacts>,
    inputs: &CssInputs,
    links: &ProjectLinks,
) -> FxHashSet<&'c str> {
    let mut declared: FxHashMap<(ModuleIndex, LocalId), &'c str> = FxHashMap::default();
    for module in links.modules() {
        for (name, binding) in &links.record(module).local_exports {
            if let Some(&collection) = collections.get(name.as_str()) {
                declared.insert((module, *binding), collection);
            }
        }
    }
    let mut open: FxHashSet<&'c str> =
        collections.iter().copied().filter(|collection| !declared.values().any(|held| held == collection)).collect();
    let exported_by = |module: ModuleIndex| -> Vec<&'c str> {
        links
            .exported_names(module)
            .names
            .iter()
            .flat_map(|name| terminals(links.resolve_export_at(module, name)))
            .filter_map(|terminal| match terminal {
                Terminal::Local { module, binding } => declared.get(&(module, binding)).copied(),
                _ => None,
            })
            .collect()
    };
    for module in links.modules() {
        for name in links.exported_names(module).names {
            for terminal in terminals(links.resolve_export_at(module, &name)) {
                match terminal {
                    Terminal::Local { module: at, binding } => {
                        if let Some(&collection) = declared.get(&(at, binding)) {
                            if at != module || name != collection {
                                open.insert(collection);
                            }
                        }
                    }
                    Terminal::Namespace(target) => open.extend(exported_by(target)),
                    Terminal::External { .. } => {}
                }
            }
        }
        for import in &links.record(module).imports {
            let named = match &import.name {
                ImportName::Name(name) => collections.get(name.as_str()).copied(),
                ImportName::Namespace => None,
            };
            let mut bounded = false;
            for terminal in terminals(links.resolve_request(module, import.request, &import.name)) {
                match terminal {
                    Terminal::Local { module, binding } => bounded |= declared.contains_key(&(module, binding)),
                    Terminal::Namespace(target) => open.extend(exported_by(target)),
                    Terminal::External { .. } => {}
                }
            }
            if let Some(collection) = named.filter(|_| !bounded) {
                open.insert(collection);
            }
        }
    }
    for (path, ff) in files {
        for load in &ff.module_loads {
            for loaded in crate::analyze_css::loaded_modules(path, load, files, inputs) {
                if let Some(module) = links.module(loaded) {
                    open.extend(exported_by(module));
                }
            }
        }
    }
    open
}
