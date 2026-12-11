const fs = require('node:fs');
const path = require('node:path');
const proxies = require('../src/config/partnerHubProxies.json');

for (const key of ['id', 'proxyPath', 'target']) {
  const seen = new Set();
  for (const proxy of proxies) {
    if (seen.has(proxy[key])) throw new Error(`Duplicate Partner Hub ${key}: ${proxy[key]}`);
    seen.add(proxy[key]);
  }
}

const configPath = path.join(__dirname, '../vercel.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const managedSources = new Set(proxies.map(proxy => `${proxy.proxyPath}/:path*`));
const otherRewrites = (config.rewrites || []).filter(route => !managedSources.has(route.source) && !route.source.startsWith('/external-api/partner-hub'));
config.rewrites = [
  ...proxies.map(proxy => ({ source: `${proxy.proxyPath}/:path*`, destination: `${proxy.target}/:path*` })),
  ...otherRewrites,
];
fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Generated ${proxies.length} Partner Hub proxy routes in vercel.json.`);
