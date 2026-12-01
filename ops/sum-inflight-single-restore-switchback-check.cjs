const {chromium} = require('playwright');
const {execFileSync} = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');

const oldScript = execFileSync('git', ['show', 'cbbcf05:site/game.js']);
const root = path.resolve(process.env.SITE_DIR || 'site'), oldRoot = path.resolve('site');
const fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((req, res) => {
  let name = new URL(req.url, 'http://localhost').pathname;
  if (name === '/old/game.js') return res.writeHead(200, {'Content-Type':'text/javascript'}).end(oldScript);
  const old = name.startsWith('/old/'); if (old) name = name.slice(4);
  const base = old ? oldRoot : root, file = path.resolve(base, '.' + name);
  if (!file.startsWith(base + path.sep)) return res.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? res.writeHead(404).end() : res.writeHead(200, {'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'text/plain'}).end(data));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    for (const mode of ['easy','normal','hard','oni','kiwami']) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage(), older = await context.newPage(), errors = [];
        for (const p of [page, older]) p.on('pageerror', error => errors.push(error.message));
        const base = `http://127.0.0.1:${server.address().port}`, id = `sum-${mode}-v2`, key = `kihamda-daily-${id}`;
        const url = fixed ? `${base}/play-sum.html?difficulty=${mode}&version=2` : `${base}/game.html?game=sum&difficulty=${mode}&version=2`;
        for (const [p, date] of [[page,'2026-11-08'], [older,'2026-11-08']]) await p.addInitScript(date => {
          const NativeDate = Date, now = NativeDate.parse(`${date}T03:00:00Z`);
          window.Date = class extends NativeDate { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } };
        }, date);
        await page.goto(url);
        await page.locator('#board button').first().click();
        await page.locator('#board button[aria-pressed=true]').waitFor();
        await page.evaluate(async id => {
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games'), request = store.get(id);
            request.onsuccess = () => store.put({game:id, records:request.result, legacy:null, createdAt:new Date().toISOString()}, `backup:${id}:single-race`);
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, id);
        await page.locator('#board button').nth(1).click();
        await page.waitForFunction(async id => {
          const db = await openDailyDatabase();
          return new Promise(resolve => { const tx = db.transaction('games'), r = tx.objectStore('games').get(id); tx.oncomplete = () => { db.close(); resolve(r.result?.[0]?.moves === 2); }; });
        }, id);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        const candidates = page.locator('button[data-kind=basic][data-source=database][data-archive-id=single-race]');
        await candidates.first().waitFor();
        assert.equal(await candidates.count(), 1);
        await candidates.click();
        await page.getByRole('button', {name:'この記録を復元'}).waitFor();
        await older.goto(`${base}/old/game.html?game=sum&difficulty=${mode}&version=2`);
        await older.locator('#board button').first().waitFor();
        const read = () => page.evaluate(async () => {
          const db = await openDailyDatabase();
          return new Promise((resolve, reject) => {
            const tx = db.transaction('games'), store = tx.objectStore('games'), keys = store.getAllKeys(), values = store.getAll();
            tx.oncomplete = () => { db.close(); resolve({keys:keys.result, values:values.result}); };
            tx.onabort = () => reject(tx.error);
          });
        });
        const before = await read();
        assert(before.keys.includes(id));
        assert.equal(before.values[before.keys.indexOf(id)][0].moves, 2);
        assert(before.keys.includes(`backup:${id}:single-race`));
        await page.evaluate(id => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            const request = original.call(this, value, key);
            if (window.armRace && key === id) {
              window.armRace = false; window.restoreValue = structuredClone(value); window.raceCompleted = false;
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
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await older.waitForFunction(() => localStorage.getItem('race-signal') === 'put-requested');
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        await older.locator('#board button').nth(1).click();
        await older.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.moves === 1, key);
        const legacy = await older.evaluate(key => localStorage.getItem(key), key);
        await page.getByText('別のタブの記録が変わったよ。画面を開き直してね。').waitFor();
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await older.evaluate(() => localStorage.setItem('race-release', 'yes'));
        await page.getByText('復元後に別のタブの記録が変わったよ。画面を開き直して確認してね。', {exact:true}).waitFor();
        const restored = await read(), value = await page.evaluate(() => window.restoreValue);
        assert.equal(await page.evaluate(() => window.raceCompleted), true);
        assert.deepEqual(restored.values[restored.keys.indexOf(id)], value);
        assert.deepEqual(value, before.values[before.keys.indexOf(`backup:${id}:single-race`)].records);
        for (let i = 0; i < before.keys.length; i++) {
          if (before.keys[i] !== id) assert.deepEqual(restored.values[restored.keys.indexOf(before.keys[i])], before.values[i]);
        }
        const added = restored.keys.filter(k => !before.keys.includes(k));
        assert.equal(added.length, 1);
        assert(String(added[0]).startsWith(`backup:${id}:`));
        assert.deepEqual(restored.values[restored.keys.indexOf(added[0])].records, before.values[before.keys.indexOf(id)]);
        assert.deepEqual(restored.values[restored.keys.indexOf(added[0])].legacy, value.find(record => record.date === '2026-11-08'));
        assert.equal(await older.evaluate(key => localStorage.getItem(key), key), legacy);
        await page.reload();
        await page.getByText('記録を選んでね', {exact:true}).waitFor();
        assert.deepEqual(await read(), restored);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), key), legacy);
        assert.equal(JSON.parse(legacy).date, '2026-11-08');
        const original = restored.values[restored.keys.indexOf(id)];
        const oldRecord = JSON.parse(legacy);
        assert.notDeepEqual(original.find(record => record.date === '2026-11-08'), oldRecord);
        await page.getByRole('button', {name:'この端末の記録を使う'}).click();
        await page.locator('#board button[aria-pressed=true]').waitFor();
        const selected = await read();
        assert.deepEqual(selected.values[selected.keys.indexOf(id)], original);
        for (const k of restored.keys.filter(k => k !== id && k !== `source:${id}`)) {
          assert.deepEqual(selected.values[selected.keys.indexOf(k)], restored.values[restored.keys.indexOf(k)]);
        }
        assert.deepEqual(selected.values[selected.keys.indexOf(`source:${id}`)].snapshot, [legacy, null]);
        const addedSelection = selected.keys.filter(k => !restored.keys.includes(k));
        assert.equal(addedSelection.length, 1);
        assert(addedSelection[0].startsWith(`backup:${id}:`));
        const selectionBackup = selected.values[selected.keys.indexOf(addedSelection[0])];
        assert.deepEqual(selectionBackup.records, original);
        assert.deepEqual(selectionBackup.legacy, oldRecord);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), key), legacy);
        await page.reload();
        await page.locator('#board button[aria-pressed=true]').waitFor();
        assert.deepEqual(await read(), selected);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind=basic][data-source=localStorage][data-date="2026-11-08"][data-archive-id="${addedSelection[0].split(':').at(-1)}"]`).click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        const recovered = await read();
        assert.deepEqual(recovered.values[recovered.keys.indexOf(id)], [oldRecord]);
        for (const k of selected.keys.filter(k => k !== id)) {
          assert.deepEqual(recovered.values[recovered.keys.indexOf(k)], selected.values[selected.keys.indexOf(k)]);
        }
        const addedRecovery = recovered.keys.filter(k => !selected.keys.includes(k));
        assert.equal(addedRecovery.length, 1);
        assert(addedRecovery[0].startsWith(`backup:${id}:`));
        assert.deepEqual(recovered.values[recovered.keys.indexOf(addedRecovery[0])].records, original);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), key), legacy);
        await page.reload();
        await page.locator('#board button[aria-pressed=true]').waitFor();
        assert.deepEqual(await read(), recovered);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind=basic][data-source=database][data-date="2026-11-08"][data-archive-id="${addedRecovery[0].split(':').at(-1)}"]`).click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        const switched = await read();
        assert.deepEqual(switched.values[switched.keys.indexOf(id)], original);
        for (const k of recovered.keys.filter(k => k !== id)) {
          assert.deepEqual(switched.values[switched.keys.indexOf(k)], recovered.values[recovered.keys.indexOf(k)]);
        }
        const addedSwitch = switched.keys.filter(k => !recovered.keys.includes(k));
        assert.equal(addedSwitch.length, 1);
        assert(addedSwitch[0].startsWith(`backup:${id}:`));
        assert.deepEqual(switched.values[switched.keys.indexOf(addedSwitch[0])].records, [oldRecord]);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), key), legacy);
        await page.reload();
        await page.locator('#board button[aria-pressed=true]').waitFor();
        assert.deepEqual(await read(), switched);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), key), legacy);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: in-flight single-format restore, same-day legacy update, database selection, distinct legacy recovery and database switchback passed`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
