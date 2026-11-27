import { expect, test } from 'vitest';

import {
  createClassResolver,
  createComponent,
  createComposedFamily,
} from '../src/runtime-entry';

// Contract: `@animus-ui/react/runtime` is the default runtime import, so it
// supplies every factory the extractor emits a call to. An extracted file
// imports them all from the one configured runtime: a factory missing here
// is an unresolved import in a consumer's build.
test('the React runtime entry supplies every factory extracted code imports', () => {
  expect(createComponent).toBeTypeOf('function');
  expect(createClassResolver).toBeTypeOf('function');
  expect(createComposedFamily).toBeTypeOf('function');
});
