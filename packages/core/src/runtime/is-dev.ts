declare const __ANIMUS_DEV__: boolean | undefined;

export const IS_DEV =
  typeof __ANIMUS_DEV__ === 'boolean'
    ? __ANIMUS_DEV__
    : (() => {
        try {
          if (
            typeof process !== 'undefined' &&
            typeof process.env === 'undefined'
          ) {
            return true;
          }
          return process.env.NODE_ENV !== 'production';
        } catch {
          return false;
        }
      })();
