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
        await page.evaluate(async id => {
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games');
            const request = store.openCursor(IDBKeyRange.bound(`multi-backup:${id}:`, `multi-backup:${id}:\uffff`));
            request.onsuccess = () => { if (request.result) store.put(request.result.value, `multi-backup:${id}:second`); };
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, id);
        const before = await snapshot(page);
        const board = await page.locator('#board button').evaluateAll(buttons => buttons.map(button => [button.getAttribute('aria-label'), button.getAttribute('aria-pressed')]));
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        const candidates = page.locator('button[data-kind=multi]');
        await candidates.first().waitFor();
        const selected = await candidates.first().getAttribute('data-archive-id');
        const archiveKey = `multi-backup:${id}:${selected}`;
        assert.equal(before.filter(([key]) => String(key).startsWith(`multi-backup:${id}:`)).length, 2);
        assert(before.some(([key]) => key === archiveKey));
        await candidates.first().click();
        await page.getByRole('button', {name:'この退避を整理'}).click();
        await page.evaluate(key => {
          const original = IDBObjectStore.prototype.delete;
          IDBObjectStore.prototype.delete = function(candidate) {
            const request = original.call(this, candidate);
            if (candidate === key) request.addEventListener('success', () => {
              window.injectedAbort = true;
              request.transaction.abort();
            }, {once:true});
            return request;
          };
        }, archiveKey);
        await page.getByRole('button', {name:'この退避を削除', exact:true}).click();
        await page.getByText('削除できなかったよ。一覧を開き直してね。').waitFor();
        assert.equal(await page.evaluate(() => window.injectedAbort), true);
        assert.deepEqual(await snapshot(page), before);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#board button')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), before);
        assert.deepEqual(await page.locator('#board button').evaluateAll(buttons => buttons.map(button => [button.getAttribute('aria-label'), button.getAttribute('aria-pressed')])), board);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind=multi][data-archive-id="${selected}"]`).first().click();
        await page.getByRole('button', {name:'この退避を整理'}).click();
        await page.getByRole('button', {name:'この退避を削除', exact:true}).click();
        await page.getByText('選んだ退避を削除したよ。', {exact:false}).waitFor();
        assert.deepEqual(await snapshot(page), before.filter(([key]) => key !== archiveKey));
        await page.getByRole('button', {name:'ゲームに戻る'}).click();
        await page.waitForFunction(() => document.querySelector('#board button')?.getAttribute('aria-pressed') === 'true');
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: aborted multi-format archive deletion preserved all records across reload; retry deleted only the selected archive`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
