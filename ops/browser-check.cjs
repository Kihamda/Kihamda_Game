const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve('site');
// Home keeps only each circuit template's layout bit; detect generator drift.
for (const mode of ['normal','hard']) {
  const game=fs.readFileSync(path.join(root,'game.js'),'utf8');
  const home=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const body=game.split(`function generate${mode[0].toUpperCase()+mode.slice(1)}CircuitPuzzle`)[1].split('\n}')[0];
  const templates=JSON.parse(body.match(/const templates=(\[[^\]]+\])/)[1]);
  const bits=home.match(new RegExp(`${mode}:'([01]+)'`))[1];
  assert.equal(bits,templates.map(value=>parseInt(value,36)>>18).join(''));
}
const highTables=fs.readFileSync(path.join(root,'game.js'),'utf8').match(/function generateHighCircuitPuzzle\([^\n]+\n const tables=(\{[^\n]+\});/)[1];
assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/const highCircuitTables=(\{[^\n]+\});/)[1],highTables);
const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname === '/' ? 'index.html' : decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1));
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep)) { res.writeHead(400).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.setHeader('Content-Type', {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'}[path.extname(file)] || 'application/octet-stream'); res.end(data); });
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
  try {
    {
      const page=await browser.newPage();
      await page.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await page.goto(origin);
      await page.evaluate(()=>{localStorage.setItem('kihamda-daily-lights',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:1}));localStorage.setItem('kihamda-daily-clear-v1-path-2026-10-29','1');});
      const beforeLegacyLights=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 2日');
      assert((await page.locator('.daily-link').nth(3).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeLegacyLights);
      await page.evaluate(()=>localStorage.setItem('kihamda-daily-lights-previous',localStorage.getItem('kihamda-daily-lights')));
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 1日');
      await page.evaluate(()=>{localStorage.removeItem('kihamda-daily-lights-previous');localStorage.setItem('kihamda-daily-lights',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:-1}));});
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 1日');
      await page.evaluate(()=>localStorage.setItem('kihamda-daily-lights',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:1})));
      await page.goto(`${origin}/game.html?game=lights&mode=daily&difficulty=legacy`);
      await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await page.waitForFunction(()=>localStorage.getItem('kihamda-daily-clear-v1-lights-2026-10-30')==='1');
      await page.goto(origin);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 2日');
      assert((await page.locator('.daily-link').nth(3).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>localStorage.getItem('kihamda-daily-lights')),JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:1}));
      await page.evaluate(()=>{localStorage.setItem('kihamda-daily-result-v1-swap-2026-10-30','0');localStorage.setItem('kihamda-daily-result-v1-balance-2026-10-30','0');localStorage.setItem('kihamda-daily-result-v1-balance-2026-10-28','1');localStorage.setItem('kihamda-daily-result-v1-swap-2026-10-27','bad');});
      const legacyBefore=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 2 / 8 クリア　連続クリア 3日');
      assert.equal(await page.locator('.daily-badge').count(),2);
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),legacyBefore);
      await page.goto(`${origin}/game.html?game=balance&mode=daily`);
      const order=await page.evaluate(()=>generateDailyBalance('2026-10-30'));
      const balance={date:'2026-10-30',pairs:[[0,1]],answer:order,count:1,finished:true};
      await page.evaluate(value=>localStorage.setItem('kihamda-daily-balance',JSON.stringify(value)),balance);
      const beforeBalance=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.goto(origin);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(1).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeBalance);
      await page.evaluate(value=>localStorage.setItem('kihamda-daily-balance',JSON.stringify({...value,answer:[...value.answer].reverse()})),balance);
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 2 / 8 クリア　連続クリア 3日');
      await page.evaluate(value=>{localStorage.setItem('kihamda-daily-balance',JSON.stringify(value));localStorage.setItem('kihamda-daily-balance-previous',JSON.stringify(value));},balance);
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 2 / 8 クリア　連続クリア 3日');
      await page.goto(`${origin}/game.html?game=garden`);
      const gardenSolution=await page.evaluate(()=>generateLegacyGarden('2026-10-30'));
      const garden={date:'2026-10-30',cells:Array.from({length:16},(_,i)=>Boolean((gardenSolution>>i)&1)),moves:5};
      await page.evaluate(value=>{localStorage.removeItem('kihamda-daily-balance-previous');localStorage.setItem('kihamda-daily-garden',JSON.stringify(value));},garden);
      const beforeGarden=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.goto(origin);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 4 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(4).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeGarden);
      await page.evaluate(value=>localStorage.setItem('kihamda-daily-garden',JSON.stringify({...value,cells:value.cells.map((cell,i)=>i===0?!cell:cell)})),garden);
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      await page.evaluate(value=>{localStorage.setItem('kihamda-daily-garden',JSON.stringify(value));localStorage.setItem('kihamda-daily-garden-previous',JSON.stringify(value));},garden);
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      await page.goto(`${origin}/game.html?game=circuit`);
      assert(await page.evaluate(()=>circuitSolved(generateCircuitPuzzle(2026,10,30).masks)));
      const circuit={date:'2026-10-30',turns:Array(9).fill(0),moves:5};
      await page.evaluate(value=>localStorage.setItem('kihamda-daily-circuit',JSON.stringify(value)),circuit);
      const beforeCircuit=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.goto(origin);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 4 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeCircuit);
      await page.evaluate(value=>localStorage.setItem('kihamda-daily-circuit',JSON.stringify({...value,turns:[1,...value.turns.slice(1)]})),circuit);
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      await page.evaluate(value=>{localStorage.setItem('kihamda-daily-circuit',JSON.stringify(value));localStorage.setItem('kihamda-daily-circuit-previous',JSON.stringify(value));},circuit);
      await page.reload();
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      await page.goto(`${origin}/game.html?game=sort&mode=daily`);
      const sortActions=await page.evaluate(()=>{
        const initial=generateDailySortPuzzle(2026,10,30), queue=[[initial,[]]], seen=new Set([JSON.stringify(initial)]);
        for(let i=0;i<queue.length;i++){
          const [tubes,actions]=queue[i];
          if(tubes.every(t=>!t.length||t.length===3&&t.every(c=>c===t[0])))return actions;
          for(let from=0;from<4;from++)for(let to=0;to<4;to++){
            if(from===to||!tubes[from].length||tubes[to].length===3||tubes[to].length&&tubes[to].at(-1)!==tubes[from].at(-1))continue;
            const next=tubes.map(t=>[...t]);next[to].push(next[from].pop());const key=JSON.stringify(next);
            if(!seen.has(key)){seen.add(key);queue.push([next,[...actions,[from,to]]]);}
          }
        }
        return null;
      });
      assert(sortActions);
      const sort={date:'2026-10-30',actions:sortActions};
      await page.evaluate(value=>localStorage.setItem('kihamda-daily-sort',JSON.stringify(value)),sort);
      const beforeSort=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.goto(origin);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 4 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(7).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeSort);
      for(const actions of [sortActions.slice(0,-1),[...sortActions,[0,1]],[[9,0]]]) {
        await page.evaluate(value=>localStorage.setItem('kihamda-daily-sort',JSON.stringify(value)),{...sort,actions});
        await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      }
      await page.evaluate(value=>{localStorage.setItem('kihamda-daily-sort',JSON.stringify(value));localStorage.setItem('kihamda-daily-sort-previous',JSON.stringify(value));},sort);
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      await page.evaluate(async records=>{
        localStorage.clear();
        const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');for(const [key,value] of Object.entries(records))store.put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
      },{lights:[{date:'2026-10-30',cells:Array(16).fill(false),moves:1}],balance:[balance],garden:[garden],circuit:[circuit],sort:[sort]});
      const dbBefore=await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const result=await new Promise(resolve=>{const tx=db.transaction('games'),r=tx.objectStore('games').getAll();r.onsuccess=()=>resolve(JSON.stringify(r.result))});db.close();return result});
      await page.reload();
      await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 5 / 8 クリア　連続クリア 1日');
      assert.equal(await page.locator('.daily-badge').count(),5);
      assert.equal(await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const result=await new Promise(resolve=>{const tx=db.transaction('games'),r=tx.objectStore('games').getAll();r.onsuccess=()=>resolve(JSON.stringify(r.result))});db.close();return result}),dbBefore);
      assert.equal(await page.evaluate(()=>localStorage.length),0);
      await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put([{date:'2026-10-30',cells:Array(16).fill(false),moves:1},{date:'2026-10-30',cells:Array(16).fill(false),moves:1}],'lights');tx.oncomplete=resolve});db.close()});
      await page.reload();await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 4 / 8 クリア　連続クリア 1日');
      await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');store.clear();store.put([{date:'2026-10-30',cells:Array(25).fill(false),moves:8}],'lights-kiwami-v2');tx.oncomplete=resolve});db.close()});
      await page.reload();await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 1 / 8 クリア　連続クリア 1日');
      assert((await page.locator('.daily-link').nth(3).innerText()).includes('クリア済み'));
      assert.deepEqual(await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const record=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get('lights-kiwami-v2');r.onsuccess=()=>resolve(r.result)});db.close();return record}),[{date:'2026-10-30',cells:Array(25).fill(false),moves:8}]);
      await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').clear();tx.oncomplete=resolve});db.close();localStorage.setItem('kihamda-daily-lights-hard-v2',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:4}));});
      const versionedBefore=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 1日');
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),versionedBefore);
      await page.evaluate(()=>localStorage.setItem('kihamda-daily-lights-hard-v2-previous',localStorage.getItem('kihamda-daily-lights-hard-v2')));
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
      await page.evaluate(()=>{localStorage.removeItem('kihamda-daily-lights-hard-v2-previous');localStorage.setItem('kihamda-daily-lights-hard-v2',JSON.stringify({date:'2026-10-30',cells:[true,...Array(15).fill(false)],moves:4}));});
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
      await page.goto(`${origin}/game.html?game=path`);
      const legacyPuzzles=await page.evaluate(()=>{
        const path=generatePathPuzzle(2026,10,30),sum=generateSumPuzzle(2026,10,30);
        let chosen;
        for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)for(let k=j+1;k<9;k++)if(sum.values[i]+sum.values[j]+sum.values[k]===sum.target) chosen=[i,j,k];
        return {path:{date:'2026-10-30',route:path.solution,moves:15},sum:{date:'2026-10-30',cells:sum.values.map((_,i)=>chosen.includes(i)),moves:3}};
      });
      await page.evaluate(records=>{localStorage.clear();for(const [game,record] of Object.entries(records))localStorage.setItem(`kihamda-daily-${game}`,JSON.stringify(record));},legacyPuzzles);
      const beforeLegacyPuzzles=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.goto(origin);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 2 / 8 クリア　連続クリア 1日');
      assert.equal(await page.locator('.daily-badge').count(),2);
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeLegacyPuzzles);
      await page.evaluate(records=>{localStorage.setItem('kihamda-daily-path',JSON.stringify({...records.path,route:records.path.route.slice(0,-1)}));localStorage.setItem('kihamda-daily-sum',JSON.stringify({...records.sum,cells:Array(9).fill(false)}));},legacyPuzzles);
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
      await page.evaluate(records=>{for(const [game,record] of Object.entries(records)){localStorage.setItem(`kihamda-daily-${game}`,JSON.stringify(record));localStorage.setItem(`kihamda-daily-${game}-previous`,JSON.stringify(record));}},legacyPuzzles);
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
      await page.evaluate(async records=>{localStorage.clear();const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');for(const [game,record] of Object.entries(records))tx.objectStore('games').put([record],game);tx.oncomplete=resolve});db.close()},legacyPuzzles);
      await page.reload();await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 2 / 8 クリア　連続クリア 1日');
      assert.equal(await page.evaluate(()=>localStorage.length),0);
      assert.deepEqual(await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const values=await Promise.all(['path','sum'].map(game=>new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get(game);r.onsuccess=()=>resolve(r.result)})));db.close();return values}),[[legacyPuzzles.path],[legacyPuzzles.sum]]);
      await page.goto(`${origin}/game.html?game=circuit`);
      assert(await page.evaluate(()=>circuitSolved(generateEasyCircuitPuzzle(2026,10,30).masks)));
      const easyCircuit={date:'2026-10-30',turns:Array(9).fill(0),moves:2};
      await page.evaluate(async record=>{localStorage.clear();const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').clear();tx.oncomplete=resolve});db.close();localStorage.setItem('kihamda-daily-circuit-easy-v2',JSON.stringify(record));},easyCircuit);
      const beforeEasy=await page.evaluate(()=>JSON.stringify({...localStorage}));
      await page.goto(origin);assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 1日');
      assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeEasy);
      await page.evaluate(record=>localStorage.setItem('kihamda-daily-circuit-easy-v2',JSON.stringify({...record,turns:[(record.turns[0]+1)%4,...record.turns.slice(1)]})),easyCircuit);
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
      await page.evaluate(record=>{localStorage.setItem('kihamda-daily-circuit-easy-v2',JSON.stringify(record));localStorage.setItem('kihamda-daily-circuit-easy-v2-previous',JSON.stringify(record));},easyCircuit);
      await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
      await page.evaluate(async record=>{localStorage.clear();const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put([record],'circuit-easy-v2');tx.oncomplete=resolve});db.close();},easyCircuit);
      await page.reload();await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 1 / 8 クリア　連続クリア 1日');
      assert.deepEqual(await page.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get('circuit-easy-v2');r.onsuccess=()=>resolve(r.result)});db.close();return value}),[easyCircuit]);
      assert.equal(await page.evaluate(()=>localStorage.length),0);
      for(const [mode,id] of [['normal','circuit-normal-v3'],['hard','circuit-linked-v2'],['oni','circuit-oni-v2'],['kiwami','circuit-kiwami-v2']]) {
        await page.goto(`${origin}/game.html?game=circuit`);
        const fixtures=JSON.parse(fs.readFileSync('ops/circuit-fixtures.json','utf8'));
        const record=await page.evaluate(({mode,fixtures})=>{
          const size=mode==='oni'?4:mode==='kiwami'?5:3;
          const puzzle=size>3?generateHighCircuitPuzzle(2026,10,30,size):(mode==='normal'?generateNormalCircuitPuzzle:generateHardCircuitPuzzle)(2026,10,30);
          const turns=Array(size*size).fill(0);
          if(size>3) {
            const day=Math.floor(Date.UTC(2026,9,30)/86400000),index=((day+73*Math.floor(day/256))%256+256)%256;
            fixtures[size][index].presses.forEach((count,i)=>{for(const j of [i,...[-size,size,...(i%size?[-1]:[]),...(i%size<size-1?[1]:[])].map(d=>i+d).filter(j=>j>=0&&j<size*size)])turns[j]=(turns[j]+count)%4;});
          }
          if(!circuitSolved(puzzle.masks.map((mask,i)=>rotateCircuit(mask,turns[i])),size,puzzle.start??0,puzzle.end??8))throw Error('invalid solved fixture');
          return {date:'2026-10-30',turns,moves:3};
        },{mode,fixtures});
        await page.evaluate(async ({id,record})=>{localStorage.clear();const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').clear();tx.oncomplete=resolve});db.close();localStorage.setItem(`kihamda-daily-${id}`,JSON.stringify(record));},{id,record});
        const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
        await page.goto(origin);assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 1日');
        assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before);
        await page.evaluate(({id,record})=>localStorage.setItem(`kihamda-daily-${id}`,JSON.stringify({...record,turns:[(record.turns[0]+1)%4,...record.turns.slice(1)]})),{id,record});
        await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
        await page.evaluate(({id,record})=>{localStorage.setItem(`kihamda-daily-${id}`,JSON.stringify(record));localStorage.setItem(`kihamda-daily-${id}-previous`,JSON.stringify(record));},{id,record});
        await page.reload();assert.equal(await page.locator('.daily-summary').textContent(),'今日 0 / 8 クリア　連続クリア 0日');
        await page.evaluate(async ({id,record})=>{localStorage.clear();const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put([record],id);tx.oncomplete=resolve});db.close();},{id,record});
        await page.reload();await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 1 / 8 クリア　連続クリア 1日');
        assert.deepEqual(await page.evaluate(async id=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get(id);r.onsuccess=()=>resolve(r.result)});db.close();return value},id),[record]);
      }
      await page.close();
    }
    for (const width of [320, 375, 1280]) {
      const page = await browser.newPage({ viewport: {width, height: width === 320 ? 568 : width === 375 ? 667 : 800}, hasTouch: width <= 375 });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin); assert.equal(await page.locator('.card').count(), 20);
      await page.getByRole('link', {name:'このサイトについて'}).click();
      assert(await page.getByRole('heading', {name:'ゲームの記録について'}).isVisible());
      assert((await page.locator('main').innerText()).includes('localStorageやIndexedDB'));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await page.getByRole('link', {name:'Kihamda.NETのお問い合わせフォーム'}).getAttribute('href'), 'https://kihamda.net/form');
      assert.equal(await page.getByRole('link', {name:'Kihamda.NETのプライバシーポリシー'}).getAttribute('href'), 'https://kihamda.net/privacy-policy');
      await page.goto(`${origin}/game.html?game=path`);
      assert(await page.locator('#path-guide').isVisible());
      assert.equal(await page.locator('#path-guide li').count(),5);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.goto(`${origin}/game.html?game=mirror`);
      assert(await page.locator('.next-games').isHidden());
      assert(await page.locator('#path-guide').isHidden());
      assert(await page.locator('#garden-guide').isHidden());
      const pattern = await page.locator('.mirror-sample').evaluateAll(els => els.map(el => el.classList.contains('on')));
      for (let i=0;i<9;i++) if (pattern[Math.floor(i/3)*3+2-i%3]) await page.locator('.mirror button').nth(i).click();
      assert(await page.locator('.next-games').isVisible());
      assert.equal(await page.locator('.next-games-links:not(.next-daily) a').count(), 2);
      assert(await page.locator('.next-daily').isHidden());
      assert.equal(await page.locator('.next-games a').first().getAttribute('href'), 'game.html?game=garden');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const saved = await page.evaluate(() => localStorage.getItem('kihamda-mirror-v1-normal'));
      await page.locator('.next-games a').first().click();
      await page.waitForFunction(() => document.querySelector('#title').textContent === 'かずの花壇');
      assert.equal(await page.locator('#title').textContent(), 'かずの花壇');
      assert(await page.locator('#garden-guide').isVisible());
      assert.equal(await page.locator('#garden-guide li').count(),5);
      assert.equal(await page.evaluate(() => localStorage.getItem('kihamda-mirror-v1-normal')), saved);
      await page.goto(`${origin}/game.html?game=series`);
      for (let i=0;i<5;i++) {
        assert(await page.locator('.next-games').isHidden());
        await page.locator('.series-choice').first().click();
        await page.locator('.series-next').click();
      }
      assert(await page.locator('.next-games').isVisible());
      assert.equal(await page.locator('.next-games-links:not(.next-daily) a').count(), 2);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.goto(`${origin}/game.html?game=timing`);
      assert(await page.locator('.next-games').isHidden());
      await page.getByRole('button',{name:'スタート',exact:true}).click();
      await page.getByRole('button',{name:'ストップ',exact:true}).click();
      assert(await page.locator('.next-games').isVisible());
      await page.locator('#board').getByRole('button',{name:'もう一度',exact:true}).click();
      assert(await page.locator('.next-games').isHidden());
      await page.goto(origin);
      await page.getByRole('link',{name:'かずの花壇 ↗'}).click();
      await page.waitForFunction(()=>document.querySelector('#title').textContent==='かずの花壇');
      assert.equal(await page.locator('#title').textContent(), 'かずの花壇');
      await page.goto(origin);
      await page.getByRole('link',{name:'ひかりのスイッチ ↗'}).click();
      await page.waitForFunction(()=>document.querySelector('#category').textContent.startsWith('今日のパズル'));
      assert((await page.locator('#category').textContent()).startsWith('今日のパズル'));
      await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      const dailyBoard = await page.locator('#board button').allTextContents();
      await page.locator('#board button').first().click();
      await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
      await page.locator('#restart').click();
      await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
      assert.deepEqual(await page.locator('#board button').allTextContents(), dailyBoard);
      await page.reload();
      await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      assert.deepEqual(await page.locator('#board button').allTextContents(), dailyBoard);
      assert.equal(await page.locator('.back').getAttribute('href'), '/#games');
      for (const id of ['lights','memory','order','dodge','slide','sum','garden','path']) {
        await page.goto(`${origin}/game.html?game=${id}`);
        assert(await page.locator('#title').textContent());
        if(width===320 && id!=='dodge') { if(id==='garden'||id==='path') await page.locator('#board').evaluate(el=>el.scrollIntoView({block:'center'})); assert(await page.evaluate(()=>{const r=document.querySelector('#board').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),`${id}: board should be visible`); }
        if (id === 'lights') { await page.locator('#board button').first().click(); assert((await page.locator('#status').textContent()).includes('1手')); }
        if (id === 'memory') { await page.locator('#board button').first().click(); assert.notEqual(await page.locator('#board button').first().textContent(), '？'); }
        if (id === 'order') { for(let n=1;n<=16;n++) await page.getByRole('button',{name:String(n),exact:true}).click(); assert((await page.locator('#status').textContent()).includes('ゴール')); }
        if (id === 'garden') {
          await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
          const first = page.locator('#board button').first();
          await first.focus(); await page.keyboard.press('Space');
          await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
          assert.equal(await first.getAttribute('aria-pressed'), 'true');
          assert((await first.getAttribute('aria-label')).includes('花'));
          await page.keyboard.press('Space');
          await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
          assert.equal(await first.getAttribute('aria-pressed'), 'false');
          const initial = await page.locator('.garden-clue').allTextContents();
          assert.equal(initial.length, 9);
          const solution = await page.evaluate(() => {
            const clues=[...document.querySelectorAll('.garden-clue')].map(e=>Number(e.textContent));
            const cols=clues.slice(1,5), rows=clues.slice(5);
            for(let mask=0;mask<65536;mask++) {
              if(rows.every((n,r)=>[0,1,2,3].reduce((v,c)=>v+((mask>>(r*4+c))&1),0)===n) && cols.every((n,c)=>[0,1,2,3].reduce((v,r)=>v+((mask>>(r*4+c))&1),0)===n)) return mask;
            }
            return null;
          });
          assert.notEqual(solution, null);
          await page.evaluate(()=>localStorage.setItem('kihamda-daily-sum-normal-v2', JSON.stringify({date:'2026-01-01',moves:0})));
          await page.evaluate(()=>localStorage.setItem(`kihamda-daily-clear-v1-path-${todayInTokyo()}`,'1'));
          for(let i=0;i<16;i++) if((solution>>i)&1){await page.locator('#board button').nth(i).click();await page.waitForFunction(()=>!document.querySelector('#restart').disabled);}
          assert((await page.locator('#status').textContent()).includes('クリア'));
          const nextDaily = page.locator('.next-daily a');
          assert(await nextDaily.isVisible());
          await page.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
          assert.notEqual(await nextDaily.getAttribute('href'), 'game.html?game=sum');
          assert.notEqual(await nextDaily.getAttribute('href'), 'game.html?game=path');
          assert.equal(await page.evaluate(()=>localStorage.getItem('kihamda-daily-sum-normal-v2')), '{"date":"2026-01-01","moves":0}');
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await nextDaily.focus();
          assert(await nextDaily.evaluate(el => document.activeElement === el));
          await page.locator('#restart').click();
          await page.waitForFunction(()=>document.querySelector('.next-games').hidden);
          assert.deepEqual(await page.locator('.garden-clue').allTextContents(), initial);
          await page.reload();
          assert.deepEqual(await page.locator('.garden-clue').allTextContents(), initial);
        }
        if (id === 'dodge') {
          assert(await page.locator('canvas').isVisible());
          assert(await page.evaluate(() => document.querySelector('#controls').getBoundingClientRect().bottom <= innerHeight), 'controls must fit on the initial viewport');
          assert.equal(await page.locator('#status').textContent(), 'スタートを押してね');
          assert.equal(await page.locator('#status').getAttribute('aria-live'), 'off');
          assert.equal(await page.locator('#announcement').getAttribute('aria-live'), 'polite');
          await page.waitForTimeout(650);
          assert.equal(await page.locator('#status').textContent(), 'スタートを押してね');
          await page.getByRole('button', {name:'スタート'}).click();
          await page.waitForTimeout(150);
          const playerX = () => page.locator('canvas').evaluate(c => { const data=c.getContext('2d').getImageData(0,365,400,1).data; let sum=0,count=0; for(let x=0;x<400;x++) if(data[x*4]===169 && data[x*4+1]===223 && data[x*4+2]===200) { sum+=x; count++; } return count ? sum/count : null; });
          const before = await playerX();
          await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(200); await page.keyboard.up('ArrowLeft');
          const after = await playerX();
          assert(before !== null && after !== null && after < before, 'player should move left after starting');
          if(width<=375) await page.locator('#right').tap(); else await page.locator('#right').click(); await page.waitForTimeout(50);
          assert((await playerX()) > after, 'right button should move player right');
          if(width<=375) {
            const client=await page.context().newCDPSession(page);
            const rect=await page.locator('#right').boundingBox();
            const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
            const holdBefore=await playerX();
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
            await page.waitForTimeout(200); const holding=await playerX();
            assert(holding>holdBefore, 'touch hold should move right');
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await page.waitForTimeout(50); const released=await playerX();
            await page.waitForTimeout(100); assert.equal(await playerX(),released,'release should stop movement');
            const leftRect=await page.locator('#left').boundingBox();
            const leftPoint={x:leftRect.x+leftRect.width/2,y:leftRect.y+leftRect.height/2,id:11};
            const rightPoint={...point,id:12};
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[leftPoint]});
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[leftPoint,rightPoint]});
            await page.waitForTimeout(50); const both=await playerX();
            await page.waitForTimeout(100); assert.equal(await playerX(),both,'opposite touches should cancel');
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[leftPoint]});
            await page.waitForTimeout(50); const one=await playerX();
            await page.waitForTimeout(150); assert((await playerX())>one,'remaining touch should move right');
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await client.detach();
          }
          await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(100);
          await page.evaluate(() => window.dispatchEvent(new Event('blur')));
          await page.waitForTimeout(50); const stopped = await playerX();
          await page.waitForTimeout(100); assert.equal(await playerX(), stopped, 'player should stop when focus is lost');
          await page.keyboard.up('ArrowLeft');
          await page.keyboard.down('ArrowLeft'); await page.keyboard.down('ArrowRight');
          await page.waitForTimeout(50); const balanced = await playerX();
          await page.waitForTimeout(100); assert.equal(await playerX(), balanced, 'opposite keys should cancel');
          await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(100);
          assert((await playerX()) > balanced, 'held right key should resume movement');
          await page.keyboard.up('ArrowRight');
          assert.notEqual(await page.locator('#status').textContent(), 'スタートを押してね');
        }
        await page.locator('#restart').click();
        if (id === 'dodge') {
          assert.equal(await page.locator('#status').textContent(), 'スタートを押してね');
          await page.evaluate(() => { Math.random = () => .5; });
          await page.getByRole('button', {name:'スタート'}).click();
          await page.waitForFunction(() => document.querySelector('#status').textContent.includes('ゲームオーバー'), null, {timeout:10000});
          assert.equal(await page.locator('#announcement').textContent(), await page.locator('#status').textContent());
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${id} overflow at ${width}`);
      }
      assert.deepEqual(errors, []); await page.close();
    }
    const completionPage = await browser.newPage();
    await completionPage.addInitScript(() => { Math.random = () => .25; });
    await completionPage.goto(`${origin}/game.html?game=lights`);
    const lightMask = await completionPage.locator('#board button').evaluateAll(bs => bs.reduce((mask,b,i) => mask | (b.classList.contains('on') ? 1<<i : 0),0));
    const toggles=[...Array(16).keys()].map(i => { let mask=0,x=i%4,y=Math.floor(i/4); for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {const a=x+dx,b=y+dy;if(a>=0&&a<4&&b>=0&&b<4)mask^=1<<(b*4+a);} return mask; });
    let solution=null;
    for(let candidate=0;candidate<65536;candidate++) {let result=lightMask;for(let i=0;i<16;i++)if((candidate>>i)&1)result^=toggles[i];if(result===0){solution=candidate;break;}}
    assert.notEqual(solution,null);
    for(let i=0;i<16;i++) if((solution>>i)&1) await completionPage.locator('#board button').nth(i).click();
    assert((await completionPage.locator('#status').textContent()).includes('クリア'));
    await completionPage.goto(`${origin}/game.html?game=memory`);
    assert.equal(await completionPage.locator('#board button').first().getAttribute('aria-label'), '1行1列 伏せたカード');
    assert.equal(await completionPage.locator('#board button').nth(1).getAttribute('aria-label'), '1行2列 伏せたカード');
    const symbols=['●','◆','▲','★','♥','☀','✿','■','●','◆','▲','★','♥','☀','✿','■'];
    for(let i=symbols.length-1;i>0;i--){const j=Math.floor(.25*(i+1));[symbols[i],symbols[j]]=[symbols[j],symbols[i]];}
    const mismatch=symbols.findIndex(s=>s!==symbols[0]);
    const third=symbols.findIndex((_,i)=>i!==0 && i!==mismatch);
    await completionPage.locator('#board button').nth(0).click();
    await completionPage.locator('#board button').nth(mismatch).click();
    await completionPage.locator('#board button').nth(third).click();
    assert.equal(await completionPage.locator('#board button').nth(third).textContent(),'？');
    await completionPage.locator('#restart').click();
    await completionPage.waitForTimeout(750);
    assert((await completionPage.locator('#board button').allTextContents()).every(v=>v==='？'));
    assert.equal(await completionPage.locator('#status').textContent(),'0組 / 8組');
    const names={'●':'まる','◆':'ひし形','▲':'さんかく','★':'ほし','♥':'ハート','☀':'たいよう','✿':'はな','■':'しかく'};
    for(const symbol of new Set(symbols)) {
      const indices=symbols.flatMap((s,i)=>s===symbol?[i]:[]);
      await completionPage.locator('#board button').nth(indices[0]).click();
      assert((await completionPage.locator('#board button').nth(indices[0]).getAttribute('aria-label')).includes(names[symbol]));
      await completionPage.locator('#board button').nth(indices[1]).focus();
      await completionPage.keyboard.press('Space');
      assert(await completionPage.locator('#board button').nth(indices[1]).isDisabled());
      assert(await completionPage.evaluate(() => document.activeElement.tagName === 'BUTTON' && !document.activeElement.disabled), 'focus must move to another available control');
    }
    assert(await completionPage.locator('#restart').evaluate(el=>el===document.activeElement));
    assert((await completionPage.locator('#status').textContent()).includes('クリア'));
    assert((await completionPage.locator('#board button').first().getAttribute('aria-label')).includes('そろったカード'));
    await completionPage.close();
    const dailyLookupPage = await browser.newPage();
    await dailyLookupPage.clock.install({time:new Date('2026-10-30T03:00:00Z')});
    await dailyLookupPage.goto(`${origin}/game.html?game=sort&mode=daily`);
    const swapMarker=await dailyLookupPage.evaluate(async()=>{
      localStorage.clear();
      const key=`kihamda-daily-clear-v1-swap-${todayInTokyo()}`;
      localStorage.setItem(key,'1');
      const result=await findUntouchedDaily(), preserved=localStorage.getItem(key)==='1';
      localStorage.clear();return {result,preserved};
    });
    assert.notEqual(swapMarker.result,'swap');assert(swapMarker.preserved);
    const checks=await dailyLookupPage.evaluate(async()=>{
      const old='kihamda-daily-result-v1-swap-2000-01-01', today=`kihamda-daily-result-v1-swap-${todayInTokyo()}`;
      localStorage.setItem(old,'3');
      const past=await findUntouchedDaily();
      localStorage.setItem(today,'2');
      const current=await findUntouchedDaily();
      localStorage.removeItem(today);
      localStorage.setItem('kihamda-daily-result-v1-swap-bad','0');
      const invalid=await findUntouchedDaily();
      localStorage.removeItem('kihamda-daily-result-v1-swap-bad');
      localStorage.setItem(old,'"broken"');
      const corrupt=await findUntouchedDaily();
      localStorage.setItem(old,'3');
      localStorage.setItem('kihamda-daily-result-v1-swap-9999-12-31','2');
      const future=await findUntouchedDaily();
      localStorage.setItem(`kihamda-daily-result-v1-balance-${todayInTokyo()}`,'1');
      localStorage.setItem(`kihamda-daily-result-v1-circuit-${todayInTokyo()}`,'1');
      const progress='kihamda-daily-lights-normal-v2';
      const saved=JSON.stringify({date:'2000-01-01',cells:Array(16).fill(false),moves:0});
      localStorage.setItem(progress,saved);
      const oldProgress=await findUntouchedDaily();
      localStorage.setItem(`${progress}-previous`,'broken');
      const brokenProgress=await findUntouchedDaily();
      localStorage.removeItem(`${progress}-previous`);
      localStorage.setItem(progress,JSON.stringify({date:todayInTokyo(),cells:Array(16).fill(false),moves:0}));
      const todayProgress=await findUntouchedDaily();
      localStorage.setItem(progress,JSON.stringify({date:todayInTokyo(),cells:[true,...Array(15).fill(false)],moves:1}));
      const unfinishedProgress=await findUntouchedDaily();
      return {past,current,invalid,corrupt,future,oldProgress,brokenProgress,todayProgress,unfinishedProgress,old:localStorage.getItem(old)};
    });
    assert.equal(checks.past,'swap');
    assert.notEqual(checks.current,'swap');
    assert.notEqual(checks.invalid,'swap');
    assert.notEqual(checks.corrupt,'swap');
    assert.notEqual(checks.future,'swap');
    assert.equal(checks.oldProgress,'lights');
    assert.notEqual(checks.brokenProgress,'lights');
    assert.notEqual(checks.todayProgress,'lights');
    assert.equal(checks.unfinishedProgress,'lights');
    assert.equal(checks.old,'3');
    await dailyLookupPage.goto(`${origin}/game.html?game=swap&mode=daily`);
    const boardChecks=await dailyLookupPage.evaluate(async fixtures=>{
      const date=todayInTokyo(), order=['swap','balance','circuit','lights','garden','sum','path','sort'];
      const cases=[];
      const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000), parts=date.split('-').map(Number);
      for(const mode of ['easy','normal','hard','oni','kiwami']){
        const size=mode==='kiwami'?5:mode==='oni'?4:3;
        const circuit=size>3?generateHighCircuitPuzzle(...parts,size):(mode==='easy'?generateEasyCircuitPuzzle:mode==='hard'?generateHardCircuitPuzzle:generateNormalCircuitPuzzle)(...parts);
        const circuitKey=mode==='normal'?'circuit-normal-v3':mode==='hard'?'circuit-linked-v2':`circuit-${mode}-v2`;
        const solved=[...circuit.turns];
        if(mode!=='easy'){
          const fixture=fixtures[mode==='oni'?'4':mode==='kiwami'?'5':mode][((day+73*Math.floor(day/256))%256+256)%256];
          for(let i=0;i<solved.length;i++){
            const affected=mode==='normal'?(i%3<2?[i,i+1]:[i]):[i,...[-size,size,...(i%size?[-1]:[]),...(i%size<size-1?[1]:[])].map(delta=>i+delta).filter(j=>j>=0&&j<size*size)];
            for(const j of affected)solved[j]=(solved[j]+fixture.presses[i])%4;
          }
        } else solved.fill(0);
        cases.push(['circuit',circuitKey,{date,turns:circuit.turns,moves:0},{date,turns:solved,moves:3}]);
        const options=gardenLevels[mode], n=options.length, large=['oni','kiwami'].includes(mode), solution=options[((day+(large?7:5)*Math.floor(day/n))%n+n)%n], cells=large?25:16;
        cases.push(['garden',`garden-${mode}-v2`,{date,cells:Array(cells).fill(0),moves:0},{date,cells:Array.from({length:cells},(_,i)=>(solution>>i)&1),moves:cells}]);
      }
      for(const mode of ['easy','normal','hard','oni','kiwami']){
        const puzzle=generateFiveSum(mode,date), count=mode==='kiwami'?3:mode==='oni'?2:1;
        const triples=[];
        for(let a=0;a<puzzle.values.length;a++)for(let b=a+1;b<puzzle.values.length;b++)for(let c=b+1;c<puzzle.values.length;c++)triples.push([a,b,c]);
        function solveGroups(groups){
          if(groups.length===count){
            const sums=groups.map(group=>group.reduce((n,i)=>n+puzzle.values[i],0));
            if(mode==='hard'){const even=groups[0].map(i=>puzzle.values[i]).filter(n=>n%2===0);return sums[0]===puzzle.target&&even.length===2&&even.reduce((a,b)=>a+b,0)===puzzle.evenSum?groups:null}
            if(mode==='oni')return sums.every((n,i)=>n===puzzle.targets[i])?groups:null;
            if(mode==='kiwami')return sums[1]-sums[0]===puzzle.offsets[0]&&sums[2]-sums[1]===puzzle.offsets[1]?groups:null;
            return sums[0]===puzzle.target?groups:null;
          }
          for(const triple of triples){if(groups.some(group=>group.some(i=>triple.includes(i))))continue;const result=solveGroups([...groups,triple]);if(result)return result}
          return null;
        }
        const groups=solveGroups([]);if(!groups)throw Error(`No sum solution: ${mode}`);
        const owners=puzzle.values.map((_,i)=>groups.findIndex(group=>group.includes(i)));
        cases.push(['sum',`sum-${mode}-v2`,{date,owners:owners.map(()=>-1),moves:0},{date,owners,moves:3*count}]);
        const path=generateFivePath(mode,date), size=path.size||5;
        function solve(steps){const state=validPathSteps(path,steps);if(!state)return null;const last=state.trail.at(-1);if(last===path.goal)return steps;for(const next of [last-size,last+size,...(last%size?[last-1]:[]),...(last%size<size-1?[last+1]:[])]){if(next<0||next>=size*size)continue;const portals=path.portal||[], step=portals.includes(next)?[next,portals[portals.indexOf(next)^1]]:[next];const result=solve([...steps,step]);if(result)return result}return null}
        const steps=solve([]);if(!steps)throw Error(`No path solution: ${mode}`);
        cases.push(['path',`path-${mode}-v2`,{date,steps:[],moves:0},{date,steps,moves:steps.length}]);
        cases.push(['sort',`sort-${mode}-v2`,{date,actions:[]},{date,actions:fixtures.sort[mode]}]);
      }
      const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('kihamda-games-daily');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
      const read=key=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),request=tx.objectStore('games').get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
      const write=(key,value)=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');if(value===undefined)store.delete(key);else store.put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
      const results=[];
      for(const [game,key,unfinished,finished] of cases){
        localStorage.clear();for(const prior of order.slice(0,order.indexOf(game)))if(prior!=='sort')localStorage.setItem(`kihamda-daily-${prior}-invalid`,'invalid');
        localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(unfinished));const before=await findUntouchedDaily();
        localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(finished));const after=await findUntouchedDaily();
        localStorage.removeItem(`kihamda-daily-${key}`);
        const original=await read(key);
        await write(key,[unfinished]);const idbBefore=await findUntouchedDaily();
        await write(key,[finished]);const idbAfter=await findUntouchedDaily();
        await write(key,original);
        results.push({game,before,after,idbBefore,idbAfter});
      }
      db.close();localStorage.clear();return results;
    },{...JSON.parse(fs.readFileSync('ops/circuit-fixtures.json','utf8')),sort:JSON.parse(fs.readFileSync('ops/sort-five-fixtures.json','utf8'))});
    for(const {game,before,after,idbBefore,idbAfter} of boardChecks){assert.equal(before,game,`${game} unfinished`);assert.notEqual(after,game,`${game} cleared`);assert.equal(idbBefore,game,`${game} IndexedDB unfinished`);assert.notEqual(idbAfter,game,`${game} IndexedDB cleared`)}
    const legacyBoardChecks=await dailyLookupPage.evaluate(async()=>{
      const date=todayInTokyo(), results=[];
      for (const game of ['circuit','lights','garden']) {
        localStorage.clear();
        for (const prior of ['balance',...(['lights','garden'].includes(game)?['circuit']:[]),...(game==='garden'?['lights']:[])]) localStorage.setItem(`kihamda-daily-${prior}-invalid`,'invalid');
        const puzzle=generateCircuitPuzzle(...date.split('-').map(Number));
        const gardenSolution=generateLegacyGarden(date);
        const gardenCells=Array.from({length:16},(_,i)=>Boolean((gardenSolution>>i)&1));
        const active=game==='garden'?{date,cells:gardenCells.map((v,i)=>i===0?!v:v),moves:1}:game==='lights'?{date,cells:[true,...Array(15).fill(false)],moves:1}:{date,turns:puzzle.turns,moves:0};
        const solved=game==='garden'?{date,cells:gardenCells,moves:16}:game==='lights'?{date,cells:Array(16).fill(false),moves:1}:{date,turns:Array(9).fill(0),moves:9};
        const key=`kihamda-daily-${game}`;
        const check=async value=>{const raw=JSON.stringify(value);localStorage.setItem(key,raw);const result=await findUntouchedDaily();return {result,preserved:localStorage.getItem(key)===raw}};
        const unfinished=await check(active), finished=await check(solved), corrupt=await check({...active,moves:-1});
        localStorage.setItem(key,JSON.stringify(active));localStorage.setItem(`${key}-previous`,JSON.stringify(active));
        const duplicate=await findUntouchedDaily();
        results.push({game,unfinished,finished,corrupt,duplicate});
      }
      localStorage.clear();return results;
    });
    for(const {game,unfinished,finished,corrupt,duplicate} of legacyBoardChecks){
      assert.equal(unfinished.result,game,`${game} legacy unfinished`);
      assert.notEqual(finished.result,game,`${game} legacy cleared`);
      assert.notEqual(corrupt.result,game,`${game} legacy invalid`);
      assert.notEqual(duplicate,game,`${game} legacy duplicate`);
      assert(unfinished.preserved&&finished.preserved&&corrupt.preserved);
    }
    const legacyChecks=await dailyLookupPage.evaluate(async()=>{
      const date=todayInTokyo(), path=generateFivePath('normal',date);
      for(const game of ['balance','circuit','lights','garden','sum'])localStorage.setItem(`kihamda-daily-${game}-invalid`,'invalid');
      const key='kihamda-daily-path', unfinished={date,route:[path.start],moves:0};
      localStorage.setItem(key,JSON.stringify(unfinished));
      const active=await findUntouchedDaily();
      localStorage.setItem(`${key}-previous`,JSON.stringify(unfinished));
      const duplicate=await findUntouchedDaily();
      localStorage.removeItem(`${key}-previous`);localStorage.removeItem(key);
      localStorage.removeItem('kihamda-daily-sum-invalid');
      const sumKey='kihamda-daily-sum',old=JSON.stringify({date:'2000-01-01',cells:Array(9).fill(false),moves:0});
      localStorage.setItem(sumKey,old);
      const past=await findUntouchedDaily();
      const puzzle=generateFiveSum('normal',date), selected=[];
      for(let a=0;a<puzzle.values.length;a++)for(let b=a+1;b<puzzle.values.length;b++)for(let c=b+1;c<puzzle.values.length;c++)if(puzzle.values[a]+puzzle.values[b]+puzzle.values[c]===puzzle.target)selected.splice(0,3,a,b,c);
      localStorage.setItem(sumKey,JSON.stringify({date,cells:Array(9).fill(false),moves:0}));
      const sumActive=await findUntouchedDaily();
      localStorage.setItem(sumKey,JSON.stringify({date,cells:puzzle.values.map((_,i)=>selected.includes(i)),moves:3}));
      const sumFinished=await findUntouchedDaily();
      localStorage.setItem(sumKey,'broken');
      const corrupt=await findUntouchedDaily();
      localStorage.clear();return {active,duplicate,past,sumActive,sumFinished,corrupt,old,solution: selected.length};
    });
    assert.equal(legacyChecks.active,'path');
    assert.notEqual(legacyChecks.duplicate,'path');
    assert.equal(legacyChecks.past,'sum');
    assert.equal(legacyChecks.solution,3);
    assert.equal(legacyChecks.sumActive,'sum');
    assert.notEqual(legacyChecks.sumFinished,'sum');
    assert.notEqual(legacyChecks.corrupt,'sum');
    const legacySortChecks=await dailyLookupPage.evaluate(async()=>{
      localStorage.clear();
      for(const game of ['balance','circuit','lights','garden','sum','path'])localStorage.setItem(`kihamda-daily-${game}-invalid`,'invalid');
      const key='kihamda-daily-sort', date=todayInTokyo(), initial=generateDailySortPuzzle(...date.split('-').map(Number));
      const queue=[[initial,[]]], seen=new Set([JSON.stringify(initial)]);let solution;
      for(let i=0;i<queue.length;i++){
        const [tubes,actions]=queue[i];
        if(tubes.every(t=>!t.length||t.length===3&&t.every(c=>c===t[0]))){solution=actions;break}
        for(let from=0;from<4;from++)for(let to=0;to<4;to++){
          if(from===to||!tubes[from].length||tubes[to].length===3||tubes[to].length&&tubes[to].at(-1)!==tubes[from].at(-1))continue;
          const next=tubes.map(t=>[...t]);next[to].push(next[from].pop());const state=JSON.stringify(next);
          if(!seen.has(state)){seen.add(state);queue.push([next,[...actions,[from,to]]])}
        }
      }
      const check=async value=>{localStorage.setItem(key,JSON.stringify(value));const before=localStorage.getItem(key),result=await findUntouchedDaily();return {result,preserved:localStorage.getItem(key)===before}};
      const past=await check({date:'2000-01-01',actions:[]});
      const active=await check({date,actions:[]});
      const finished=await check({date,actions:solution});
      const invalid=await check({date,actions:[[9,0]]});
      localStorage.setItem(key,JSON.stringify({date,actions:[]}));localStorage.setItem(`${key}-previous`,localStorage.getItem(key));
      const duplicate=await findUntouchedDaily();localStorage.clear();
      return {past,active,finished,invalid,duplicate,solved:!!solution};
    });
    assert(legacySortChecks.solved);
    assert.equal(legacySortChecks.past.result,'sort');
    assert.equal(legacySortChecks.active.result,'sort');
    assert.notEqual(legacySortChecks.finished.result,'sort');
    assert.notEqual(legacySortChecks.invalid.result,'sort');
    assert.notEqual(legacySortChecks.duplicate,'sort');
    for(const result of [legacySortChecks.past,legacySortChecks.active,legacySortChecks.finished,legacySortChecks.invalid])assert(result.preserved);
    const markerChecks=await dailyLookupPage.evaluate(async()=>{
      const games=['balance','circuit','lights','garden','sum','path','sort'], date=todayInTokyo(), results=[];
      for(const game of games){
        localStorage.clear();
        for(const other of games.filter(item=>item!==game)) localStorage.setItem(`kihamda-daily-${other}-invalid`,'invalid');
        const key=`kihamda-daily-clear-v1-${game}-${date}`;
        localStorage.setItem(key,'1');
        const before=JSON.stringify({...localStorage}), cleared=await findUntouchedDaily();
        const preserved=JSON.stringify({...localStorage})===before;
        localStorage.setItem(key,'broken');
        const invalid=await findUntouchedDaily();
        localStorage.removeItem(key);
        localStorage.setItem(`kihamda-daily-clear-v1-${game}-2000-01-01`,'1');
        const past=await findUntouchedDaily();
        results.push({game,cleared,invalid,past,preserved});
      }
      localStorage.clear();return results;
    });
    for(const result of markerChecks){assert.notEqual(result.cleared,result.game);assert.equal(result.invalid,result.game);assert.equal(result.past,result.game);assert(result.preserved);}
    await dailyLookupPage.goto(`${origin}/game.html?game=sort&mode=daily`);
    const sessionChecks=await dailyLookupPage.evaluate(async()=>{
      localStorage.clear();
      const memory=()=>{const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
      const swap=memory(), balance=memory();
      swapFive.makeSession(swap,'easy',{date:'2000-01-01'}).load();
      makeBalanceSession(balance,'easy',{date:'2000-01-01'}).load();
      const swapKey='kihamda-swap-v1-easy-daily', balanceKey='kihamda-balance-daily-v1-easy';
      localStorage.setItem(swapKey,swap.getItem(swapKey));
      localStorage.setItem(balanceKey,balance.getItem(balanceKey));
      const past=await findUntouchedDaily();
      localStorage.setItem(swapKey,'broken');
      const invalid=await findUntouchedDaily();
      localStorage.removeItem(swapKey);
      localStorage.setItem(`kihamda-daily-result-v1-swap-${todayInTokyo()}`,'1');
      const pastBalance=await findUntouchedDaily();
      localStorage.setItem(balanceKey,'broken');
      const invalidBalance=await findUntouchedDaily();
      localStorage.removeItem(balanceKey);
      const legacyKey='kihamda-daily-balance';
      const legacy=JSON.stringify({date:'2000-01-01',pairs:[[0,1]],answer:[0],count:1,finished:false});
      localStorage.setItem(legacyKey,legacy);
      const legacyPast=await findUntouchedDaily();
      localStorage.setItem(`${legacyKey}-previous`,legacy);
      const legacyDuplicate=await findUntouchedDaily();
      localStorage.removeItem(`${legacyKey}-previous`);
      localStorage.setItem(legacyKey,JSON.stringify({date:todayInTokyo(),pairs:[[0,1]],answer:[0],count:1,finished:false}));
      const legacyToday=await findUntouchedDaily();
      const legacyOrder=generateDailyBalance(todayInTokyo());
      localStorage.setItem(legacyKey,JSON.stringify({date:todayInTokyo(),pairs:[[0,1]],answer:[...legacyOrder].reverse(),count:1,finished:true}));
      const legacyWrong=await findUntouchedDaily();
      const legacySolved=JSON.stringify({date:todayInTokyo(),pairs:[[0,1]],answer:legacyOrder,count:1,finished:true});
      localStorage.setItem(legacyKey,legacySolved);
      const legacyCorrect=await findUntouchedDaily(), legacyPreserved=localStorage.getItem(legacyKey)===legacySolved;
      localStorage.setItem(legacyKey,'broken');
      const legacyBroken=await findUntouchedDaily();
      localStorage.clear();
      const today=todayInTokyo(), activeSwap=memory(), swapSession=swapFive.makeSession(activeSwap,'easy',{date:today});
      swapSession.load();
      localStorage.setItem(swapKey,activeSwap.getItem(swapKey));
      const swapInProgress=await findUntouchedDaily();
      const swapState=swapSession.view(), values=swapState.state.values;
      let pair;
      for(let a=0;a<values.length;a++)for(let b=a+1;b<values.length;b++){
        const next=[...values];[next[a],next[b]]=[next[b],next[a]];
        if(swapFive.sums(next).every((n,i)=>n===swapState.puzzle.targets[i]))pair=[a,b];
      }
      swapSession.move(...pair);
      localStorage.setItem(swapKey,activeSwap.getItem(swapKey));
      const swapCleared=await findUntouchedDaily();
      localStorage.setItem(`${swapKey}-previous`,activeSwap.getItem(swapKey));
      const swapDuplicate=await findUntouchedDaily();
      localStorage.clear();
      localStorage.setItem(`kihamda-daily-result-v1-swap-${today}`,'1');
      const activeBalance=memory(), balanceSession=makeBalanceSession(activeBalance,'easy',{date:today});
      balanceSession.load();
      localStorage.setItem(balanceKey,activeBalance.getItem(balanceKey));
      const balanceInProgress=await findUntouchedDaily();
      const order=balanceSession.view().puzzle.order;
      balanceSession.setAnswer([...order].reverse());balanceSession.finish();
      localStorage.setItem(balanceKey,activeBalance.getItem(balanceKey));
      const balanceWrong=await findUntouchedDaily();
      balanceSession.restart();balanceSession.setAnswer(order);balanceSession.finish();balanceSession.restart();
      localStorage.setItem(balanceKey,activeBalance.getItem(balanceKey));
      const balanceCleared=await findUntouchedDaily();
      localStorage.removeItem(balanceKey);
      localStorage.setItem(`kihamda-daily-result-v1-balance-${today}`,'0');
      const balanceLegacyWrong=await findUntouchedDaily();
      localStorage.clear();
      localStorage.setItem(`kihamda-daily-result-v1-swap-${todayInTokyo()}`,'1');
      localStorage.setItem(`kihamda-daily-result-v1-balance-${todayInTokyo()}`,'1');
      localStorage.setItem(`kihamda-daily-result-v1-circuit-${todayInTokyo()}`,'1');
      const db=await openDailyDatabase(), key='lights-normal-v2', old=[{date:'2000-01-01',cells:Array(16).fill(false),moves:0}];
      const write=value=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put(value,key);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
      await write(old);
      const oldDb=await findUntouchedDaily();
      await write([{date:todayInTokyo(),cells:Array(16).fill(false),moves:0}]);
      const todayDb=await findUntouchedDaily();
      await write([{date:todayInTokyo(),cells:[true,...Array(15).fill(false)],moves:1}]);
      const unfinishedDb=await findUntouchedDaily();
      await write([{date:'2000-01-01',cells:'broken',moves:0}]);
      const invalidDb=await findUntouchedDaily();
      const after=await new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),request=tx.objectStore('games').get(key);tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error)});
      db.close();
      return {past,invalid,pastBalance,invalidBalance,legacyPast,legacyDuplicate,legacyToday,legacyWrong,legacyCorrect,legacyPreserved,legacyBroken,swapInProgress,swapCleared,swapDuplicate,balanceInProgress,balanceWrong,balanceCleared,balanceLegacyWrong,oldDb,todayDb,unfinishedDb,invalidDb,after};
    });
    assert.equal(sessionChecks.past,'swap');
    assert.equal(sessionChecks.invalid,'balance');
    assert.equal(sessionChecks.pastBalance,'balance');
    assert.notEqual(sessionChecks.invalidBalance,'balance');
    assert.equal(sessionChecks.legacyPast,'balance');
    assert.notEqual(sessionChecks.legacyDuplicate,'balance');
    assert.equal(sessionChecks.legacyToday,'balance');
    assert.equal(sessionChecks.legacyWrong,'balance');
    assert.notEqual(sessionChecks.legacyCorrect,'balance');
    assert(sessionChecks.legacyPreserved);
    assert.notEqual(sessionChecks.legacyBroken,'balance');
    assert.equal(sessionChecks.swapInProgress,'swap');
    assert.notEqual(sessionChecks.swapCleared,'swap');
    assert.notEqual(sessionChecks.swapDuplicate,'swap');
    assert.equal(sessionChecks.balanceInProgress,'balance');
    assert.equal(sessionChecks.balanceWrong,'balance');
    assert.notEqual(sessionChecks.balanceCleared,'balance');
    assert.equal(sessionChecks.balanceLegacyWrong,'balance');
    assert.equal(sessionChecks.oldDb,'lights');
    assert.notEqual(sessionChecks.todayDb,'lights');
    assert.equal(sessionChecks.unfinishedDb,'lights');
    assert.notEqual(sessionChecks.invalidDb,'lights');
    assert.equal(sessionChecks.after[0].cells,'broken');
    await dailyLookupPage.close();
    const invalidPage = await browser.newPage();
    for (const id of ['unknown','__proto__','toString']) {
      await invalidPage.goto(`${origin}/game.html?game=${id}`);
      assert.equal(await invalidPage.locator('#title').textContent(), 'ゲームが見つかりません');
      assert.equal(await invalidPage.locator('.back').getAttribute('href'), '/#games');
    }
    await invalidPage.close();
    const landscape = await browser.newPage({viewport:{width:667,height:375}});
    await landscape.goto(`${origin}/game.html?game=dodge`);
    assert(await landscape.evaluate(() => document.querySelector('#controls').getBoundingClientRect().bottom <= innerHeight));
    assert(await landscape.getByRole('button',{name:'スタート'}).isVisible());
    await landscape.close();
    const datePage = await browser.newPage();
    await datePage.clock.install({time: new Date('2026-10-27T14:59:00Z')});
    await datePage.goto(`${origin}/game.html?game=garden`);
    assert((await datePage.locator('#category').textContent()).includes('2026-10-27'));
    const beforeMidnight = await datePage.locator('.garden-clue').allTextContents();
    await datePage.clock.setFixedTime(new Date('2026-10-27T15:01:00Z'));
    await datePage.reload();
    assert((await datePage.locator('#category').textContent()).includes('2026-10-28'));
    assert.notDeepEqual(await datePage.locator('.garden-clue').allTextContents(), beforeMidnight);
    await datePage.close();
  } finally { await browser.close(); server.close(); }
  console.log('Browser checks passed');
})().catch(e => { console.error(e); server.close(); process.exitCode=1; });
