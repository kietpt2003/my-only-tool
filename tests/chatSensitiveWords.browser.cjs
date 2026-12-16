const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const webpack = require('webpack');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-sensitive-words-'));
const config = { ...require('../webpack.config'), mode: 'development', devtool: false, entry: path.join(__dirname, 'fixtures/chatSensitiveWords.browser.cjs'), output: { path: directory, filename: 'bundle.js' } };
webpack(config, (error, stats) => {
  if (error || stats.hasErrors()) { console.error(error || stats.toString({ all: false, errors: true })); process.exitCode = 1; return; }
  try {
    const html = execFileSync(process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
      '--headless', '--no-sandbox', '--disable-gpu', `--user-data-dir=${path.join(directory, 'profile')}`, '--dump-dom', '--virtual-time-budget=20000', '--window-size=1440,1000', `file://${directory}/index.html`,
    ], { encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    const result = html.match(/<pre id="result">([^<]+)/)?.[1];
    if (!result?.startsWith('PASS')) throw new Error(result || html.slice(-1500));
    console.log(result);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
});
