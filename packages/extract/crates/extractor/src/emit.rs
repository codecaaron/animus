use string_wizard::{MagicString, UpdateOptions};

#[derive(Debug, Default)]
pub struct EmissionPlan {
    pub replacements: Vec<(u32, u32, String)>,
    pub prepend: String,
    pub removals: Vec<(u32, u32)>,
}

#[derive(Debug)]
pub struct EmissionOutput {
    pub code: String,
    pub map_json: String,
}

pub fn apply_plan(source: &str, plan: &EmissionPlan) -> Result<EmissionOutput, String> {
    let mut ms = MagicString::new(source);
    for (start, end, replacement) in &plan.replacements {
        ms.update_with(
            *start,
            *end,
            replacement.clone(),
            UpdateOptions {
                keep_original: false,
                overwrite: true,
            },
        )
        .map_err(|e| format!("emission replacement [{start},{end}) failed: {e:?}"))?;
    }
    for (start, end) in &plan.removals {
        ms.remove(*start, *end)
            .map_err(|e| format!("emission removal [{start},{end}) failed: {e:?}"))?;
    }
    if !plan.prepend.is_empty() {
        ms.prepend(plan.prepend.clone());
    }
    let map = ms.source_map(string_wizard::SourceMapOptions {
        include_content: false,
        ..Default::default()
    });
    Ok(EmissionOutput {
        code: ms.to_string(),
        map_json: map.to_json_string(),
    })
}
