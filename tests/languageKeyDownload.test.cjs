const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/features/tools/language-import/downloadLanguageKeys.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const rows = Array.from({ length: 1249 }, (_, index) => ({ group: 'EN', key: `key_${index}`, value: `Value ${index}` }));
const request = () => ({ format: 'js', rows, fileName: 'partner-hub-language-keys', signal: new AbortController().signal });

function load(exportLanguageKeys) {
  const exports = {};
  const state = { clicks: 0, added: 0, removed: 0, timers: [], revoked: [], anchor: null };
  vm.runInNewContext(compiled, {
    exports, Blob,
    require: name => { assert.equal(name, '@/services/apiTools'); return { apiTools: { exportLanguageKeys } }; },
    URL: { createObjectURL: () => 'blob:test-export', revokeObjectURL: url => state.revoked.push(url) },
    document: {
      body: { appendChild: () => state.added++ },
      createElement: tag => {
        assert.equal(tag, 'a');
        state.anchor = { click: () => state.clicks++, remove: () => state.removed++ };
        return state.anchor;
      },
    },
    window: { setTimeout: fn => state.timers.push(fn) },
  });
  return { ...exports, state };
}

test('downloads the complete supplied dataset with server filename and cleans up the object URL', async () => {
  const api = load(async (payload, signal) => {
    assert.equal(payload.rows.length, 1249);
    assert.equal(payload.format, 'js');
    assert.ok(signal instanceof AbortSignal);
    return { data: new Blob(['export default {};']), headers: { 'content-disposition': 'attachment; filename="partner-hub-language-keys-EN.js"' } };
  });
  await api.downloadLanguageKeys(request());
  assert.equal(api.state.anchor.download, 'partner-hub-language-keys-EN.js');
  assert.equal(api.state.clicks, 1);
  assert.equal(api.state.removed, 1);
  api.state.timers.forEach(fn => fn());
  assert.deepEqual(api.state.revoked, ['blob:test-export']);
});

test('canceled exports never trigger a stale file download', async () => {
  const controller = new AbortController();
  const api = load(async () => {
    controller.abort();
    return { data: new Blob(['old file']), headers: {} };
  });
  await api.downloadLanguageKeys({ ...request(), signal: controller.signal });
  assert.equal(api.state.added, 0);
  assert.equal(api.state.clicks, 0);
});

test('JSON errors returned as a blob are shown to the user', async () => {
  const api = load(async () => {
    throw { response: { data: new Blob([JSON.stringify({ message: 'Duplicate key in the same language group.' })]) } };
  });
  await assert.rejects(api.downloadLanguageKeys(request()), /Duplicate key/);
  assert.equal(api.state.clicks, 0);
});
