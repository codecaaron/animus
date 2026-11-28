use std::collections::{BTreeMap, BTreeSet};
use std::rc::Rc;

use rustc_hash::{FxHashMap, FxHashSet};

use crate::analyze_css::{
    declared_export, namespace_path_module, resolve_declaration, resolve_import_source, CssInputs,
};
use crate::facts::{FacadeEntry, FileFacts};
use crate::flow::{AbsenceQuery, ChangeKind, Coverage, FlowBuilder, ObjectId, ReasonId, Region, RegionAtom, ValueEffects};
use animus_system_loader::module_table::{ExportLookup, ImportName, OpeningReason, Request, Terminal};

pub(crate) struct FamilyIndex {
    locals: FxHashMap<(String, String), usize>,
    exports: FxHashMap<(String, String), usize>,
    by_binding: FxHashMap<String, Vec<usize>>,
    by_export: std::cell::OnceCell<FxHashMap<String, Vec<usize>>>,
    members: Vec<Vec<(String, String)>>,
    open: Vec<bool>,
    extras: Vec<Vec<(String, String)>>,
    declarations: Vec<(String, String)>,
    is_kit: Vec<bool>,
}

impl FamilyIndex {
    pub(crate) fn build(
        files: &BTreeMap<String, FileFacts>,
        mut slot_component: impl FnMut(&str, &str) -> String,
    ) -> Self {
        let mut index = Self {
            locals: FxHashMap::default(),
            exports: FxHashMap::default(),
            by_binding: FxHashMap::default(),
            by_export: std::cell::OnceCell::new(),
            members: Vec::new(),
            open: Vec::new(),
            extras: Vec::new(),
            declarations: Vec::new(),
            is_kit: Vec::new(),
        };
        for (file, ff) in files {
            for family in &ff.compose {
                let id = index.members.len();
                let mut members: Vec<(String, String)> =
                    family.slots.iter().map(|(slot, binding)| (slot.clone(), slot_component(file, binding))).collect();
                for (member, binding) in &family.extras {
                    let component = slot_component(file, binding);
                    if component != *binding {
                        members.push((member.clone(), component));
                    }
                }
                index.members.push(members);
                index.open.push(family.open);
                index.extras.push(family.extras.clone());
                index.is_kit.push(false);
                let declared = match (&family.family_binding, family.default_export) {
                    (Some(binding), _) => binding.clone(),
                    (None, true) => "default".to_string(),
                    (None, false) => format!("<family {id}>"),
                };
                index.declarations.push((file.clone(), declared));
                if let Some(binding) = &family.family_binding {
                    index.locals.insert((file.clone(), binding.clone()), id);
                    index.by_binding.entry(binding.clone()).or_default().push(id);
                }
                if family.default_export {
                    index
                        .exports
                        .insert((file.clone(), "default".to_string()), id);
                }
            }
            for family in &ff.kit_families {
                let id = index.members.len();
                let members: Vec<(String, String)> =
                    family.slots.iter().map(|(slot, binding)| (slot.clone(), slot_component(file, binding))).collect();
                index.members.push(members);
                index.open.push(family.open);
                index.extras.push(Vec::new());
                index.is_kit.push(true);
                let declared = match (&family.family_binding, family.default_export) {
                    (Some(binding), _) => binding.clone(),
                    (None, true) => "default".to_string(),
                    (None, false) => format!("<kit-family {id}>"),
                };
                index.declarations.push((file.clone(), declared));
                if let Some(binding) = &family.family_binding {
                    index.locals.insert((file.clone(), binding.clone()), id);
                    index.by_binding.entry(binding.clone()).or_default().push(id);
                }
                if family.default_export {
                    index
                        .exports
                        .insert((file.clone(), "default".to_string()), id);
                }
            }
            for export in &ff.exports {
                let (None, Some(local)) = (&export.source, &export.local) else {
                    continue;
                };
                if let Some(&id) = index.locals.get(&(file.clone(), local.clone())) {
                    index
                        .exports
                        .insert((file.clone(), export.exported.clone()), id);
                }
            }
        }
        index
    }

    pub(crate) fn members_for(
        &self,
        file: &str,
        ff: &FileFacts,
        files: &BTreeMap<String, FileFacts>,
        inputs: &CssInputs,
        links: &crate::link::ProjectLinks,
        ambiguous: &mut FxHashMap<String, Vec<String>>,
    ) -> FxHashMap<String, String> {
        let mut members = FxHashMap::default();
        let mut add_all = |prefix: &str, ids: &[usize]| {
            for &id in ids {
                for (slot, component) in &self.members[id] {
                    let tag = format!("{prefix}.{slot}");
                    if ids.len() > 1 {
                        ambiguous.entry(tag.clone()).or_default().push(component.clone());
                    }
                    members.entry(tag).or_insert_with(|| component.clone());
                }
            }
        };
        for binding in ff
            .compose
            .iter()
            .filter_map(|f| f.family_binding.as_ref())
            .chain(ff.kit_families.iter().filter_map(|f| f.family_binding.as_ref()))
        {
            if let Some(&id) = self.locals.get(&(file.to_string(), binding.clone())) {
                add_all(binding, &[id]);
            }
        }
        for import in &ff.imports {
            let ids = match resolve_import_source(file, &import.source, files, inputs) {
                Some(module) => self.exported(&module, import.imported.clone(), files, links).into_iter().collect(),
                None if import.imported == "default" => self.candidates(&["default", &import.local], files, links),
                None => self.candidates(&[&import.imported], files, links),
            };
            add_all(&import.local, &ids);
        }
        for (namespace, source) in &ff.namespace_imports {
            let Some(module) = resolve_import_source(file, source, files, inputs) else {
                let names: BTreeSet<&String> = self.by_binding.keys().chain(self.exported_names(files, links).keys()).collect();
                for name in names {
                    add_all(&format!("{namespace}.{name}"), &self.candidates(&[name], files, links));
                }
                continue;
            };
            for name in module_export_names(&module, links) {
                if let Some(id) = self.exported(&module, name.clone(), files, links) {
                    add_all(&format!("{namespace}.{name}"), &[id]);
                }
            }
        }
        members
    }

    pub(crate) fn is_kit_family(
        &self,
        file: &str,
        name: &str,
        ff: &FileFacts,
        files: &BTreeMap<String, FileFacts>,
        inputs: &CssInputs,
        links: &crate::link::ProjectLinks,
    ) -> bool {
        if let Some((namespace, member)) = name.split_once('.') {
            if member.contains('.') {
                return false;
            }
            let Some(source) = ff.namespace_imports.get(namespace) else {
                return false;
            };
            let Some(module) = resolve_import_source(file, source, files, inputs) else {
                return false;
            };
            return self
                .exported(&module, member.to_string(), files, links)
                .is_some_and(|id| self.is_kit[id]);
        }
        if let Some(&id) = self.locals.get(&(file.to_string(), name.to_string())) {
            return self.is_kit[id];
        }
        let Some(import) = ff.imports.iter().find(|imp| imp.local == name) else {
            return false;
        };
        let Some(module) = resolve_import_source(file, &import.source, files, inputs) else {
            return false;
        };
        self.exported(&module, import.imported.clone(), files, links)
            .is_some_and(|id| self.is_kit[id])
    }

    fn local_family(&self, module: &str, name: &str) -> Option<usize> {
        self.locals.get(&(module.to_string(), name.to_string())).copied()
    }

    fn exported_family(&self, module: String, name: String) -> Option<usize> {
        self.exports.get(&(module, name)).copied()
    }

    fn declaration(&self, family: usize) -> &(String, String) {
        &self.declarations[family]
    }

    fn extra(&self, family: usize, member: &str) -> Option<&str> {
        self.extras[family].iter().find(|(key, _)| key == member).map(|(_, binding)| binding.as_str())
    }

    fn table(&self, family: usize) -> MemberTable {
        MemberTable {
            members: self.members[family]
                .iter()
                .map(|(slot, component)| (slot.clone(), Member::Stable(component.clone())))
                .collect(),
            open: self.open[family],
        }
    }

    fn candidates(&self, names: &[&str], files: &BTreeMap<String, FileFacts>, links: &crate::link::ProjectLinks) -> Vec<usize> {
        let exported = self.exported_names(files, links);
        let ids: BTreeSet<usize> = names
            .iter()
            .flat_map(|name| self.by_binding.get(*name).into_iter().flatten().chain(exported.get(*name).into_iter().flatten()))
            .copied()
            .collect();
        ids.into_iter().collect()
    }

    fn exported_names(&self, files: &BTreeMap<String, FileFacts>, links: &crate::link::ProjectLinks) -> &FxHashMap<String, Vec<usize>> {
        self.by_export.get_or_init(|| {
            let mut by_export: FxHashMap<String, Vec<usize>> = FxHashMap::default();
            for module in files.keys() {
                for name in module_export_names(module, links) {
                    if let Some(id) = self.exported(module, name.clone(), files, links) {
                        by_export.entry(name).or_default().push(id);
                    }
                }
            }
            by_export
        })
    }

    fn exported(
        &self,
        module: &str,
        name: String,
        files: &BTreeMap<String, FileFacts>,
        links: &crate::link::ProjectLinks,
    ) -> Option<usize> {
        let (declaring, exported, declared) = declared_export(module, name, files, links)?;
        self.exports.get(&(declaring.clone(), exported)).or_else(|| self.locals.get(&(declaring, declared))).copied()
    }
}

#[derive(Default)]
struct Reach {
    objects: Vec<Object>,
    openings: Vec<(ReasonId, Region)>,
}

impl Reach {
    fn of(objects: Vec<Object>) -> Self {
        Self { objects, openings: Vec::new() }
    }

    fn anywhere(reason: ReasonId) -> Self {
        Self { objects: Vec::new(), openings: vec![(reason, Region::of(RegionAtom::AllExports))] }
    }

    fn extend(&mut self, more: Reach) {
        self.objects.extend(more.objects);
        self.openings.extend(more.openings);
    }

    fn record(self, flow: &mut FlowBuilder, families: &FamilyIndex, facades: Vec<Object>, reason: &str) {
        for object in self.objects.into_iter().chain(facades) {
            flow.change(object_id(&object, families), Vec::new(), ChangeKind::Escape, reason.to_string());
        }
        for (why, region) in self.openings {
            flow.open(why, region, reason.to_string());
        }
    }
}

fn object_id(object: &Object, families: &FamilyIndex) -> ObjectId {
    match object {
        Object::Facade(module, binding) | Object::Context(module, binding) => ObjectId::new(module, binding),
        Object::Family(index) => {
            let (module, binding) = families.declaration(*index);
            ObjectId::new(module, binding)
        }
    }
}

enum UnreadNamespace {
    Missing,
    Package(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
enum Object {
    Family(usize),
    Facade(String, String),
    Context(String, String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Member {
    Other,
    Bound { module: String, binding: String },
    Stable(String),
    Unstable(String, String),
}

impl Member {
    fn component(&self) -> Option<&String> {
        match self {
            Self::Other | Self::Bound { .. } => None,
            Self::Stable(component) | Self::Unstable(component, _) => Some(component),
        }
    }
}

fn is_held_wrapper(ff: &FileFacts, binding: &str) -> bool {
    ff.spread_wrappers.get(binding).is_some_and(|wrapper| wrapper.held > 0)
}

#[derive(Default)]
struct MemberTable {
    members: BTreeMap<String, Member>,
    open: bool,
}

pub(crate) struct ObjectMembers<'f> {
    files: &'f BTreeMap<String, FileFacts>,
    inputs: &'f CssInputs,
    links: &'f crate::link::ProjectLinks,
    families: &'f FamilyIndex,
    component: &'f dyn Fn(&str, &str) -> Option<String>,
    evaluated: &'f FxHashSet<String>,
    objects: FxHashMap<(String, String), Option<Object>>,
    tables: FxHashMap<Object, Rc<MemberTable>>,
    building: FxHashSet<Object>,
    changed: Option<ValueEffects>,
    this_free_calls: Option<Rc<FxHashSet<(String, String, String)>>>,
}

impl<'f> ObjectMembers<'f> {
    pub(crate) fn new(
        files: &'f BTreeMap<String, FileFacts>,
        inputs: &'f CssInputs,
        links: &'f crate::link::ProjectLinks,
        families: &'f FamilyIndex,
        component: &'f dyn Fn(&str, &str) -> Option<String>,
        evaluated: &'f FxHashSet<String>,
    ) -> Self {
        Self {
            files,
            inputs,
            links,
            families,
            component,
            evaluated,
            objects: FxHashMap::default(),
            tables: FxHashMap::default(),
            building: FxHashSet::default(),
            changed: None,
            this_free_calls: None,
        }
    }

    pub(crate) fn member(&mut self, file: &str, tag: &str) -> Option<Member> {
        let (path, slot) = tag.rsplit_once('.')?;
        let object = self.object_at(file, path)?;
        self.table(&object).members.get(slot).cloned()
    }

    pub(crate) fn of_tag(&mut self, file: &str, tag: &str, member: bool) -> Option<Member> {
        if member { self.member(file, tag) } else { self.root(file, tag) }
    }

    pub(crate) fn root(&mut self, file: &str, tag: &str) -> Option<Member> {
        let Object::Facade(module, binding) = self.object_at(file, tag)? else { return None };
        let target = self.files.get(&module)?.assigned_targets.get(&binding)?.clone();
        match target.contains('.') {
            true => self.member(&module, &target),
            false => (self.component)(&module, &target).map(Member::Stable),
        }
    }

    fn facades_on(&self, module: &str, ff: &FileFacts, name: &str) -> Vec<Object> {
        let (root, rest) = name.split_once('.').map_or((name, None), |(root, rest)| (root, Some(rest)));
        let declared = match ff.import_of(root) {
            Some(import) => resolve_import_source(module, &import.source, self.files, self.inputs)
                .and_then(|source| declared_export(&source, import.imported.clone(), self.files, self.links))
                .map(|(declaring, _, binding)| (declaring, binding)),
            None => Some((module.to_string(), root.to_string())),
        };
        let Some((declaring, binding)) = declared else { return Vec::new() };
        let target = match rest {
            Some(rest) => format!("{binding}.{rest}"),
            None => binding,
        };
        self.files.get(&declaring).map_or_else(Vec::new, |declared| {
            declared
                .assigned_targets
                .iter()
                .filter(|(_, other)| **other == target)
                .map(|(facade, _)| Object::Facade(declaring.clone(), facade.clone()))
                .collect()
        })
    }

    pub(crate) fn held_wrapper(&mut self, file: &str, tag: &str) -> Option<(String, String)> {
        let (module, wrapper, None) = self.member_entry(file, tag)? else { return None };
        is_held_wrapper(self.files.get(&module)?, &wrapper).then_some((module, wrapper))
    }

    fn member_read(&self, object: &Object, key: &str) -> Option<(String, String, Option<String>)> {
        let Object::Facade(module, binding) = object else { return None };
        let last = self.files.get(module)?.facades.get(binding)?.iter().rev().find(|entry| match entry {
            FacadeEntry::Member { key: set, .. }
            | FacadeEntry::Other(set)
            | FacadeEntry::Written { key: set, .. }
            | FacadeEntry::Code(Some(set)) => set == key,
            FacadeEntry::Copy(_) | FacadeEntry::Unknown | FacadeEntry::Code(None) => true,
        })?;
        match last {
            FacadeEntry::Member { binding, member, .. } => Some((module.clone(), binding.clone(), member.clone())),
            _ => None,
        }
    }

    fn member_binding(&self, object: &Object, key: &str) -> Option<(String, String)> {
        match self.member_read(object, key)? {
            (module, binding, None) => Some((module, binding)),
            _ => None,
        }
    }

    fn holds(&self, object: &Object, key: &str) -> Option<(String, String)> {
        let (module, wrapper) = self.member_binding(object, key)?;
        let held = is_held_wrapper(self.files.get(&module)?, &wrapper);
        held.then_some((module, wrapper))
    }

    pub(crate) fn ordinary_member(&mut self, file: &str, tag: &str) -> Option<(String, String)> {
        let (module, binding) = match self.member_entry(file, tag) {
            Some((module, binding, None)) => (module, binding),
            Some(_) => return None,
            None => {
                let (path, key) = tag.rsplit_once('.')?;
                let family = self.object_at(file, path)?;
                let Object::Family(id) = family else { return None };
                if self.table(&family).open || self.instability(&family).is_some() {
                    return None;
                }
                let binding = self.families.extra(id, key)?;
                (self.families.declaration(id).0.clone(), binding.to_string())
            }
        };
        let ff = self.files.get(&module)?;
        let (declaring, declared, _) = resolve_declaration(&module, ff, &binding, self.files, self.inputs, self.links)?;
        crate::analyze_css::ordinary_declaration(&declaring, &declared, self.files, self.inputs, self.links)
    }

    fn wrappers_of(&self, object: &Object) -> Vec<(String, String)> {
        let Object::Facade(module, binding) = object else { return Vec::new() };
        let Some(ff) = self.files.get(module) else { return Vec::new() };
        let held = |entry: &FacadeEntry| match entry {
            FacadeEntry::Member { binding: wrapper, member: None, .. }
                if is_held_wrapper(ff, wrapper) =>
            {
                Some((module.clone(), wrapper.clone()))
            }
            _ => None,
        };
        ff.facades.get(binding).into_iter().flatten().filter_map(held).collect()
    }

    pub(crate) fn escaped_wrappers(&mut self, file: &str, name: &str) -> Vec<(String, String)> {
        if let Some(object) = self.object_at(file, name) {
            return self.wrappers_of(&object);
        }
        let Some((path, key)) = name.rsplit_once('.') else { return Vec::new() };
        self.object_at(file, path).and_then(|object| self.holds(&object, key)).into_iter().collect()
    }

    pub(crate) fn facade_at(&mut self, file: &str, name: &str) -> Option<(String, String)> {
        match self.object_at(file, name)? {
            Object::Facade(module, binding) => Some((module, binding)),
            Object::Family(_) | Object::Context(..) => None,
        }
    }

    pub(crate) fn facade_stable(&mut self, module: &str, binding: &str) -> bool {
        let object = Object::Facade(module.to_string(), binding.to_string());
        !self.table(&object).open && self.instability(&object).is_none()
    }

    pub(crate) fn unproven_wrappers(&mut self) -> Vec<(String, String)> {
        let files = self.files;
        let mut found = Vec::new();
        for (module, ff) in files {
            for (binding, entries) in &ff.facades {
                let object = Object::Facade(module.clone(), binding.clone());
                let wrappers = self.wrappers_of(&object);
                if !wrappers.is_empty() && (self.table(&object).open || self.instability(&object).is_some()) {
                    found.extend(wrappers);
                }
                for entry in entries {
                    if let FacadeEntry::Copy(name) = entry {
                        if let Some(source) = self.local_object(module, name) {
                            found.extend(self.wrappers_of(&source));
                        }
                    }
                }
            }
        }
        found
    }

    pub(crate) fn member_entry(&mut self, file: &str, tag: &str) -> Option<(String, String, Option<String>)> {
        let (path, key) = tag.rsplit_once('.')?;
        let object = self.object_at(file, path)?;
        let entry = self.member_read(&object, key)?;
        if self.table(&object).open || self.instability(&object).is_some() {
            return None;
        }
        Some(entry)
    }

    pub(crate) fn escaped_components(&mut self, file: &str, name: &str) -> Vec<String> {
        let mut prefix = name;
        let mut rest = Vec::new();
        let mut object = loop {
            if let Some(object) = self.object_at(file, prefix) {
                break object;
            }
            let Some((shorter, segment)) = prefix.rsplit_once('.') else { return Vec::new() };
            rest.push(segment);
            prefix = shorter;
        };
        while let Some(segment) = rest.pop() {
            match self.table(&object).members.get(segment) {
                Some(Member::Bound { module, binding }) => match self.local_object(module, binding) {
                    Some(inner) => object = inner,
                    None => return Vec::new(),
                },
                Some(member) if rest.is_empty() => return member.component().cloned().into_iter().collect(),
                _ => return Vec::new(),
            }
        }
        self.held_components(object)
    }

    fn held_components(&mut self, object: Object) -> Vec<String> {
        let mut held = Vec::new();
        let mut seen = FxHashSet::default();
        let mut pending = vec![object];
        while let Some(object) = pending.pop() {
            if !seen.insert(object.clone()) {
                continue;
            }
            for member in self.table(&object).members.values() {
                match member {
                    Member::Stable(component) | Member::Unstable(component, _) => held.push(component.clone()),
                    Member::Bound { module, binding } => pending.extend(self.local_object(module, binding)),
                    Member::Other => {}
                }
            }
        }
        held
    }

    pub(crate) fn facade_proven(&mut self, module: &str, holder: &str) -> bool {
        let files = self.files;
        let Some(entries) = files.get(module).and_then(|ff| ff.facades.get(holder)) else { return false };
        let plain = entries.iter().all(|entry| matches!(entry, FacadeEntry::Member { .. } | FacadeEntry::Copy(_)));
        if !plain || !self.facade_stable(module, holder) {
            return false;
        }
        let reads = crate::facts::FollowedReads::of(entries);
        let own = Object::Facade(module.to_string(), holder.to_string());
        let members = reads.members.values().filter_map(|(source, member)| Some((source, Some(member.as_deref()?))));
        let copies = reads.copies.iter().map(|copied| (copied, None));
        members.chain(copies).all(|(source, member)| self.proven_read(module, &own, source, member))
    }

    fn proven_read(&mut self, module: &str, own: &Object, source: &str, member: Option<&str>) -> bool {
        let Some(object) = self.local_object(module, source) else { return false };
        if object == *own || matches!(object, Object::Context(..)) {
            return false;
        }
        let table = self.table(&object);
        let extracted = |held: &Member| held.component().is_some_and(|component| self.evaluated.contains(component));
        !table.open
            && match member {
                Some(member) => table.members.get(member).is_some_and(extracted),
                None => table.members.values().all(extracted),
            }
    }

    pub(crate) fn family_slots(&mut self, file: &str, name: &str) -> Vec<String> {
        match self.object_at(file, name) {
            Some(family @ Object::Family(_)) => {
                self.table(&family).members.values().filter_map(Member::component).cloned().collect()
            }
            _ => Vec::new(),
        }
    }

    fn object_at(&mut self, file: &str, path: &str) -> Option<Object> {
        let files = self.files;
        match path.rsplit_once('.') {
            Some((namespace, name)) => {
                let module = namespace_path_module(file, files.get(file)?, namespace, files, self.inputs, self.links)?;
                self.exported_object(&module, name)
            }
            None => self.local_object(file, path),
        }
    }

    fn local_object(&mut self, module: &str, name: &str) -> Option<Object> {
        let key = (module.to_string(), name.to_string());
        if let Some(found) = self.objects.get(&key) {
            return found.clone();
        }
        self.objects.insert(key.clone(), None);
        let found = self.resolve_local(module, name);
        self.objects.insert(key, found.clone());
        found
    }

    fn resolve_local(&mut self, module: &str, name: &str) -> Option<Object> {
        let files = self.files;
        let ff = files.get(module)?;
        if let Some(id) = self.families.local_family(module, name) {
            return Some(Object::Family(id));
        }
        if ff.facades.contains_key(name) {
            return Some(Object::Facade(module.to_string(), name.to_string()));
        }
        if ff.context_consts.contains(name) {
            return Some(Object::Context(module.to_string(), name.to_string()));
        }
        if let Some(target) = ff.aliases.get(name) {
            return self.local_object(module, target);
        }
        let import = ff.import_of(name)?;
        let source = resolve_import_source(module, &import.source, files, self.inputs)?;
        self.exported_object(&source, &import.imported)
    }

    fn exported_object(&mut self, module: &str, name: &str) -> Option<Object> {
        let (declaring, exported, declared) =
            declared_export(module, name.to_string(), self.files, self.links)?;
        if let Some(id) = self.families.exported_family(declaring.clone(), exported) {
            return Some(Object::Family(id));
        }
        self.local_object(&declaring, &declared)
    }

    fn table(&mut self, object: &Object) -> Rc<MemberTable> {
        if let Some(table) = self.tables.get(object) {
            return Rc::clone(table);
        }
        let mut table = match object {
            Object::Family(id) => self.families.table(*id),
            Object::Facade(module, binding) => {
                self.building.insert(object.clone());
                let table = self.build(module, binding);
                self.building.remove(object);
                table
            }
            Object::Context(..) => MemberTable { open: true, ..MemberTable::default() },
        };
        if let Some(reason) = self.instability(object) {
            table.open = true;
            for member in table.members.values_mut() {
                if let Member::Stable(component) = member {
                    *member = Member::Unstable(std::mem::take(component), reason.clone());
                }
            }
        }
        let table = Rc::new(table);
        self.tables.insert(object.clone(), Rc::clone(&table));
        table
    }

    fn build(&mut self, module: &str, binding: &str) -> MemberTable {
        let files = self.files;
        let mut table = MemberTable::default();
        let Some(entries) = files.get(module).and_then(|ff| ff.facades.get(binding)) else {
            return table;
        };
        for entry in entries {
            match entry {
                FacadeEntry::Copy(name) => match self.local_object(module, name) {
                    Some(source) if !self.building.contains(&source) => {
                        let source = self.table(&source);
                        if source.open {
                            table = MemberTable { open: true, ..MemberTable::default() };
                        }
                        table.members.extend(source.members.iter().map(|(k, v)| (k.clone(), v.clone())));
                    }
                    _ => table = MemberTable { open: true, ..MemberTable::default() },
                },
                FacadeEntry::Member { key, binding, member } => {
                    let value = match member {
                        Some(member) => match self.local_object(module, binding) {
                            Some(source) if !self.building.contains(&source) => {
                                self.table(&source).members.get(member).cloned()
                            }
                            _ => None,
                        },
                        None => Some((self.component)(module, binding).map_or_else(
                            || Member::Bound { module: module.to_string(), binding: binding.clone() },
                            Member::Stable,
                        )),
                    };
                    table.members.insert(key.clone(), value.unwrap_or(Member::Other));
                }
                FacadeEntry::Other(key) => {
                    let held = format!("{binding}.{key}");
                    let value = if files.get(module).is_some_and(|ff| ff.props_forwarding.contains_key(&held)) {
                        Member::Bound { module: module.to_string(), binding: held }
                    } else {
                        Member::Other
                    };
                    table.members.insert(key.clone(), value);
                }
                FacadeEntry::Code(Some(key)) => {
                    table.members.insert(key.clone(), Member::Other);
                }
                FacadeEntry::Written { key, line } => {
                    let written = match table.members.get(key).and_then(Member::component) {
                        Some(component) => Member::Unstable(
                            component.clone(),
                            format!("{binding} has its member {key} assigned in {module} on line {line}"),
                        ),
                        None => Member::Other,
                    };
                    table.members.insert(key.clone(), written);
                }
                FacadeEntry::Unknown | FacadeEntry::Code(None) => {
                    table = MemberTable { open: true, ..MemberTable::default() };
                }
            }
        }
        table
    }

    pub(crate) fn this_free_calls(&mut self) -> Rc<FxHashSet<(String, String, String)>> {
        if let Some(calls) = &self.this_free_calls {
            return Rc::clone(calls);
        }
        let mut calls = FxHashSet::default();
        for (module, ff) in self.files {
            for (binding, made) in &ff.method_calls {
                let Some(Object::Family(id)) = self.local_object(module, binding) else { continue };
                for call in made {
                    if self.families.extra(id, &call.member).is_some() {
                        calls.insert((module.clone(), binding.clone(), call.member.clone()));
                    }
                }
            }
        }
        let calls = Rc::new(calls);
        self.this_free_calls = Some(Rc::clone(&calls));
        calls
    }

    pub(crate) fn changes(&mut self) -> &ValueEffects {
        if self.changed.is_none() {
            let changed = self.changed();
            self.changed = Some(changed);
        }
        self.changed.as_ref().expect("closed above")
    }

    fn instability(&mut self, object: &Object) -> Option<String> {
        let query = AbsenceQuery::SlotsNotWritten(object_id(object, self.families));
        if let Coverage::Exposed(exposures) = self.changes().covers(&query) {
            return Some(exposures[0].cause().to_string());
        }
        let Object::Facade(module, binding) = object else { return None };
        let ff = &self.files[module];
        if let Some(target) = ff.assigned_targets.get(binding) {
            let root = target.split('.').next().unwrap_or(target);
            if ff.imports.iter().any(|import| import.local == root) || ff.namespace_imports.contains_key(root) {
                return Some(format!(
                    "{binding} in {module} is built onto {target}, which the module imports, so another module may change it"
                ));
            }
            if ff.assigned_targets.values().filter(|other| *other == target).count() > 1 {
                return Some(format!("{target} in {module} is the target of more than one Object.assign()"));
            }
        }
        let code = ff.facades[binding].iter().any(|entry| matches!(entry, FacadeEntry::Code(_)));
        code.then(|| {
            format!("{binding} in {module} has a method or accessor, which runs with the object as `this`")
        })
    }

    fn changed(&mut self) -> ValueEffects {
        let files = self.files;
        let inputs = self.inputs;
        let mut flow = FlowBuilder::new();
        crate::analyze_css::note_build_chunks(files, inputs);
        let modules: Vec<String> = files.keys().cloned().collect();
        for module in &modules {
            let mut names = module_export_names(module, self.links);
            names.insert("default".to_string());
            for name in &names {
                if let Some(object) = self.exported_object(module, name) {
                    flow.export(object_id(&object, self.families), module, name);
                }
            }
        }
        let mut by_name: Option<FxHashMap<String, Vec<Object>>> = None;
        let config_files = crate::analyze_css::config_files(files, inputs);
        let this_free = self.this_free_calls();
        for (module, ff) in files.iter().filter(|(module, _)| !config_files.contains(*module)) {
            let settled = |binding: &str, member: &str| this_free.contains(&(module.clone(), binding.to_string(), member.to_string()));
            for (name, used) in ff.changing_uses(module, self.evaluated, &settled) {
                let reason = used.said(name, module);
                let reach: Reach = match name.split_once('.') {
                    Some((namespace, member)) => match self.unread_namespace(module, ff, namespace) {
                        Some(UnreadNamespace::Missing) => Reach::anywhere(ReasonId::UnresolvedSpecifier),
                        Some(UnreadNamespace::Package(_)) => Reach::default(),
                        None => match ff
                            .namespace_imports
                            .get(namespace)
                            .and_then(|spec| resolve_import_source(module, spec, files, inputs))
                        {
                            Some(target) => match self.exported_object(&target, member) {
                                Some(object) => Reach::of(vec![object]),
                                None => self.opened_export(&target, member),
                            },
                            None => Reach::default(),
                        },
                    },
                    None => match ff.namespace_imports.get(name) {
                        Some(spec) => match self.unread_namespace(module, ff, name) {
                            Some(UnreadNamespace::Package(_)) => Reach::default(),
                            Some(UnreadNamespace::Missing) => Reach::anywhere(ReasonId::UnresolvedSpecifier),
                            None => resolve_import_source(module, spec, files, inputs)
                                .map(|target| self.namespace_reach(&target))
                                .unwrap_or_default(),
                        },
                        None => match self.unresolved_import(module, ff, name) {
                            Some(imported) => Reach::of(
                                by_name
                                    .get_or_insert_with(|| self.objects_by_name())
                                    .get(imported)
                                    .cloned()
                                    .unwrap_or_default(),
                            ),
                            None => match self.local_object(module, name) {
                                Some(object) => Reach::of(vec![object]),
                                None => self.opened_import(module, ff, name),
                            },
                        },
                    },
                };
                let facades = self.facades_on(module, ff, name);
                reach.record(&mut flow, self.families, facades, &reason);
            }
            for (namespace, (subject, used)) in &ff.written_namespaces {
                let Some(UnreadNamespace::Package(identity)) = self.unread_namespace(module, ff, namespace) else {
                    continue;
                };
                let reason = used.said(subject, module);
                if let Some(unread) = crate::link::unread_package(&identity, files, inputs) {
                    let opening =
                        |opened| crate::link::UnreadOpening::namespace_write(module, used.line, namespace, &identity, opened);
                    crate::link::open_unread(&mut flow, unread, &reason, inputs, opening, &mut |flow, target, reason| {
                        self.namespace_reach(target).record(flow, self.families, Vec::new(), reason)
                    });
                }
            }
            crate::link::record_module_openings(module, ff, files, inputs, &mut flow, &mut |flow, target, reason| {
                self.namespace_reach(target).record(flow, self.families, Vec::new(), reason)
            });
        }
        flow.close()
    }

    fn namespace_reach(&mut self, module: &str) -> Reach {
        let mut reach = Reach::default();
        let Some(index) = self.links.module(module) else { return reach };
        reach.openings.push((ReasonId::OpaqueEffect, Region::of(RegionAtom::ExportsOf(module.to_string()))));
        let names = self.links.exported_names(index);
        for name in &names.names {
            reach.extend(self.opened_export(module, name));
        }
        if !names.complete() {
            reach.openings.push((ReasonId::OpaqueStar, Region::of(RegionAtom::AllExports)));
        }
        reach
    }

    fn opened_import(&mut self, module: &str, ff: &FileFacts, local: &str) -> Reach {
        let Some(import) = ff.import_of(local) else { return Reach::default() };
        let Some(source) = resolve_import_source(module, &import.source, self.files, self.inputs) else {
            return Reach::default();
        };
        self.opened_export(&source, &import.imported)
    }

    fn opened_export(&mut self, module: &str, name: &str) -> Reach {
        let mut reach = Reach::default();
        let Some(ExportLookup::Incomplete { known, openings }) = self.links.resolve_export(module, name) else {
            return reach;
        };
        for terminal in known {
            if let Terminal::Local { module: declaring, binding } = terminal {
                let (path, local) = crate::analyze_css::binding_name(self.links, self.files, declaring, binding);
                reach.objects.extend(self.local_object(&path, &local));
            }
        }
        for opening in openings {
            let reason = match opening.reason {
                OpeningReason::OutsideStar(_) => ReasonId::OpaqueStar,
                OpeningReason::UnresolvedRequest(_) => ReasonId::UnresolvedSpecifier,
            };
            reach.openings.push((reason, Region::of(RegionAtom::AllExports)));
        }
        reach
    }

    fn unread_namespace(&self, module: &str, ff: &FileFacts, local: &str) -> Option<UnreadNamespace> {
        let (index, binding) = (self.links.module(module)?, ff.bindings.module_binding(local)?);
        let record = self.links.record(index);
        let import = record
            .imports
            .iter()
            .find(|import| import.local == binding && import.name == ImportName::Namespace)?;
        match &record.requests[import.request] {
            Request::Unresolved(_) => Some(UnreadNamespace::Missing),
            Request::Outside(identity) if crate::link::is_node_builtin(identity) => None,
            Request::Outside(identity) => Some(UnreadNamespace::Package(identity.clone())),
            Request::Module(_) => None,
        }
    }

    fn unresolved_import<'n>(&self, module: &str, ff: &'n FileFacts, local: &str) -> Option<&'n str> {
        let import = ff.import_of(local)?;
        if resolve_import_source(module, &import.source, self.files, self.inputs).is_some() {
            return None;
        }
        Some(if import.imported == "default" { &import.local } else { &import.imported })
    }

    fn objects_by_name(&mut self) -> FxHashMap<String, Vec<Object>> {
        let files = self.files;
        let mut by_name: FxHashMap<String, Vec<Object>> = FxHashMap::default();
        for (module, ff) in files {
            let declared = ff
                .facades
                .keys()
                .chain(ff.aliases.keys())
                .chain(ff.compose.iter().filter_map(|family| family.family_binding.as_ref()))
                .chain(ff.kit_families.iter().filter_map(|family| family.family_binding.as_ref()));
            let exported = ff.exports.iter().filter(|export| export.source.is_none()).map(|export| &export.exported);
            for name in declared.chain(exported) {
                if let Some(object) = self.exported_object(module, name).or_else(|| self.local_object(module, name)) {
                    let objects = by_name.entry(name.clone()).or_default();
                    if !objects.contains(&object) {
                        objects.push(object);
                    }
                }
            }
        }
        by_name
    }
}

pub(crate) fn namespace_export(
    module: String,
    name: String,
    files: &BTreeMap<String, FileFacts>,
    inputs: &CssInputs,
    links: &crate::link::ProjectLinks,
) -> Option<String> {
    match links.resolve_export(&module, &name)? {
        ExportLookup::Resolved(Terminal::Namespace(target)) => Some(links.path(target).to_string()),
        ExportLookup::Resolved(Terminal::Local { module: declaring, binding }) => {
            let (path, held) = crate::analyze_css::binding_name(links, files, declaring, binding);
            held_namespace(&path, files.get(&path)?, &held, files, inputs)
        }
        _ => None,
    }
}

pub(crate) fn held_namespace(
    file: &str,
    ff: &FileFacts,
    binding: &str,
    files: &BTreeMap<String, FileFacts>,
    inputs: &CssInputs,
) -> Option<String> {
    resolve_import_source(file, ff.namespace_imports.get(binding)?, files, inputs)
}

pub(crate) fn local_namespace(
    file: &str,
    ff: &FileFacts,
    local: &str,
    files: &BTreeMap<String, FileFacts>,
    inputs: &CssInputs,
    links: &crate::link::ProjectLinks,
) -> Option<String> {
    let mut local = local;
    let mut seen = BTreeSet::new();
    while let Some(target) = ff.aliases.get(local) {
        if !seen.insert(local) {
            return None;
        }
        local = target;
    }
    if ff.namespace_imports.contains_key(local) {
        return held_namespace(file, ff, local, files, inputs);
    }
    let import = ff.import_of(local)?;
    imported_namespace(file, import, files, inputs, links)
}

pub(crate) fn imported_namespace(
    file: &str,
    import: &crate::usage_facts::ImportFact,
    files: &BTreeMap<String, FileFacts>,
    inputs: &CssInputs,
    links: &crate::link::ProjectLinks,
) -> Option<String> {
    let module = resolve_import_source(file, &import.source, files, inputs)?;
    namespace_export(module, import.imported.clone(), files, inputs, links)
}

pub(crate) fn module_export_names(module: &str, links: &crate::link::ProjectLinks) -> BTreeSet<String> {
    links.module(module).map_or_else(BTreeSet::new, |index| links.exported_names(index).names.into_iter().collect())
}
