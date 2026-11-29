const {chromium} = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  const file = path.resolve(root, '.' + new URL(request.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return response.writeHead(400).end();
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

async function play(page) {
  const index = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('#board button')], size = Math.sqrt(buttons.length);
    const cells = buttons.map(button => button.classList.contains('on'));
    return cells.findIndex((_, index) => {
      const x = index % size, y = Math.floor(index / size), next = [...cells];
      for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
        const a = x + dx, b = y + dy;
        if (a >= 0 && a < size && b >= 0 && b < size) next[b * size + a] = !next[b * size + a];
      }
      return next.some(Boolean);
    });
  });
  assert.notEqual(index, -1, 'Expected a non-winning move');
  await page.locator('#board button').nth(index).click();
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    for (const mode of ['easy', 'normal', 'hard', 'oni', 'kiwami']) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.clock.install({time:new Date('2026-11-08T03:00:00Z')});
        const version = 2, id = `lights-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-lights.html?${query}` : `${base}/game.html?game=lights&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board button').length && !document.querySelector('#restart').disabled);
        await play(page);
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手') && !document.querySelector('#restart').disabled);
        await page.evaluate(async id => {
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games'), request = store.get(id);
            request.onsuccess = () => {
              const archive = {game:id, records:request.result, legacy:null, createdAt:new Date().toISOString()};
              store.put(archive, `backup:${id}:abort-a`);
              store.put(archive, `backup:${id}:abort-b`);
            };
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, id);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手') && !document.querySelector('#restart').disabled);
        const before = await snapshot(page);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        const candidates = page.locator('button[data-source=database]');
        await candidates.first().waitFor();
        assert.equal(await candidates.count(), 2);
        const selected = await candidates.first().getAttribute('data-archive-id');
        const archiveKey = `backup:${id}:${selected}`;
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
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), before);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-source=database][data-archive-id="${selected}"]`).click();
        await page.getByRole('button', {name:'この退避を整理'}).click();
        await page.getByRole('button', {name:'この退避を削除', exact:true}).click();
        await page.getByText('選んだ退避を削除したよ。', {exact:false}).waitFor();
        assert.deepEqual(await snapshot(page), before.filter(([key]) => key !== archiveKey));
        await page.getByRole('button', {name:'ゲームに戻る'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手'));
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: aborted single-format archive deletion preserved all records across reload; retry deleted only the selected archive`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
