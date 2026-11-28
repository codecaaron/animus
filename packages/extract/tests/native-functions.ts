import { requireNativeEngine } from '../pipeline/native-resolution';

import type { EngineApi } from '../pipeline/engine-adapter';

export function nativeFunctions() {
  return { ...requireNativeEngine(), engineBuildId: () => '' };
}

export function fakeEngineApi(): EngineApi {
  const unset = (name: string) => (): never => {
    throw new TypeError(`the test's engine API sets no ${name}`);
  };
  return {
    ...nativeFunctions(),
    analyzeProject: unset('analyzeProject'),
    transformFile: unset('transformFile'),
    clearAnalysisCache: unset('clearAnalysisCache'),
  };
}
