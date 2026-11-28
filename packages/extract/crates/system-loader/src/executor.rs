use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, OnceLock};

use rquickjs::{Context, Ctx, Runtime};

use super::js_quoted;

pub struct Realm {
    context: Context,
    _runtime: Runtime,
    budget: Option<Arc<AtomicU32>>,
}

impl Realm {
    pub fn fresh(poll_budget: Option<u32>) -> Result<Realm, String> {
        let runtime = Runtime::new().map_err(|e| format!("rquickjs Runtime::new failed: {}", e))?;
        let context =
            Context::full(&runtime).map_err(|e| format!("rquickjs Context::full failed: {}", e))?;
        let budget = poll_budget.map(|polls| {
            let budget = Arc::new(AtomicU32::new(polls));
            let left = Arc::clone(&budget);
            runtime.set_interrupt_handler(Some(Box::new(move || match left.load(Ordering::Relaxed) {
                0 => true,
                polls => {
                    left.store(polls - 1, Ordering::Relaxed);
                    false
                }
            })));
            budget
        });
        Ok(Realm { context, _runtime: runtime, budget })
    }

    pub fn with<R>(&self, f: impl FnOnce(Ctx<'_>) -> R) -> R {
        self.context.with(f)
    }

    pub fn exhausted(&self) -> bool {
        self.budget.as_ref().is_some_and(|budget| budget.load(Ordering::Relaxed) == 0)
    }
}

pub const STANDARD_GLOBALS: &[&str] = &[
    "globalThis",
    "Infinity",
    "NaN",
    "undefined",
    "eval",
    "isFinite",
    "isNaN",
    "parseFloat",
    "parseInt",
    "decodeURI",
    "decodeURIComponent",
    "encodeURI",
    "encodeURIComponent",
    "AggregateError",
    "Array",
    "ArrayBuffer",
    "AsyncDisposableStack",
    "BigInt",
    "BigInt64Array",
    "BigUint64Array",
    "Boolean",
    "DataView",
    "Date",
    "DisposableStack",
    "Error",
    "EvalError",
    "FinalizationRegistry",
    "Float16Array",
    "Float32Array",
    "Float64Array",
    "Function",
    "Int8Array",
    "Int16Array",
    "Int32Array",
    "Iterator",
    "Map",
    "Number",
    "Object",
    "Promise",
    "Proxy",
    "RangeError",
    "ReferenceError",
    "RegExp",
    "Set",
    "SharedArrayBuffer",
    "String",
    "SuppressedError",
    "Symbol",
    "SyntaxError",
    "TypeError",
    "Uint8Array",
    "Uint8ClampedArray",
    "Uint16Array",
    "Uint32Array",
    "URIError",
    "WeakMap",
    "WeakRef",
    "WeakSet",
    "Atomics",
    "JSON",
    "Math",
    "Reflect",
    "escape",
    "unescape",
];

const SHARED_HOST_NAMES: &[&str] = &["atob", "btoa"];

fn own_globals(names: &'static [&'static str]) -> Vec<&'static str> {
    let realm = Realm::fresh(None).expect("a pristine realm");
    realm.with(|ctx| {
        names
            .iter()
            .copied()
            .filter(|name| {
                let probe = format!(
                    "Object.prototype.hasOwnProperty.call(globalThis, '{}')",
                    js_quoted(name)
                );
                ctx.eval::<bool, _>(probe.as_bytes())
                    .unwrap_or_else(|e| panic!("probing global {name} failed: {e}"))
            })
            .collect()
    })
}

pub fn standard_globals() -> &'static [&'static str] {
    static SUPPLIED: OnceLock<Vec<&'static str>> = OnceLock::new();
    SUPPLIED.get_or_init(|| own_globals(STANDARD_GLOBALS))
}

pub fn shared_host_globals() -> &'static [&'static str] {
    static SUPPLIED: OnceLock<Vec<&'static str>> = OnceLock::new();
    SUPPLIED.get_or_init(|| own_globals(SHARED_HOST_NAMES))
}
