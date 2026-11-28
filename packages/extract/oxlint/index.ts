import { eslintCompatPlugin } from '@oxlint/plugins';

import { propOrderRule } from './prop-order';

const animusPlugin = eslintCompatPlugin({
  meta: { name: 'animus' },
  rules: {
    'prop-order': propOrderRule,
  },
});

export default animusPlugin;
