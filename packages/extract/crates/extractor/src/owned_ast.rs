use std::sync::atomic::{AtomicUsize, Ordering};

use oxc::allocator::Allocator;
use oxc::ast::ast::Program;
use oxc::parser::Parser;
use oxc::syntax::module_record::ModuleRecord;
use oxc::span::SourceType;
use self_cell::self_cell;

pub type ParseCounter = AtomicUsize;

pub struct AstOwner {
    allocator: Allocator,
    source: String,
}

pub struct DependentProgram<'a> {
    pub program: Program<'a>,
    pub module_record: ModuleRecord<'a>,
}

self_cell!(
    struct AstCell {
        owner: AstOwner,
        #[covariant]
        dependent: DependentProgram,
    }
);

// SAFETY: the cell owns the arena and source together with the `Program`
// borrowing from them; the arena is mutated only during construction.
unsafe impl Send for AstCell {}

pub struct OwnedAst {
    cell: AstCell,
    pub path: String,
    pub source_type: SourceType,
    pub diagnostics: Vec<String>,
    pub panicked: bool,
}

pub fn source_type_for(path: &str) -> SourceType {
    if path.ends_with(".tsx") {
        SourceType::tsx()
    } else if path.ends_with(".ts") || path.ends_with(".mts") || path.ends_with(".cts") {
        SourceType::ts()
    } else if path.ends_with(".jsx") || path.ends_with(".js") {
        SourceType::jsx()
    } else {
        SourceType::mjs()
    }
}

impl OwnedAst {
    pub fn parse(path: String, source: String, counter: &ParseCounter) -> Self {
        counter.fetch_add(1, Ordering::SeqCst);
        let source_type = source_type_for(&path);
        let mut diagnostics = Vec::new();
        let mut panicked = false;
        let cell = AstCell::new(
            AstOwner {
                allocator: Allocator::default(),
                source,
            },
            |owner| {
                let ret = Parser::new(&owner.allocator, &owner.source, source_type).parse();
                for d in &ret.diagnostics {
                    diagnostics.push(d.to_string());
                }
                panicked = ret.fatal_error;
                let mut program = ret.program;
                crate::lower_create_element::lower_create_element(&owner.allocator, &mut program, &ret.module_record);
                DependentProgram {
                    program,
                    module_record: ret.module_record,
                }
            },
        );
        OwnedAst {
            cell,
            path,
            source_type,
            diagnostics,
            panicked,
        }
    }

    pub fn program(&self) -> &Program<'_> {
        &self.cell.borrow_dependent().program
    }

    pub fn module_record(&self) -> &ModuleRecord<'_> {
        &self.cell.borrow_dependent().module_record
    }

    pub fn has_diagnostics(&self) -> bool {
        !self.diagnostics.is_empty()
    }

    pub fn is_mdx_view(&self) -> bool {
        self.path.ends_with(".mdx.tsx")
    }

    pub fn source(&self) -> &str {
        &self.cell.borrow_owner().source
    }
}
