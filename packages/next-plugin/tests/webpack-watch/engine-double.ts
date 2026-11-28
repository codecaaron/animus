import { nativeFunctions } from '../../../extract/tests/native-functions';

import type { EngineApi } from '../../../extract/pipeline/engine-adapter';
import type { CannedEngineMocks } from './watch-session';

type SessionModule = typeof import('@animus-ui/extract/session');

export function engineDouble(
  mocks: CannedEngineMocks,
  extra: Partial<EngineApi> = {}
): () => EngineApi {
  return () => ({
    ...nativeFunctions(),
    extractModuleFacts: () => '{"files":{},"parseCount":0}',
    loadSystemModule: mocks.loadSystemModule,
    analyzeProject: mocks.analyzeProject,
    clearAnalysisCache: mocks.clearAnalysisCache,
    transformFile: mocks.transformFile,
    ...extra,
  });
}

export function sessionWithEngineDouble(
  actual: SessionModule,
  mocks: CannedEngineMocks,
  extra?: Partial<EngineApi>
): SessionModule {
  const engine = engineDouble(mocks, extra);
  class ExtractionSession extends actual.ExtractionSession {
    constructor(
      ...[options, host]: ConstructorParameters<typeof actual.ExtractionSession>
    ) {
      super(options, { ...host, engine });
    }
  }
  return { ...actual, ExtractionSession, engineApi: engine };
}
