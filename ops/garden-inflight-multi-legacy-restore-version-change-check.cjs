const {chromium} = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  let name = new URL(request.url, 'http://localhost').pathname;
  const base = root;
  const file = path.resolve(base, '.' + name);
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
        for (const p of [page, older]) {
          p.on('pageerror', error => errors.push(error.message));
          await p.addInitScript(() => { const NativeDate = Date, now = NativeDate.parse('2026-11-08T03:00:00Z'); window.Date = class extends NativeDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }; });
        }
        const version = 2, id = `garden-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-garden.html?${query}` : `${base}/game.html?game=garden&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board button').length && !document.querySelector('#restart').disabled);
        await page.getByRole('button', {name:'空きをメモ'}).click();
        await page.locator('#board button').first().click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        const current = (await snapshot(page)).find(([key]) => key === id)[1];
        const legacyRecord = {...current[0], cells:current[0].cells.map(() => 0), moves:0};
        await page.evaluate(({id, record}) => localStorage.setItem(`kihamda-daily-${id}`, JSON.stringify(record)), {id, record:legacyRecord});
        await page.reload();
        await page.getByText('日付ごとに記録を選んでね').waitFor();
        await page.locator('select').selectOption('database');
        await page.getByRole('button', {name:'選択内容を確認'}).click();
        await page.getByRole('button', {name:'この内容で保存'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        const before = await snapshot(page);
        const archives = before.filter(([key]) => String(key).startsWith(`multi-backup:${id}:`));
        assert.equal(archives.length, 1);
        const archiveId = archives[0][0].slice(`multi-backup:${id}:`.length);
        assert.deepEqual(archives[0][1].database, current);
        assert.ok(archives[0][1].sources.some(source => source.id === 'versioned' && source.after.some(record => record.moves === 0)));
        const legacyKey = `kihamda-daily-${id}`;
        await older.goto(`${base}/index.html`);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind=multi][data-source=versioned-after][data-archive-id="${archiveId}"][data-date="2026-11-08"]`).click();
        await page.evaluate(id => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            const request = original.call(this, value, key);
            if (window.armRace && key === id) {
              window.restoreValue = structuredClone(value);
              window.armRace = false;
              window.raceCompleted = false;
              this.transaction.addEventListener('complete', () => { window.raceCompleted = true; });
              localStorage.setItem('race-signal', 'put-requested');
              const store = this;
              function pump() { const next = store.get(key); next.onsuccess = () => { if (localStorage.getItem('race-release') !== 'yes') pump(); }; }
              pump();
            }
            return request;
          };
          window.armRace = true;
        }, id);
        await page.getByRole('button', {name:'この記録を復元', exact:true}).click();
        await older.waitForFunction(() => localStorage.getItem('race-signal') === 'put-requested');
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        const legacy = await older.evaluate(key => localStorage.getItem(key), legacyKey);
        assert.deepEqual(JSON.parse(legacy), legacyRecord);
        await older.evaluate(() => {
          window.upgradeFinished = false;
          window.upgrade = new Promise((resolve, reject) => {
            const request = indexedDB.open('kihamda-games-daily', 2);
            request.onsuccess = () => { request.result.close(); window.upgradeFinished = true; resolve(); };
            request.onerror = () => reject(request.error);
          });
        });
        await page.getByText('記録が変わったよ。画面を開き直してね。').waitFor();
        assert.equal(await older.evaluate(() => window.upgradeFinished), false);
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        assert.equal(await page.locator('.sum-recovery button:enabled, .sum-recovery select:enabled').count(), 0);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await older.evaluate(() => localStorage.setItem('race-release', 'yes'));
        await older.evaluate(() => window.upgrade);
        assert.equal(await page.evaluate(() => window.raceCompleted), true);
        const readUpgraded = () => older.evaluate(() => new Promise((resolve, reject) => {
          const request = indexedDB.open('kihamda-games-daily', 2);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result, tx = db.transaction('games'), store = tx.objectStore('games');
            const keys = store.getAllKeys(), values = store.getAll();
            tx.oncomplete = () => { db.close(); resolve(keys.result.map((key, index) => [key, values.result[index]])); };
            tx.onabort = () => { db.close(); reject(tx.error); };
          };
        }));
        const after = await readUpgraded();
        assert.deepEqual(await page.evaluate(() => window.restoreValue), [legacyRecord]);
        assert.deepEqual(after.find(([key]) => key === id)[1], [legacyRecord]);
        for (const [key, value] of before) {
          if (key !== id) assert.deepEqual(after.find(([afterKey]) => afterKey === key)[1], value);
        }
        const added = after.filter(([key]) => !before.some(([beforeKey]) => beforeKey === key));
        assert.equal(added.length, 1);
        assert.ok(added[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(added[0][1].records, before.find(([key]) => key === id)[1]);
        assert.equal(await older.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.equal(await page.locator('.sum-recovery button:enabled, .sum-recovery select:enabled').count(), 0);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await page.reload();
        await page.getByText('記録を読み込めないため、今回の進み具合は保存されないよ。').waitFor();
        await page.getByRole('button', {name:'空きをメモ'}).click();
        await page.locator('#board button').first().click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手'));
        assert.deepEqual(await readUpgraded(), after);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: in-flight multi-candidate legacy restore completed before database upgrade; original archive and replaced record retained through reload and unsaved play`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
