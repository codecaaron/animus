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
    #[serde(skip)]
    pub method_at: u32,
    #[serde(skip)]
    pub keys: Vec<StageKey>,
}

#[derive(Debug, Clone)]
pub struct StageKey {
    pub axis: Option<String>,
    pub name: String,
    pub at: u32,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub followed_builder: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub forward: Option<Forward>,
    #[serde(skip)]
    pub target: Option<(u32, u32)>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Forward {
    All,
    Names(Vec<String>),
}

impl Forward {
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

#[derive(Debug, Clone)]
pub struct StagedBuilder {
    pub name: String,
    pub statement: Option<(u32, u32)>,
    pub followed_builder: Option<String>,
    pub references: usize,
}

#[derive(Debug, Clone)]
pub struct MemberParentExtension {
    pub binding: String,
    pub object: String,
    pub member: String,
    pub start: u32,
}

#[derive(Debug, Clone)]
pub struct UnwalkedChain {
    pub root: String,
    pub methods: Vec<String>,
    pub enclosing: Option<String>,
    pub start: u32,
    pub root_bound_once: bool,
}

#[derive(Debug, Clone)]
pub struct MemberRootedChain {
    pub binding: String,
    pub object: String,
    pub member: String,
    pub start: u32,
}

#[derive(Debug, Clone)]
pub struct ObjectMemberChain {
    pub object: String,
    pub key: String,
    pub root: String,
}
