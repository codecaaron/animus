import {
  COMPONENT_SLOTS_KEPT,
  locationOf,
  SLOTS_KEPT,
  USAGE_UNPROVEN,
} from './manifest-diagnostics';

import type { ManifestComponentDescriptor } from './manifest-schema';

export interface SlotOpening {
  rule: string;
  file?: string;
  at?: number;
  line?: number;
  detail?: string;
}

export type SlotKeeper = SlotOpening & { owner: string };

export type OptionKeeper = SlotOpening & {
  axis: string;
  option: string | null;
};

export interface SlotProvenance {
  usage: SlotOpening[];
  owners: Record<string, SlotOpening[]>;
  props: Record<string, SlotKeeper[]>;
  components: Record<string, Record<string, SlotOpening[]>>;
  options?: Record<string, OptionKeeper[]>;
}

export function slotReasons(
  provenance: SlotProvenance,
  owner: string,
  openings: readonly SlotOpening[]
): SlotOpening[] {
  return openings.flatMap((opening) =>
    opening.rule === 'unproven-owner'
      ? (provenance.owners[owner] ?? [opening])
      : [opening]
  );
}

const OWNERS_SHOWN = 3;

const COMPONENTS_SHOWN = 5;

function place(opening: SlotOpening): string {
  const detail = opening.detail ? ` ${opening.detail}` : '';
  const at = opening.file
    ? ` at ${locationOf({ file: opening.file, line: opening.line })}`
    : '';
  return `${opening.rule}${detail}${at}`;
}

export function slotProvenanceLines(
  provenance: SlotProvenance,
  components: Record<string, ManifestComponentDescriptor>
): string[] {
  const props = Object.entries(provenance.props);
  const slots = Object.entries(provenance.components ?? {});
  if (props.length === 0 && slots.length === 0) return [];
  const keeping = (keeper: SlotKeeper): SlotOpening[] =>
    slotReasons(provenance, keeper.owner, [keeper]);
  const byRule = new Map<string, number>();
  for (const [, keepers] of props) {
    const rules = new Set(
      keepers.flatMap((keeper) => keeping(keeper).map(({ rule }) => rule))
    );
    for (const rule of rules) byRule.set(rule, (byRule.get(rule) ?? 0) + 1);
  }
  const counts = [...byRule]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([rule, count]) => `${rule} ${count}`)
    .join(', ');
  const lines = [
    `slots kept for ${props.length} system props; props each rule keeps: ${counts} [${SLOTS_KEPT}]`,
  ];
  const gaps = new Map<string, number>();
  for (const gap of provenance.usage) {
    const key = place(gap);
    gaps.set(key, (gaps.get(key) ?? 0) + 1);
  }
  for (const [key, count] of gaps) {
    lines.push(
      `usage not proven project-wide: ${key}${count > 1 ? ` (×${count})` : ''} [${USAGE_UNPROVEN}]`
    );
  }
  for (const [prop, keepers] of props) {
    const shown = keepers.slice(0, OWNERS_SHOWN).map((keeper) => {
      const name = components[keeper.owner]?.binding ?? keeper.owner;
      return `${name} (${keeping(keeper).map(place).join('; ')})`;
    });
    const more =
      keepers.length > OWNERS_SHOWN
        ? `, +${keepers.length - OWNERS_SHOWN} more`
        : '';
    lines.push(
      `slot '${prop}' kept by ${shown.join(', ')}${more} [${SLOTS_KEPT}]`
    );
  }
  if (slots.length === 0) return lines;
  const reasons = (owner: string, openings: SlotOpening[]): SlotOpening[] =>
    slotReasons(provenance, owner, openings);
  const slotsByRule = new Map<string, number>();
  let total = 0;
  for (const [owner, byProp] of slots) {
    for (const openings of Object.values(byProp)) {
      total += 1;
      const kept = new Set(reasons(owner, openings).map(({ rule }) => rule));
      for (const name of kept) {
        slotsByRule.set(name, (slotsByRule.get(name) ?? 0) + 1);
      }
    }
  }
  const slotCounts = [...slotsByRule]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([rule, count]) => `${rule} ${count}`)
    .join(', ');
  lines.push(
    `component slots kept: ${total} on ${slots.length} components; slots each rule keeps: ${slotCounts} [${COMPONENT_SLOTS_KEPT}]`
  );
  const largest = slots
    .map(([owner, byProp]) => [owner, Object.keys(byProp).length] as const)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, COMPONENTS_SHOWN);
  for (const [owner, count] of largest) {
    const name = components[owner]?.binding ?? owner;
    const why = [
      ...new Set(
        Object.values(provenance.components[owner]).flatMap((openings) =>
          reasons(owner, openings).map(place)
        )
      ),
    ];
    lines.push(
      `${name} keeps ${count} component slots (${why.join('; ')}) [${COMPONENT_SLOTS_KEPT}]`
    );
  }
  return lines;
}
