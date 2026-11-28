pub const FNV_OFFSET: u64 = 0xcbf29ce484222325;

pub fn fnv1a(hash: u64, input: impl AsRef<[u8]>) -> u64 {
    input.as_ref().iter().fold(hash, |hash, b| (hash ^ *b as u64).wrapping_mul(0x100000001b3))
}

struct Fnv1a(u64);

impl std::io::Write for Fnv1a {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0 = fnv1a(self.0, buf);
        Ok(buf.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

pub fn content_hash_u32(input: &str) -> u32 {
    fnv1a(FNV_OFFSET, input) as u32
}

pub fn content_hash(input: &str) -> String {
    format!("{:08x}", content_hash_u32(input))
}

pub const CLASS_PREFIX: &str = "animus";

pub fn make_class_name(binding: &str, hash_input: &str, prefix: &str) -> String {
    format!("{}-{}-{}", prefix, binding, content_hash(hash_input))
}

pub fn class_name_for(filename: &str, binding: &str, prefix: &str) -> String {
    make_class_name(binding, &format!("{filename}::{binding}"), prefix)
}

pub fn fingerprint(hash: u64) -> String {
    format!("{hash:016x}")
}

pub fn fnv1a_json(hash: u64, value: &impl serde::Serialize) -> u64 {
    let mut sink = Fnv1a(hash);
    serde_json::to_writer(&mut sink, value).expect("JSON values serialize, and hashing cannot fail");
    sink.0
}

pub fn definition_fingerprint(stages: &[crate::facts::StageFacts], parent: Option<&str>) -> String {
    let stages: Vec<_> = stages
        .iter()
        .map(|stage| {
            (
                &stage.method,
                &stage.value,
                &stage.second_value,
                stage.skipped.iter().map(|skip| &skip.property).collect::<Vec<_>>(),
                stage
                    .captured
                    .iter()
                    .map(|c| {
                        let callback = c.callback.as_ref().map(|binding| {
                            (&binding.definition.source, &binding.definition.module_host_bindings)
                        });
                        (&c.key, &c.source, callback)
                    })
                    .collect::<Vec<_>>(),
                &stage.config_identifier,
            )
        })
        .collect();
    fingerprint(fnv1a_json(FNV_OFFSET, &(parent, stages)))
}

pub fn semantic_identity(system: &str, definition: &str) -> String {
    format!("{system}:{definition}")
}

pub fn class_names(definitions: &[(&str, &str)], prefix: &str) -> Vec<String> {
    let mut identities_by_name: rustc_hash::FxHashMap<String, rustc_hash::FxHashSet<&str>> = Default::default();
    for (binding, identity) in definitions {
        identities_by_name.entry(make_class_name(binding, identity, prefix)).or_default().insert(identity);
    }
    definitions
        .iter()
        .map(|(binding, identity)| {
            let name = make_class_name(binding, identity, prefix);
            if identities_by_name[&name].len() > 1 {
                format!("{prefix}-{binding}-{}", fingerprint(fnv1a(FNV_OFFSET, identity)))
            } else {
                name
            }
        })
        .collect()
}

pub fn base36(mut n: u64) -> String {
    let mut digits = Vec::new();
    loop {
        digits.push(char::from_digit((n % 36) as u32, 36).expect("a digit below 36"));
        n /= 36;
        if n == 0 {
            break;
        }
    }
    digits.iter().rev().collect()
}

pub fn short_class_names(definitions: &[(&str, &str)], prefix: &str) -> Vec<String> {
    let hash = |(binding, identity): &(&str, &str)| fnv1a(fnv1a(fnv1a(FNV_OFFSET, binding), "\0"), identity);
    let mut pairs_by_id: rustc_hash::FxHashMap<u32, rustc_hash::FxHashSet<(&str, &str)>> = Default::default();
    for definition in definitions {
        pairs_by_id.entry(hash(definition) as u32).or_default().insert(*definition);
    }
    definitions
        .iter()
        .map(|definition| {
            let hash = hash(definition);
            let id = match pairs_by_id[&(hash as u32)].len() {
                1 => base36(u64::from(hash as u32)),
                _ => base36(hash),
            };
            format!("{prefix}-{id}")
        })
        .collect()
}

pub fn short_utility_name(prefix: &str, custom: bool, hash: u32) -> String {
    let separator = if custom { "__" } else { "_" };
    format!("{prefix}{separator}{}", base36(u64::from(hash)))
}

pub fn class_suffix(class_name: &str) -> &str {
    class_name.rsplit('-').next().unwrap_or(class_name)
}

pub fn name_scope(binding: &str, class_name: &str) -> String {
    format!("{}{}", crate::css::binding_segment(binding), class_suffix(class_name))
}

pub fn name_scopes(definitions: &[(&str, &str)], class_names: &[String]) -> Vec<String> {
    let mut least: rustc_hash::FxHashMap<&str, (&str, &str)> = Default::default();
    for ((binding, identity), class_name) in definitions.iter().zip(class_names) {
        let held = least.entry(identity).or_insert((binding, class_name));
        if *binding < held.0 {
            *held = (binding, class_name);
        }
    }
    definitions
        .iter()
        .map(|(_, identity)| {
            let (binding, class_name) = least[identity];
            name_scope(binding, class_name)
        })
        .collect()
}

pub fn is_installed_file(path: &str, linked_dirs: &[String]) -> bool {
    let within = |dir: &String| {
        path.strip_prefix(dir.trim_end_matches(['/', '\\']))
            .is_some_and(|rest| rest.is_empty() || rest.starts_with(['/', '\\']))
    };
    !linked_dirs.iter().any(within) && path.split(['/', '\\']).any(|segment| segment == "node_modules")
}
