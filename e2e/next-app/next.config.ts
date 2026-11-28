import { withAnimus } from '@animus-ui/next-plugin';

export default withAnimus({
  verbose: true,
  system: './src/ds.ts',
  exclude: ['dist', '.test.', '.spec.', 'prefixed-variant'],
})({
  transpilePackages: ['@animus-ui/test-ds'],
});
