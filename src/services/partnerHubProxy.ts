import partnerHubProxies from '@/config/partnerHubProxies.json';

// Match the entire configured base URL so similar environment names cannot
// accidentally send requests to another environment. Unknown URLs use CORS.
export function resolvePartnerHubApiBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '');
  return partnerHubProxies.find(proxy => proxy.target === normalized)?.proxyPath || normalized;
}
