const {chromium} = require('playwright');
const {execFileSync} = require('node:child_process');
const oldScript = execFileSync('git', ['show', 'aae5968:site/game.js']);
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  let name = new URL(request.url, 'http://localhost').pathname;
  if (name === '/old/game.js') return response.writeHead(200, {'Content-Type':'text/javascript'}).end(oldScript);
  const old = name.startsWith('/old/');
  if (old) name = name.slice(4);
  const base = old ? path.resolve('site') : root;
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


async function play(page, mode, requireContinuation = false, last = false) {
  const move = await page.evaluate(({mode, requireContinuation, last}) => {
    const tubes = [...document.querySelectorAll('#board>button:not(.sort-undo)')].map(button =>
      [...button.querySelectorAll('.sort-slot')].reverse().map(slot => slot.textContent).filter(Boolean));
    function candidates(tubes) {
      const moves = [];
      for (let from = 0; from < tubes.length; from++) for (let to = 0; to < tubes.length; to++) {
        const a = tubes[from], b = tubes[to];
        if (from === to || !a.length || b.length === 3 || (b.length && b.at(-1) !== a.at(-1))) continue;
        const next = tubes.map(tube => [...tube]);
        next[to].push(next[from].pop());
        const won = ['oni','kiwami'].includes(mode)
          ? next.every((tube, index) => index === 3 ? !tube.length : tube.length === 3 && tube.every(color => color === tube[0]))
          : next.every(tube => !tube.length || (tube.length === 3 && tube.every(color => color === tube[0])));
        if (!won) moves.push({from, to, next});
      }
      return moves;
    }
    const choices = candidates(tubes).filter(candidate => !requireContinuation || candidates(candidate.next).length);
    const choice = last ? choices.at(-1) : choices[0];
    return choice && [choice.from, choice.to];
  }, {mode, requireContinuation, last});
  assert.ok(move, `No non-winning move for ${mode}`);
  for (const index of move) await page.locator('#board>button:not(.sort-undo)').nth(index).click();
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
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
        }
        const version = 2, id = `sort-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-sort.html?${query}` : `${base}/game.html?game=sort&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await play(page, mode, true);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        await page.evaluate(async id => {
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games'), request = store.get(id);
            request.onsuccess = () => store.put({game:id, records:request.result, legacy:null, createdAt:new Date().toISOString()}, `backup:${id}:single-race`);
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, id);
        await play(page, mode);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        const before = await snapshot(page), archiveKey = `backup:${id}:single-race`;
        const archive = before.find(([key]) => key === archiveKey)[1];
        assert.equal(archive.records[0].actions.length, 1);
        assert.equal(before.find(([key]) => key === id)[1][0].actions.length, 2);
        const legacyKey = `kihamda-daily-${id}`;
        await older.goto(`${base}/old/game.html?game=sort&${query}`);
        await older.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        const candidate = page.locator('button[data-kind=basic][data-source=database][data-archive-id=single-race]');
        await candidate.first().waitFor();
        assert.equal(await candidate.count(), 1);
        await candidate.click();
        await page.evaluate(id => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            const request = original.call(this, value, key);
            if (window.armRace && key === id) {
              window.armRace = false;
              window.restoreValue = structuredClone(value);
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
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await older.waitForFunction(() => localStorage.getItem('race-signal') === 'put-requested');
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        await play(older, mode, true, true);
        await older.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.actions?.length === 1, legacyKey);
        await play(older, mode, false, true);
        await older.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.actions?.length === 2, legacyKey);
        const legacy = await older.evaluate(key => localStorage.getItem(key), legacyKey);
        assert.equal(JSON.parse(legacy).date, '2026-10-30');
        assert.notDeepEqual(JSON.parse(legacy).actions, archive.records[0].actions);
        await page.getByText('記録が変わったよ。画面を開き直してね。').waitFor();
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await older.evaluate(() => localStorage.setItem('race-release', 'yes'));
        await page.getByText('復元後に別のタブの記録が変わったよ。画面を開き直して確認してね。').waitFor();
        assert.equal(await page.evaluate(() => window.raceCompleted), true);
        const restored = await snapshot(page), value = await page.evaluate(() => window.restoreValue);
        assert.deepEqual(value, archive.records);
        assert.deepEqual(restored.find(([key]) => key === id)[1], value);
        for (const [key, data] of before) if (key !== id) assert.deepEqual(restored.find(([k]) => k === key)[1], data);
        const added = restored.filter(([key]) => !before.some(([oldKey]) => key === oldKey));
        assert.equal(added.length, 1);
        assert.ok(added[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(added[0][1].records, before.find(([key]) => key === id)[1]);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.equal(await page.getByRole('button', {name:'復元した記録を開く'}).isDisabled(), true);
        await page.reload();
        await page.getByText('日付ごとに記録を選んでね').waitFor();
        assert.deepEqual(await snapshot(page), restored);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        await page.getByLabel('2026-10-30 の記録').selectOption('database');
        await page.getByRole('button', {name:'選択内容を確認'}).click();
        await page.getByRole('button', {name:'この内容で保存'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        const selected = await snapshot(page);
        const original = restored.find(([key]) => key === id)[1];
        assert.deepEqual(selected.find(([key]) => key === id)[1], original);
        for (const [key, data] of restored.filter(([key]) => key !== id && key !== `source:${id}`)) {
          assert.deepEqual(selected.find(([k]) => k === key)[1], data);
        }
        assert.deepEqual(selected.find(([key]) => key === `source:${id}`)[1].snapshot, [legacy, null]);
        const selectedArchives = selected.filter(([key]) => !restored.some(([oldKey]) => key === oldKey));
        assert.equal(selectedArchives.length, 1);
        const [multiKey, multi] = selectedArchives[0];
        assert.ok(multiKey.startsWith(`multi-backup:${id}:`));
        assert.deepEqual(multi.database, original);
        assert.deepEqual(multi.result, original);
        assert.deepEqual(multi.choices, [{date:'2026-10-30', source:'database'}]);
        assert.deepEqual(multi.evicted, []);
        const source = multi.sources.find(item => item.id === 'versioned');
        assert.ok(source);
        assert.deepEqual(source.after, [JSON.parse(legacy)]);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), selected);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind=multi][data-source=versioned-after][data-date="2026-10-30"][data-archive-id="${multiKey.split(':').at(-1)}"]`).click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        const recovered = await snapshot(page);
        assert.deepEqual(recovered.find(([key]) => key === id)[1], [JSON.parse(legacy)]);
        for (const [key, data] of selected.filter(([key]) => key !== id)) assert.deepEqual(recovered.find(([k]) => k === key)[1], data);
        const backup = recovered.filter(([key]) => !selected.some(([oldKey]) => key === oldKey));
        assert.equal(backup.length, 1);
        assert.ok(backup[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(backup[0][1].records, original);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), recovered);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        const switchback = page.locator(`button[data-kind=basic][data-source=database][data-date="2026-10-30"][data-archive-id="${backup[0][0].split(':').at(-1)}"]`);
        await switchback.first().waitFor();
        assert.equal(await switchback.count(), 1);
        await switchback.click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        const switched = await snapshot(page);
        assert.deepEqual(switched.find(([key]) => key === id)[1], original);
        for (const [key, data] of recovered.filter(([key]) => key !== id)) assert.deepEqual(switched.find(([k]) => k === key)[1], data);
        const switchedBackup = switched.filter(([key]) => !recovered.some(([oldKey]) => key === oldKey));
        assert.equal(switchedBackup.length, 1);
        assert.ok(switchedBackup[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(switchedBackup[0][1].records, [JSON.parse(legacy)]);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), switched);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: in-flight single-format restore, same-day legacy update, database selection, legacy recovery and database switchback passed`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
