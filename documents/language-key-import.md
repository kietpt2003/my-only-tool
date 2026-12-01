# Upload language keys (For CS)

Open **For CS → Upload Language Keys → Partner Hub**. Select a country, then select one of that country's languages, choose the import file and upload. Upload requires a Partner Hub Bearer token. The viewer shows an optional token field and sends Authorization only when a token is supplied. Country/language dropdown requests remain anonymous. Tokens stay in form memory and are discarded on unmount. Changing the country clears the previous language; pending lookup requests are canceled when selections, Setup URL or app change.

Open **For CS → View Language Keys → Partner Hub** to view current server keys. Choose **Chọn môi trường trên App**, select country and language, then click **Xem danh sách**. Results show group, key and translated value, with search, optional group filtering, 50 rows per page and a reload button. Changing source selections clears existing results and aborts pending requests. This API returns current translations, not upload-file history.

Both upload's former Setup URL field and the viewer's API URL field use the same app environment selector: Dev, Staging, UAT, Production and Khác. Dev uses `dev-auth`, Staging uses `uat-replica-auth`, UAT uses `uat-auth`, and Production uses `production-auth` from the proxy registry. Every option includes its API URL, and the selected URL appears as a clickable link beside the dropdown. Khác shows a required URL input with placeholder `Vui lòng nhập API sử dụng dưới app` and preserves that input when switching away and back.

The app environment selection is independent of the upload's **Địa chỉ API** input. It only supplies country/language lookups during upload; the Admin upload target remains exactly what the user entered, with no automatic synchronization or matching validation. During viewing, the selected app API also supplies keyword reads. Each provider/viewer can customize its `appEnvironments` list independently.

The **Xuất JS** and **Xuất Excel** buttons export all loaded keys for the chosen language, regardless of search, group filter or current page. They call the tool backend, not the Partner Hub admin API. A single language group produces a flat `export default` JS object or the existing two-column Excel template (`Key`, `Propose Content`). If a provider returns multiple groups, JS nests dictionaries by group and Excel creates one sheet per group with the original group name in an additional column.

## Export API

The paired backend source is `/Users/kietpt2003/SOURCE/ConvertLocaleKeyToExcel`.

- `POST /api/convert-key/export-language-keys` (the tool's existing login required).
- JSON payload: `{ format: 'js' | 'xlsx', rows: [{ group, key, value }], fileName?: string }`.
- Response: downloadable binary attachment with `Content-Disposition`; no Blob upload or public download URL is needed.
- Accepts up to 50,000 rows within a 4 MB JSON body; duplicate keys inside the same group and malformed data return HTTP 400. Keys in different groups are preserved independently.
- Reuses the existing server JS/Excel generators. JS serialization now supports punctuation in keys, exact string contents and own `__proto__` keys.
- Deploy both backend and frontend for this new API. Existing JS-to-Excel / Excel-to-JS endpoints remain available.

Configured API bases use fixed-target proxies in `webpack.config.js` (local) and `vercel.json` (deployment). Enter a configured base URL in the form and it resolves to its proxy automatically, including URLs with a trailing slash. Unknown API base URLs use direct requests and require CORS. The form exposes separate upload and Setup URLs to keep environments explicit.

## Environment proxy configuration

The source of truth is `src/config/partnerHubProxies.json`. The browser resolver and webpack use this registry directly. After editing the registry, run `yarn generate:partner-hub-proxies` to update the checked-in Vercel rewrites, then restart the local server or redeploy Vercel.

| Environment | Service | Proxy base path | Upstream base URL |
| --- | --- | --- | --- |
| DEV | Auth | `/external-api/partner-hub-auth` | `https://api-dev.estuary.solutions/deheus-dealer-portal-auth-api` |
| DEV | Main | `/external-api/partner-hub-dev-main` | `https://api-dev.estuary.solutions/deheus-dealer-portal-main-api` |
| DEV | Media | `/external-api/partner-hub-dev-media` | `https://api-dev.estuary.solutions/deheus-dealer-portal-media-api/v1` |
| Production | Auth | `/external-api/partner-hub-production-auth` | `https://deheus-dhph-api.deheus-apps.com/auth-api` |
| Production | Main | `/external-api/partner-hub-production-main` | `https://deheus-dhph-api.deheus-apps.com/main-api` |
| Production | Media | `/external-api/partner-hub-production-media` | `https://deheus-dhph-api.deheus-apps.com/media-api` |
| UAT replica | Auth | `/external-api/partner-hub-uat-replica-auth` | `https://api-dev.estuary.solutions/deheus-dealer-portal-auth-api-uat-replica` |
| UAT | Auth | `/external-api/partner-hub-uat-auth` | `https://api-dev.estuary.solutions/deheus-dealer-portal-auth-api-uat` |
| UAT / UAT replica | Main | `/external-api/partner-hub-uat-main` | `https://api-dev.estuary.solutions/deheus-dealer-portal-main-api-uat` |
| UAT / UAT replica | Media | `/external-api/partner-hub-uat-media` | `https://api-dev.estuary.solutions/deheus-dealer-portal-media-api-uat/v1` |
| DEV | Admin upload | `/external-api/partner-hub` | `https://api-dev.estuary.solutions/deheus-dealer-portal-admin-api` |
| Staging | Admin upload | `/external-api/partner-hub-staging-admin` | `https://api-staging.estuary.solutions/deheus-dealer-portal-admin-api` |
| UAT | Admin upload | `/external-api/partner-hub-uat-admin` | `https://api-staging.estuary.solutions/deheus-dealer-portal-admin-api-uat` |

All service paths and query parameters under each configured proxy are forwarded. Media API prefixes preserve `/v1` exactly where supplied; production media has no added `/v1`. `resolvePartnerHubApiBaseUrl` in `src/services/partnerHubProxy.ts` can also be used by future Main/Media callers.

For staging uploads, enter `https://api-staging.estuary.solutions/deheus-dealer-portal-admin-api` in the upload API field. For UAT uploads, use `https://api-staging.estuary.solutions/deheus-dealer-portal-admin-api-uat`. Each resolves to its own Admin proxy. Choose the corresponding Setup API environment separately.

## Verified Partner Hub contract

Source: https://api-dev.estuary.solutions/deheus-dealer-portal-admin-api/swagger/v1/swagger.json (read 2026-12-01), tag `Default - MasterImport`.

- Server: `/deheus-dealer-portal-admin-api`.
- `POST /v1/master-import/{country_id}/languages/{language_id}/key-words`: UUID path parameters, multipart binary field `formFile`. Requires the Partner Hub Bearer token entered in the upload form.
- Response: `ApiResponse` with `status_code` and nullable `message`. A successful HTTP response alone does not establish application success. The response has no import job ID.
- `GET /v1/master-import/templates?template=...`: `ImportTemplate` contains numeric values `1, 2`, without names or descriptions. No template is automatically selected because the language-key mapping is not documented.
- `GET /v1/master-import/files` and `GET /v1/master-import/files/{import_file_id}`: import tracking. `ImportKind` only declares `1`, without a name. These endpoints are not assumed to track language-key uploads.
- The other MasterImport operations cover products and volume targets; they are outside this language-key feature.
- The admin document has no file extension/size constraints or spreadsheet column schema. No guessed template or worksheet validation is applied.

Setup source: https://api-dev.estuary.solutions/deheus-dealer-portal-auth-api/swagger/v1/swagger.json, tag `Default - Setup`.

- `GET /v1/setup/countries`: maps `data[].id` to option values and `name` / `key` to labels.
- `GET /v1/setup/countries/{country_id}/languages`: language options for the selected country using the same fields.
- Both endpoints were called without credentials and returned `status_code: 200` on 2026-12-01. The DEV country list contained Serbia, with five languages. Values are fetched at runtime and are not hardcoded.
- `GET /v1/setup/countries/{country_id}/languages/{language_id}/keywords`: used by the viewer. `data` is a dictionary of dictionaries; the outer key is retained as `group`, and each inner pair becomes `{ group, key, value }`. Null dictionaries represent no rows. Empty string translations are preserved; malformed values produce an error. The Bearer token is optional: when filled, it is sent in Authorization; otherwise the request stays anonymous. The request uses `cache: no-store` for reloads.

## Add another app

1. Add a provider under `src/features/tools/language-import/providers` implementing `LanguageImportProvider`.
2. Define its own Swagger URL, default API URL, fields, validators and optional accepted file types. For dropdowns, provide `loadOptions` and optional `dependsOn`. A separate lookup service can use `defaultLookupBaseUrl`.
3. Implement `upload` with that app's authentication, requests and response handling. Keep external credentials separate from the tool's `axiosClient` and `app_token`.
4. Register the provider in `providers/index.ts`. The app selector and form fields use the registry; API paths and multipart field names belong in the provider.

To support viewing keys, add an optional `viewer` configuration to the app provider. Define its own `defaultBaseUrl`, `swaggerUrl`, `description`, `fields` and `fetchKeys` adapter. The adapter maps that app's response to `LanguageKeyRow[]` (`group`, `key`, `value`). Use `showBearerToken: true` for an optional token field, or `requiresBearerToken: true` for a mandatory one, customize `groupLabel`, or provide `renderRows` to replace the result table. Providers without `viewer` remain available for upload and are excluded from the viewer's app selector. Upload and viewing can use different fields, credentials, endpoints and response schemas.

Exports use the common backend by default. An app can override `viewer.exportKeys` to use a custom export protocol; the callback receives format, all loaded rows, filename and cancellation signal. Respect the signal before triggering a download when the selected app/language changes.

`LanguageFieldControl` is shared by upload and viewing to handle dependent dropdown loading, errors, retries and cancellation.

If the new server needs a proxy, add its base URL and unique proxy path to the registry and regenerate Vercel routes. Proxy destinations are fixed in the registry.

The shared form supports a single-file upload, optional credentials (`requiresBearerToken`), text fields and dependent API dropdowns with loading, empty, error and retry states. Extend the provider contract and form when a future app needs different controls or multiple steps; do not force its API into Partner Hub's protocol.

## Validation

`yarn node --test tests/languageImport.test.cjs` verifies requests using mocked fetch, including required upload authorization, optional viewer authorization, country/language requests, UUID validation, empty/malformed data, HTTP/application errors and cancellation. A real import still requires an agreed import file.

The contract tests check all 13 configured services against both webpack forwarding and generated Vercel rewrites, including query strings, trailing slashes and environment isolation. Setup tests cover the four Auth bases without credentials. Earlier Chrome checks passed dependent dropdown loading, country-change reset and ignoring stale responses.

Viewer tests cover grouped response mapping across the four Auth environments, preserving duplicate keys in different groups, empty values, null/empty results, malformed data, application errors, correct country/language IDs, optional viewer authorization and required upload authorization.

Export validation: 14 web tests and five backend tests passed, along with TypeScript in both repos and the production web build. A Chrome fixture used 1,249 real Partner Hub keys and the real export controller on an isolated test server with a test credential; both JS and XLSX attachments contained all keys despite an active search. It also checked export errors and cancellation on language changes. No production export or deployment was performed.

Production Vercel routing and an actual file import remain unverified until deployment and a valid import file are available.

Bearer-token update: 15 web tests and TypeScript passed. A Chrome mock fixture verified that upload requires a token, the viewer permits an empty token, filled tokens are normalized and forwarded, and country/language dropdown requests remain anonymous.
