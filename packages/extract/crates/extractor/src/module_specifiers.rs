use oxc::ast::ast::Program;

use crate::loads::{LoadKind, Spelling};

pub fn runtime_specifiers(program: &Program<'_>) -> Vec<String> {
    let loads = crate::loads::collect(program);
    let declared = loads.iter().filter(|load| {
        matches!(load.kind, LoadKind::Import { runtime: true, .. } | LoadKind::Reexport { runtime: true })
    });
    let dynamic = loads
        .iter()
        .filter(|load| load.kind == LoadKind::DynamicImport && load.spelling != Spelling::Other);
    let mut seen = std::collections::BTreeSet::new();
    declared
        .chain(dynamic)
        .filter_map(|load| load.specifier())
        .filter(|specifier| seen.insert(specifier.to_string()))
        .map(str::to_string)
        .collect()
}
