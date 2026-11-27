//! In-process JS transform evaluation over rquickjs: registration into a
//! private registry, plus result-shape validation inside the engine.

use std::cell::RefCell;
use std::fmt;
use std::sync::{Arc, Mutex, OnceLock};

use animus_system_loader::executor::Realm;
use rquickjs::{qjs, Ctx, FromJs, Function};
use rustc_hash::FxHashMap;
use serde_json::Value;

/// Message prefix the in-engine harness throws for invalid result shapes;
/// the Rust side classifies rquickjs errors by this prefix.
const INVALID_RESULT_PREFIX: &str = "animus-invalid-transform-result:";

/// The closed descriptor set the harness can emit. Descriptors reach build
/// errors verbatim, so a tail outside this set must classify as `Throw`.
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

/// Typed transform-evaluation failure. Variant names and descriptor
/// strings are part of the public contract.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EvalError {
    /// Transform returned an invalid shape. `shape` is always drawn from
    /// the closed `INVALID_RESULT_SHAPES` set.
    InvalidResultShape { shape: String },
    /// Transform threw, or the engine failed to evaluate the script.
    Throw { message: String },
    /// The evaluation exhausted its budget or reached the host environment,
    /// so its result for this value is not known before runtime.
    Unevaluable,
    /// A binding names `key`, which the sealed registry lacks: Define admits
    /// every definition before usage, so this is an internal invariant
    /// failure, and nothing is evaluated (spec §7.4 D10).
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

/// In-process JavaScript transform evaluator powered by rquickjs.
///
/// Admitted definitions live in a Rust-side registry keyed by definition
/// identity, so no admission writes a property of a realm's global object:
/// a transform named `Map` cannot replace another callback's `Map`. The
/// registry is sealed (spec §7.4 D9): a `TransformAdmission` fills it, and
/// `seal` hands over this evaluator, which only reads it.
#[derive(Default)]
pub struct TransformEvaluator {
    registry: RefCell<FxHashMap<String, Definition>>,
    /// Project callbacks admission could not compile, with why: they keep
    /// their runtime delivery, which is no authoring failure.
    runtime_only: FxHashMap<String, String>,
}

/// How the sealed registry holds a key.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Admission<'r> {
    Admitted,
    /// A project callback that keeps only its runtime delivery, and why.
    RuntimeOnly(&'r str),
    /// No definition was admitted under the key.
    Unsealed,
}

/// Define's transform registry while it admits (spec §7.4 D9): every
/// configured transform, and every callback a definition names, before the
/// first usage pass. `seal` ends admission; nothing registers after it.
#[derive(Default)]
pub struct TransformAdmission {
    evaluator: TransformEvaluator,
}

impl TransformAdmission {
    pub fn new() -> Self {
        Self::default()
    }

    /// Admits a configured transform's `source` as `key`, or why not.
    pub fn admit_configured(&mut self, key: &str, source: &str) -> Result<(), String> {
        self.evaluator.register(key, source)
    }

    /// Admits a project callback as `key` from its isolated `source`; one
    /// with no isolated source, or that does not compile, is runtime-only.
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

    /// Ends admission: the registry the evaluator reads from now on.
    pub fn seal(self) -> TransformEvaluator {
        self.evaluator
    }
}

/// Compiled afresh for each evaluation, in its own strict realm under a
/// budget, so nothing it does reaches another evaluation; its result depends
/// only on the argument, so each argument is evaluated once.
struct Definition {
    source: String,
    results: RefCell<FxHashMap<String, Result<Scalar, EvalError>>>,
}

/// The interrupt polls an evaluation may pass: it stops near a million
/// operations on every machine.
const BUDGET: u32 = 100;

/// A valid scalar result: its CSS text and whether it was a number.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Scalar {
    pub css: String,
    pub numeric: bool,
}

/// Calls a registered callable and validates its result. Built in each
/// realm before the callable compiles, so it closes over pristine
/// intrinsics. A finite number comes back wrapped as `['' + r]`, so its type
/// survives.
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

    /// Register a JS function expression as the definition `key`: each
    /// evaluation compiles it in a fresh strict-mode realm under a budget, so
    /// its effects on intrinsics or the global object reach no other
    /// evaluation. The key is only a registry entry. Only admission
    /// registers: a sealed evaluator has no way to.
    fn register(&self, key: &str, source: &str) -> Result<(), String> {
        // Compiling a definition runs no callback, so it spends no budget.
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

    /// Keeps `key` runtime-only, for `reason`.
    fn keep_at_runtime(&mut self, key: &str, reason: String) {
        self.runtime_only.insert(key.to_string(), reason);
    }

    /// Whether a definition is admitted as `key`.
    pub fn is_admitted(&self, key: &str) -> bool {
        self.registry.borrow().contains_key(key)
    }

    /// How the sealed registry holds `key`.
    pub fn admission(&self, key: &str) -> Admission<'_> {
        if self.is_admitted(key) {
            return Admission::Admitted;
        }
        match self.runtime_only.get(key) {
            Some(reason) => Admission::RuntimeOnly(reason),
            None => Admission::Unsealed,
        }
    }

    /// Evaluate the definition `key` for `value`, preserving the value's JS
    /// type; `name` is the readable transform name reported on failure, and
    /// an unregistered key reports the transform as unbound.
    /// Accepts a string or finite number; any other shape is an
    /// `InvalidResultShape`.
    pub fn evaluate(&self, key: &str, name: &str, value: &Value) -> Result<String, EvalError> {
        self.evaluate_callback(key, name, value).map(|scalar| scalar.css)
    }

    /// Evaluate the definition `key` for `value`, keeping whether
    /// the result was a number.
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

/// A definition's result for an argument, kept across analyses: each
/// evaluation runs in a fresh realm under one budget, with every way to its
/// host guarded, so the name, source and argument decide it. Bounded, as a
/// dev server's edits keep adding arguments.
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

/// Results the process keeps, at most this many bytes of keys, sources and
/// values; the definitions' bytecode, at most `COMPILED_BUDGET`.
const RESULTS_BUDGET: usize = 16 << 20;
const COMPILED_BUDGET: usize = 8 << 20;
/// What one kept entry costs besides its strings.
const ENTRY_OVERHEAD: usize = 64;

/// A process-wide cache by source, held to `budget` bytes: an entry larger
/// than a quarter of it is not kept, and one that would pass it clears the
/// rest first. Each source is stored once, however many entries share it.
struct Budgeted<V> {
    budget: usize,
    bytes: usize,
    entries: FxHashMap<String, V>,
}

impl<V: Default> Budgeted<V> {
    fn new(budget: usize) -> Self {
        Self { budget, bytes: 0, entries: FxHashMap::default() }
    }

    /// What is kept for `source`.
    fn kept(&self, source: &str) -> Option<&V> {
        self.entries.get(source)
    }

    /// Keeps what `write` adds to `source`'s entry, which costs `bytes`
    /// besides the source itself.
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

/// Evaluate `source` for `js_arg` in a realm of its own.
fn evaluate_in_fresh_realm(source: &str, name: &str, js_arg: &str) -> Result<Scalar, EvalError> {
    // A realm of its own: see `Realm` for why that is also a runtime.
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
        // Read after the callback's own exception is taken.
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

/// A script's QuickJS bytecode; none where the script does not compile.
type Bytecode = Option<Arc<[u8]>>;

/// Each script an evaluation runs, compiled once to QuickJS bytecode: every
/// fresh realm reads the bytecode instead of parsing the text again. A script
/// that does not compile keeps no bytecode, so its realm evaluates the text
/// and fails as it always did.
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

/// The harness and the host guard, which every evaluation runs, compiled
/// once and kept for the process.
fn pinned(slot: &'static OnceLock<Bytecode>, script: &str) -> Bytecode {
    slot.get_or_init(|| compile(script)).clone()
}

/// The flags and file name `Ctx::eval` compiles a script with: global code,
/// strict.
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

/// `ctx.eval(script)`, from `bytecode`, the script's own, where it compiled.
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

/// Run in an isolated realm before the callback compiles: every way to the
/// global object, dynamic code, the clock, randomness or the locale becomes
/// a getter that records the access and throws, so a callback whose result
/// may depend on its host is never baked, even when it catches the throw.
/// Returns whether anything was touched.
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

/// An isolated definition's script: strict, as the module the runtime
/// delivers it in.
fn isolated_script(source: &str) -> String {
    format!("'use strict';\n({})", source)
}

/// Classify an rquickjs failure: a message carrying `INVALID_RESULT_PREFIX`
/// becomes `InvalidResultShape`, everything else `Throw`.
fn classify_eval_error(ctx: &rquickjs::Ctx<'_>, name: &str, error: &rquickjs::Error) -> EvalError {
    let caught = ctx.catch();
    let message = match caught.as_exception() {
        Some(exc) => exc.message().unwrap_or_default(),
        // Non-Error throw: recover its string coercion so the throw stays
        // diagnosable; an absent toString falls back to the engine text.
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

/// Quote `value` as a JavaScript string literal so no input can terminate it
/// and inject syntax. JSON string syntax is a subset of JavaScript's.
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
    fn register_and_eval_simple() {
        let eval = TransformEvaluator::new();
        eval.register("double", "(v) => String(v * 2)").unwrap();
        let result = eval.evaluate("double", "double", &Value::Number(5.into())).unwrap();
        assert_eq!(result, "10");
    }

    /// String arguments reach the callback with every character intact, a
    /// carriage return included.
    #[test]
    fn string_arguments_keep_line_terminators_quotes_and_backslashes() {
        let eval = TransformEvaluator::new();
        eval.register("b64", "(v) => btoa(v)").unwrap();
        for (value, expected) in [("a\rb", "YQ1i"), ("a\r\nb", "YQ0KYg=="), ("q\"\\\n\u{e9}", "cSJcCuk=")] {
            assert_eq!(eval.evaluate("b64", "b64", &Value::String(value.into())).unwrap(), expected, "{value:?}");
        }
    }

    /// A host function's exception keeps its name and message: each
    /// evaluation has a runtime of its own.
    #[test]
    fn host_function_exceptions_keep_their_message() {
        let eval = TransformEvaluator::new();
        eval.register("b64", "(v) => btoa(v)").unwrap();
        eval.register("caught", "(v) => { try { return btoa(v); } catch (e) { return e.name; } }").unwrap();
        let euro = Value::String("\u{20ac}".into());
        assert_eq!(
            eval.evaluate("b64", "b64", &euro),
            Err(EvalError::Throw { message: "transform 'b64' eval failed: InvalidCharacterError: String contains an invalid character".into() })
        );
        assert_eq!(eval.evaluate("caught", "caught", &euro).unwrap(), "InvalidCharacterError");
    }

    #[test]
    fn register_fails_on_invalid_js() {
        let eval = TransformEvaluator::new();
        let result = eval.register("bad", "not valid javascript {{{}}}");
        assert!(result.is_err());
    }

    #[test]
    fn eval_with_string_value() {
        let eval = TransformEvaluator::new();
        eval.register("wrap", r#"(v) => v + "px""#).unwrap();
        let result = eval.evaluate("wrap", "wrap", &Value::String("10".into())).unwrap();
        assert_eq!(result, "10px");
    }

    #[test]
    fn eval_size_transform() {
        let eval = TransformEvaluator::new();
        let source = r#"(value) => {
            const toSize = (n) => {
                if (n === 0) return n;
                if (n <= 1 && n >= -1) return `${n * 100}%`;
                return `${n}px`;
            };
            if (typeof value === 'number') { return toSize(value); }
            const strValue = value;
            if (strValue.includes('calc')) { return strValue; }
            const [match, number, unit] = /(-?\d*\.?\d+)(%|\w*)/.exec(strValue) || [];
            if (match === undefined) { return strValue; }
            const numericValue = parseFloat(number);
            return !unit ? toSize(numericValue) : `${numericValue}${unit}`;
        }"#;
        eval.register("size", source).unwrap();
        assert_eq!(eval.evaluate("size", "size", &Value::Number(28.into())).unwrap(), "28px");
        assert_eq!(eval.evaluate("size", "size", &Value::Number(0.into())).unwrap(), "0");
        assert_eq!(eval.evaluate("size", "size", &Value::String("max-content".into())).unwrap(), "max-content");
    }

    fn assert_invalid_shape(source: &str, expected: &str) {
        let eval = TransformEvaluator::new();
        eval.register("t", source).unwrap();
        let err = eval.evaluate("t", "t", &Value::Number(1.into())).unwrap_err();
        assert_eq!(err, EvalError::InvalidResultShape { shape: expected.to_string() });
    }

    #[test]
    fn invalid_shape_object() {
        assert_invalid_shape("(v) => ({ a: 1 })", "object");
    }

    #[test]
    fn invalid_shape_array() {
        assert_invalid_shape("(v) => [1, 2]", "array");
    }

    #[test]
    fn invalid_shape_null() {
        assert_invalid_shape("(v) => null", "null");
    }

    #[test]
    fn invalid_shape_boolean() {
        assert_invalid_shape("(v) => true", "boolean");
    }

    #[test]
    fn invalid_shape_undefined() {
        assert_invalid_shape("(v) => undefined", "undefined");
    }

    #[test]
    fn invalid_shape_function() {
        assert_invalid_shape("(v) => (() => 1)", "function");
    }

    #[test]
    fn invalid_shape_nan() {
        assert_invalid_shape("(v) => NaN", "non-finite-number");
    }

    #[test]
    fn invalid_shape_positive_infinity() {
        assert_invalid_shape("(v) => Infinity", "non-finite-number");
    }

    #[test]
    fn invalid_shape_negative_infinity() {
        assert_invalid_shape("(v) => -Infinity", "non-finite-number");
    }

    #[test]
    fn throwing_transform_reports_throw() {
        let eval = TransformEvaluator::new();
        eval.register("boom", "(v) => { throw new Error('boom-message') }").unwrap();
        let err = eval.evaluate("boom", "boom", &Value::Number(1.into())).unwrap_err();
        match err {
            EvalError::Throw { message } => assert!(message.contains("boom-message")),
            other => panic!("expected Throw, got {:?}", other),
        }
    }

    #[test]
    fn invalid_shape_symbol() {
        assert_invalid_shape("(v) => Symbol('x')", "symbol");
    }

    #[test]
    fn invalid_shape_bigint() {
        assert_invalid_shape("(v) => 10n", "bigint");
    }

    #[test]
    fn forged_prefix_with_junk_tail_classifies_as_throw() {
        let eval = TransformEvaluator::new();
        eval.register(
            "forge",
            "(v) => { throw new Error('animus-invalid-transform-result:object   trailing junk') }",
        )
        .unwrap();
        let err = eval.evaluate("forge", "forge", &Value::Number(1.into())).unwrap_err();
        assert!(matches!(err, EvalError::Throw { .. }), "got {:?}", err);
    }

    #[test]
    fn non_error_throw_recovers_coerced_message() {
        let eval = TransformEvaluator::new();
        eval.register("strthrow", "(v) => { throw 'plain-string-throw' }").unwrap();
        let err = eval.evaluate("strthrow", "strthrow", &Value::Number(1.into())).unwrap_err();
        match err {
            EvalError::Throw { message } => assert!(
                message.contains("plain-string-throw"),
                "message lost the thrown value: {}",
                message
            ),
            other => panic!("expected Throw, got {:?}", other),
        }

        eval.register("numthrow", "(v) => { throw 42 }").unwrap();
        let err = eval.evaluate("numthrow", "numthrow", &Value::Number(1.into())).unwrap_err();
        match err {
            EvalError::Throw { message } => assert!(message.contains("42")),
            other => panic!("expected Throw, got {:?}", other),
        }
    }

    #[test]
    fn unsupported_argument_names_the_transform() {
        let eval = TransformEvaluator::new();
        eval.register("t", "(v) => v").unwrap();
        let err = eval.evaluate("t", "t", &Value::Null).unwrap_err();
        match err {
            EvalError::Throw { message } => assert!(message.contains("transform 't'")),
            other => panic!("expected Throw, got {:?}", other),
        }
    }

    #[test]
    fn harness_locals_do_not_shadow_same_named_transforms() {
        for name in ["r", "d"] {
            let eval = TransformEvaluator::new();
            eval.register(name, r#"(v) => v + "px""#).unwrap();
            let result = eval
                .evaluate(name, name, &Value::Number(4.into()))
                .unwrap_or_else(|e| panic!("transform '{}' failed: {:?}", name, e));
            assert_eq!(result, "4px", "transform named '{}' was shadowed", name);
        }
    }

    #[test]
    fn intrinsic_named_keys_do_not_break_the_accept_path() {
        let eval = TransformEvaluator::new();
        eval.register("Number", "(v) => v * 2").unwrap();
        eval.register("String", "(v) => v").unwrap();
        eval.register("Array", "(v) => v").unwrap();
        eval.register("keep", "(v) => v * 3").unwrap();

        assert_eq!(
            eval.evaluate("keep", "keep", &Value::Number(5.into())).unwrap(),
            "15"
        );
        assert_eq!(
            eval.evaluate("Number", "Number", &Value::Number(6.into())).unwrap(),
            "12"
        );
    }

    /// Registration keys are registry entries, never global properties: a
    /// definition keyed like a standard global leaves that global intact for
    /// every other callback.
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
    fn definitions_sharing_a_readable_name_stay_separate() {
        let eval = TransformEvaluator::new();
        eval.register("unit@system.inset", r#"(v) => v + "px""#).unwrap();
        eval.register("unit@system.lift", r#"(v) => v + "rem""#).unwrap();
        let value = Value::Number(3.into());
        assert_eq!(eval.evaluate("unit@system.inset", "unit", &value).unwrap(), "3px");
        assert_eq!(eval.evaluate("unit@system.lift", "unit", &value).unwrap(), "3rem");
    }

    #[test]
    fn a_result_kept_across_analyses_names_its_own_transform() {
        // Contract: a result kept from an earlier analysis is the one a fresh
        // evaluation gives, so its error still names the transform it reports.
        let source = "(v) => { throw new Error('kept-across-analyses') }";
        let value = Value::Number(7.into());
        let message = |key: &str, name: &str| {
            let eval = TransformEvaluator::new();
            eval.register(key, source).unwrap();
            match eval.evaluate(key, name, &value) {
                Err(EvalError::Throw { message }) => message,
                other => panic!("expected Throw, got {:?}", other),
            }
        };
        let first = message("a", "first");
        assert!(first.starts_with("transform 'first' eval failed"), "{first}");
        let second = message("b", "second");
        assert!(second.starts_with("transform 'second' eval failed"), "{second}");
        assert_eq!(message("c", "first"), first);
    }

    #[test]
    fn a_process_cache_holds_to_its_byte_budget() {
        // Contract: a process-wide transform cache never holds more than its
        // byte budget, keeps no entry larger than a quarter of it, and
        // stores each source once however many entries share it.
        let mut cache: super::Budgeted<Vec<u32>> = super::Budgeted::new(4096);
        for edit in 0..64u32 {
            let source = format!("{edit:0>500}");
            cache.keep(&source, 100, |entries| entries.push(edit));
            assert!(cache.bytes <= cache.budget, "{} > {}", cache.bytes, cache.budget);
        }
        assert!(cache.entries.len() < 64);
        cache.keep("oversized", 1025, |entries| entries.push(0));
        assert!(!cache.entries.contains_key("oversized"));
        let before = cache.bytes;
        let source = cache.entries.keys().next().unwrap().clone();
        cache.keep(&source, 10, |entries| entries.push(1));
        assert_eq!(cache.bytes, before + 10);
    }

    #[test]
    fn an_unregistered_key_reports_the_readable_name() {
        let eval = TransformEvaluator::new();
        eval.register("unit@system.inset", r#"(v) => v + "px""#).unwrap();
        let err = eval.evaluate("unit", "unit", &Value::Number(3.into())).unwrap_err();
        match err {
            EvalError::Throw { message } => assert!(
                message.contains("transform 'unit' is not bound to one admitted definition"),
                "{message}"
            ),
            other => panic!("expected Throw, got {:?}", other),
        }
    }

    #[test]
    fn register_rejects_a_source_that_is_not_a_function() {
        let eval = TransformEvaluator::new();
        assert!(eval.register("n", "42").is_err());
    }

    /// Transform names come from user source and are never validated as
    /// identifiers, so neither registration nor evaluation may interpolate one.
    #[test]
    fn non_identifier_transform_names_are_safe() {
        let eval = TransformEvaluator::new();
        for name in ["kebab-name", "with space", "with\"quote"] {
            eval.register(name, r#"(v) => v + "!""#)
                .unwrap_or_else(|e| panic!("register '{}' failed: {}", name, e));
            assert_eq!(
                eval.evaluate(name, name, &Value::String("x".into())).unwrap(),
                "x!",
                "name {:?} did not round-trip",
                name
            );
        }
    }

    /// The harness closes over intrinsics captured before any callback ran,
    /// so a callback that clobbers them cannot change shape classification.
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
