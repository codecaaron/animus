import { defineRule } from '@oxlint/plugins';

import { decodeUnusedFile, UNUSED_SCHEMA_VERSION } from '../session/lint-files';
import { UNUSED_ARTIFACT } from '../session/session-paths';
import { freshEntry } from './artifact';
import { located } from './diagnostics';

export const noUnusedVariantRule = defineRule({
  meta: {
    type: 'suggestion',
    docs: {
      description: `Report variant options, states and compounds that no render can select, as the last production build that wrote ${UNUSED_ARTIFACT} found them.`,
    },
    schema: [],
  },
  createOnce(context) {
    return {
      Program() {
        const fresh = freshEntry(
          context,
          UNUSED_ARTIFACT,
          UNUSED_SCHEMA_VERSION,
          decodeUnusedFile
        );
        for (const definition of fresh?.entry.unused ?? []) {
          const loc = located(context, {
            line: definition.line,
            column: definition.column,
            value:
              definition.kind === 'compound' ? 'compound' : definition.name,
          });
          if (loc !== null)
            context.report({ loc, message: definition.message });
        }
      },
    };
  },
});
