const Module = require('node:module');
const { writeFileSync } = require('node:fs');

const out = process.env.ANIMUS_BENCH_CAPTURE;
const wrapped = new WeakSet();
const load = Module._load;

Module._load = function capture(request, parent, isMain) {
  const exports = load.call(this, request, parent, isMain);
  const Engine = exports?.ExtractEngine;
  if (out === undefined || Engine === undefined || wrapped.has(exports))
    return exports;
  wrapped.add(exports);
  exports.ExtractEngine = class extends Engine {
    constructor(config) {
      super(config);
      this.benchConfig = config;
    }
    prepare(files) {
      const prepared = super.prepare(files);
      this.benchFiles = files;
      return prepared;
    }
    analyzePrepared(evidence) {
      writeFileSync(
        out,
        JSON.stringify({
          config: this.benchConfig,
          files: this.benchFiles,
          evidence,
        })
      );
      return super.analyzePrepared(evidence);
    }
  };
  return exports;
};
