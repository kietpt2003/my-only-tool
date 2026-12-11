import proxies from '@/config/partnerHubProxies.json';
import { resolvePartnerHubApiBaseUrl } from '@/services/partnerHubProxy';
import { normalizeApiBaseUrl, partnerHubProvider } from './partnerHub';
import type { LanguageKeyRow, LanguageImportField, LanguageImportOption, LanguageImportRequest, LanguageViewerProvider } from '../types';

export const herbalifeHubEnvironments = [
  { id: 'dev', label: 'Dev' },
  { id: 'staging', label: 'Staging' },
  { id: 'production', label: 'Production' },
].map(environment => {
  const proxy = proxies.find(entry => entry.id === `herbalife-hub-${environment.id}`);
  if (!proxy) throw new Error(`Missing Herbalife Hub API: ${environment.id}`);
  return { ...environment, apiUrl: proxy.target };
});

// Like the app's isAuth interceptor, use the selected country's api_auth_uri.
// Scope routing by bootstrap environment so the same UUID cannot mix Dev/UAT/Prod.
const countryApiUrls = new Map<string, Map<string, string>>();
const validateId = partnerHubProvider.viewer!.fields[0].validate;
function countryBaseUrl(baseUrl: string, countryId: string) {
  const bootstrap = normalizeApiBaseUrl(baseUrl);
  const countries = countryApiUrls.get(bootstrap);
  if (countries && !countries.has(countryId.trim())) throw new Error('Vui lòng chọn quốc gia trong môi trường hiện tại.');
  return countries?.get(countryId.trim()) || bootstrap;
}

async function readSetupResponse(baseUrl: string, path: string, signal: AbortSignal, authorization: Record<string, string> = {}) {
  const proxy = resolvePartnerHubApiBaseUrl(normalizeApiBaseUrl(baseUrl));
  const response = await fetch(`${proxy}/v1/setup/${path}`, {
    method: 'GET', headers: { Accept: 'application/json', ...authorization },
    signal, credentials: 'omit', redirect: 'error', cache: 'no-store',
  });
  let result;
  try { result = await response.json(); }
  catch {
    signal.throwIfAborted();
    throw new Error(`API Herbalife Hub không trả về JSON (HTTP ${response.status}). Vui lòng kiểm tra địa chỉ API và cấu hình proxy.`);
  }
  signal.throwIfAborted();
  if (!response.ok || typeof result?.status_code !== 'number' || result.status_code < 200 || result.status_code >= 300) {
    throw new Error(typeof result?.message === 'string' ? result.message : `Không thể tải dữ liệu Herbalife Hub (HTTP ${response.status}).`);
  }
  return result.data;
}

function setupOptions(data: any): LanguageImportOption[] {
  if (data === null) return [];
  if (!Array.isArray(data)) throw new Error('API Herbalife Hub trả về danh sách không hợp lệ.');
  return data.map(item => {
    if (!item || typeof item.id !== 'string' || validateId(item.id)) throw new Error('API Herbalife Hub trả về ID không hợp lệ.');
    const name = typeof item.name === 'string' && item.name.trim() ? item.name : item.id;
    return { value: item.id, label: `${name}${typeof item.key === 'string' && item.key.trim() ? ` (${item.key})` : ''}` };
  });
}

export async function fetchHerbalifeHubCountries(baseUrl: string, signal: AbortSignal) {
  const bootstrap = normalizeApiBaseUrl(baseUrl);
  const data = await readSetupResponse(bootstrap, 'countries', signal);
  const options = setupOptions(data);
  const routes = new Map<string, string>();
  for (const item of data || []) {
    routes.set(item.id, typeof item.api_auth_uri === 'string' && item.api_auth_uri.trim() ? normalizeApiBaseUrl(item.api_auth_uri) : bootstrap);
  }
  countryApiUrls.set(bootstrap, routes);
  return options;
}

export async function fetchHerbalifeHubLanguages(baseUrl: string, countryId: string, signal: AbortSignal) {
  if (validateId(countryId)) throw new Error('Vui lòng chọn quốc gia hợp lệ.');
  const data = await readSetupResponse(countryBaseUrl(baseUrl, countryId), `countries/${encodeURIComponent(countryId.trim())}/languages`, signal);
  return setupOptions(data);
}

export async function fetchHerbalifeHubKeywords(request: Omit<LanguageImportRequest, 'file'>): Promise<LanguageKeyRow[]> {
  for (const field of herbalifeHubFields) {
    if (field.validate(request.values[field.id] || '')) throw new Error(`Vui lòng chọn ${field.label.toLowerCase()} hợp lệ.`);
  }
  const token = (request.token || '').trim().replace(/^Bearer(?:\s+|$)/i, '').trim();
  if (/\s/.test(token)) throw new Error('Bearer token không hợp lệ.');
  const country = encodeURIComponent(request.values.country_id.trim());
  const language = encodeURIComponent(request.values.language_id.trim());
  const data = await readSetupResponse(countryBaseUrl(request.baseUrl, request.values.country_id), `${country}/languages/${language}/key-words`, request.signal, token ? { Authorization: `Bearer ${token}` } : {});
  if (data === null) return [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('API Herbalife Hub trả về dữ liệu key không hợp lệ.');
  const rows: LanguageKeyRow[] = [];
  for (const [group, dictionary] of Object.entries(data)) {
    if (dictionary === null) continue;
    if (typeof dictionary !== 'object' || Array.isArray(dictionary)) throw new Error('API Herbalife Hub trả về nhóm key không hợp lệ.');
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value !== 'string') throw new Error('API Herbalife Hub trả về giá trị key không hợp lệ.');
      rows.push({ group, key, value });
    }
  }
  return rows;
}

const herbalifeHubFields: LanguageImportField[] = [
  { id: 'country_id', label: 'Quốc gia', placeholder: 'Chọn quốc gia', validate: validateId,
    loadOptions: ({ baseUrl, signal }) => fetchHerbalifeHubCountries(baseUrl, signal) },
  { id: 'language_id', label: 'Ngôn ngữ', placeholder: 'Chọn ngôn ngữ', dependsOn: 'country_id', validate: validateId,
    help: 'Danh sách ngôn ngữ theo quốc gia đã chọn.',
    loadOptions: ({ baseUrl, parentValue, signal }) => fetchHerbalifeHubLanguages(baseUrl, parentValue, signal) },
];

export const herbalifeHubViewerProvider: LanguageViewerProvider = {
  id: 'herbalife-hub', name: 'Herbalife Hub',
  viewer: {
    defaultBaseUrl: herbalifeHubEnvironments[0].apiUrl,
    appEnvironments: herbalifeHubEnvironments,
    description: 'Xem key ngôn ngữ Herbalife Hub theo môi trường, quốc gia và ngôn ngữ.',
    showBearerToken: true, requiresBearerToken: false,
    fields: herbalifeHubFields,
    fetchKeys: fetchHerbalifeHubKeywords,
    groupLabel: 'Nhóm ngôn ngữ',
  },
};
