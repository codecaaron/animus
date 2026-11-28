use std::cmp::Ordering;

#[derive(Debug, Clone)]
pub struct StaticNumber(pub serde_json::Number);

impl PartialEq for StaticNumber {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == Ordering::Equal
    }
}

impl Eq for StaticNumber {}

impl Ord for StaticNumber {
    fn cmp(&self, other: &Self) -> Ordering {
        let value = |number: &serde_json::Number| number.as_f64().unwrap_or(f64::NAN);
        value(&self.0).total_cmp(&value(&other.0)).then_with(|| self.0.to_string().cmp(&other.0.to_string()))
    }
}

impl PartialOrd for StaticNumber {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct Unevaluated {
    pub kind: UnevaluatedKind,
    pub clause: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum UnevaluatedKind {
    ComputedKey,
    Call,
    Spread,
    Reference,
    Function,
    Template,
    Operator,
    Accessor,
    Selector,
    Unsupported,
    CapturedTransform,
}

impl UnevaluatedKind {
    pub fn code(self) -> &'static str {
        match self {
            Self::ComputedKey => "computed-key",
            Self::Call => "call",
            Self::Spread => "spread",
            Self::Reference => "reference",
            Self::Function => "function",
            Self::Template => "template",
            Self::Operator => "operator",
            Self::Accessor => "accessor",
            Self::Selector => "selector",
            Self::Unsupported => "unsupported",
            Self::CapturedTransform => "captured-transform",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub enum StaticValue {
    Null,
    Bool(bool),
    Number(StaticNumber),
    String(String),
    Array(Vec<StaticValue>),
    Object(Vec<(String, StaticValue)>),
    SystemFunction(SystemFunction),
    Unevaluated(Unevaluated),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum SystemFunction {
    Asset { in_project: bool },
    FirstThatWorks,
    DefineVars,
}

impl StaticValue {
    pub fn entries(&self) -> Option<&Vec<(String, StaticValue)>> {
        match self {
            StaticValue::Object(entries) => Some(entries),
            _ => None,
        }
    }

    pub fn entries_mut(&mut self) -> Option<&mut Vec<(String, StaticValue)>> {
        match self {
            StaticValue::Object(entries) => Some(entries),
            _ => None,
        }
    }

    pub fn get(&self, key: &str) -> Option<&StaticValue> {
        self.entries()?.iter().find(|(name, _)| name == key).map(|(_, value)| value)
    }

    pub fn get_mut(&mut self, key: &str) -> Option<&mut StaticValue> {
        self.entries_mut()?.iter_mut().find(|(name, _)| name == key).map(|(_, value)| value)
    }

    pub fn insert(&mut self, key: &str, value: StaticValue) {
        if let Some(entries) = self.entries_mut() {
            match entries.iter_mut().find(|(name, _)| name == key) {
                Some((_, slot)) => *slot = value,
                None => entries.push((key.to_string(), value)),
            }
        }
    }

    pub fn as_str(&self) -> Option<&str> {
        match self {
            StaticValue::String(text) => Some(text),
            _ => None,
        }
    }
}
