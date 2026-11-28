//! Owned-AST store: every source file is parsed exactly once, in parallel,
//! then read for the rest of the build.

use rayon::prelude::*;

use crate::owned_ast::{OwnedAst, ParseCounter};

pub struct FileEntry {
    pub path: String,
    pub source: String,
}

pub struct AstStore {
    asts: Vec<OwnedAst>,
    /// Parses performed by this build, counted at the parser rather than
    /// derived from input length, so an accidental extra parse shows up.
    parse_count: usize,
}

impl AstStore {
    /// Parallel parse fan-out: one arena per task.
    pub fn build(entries: Vec<FileEntry>) -> Self {
        Self::build_with(entries, |_| ()).0
    }

    /// `build`, with `step` run on each module in the task that parsed it,
    /// straight after its parse; its results come back in store order.
    pub(crate) fn build_with<R: Send>(
        entries: Vec<FileEntry>,
        step: impl Fn(&OwnedAst) -> R + Sync + Send,
    ) -> (Self, Vec<R>) {
        let counter = ParseCounter::new(0);
        let (asts, results): (Vec<OwnedAst>, Vec<R>) = entries
            .into_par_iter()
            .map(|e| {
                let ast = OwnedAst::parse(e.path, e.source, &counter);
                let result = step(&ast);
                (ast, result)
            })
            .unzip();
        let parse_count = counter.into_inner();
        (AstStore { asts, parse_count }, results)
    }

    pub fn parse_count(&self) -> usize {
        self.parse_count
    }

    pub fn len(&self) -> usize {
        self.asts.len()
    }

    pub fn is_empty(&self) -> bool {
        self.asts.is_empty()
    }

    pub fn iter(&self) -> impl Iterator<Item = &OwnedAst> {
        self.asts.iter()
    }

    pub fn get(&self, idx: usize) -> Option<&OwnedAst> {
        self.asts.get(idx)
    }

    /// `step` on each module with its input from `inputs` (in store
    /// order), in parallel: a module is not shared between threads, so each
    /// task holds its own alone. Results come back in store order.
    pub(crate) fn par_map<I: Send, R: Send>(
        &mut self,
        inputs: Vec<I>,
        step: impl Fn(&OwnedAst, I) -> R + Sync + Send,
    ) -> Vec<R> {
        self.asts.par_iter_mut().zip(inputs).map(|(ast, input)| step(ast, input)).collect()
    }
}
