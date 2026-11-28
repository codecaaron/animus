use serde_json::{json, Map, Value};

pub const SELECTORS: &[(&str, &str)] = &[
    ("_link", "&:link"),
    ("_visited", "&:visited"),
    ("_hover", "&:hover"),
    ("_focusWithin", "&:focus-within"),
    ("_focus", "&:focus"),
    ("_focusVisible", "&:focus-visible"),
    ("_active", "&:active"),
    ("_target", "&:target"),
    ("_checked", "&:checked, &[aria-checked=\"true\"], &[data-checked]"),
    ("_invalid", "&:invalid, &[aria-invalid=\"true\"], &[data-invalid]"),
    ("_required", "&:required, &[aria-required=\"true\"]"),
    ("_readOnly", "&:read-only, &[aria-readonly=\"true\"], &[data-readonly]"),
    ("_expanded", "&[aria-expanded=\"true\"], &[data-expanded]"),
    ("_selected", "&[aria-selected=\"true\"], &[data-selected]"),
    ("_pressed", "&[aria-pressed=\"true\"], &[data-pressed]"),
    ("_enabled", "&:not(:disabled, [disabled], [aria-disabled=\"true\"], [data-disabled])"),
    ("_disabled", "&:disabled, &[disabled], &[aria-disabled=\"true\"], &[data-disabled]"),
    ("_before", "&::before"),
    ("_after", "&::after"),
    ("_placeholder", "&::placeholder"),
    ("_selection", "&::selection"),
    ("_first", "&:first-child"),
    ("_last", "&:last-child"),
    ("_even", "&:nth-child(even)"),
    ("_odd", "&:nth-child(odd)"),
    ("_empty", "&:empty"),
];

pub const CONDITIONS: &[(&str, &str, u32, &str)] = &[
    ("_motionReduce", "@media (prefers-reduced-motion: reduce)", 300, "media"),
    ("_motionSafe", "@media (prefers-reduced-motion: no-preference)", 310, "media"),
    ("_print", "@media print", 320, "media"),
    ("_portrait", "@media (orientation: portrait)", 330, "media"),
    ("_landscape", "@media (orientation: landscape)", 340, "media"),
    ("_moreContrast", "@media (prefers-contrast: more)", 350, "media"),
    ("_lessContrast", "@media (prefers-contrast: less)", 360, "media"),
    ("_osDark", "@media (prefers-color-scheme: dark)", 370, "media"),
    ("_osLight", "@media (prefers-color-scheme: light)", 380, "media"),
];

pub fn json() -> String {
    let selectors: Map<String, Value> =
        SELECTORS.iter().map(|&(name, selector)| (name.to_string(), json!(selector))).collect();
    let conditions: Map<String, Value> = CONDITIONS
        .iter()
        .map(|&(name, value, order, kind)| (name.to_string(), json!({ "value": value, "order": order, "kind": kind })))
        .collect();
    json!({ "selectors": selectors, "conditions": conditions }).to_string()
}

pub fn without_built_ins(json: Option<&str>, built_in: impl Fn(&str, &Value) -> bool) -> Option<String> {
    let json = json?;
    let Ok(Value::Object(map)) = serde_json::from_str::<Value>(json) else {
        return Some(json.to_string());
    };
    let mut kept: Vec<(String, Value)> = map.into_iter().filter(|(name, value)| !built_in(name, value)).collect();
    kept.sort_by(|(a, _), (b, _)| a.cmp(b));
    let kept: Map<String, Value> = kept.into_iter().collect();
    Some(Value::Object(kept).to_string())
}

pub fn is_built_in_selector(name: &str, value: &Value) -> bool {
    SELECTORS.iter().any(|&(built_in, selector)| built_in == name && value.as_str() == Some(selector))
}

pub fn is_built_in_condition(name: &str, value: &Value) -> bool {
    CONDITIONS.iter().any(|&(built_in, condition, order, kind)| {
        built_in == name && *value == json!({ "value": condition, "order": order, "kind": kind })
    })
}
