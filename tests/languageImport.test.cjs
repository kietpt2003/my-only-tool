const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const proxies = require('../src/config/partnerHubProxies.json');

const resolverSource = fs.readFileSync(path.join(__dirname, '../src/services/partnerHubProxy.ts'), 'utf8');
const resolverCompiled = ts.transpileModule(resolverSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const resolver = {};
vm.runInNewContext(resolverCompiled, {
  exports: resolver,
  require: name => {
    assert.equal(name, '@/config/partnerHubProxies.json');
    return proxies;
  },
});

const source = fs.readFileSync(path.join(__dirname, '../src/features/tools/language-import/providers/partnerHub.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const country = '12345678-1234-1234-1234-123456789abc';
const language = 'abcdef12-1234-1234-1234-123456789abc';
const request = () => ({
  baseUrl: 'https://api.example.test/admin/', token: ' Bearer partner-token ',
  values: { country_id: ` ${country} `, language_id: language },
  file: new File(['key,value'], 'keys.xlsx'), signal: new AbortController().signal,
});
function load(fetch) {
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, fetch, FormData, URL, encodeURIComponent,
    require: name => {
      assert.equal(name, '@/services/partnerHubProxy');
      return resolver;
    },
  });
  return exports;
}

test('Partner Hub sends isolated multipart upload with the Swagger route and field', async () => {
  let calls = 0;
  const api = load(async (url, options) => {
    calls++;
    assert.equal(url, `https://api.example.test/admin/v1/master-import/${country}/languages/${language}/key-words`);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer partner-token');
    assert.equal(options.headers['Content-Type'], undefined);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual([...options.body.keys()], ['formFile']);
    assert.equal(options.body.get('formFile').name, 'keys.xlsx');
    assert.equal(await options.body.get('formFile').text(), 'key,value');
    return new Response(JSON.stringify({ status_code: 200, message: 'Imported' }));
  });
  const result = await api.uploadPartnerHubKeywords(request());
  assert.equal(result.message, 'Imported');
  assert.equal(result.statusCode, 200);
  assert.equal(calls, 1);
});

test('all configured environments resolve to the same proxy in the client, webpack and Vercel', () => {
  const webpackProxies = require('../webpack.config').devServer.proxy;
  const rewrites = require('../vercel.json').rewrites;
  assert.equal(proxies.length, 13);
  assert.equal(new Set(proxies.map(proxy => proxy.target)).size, proxies.length);
  assert.equal(new Set(proxies.map(proxy => proxy.proxyPath)).size, proxies.length);
  for (const proxy of proxies) {
    assert.equal(resolver.resolvePartnerHubApiBaseUrl(` ${proxy.target}/ `), proxy.proxyPath);
    const route = rewrites.find(route => route.source === `${proxy.proxyPath}/:path*`);
    assert.equal(route?.destination, `${proxy.target}/:path*`);
    const request = `${proxy.proxyPath}/example/file?page=2`;
    const matches = webpackProxies.filter(route => route.context(`${proxy.proxyPath}/example/file`));
    assert.equal(matches.length, 1, proxy.id);
    assert.equal(matches[0].target + matches[0].pathRewrite(request), `${proxy.target}/example/file?page=2`);
    assert.equal(matches[0].context(`${proxy.proxyPath}-other/example/file`), false);
  }
  assert.equal(resolver.resolvePartnerHubApiBaseUrl('https://unknown.example/auth/'), 'https://unknown.example/auth');
  assert.equal(rewrites.at(-1).destination, '/index.html');
});

test('each auth environment loads Setup through its own proxy', async () => {
  for (const proxy of proxies.filter(proxy => proxy.id.endsWith('-auth'))) {
    const urls = [];
    const api = load(async url => {
      urls.push(url);
      return new Response(JSON.stringify({ status_code: 200, data: [] }));
    });
    const signal = new AbortController().signal;
    await api.fetchPartnerHubCountries(`${proxy.target}/`, signal);
    await api.fetchPartnerHubLanguages(proxy.target, country, signal);
    assert.deepEqual(urls, [
      `${proxy.proxyPath}/v1/setup/countries`,
      `${proxy.proxyPath}/v1/setup/countries/${country}/languages`,
    ]);
  }
});

test('rejects unsafe URLs, invalid IDs and empty files before sending', async () => {
  const api = load(() => { throw new Error('must not send'); });
  for (const baseUrl of ['http://api.example.test', 'https://user:pass@example.test', 'https://example.test/?token=abc', 'https://example.test/#x']) {
    await assert.rejects(api.uploadPartnerHubKeywords({ ...request(), baseUrl }), /API/);
  }
  await assert.rejects(api.uploadPartnerHubKeywords({ ...request(), values: { country_id: 'VN', language_id: language } }), /country_id/);
  await assert.rejects(api.uploadPartnerHubKeywords({ ...request(), file: new File([], 'empty.xlsx') }), /trống/);
});

test('default DEV environment uses the fixed same-origin proxy', async () => {
  const api = load(async (url) => {
    assert.equal(url, `/external-api/partner-hub/v1/master-import/${country}/languages/${language}/key-words`);
    return new Response(JSON.stringify({ status_code: 202 }));
  });
  const result = await api.uploadPartnerHubKeywords({ ...request(), baseUrl: api.partnerHubProvider.defaultBaseUrl });
  assert.equal(result.statusCode, 202);
});

test('HTTP and application errors cannot be reported as success', async () => {
  const cases = [
    [401, { status_code: 401, message: 'Denied' }, /Denied/],
    [200, { status_code: 422, message: 'Invalid worksheet' }, /Invalid worksheet/],
    [200, { message: 'unexpected' }, /ApiResponse/],
    [502, '<html>gateway error</html>', /HTTP 502/],
    [200, 'null', /ApiResponse/],
  ];
  for (const [status, body, error] of cases) {
    const api = load(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
    await assert.rejects(api.uploadPartnerHubKeywords(request()), error);
  }
});

test('Setup loads country and country-specific language options without credentials', async () => {
  const urls = [];
  const api = load(async (url, options) => {
    urls.push(url);
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.credentials, 'omit');
    return new Response(JSON.stringify({ status_code: 200, data: [{ id: country, name: 'Serbia', key: 'RS' }] }));
  });
  const signal = new AbortController().signal;
  const countries = await api.fetchPartnerHubCountries(api.partnerHubProvider.defaultLookupBaseUrl, signal);
  const languages = await api.fetchPartnerHubLanguages(api.partnerHubProvider.defaultLookupBaseUrl, country, signal);
  assert.equal(countries[0].value, country);
  assert.equal(countries[0].label, 'Serbia (RS)');
  assert.equal(languages[0].value, country);
  assert.deepEqual(urls, [
    '/external-api/partner-hub-auth/v1/setup/countries',
    `/external-api/partner-hub-auth/v1/setup/countries/${country}/languages`,
  ]);
  assert.equal(api.partnerHubProvider.requiresBearerToken, true);
  assert.equal(api.partnerHubProvider.viewer.showBearerToken, true);
  assert.equal(api.partnerHubProvider.viewer.requiresBearerToken, false);
});

test('Setup handles empty lists, API errors and malformed data', async () => {
  const signal = new AbortController().signal;
  const cases = [
    [{ status_code: 422, message: 'Invalid country' }, /Invalid country/],
    [{ status_code: 200, data: {} }, /danh sách/],
    [{ status_code: 200, data: [{ id: 'RS' }] }, /ID/],
  ];
  for (const [body, error] of cases) {
    const api = load(async () => new Response(JSON.stringify(body)));
    await assert.rejects(api.fetchPartnerHubCountries('https://example.test/auth', signal), error);
  }
  const api = load(async () => new Response(JSON.stringify({ status_code: 200, data: null })));
  assert.equal((await api.fetchPartnerHubCountries('https://example.test/auth', signal)).length, 0);
});

test('preserves cancellation and does not automatically retry uploads', async () => {
  let calls = 0;
  const api = load(async (_url, options) => {
    calls++;
    assert.equal(options.signal, signal);
    throw new DOMException('Aborted', 'AbortError');
  });
  const signal = new AbortController().signal;
  await assert.rejects(api.uploadPartnerHubKeywords({ ...request(), signal }), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('keyword viewer reads each Auth environment and preserves grouped keys and values', async () => {
  for (const proxy of proxies.filter(proxy => proxy.id.endsWith('-auth'))) {
    const signal = new AbortController().signal;
    const api = load(async (url, options) => {
      assert.equal(url, `${proxy.proxyPath}/v1/setup/countries/${country}/languages/${language}/keywords`);
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(options.credentials, 'omit');
      assert.equal(options.cache, 'no-store');
      assert.equal(options.signal, signal);
      return new Response(JSON.stringify({ status_code: 200, data: {
        EN: { same_key: 'Line 1\nLine 2', empty: '', markup: '<script>text</script>' },
        SR: { same_key: 'Other language' }, missing: null,
      } }));
    });
    const rows = await api.fetchPartnerHubKeywords({ baseUrl: `${proxy.target}/`, values: { country_id: country, language_id: language }, signal });
    assert.deepEqual(JSON.parse(JSON.stringify(rows)), [
      { group: 'EN', key: 'same_key', value: 'Line 1\nLine 2' },
      { group: 'EN', key: 'empty', value: '' },
      { group: 'EN', key: 'markup', value: '<script>text</script>' },
      { group: 'SR', key: 'same_key', value: 'Other language' },
    ]);
    assert.equal(api.partnerHubProvider.viewer.fetchKeys, api.fetchPartnerHubKeywords);
  }
});

test('upload requires a non-empty token while the keyword viewer accepts optional normalized credentials', async () => {
  const noSend = load(() => { throw new Error('must not send'); });
  for (const token of [undefined, '', '   ', 'Bearer ']) {
    await assert.rejects(noSend.uploadPartnerHubKeywords({ ...request(), token }), /nhập Bearer token/);
  }
  for (const token of ['a b', 'Bearer a\nb']) {
    await assert.rejects(noSend.uploadPartnerHubKeywords({ ...request(), token }), /không hợp lệ/);
    await assert.rejects(noSend.fetchPartnerHubKeywords({ ...request(), token }), /không hợp lệ/);
  }
  for (const [token, expected] of [[undefined, undefined], ['', undefined], ['   ', undefined], ['viewer-token', 'Bearer viewer-token'], [' Bearer viewer-token ', 'Bearer viewer-token']]) {
    const api = load(async (_url, options) => {
      assert.equal(options.headers.Authorization, expected);
      return new Response(JSON.stringify({ status_code: 200, data: {} }));
    });
    await api.fetchPartnerHubKeywords({ ...request(), token });
  }
});

test('keyword viewer handles no data and rejects malformed dictionaries and API failures', async () => {
  const query = { baseUrl: 'https://example.test/auth', values: { country_id: country, language_id: language }, signal: new AbortController().signal };
  for (const data of [null, {}]) {
    const api = load(async () => new Response(JSON.stringify({ status_code: 200, data })));
    assert.equal((await api.fetchPartnerHubKeywords(query)).length, 0);
  }
  const cases = [
    [{ status_code: 422, message: 'Invalid language' }, /Invalid language/],
    [{ status_code: 200, data: [] }, /không hợp lệ/],
    [{ status_code: 200, data: { EN: 'invalid' } }, /nhóm key/],
    [{ status_code: 200, data: { EN: { test: 123 } } }, /giá trị key/],
  ];
  for (const [body, error] of cases) {
    const api = load(async () => new Response(JSON.stringify(body)));
    await assert.rejects(api.fetchPartnerHubKeywords(query), error);
  }
  const api = load(() => { throw new Error('must not send'); });
  await assert.rejects(api.fetchPartnerHubKeywords({ ...query, values: { country_id: 'RS', language_id: language } }), /country_id/);
});
