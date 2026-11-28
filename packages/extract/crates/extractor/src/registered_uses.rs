use oxc::ast::ast::{CallExpression, ExportSpecifier, Expression, IdentifierReference, Program, StaticMemberExpression};
use oxc::ast_visit::Visit;
use rustc_hash::FxHashMap;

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
