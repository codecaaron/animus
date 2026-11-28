use std::collections::{BTreeMap, BTreeSet};

pub const REGION_ATOMS: usize = 64;

pub const PATH_DEPTH: usize = 8;

pub const ANY_MEMBER: &str = "*";

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct ObjectId {
    pub module: String,
    pub binding: String,
}

impl ObjectId {
    pub fn new(module: &str, binding: &str) -> Self {
        Self { module: module.to_string(), binding: binding.to_string() }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum ReasonId {
    SkippedSource,
    UnresolvedSpecifier,
    UnexpandedHostLoad,
    OpaqueStar,
    LinkBound,
    DirectEval,
    DynamicCode,
    OpaqueEffect,
    UnsummarizedCallee,
    PreconditionUnmet,
    ImplicitInvocation,
    FlowBound,
    UnadmittedFunction,
    Unevaluated(crate::static_value::UnevaluatedKind),
    Changed(ChangeKind),
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum RegionAtom {
    Object(ObjectId),
    Path(ObjectId, Vec<String>),
    ScopeRegion(String),
    ExportsOf(String),
    ExportedAs(String),
    AllExports,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Region(Option<BTreeSet<RegionAtom>>);

impl Region {
    pub fn of(atom: RegionAtom) -> Self {
        Region(Some(BTreeSet::from([atom])))
    }

    pub fn atoms(atoms: impl IntoIterator<Item = RegionAtom>) -> Option<Self> {
        let atoms: BTreeSet<RegionAtom> = atoms.into_iter().collect();
        match atoms.len() {
            0 => None,
            len if len > REGION_ATOMS => Some(Region(None)),
            _ => Some(Region(Some(atoms))),
        }
    }

    pub fn top() -> Self {
        Region(None)
    }

    pub fn is_top(&self) -> bool {
        self.0.is_none()
    }

    pub fn as_atoms(&self) -> Option<&BTreeSet<RegionAtom>> {
        self.0.as_ref()
    }

    fn union(self, other: Region) -> Region {
        match (self.0, other.0) {
            (Some(mut atoms), Some(more)) => {
                atoms.extend(more);
                Region::atoms(atoms).expect("a union of non-empty regions is non-empty")
            }
            _ => Region::top(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Uncertainty {
    reasons: BTreeSet<ReasonId>,
    region: Region,
}

impl Uncertainty {
    pub fn new(reason: ReasonId, region: Region) -> Self {
        Self::canonical(BTreeSet::from([reason]), region)
    }

    fn canonical(mut reasons: BTreeSet<ReasonId>, region: Region) -> Self {
        if region.is_top() {
            reasons.insert(ReasonId::FlowBound);
        }
        Self { reasons, region }
    }

    pub fn reasons(&self) -> &BTreeSet<ReasonId> {
        &self.reasons
    }

    pub fn region(&self) -> &Region {
        &self.region
    }

    pub fn join(mut self, other: Uncertainty) -> Self {
        self.reasons.extend(other.reasons);
        Self::canonical(self.reasons, self.region.union(other.region))
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Known<T: Ord> {
    Exact(T),
    Finite(BTreeSet<T>),
    Uncertain(Uncertainty),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum ChangeKind {
    Write,
    UnknownKeyWrite,
    Escape,
    Rebind,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Change {
    pub object: ObjectId,
    pub path: Vec<String>,
    pub kind: ChangeKind,
    pub cause: String,
    order: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Opening {
    pub reason: ReasonId,
    pub exposure: Region,
    pub site: String,
    order: usize,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SemanticClosure {
    pub openings: Vec<Opening>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AbsenceQuery {
    Stable(ObjectId, Vec<String>),
    SlotNotWritten(ObjectId, Vec<String>),
    SlotsNotWritten(ObjectId),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Exposure<'e> {
    Changed(&'e Change),
    Opened(&'e Opening),
}

impl Exposure<'_> {
    pub fn uncertainty(&self) -> Uncertainty {
        match self {
            Exposure::Opened(opening) => Uncertainty::new(opening.reason, opening.exposure.clone()),
            Exposure::Changed(change) => Uncertainty::new(
                ReasonId::Changed(change.kind),
                Region::of(RegionAtom::Path(change.object.clone(), change.path.clone())),
            ),
        }
    }

    pub fn cause(&self) -> &str {
        match self {
            Exposure::Changed(change) => &change.cause,
            Exposure::Opened(opening) => &opening.site,
        }
    }

    fn order(&self) -> usize {
        match self {
            Exposure::Changed(change) => change.order,
            Exposure::Opened(opening) => opening.order,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Coverage<'e> {
    Disjoint,
    Exposed(Vec<Exposure<'e>>),
}

#[derive(Debug, Clone)]
struct Flow {
    to: Vec<(ObjectId, Vec<String>)>,
    from: Vec<(ObjectId, Vec<String>)>,
    prefix: String,
    held: bool,
}

#[derive(Debug, Default)]
pub struct FlowBuilder {
    changes: Vec<Change>,
    openings: Vec<Opening>,
    opened: rustc_hash::FxHashSet<(ReasonId, Region, String)>,
    flows: Vec<Flow>,
    exports: BTreeMap<ObjectId, BTreeSet<(String, String)>>,
    recorded: usize,
}

impl FlowBuilder {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn export(&mut self, object: ObjectId, module: &str, name: &str) {
        self.exports.entry(object).or_default().insert((module.to_string(), name.to_string()));
    }

    pub fn change(&mut self, object: ObjectId, path: Vec<String>, kind: ChangeKind, cause: String) {
        self.changes.push(Change { object, path, kind, cause, order: self.recorded });
        self.recorded += 1;
    }

    pub fn open(&mut self, reason: ReasonId, exposure: Region, site: String) {
        if !self.opened.insert((reason, exposure.clone(), site.clone())) {
            return;
        }
        self.openings.push(Opening { reason, exposure, site, order: self.recorded });
        self.recorded += 1;
    }

    pub fn flow(&mut self, to: Vec<(ObjectId, Vec<String>)>, from: Vec<(ObjectId, Vec<String>)>, prefix: String) {
        self.flows.push(Flow { to, from, prefix, held: false });
    }

    pub fn hold(&mut self, to: Vec<(ObjectId, Vec<String>)>, from: Vec<(ObjectId, Vec<String>)>, prefix: String) {
        self.flows.push(Flow { to, from, prefix, held: true });
    }

    pub fn close(self) -> ValueEffects {
        let mut effects = ValueEffects {
            changes: Vec::new(),
            changed: BTreeMap::new(),
            exports: self.exports,
            closure: SemanticClosure { openings: self.openings },
            recorded: self.recorded,
        };
        for change in self.changes {
            effects.add(change);
        }
        let mut wholly_opened: rustc_hash::FxHashMap<&ObjectId, bool> = rustc_hash::FxHashMap::default();
        loop {
            let mut grew = false;
            for flow in &self.flows {
                let reaching: Vec<(Vec<String>, ChangeKind, String)> = if flow.held {
                    flow.from
                        .iter()
                        .flat_map(|(object, at)| effects.reaching(object, at))
                        .collect()
                } else {
                    flow.from
                        .iter()
                        .find_map(|(object, at)| effects.first_cause(object, at))
                        .map(|cause| (Vec::new(), ChangeKind::Rebind, cause))
                        .into_iter()
                        .collect()
                };
                for (below, kind, cause) in reaching {
                    for (object, at) in &flow.to {
                        if *wholly_opened.entry(object).or_insert_with(|| effects.wholly_opened(object)) {
                            continue;
                        }
                        let mut path = at.clone();
                        path.extend(below.iter().cloned());
                        path.truncate(PATH_DEPTH);
                        if !effects.changed_at(object, &path, kind) {
                            let order = effects.recorded;
                            effects.recorded += 1;
                            let cause = format!("{}{cause}", flow.prefix);
                            effects.add(Change { object: object.clone(), path, kind, cause, order });
                            grew = true;
                        }
                    }
                }
            }
            if !grew {
                return effects;
            }
        }
    }
}

fn prefix_of(prefix: &[String], path: &[String]) -> bool {
    prefix.len() <= path.len() && prefix.iter().zip(path).all(|(a, b)| same_key(a, b))
}

fn same_key(a: &str, b: &str) -> bool {
    a == b || a == ANY_MEMBER || b == ANY_MEMBER
}

#[derive(Debug)]
pub struct ValueEffects {
    changes: Vec<Change>,
    changed: BTreeMap<ObjectId, Vec<usize>>,
    exports: BTreeMap<ObjectId, BTreeSet<(String, String)>>,
    closure: SemanticClosure,
    recorded: usize,
}

impl ValueEffects {
    pub fn closure(&self) -> &SemanticClosure {
        &self.closure
    }

    fn add(&mut self, change: Change) {
        self.changed.entry(change.object.clone()).or_default().push(self.changes.len());
        self.changes.push(change);
    }

    fn wholly_opened(&self, object: &ObjectId) -> bool {
        let exports = self.exports.get(object);
        self.closure.openings.iter().any(|opening| reaches(&opening.exposure, object, exports, &[], true))
    }

    fn changed_at(&self, object: &ObjectId, at: &[String], kind: ChangeKind) -> bool {
        self.changed.get(object).into_iter().flatten().any(|&index| {
            let change = &self.changes[index];
            change.path.is_empty()
                || (change.path.len() <= at.len()
                    && change.path.iter().zip(at).all(|(a, b)| a == b || a == ANY_MEMBER)
                    && (change.kind != ChangeKind::Escape || kind == ChangeKind::Escape))
        })
    }

    fn reaching(&self, object: &ObjectId, at: &[String]) -> Vec<(Vec<String>, ChangeKind, String)> {
        match self.covers(&AbsenceQuery::Stable(object.clone(), at.to_vec())) {
            Coverage::Disjoint => Vec::new(),
            Coverage::Exposed(exposures) => exposures
                .iter()
                .map(|exposure| {
                    let (below, kind) = match exposure {
                        Exposure::Changed(change) if change.path.len() > at.len() => {
                            (change.path[at.len()..].to_vec(), change.kind)
                        }
                        _ => (Vec::new(), ChangeKind::Escape),
                    };
                    (below, kind, exposure.cause().to_string())
                })
                .collect(),
        }
    }

    fn first_cause(&self, object: &ObjectId, at: &[String]) -> Option<String> {
        match self.covers(&AbsenceQuery::Stable(object.clone(), at.to_vec())) {
            Coverage::Disjoint => None,
            Coverage::Exposed(exposures) => Some(exposures[0].cause().to_string()),
        }
    }

    pub fn covers(&self, query: &AbsenceQuery) -> Coverage<'_> {
        let (object, path, slot, any_member) = match query {
            AbsenceQuery::Stable(object, path) => (object, path.as_slice(), false, false),
            AbsenceQuery::SlotNotWritten(object, path) => (object, path.as_slice(), true, false),
            AbsenceQuery::SlotsNotWritten(object) => (object, &[][..], true, true),
        };
        let slot_of = |at: &[String]| -> Vec<String> {
            match (any_member, at.first()) {
                (true, Some(member)) => vec![member.clone()],
                (true, None) => vec![String::new()],
                (false, _) => path.to_vec(),
            }
        };
        let counts = |change: &Change| {
            if !slot {
                return change.path.iter().zip(path).all(|(a, b)| same_key(a, b));
            }
            let path = slot_of(&change.path);
            match change.kind {
                ChangeKind::Rebind => true,
                ChangeKind::Write => prefix_of(&change.path, &path),
                ChangeKind::UnknownKeyWrite | ChangeKind::Escape => {
                    change.path.len() < path.len() && prefix_of(&change.path, &path)
                }
            }
        };
        let changed = self
            .changed
            .get(object)
            .into_iter()
            .flatten()
            .map(|&index| &self.changes[index])
            .filter(|change| counts(change))
            .map(Exposure::Changed);
        let exports = self.exports.get(object);
        let any_slot = if any_member { vec![ANY_MEMBER.to_string()] } else { Vec::new() };
        let opening_path = if any_member { &any_slot[..] } else { path };
        let opened = self
            .closure
            .openings
            .iter()
            .filter(|opening| reaches(&opening.exposure, object, exports, opening_path, slot))
            .map(Exposure::Opened);
        let mut exposed: Vec<Exposure<'_>> = changed.chain(opened).collect();
        exposed.sort_by_key(Exposure::order);
        if exposed.is_empty() { Coverage::Disjoint } else { Coverage::Exposed(exposed) }
    }
}

fn reaches(
    region: &Region,
    object: &ObjectId,
    exports: Option<&BTreeSet<(String, String)>>,
    path: &[String],
    slot: bool,
) -> bool {
    let Some(atoms) = region.as_atoms() else { return true };
    atoms.iter().any(|atom| match atom {
        RegionAtom::Object(target) => target == object,
        RegionAtom::Path(target, at) if slot => target == object && prefix_of(at, path),
        RegionAtom::Path(target, at) => target == object && at.iter().zip(path).all(|(a, b)| same_key(a, b)),
        RegionAtom::ScopeRegion(module) => object.module == *module,
        RegionAtom::ExportsOf(module) => exports.is_some_and(|names| names.iter().any(|(m, _)| m == module)),
        RegionAtom::ExportedAs(name) => exports.is_some_and(|names| names.iter().any(|(_, n)| n == name)),
        RegionAtom::AllExports => exports.is_some(),
    })
}
