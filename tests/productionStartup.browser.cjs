const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const webpack = require('webpack');

process.env.NODE_ENV = 'production';
const directory = process.env.PRODUCTION_SMOKE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'my-only-tool-production-'));

function checkStartup() {
  const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
  const check = `<script>
    window.startupErrors = [];
    window.addEventListener('error', function (event) {
      if (event.error) window.startupErrors.push(event.message);
    });
    setTimeout(function () {
      var root = document.getElementById('root');
      var result = document.createElement('pre');
      result.id = 'startup-result';
      var rendered = root && root.innerText.includes('My Only Tool') && root.querySelector('footer');
      result.textContent = rendered && !window.startupErrors.length
        ? 'PASS production app renders login and version footer'
        : 'FAIL production startup: ' + JSON.stringify({ text: root && root.innerText, errors: window.startupErrors });
      document.body.appendChild(result);
    }, 5000);
  </script>`;
  fs.writeFileSync(path.join(directory, 'startup-check.html'), html.replace('</head>', check + '</head>'));
  try {
    const dom = execFileSync(process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
      '--headless', '--no-sandbox', '--disable-gpu', `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'my-only-tool-startup-profile-'))}`,
      '--dump-dom', '--virtual-time-budget=15000', `file://${directory}/startup-check.html`,
    ], { encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    const result = dom.match(/<pre id="startup-result">([^<]+)/)?.[1];
    if (!result?.startsWith('PASS')) throw new Error(result || 'Production startup check did not complete.');
    console.log(result);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (process.env.PRODUCTION_SMOKE_DIR) checkStartup();
else webpack({ ...require('../webpack.config'), mode: 'production', output: { path: directory, filename: 'bundle.js' } }, (error, stats) => {
  if (error || stats.hasErrors()) {
    console.error(error || stats.toString({ all: false, errors: true }));
    process.exitCode = 1;
    return;
  }
  checkStartup();
});
