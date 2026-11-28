use oxc::ast::ast::{
    Argument, BindingPattern, Declaration, Expression, ObjectPropertyKind, Program, PropertyKind,
    Statement,
};

use super::value_eval::eval_property_key;

#[derive(Debug, Clone, serde::Serialize)]
pub struct ComposeFamilyInfo {
    pub family_binding: Option<String>,
    #[serde(skip)]
    pub default_export: bool,
    pub root_binding: String,
    pub slots: Vec<(String, String)>,
    #[serde(skip)]
    pub slot_values: Vec<(u32, u32)>,
    #[serde(skip)]
    pub open: bool,
    pub shared_keys: Vec<String>,
    pub context: bool,
    #[serde(skip)]
    pub require_root: Option<RequireRoot>,
    pub span: (u32, u32),
    #[serde(skip)]
    pub assigned: bool,
    #[serde(skip)]
    pub extras: Vec<(String, String)>,
    pub name: String,
    #[serde(skip)]
    pub runtime_name: String,
    #[serde(skip)]
    pub authored: bool,
    #[serde(skip)]
    pub vars_span: Option<(u32, u32)>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct KitFamilyInfo {
    pub family_binding: Option<String>,
    #[serde(skip)]
    pub default_export: bool,
    pub slots: Vec<(String, String)>,
    #[serde(skip)]
    pub slot_values: Vec<(u32, u32)>,
    #[serde(skip)]
    pub open: bool,
    pub span: (u32, u32),
}

impl KitFamilyInfo {
    pub fn addressable(&self) -> bool {
        self.family_binding.is_some() || self.default_export
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RequireRoot {
    On,
    Written(u32, u32),
}

impl ComposeFamilyInfo {
    pub fn addressable(&self) -> bool {
        self.family_binding.is_some() || self.default_export
    }
}

pub fn scan_compose_calls(program: &Program, scoping: &oxc::semantic::Scoping) -> Vec<ComposeFamilyInfo> {
    let mut families: Vec<ComposeFamilyInfo> = Vec::new();
    let sources = AssignSources { program, scoping, assign: scoping.get_root_binding("Object".into()).is_none() };
    for stmt in &program.body {
        collect_compose_from_statement(stmt, &sources, &mut families);
    }
    let default_binding = program.body.iter().find_map(|stmt| match stmt {
        Statement::ExportDefaultDeclaration(export) => match export.declaration.as_expression() {
            Some(Expression::Identifier(id)) => Some(id.name.as_str()),
            _ => None,
        },
        _ => None,
    });
    if let Some(name) = default_binding {
        for family in &mut families {
            if family.family_binding.as_deref() == Some(name) {
                family.default_export = true;
            }
        }
    }
    families
}

struct AssignSources<'s, 'a> {
    program: &'s Program<'a>,
    scoping: &'s oxc::semantic::Scoping,
    assign: bool,
}

impl AssignSources<'_, '_> {
    fn inert(&self, value: &Expression<'_>) -> bool {
        match crate::chain_walk::unwrap_type_assertions(value) {
            Expression::StringLiteral(_)
            | Expression::NumericLiteral(_)
            | Expression::BigIntLiteral(_)
            | Expression::BooleanLiteral(_)
            | Expression::NullLiteral(_)
            | Expression::TemplateLiteral(_)
            | Expression::ArrowFunctionExpression(_) => true,
            Expression::Identifier(id) => {
                let Some(symbol) = self.scoping.get_root_binding(id.name) else { return false };
                !crate::identity::reassigned(self.scoping, symbol) && self.declared_inert(id.name.as_str())
            }
            _ => false,
        }
    }

    fn declared_inert(&self, name: &str) -> bool {
        self.program.body.iter().any(|statement| {
            let declaration = match statement {
                Statement::ExportDeclaration(export) => &export.declaration,
                statement => match statement.as_declaration() {
                    Some(declaration) => declaration,
                    None => return false,
                },
            };
            match declaration {
                Declaration::FunctionDeclaration(function) => {
                    function.id.as_ref().is_some_and(|id| id.name == name)
                        && !function.generator
                        && function.body.is_some()
                        && !reads_own_this(function)
                }
                Declaration::VariableDeclaration(declaration) if declaration.kind == oxc::ast::ast::VariableDeclarationKind::Const => {
                    declaration.declarations.iter().any(|declarator| {
                        matches!(&declarator.id, BindingPattern::BindingIdentifier(id) if id.name == name)
                            && declarator.init.as_ref().is_some_and(|init| {
                                let init = crate::chain_walk::unwrap_type_assertions(init);
                                animus_component(init) || (!matches!(init, Expression::Identifier(_)) && self.inert(init))
                            })
                    })
                }
                _ => false,
            }
        })
    }
}

fn animus_component(init: &Expression<'_>) -> bool {
    matches!(init, Expression::CallExpression(call) if matches!(&call.callee, Expression::StaticMemberExpression(member)
        if matches!(member.property.name.as_str(), "asElement" | "asComponent")))
}

fn reads_own_this(function: &oxc::ast::ast::Function<'_>) -> bool {
    use oxc::ast_visit::Visit;
    struct Reads(bool);
    impl<'a> Visit<'a> for Reads {
        fn visit_this_expression(&mut self, _: &oxc::ast::ast::ThisExpression) {
            self.0 = true;
        }
        fn visit_function(&mut self, _: &oxc::ast::ast::Function<'a>, _: oxc::syntax::scope::ScopeFlags) {}
        fn visit_class(&mut self, _: &oxc::ast::ast::Class<'a>) {
            self.0 = true;
        }
    }
    let mut reads = Reads(false);
    reads.visit_formal_parameters(&function.params);
    if let Some(body) = &function.body {
        reads.visit_function_body(body);
    }
    reads.0
}

fn collect_compose_from_statement(stmt: &Statement, sources: &AssignSources<'_, '_>, families: &mut Vec<ComposeFamilyInfo>) {
    match stmt {
        Statement::VariableDeclaration(decl) => {
            for declarator in &decl.declarations {
                if let Some(init) = &declarator.init {
                    let binding_name = extract_binding_name(&declarator.id);
                    collect_compose_from_expression(init, binding_name, sources, families);
                }
            }
        }
        Statement::ExportDeclaration(export) => {
            if let Declaration::VariableDeclaration(var_decl) = &export.declaration {
                for declarator in &var_decl.declarations {
                    if let Some(init) = &declarator.init {
                        let binding_name = extract_binding_name(&declarator.id);
                        collect_compose_from_expression(init, binding_name, sources, families);
                    }
                }
            }
        }
        Statement::ExportDefaultDeclaration(export) => {
            if let Some(expr) = export.declaration.as_expression() {
                let found = families.len();
                collect_compose_from_expression(expr, None, sources, families);
                if let Some(family) = families.get_mut(found) {
                    family.default_export = true;
                }
            }
        }
        _ => {}
    }
}

fn extract_binding_name(pattern: &BindingPattern) -> Option<String> {
    match pattern {
        BindingPattern::BindingIdentifier(id) => Some(id.name.to_string()),
        _ => None,
    }
}

fn collect_compose_from_expression(
    expr: &Expression,
    family_binding: Option<String>,
    sources: &AssignSources<'_, '_>,
    families: &mut Vec<ComposeFamilyInfo>,
) {
    let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(expr) else { return };
    let assigns = sources.assign && crate::facts::is_object_assign(&call.callee);
    if !assigns {
        return extract_compose_family(call, family_binding, families);
    }
    let Some(Expression::CallExpression(compose)) = call.arguments.first().and_then(Argument::as_expression).map(crate::chain_walk::unwrap_type_assertions)
    else {
        return;
    };
    let found = families.len();
    extract_compose_family(compose, family_binding, families);
    let Some(family) = families.get(found) else { return };
    let mut keys = std::collections::BTreeSet::new();
    let keeps_slots = !family.open
        && call.arguments.iter().skip(1).all(|source| match source.as_expression().map(crate::chain_walk::unwrap_type_assertions) {
            Some(Expression::ObjectExpression(object)) => object.properties.iter().all(|property| match property {
                ObjectPropertyKind::ObjectProperty(property) => {
                    !property.computed
                        && eval_property_key(&property.key).is_some_and(|key| {
                            key != "__proto__" && family.slots.iter().all(|(slot, _)| *slot != key) && keys.insert(key)
                        })
                        && sources.inert(&property.value)
                }
                ObjectPropertyKind::SpreadProperty(_) => false,
            }),
            _ => false,
        });
    let Some(family) = families.get_mut(found).filter(|_| keeps_slots) else {
        families.truncate(found);
        return;
    };
    family.assigned = true;
    for property in call.arguments.iter().skip(1).filter_map(Argument::as_expression) {
        let Expression::ObjectExpression(object) = crate::chain_walk::unwrap_type_assertions(property) else { continue };
        for property in &object.properties {
            let ObjectPropertyKind::ObjectProperty(property) = property else { continue };
            if let (Some(key), Expression::Identifier(value)) = (eval_property_key(&property.key), crate::chain_walk::unwrap_type_assertions(&property.value)) {
                family.extras.push((key, value.name.to_string()));
                family.slot_values.push((value.span.start, value.span.end));
            }
        }
    }
}

fn extract_compose_family(
    call: &oxc::ast::ast::CallExpression,
    family_binding: Option<String>,
    families: &mut Vec<ComposeFamilyInfo>,
) {
    let callee_name = match &call.callee {
        Expression::Identifier(id) => match id.name.as_str() {
            "compose" | "composeWithContext" => Some(id.name.as_str()),
            _ => None,
        },
        _ => None,
    };

    let Some(callee_name) = callee_name else {
        return;
    };

    let force_context = callee_name == "composeWithContext";

    let Some(first_arg) = call.arguments.first() else {
        return;
    };

    let Argument::ObjectExpression(obj) = first_arg else {
        return;
    };

    let mut slots: Vec<(String, String)> = Vec::new();
    let mut slot_values: Vec<(u32, u32)> = Vec::new();
    let mut open = false;

    for prop in &obj.properties {
        let ObjectPropertyKind::ObjectProperty(prop) = prop else {
            open = true;
            slots.clear();
            slot_values.clear();
            continue;
        };
        let Some(slot_name) = eval_property_key(&prop.key) else {
            open = true;
            slots.clear();
            slot_values.clear();
            continue;
        };
        if slot_name == "__proto__" && !prop.shorthand && !prop.computed {
            continue;
        }
        let at = slots.iter().position(|(slot, _)| *slot == slot_name);
        let Expression::Identifier(id) = &prop.value else {
            open = true;
            if let Some(at) = at {
                slots.remove(at);
                slot_values.remove(at);
            }
            continue;
        };
        match at {
            Some(at) => {
                slots[at].1 = id.name.to_string();
                slot_values[at] = (id.span.start, id.span.end);
            }
            None => {
                slots.push((slot_name, id.name.to_string()));
                slot_values.push((id.span.start, id.span.end));
            }
        }
    }
    let root_binding = slots.iter().find(|(slot, _)| slot == "Root").map(|(_, binding)| binding.clone()).unwrap_or_default();

    if root_binding.is_empty() || slots.is_empty() {
        return;
    }

    let options = call.arguments.get(1).map(|arg| match arg.as_expression().map(crate::chain_walk::unwrap_type_assertions) {
        Some(Expression::ObjectExpression(opts)) => Some(&**opts),
        _ => None,
    });
    let (shared_keys, context_from_opts) = options
        .flatten()
        .map(|opts| (extract_shared_keys(opts).unwrap_or_default(), extract_context_flag(opts)))
        .unwrap_or_default();
    let (name_opt, require_root, vars_span, authored) = match options {
        None => (None, None, None, false),
        Some(None) => (None, None, None, true),
        Some(Some(opts)) => match (
            plain_options(opts),
            extract_name_option(opts),
            extract_require_root(opts),
            extract_vars_span(opts),
        ) {
            (true, Some(name), Some(require_root), Some(vars_span)) => (name, require_root, vars_span, false),
            _ => (None, None, None, true),
        },
    };

    let context = force_context || context_from_opts;

    let runtime_name = name_opt.clone().unwrap_or_else(|| "Composed".to_string());
    let name = name_opt
        .or_else(|| family_binding.clone())
        .unwrap_or_else(|| "Composed".to_string());

    families.push(ComposeFamilyInfo {
        family_binding,
        default_export: false,
        root_binding,
        slots,
        slot_values,
        open,
        shared_keys,
        context,
        require_root,
        span: (call.span.start, call.span.end),
        assigned: false,
        extras: Vec::new(),
        name,
        runtime_name,
        authored,
        vars_span,
    });
}

fn extract_shared_keys(opts: &oxc::ast::ast::ObjectExpression) -> Option<Vec<String>> {
    for prop in &opts.properties {
        if let ObjectPropertyKind::ObjectProperty(prop) = prop {
            let key = eval_property_key(&prop.key)?;
            if key == "shared" {
                if let Expression::ObjectExpression(shared_obj) = &prop.value {
                    let mut keys = Vec::new();
                    for shared_prop in &shared_obj.properties {
                        if let ObjectPropertyKind::ObjectProperty(sp) = shared_prop {
                            if let Some(k) = eval_property_key(&sp.key) {
                                keys.push(k);
                            }
                        }
                    }
                    return Some(keys);
                }
            }
        }
    }
    None
}

fn extract_context_flag(opts: &oxc::ast::ast::ObjectExpression) -> bool {
    for prop in &opts.properties {
        if let ObjectPropertyKind::ObjectProperty(prop) = prop {
            if let Some(key) = eval_property_key(&prop.key) {
                if key == "context" {
                    if let Expression::BooleanLiteral(b) = &prop.value {
                        return b.value;
                    }
                    return false;
                }
            }
        }
    }
    false
}

fn plain_options(opts: &oxc::ast::ast::ObjectExpression) -> bool {
    opts.properties.iter().all(|prop| match prop {
        ObjectPropertyKind::SpreadProperty(_) => false,
        ObjectPropertyKind::ObjectProperty(prop) => eval_property_key(&prop.key).as_deref() != Some("__proto__"),
    })
}

fn data_property<'a>(opts: &'a oxc::ast::ast::ObjectExpression<'a>, key: &str) -> Result<Option<&'a Expression<'a>>, ()> {
    let mut value = Ok(None);
    for prop in &opts.properties {
        value = match prop {
            ObjectPropertyKind::SpreadProperty(_) => Err(()),
            ObjectPropertyKind::ObjectProperty(prop) => match eval_property_key(&prop.key) {
                Some(name) if name != key => continue,
                Some(_) if prop.kind == PropertyKind::Init && !prop.method => Ok(Some(&prop.value)),
                _ => Err(()),
            },
        };
    }
    value
}

fn extract_require_root(opts: &oxc::ast::ast::ObjectExpression) -> Option<Option<RequireRoot>> {
    use oxc::span::GetSpan;
    Some(data_property(opts, "requireRoot").ok()?.and_then(|value| match value {
        Expression::BooleanLiteral(b) => b.value.then_some(RequireRoot::On),
        value => Some(RequireRoot::Written(value.span().start, value.span().end)),
    }))
}

fn extract_name_option(opts: &oxc::ast::ast::ObjectExpression) -> Option<Option<String>> {
    match data_property(opts, "name").ok()? {
        None => Some(None),
        Some(Expression::StringLiteral(s)) => crate::eval::literal_string(s).map(|name| Some(name.to_string())),
        Some(_) => None,
    }
}

fn extract_vars_span(opts: &oxc::ast::ast::ObjectExpression) -> Option<Option<(u32, u32)>> {
    use oxc::span::GetSpan;
    Some(data_property(opts, "vars").ok()?.map(|value| (value.span().start, value.span().end)))
}

pub fn scan_kit_calls(program: &Program, _scoping: &oxc::semantic::Scoping) -> Vec<KitFamilyInfo> {
    let mut compose_kit_locals: std::collections::BTreeSet<&str> = std::collections::BTreeSet::new();
    for stmt in &program.body {
        let Statement::ImportDeclaration(import) = stmt else { continue };
        if !import.source.value.as_str().is_some_and(crate::usage_facts::is_animus_system_specifier) {
            continue;
        }
        for specifier in import.specifiers.iter().flatten() {
            if let oxc::ast::ast::ImportDeclarationSpecifier::ImportSpecifier(named) = specifier {
                if named.imported.name().as_str() == "composeKit" {
                    compose_kit_locals.insert(named.local.name.as_str());
                }
            }
        }
    }
    if compose_kit_locals.is_empty() {
        return Vec::new();
    }

    let mut families: Vec<KitFamilyInfo> = Vec::new();
    for stmt in &program.body {
        match stmt {
            Statement::VariableDeclaration(decl) => {
                for declarator in &decl.declarations {
                    if let Some(init) = &declarator.init {
                        extract_kit_family(init, extract_binding_name(&declarator.id), &compose_kit_locals, &mut families);
                    }
                }
            }
            Statement::ExportDeclaration(export) => {
                if let Declaration::VariableDeclaration(var_decl) = &export.declaration {
                    for declarator in &var_decl.declarations {
                        if let Some(init) = &declarator.init {
                            extract_kit_family(
                                init,
                                extract_binding_name(&declarator.id),
                                &compose_kit_locals,
                                &mut families,
                            );
                        }
                    }
                }
            }
            Statement::ExportDefaultDeclaration(export) => {
                if let Some(expr) = export.declaration.as_expression() {
                    let found = families.len();
                    extract_kit_family(expr, None, &compose_kit_locals, &mut families);
                    if let Some(family) = families.get_mut(found) {
                        family.default_export = true;
                    }
                }
            }
            _ => {}
        }
    }
    let default_binding = program.body.iter().find_map(|stmt| match stmt {
        Statement::ExportDefaultDeclaration(export) => match export.declaration.as_expression() {
            Some(Expression::Identifier(id)) => Some(id.name.as_str()),
            _ => None,
        },
        _ => None,
    });
    if let Some(name) = default_binding {
        for family in &mut families {
            if family.family_binding.as_deref() == Some(name) {
                family.default_export = true;
            }
        }
    }
    families
}

fn extract_kit_family(
    expr: &Expression,
    family_binding: Option<String>,
    compose_kit_locals: &std::collections::BTreeSet<&str>,
    families: &mut Vec<KitFamilyInfo>,
) {
    let Expression::CallExpression(call) = crate::chain_walk::unwrap_type_assertions(expr) else {
        return;
    };
    let is_kit = matches!(
        crate::chain_walk::unwrap_type_assertions(&call.callee),
        Expression::Identifier(id) if compose_kit_locals.contains(id.name.as_str())
    );
    if !is_kit {
        return;
    }
    let Some(second_arg) = call.arguments.get(1) else {
        return;
    };
    let Some(Expression::ObjectExpression(obj)) =
        second_arg.as_expression().map(crate::chain_walk::unwrap_type_assertions)
    else {
        return;
    };

    let mut slots: Vec<(String, String)> = Vec::new();
    let mut slot_values: Vec<(u32, u32)> = Vec::new();
    let mut open = false;

    for prop in &obj.properties {
        let ObjectPropertyKind::ObjectProperty(prop) = prop else {
            open = true;
            slots.clear();
            slot_values.clear();
            continue;
        };
        let Some(slot_name) = eval_property_key(&prop.key) else {
            open = true;
            slots.clear();
            slot_values.clear();
            continue;
        };
        if slot_name == "__proto__" && !prop.shorthand && !prop.computed {
            continue;
        }
        let at = slots.iter().position(|(slot, _)| *slot == slot_name);
        let Expression::Identifier(id) = crate::chain_walk::unwrap_type_assertions(&prop.value) else {
            open = true;
            if let Some(at) = at {
                slots.remove(at);
                slot_values.remove(at);
            }
            continue;
        };
        match at {
            Some(at) => {
                slots[at].1 = id.name.to_string();
                slot_values[at] = (id.span.start, id.span.end);
            }
            None => {
                slots.push((slot_name, id.name.to_string()));
                slot_values.push((id.span.start, id.span.end));
            }
        }
    }

    if slots.is_empty() {
        return;
    }

    families.push(KitFamilyInfo {
        family_binding,
        default_export: false,
        slots,
        slot_values,
        open,
        span: (call.span.start, call.span.end),
    });
}
