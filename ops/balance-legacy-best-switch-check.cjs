const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(process.env.SITE_DIR || 'site');
const server = http.createServer((request, response) => {
  const file = path.resolve(root, '.' + new URL(request.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return response.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? response.writeHead(404).end() : response.writeHead(200, {
    'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'text/plain'
  }).end(data));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-11-03T03:00:00Z') });
    const entry = process.env.SITE_DIR ? 'play-balance.html?mode=daily' : 'game.html?game=balance&mode=daily';
    await page.goto(`http://127.0.0.1:${server.address().port}/${entry}`);
    const progress = JSON.stringify({ date: '2026-11-03', pairs: [[0, 1]], answer: [], count: 1, finished: false });
    const progressKey = 'kihamda-daily-balance';
    const bestKey = 'kihamda-daily-result-v1-balance-2026-11-03';
    await page.evaluate(({ progressKey, bestKey, progress }) => {
      localStorage.setItem(progressKey, progress);
      localStorage.setItem(bestKey, '1');
    }, { progressKey, bestKey, progress });
    await page.reload();

    async function checkLegacy() {
      assert.equal(await page.locator('.balance-history li').count(), 1);
      assert.match(await page.locator('#status').textContent(), /1回/);
      assert.equal(await page.locator('#record').textContent(), '今日のベスト 正解');
      assert.deepEqual(await page.evaluate(({ progressKey, bestKey }) => [localStorage.getItem(progressKey), localStorage.getItem(bestKey)], { progressKey, bestKey }), [progress, '1']);
    }
    await checkLegacy();
    for (const difficulty of ['easy', 'hard', 'oni', 'kiwami']) {
      await page.locator(`[data-difficulty="${difficulty}"]`).click();
      const key = `kihamda-balance-daily-v1-${difficulty}`;
      const order = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).puzzle.order, key);
      if (difficulty === 'oni') {
        for (let i = 0; i < order.length - 1; i++) {
          await page.locator('.balance-choice').nth(order[i]).click();
          await page.locator('.balance-choice').nth(order[i + 1]).click();
        }
      }
      await page.locator('.balance-mode').nth(1).click();
      for (const choice of order) await page.locator('.balance-choice').nth(choice).click();
      await page.locator('.balance-submit').click();
      assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.finished, key), true);
      await page.locator('[data-difficulty="normal"]').click();
      await checkLegacy();
      await page.reload();
      await checkLegacy();
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log('Legacy balance progress and daily best survive completing each other difficulty and reload');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
