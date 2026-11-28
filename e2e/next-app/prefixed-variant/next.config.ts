import { withAnimus } from '@animus-ui/next-plugin';

export default withAnimus({
  system: './ds.ts',
  root: __dirname,
  prefix: 'acme',
  prefixContextualVars: true,
  strict: true,
})({});
