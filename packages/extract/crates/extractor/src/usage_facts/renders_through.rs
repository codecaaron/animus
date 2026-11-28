use oxc::ast::ast::{
    AssignmentOperator, AssignmentTarget, BindingPattern, Expression, FunctionBody, IdentifierReference, Statement,
    UnaryOperator, VariableDeclarationKind,
};
use oxc::ast::AstKind;
use oxc::ast_visit::Visit;
use oxc::semantic::{Scoping, SymbolId};
use oxc::span::Span;
use rustc_hash::FxHashSet;

use super::{peel_wrappers, reads_symbol, simple_params, symbol_of, FunctionParts};
use crate::chain_walk::unwrap_type_assertions;

pub(super) fn renders_through(body: &FunctionBody<'_>, param: SymbolId, scoping: &Scoping) -> bool {
    let mut owners = FxHashSet::from_iter([param]);
    let mut allowed: FxHashSet<Span> = FxHashSet::default();
    let mut saved: Option<SymbolId> = None;
    let mut wrapper: Option<&Expression<'_>> = None;
    for statement in &body.statements {
        match statement {
            Statement::VariableDeclaration(var) if var.kind == VariableDeclarationKind::Const => {
                for declarator in &var.declarations {
                    let (BindingPattern::BindingIdentifier(id), Some(init)) = (&declarator.id, &declarator.init) else {
                        continue;
                    };
                    let Some(symbol) = id.symbol_id.get() else { return false };
                    if let Some(span) = owner_of(init, &owners, scoping) {
                        owners.insert(symbol);
                        allowed.insert(span);
                    } else if let Some(span) = render_of(init, &owners, scoping) {
                        if saved.replace(symbol).is_some() {
                            return false;
                        }
                        allowed.insert(span);
                    }
                }
            }
            Statement::ExpressionStatement(statement) => {
                let Expression::AssignmentExpression(assign) = &statement.expression else { continue };
                let AssignmentTarget::StaticMemberExpression(member) = &assign.left else { continue };
                let Some(span) = owner_of(&member.object, &owners, scoping) else { continue };
                if assign.operator != AssignmentOperator::Assign
                    || member.property.name != "render"
                    || wrapper.replace(&assign.right).is_some()
                {
                    return false;
                }
                allowed.insert(span);
            }
            _ => {}
        }
    }
    let (Some(saved), Some(wrapper)) = (saved, wrapper) else { return false };
    let Some(call) = forwarding_call(wrapper, saved, scoping) else { return false };
    if let Expression::FunctionExpression(func) = unwrap_type_assertions(wrapper) {
        let named = func.id.as_ref().and_then(|id| id.symbol_id.get());
        if named.is_some_and(|symbol| !scoping.get_resolved_reference_ids(symbol).is_empty()) {
            return false;
        }
    }
    let mut scan = Scan {
        scoping,
        owners: &owners,
        allowed: &allowed,
        saved,
        call,
        ancestors: Vec::new(),
        refused: false,
    };
    scan.visit_function_body(body);
    !scan.refused
}

fn owner_of(expr: &Expression<'_>, owners: &FxHashSet<SymbolId>, scoping: &Scoping) -> Option<Span> {
    match unwrap_type_assertions(expr) {
        Expression::Identifier(ident) => reads_symbol(scoping, ident, owners).then_some(ident.span),
        _ => None,
    }
}

fn render_of(expr: &Expression<'_>, owners: &FxHashSet<SymbolId>, scoping: &Scoping) -> Option<Span> {
    match unwrap_type_assertions(expr) {
        Expression::StaticMemberExpression(member) if member.property.name == "render" => {
            owner_of(&member.object, owners, scoping)
        }
        _ => None,
    }
}

fn forwarding_call(wrapper: &Expression<'_>, saved: SymbolId, scoping: &Scoping) -> Option<Span> {
    let function = FunctionParts::of_expression(wrapper)?;
    let params = function.params;
    if !simple_params(params) || params.items.len() > 2 {
        return None;
    }
    let mut symbols = params.items.iter().map(|param| match &param.pattern {
        BindingPattern::BindingIdentifier(id) => id.symbol_id.get(),
        _ => None,
    });
    let props = symbols.next()??;
    if symbols.any(|symbol| symbol.is_none()) || scoping.get_resolved_reference_ids(props).len() != 1 {
        return None;
    }
    let Expression::CallExpression(call) = unwrap_type_assertions(function.result()?) else { return None };
    let Expression::Identifier(callee) = unwrap_type_assertions(&call.callee) else { return None };
    let first = call.arguments.first()?.as_expression()?;
    let passes_props = matches!(first, Expression::Identifier(ident) if symbol_of(scoping, ident) == Some(props));
    let spread = call.arguments.iter().any(oxc::ast::ast::Argument::is_spread);
    (symbol_of(scoping, callee) == Some(saved) && passes_props && !spread).then_some(callee.span)
}

struct Scan<'s, 'a> {
    scoping: &'s Scoping,
    owners: &'s FxHashSet<SymbolId>,
    allowed: &'s FxHashSet<Span>,
    saved: SymbolId,
    call: Span,
    ancestors: Vec<AstKind<'a>>,
    refused: bool,
}

impl<'a> Visit<'a> for Scan<'_, 'a> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        if matches!(kind, AstKind::ThisExpression(_)) {
            self.refused = true;
        }
        self.ancestors.push(kind);
    }

    fn leave_node(&mut self, _kind: AstKind<'a>) {
        self.ancestors.pop();
    }

    fn visit_identifier_reference(&mut self, ident: &IdentifierReference<'a>) {
        if ident.name == "arguments" {
            self.refused = true;
        }
        let Some(symbol) = symbol_of(self.scoping, ident) else { return };
        if self.owners.contains(&symbol) && !self.allowed.contains(&ident.span) {
            self.refused = true;
        }
        if symbol == self.saved && ident.span != self.call {
            let (_, parent) = peel_wrappers(ident.span, &mut self.ancestors.iter().rev());
            if !matches!(parent, Some(AstKind::UnaryExpression(unary)) if unary.operator == UnaryOperator::Typeof) {
                self.refused = true;
            }
        }
    }
}
