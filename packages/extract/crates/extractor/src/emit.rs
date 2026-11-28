use string_wizard::{Hires, MagicString, SourceMapOptions, UpdateOptions};

#[derive(Debug, Clone)]
enum Piece {
    Source(u32, u32),
    Text(String),
}

impl Piece {
    fn len(&self) -> usize {
        match self {
            Piece::Source(start, end) => (end - start) as usize,
            Piece::Text(text) => text.len(),
        }
    }
}

#[derive(Debug)]
pub struct Emission<'s> {
    source: &'s str,
    pieces: Vec<Piece>,
}

impl<'s> Emission<'s> {
    pub fn new(source: &'s str, replacements: Vec<(u32, u32, String)>) -> Result<Self, String> {
        let len = source.len() as u32;
        let mut chunks: Vec<(u32, Option<String>)> = vec![(0, None)];
        let split = |chunks: &mut Vec<(u32, Option<String>)>, at: u32| -> Result<usize, String> {
            let index = chunks.partition_point(|chunk| chunk.0 <= at) - 1;
            if chunks[index].0 == at || at >= len {
                return Ok(if at >= len { chunks.len() } else { index });
            }
            if chunks[index].1.as_deref().is_some_and(|text| !text.is_empty()) {
                return Err(format!("emission replacement failed: offset {at} splits an edited range"));
            }
            let edited = chunks[index].1.as_ref().map(|_| String::new());
            chunks.insert(index + 1, (at, edited));
            Ok(index + 1)
        };
        for (start, end, text) in replacements {
            if start >= end || end > len {
                return Err(format!("emission replacement [{start},{end}) failed: out of range"));
            }
            let first = split(&mut chunks, start)?;
            let last = split(&mut chunks, end)?;
            chunks[first].1 = Some(text);
            for chunk in &mut chunks[first + 1..last] {
                chunk.1 = Some(String::new());
            }
        }

        let mut pieces = Vec::with_capacity(chunks.len());
        let ends: Vec<u32> = chunks.iter().skip(1).map(|chunk| chunk.0).chain([len]).collect();
        for ((start, text), end) in chunks.into_iter().zip(ends) {
            if start == end {
                continue;
            }
            match text {
                None => match pieces.last_mut() {
                    Some(Piece::Source(_, last_end)) if *last_end == start => *last_end = end,
                    _ => pieces.push(Piece::Source(start, end)),
                },
                Some(text) if !text.is_empty() => pieces.push(Piece::Text(text)),
                Some(_) => {}
            }
        }
        Ok(Self { source, pieces })
    }

    pub fn render(&self) -> String {
        let mut out = String::with_capacity(self.pieces.iter().map(Piece::len).sum());
        for piece in &self.pieces {
            match piece {
                Piece::Source(start, end) => out.push_str(&self.source[*start as usize..*end as usize]),
                Piece::Text(text) => out.push_str(text),
            }
        }
        out
    }

    pub fn splice(&mut self, edits: Vec<(usize, usize, String)>) {
        if edits.is_empty() {
            return;
        }
        let pieces = std::mem::take(&mut self.pieces);
        let mut out = Vec::with_capacity(pieces.len() + edits.len() * 2);
        let mut cursor = 0usize;
        let mut index = 0usize;
        let mut piece_start = 0usize;
        let mut take = |to: usize, cursor: usize, out: &mut Vec<Piece>| {
            let mut from = cursor;
            while from < to && index < pieces.len() {
                let piece = &pieces[index];
                let piece_end = piece_start + piece.len();
                if piece_end <= from {
                    piece_start = piece_end;
                    index += 1;
                    continue;
                }
                let lo = from - piece_start;
                let hi = to.min(piece_end) - piece_start;
                out.push(match piece {
                    Piece::Source(start, _) => Piece::Source(start + lo as u32, start + hi as u32),
                    Piece::Text(text) => Piece::Text(text[lo..hi].to_string()),
                });
                from = piece_start + hi;
            }
        };
        for (start, end, text) in edits {
            take(start, cursor, &mut out);
            if !text.is_empty() {
                out.push(Piece::Text(text));
            }
            cursor = end;
        }
        take(usize::MAX, cursor, &mut out);
        self.pieces = out;
    }

    pub fn source_map(&self, source_name: &str) -> Result<String, String> {
        let mut ms = MagicString::new(self.source);
        let mut cursor = 0u32;
        let mut pending = String::new();
        for piece in &self.pieces {
            match piece {
                Piece::Text(text) => pending.push_str(text),
                Piece::Source(start, end) => {
                    flush(&mut ms, cursor, *start, &mut pending)?;
                    cursor = *end;
                }
            }
        }
        flush(&mut ms, cursor, self.source.len() as u32, &mut pending)?;
        Ok(ms
            .source_map(SourceMapOptions {
                include_content: true,
                source: source_name.into(),
                hires: Hires::Boundary,
            })
            .to_json_string())
    }
}

fn flush(ms: &mut MagicString<'_>, start: u32, end: u32, text: &mut String) -> Result<(), String> {
    let text = std::mem::take(text);
    if start < end {
        if text.is_empty() {
            ms.remove(start, end)?;
        } else {
            ms.update_with(start, end, text, UpdateOptions { keep_original: false, overwrite: true })?;
        }
    } else if !text.is_empty() {
        ms.append_left(start, text);
    }
    Ok(())
}
