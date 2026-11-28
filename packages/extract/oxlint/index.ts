import { eslintCompatPlugin } from '@oxlint/plugins';

import {
  diagnosticsErrorRule,
  diagnosticsInfoRule,
  diagnosticsWarnRule,
} from './diagnostics';
import { noRawTokenValueRule } from './no-raw-token-value';
import { noUnusedVariantRule } from './no-unused-variant';
import { propOrderRule } from './prop-order';

const animusPlugin = eslintCompatPlugin({
  meta: { name: 'animus' },
  rules: {
    'prop-order': propOrderRule,
    'diagnostics-error': diagnosticsErrorRule,
    'diagnostics-warn': diagnosticsWarnRule,
    'diagnostics-info': diagnosticsInfoRule,
    'no-raw-token-value': noRawTokenValueRule,
    'no-unused-variant': noUnusedVariantRule,
  },
});

export default animusPlugin;
