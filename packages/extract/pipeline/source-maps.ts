export interface SourceMap {
  version: number;
  file?: string;
  sourceRoot?: string;
  sources: string[];
  sourcesContent?: (string | null)[];
  names: string[];
  mappings: string;
  ignoreList?: number[];
  x_google_ignoreList?: number[];
}

export type CodeEdit = readonly [start: number, end: number, text: string];

export interface MappedCode {
  code: string;
  map: SourceMap | null;
}

type Segment = number[];

const BASE64 =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const DIGIT = new Map([...BASE64].map((char, index) => [char, index]));

function decode(mappings: string): Segment[][] {
  const state = [0, 0, 0, 0, 0];
  return mappings.split(';').map((line) => {
    state[0] = 0;
    const segments: Segment[] = [];
    for (const field of line.split(',')) {
      if (field === '') continue;
      const segment: Segment = [];
      let value = 0;
      let shift = 0;
      for (const char of field) {
        const digit = DIGIT.get(char) ?? 0;
        value += (digit & 31) << shift;
        if (digit & 32) {
          shift += 5;
          continue;
        }
        const index = segment.length;
        state[index]! += value & 1 ? -(value >>> 1) : value >>> 1;
        segment.push(state[index]!);
        value = 0;
        shift = 0;
      }
      segments.push(segment);
    }
    return segments;
  });
}

function encode(lines: readonly Segment[][]): string {
  const state = [0, 0, 0, 0, 0];
  return lines
    .map((segments) => {
      state[0] = 0;
      return segments
        .map((segment) =>
          segment
            .map((field, index) => {
              let value = field - state[index]!;
              state[index] = field;
              value = value < 0 ? (-value << 1) | 1 : value << 1;
              let out = '';
              do {
                let digit = value & 31;
                value >>>= 5;
                if (value > 0) digit |= 32;
                out += BASE64[digit];
              } while (value > 0);
              return out;
            })
            .join('')
        )
        .join(',');
    })
    .join(';');
}

function lineStarts(code: string): number[] {
  const starts = [0];
  for (
    let at = code.indexOf('\n');
    at !== -1;
    at = code.indexOf('\n', at + 1)
  ) {
    starts.push(at + 1);
  }
  return starts;
}

function countAtOrBefore(sorted: readonly number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle]! <= value) low = middle + 1;
    else high = middle;
  }
  return low;
}

function shiftMappings(
  before: string,
  after: string,
  edits: readonly CodeEdit[],
  mappings: string
): string {
  const oldStarts = lineStarts(before);
  const newStarts = lineStarts(after);
  const ends = edits.map(([, end]) => end);
  const shifts = [0];
  for (const [start, end, text] of edits) {
    shifts.push(shifts[shifts.length - 1]! + text.length - (end - start));
  }
  const lines: Segment[][] = newStarts.map(() => []);
  decode(mappings).forEach((segments, line) => {
    const lineStart = oldStarts[line];
    if (lineStart === undefined) return;
    for (const segment of segments) {
      const offset = lineStart + segment[0];
      const passed = countAtOrBefore(ends, offset);
      const next = edits[passed];
      if (
        next !== undefined &&
        (next[0] < offset || (next[0] === offset && next[2] === ''))
      ) {
        continue;
      }
      const moved = offset + shifts[passed]!;
      const newLine = countAtOrBefore(newStarts, moved) - 1;
      lines[newLine]!.push([moved - newStarts[newLine]!, ...segment.slice(1)]);
    }
  });
  for (const line of lines) line.sort((a, b) => a[0] - b[0]);
  return encode(lines);
}

function identityMap(
  code: string,
  source: string,
  edits: readonly CodeEdit[]
): SourceMap {
  const starts = lineStarts(code);
  const columns = starts.map(() => new Set([0]));
  const offsets = [
    ...[...code.matchAll(/\w+|[^\w\s]/g)].map((match) => match.index),
    ...edits.flatMap(([start, end]) => [start, end]),
  ];
  for (const offset of offsets) {
    const line = countAtOrBefore(starts, offset) - 1;
    columns[line]!.add(offset - starts[line]!);
  }
  return {
    version: 3,
    sources: [source],
    names: [],
    mappings: encode(
      columns.map((set, line) =>
        [...set]
          .sort((a, b) => a - b)
          .map((column) => [column, 0, line, column])
      )
    ),
  };
}

export function editCode(
  code: string,
  edits: readonly CodeEdit[],
  map: SourceMap | null,
  source?: string
): MappedCode {
  if (edits.length === 0) return { code, map };
  const sorted = [...edits].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let edited = '';
  let cursor = 0;
  for (const [start, end, text] of sorted) {
    edited += code.slice(cursor, start) + text;
    cursor = end;
  }
  edited += code.slice(cursor);
  const base =
    map ?? (source === undefined ? null : identityMap(code, source, sorted));
  if (base === null) return { code: edited, map: null };
  return {
    code: edited,
    map: {
      ...base,
      mappings: shiftMappings(code, edited, sorted, base.mappings),
    },
  };
}

function originalAt(
  lines: readonly Segment[][],
  line: number,
  column: number
): Segment | undefined {
  const segments = lines[line] ?? [];
  let low = 0;
  let high = segments.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (segments[middle]![0]! <= column) low = middle + 1;
    else high = middle;
  }
  const found = segments[low - 1];
  return found !== undefined && found.length >= 4 ? found : undefined;
}

export function chainSourceMap(
  map: SourceMap,
  input: SourceMap | string | null | undefined
): SourceMap {
  if (input === null || input === undefined) return map;
  const previous =
    typeof input === 'string' ? (JSON.parse(input) as SourceMap) : input;
  const inputLines = decode(previous.mappings);
  const names: string[] = [];
  const nameIndex = new Map<string, number>();
  const nameOf = (name: string): number => {
    let index = nameIndex.get(name);
    if (index === undefined) {
      index = names.push(name) - 1;
      nameIndex.set(name, index);
    }
    return index;
  };
  const lines = decode(map.mappings).map((segments) => {
    const chainedLine: Segment[] = [];
    for (const segment of segments) {
      if (segment.length < 4) {
        chainedLine.push(segment);
        continue;
      }
      const origin = originalAt(inputLines, segment[2]!, segment[3]!);
      const last = chainedLine[chainedLine.length - 1];
      if (origin === undefined) {
        if (last !== undefined && last.length !== 1) {
          chainedLine.push([segment[0]!]);
        }
        continue;
      }
      const name =
        origin.length === 5
          ? previous.names[origin[4]!]
          : segment.length === 5
            ? map.names[segment[4]!]
            : undefined;
      const chained = [segment[0]!, origin[1]!, origin[2]!, origin[3]!];
      if (name !== undefined) chained.push(nameOf(name));
      if (
        last !== undefined &&
        last.length === chained.length &&
        last.every((field, index) => index === 0 || field === chained[index])
      ) {
        continue;
      }
      chainedLine.push(chained);
    }
    return chainedLine;
  });
  const result: SourceMap = {
    version: 3,
    sources: previous.sources,
    names,
    mappings: encode(lines),
  };
  if (map.file !== undefined) result.file = map.file;
  if (previous.sourceRoot) result.sourceRoot = previous.sourceRoot;
  if (previous.sourcesContent) result.sourcesContent = previous.sourcesContent;
  if (previous.ignoreList) result.ignoreList = previous.ignoreList;
  if (previous.x_google_ignoreList) {
    result.x_google_ignoreList = previous.x_google_ignoreList;
  }
  return result;
}
