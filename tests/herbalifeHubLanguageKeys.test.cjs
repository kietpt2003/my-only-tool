const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const proxies = require('../src/config/partnerHubProxies.json');
const country = '69e0762b-5391-4c58-9b58-732fe8dda919';
const language = '82470306-c842-4b12-89af-0948bb365778';
function load(fetch) {
  const cache = {};
  function module(name) {
    if (cache[name]) return cache[name];
    const filename = name === 'resolver' ? 'src/services/partnerHubProxy.ts' : `src/features/tools/language-import/providers/${name}.ts`;
    const exports = {}; cache[name] = exports;
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', filename), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
    vm.runInNewContext(code, { exports, fetch, FormData, URL, encodeURIComponent, require: id => {
      if (id === '@/config/partnerHubProxies.json') return proxies;
      if (id === '@/services/partnerHubProxy') return module('resolver');
      if (id === './partnerHub') return module('partnerHub');
      if (id === './herbalifeHub') return module('herbalifeHub');
      throw new Error('Unexpected dependency: ' + id);
    } });
    return exports;
  }
  return { ...module('herbalifeHub'), registry: module('index') };
}
const json = data => new Response(JSON.stringify({ status_code: 200, data }));
const request = extra => ({ baseUrl: 'https://hbl-ncapp-api.estuary.solutions/auth-api-dev/', values: { country_id: country, language_id: language }, signal: new AbortController().signal, ...extra });

test('Herbalife Hub is a viewer-only app with exactly the supplied environment URLs', () => {
  const api = load(() => { throw new Error('must not fetch'); });
  assert.deepEqual(JSON.parse(JSON.stringify(api.herbalifeHubEnvironments)), [
    { id: 'dev', label: 'Dev', apiUrl: 'https://hbl-ncapp-api.estuary.solutions/auth-api-dev' },
    { id: 'staging', label: 'Staging', apiUrl: 'https://hbl-ncapp-api.estuary.solutions/auth-api-uat' },
    { id: 'production', label: 'Production', apiUrl: 'https://id-api.herbalifehub.com/auth' },
  ]);
  assert.ok(api.registry.languageViewerProviders.some(app => app.id === 'herbalife-hub' && app.name === 'Herbalife Hub'));
  assert.ok(!api.registry.languageImportProviders.some(app => app.id === 'herbalife-hub'));
  assert.ok(api.registry.languageViewerProviders.some(app => app.id === 'partner-hub'));
});

test('all three environments load country, language and key-words through their exact same-origin proxy routes', async () => {
  const urls = [];
  const api = load(async (url, options) => {
    urls.push(url);
    assert.equal(options.method || 'GET', 'GET'); assert.equal(options.credentials, 'omit'); assert.equal(options.redirect, 'error'); assert.equal(options.headers.Authorization, undefined);
    assert.ok(options.signal instanceof AbortSignal);
    if (url.endsWith('/countries')) return json([{ id: country, name: 'Indonesia', key: 'ID' }]);
    if (url.endsWith('/languages')) return json([{ id: language, name: 'English', key: 'EN' }]);
    return json({ EN: { example: 'Example value', empty: '' } });
  });
  for (const environment of api.herbalifeHubEnvironments) {
    const viewer = api.herbalifeHubViewerProvider.viewer;
    const req = request({ baseUrl: environment.apiUrl + '/' });
    const countries = await viewer.fields[0].loadOptions({ baseUrl: req.baseUrl, signal: req.signal });
    const languages = await viewer.fields[1].loadOptions({ baseUrl: req.baseUrl, parentValue: country, signal: req.signal });
    assert.equal(countries[0].label, 'Indonesia (ID)'); assert.equal(languages[0].value, language);
    const rows = await viewer.fetchKeys(req);
    assert.deepEqual(JSON.parse(JSON.stringify(rows)), [{ group: 'EN', key: 'example', value: 'Example value' }, { group: 'EN', key: 'empty', value: '' }]);
    const proxy = `/external-api/herbalife-hub-${environment.id}`;
    assert.deepEqual(urls.splice(0), [`${proxy}/v1/setup/countries`, `${proxy}/v1/setup/countries/${country}/languages`, `${proxy}/v1/setup/${country}/languages/${language}/key-words`]);
  }
});

test('viewer supports custom URLs and optional Bearer credentials without changing the API route', async () => {
  const api = load(async (url, options) => {
    assert.equal(url, `https://custom.example.test/auth/v1/setup/${country}/languages/${language}/key-words`);
    assert.equal(options.headers.Authorization, 'Bearer test-token'); assert.equal(options.cache, 'no-store'); return json({ EN: {} });
  });
  await api.fetchHerbalifeHubKeywords(request({ baseUrl: 'https://custom.example.test/auth/', token: ' Bearer test-token ' }));
});

test('rejects invalid identifiers, credentials and unsafe URLs before requesting data', async () => {
  const api = load(() => { throw new Error('must not fetch'); });
  for (const values of [{ country_id: 'ID', language_id: language }, { country_id: country, language_id: 'EN' }]) await assert.rejects(api.fetchHerbalifeHubKeywords(request({ values })), /hợp lệ/);
  await assert.rejects(api.fetchHerbalifeHubKeywords(request({ token: 'invalid token' })), /token/);
  for (const baseUrl of ['http://external.example.test', 'https://user:pass@example.test', 'https://example.test?secret=yes']) await assert.rejects(api.fetchHerbalifeHubKeywords(request({ baseUrl })), /API/);
});

test('handles empty data and rejects malformed dictionaries or HTTP/application errors', async () => {
  for (const data of [null, {}]) assert.equal((await load(async () => json(data)).fetchHerbalifeHubKeywords(request())).length, 0);
  for (const data of [[], { EN: 'invalid' }, { EN: { example: 1 } }]) await assert.rejects(load(async () => json(data)).fetchHerbalifeHubKeywords(request()), /không hợp lệ/);
  await assert.rejects(load(async () => new Response(JSON.stringify({ status_code: 422, message: 'Invalid language' }))).fetchHerbalifeHubKeywords(request()), /Invalid language/);
  await assert.rejects(load(async () => new Response(JSON.stringify({ message: 'Denied' }), { status: 403 })).fetchHerbalifeHubKeywords(request()), /Denied/);
});

test('propagates cancellation without retrying', async () => {
  let calls = 0;
  const controller = new AbortController(); controller.abort();
  const api = load(async (_url, options) => { calls++; options.signal.throwIfAborted(); });
  await assert.rejects(api.fetchHerbalifeHubKeywords(request({ signal: controller.signal })), { name: 'AbortError' });
  assert.equal(calls, 1);
});


test('language and keyword requests follow country api_auth_uri while countries stay on the selected environment', async () => {
  const urls = [];
  const target = 'https://ph-api.herbalifehub.com/auth';
  const proxy = proxies.find(item => item.target === target).proxyPath;
  const api = load(async (url) => {
    urls.push(url);
    if (url.endsWith('/countries')) return json([{ id: country, name: 'Philippines', key: 'PHL', api_auth_uri: target + '/' }]);
    if (url.endsWith('/languages')) return json([{ id: language, name: 'English', key: 'EN' }]);
    return json({ EN: { example: 'Country-specific key' } });
  });
  const baseUrl = 'https://id-api.herbalifehub.com/auth';
  const signal = new AbortController().signal;
  await api.fetchHerbalifeHubCountries(baseUrl, signal);
  await api.fetchHerbalifeHubLanguages(baseUrl, country, signal);
  await api.fetchHerbalifeHubKeywords(request({ baseUrl }));
  assert.deepEqual(urls, [
    '/external-api/herbalife-hub-production/v1/setup/countries',
    `${proxy}/v1/setup/countries/${country}/languages`,
    `${proxy}/v1/setup/${country}/languages/${language}/key-words`,
  ]);
  // Identical UUIDs in another environment must not reuse Production routing.
  await api.fetchHerbalifeHubKeywords(request());
  assert.equal(urls.at(-1), `/external-api/herbalife-hub-dev/v1/setup/${country}/languages/${language}/key-words`);
});

test('HTML proxy errors include HTTP status rather than exposing a JSON parser exception', async () => {
  const api = load(async () => new Response('<!DOCTYPE html><html>Not found</html>', { status: 404 }));
  await assert.rejects(api.fetchHerbalifeHubCountries(request().baseUrl, request().signal), /HTTP 404.*proxy/);
});
