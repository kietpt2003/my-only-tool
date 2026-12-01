import partnerHubProxies from '@/config/partnerHubProxies.json';

// These are the APIs used under the app, independent of the Admin upload API.
export const partnerHubAppEnvironments = [
  { id: 'dev', label: 'Dev', proxyId: 'dev-auth' },
  { id: 'staging', label: 'Staging', proxyId: 'uat-replica-auth' },
  { id: 'uat', label: 'UAT', proxyId: 'uat-auth' },
  { id: 'production', label: 'Production', proxyId: 'production-auth' },
].map(({ id, label, proxyId }) => {
  const proxy = partnerHubProxies.find(entry => entry.id === proxyId);
  if (!proxy) throw new Error(`Missing Partner Hub app API: ${proxyId}`);
  return { id, label, apiUrl: proxy.target };
});

// Match the entire configured base URL so similar environment names cannot
// accidentally send requests to another environment. Unknown URLs use CORS.
export function resolvePartnerHubApiBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '');
  return partnerHubProxies.find(proxy => proxy.target === normalized)?.proxyPath || normalized;
}
