import { defineRule } from '@oxlint/plugins';

import {
  decodeDiagnosticsFile,
  DIAGNOSTICS_SCHEMA_VERSION,
} from '../session/lint-files';
import { DIAGNOSTICS_ARTIFACT } from '../session/session-paths';
import { freshEntry } from './artifact';

import type { LintDiagnostic, LintLevel } from '../session/lint-files';
import type { Context, LineColumn } from '@oxlint/plugins';

type Located = { start: LineColumn; end?: LineColumn };

export function located(
  context: Context,
  diagnostic: Pick<LintDiagnostic, 'line' | 'column' | 'value'>
): Located | null {
  const { text, hasBOM } = context.sourceCode;
  let offset = 0;
  for (let line = 1; line < diagnostic.line; line++) {
    const newline = text.indexOf('\n', offset);
    if (newline === -1) return null;
    offset = newline + 1;
  }
  let characters =
    diagnostic.column - 1 - (hasBOM && diagnostic.line === 1 ? 1 : 0);
  for (const character of text.slice(offset)) {
    if (characters <= 0 || character === '\n') break;
    offset += character.length;
    characters--;
  }
  if (characters > 0) return null;
  const start = context.sourceCode.getLocFromIndex(offset);
  const { value } = diagnostic;
  return value !== null && text.startsWith(value, offset)
    ? { start, end: context.sourceCode.getLocFromIndex(offset + value.length) }
    : { start };
}

const DESCRIPTIONS = {
  error: 'error',
  warn: 'warning',
  info: 'information',
} satisfies Record<LintLevel, string>;

function diagnosticsRule(level: LintLevel) {
  return defineRule({
    meta: {
      type: 'problem',
      docs: {
        description: `Report the Animus extractor's ${DESCRIPTIONS[level]} diagnostics for this file, as of the last build that wrote ${DIAGNOSTICS_ARTIFACT}.`,
      },
      schema: [],
    },
    createOnce(context) {
      return {
        Program() {
          const fresh = freshEntry(
            context,
            DIAGNOSTICS_ARTIFACT,
            DIAGNOSTICS_SCHEMA_VERSION,
            decodeDiagnosticsFile
          );
          for (const diagnostic of fresh?.entry.diagnostics ?? []) {
            if (diagnostic.level !== level) continue;
            const loc = located(context, diagnostic);
            if (loc !== null)
              context.report({ loc, message: diagnostic.message });
          }
        },
      };
    },
  });
}

export const diagnosticsErrorRule = diagnosticsRule('error');
export const diagnosticsWarnRule = diagnosticsRule('warn');
export const diagnosticsInfoRule = diagnosticsRule('info');
