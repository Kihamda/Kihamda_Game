const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const root = path.resolve(process.env.SITE_DIR || 'site');
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return res.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? res.writeHead(404).end() : res.writeHead(200, {
    'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'text/plain'
  }).end(data));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const mode of ['easy', 'normal', 'hard', 'oni', 'kiwami']) {
      const context = await browser.newContext();
      try {
        await context.addInitScript(() => { Math.random = () => 0.9999; });
        const first = await context.newPage();
        const stale = await context.newPage();
        const staleRestart = await context.newPage();
        const errors = [];
        const base = `http://127.0.0.1:${server.address().port}`;
        const url = process.env.SITE_DIR ? `${base}/play-number.html` : `${base}/game.html?game=number`;
        for (const page of [first, stale, staleRestart]) {
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(url);
          await page.locator(`[data-difficulty=${mode}]`).click();
        }
        const key = `kihamda-number-v1-${mode}`;
        const read = page => page.evaluate(key => localStorage.getItem(key), key);
        const view = async page => ({
          status: await page.locator('#status').textContent(),
          history: await page.locator('.number-history li').allTextContents(),
          record: await page.locator('#record').textContent()
        });
        await first.locator('#number-guess').fill('1');
        await first.locator('#number-guess').press('Enter');
        const saved = await read(first);
        const expected = await view(first);
        assert.equal(expected.history.length, 1, mode);
        assert(saved, mode);

        await stale.locator('#number-guess').fill('2');
        await stale.locator('#number-guess').press('Enter');
        assert.match(await stale.locator('#record').textContent(), /別のタブ/, mode);
        assert.equal(await read(stale), saved, mode);
        await staleRestart.locator('#restart').click();
        assert.match(await staleRestart.locator('#record').textContent(), /別のタブ/, mode);
        assert.equal(await read(staleRestart), saved, mode);
        await stale.locator('#restart').click();
        assert.equal(await read(stale), saved, mode);

        for (const page of [stale, staleRestart]) {
          await page.locator('.number-five-refresh').click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await view(page), expected, mode);
          await page.reload();
          await page.locator(`[data-difficulty=${mode}]`).click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await view(page), expected, mode);
        }
        assert.deepEqual(errors, [], mode);
        console.log(`${mode}: stale answer and restart preserve the saved game through refresh and reload`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
