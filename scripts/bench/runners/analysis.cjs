const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');

const [extractDir, inputPath] = process.argv.slice(2);
const native = require(extractDir);
const { config, files, evidence } = JSON.parse(readFileSync(inputPath, 'utf8'));

const engine = new native.ExtractEngine(config);
const start = process.hrtime.bigint();
if ('prepare' in engine) engine.prepare(files);
const hostManifestJson =
  'analyzePrepared' in engine
    ? engine.analyzePrepared(evidence ?? undefined)
    : engine.analyze(files, evidence ?? undefined);
const ms = Number(process.hrtime.bigint() - start) / 1e6;
const manifestJson =
  'fullManifestJson' in engine ? engine.fullManifestJson() : hostManifestJson;

const { timing: _timing, ...manifest } = JSON.parse(manifestJson);
process.stdout.write(
  `${JSON.stringify({
    ms,
    receipt: {
      components: Object.keys(manifest.components ?? {}).length,
      cssBytes: Buffer.byteLength(manifest.css ?? ''),
      diagnostics: (manifest.diagnostics ?? []).length,
      manifestDigest: createHash('sha256')
        .update(JSON.stringify(manifest))
        .digest('hex'),
    },
  })}\n`
);
