use std::cell::RefCell;
use std::fmt;
use std::sync::{Arc, Mutex, OnceLock};

use animus_system_loader::executor::Realm;
use rquickjs::{qjs, Ctx, FromJs, Function};
use rustc_hash::FxHashMap;
use serde_json::Value;

const INVALID_RESULT_PREFIX: &str = "animus-invalid-transform-result:";

const INVALID_RESULT_SHAPES: &[&str] = &[
    "object",
    "array",
    "null",
    "boolean",
    "undefined",
    "function",
    "symbol",
    "bigint",
    "non-finite-number",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EvalError {
    InvalidResultShape { shape: String },
    Throw { message: String },
    Unevaluable,
    UnsealedBinding { key: String },
}

impl std::error::Error for EvalError {}

impl fmt::Display for EvalError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            EvalError::InvalidResultShape { shape } => {
                write!(f, "invalid transform result shape: {}", shape)
            }
            EvalError::Throw { message } => write!(f, "{}", message),
            EvalError::Unevaluable => write!(f, "transform cannot be evaluated during extraction"),
            EvalError::UnsealedBinding { key } => write!(f, "no definition is sealed for '{key}'"),
        }
    }
}

#[derive(Default)]
pub struct TransformEvaluator {
    registry: RefCell<FxHashMap<String, Definition>>,
    runtime_only: FxHashMap<String, String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Admission<'r> {
    Admitted,
    RuntimeOnly(&'r str),
    Unsealed,
}

#[derive(Default)]
pub struct TransformAdmission {
    evaluator: TransformEvaluator,
}

impl TransformAdmission {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn admit_configured(&mut self, key: &str, source: &str) -> Result<(), String> {
        self.evaluator.register(key, source)
    }

    pub fn admit_callback(&mut self, key: &str, source: Option<&str>) {
        if self.evaluator.admission(key) != Admission::Unsealed {
            return;
        }
        let refused = match source {
            Some(source) => self.evaluator.register(key, source).err(),
            None => Some("its source cannot be read in isolation".to_string()),
        };
        if let Some(reason) = refused {
            self.evaluator.keep_at_runtime(key, reason);
        }
    }

    pub fn seal(self) -> TransformEvaluator {
        self.evaluator
    }
}

struct Definition {
    source: String,
    results: RefCell<FxHashMap<String, Result<Scalar, EvalError>>>,
}

const BUDGET: u32 = 100;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Scalar {
    pub css: String,
    pub numeric: bool,
}

fn harness_source() -> &'static str {
    static SOURCE: OnceLock<String> = OnceLock::new();
    SOURCE.get_or_init(|| format!(
        "(() => {{\n\
           const isArray = Array.isArray;\n\
           return (fn, value) => {{\n\
             const r = fn(value);\n\
             if (typeof r === 'string') return r;\n\
             // Finite check without a global: NaN fails self-equality and\n\
             // `1/0` yields Infinity.\n\
             if (typeof r === 'number' && r === r && r !== 1/0 && r !== -1/0) return ['' + r];\n\
             const d = r === null ? 'null'\n\
               : typeof r === 'number' ? 'non-finite-number'\n\
               : (typeof r === 'object' && isArray(r)) ? 'array'\n\
               : typeof r;\n\
             // Thrown as a bare string; classify_eval_error recovers\n\
             // non-Error throws by coercion.\n\
             throw '{INVALID_RESULT_PREFIX}' + d;\n\
           }};\n\
         }})()"
    ))
}

impl TransformEvaluator {
    pub fn new() -> Self {
        Self::default()
    }

    fn register(&self, key: &str, source: &str) -> Result<(), String> {
        Realm::fresh(None).expect("failed to create an evaluator realm").with(|ctx| {
            let callable = ctx
                .eval::<rquickjs::Value, _>(isolated_script(source).as_bytes())
                .map_err(|e| format!("failed to register transform '{}': {}", key, e))?;
            if !callable.is_function() {
                return Err(format!("failed to register transform '{}': source is not a function", key));
            }
            Ok(())
        })?;
        self.registry
            .borrow_mut()
            .insert(key.to_string(), Definition { source: source.to_string(), results: RefCell::default() });
        Ok(())
    }

    fn keep_at_runtime(&mut self, key: &str, reason: String) {
        self.runtime_only.insert(key.to_string(), reason);
    }

    pub fn is_admitted(&self, key: &str) -> bool {
        self.registry.borrow().contains_key(key)
    }

    pub fn admission(&self, key: &str) -> Admission<'_> {
        if self.is_admitted(key) {
            return Admission::Admitted;
        }
        match self.runtime_only.get(key) {
            Some(reason) => Admission::RuntimeOnly(reason),
            None => Admission::Unsealed,
        }
    }

    pub fn evaluate(&self, key: &str, name: &str, value: &Value) -> Result<String, EvalError> {
        self.evaluate_callback(key, name, value).map(|scalar| scalar.css)
    }

    pub fn evaluate_callback(&self, key: &str, name: &str, value: &Value) -> Result<Scalar, EvalError> {
        let js_arg = argument(name, value)?;
        let registry = self.registry.borrow();
        let Some(Definition { source, results }) = registry.get(key) else {
            return Err(unbound(name));
        };
        if let Some(result) = results.borrow().get(&js_arg) {
            return result.clone();
        }
        let result = evaluated(source, name, &js_arg);
        results.borrow_mut().insert(js_arg, result.clone());
        result
    }
}

fn evaluated(source: &str, name: &str, js_arg: &str) -> Result<Scalar, EvalError> {
    type ByCall = FxHashMap<(String, String), Result<Scalar, EvalError>>;
    static RESULTS: OnceLock<Mutex<Budgeted<ByCall>>> = OnceLock::new();
    let cache = RESULTS.get_or_init(|| Mutex::new(Budgeted::new(RESULTS_BUDGET)));
    let call = (name.to_string(), js_arg.to_string());
    let kept = cache.lock().expect("transform results lock").kept(source).and_then(|calls| calls.get(&call).cloned());
    if let Some(result) = kept {
        return result;
    }
    let result = evaluate_in_fresh_realm(source, name, js_arg);
    let value = match &result {
        Ok(scalar) => scalar.css.len(),
        Err(error) => format!("{error:?}").len(),
    };
    let bytes = ENTRY_OVERHEAD + name.len() + js_arg.len() + value;
    cache.lock().expect("transform results lock").keep(source, bytes, |calls| {
        calls.insert(call, result.clone());
    });
    result
}

const RESULTS_BUDGET: usize = 16 << 20;
const COMPILED_BUDGET: usize = 8 << 20;
const ENTRY_OVERHEAD: usize = 64;

struct Budgeted<V> {
    budget: usize,
    bytes: usize,
    entries: FxHashMap<String, V>,
}

impl<V: Default> Budgeted<V> {
    fn new(budget: usize) -> Self {
        Self { budget, bytes: 0, entries: FxHashMap::default() }
    }

    fn kept(&self, source: &str) -> Option<&V> {
        self.entries.get(source)
    }

    fn keep(&mut self, source: &str, bytes: usize, write: impl FnOnce(&mut V)) {
        let cost = bytes + if self.entries.contains_key(source) { 0 } else { ENTRY_OVERHEAD + source.len() };
        if cost > self.budget / 4 {
            return;
        }
        if self.bytes + cost > self.budget {
            self.entries.clear();
            self.bytes = 0;
            return self.keep(source, bytes, write);
        }
        self.bytes += cost;
        write(self.entries.entry(source.to_string()).or_default());
    }
}

fn evaluate_in_fresh_realm(source: &str, name: &str, js_arg: &str) -> Result<Scalar, EvalError> {
    let realm = Realm::fresh(Some(BUDGET)).expect("failed to create an evaluator realm");
    let mut touched_host = false;
    let outcome = realm.with(|ctx| {
        let fail = |e: rquickjs::Error| classify_eval_error(&ctx, name, &e);
        static HARNESS: OnceLock<Bytecode> = OnceLock::new();
        static GUARD: OnceLock<Bytecode> = OnceLock::new();
        let harness: Function =
            eval_compiled(&ctx, harness_source(), pinned(&HARNESS, harness_source())).map_err(fail)?;
        let touched: Function = eval_compiled(&ctx, HOST_GUARD, pinned(&GUARD, HOST_GUARD)).map_err(fail)?;
        let script = isolated_script(source);
        let callable: Function = eval_compiled(&ctx, &script, compiled(&script)).map_err(fail)?;
        let argument: rquickjs::Value = ctx.eval(format!("({js_arg})").as_bytes()).map_err(fail)?;
        let result = harness.call::<_, rquickjs::Value>((callable, argument)).map_err(fail);
        touched_host = touched.call(()).unwrap_or(true);
        let result = result?;
        let scalar = match result.as_array() {
            Some(number) => number.get(0).map(|css| Scalar { css, numeric: true }),
            None => result.get().map(|css| Scalar { css, numeric: false }),
        };
        scalar.map_err(fail)
    });
    match outcome {
        _ if touched_host => Err(EvalError::Unevaluable),
        Err(_) if realm.exhausted() => Err(EvalError::Unevaluable),
        outcome => outcome,
    }
}

type Bytecode = Option<Arc<[u8]>>;

fn compiled(script: &str) -> Bytecode {
    static COMPILED: OnceLock<Mutex<Budgeted<Bytecode>>> = OnceLock::new();
    let cache = COMPILED.get_or_init(|| Mutex::new(Budgeted::new(COMPILED_BUDGET)));
    if let Some(bytecode) = cache.lock().expect("bytecode cache lock").kept(script) {
        return bytecode.clone();
    }
    let bytecode = compile(script);
    let bytes = bytecode.as_ref().map_or(0, |bytecode| bytecode.len());
    cache.lock().expect("bytecode cache lock").keep(script, bytes, |kept| *kept = bytecode.clone());
    bytecode
}

fn pinned(slot: &'static OnceLock<Bytecode>, script: &str) -> Bytecode {
    slot.get_or_init(|| compile(script)).clone()
}

const EVAL_FLAGS: u32 = qjs::JS_EVAL_TYPE_GLOBAL | qjs::JS_EVAL_FLAG_STRICT;
const EVAL_FILE: &std::ffi::CStr = c"eval_script";

fn compile(script: &str) -> Option<Arc<[u8]>> {
    let source = std::ffi::CString::new(script).ok()?;
    let realm = Realm::fresh(None).ok()?;
    realm.with(|ctx| {
        let raw = ctx.as_raw().as_ptr();
        // SAFETY: `raw` is this realm's live context, `source` a
        // NUL-terminated buffer of `script.len()` bytes, as `Ctx::eval` hands
        // QuickJS; every value made here is freed before the realm drops.
        unsafe {
            let function = qjs::JS_Eval(
                raw,
                source.as_ptr(),
                script.len() as _,
                EVAL_FILE.as_ptr(),
                (EVAL_FLAGS | qjs::JS_EVAL_FLAG_COMPILE_ONLY) as i32,
            );
            if qjs::JS_IsException(function) {
                let _ = ctx.catch();
                return None;
            }
            let mut length = 0;
            let buffer = qjs::JS_WriteObject(raw, &mut length, function, qjs::JS_WRITE_OBJ_BYTECODE as i32);
            qjs::JS_FreeValue(raw, function);
            if buffer.is_null() {
                let _ = ctx.catch();
                return None;
            }
            let bytecode: Arc<[u8]> = std::slice::from_raw_parts(buffer, length as usize).into();
            qjs::js_free(raw, buffer.cast());
            Some(bytecode)
        }
    })
}

fn eval_compiled<'js, V: FromJs<'js>>(
    ctx: &Ctx<'js>,
    script: &str,
    bytecode: Bytecode,
) -> rquickjs::Result<V> {
    let Some(bytecode) = bytecode else {
        return ctx.eval(script.as_bytes());
    };
    let raw = ctx.as_raw().as_ptr();
    // SAFETY: the bytecode is QuickJS's own serialization of `script`,
    // written by this build's QuickJS; JS_ReadObject copies it, and
    // JS_EvalFunction takes ownership of the function it reads.
    let value = unsafe {
        let function = qjs::JS_ReadObject(raw, bytecode.as_ptr(), bytecode.len() as _, qjs::JS_READ_OBJ_BYTECODE as i32);
        if qjs::JS_IsException(function) {
            return Err(rquickjs::Error::Exception);
        }
        let value = qjs::JS_EvalFunction(raw, function);
        if qjs::JS_IsException(value) {
            return Err(rquickjs::Error::Exception);
        }
        rquickjs::Value::from_raw(ctx.clone(), value)
    };
    V::from_js(ctx, value)
}

const HOST_GUARD: &str = r#"(() => {
  const global = globalThis;
  let touched = false;
  const guard = (target, key) => Object.defineProperty(target, key, {
    configurable: false,
    get() { touched = true; throw new TypeError(`${String(key)} is host-dependent`); },
    set() { touched = true; throw new TypeError(`${String(key)} is host-dependent`); },
  });
  for (const fn of [function () {}, function* () {}, async function () {}, async function* () {}]) {
    guard(Object.getPrototypeOf(fn), 'constructor');
  }
  for (const key of ['globalThis', 'eval', 'Function', 'Date', 'console']) guard(global, key);
  guard(Math, 'random');
  for (const proto of [Object.prototype, Number.prototype, Array.prototype, BigInt.prototype]) {
    guard(proto, 'toLocaleString');
  }
  for (const key of ['localeCompare', 'toLocaleUpperCase', 'toLocaleLowerCase']) guard(String.prototype, key);
  return () => touched;
})()"#;

fn argument(name: &str, value: &Value) -> Result<String, EvalError> {
    value_to_js_literal(value).map_err(|message| EvalError::Throw {
        message: format!("transform '{}': {}", name, message),
    })
}

fn unbound(name: &str) -> EvalError {
    EvalError::Throw {
        message: format!("transform '{}' is not bound to one admitted definition", name),
    }
}

fn isolated_script(source: &str) -> String {
    format!("'use strict';\n({})", source)
}

fn classify_eval_error(ctx: &rquickjs::Ctx<'_>, name: &str, error: &rquickjs::Error) -> EvalError {
    let caught = ctx.catch();
    let message = match caught.as_exception() {
        Some(exc) => exc.message().unwrap_or_default(),
        None => caught
            .get::<rquickjs::Coerced<String>>()
            .map(|coerced| coerced.0)
            .unwrap_or_default(),
    };
    if let Some(tail) = message
        .find(INVALID_RESULT_PREFIX)
        .map(|idx| message[idx + INVALID_RESULT_PREFIX.len()..].trim())
    {
        if INVALID_RESULT_SHAPES.contains(&tail) {
            return EvalError::InvalidResultShape { shape: tail.to_string() };
        }
    }
    let message = if message.is_empty() {
        format!("transform '{}' eval failed: {}", name, error)
    } else {
        format!("transform '{}' eval failed: {}", name, message)
    };
    EvalError::Throw { message }
}

pub(crate) fn js_string_literal(value: &str) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "\"\"".to_string())
}

fn value_to_js_literal(value: &Value) -> Result<String, String> {
    match value {
        Value::Number(n) => Ok(n.to_string()),
        Value::String(s) => Ok(js_string_literal(s)),
        Value::Bool(b) => Ok(b.to_string()),
        _ => Err("unsupported value type for transform".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registration_writes_no_global_property() {
        let eval = TransformEvaluator::new();
        eval.register("Map", "(v) => v + 1").unwrap();
        eval.register("size", r#"(v) => v + "px""#).unwrap();
        eval.register("keyed", "(v) => new Map([[1, String(v * 3)]]).get(1)").unwrap();
        eval.register("globals", "(v) => typeof size + typeof keyed").unwrap();

        assert_eq!(eval.evaluate("keyed", "keyed", &Value::Number(2.into())).unwrap(), "6");
        assert_eq!(eval.evaluate("Map", "Map", &Value::Number(4.into())).unwrap(), "5");
        assert_eq!(
            eval.evaluate("globals", "globals", &Value::Number(0.into())).unwrap(),
            "undefinedundefined"
        );
    }

    #[test]
    fn invalid_shape_still_classified_with_clobbered_intrinsics() {
        let eval = TransformEvaluator::new();
        eval.register("Array", "(v) => v").unwrap();
        eval.register("bad", "(v) => ({ width: v })").unwrap();
        let err = eval.evaluate("bad", "bad", &Value::Number(4.into())).unwrap_err();
        assert!(
            matches!(err, EvalError::InvalidResultShape { .. }),
            "expected InvalidResultShape, got {:?}",
            err
        );

        eval.register("clobber", "(v) => { Array.isArray = () => false; return [v]; }")
            .unwrap();
        let err = eval.evaluate("clobber", "clobber", &Value::Number(4.into())).unwrap_err();
        assert_eq!(err, EvalError::InvalidResultShape { shape: "array".to_string() });
    }
}
