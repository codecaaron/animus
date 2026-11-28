import type * as Native from './crates/extractor/index';

declare namespace extractor {
  export type ExtractEngine = Native.ExtractEngine;
  export type EngineOptions = Native.EngineOptions;
  export type NapiSystemConfig = Native.NapiSystemConfig;
  export type NativeModule = typeof Native;
}

declare const extractor: unknown;

export = extractor;
