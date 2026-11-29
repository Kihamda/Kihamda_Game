const {chromium} = require('playwright');
const {execFileSync} = require('node:child_process');
const oldScript = execFileSync('git', ['show', 'cbbcf05:site/game.js']);
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  let name = new URL(request.url, 'http://localhost').pathname;
  if (name === '/old/game.js') return response.writeHead(200, {'Content-Type':'text/javascript'}).end(oldScript);
  const old = name.startsWith('/old/'); if (old) name = name.slice(4);
  const base = old ? path.resolve('site') : root, file = path.resolve(base, '.' + name);
  if (!file.startsWith(base + path.sep)) return response.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? response.writeHead(404).end() : response.writeHead(200, {
    'Content-Type': {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'text/plain'
  }).end(data));
});

async function snapshot(page) {
  return page.evaluate(async () => {
    const db = await openDailyDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('games'), store = tx.objectStore('games');
      const keys = store.getAllKeys(), values = store.getAll();
      tx.oncomplete = () => { db.close(); resolve(keys.result.map((key, index) => [key, values.result[index]])); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    });
  });
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    for (const mode of ['easy', 'normal', 'hard', 'oni', 'kiwami']) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage(), older = await context.newPage(), errors = [];
        older.on('pageerror', error => errors.push(error.message));
        for (const [p, date] of [[page,'2026-11-28'], [older,'2026-11-27']]) await p.addInitScript(date => {
          const NativeDate = Date, now = NativeDate.parse(`${date}T03:00:00Z`);
          window.Date = class extends NativeDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
        }, date);
        page.on('pageerror', error => errors.push(error.message));
        const version = 2, id = `sum-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-sum.html?${query}` : `${base}/game.html?game=sum&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board button').length && !document.querySelector('#restart').disabled);
        await page.locator('#board button').first().click();
        await page.waitForFunction(() => document.querySelector('#board button')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#restart').disabled);
        await older.goto(`${base}/old/game.html?game=sum&${query}`);
        await older.locator('#board button').first().click();
        await page.getByText('別のタブの記録が変わったよ。画面を開き直してね。').waitFor();
        await page.reload();
        await page.getByText('日付ごとに記録を選んでね').waitFor();
        await page.getByLabel('2026-11-27 の記録').selectOption('versioned');
        await page.getByRole('button', {name:'選択内容を確認'}).click();
        await page.getByRole('button', {name:'この内容で保存'}).click();
        await page.waitForFunction(() => document.querySelector('#board button')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#restart').disabled);
        await page.locator('#board button').nth(1).click();
        await page.waitForFunction(() => document.querySelector('#board button:nth-child(2)')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#restart').disabled);
        const before = await snapshot(page);
        const board = await page.locator('#board button').evaluateAll(buttons => buttons.map(button => [button.getAttribute('aria-label'), button.getAttribute('aria-pressed')]));
        const archiveEntry = before.find(([key]) => String(key).startsWith(`multi-backup:${id}:`));
        assert.ok(archiveEntry);
        const candidate = archiveEntry[1].database.find(record => record.date === '2026-11-28');
        assert.ok(candidate);
        const selected = archiveEntry[0].slice(`multi-backup:${id}:`.length);
        const current = before.find(([key]) => key === id)[1];
        assert.notDeepEqual(current.find(record => record.date === candidate.date), candidate);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind="multi"][data-source="database"][data-archive-id="${selected}"][data-date="2026-11-28"]`).click();
        await page.evaluate(id => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            const request = original.call(this, value, key);
            if (key === id) request.addEventListener('success', () => {
              window.injectedAbort = true;
              request.transaction.abort();
            }, {once:true});
            return request;
          };
        }, id);
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByText('保存できなかったよ。空き容量を確認してね。').waitFor();
        assert.equal(await page.evaluate(() => window.injectedAbort), true);
        assert.deepEqual(await snapshot(page), before);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#board button:nth-child(2)')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), before);
        assert.deepEqual(await page.locator('#board button').evaluateAll(buttons => buttons.map(button => [button.getAttribute('aria-label'), button.getAttribute('aria-pressed')])), board);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind="multi"][data-source="database"][data-archive-id="${selected}"][data-date="2026-11-28"]`).click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByText('復元したよ。画面を開き直してね。').waitFor();
        const after = await snapshot(page), added = after.filter(([key]) => !before.some(([oldKey]) => key === oldKey));
        assert.deepEqual(after.find(([key]) => key === id)[1].find(record => record.date === candidate.date), candidate);
        assert.deepEqual(after.find(([key]) => key === id)[1].find(record => record.date === '2026-11-27'), current.find(record => record.date === '2026-11-27'));
        for (const [key, value] of before) if (key !== id) assert.deepEqual(after.find(([k]) => k === key)[1], value);
        assert.equal(added.length, 1);
        assert.ok(added[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(added[0][1].records, current);
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        await page.waitForFunction(() => document.querySelector('#board button')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#restart').disabled);
        assert.equal(await page.locator('#board button').nth(1).getAttribute('aria-pressed'), 'false');
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: aborted multi-format restore rolled back archive and record; reload and retry preserved both days`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
