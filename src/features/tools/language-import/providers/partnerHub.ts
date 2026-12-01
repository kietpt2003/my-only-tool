import type { LanguageImportField, LanguageImportOption, LanguageImportProvider, LanguageImportRequest, LanguageImportResult, LanguageKeyRow } from '../types';
import { partnerHubAppEnvironments, resolvePartnerHubApiBaseUrl } from '@/services/partnerHubProxy';

const defaultBaseUrl = 'https://api-dev.estuary.solutions/deheus-dealer-portal-admin-api';
const defaultLookupBaseUrl = 'https://api-dev.estuary.solutions/deheus-dealer-portal-auth-api';

function bearerHeaders(value: string | undefined, required: boolean): Record<string, string> {
  const token = (value || '').trim().replace(/^Bearer(?:\s+|$)/i, '').trim();
  if (!token && required) throw new Error('Vui lòng nhập Bearer token của Partner Hub.');
  if (/\s/.test(token)) throw new Error('Bearer token không hợp lệ.');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const validateUuid = (value: string): string | undefined =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
    ? undefined
    : 'Vui lòng nhập ID đúng định dạng UUID.';

export function normalizeApiBaseUrl(value: string): string {
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new Error('Địa chỉ API phải dùng HTTPS (HTTP chỉ dùng cho localhost).');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Địa chỉ API không được chứa tài khoản, query hoặc fragment.');
  }
  return url.href.replace(/\/+$/, '');
}

export async function uploadPartnerHubKeywords(request: LanguageImportRequest): Promise<LanguageImportResult> {
  const baseUrl = normalizeApiBaseUrl(request.baseUrl);
  const authorization = bearerHeaders(request.token, true);
  for (const name of ['country_id', 'language_id']) {
    if (validateUuid(request.values[name] || '')) throw new Error(`${name} phải là UUID hợp lệ.`);
  }
  if (!request.file.size) throw new Error('File upload đang trống.');

  const body = new FormData();
  body.append('formFile', request.file);
  const countryId = encodeURIComponent(request.values.country_id.trim());
  const languageId = encodeURIComponent(request.values.language_id.trim());
  // Use an isolated request: the tool's app_token and logout interceptor belong
  // to a different service. Let the browser supply the multipart boundary.
  const uploadBaseUrl = resolvePartnerHubApiBaseUrl(baseUrl);
  const response = await fetch(`${uploadBaseUrl}/v1/master-import/${countryId}/languages/${languageId}/key-words`, {
    method: 'POST',
    headers: { Accept: 'application/json', ...authorization },
    body,
    signal: request.signal,
    credentials: 'omit',
    redirect: 'error',
  });
  const text = await response.text();
  let result: { status_code?: number; message?: string } | undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object') result = parsed as typeof result;
  } catch { /* Some gateways return an HTML or plain-text error. */ }
  const message = typeof result?.message === 'string' ? result.message : '';
  if (!response.ok) {
    throw new Error(message || `Upload thất bại (HTTP ${response.status}).`);
  }
  if (typeof result?.status_code !== 'number') {
    throw new Error('API trả về dữ liệu không đúng ApiResponse trong Swagger. Hãy kiểm tra trên Partner Hub trước khi upload lại.');
  }
  if (result.status_code < 200 || result.status_code >= 300) {
    throw new Error(message || `Import thất bại (mã ${result.status_code}).`);
  }
  return { statusCode: result.status_code, message: message || 'API đã tiếp nhận file key ngôn ngữ.' };
}

async function fetchSetupOptions(baseUrl: string, path: string, signal: AbortSignal): Promise<LanguageImportOption[]> {
  const normalized = normalizeApiBaseUrl(baseUrl);
  const setupBaseUrl = resolvePartnerHubApiBaseUrl(normalized);
  const response = await fetch(`${setupBaseUrl}/v1/setup/${path}`, {
    headers: { Accept: 'application/json' }, signal, credentials: 'omit', redirect: 'error',
  });
  const result = await response.json();
  if (!response.ok || typeof result?.status_code !== 'number' || result.status_code < 200 || result.status_code >= 300) {
    throw new Error(typeof result?.message === 'string' ? result.message : `Không thể tải danh sách (HTTP ${response.status}).`);
  }
  if (result.data === null) return [];
  if (!Array.isArray(result.data)) throw new Error('API Setup trả về danh sách không hợp lệ.');
  return result.data.map((item: { id?: unknown; name?: unknown; key?: unknown }) => {
    if (!item || typeof item.id !== 'string' || validateUuid(item.id)) throw new Error('API Setup trả về ID không hợp lệ.');
    const name = typeof item.name === 'string' && item.name.trim() ? item.name : item.id;
    const key = typeof item.key === 'string' && item.key.trim() ? ` (${item.key})` : '';
    return { value: item.id, label: `${name}${key}` };
  });
}

export const fetchPartnerHubCountries = (baseUrl: string, signal: AbortSignal) => fetchSetupOptions(baseUrl, 'countries', signal);

export const fetchPartnerHubLanguages = (baseUrl: string, countryId: string, signal: AbortSignal) => {
  if (validateUuid(countryId)) throw new Error('Vui lòng chọn quốc gia hợp lệ.');
  return fetchSetupOptions(baseUrl, `countries/${encodeURIComponent(countryId.trim())}/languages`, signal);
};

export async function fetchPartnerHubKeywords(request: Omit<LanguageImportRequest, 'file'>): Promise<LanguageKeyRow[]> {
  const baseUrl = resolvePartnerHubApiBaseUrl(normalizeApiBaseUrl(request.baseUrl));
  const authorization = bearerHeaders(request.token, false);
  for (const name of ['country_id', 'language_id']) {
    if (validateUuid(request.values[name] || '')) throw new Error(`Vui lòng chọn ${name} hợp lệ.`);
  }
  const countryId = encodeURIComponent(request.values.country_id.trim());
  const languageId = encodeURIComponent(request.values.language_id.trim());
  const response = await fetch(`${baseUrl}/v1/setup/countries/${countryId}/languages/${languageId}/keywords`, {
    headers: { Accept: 'application/json', ...authorization }, signal: request.signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok || typeof result?.status_code !== 'number' || result.status_code < 200 || result.status_code >= 300) {
    throw new Error(typeof result?.message === 'string' ? result.message : `Không thể tải key ngôn ngữ (HTTP ${response.status}).`);
  }
  if (result.data === null) return [];
  if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) throw new Error('API trả về dữ liệu key ngôn ngữ không hợp lệ.');
  const rows: LanguageKeyRow[] = [];
  for (const [group, dictionary] of Object.entries(result.data)) {
    if (dictionary === null) continue;
    if (typeof dictionary !== 'object' || Array.isArray(dictionary)) throw new Error('API trả về nhóm key không hợp lệ.');
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value !== 'string') throw new Error('API trả về giá trị key không hợp lệ.');
      rows.push({ group, key, value });
    }
  }
  return rows;
}

const languageFields: LanguageImportField[] = [
  { id: 'country_id', label: 'Quốc gia', placeholder: 'Chọn quốc gia', validate: validateUuid,
    loadOptions: ({ baseUrl, signal }) => fetchPartnerHubCountries(baseUrl, signal) },
  { id: 'language_id', label: 'Ngôn ngữ', placeholder: 'Chọn ngôn ngữ', dependsOn: 'country_id', help: 'Danh sách ngôn ngữ theo quốc gia đã chọn.', validate: validateUuid,
    loadOptions: ({ baseUrl, parentValue, signal }) => fetchPartnerHubLanguages(baseUrl, parentValue, signal) },
];

export const partnerHubProvider: LanguageImportProvider = {
  id: 'partner-hub',
  name: 'Partner Hub',
  swaggerUrl: 'https://api-dev.estuary.solutions/deheus-dealer-portal-admin-api/swagger/index.html',
  defaultBaseUrl,
  defaultLookupBaseUrl,
  appEnvironments: partnerHubAppEnvironments,
  requiresBearerToken: true,
  description: 'Upload key ngôn ngữ cho một quốc gia và một ngôn ngữ trong Partner Hub.',
  fileHelp: 'Chọn file key theo mẫu import của Partner Hub. Swagger chưa mô tả cột dữ liệu hoặc giới hạn định dạng file.',
  fields: languageFields,
  upload: uploadPartnerHubKeywords,
  viewer: {
    showBearerToken: true,
    requiresBearerToken: false,
    defaultBaseUrl: defaultLookupBaseUrl,
    appEnvironments: partnerHubAppEnvironments,
    swaggerUrl: 'https://api-dev.estuary.solutions/deheus-dealer-portal-auth-api/swagger/index.html',
    description: 'Xem các key ngôn ngữ hiện có trên Partner Hub theo quốc gia và ngôn ngữ.',
    fields: languageFields,
    fetchKeys: fetchPartnerHubKeywords,
    groupLabel: 'Nhóm ngôn ngữ',
  },
};
