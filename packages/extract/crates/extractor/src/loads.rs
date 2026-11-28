use oxc::ast::ast::{
    Argument, CallExpression, ExportFromDeclaration, Expression, ImportDeclarationSpecifier, ImportExpression,
    ImportOrExportKind, Program, Statement,
};
use oxc::ast_visit::Visit;
use oxc::span::Span;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LoadKind {
    Import { runtime: bool, bindingless: bool },
    Reexport { runtime: bool },
    DynamicImport,
    Call { require: bool },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Spelling {
    String,
    Template,
    Other,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Load {
    pub kind: LoadKind,
    pub target: LoadTarget,
    pub spelling: Spelling,
    pub span: Span,
    pub enclosing_function: Option<String>,
}

impl Load {
    pub fn specifier(&self) -> Option<&str> {
        match &self.target {
            LoadTarget::Specifier(specifier) => Some(specifier),
            _ => None,
        }
    }

    pub fn runtime_import(&self, source: &str) -> Option<ModuleLoad> {
        matches!(self.kind, LoadKind::Import { runtime: true, .. } | LoadKind::Reexport { runtime: true })
            .then(|| self.recorded(source, false))
    }

    fn recorded(&self, source: &str, dynamic_import: bool) -> ModuleLoad {
        let (start, end) = (self.span.start as usize, self.span.end as usize);
        ModuleLoad {
            target: self.target.clone(),
            dynamic_import,
            line: source[..start].matches('\n').count() + 1,
            call: source[start..end].split_whitespace().collect::<Vec<_>>().join(" "),
            start: self.span.start,
            enclosing_function: self.enclosing_function.clone(),
        }
    }

    pub fn module_load(&self, source: &str) -> Option<ModuleLoad> {
        let dynamic_import = match self.kind {
            LoadKind::DynamicImport => true,
            LoadKind::Call { .. } => false,
            LoadKind::Import { .. } | LoadKind::Reexport { .. } => return None,
        };
        Some(self.recorded(source, dynamic_import))
    }
}

pub fn collect(program: &Program<'_>) -> Vec<Load> {
    collect_listed(program).0
}

pub fn collect_listed(program: &Program<'_>) -> (Vec<Load>, Vec<HostLoad>) {
    let mut loads = Vec::new();
    for stmt in &program.body {
        let (kind, source, span) = match stmt {
            Statement::ImportDeclaration(import) => {
                let bindingless = import.specifiers.as_ref().is_none_or(|specifiers| specifiers.is_empty());
                let runtime = import.import_kind != ImportOrExportKind::Type
                    && match &import.specifiers {
                        None => true,
                        Some(specifiers) if specifiers.is_empty() => true,
                        Some(specifiers) => specifiers.iter().any(|spec| match spec {
                            ImportDeclarationSpecifier::ImportSpecifier(named) => {
                                named.import_kind != ImportOrExportKind::Type
                            }
                            _ => true,
                        }),
                    };
                (LoadKind::Import { runtime, bindingless }, &import.source, import.span)
            }
            Statement::ExportFromDeclaration(export) => {
                (LoadKind::Reexport { runtime: reexport_needs_runtime(export) }, &export.source, export.span)
            }
            Statement::ExportAllDeclaration(export) => {
                let runtime = export.export_kind != ImportOrExportKind::Type;
                (LoadKind::Reexport { runtime }, &export.source, export.span)
            }
            _ => continue,
        };
        loads.push(Load {
            kind,
            target: source.value.as_str().map_or(LoadTarget::Unknown, |specifier| LoadTarget::Specifier(specifier.to_string())),
            spelling: Spelling::String,
            span,
            enclosing_function: None,
        });
    }
    let mut calls = Calls { loads, listed: Vec::new(), program, functions: Vec::new(), naming: None };
    calls.visit_program(program);
    (calls.loads, calls.listed)
}

fn reexport_needs_runtime(export: &ExportFromDeclaration<'_>) -> bool {
    export.export_kind != ImportOrExportKind::Type
        && (export.specifiers.is_empty()
            || export.specifiers.iter().any(|spec| spec.export_kind != ImportOrExportKind::Type))
}

fn spelling(expression: Option<&Expression<'_>>) -> Spelling {
    match expression {
        Some(Expression::StringLiteral(_)) => Spelling::String,
        Some(Expression::TemplateLiteral(template)) if template.expressions.is_empty() => Spelling::Template,
        _ => Spelling::Other,
    }
}

struct Calls<'p, 'a> {
    loads: Vec<Load>,
    listed: Vec<HostLoad>,
    program: &'p Program<'a>,
    functions: Vec<Option<String>>,
    naming: Option<String>,
}

impl Calls<'_, '_> {
    fn enclosing_function(&self) -> Option<String> {
        self.functions.iter().rev().flatten().next().cloned()
    }

    fn comments_in(&self, span: Span) -> Vec<String> {
        self.program
            .comments
            .iter()
            .filter(|comment| comment.span.start >= span.start && comment.span.end <= span.end)
            .map(|comment| comment.span.source_text(self.program.source_text).to_string())
            .collect()
    }

    fn list(&mut self, span: Span, kind: HostLoadKind, args: impl FnOnce(&Self) -> Option<HostArgs>) {
        let computed = self
            .loads
            .iter()
            .rev()
            .take_while(|load| load.span == span)
            .any(|load| !matches!(load.target, LoadTarget::Specifier(_)));
        if computed {
            let args = args(self);
            self.listed.push(HostLoad { start: span.start, kind, args });
        }
    }
}

impl<'a> Visit<'a> for Calls<'_, 'a> {
    fn visit_variable_declarator(&mut self, declarator: &oxc::ast::ast::VariableDeclarator<'a>) {
        let named = match (&declarator.id, &declarator.init) {
            (oxc::ast::ast::BindingPattern::BindingIdentifier(id), Some(init))
                if matches!(
                    init.get_inner_expression(),
                    Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
                ) =>
            {
                Some(id.name.to_string())
            }
            _ => None,
        };
        self.naming = named;
        oxc::ast_visit::walk::walk_variable_declarator(self, declarator);
        self.naming = None;
    }

    fn visit_function(&mut self, function: &oxc::ast::ast::Function<'a>, flags: oxc::syntax::scope::ScopeFlags) {
        let given = self.naming.take();
        let name = function.id.as_ref().map(|id| id.name.to_string()).or(given);
        self.functions.push(name);
        oxc::ast_visit::walk::walk_function(self, function, flags);
        self.functions.pop();
    }

    fn visit_arrow_function_expression(&mut self, arrow: &oxc::ast::ast::ArrowFunctionExpression<'a>) {
        let name = self.naming.take();
        self.functions.push(name);
        oxc::ast_visit::walk::walk_arrow_function_expression(self, arrow);
        self.functions.pop();
    }

    fn visit_import_expression(&mut self, import: &ImportExpression<'a>) {
        if !template_loads_text(&import.source) {
            let enclosing_function = self.enclosing_function();
            self.loads.push(Load {
                kind: LoadKind::DynamicImport,
                target: load_of(&import.source),
                spelling: spelling(Some(&import.source)),
                span: import.span,
                enclosing_function,
            });
            self.list(import.span, HostLoadKind::Import, |calls| {
                if import.phase.is_some() {
                    return None;
                }
                specifier_args(&import.source, import.options.as_ref().map(Some), calls.comments_in(import.span))
            });
        }
        oxc::ast_visit::walk::walk_import_expression(self, import);
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        let require = matches!(loader(&call.callee), Loader::Require);
        let first = call.arguments.first().and_then(Argument::as_expression);
        let written = spelling(first);
        let literal = match (written, first.map(load_of)) {
            (Spelling::String | Spelling::Template, Some(LoadTarget::Specifier(specifier))) => Some(specifier),
            _ => None,
        };
        for target in call_loads(call) {
            let spelling = if require && literal.is_some() { written } else { Spelling::Other };
            let enclosing_function = self.enclosing_function();
            self.loads.push(Load { kind: LoadKind::Call { require }, target, spelling, span: call.span, enclosing_function });
        }
        if let Some(kind) = host_load_kind(&call.callee) {
            self.list(call.span, kind, |calls| host_args(kind, call, calls.comments_in(call.span)));
        }
        oxc::ast_visit::walk::walk_call_expression(self, call);
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ModuleLoad {
    pub target: LoadTarget,
    pub dynamic_import: bool,
    pub line: usize,
    pub call: String,
    pub start: u32,
    pub enclosing_function: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LoadTarget {
    Specifier(String),
    Prefix(String),
    Context {
        dir: String,
        recursive: bool,
        filter: Option<String>,
    },
    Glob(String),
    Unknown,
}

pub(crate) fn load_of(specifier: &Expression<'_>) -> LoadTarget {
    match specifier.get_inner_expression() {
        Expression::StringLiteral(literal) => {
            crate::eval::literal_string(literal).map_or(LoadTarget::Unknown, |specifier| LoadTarget::Specifier(specifier.to_string()))
        }
        Expression::TemplateLiteral(template) => {
            let head = template.quasis.first().and_then(crate::eval::cooked_text);
            match (template.expressions.is_empty(), head) {
                (true, Some(head)) => LoadTarget::Specifier(head.to_string()),
                (false, Some(head)) => LoadTarget::Prefix(head.to_string()),
                _ => LoadTarget::Unknown,
            }
        }
        Expression::BinaryExpression(binary)
            if binary.operator == oxc::syntax::operator::BinaryOperator::Addition =>
        {
            match load_of(&binary.left) {
                LoadTarget::Specifier(head) | LoadTarget::Prefix(head) => LoadTarget::Prefix(head),
                _ => LoadTarget::Unknown,
            }
        }
        _ => LoadTarget::Unknown,
    }
}

fn regex_of(expression: Option<&Expression<'_>>) -> Option<String> {
    let Expression::RegExpLiteral(literal) = expression?.get_inner_expression() else {
        return None;
    };
    let flags = literal.regex.flags.to_string();
    let inline: String = flags.chars().filter(|flag| matches!(flag, 'i' | 'm' | 's')).collect();
    let pattern = literal.regex.pattern.text.to_string();
    Some(if inline.is_empty() { pattern } else { format!("(?{inline}){pattern}") })
}

fn context_of(
    dir: Option<&Expression<'_>>,
    recursive: Option<&Expression<'_>>,
    filter: Option<&Expression<'_>>,
) -> LoadTarget {
    let dir = match dir.map(load_of) {
        Some(LoadTarget::Specifier(dir)) => dir,
        Some(LoadTarget::Prefix(prefix)) => {
            return LoadTarget::Prefix(prefix);
        }
        _ => return LoadTarget::Unknown,
    };
    let recursive = !matches!(
        recursive.map(Expression::get_inner_expression),
        Some(Expression::BooleanLiteral(literal)) if !literal.value
    );
    LoadTarget::Context {
        dir,
        recursive,
        filter: regex_of(filter),
    }
}

fn webpack_context_of(call: &CallExpression<'_>) -> LoadTarget {
    let options = call.arguments.get(1).and_then(Argument::as_expression);
    let option = |name: &str| match options.map(Expression::get_inner_expression) {
        Some(Expression::ObjectExpression(object)) => object.properties.iter().find_map(|property| {
            match property {
                oxc::ast::ast::ObjectPropertyKind::ObjectProperty(property)
                    if property.key.static_name().is_some_and(|key| key == name) =>
                {
                    Some(&property.value)
                }
                _ => None,
            }
        }),
        _ => None,
    };
    let first = call.arguments.first().and_then(Argument::as_expression);
    context_of(first, option("recursive"), option("regExp"))
}

fn glob_loads(argument: Option<&Argument<'_>>) -> Vec<LoadTarget> {
    let pattern = |expression: &Expression<'_>| match expression.get_inner_expression() {
        Expression::StringLiteral(literal) if literal.value.starts_with('!') => None,
        Expression::StringLiteral(literal) => {
            Some(crate::eval::literal_string(literal).map_or(LoadTarget::Unknown, |pattern| LoadTarget::Glob(pattern.to_string())))
        }
        _ => Some(LoadTarget::Unknown),
    };
    match argument.and_then(Argument::as_expression).map(Expression::get_inner_expression) {
        Some(Expression::ArrayExpression(array)) => array
            .elements
            .iter()
            .filter_map(|element| match element.as_expression() {
                Some(expression) => pattern(expression),
                None => Some(LoadTarget::Unknown),
            })
            .collect(),
        Some(expression) => pattern(expression).into_iter().collect(),
        None => vec![LoadTarget::Unknown],
    }
}

pub(crate) fn text_query(query: &str) -> bool {
    query.trim_start_matches('?').split('&').any(|param| matches!(param.split('=').next(), Some("raw" | "url")))
}

fn glob_loads_text(options: Option<&Expression<'_>>) -> bool {
    options
        .and_then(object_json)
        .as_ref()
        .and_then(|options| options.get("query"))
        .and_then(serde_json::Value::as_str)
        .is_some_and(text_query)
}

fn template_loads_text(source: &Expression<'_>) -> bool {
    let Expression::TemplateLiteral(template) = source.get_inner_expression() else {
        return false;
    };
    !template.expressions.is_empty()
        && template.quasis.last().and_then(crate::eval::cooked_text).is_some_and(|tail| {
            tail.rsplit_once('?').is_some_and(|(_, query)| !query.contains(['/', '|', '}']) && text_query(query))
        })
}

fn call_loads(call: &CallExpression<'_>) -> Vec<LoadTarget> {
    let argument = |index: usize| call.arguments.get(index).and_then(Argument::as_expression);
    match loader(&call.callee) {
        Loader::Require => vec![argument(0).map_or(LoadTarget::Unknown, load_of)],
        Loader::RequireMember(member) if member == "context" => vec![context_of(argument(0), argument(1), argument(2))],
        Loader::ImportMetaMember(member) => match member.as_str() {
            "webpackContext" => vec![webpack_context_of(call)],
            "glob" | "globEager" if !glob_loads_text(argument(1)) => glob_loads(call.arguments.first()),
            _ => Vec::new(),
        },
        _ => Vec::new(),
    }
}

enum Loader {
    Require,
    RequireMember(String),
    ImportMetaMember(String),
    Other,
}

fn loader(callee: &Expression<'_>) -> Loader {
    let member = |object: &Expression<'_>, name: String| match object.get_inner_expression() {
        Expression::Identifier(id) if id.name == "require" => Loader::RequireMember(name),
        Expression::ImportMeta(_) => Loader::ImportMetaMember(name),
        _ => Loader::Other,
    };
    match callee.get_inner_expression() {
        Expression::Identifier(id) if id.name == "require" => Loader::Require,
        Expression::StaticMemberExpression(static_member) => {
            member(&static_member.object, static_member.property.name.to_string())
        }
        Expression::ComputedMemberExpression(computed) => match computed.expression.get_inner_expression() {
            Expression::StringLiteral(name) if let Some(name) = crate::eval::literal_string(name) => {
                member(&computed.object, name.to_string())
            }
            Expression::TemplateLiteral(template) if template.expressions.is_empty() => {
                match template.quasis.first().and_then(crate::eval::cooked_text) {
                    Some(name) => member(&computed.object, name.to_string()),
                    None => Loader::Other,
                }
            }
            _ => Loader::Other,
        },
        _ => Loader::Other,
    }
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostLoad {
    pub start: u32,
    pub kind: HostLoadKind,
    pub args: Option<HostArgs>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum HostLoadKind {
    Import,
    Require,
    Context,
    WebpackContext,
    Glob,
    GlobEager,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(untagged)]
pub enum HostArgs {
    Specifier { quasis: Vec<String>, template: bool, options: Option<serde_json::Value>, comments: Vec<String> },
    #[serde(rename_all = "camelCase")]
    Context {
        dir: String,
        recursive: Option<bool>,
        reg_exp: Option<RegexLiteral>,
        include: Option<RegexLiteral>,
        exclude: Option<RegexLiteral>,
        mode: Option<String>,
    },
    Glob { patterns: Vec<String>, options: Option<serde_json::Value> },
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct RegexLiteral {
    pub source: String,
    pub flags: String,
}

fn host_load_kind(callee: &Expression<'_>) -> Option<HostLoadKind> {
    match loader(callee) {
        Loader::Require => Some(HostLoadKind::Require),
        Loader::RequireMember(member) if member == "context" => Some(HostLoadKind::Context),
        Loader::ImportMetaMember(member) => match member.as_str() {
            "webpackContext" => Some(HostLoadKind::WebpackContext),
            "glob" => Some(HostLoadKind::Glob),
            "globEager" => Some(HostLoadKind::GlobEager),
            _ => None,
        },
        _ => None,
    }
}

fn host_args(kind: HostLoadKind, call: &CallExpression<'_>, comments: Vec<String>) -> Option<HostArgs> {
    let argument = |index: usize| call.arguments.get(index).map(Argument::as_expression);
    match kind {
        HostLoadKind::Import | HostLoadKind::Require => specifier_args(argument(0)??, None, comments),
        HostLoadKind::Context => Some(HostArgs::Context {
            dir: literal_text(argument(0)??)?,
            recursive: optional(argument(1), bool_literal)?,
            reg_exp: optional(argument(2), regex_literal)?,
            include: None,
            exclude: None,
            mode: optional(argument(3), literal_text)?,
        }),
        HostLoadKind::WebpackContext => webpack_context_args(literal_text(argument(0)??)?, argument(1)),
        HostLoadKind::Glob | HostLoadKind::GlobEager => {
            let patterns = match argument(0)??.get_inner_expression() {
                Expression::ArrayExpression(array) => array
                    .elements
                    .iter()
                    .map(|element| element.as_expression().and_then(literal_text))
                    .collect::<Option<Vec<_>>>()?,
                expression => vec![literal_text(expression)?],
            };
            let options = optional(argument(1), |options| match options.get_inner_expression() {
                Expression::ObjectExpression(_) => json_of(options, false),
                _ => None,
            })?;
            Some(HostArgs::Glob { patterns, options })
        }
    }
}

fn webpack_context_args(dir: String, options: Option<Option<&Expression<'_>>>) -> Option<HostArgs> {
    let (mut recursive, mut reg_exp, mut include, mut exclude, mut mode) = (None, None, None, None, None);
    if let Some(options) = options {
        let Expression::ObjectExpression(object) = options?.get_inner_expression() else {
            return None;
        };
        for property in &object.properties {
            let oxc::ast::ast::ObjectPropertyKind::ObjectProperty(property) = property else {
                return None;
            };
            if property.computed {
                return None;
            }
            match crate::eval::property_name(&property.key)?.as_ref() {
                "recursive" => recursive = Some(bool_literal(&property.value)?),
                "regExp" => reg_exp = Some(regex_literal(&property.value)?),
                "include" => include = Some(regex_literal(&property.value)?),
                "exclude" => exclude = Some(regex_literal(&property.value)?),
                "mode" => mode = Some(literal_text(&property.value)?),
                _ => {}
            }
        }
    }
    Some(HostArgs::Context { dir, recursive, reg_exp, include, exclude, mode })
}

fn optional<T>(
    argument: Option<Option<&Expression<'_>>>,
    read: impl Fn(&Expression<'_>) -> Option<T>,
) -> Option<Option<T>> {
    match argument {
        None => Some(None),
        Some(expression) => read(expression?).map(Some),
    }
}

fn regex_literal(expression: &Expression<'_>) -> Option<RegexLiteral> {
    let Expression::RegExpLiteral(literal) = expression.get_inner_expression() else {
        return None;
    };
    Some(RegexLiteral { source: literal.regex.pattern.text.to_string(), flags: literal.regex.flags.to_string() })
}

fn bool_literal(expression: &Expression<'_>) -> Option<bool> {
    match expression.get_inner_expression() {
        Expression::BooleanLiteral(literal) => Some(literal.value),
        _ => None,
    }
}

fn literal_text(expression: &Expression<'_>) -> Option<String> {
    match expression.get_inner_expression() {
        Expression::StringLiteral(literal) => crate::eval::literal_string(literal).map(str::to_string),
        Expression::TemplateLiteral(template) if template.expressions.is_empty() => {
            crate::eval::cooked_text(template.quasis.first()?).map(str::to_string)
        }
        _ => None,
    }
}

fn specifier_args(
    specifier: &Expression<'_>,
    options: Option<Option<&Expression<'_>>>,
    comments: Vec<String>,
) -> Option<HostArgs> {
    if !is_text(specifier) {
        return None;
    }
    Some(HostArgs::Specifier {
        quasis: quasis_of(specifier)?,
        template: is_template(specifier),
        options: optional(options, object_json)?,
        comments,
    })
}

fn quasis_of(expression: &Expression<'_>) -> Option<Vec<String>> {
    match expression.get_inner_expression() {
        Expression::StringLiteral(literal) => Some(vec![crate::eval::literal_string(literal)?.to_string()]),
        Expression::TemplateLiteral(template) if !template.expressions.iter().any(is_text) => template
            .quasis
            .iter()
            .map(|quasi| crate::eval::cooked_text(quasi).map(str::to_string))
            .collect(),
        Expression::TemplateLiteral(_) => None,
        Expression::BinaryExpression(binary)
            if binary.operator == oxc::syntax::operator::BinaryOperator::Addition
                && (is_text(&binary.left) || is_text(&binary.right)) =>
        {
            let mut quasis = quasis_of(&binary.left)?;
            let mut right = quasis_of(&binary.right)?.into_iter();
            let joined = quasis.pop().unwrap_or_default() + &right.next().unwrap_or_default();
            quasis.push(joined);
            quasis.extend(right);
            Some(quasis)
        }
        _ => Some(vec![String::new(), String::new()]),
    }
}

fn is_template(expression: &Expression<'_>) -> bool {
    matches!(expression.get_inner_expression(), Expression::TemplateLiteral(_))
}

fn is_text(expression: &Expression<'_>) -> bool {
    match expression.get_inner_expression() {
        Expression::StringLiteral(_) | Expression::TemplateLiteral(_) => true,
        Expression::BinaryExpression(binary) if binary.operator == oxc::syntax::operator::BinaryOperator::Addition => {
            is_text(&binary.left) || is_text(&binary.right)
        }
        _ => false,
    }
}

fn object_json(expression: &Expression<'_>) -> Option<serde_json::Value> {
    match expression.get_inner_expression() {
        Expression::ObjectExpression(_) => static_json(expression),
        _ => None,
    }
}

fn static_json(expression: &Expression<'_>) -> Option<serde_json::Value> {
    json_of(expression, true)
}

fn json_of(expression: &Expression<'_>, templates: bool) -> Option<serde_json::Value> {
    use serde_json::Value;
    Some(match expression.get_inner_expression() {
        Expression::ObjectExpression(object) => {
            let mut map = serde_json::Map::new();
            for property in &object.properties {
                let oxc::ast::ast::ObjectPropertyKind::ObjectProperty(property) = property else {
                    return None;
                };
                let oxc::ast::ast::PropertyKey::StaticIdentifier(key) = &property.key else {
                    return None;
                };
                if map.insert(key.name.to_string(), json_of(&property.value, templates)?).is_some() {
                    return None;
                }
            }
            Value::Object(map)
        }
        Expression::ArrayExpression(array) => Value::Array(
            array
                .elements
                .iter()
                .map(|element| element.as_expression().and_then(|element| json_of(element, templates)))
                .collect::<Option<_>>()?,
        ),
        Expression::BooleanLiteral(literal) => Value::Bool(literal.value),
        Expression::NullLiteral(_) => Value::Null,
        Expression::NumericLiteral(literal) => Value::Number(serde_json::Number::from_f64(literal.value)?),
        Expression::TemplateLiteral(_) if !templates => return None,
        expression => Value::String(literal_text(expression)?),
    })
}
