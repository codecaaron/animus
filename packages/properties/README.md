# @animus-ui/properties

CSS property data and a CSS tokenizer used by `@animus-ui/core`, `@animus-ui/extract` and `@animus-ui/cli`, which depend on it.

## Install

```bash
npm install @animus-ui/properties
```

## Usage

```ts
import { isUnitlessProperty } from '@animus-ui/properties';

isUnitlessProperty('opacity'); // true
isUnitlessProperty('width'); // false
```

Source: https://github.com/codecaaron/animus

## License

MIT
