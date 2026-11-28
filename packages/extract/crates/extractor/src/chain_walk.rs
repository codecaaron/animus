//! Chain discovery over stored ASTs: a read-only pass producing owned
//! chain-descriptor facts — spans and ids, never source slices.

use serde::Serialize;

mod expr;
mod terminal;
mod walk;

pub(crate) use expr::unwrap_type_assertions;
pub use walk::{terminal_kind, walk_program, walk_program_facts, wrapped_components, WalkedProgram};
pub(crate) use walk::CHAIN_METHODS;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TerminalKind {
    AsElement,
    AsPart,
    AsComponent,
    AsClass,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChainStage {
    pub method: String,
    pub arg_span: (u32, u32),
    pub second_arg_span: Option<(u32, u32)>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChainDescriptor {
    pub binding: String,
    pub terminal: TerminalKind,
    pub tag: String,
    pub stages: Vec<ChainStage>,
    pub extractable: bool,
    pub bail_reason: Option<String>,
    pub span: (u32, u32),
    pub extends_from: Option<String>,
    /// The same-module staged builder its root continued into.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub followed_builder: Option<String>,
    /// The variants and states an `.asComponent()` target receives.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub forward: Option<Forward>,
    /// Byte range of an `.asComponent()` terminal's argument, the component
    /// it wraps.
    #[serde(skip)]
    pub target: Option<(u32, u32)>,
}

/// An `.asComponent()` terminal's `forward`: every variant and state, or
/// those it names.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Forward {
    All,
    Names(Vec<String>),
}

impl Forward {
    /// As the runtime config writes it: `true`, or the names.
    pub fn to_json(&self) -> serde_json::Value {
        match self {
            Forward::All => serde_json::Value::Bool(true),
            Forward::Names(names) => serde_json::json!(names),
        }
    }
}

impl Serialize for Forward {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        self.to_json().serialize(serializer)
    }
}

/// A top-level `const` builder chains may continue (see `walk.rs`).
#[derive(Debug, Clone)]
pub struct StagedBuilder {
    pub name: String,
    /// The declaration statement, when it declares only this builder.
    pub statement: Option<(u32, u32)>,
    /// The builder its own root continued into.
    pub followed_builder: Option<String>,
    /// References to the name anywhere in the module, shadowed ones
    /// included, so the count never runs short.
    pub references: usize,
}

/// `const X = Object.member.extend()…` — an extension whose parent is a
/// static member path, which the extractor does not resolve.
#[derive(Debug, Clone)]
pub struct MemberParentExtension {
    pub binding: String,
    pub object: String,
    pub member: String,
    /// Byte offset where the chain starts.
    pub start: u32,
}

/// A call built from chain methods on an identifier that no walked chain
/// contains: inside a function or render, or a builder a later declaration
/// completes.
#[derive(Debug, Clone)]
pub struct UnwalkedChain {
    pub root: String,
    pub methods: Vec<String>,
    /// The top-level declaration it sits in.
    pub enclosing: Option<String>,
    pub start: u32,
    /// The file binds the root's name once, so the root is that binding;
    /// a name bound twice may be a parameter or local where it is used.
    pub root_bound_once: bool,
}

/// `const X = ns.member.styles()…terminal` — a chain rooted in a static
/// member path, which chain collection does not extract.
#[derive(Debug, Clone)]
pub struct MemberRootedChain {
    pub binding: String,
    pub object: String,
    pub member: String,
    /// Byte offset where the chain starts.
    pub start: u32,
}

/// `const Parts = { Base: ds.styles()…terminal }` — a chain written as an
/// object-literal property, which chain collection does not extract; `root`
/// is the identifier the chain starts from.
#[derive(Debug, Clone)]
pub struct ObjectMemberChain {
    pub object: String,
    pub key: String,
    pub root: String,
}
