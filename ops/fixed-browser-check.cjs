const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.resolve(process.env.SITE_DIR || 'preview');
let commonRequests = 0;
const server = http.createServer((req, res) => {
  if (new URL(req.url, 'http://localhost').pathname.endsWith('/game-common.js')) {
    commonRequests++;
    res.setHeader('Cache-Control', 'public, max-age=3600');
  }
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return res.writeHead(400).end();
  fs.readFile(file, (error, data) => {
    if (error) return res.writeHead(404).end();
    res.setHeader('Content-Type', {'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.png':'image/png'}[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    // With cacheable release assets, a second game reuses the common runtime.
    {
      const p=await browser.newPage();
      const before=commonRequests;
      await p.goto(`${origin}/play-sum.html?difficulty=easy`);
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length===6);
      await p.goto(`${origin}/play-path.html`);
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length>0);
      assert.equal(commonRequests-before,1);
      await p.close();
    }
    // Home progress stays stable during refresh and remains usable by keyboard.
    for (const width of [375,1280]) {
      const p=await browser.newPage({viewport:{width,height:800}});
      await p.goto(`${origin}/index.html`);
      await p.evaluate(()=>localStorage.setItem(`kihamda-daily-clear-v1-swap-${new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}`,'1'));
      await p.reload();
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      const link=p.getByRole('link',{name:/たし算スワップ.*クリア済み/});
      assert.equal(await link.count(),1);
      await p.locator('.cta').focus(); await p.keyboard.press('Tab');
      assert(await link.evaluate(el=>el===document.activeElement));
      await p.evaluate(()=>{window.badgeBefore=document.querySelector('.daily-badge');window.progressMutations=0;new MutationObserver(records=>window.progressMutations+=records.length).observe(document.querySelector('.daily-summary'),{childList:true,subtree:true,characterData:true});window.dispatchEvent(new Event('storage'));});
      await p.waitForTimeout(300);
      assert(await p.evaluate(()=>window.badgeBefore===document.querySelector('.daily-badge')&&window.progressMutations===0));
      assert(await link.evaluate(el=>el===document.activeElement));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.keyboard.press('Enter'); await p.waitForURL(/play-swap\.html/);
      await p.close();
    }
    // Losing storage access must not leave an obsolete clear badge on a focused link.
    {
      const p=await browser.newPage();
      await p.goto(`${origin}/index.html`);
      await p.evaluate(()=>localStorage.setItem(`kihamda-daily-clear-v1-swap-${new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}`,'1'));
      await p.reload();await p.waitForFunction(()=>document.querySelector('.daily-badge'));
      const link=p.locator('.daily-link').first();await link.focus();
      await p.evaluate(()=>{window.savedStorage=localStorage;window.storageDescriptor=Object.getOwnPropertyDescriptor(window,'localStorage');Object.defineProperty(window,'localStorage',{configurable:true,get(){throw Error('denied')}});window.dispatchEvent(new Event('storage'));});
      await p.waitForFunction(()=>document.querySelector('.daily-summary').hidden && !document.querySelector('.daily-badge'));
      assert(await link.evaluate(el=>el===document.activeElement));
      await p.evaluate(()=>{Object.defineProperty(window,'localStorage',window.storageDescriptor);window.dispatchEvent(new Event('storage'));});
      await p.waitForFunction(()=>!document.querySelector('.daily-summary').hidden && document.querySelector('.daily-badge'));
      assert.equal(await p.evaluate(()=>window.savedStorage.length),1);
      assert(await link.evaluate(el=>el===document.activeElement));
      await p.close();
    }
    // Read existing IndexedDB records even when the database-listing API is unavailable.
    {
      const p=await browser.newPage();
      await p.addInitScript(()=>{window.listDatabases=indexedDB.databases.bind(indexedDB);Object.defineProperty(indexedDB,'databases',{value:undefined});});
      await p.goto(`${origin}/index.html`);
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 0 / 8 クリア'));
      assert.equal(await p.evaluate(async()=> (await window.listDatabases()).some(db=>db.name==='kihamda-games-daily')),false);
      const record={date:await p.evaluate(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())),cells:Array(16).fill(false),moves:1};
      await p.evaluate(async record=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result)});await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put([record],'lights');tx.oncomplete=resolve});db.close()},record);
      await p.reload();await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      assert.deepEqual(await p.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get('lights');r.onsuccess=()=>resolve(r.result)});db.close();return value}),[record]);
      assert.equal(await p.evaluate(()=>localStorage.length),0);
      await p.close();
    }
    const metadataPage = await browser.newPage();
    for (const route of ['index.html', ...fs.readdirSync(root).filter(name => /^play-[a-z]+\.html$/.test(name))]) {
      await metadataPage.goto(`${origin}/${route}`);
      const metadata = await metadataPage.evaluate(() => ({
        title: document.querySelector('meta[property="og:title"]')?.content,
        description: document.querySelector('meta[property="og:description"]')?.content,
        image: document.querySelector('meta[property="og:image"]')?.content,
        card: document.querySelector('meta[name="twitter:card"]')?.content,
        structured: [...document.querySelectorAll('script[type="application/ld+json"]')].map(el => JSON.parse(el.textContent))
      }));
      assert(metadata.title && metadata.description && metadata.image);
      assert.equal(metadata.card, 'summary_large_image');
      if (route !== 'index.html') assert.deepEqual(metadata.structured.map(item => item['@type']), ['VideoGame', 'BreadcrumbList']);
      const imageResponse = await metadataPage.request.get(origin + new URL(metadata.image).pathname);
      assert.equal(imageResponse.status(), 200);
      assert.equal(imageResponse.headers()['content-type'], 'image/png');
      const image = await imageResponse.body();
      assert.equal(image.readUInt32BE(16), 1200);
      assert.equal(image.readUInt32BE(20), 630);
    }
    await metadataPage.close();
    for (const width of [375,1280]) {
      const guidePage=await browser.newPage({viewport:{width,height:800}});
      await guidePage.goto(`${origin}/play-timing.html`);
      assert(await guidePage.locator('#timing-guide').isVisible());
      assert.equal(await guidePage.locator('#timing-guide li').count(),5);
      assert.equal(await guidePage.locator('.game-guide').count(),1);
      assert(await guidePage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      for (const id of ['order','dodge']) {
        await guidePage.goto(`${origin}/play-${id}.html`);
        assert(await guidePage.locator(`#${id}-guide`).isVisible());
        assert.equal(await guidePage.locator(`#${id}-guide li`).count(),5);
        assert.equal(await guidePage.locator('.game-guide').count(),1);
        assert(await guidePage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert(await guidePage.locator('#board').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.game-guide').getBoundingClientRect().top));
      }
      await guidePage.close();
    }
    // Complete a daily puzzle through the board and verify the resulting navigation and home count.
    for (const width of [375,1280]) {
      const p=await browser.newPage({viewport:{width,height:800}});
      const levelRequests=[], recoveryRequests=[];
      p.on('request',request=>{const pathname=new URL(request.url()).pathname;if (/\/(garden|sum|path)-levels\.json$/.test(pathname)) levelRequests.push(pathname);if (pathname.endsWith('/daily-recovery.js')) recoveryRequests.push(pathname);});
      if (width===375) await p.addInitScript(()=>Object.defineProperty(indexedDB,'databases',{value:()=>Promise.reject(new Error('listing unavailable'))}));
      await p.goto(`${origin}/play-sum.html?difficulty=easy`);
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length===6&&!document.querySelector('#restart').disabled);
      assert.deepEqual(levelRequests,[]);
      assert.deepEqual(recoveryRequests,[]);
      const selection=await p.evaluate(()=>{const {values,target}=generateFiveSum('easy',todayInTokyo());for(let a=0;a<values.length;a++)for(let b=a+1;b<values.length;b++)for(let c=b+1;c<values.length;c++)if(values[a]+values[b]+values[c]===target)return [a,b,c];return null});
      assert(selection);
      await p.locator('#board button').nth(selection[0]).click();
      await p.waitForFunction(()=>!document.querySelector('#restart').disabled);
      await p.reload();
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length===6&&!document.querySelector('#restart').disabled);
      assert.equal(await p.locator('#board button').nth(selection[0]).getAttribute('aria-pressed'),'true');
      assert.deepEqual(levelRequests,[]);
      assert.deepEqual(recoveryRequests,[]);
      for(const index of selection.slice(1)){await p.locator('#board button').nth(index).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await p.waitForFunction(()=>localStorage.getItem(`kihamda-daily-clear-v1-sum-${todayInTokyo()}`)==='1');
      await p.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
      assert.deepEqual(levelRequests.map(name=>name.split('/').pop()).sort(),['garden-levels.json','path-levels.json']);
      assert.equal(recoveryRequests.length,1);
      assert.equal(await p.locator('.next-daily a').getAttribute('href'),'play-path.html');
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert(await p.locator('.next-games p').filter({hasText:'日替わりパズルは明日も新しい問題で遊べるよ。'}).isVisible());
      await p.locator('.next-daily a').click();
      await p.waitForFunction(()=>document.querySelector('#title').textContent==='まいにち道つなぎ');
      await p.waitForFunction(()=>typeof todayInTokyo==='function');
      assert(await p.evaluate(()=>localStorage.getItem(`kihamda-daily-clear-v1-sum-${todayInTokyo()}`)==='1'));
      await p.goto(`${origin}/index.html`);
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      assert.equal(await p.locator('.daily-link').nth(5).locator('.daily-badge').count(),1);
      await p.close();
    }
    // A temporary failure to load recommendation validators must allow a retry.
    {
      const p=await browser.newPage();
      await p.route('**/daily-recovery.js',route=>route.abort());
      await p.goto(`${origin}/play-sort.html`);
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length>0);
      assert.equal(await p.evaluate(()=>findUntouchedDaily()),null);
      await p.unroute('**/daily-recovery.js');
      assert.equal(await p.evaluate(()=>findUntouchedDaily()),'swap');
      await p.close();
    }
    // Solve today's garden through the board, then check the recommendation and home summary.
    for (const width of [375,1280]) {
      const p=await browser.newPage({viewport:{width,height:800}});
      await p.goto(`${origin}/play-garden.html`);
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length===16&&!document.querySelector('#restart').disabled);
      const solution=await p.evaluate(()=>{const clues=[...document.querySelectorAll('.garden-clue')].map(el=>Number(el.textContent)),cols=clues.slice(1,5),rows=clues.slice(5);for(let mask=0;mask<65536;mask++)if(rows.every((n,r)=>[0,1,2,3].reduce((v,c)=>v+((mask>>(r*4+c))&1),0)===n)&&cols.every((n,c)=>[0,1,2,3].reduce((v,r)=>v+((mask>>(r*4+c))&1),0)===n))return mask;return null});
      assert.notEqual(solution,null);
      for(let i=0;i<16;i++)if((solution>>i)&1){await p.locator('#board button').nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await p.waitForFunction(()=>localStorage.getItem(`kihamda-daily-clear-v1-garden-${todayInTokyo()}`)==='1');
      await p.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
      assert.equal(await p.locator('.next-daily a').getAttribute('href'),'play-sum.html');
      assert(await p.locator('.next-games p').filter({hasText:'日替わりパズルは明日も新しい問題で遊べるよ。'}).isVisible());
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.locator('.next-daily a').click();
      await p.waitForFunction(()=>document.querySelector('#title').textContent==='ぴったり3枚');
      await p.goto(`${origin}/index.html`);
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      assert.equal(await p.locator('.daily-link').nth(4).locator('.daily-badge').count(),1);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.close();
    }
    // Solve the easy daily path through the board and follow its next recommendation.
    for (const width of [375,1280]) {
      const p=await browser.newPage({viewport:{width,height:800}});
      await p.goto(`${origin}/play-path.html?difficulty=easy`);
      await p.waitForFunction(()=>document.querySelectorAll('#board button').length===9&&!document.querySelector('#restart').disabled);
      const steps=await p.evaluate(()=>{
        const puzzle=generateFivePath('easy',todayInTokyo()),size=puzzle.size;
        function solve(steps){const state=validPathSteps(puzzle,steps);if(!state)return null;const last=state.trail.at(-1);if(last===puzzle.goal)return steps;for(const next of [last-size,last+size,...(last%size?[last-1]:[]),...(last%size<size-1?[last+1]:[])]){if(next<0||next>=size*size)continue;const result=solve([...steps,[next]]);if(result)return result}return null}
        return solve([]);
      });
      assert(steps);
      for(const [index] of steps){await p.locator('#board button').nth(index).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await p.waitForFunction(()=>localStorage.getItem(`kihamda-daily-clear-v1-path-${todayInTokyo()}`)==='1');
      await p.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
      assert.equal(await p.locator('.next-daily a').getAttribute('href'),'play-sort.html?mode=daily');
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.locator('.next-daily a').click();
      await p.waitForFunction(()=>document.querySelector('#title').textContent==='いろわけボトル');
      await p.goto(`${origin}/index.html`);
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      assert.equal(await p.locator('.daily-link').nth(6).locator('.daily-badge').count(),1);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.close();
    }
    // Solve the daily bottle puzzle and verify its completion is reflected at home.
    for (const width of [375,1280]) {
      const p=await browser.newPage({viewport:{width,height:800}});
      await p.goto(`${origin}/play-sort.html?mode=daily`);
      await p.waitForFunction(()=>document.querySelectorAll('#board>button:not(.sort-undo)').length===4&&!document.querySelector('#restart').disabled);
      const buttons=p.locator('#board>button:not(.sort-undo)');
      const start=await buttons.evaluateAll(bs=>bs.map(b=>Array.from(b.querySelectorAll('.sort-slot')).reverse().map(s=>s.textContent).filter(Boolean)));
      const key=t=>JSON.stringify(t),queue=[[start,[]]],seen=new Set([key(start)]);let solution;
      for(let n=0;n<queue.length&&!solution;n++){const [t,steps]=queue[n];if(t.every(a=>!a.length||(a.length===3&&a.every(c=>c===a[0])))){solution=steps;break}for(let i=0;i<4;i++)for(let j=0;j<4;j++){if(i===j||!t[i].length||t[j].length===3||(t[j].length&&t[j].at(-1)!==t[i].at(-1)))continue;const next=t.map(a=>[...a]);next[j].push(next[i].pop());if(!seen.has(key(next))){seen.add(key(next));queue.push([next,[...steps,[i,j]]])}}}
      assert(solution);
      for(const [i,j] of solution){await buttons.nth(i).click();await buttons.nth(j).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('クリア'));
      await p.waitForFunction(()=>localStorage.getItem(`kihamda-daily-clear-v1-sort-${todayInTokyo()}`)==='1');
      await p.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
      assert.equal(await p.locator('.next-daily a').getAttribute('href'),'play-swap.html?mode=daily');
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.locator('.next-daily a').click();await p.waitForFunction(()=>document.querySelector('#title').textContent==='たし算スワップ');
      await p.goto(`${origin}/index.html`);await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      assert.equal(await p.locator('.daily-link').nth(7).locator('.daily-badge').count(),1);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.close();
    }
    // Complete the other four daily games through their real controls.
    for (const width of [375,1280]) for (const [game,next,index,legacy] of [['swap','balance',0],['balance','circuit',1],['circuit','lights',2,true],['circuit','lights',2,false],['lights','garden',3]]) {
      const p=await browser.newPage({viewport:{width,height:800}});
      const recoveryRequests=[];
      p.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/daily-recovery.js')) recoveryRequests.push(request.url());});
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const query=legacy?'?difficulty=legacy&version=1':'?mode=daily';
      await p.goto(`${origin}/play-${game}.html${query}`);
      await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      assert.equal(recoveryRequests.length,0);
      if(game==='swap') {
        const goal=await p.evaluate(()=>generateDailySwap('2026-10-30').goal),cells=p.locator('#board > button');
        for(let i=0;i<9;i++){const values=(await cells.allTextContents()).map(Number);if(values[i]!==goal[i]){await cells.nth(i).click();await cells.nth(values.indexOf(goal[i])).click();if((await p.locator('#status').textContent()).startsWith('クリア'))break}}
      } else if(game==='balance') {
        const order=await p.evaluate(()=>generateDailyBalance('2026-10-30'));
        await p.locator('.balance-mode').nth(1).click();for(const i of order)await p.locator('.balance-choice').nth(i).click();await p.locator('.balance-submit').click();
      } else if(game==='circuit') {
        const d=Math.floor(Date.UTC(2026,9,30)/86400000),fixtures=JSON.parse(fs.readFileSync('ops/circuit-fixtures.json','utf8')).normal;
        const presses=legacy?(await p.evaluate(()=>generateCircuitPuzzle(2026,10,30).turns)).map(n=>(4-n)%4):fixtures[(d+73*Math.floor(d/256))%256].presses,cells=p.locator('#board button');
        for(let i=0;i<presses.length;i++)for(let j=0;j<presses[i];j++){if((await p.locator('#status').textContent()).startsWith('クリア'))break;await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      } else {
        const fixtures=JSON.parse(fs.readFileSync('ops/lights-fixtures.json','utf8')).normal,d=Math.floor(Date.UTC(2026,9,30)/86400000),solution=fixtures[(d+7*Math.floor(d/fixtures.length))%fixtures.length].solution;
        for(const i of solution){await p.locator('#board button').nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }
      await p.waitForFunction(()=>/^(クリア！|正解！)/.test(document.querySelector('#status').textContent));
      await p.waitForFunction(game=>localStorage.getItem(`kihamda-daily-clear-v1-${game}-2026-10-30`)==='1',game);
      if(game==='circuit'&&!legacy){await p.reload();await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));}
      await p.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
      if(game==='swap'||game==='balance') assert.equal(recoveryRequests.length,1);
      assert.equal(await p.locator('.next-daily a').getAttribute('href'),`play-${next}.html${['balance','lights'].includes(next)?'?mode=daily':''}`);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.locator('.next-daily a').click();await p.waitForFunction(next=>new URL(location.href).pathname.includes(`play-${next}.html`) ,next);
      await p.goto(`${origin}/index.html`);await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
      assert.equal(await p.locator('.daily-link').nth(index).locator('.daily-badge').count(),1);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await p.close();
    }
    // Legacy swap progress remains eligible unless today's board is solved.
    {
      const p=await browser.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await p.goto(`${origin}/play-sort.html?mode=daily`);
      await p.waitForFunction(()=>typeof findUntouchedDaily==='function');
      const result=await p.evaluate(async()=>{
        localStorage.clear();
        const date=todayInTokyo(), puzzle=generateDailySwap(date), key='kihamda-daily-swap';
        const active={date,values:puzzle.values,moves:0}, solved={date,values:puzzle.goal,moves:3};
        const check=async value=>{const raw=JSON.stringify(value);localStorage.setItem(key,raw);return [await findUntouchedDaily(),localStorage.getItem(key)===raw]};
        const past=await check({...active,date:'2000-01-01'}), unfinished=await check(active), cleared=await check(solved), invalid=await check({...active,values:Array(9).fill(1)});
        localStorage.setItem(key,JSON.stringify(active));localStorage.setItem(`${key}-previous`,JSON.stringify(active));
        const duplicate=await findUntouchedDaily();localStorage.clear();
        const db=await openDailyDatabase();
        const write=value=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put(value,'swap');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
        await write([active]);const idbUnfinished=await findUntouchedDaily();
        await write([solved]);const idbCleared=await findUntouchedDaily();
        Object.defineProperty(indexedDB,'databases',{value:undefined,configurable:true});
        const fallbackCleared=await findUntouchedDaily();
        await write([active]);const fallbackUnfinished=await findUntouchedDaily();
        delete indexedDB.databases;await write([solved]);
        const stored=await new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),get=tx.objectStore('games').get('swap');tx.oncomplete=()=>resolve(get.result);tx.onabort=()=>reject(tx.error)});
        db.close();return {past,unfinished,cleared,invalid,duplicate,idbUnfinished,idbCleared,fallbackCleared,fallbackUnfinished,stored,solved};
      });
      for(const name of ['past','unfinished'])assert.equal(result[name][0],'swap',name);
      for(const name of ['cleared','invalid'])assert.notEqual(result[name][0],'swap',name);
      for(const name of ['past','unfinished','cleared','invalid'])assert(result[name][1],name);
      assert.notEqual(result.duplicate,'swap');
      assert.equal(result.idbUnfinished,'swap');assert.notEqual(result.idbCleared,'swap');
      assert.equal(result.fallbackUnfinished,'swap');assert.notEqual(result.fallbackCleared,'swap');
      assert.deepEqual(result.stored,[result.solved]);await p.close();
    }
    // Legacy balance records in IndexedDB remain untouched while recommendations are checked.
    {
      const p=await browser.newPage();
      await p.goto(`${origin}/play-swap.html?mode=daily`);
      const result=await p.evaluate(async()=>{
        localStorage.clear();
        const db=await openDailyDatabase(), date=todayInTokyo(), order=generateDailyBalance(date);
        const active={date,pairs:[[0,1]],answer:[0],count:1,finished:false};
        const wrong={...active,answer:[...order].reverse(),finished:true}, solved={...active,answer:order,finished:true};
        const check=async records=>{
          await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put(records,'balance');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
          const next=await findUntouchedDaily();
          const saved=await new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),get=tx.objectStore('games').get('balance');tx.oncomplete=()=>resolve(get.result);tx.onabort=()=>reject(tx.error)});
          return {next,preserved:JSON.stringify(saved)===JSON.stringify(records)};
        };
        const results={past:await check([{...active,date:'2000-01-01'}]),active:await check([active]),wrong:await check([wrong]),solved:await check([solved]),invalid:await check([{...active,pairs:[[0,0]]}]),duplicate:await check([active,active])};
        db.close();return results;
      });
      for(const name of ['past','active','wrong'])assert.equal(result[name].next,'balance',name);
      for(const name of ['solved','invalid','duplicate'])assert.notEqual(result[name].next,'balance',name);
      for(const value of Object.values(result))assert(value.preserved);
      await p.close();
    }
    // Versioned swap records use the same replay validator as the game.
    {
      const api=require('./swap-five-test-api.cjs'), hard=require('./swap-five-hard-fixtures.json'), fixtures={};
      for(const mode of ['easy','hard','oni','kiwami']) {
        const data=new Map(), store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
        const session=api.makeSession(store,mode,{date:'2026-10-30'});session.load();
        const key=`kihamda-swap-v1-${mode}-daily`, puzzle=session.view().puzzle;
        fixtures[mode]={partial:store.getItem(key)};
        let route;
        if(mode==='easy') {
          for(let a=0;a<puzzle.start.length;a++)for(let b=a+1;b<puzzle.start.length;b++) {
            const values=[...puzzle.start];[values[a],values[b]]=[values[b],values[a]];
            if(api.sums(values).every((v,i)=>v===puzzle.targets[i]))route=[[a,b]];
          }
        } else if(mode==='hard') route=hard.find(item=>item.start===puzzle.start.join('')).route;
        else route=api.candidates.find(item=>JSON.stringify(item.start)===JSON.stringify(puzzle.start)&&JSON.stringify(item.targets)===JSON.stringify(puzzle.targets)).route;
        assert(route,mode);for(const [a,b] of route){session.move(a,b);if(session.view().state.finished)break;}
        assert(session.view().state.finished,mode);session.restart();fixtures[mode].cleared=store.getItem(key);
        const bad=JSON.parse(fixtures[mode].cleared);bad.state.values[0]=99;fixtures[mode].corrupt=JSON.stringify(bad);
      }
      const p=await browser.newPage();await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await p.goto(`${origin}/play-swap.html?mode=daily`);
      const normal=await p.evaluate(()=>generateDailySwap('2026-10-30'));
      fixtures.normal={partial:JSON.stringify({date:'2026-10-30',values:normal.values,moves:0}),cleared:JSON.stringify({date:'2026-10-30',values:normal.goal,moves:3}),corrupt:JSON.stringify({date:'2026-10-30',values:Array(9).fill(1),moves:3})};
      // Only daily games invoke the daily recommendation after a clear.
      for (const route of ['play-sort.html']) {
        await p.goto(`${origin}/index.html`);await p.evaluate(()=>localStorage.clear());
        const requests=[];const observe=request=>{if(request.url().includes('/swap-five.js'))requests.push(request.url())};
        p.on('request',observe);
        await p.goto(`${origin}/${route}`);
        assert.equal(await p.evaluate(()=>findUntouchedDaily()),'swap');
        assert.equal(requests.length,0);
        await p.evaluate(raw=>localStorage.setItem('kihamda-swap-v1-easy-daily',raw),fixtures.easy.partial);
        assert.deepEqual(await p.evaluate(()=>Promise.all([findUntouchedDaily(),findUntouchedDaily()])),['swap','swap']);
        assert.equal(requests.length,1);
        await p.evaluate(raw=>localStorage.setItem('kihamda-swap-v1-easy-daily',raw),fixtures.easy.cleared);
        assert.notEqual(await p.evaluate(()=>findUntouchedDaily()),'swap');
        p.off('request',observe);
      }
      for(const width of [375,1280]) for(const mode of Object.keys(fixtures)) for(const kind of ['partial','cleared','duplicate','corrupt','invalid']) {
        await p.setViewportSize({width,height:800});await p.goto(`${origin}/index.html`);
        const key=mode==='normal'?'kihamda-daily-swap':`kihamda-swap-v1-${mode}-daily`, value=kind==='invalid'?'broken':fixtures[mode][kind==='duplicate'?'cleared':kind];
        await p.evaluate(({key,value,kind})=>{localStorage.clear();localStorage.setItem(key,value);if(kind==='duplicate')localStorage.setItem(`${key}-previous`,value);},{key,value,kind});
        const before=await p.evaluate(()=>JSON.stringify({...localStorage}));
        const engine=mode==='normal'?null:p.waitForResponse(response=>response.url().includes('/swap-five.js'));
        await p.goto(`${origin}/index.html`);if(engine){assert((await engine).ok());await p.waitForFunction(()=>typeof swapFive!=='undefined');await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
        const expected=kind==='cleared'?1:0;
        await p.waitForFunction(expected=>document.querySelector('.daily-summary').textContent===`今日 ${expected} / 8 クリア　連続クリア ${expected}日`,expected);
        assert.equal(await p.locator('.daily-link').first().locator('.daily-badge').count(),expected);
        assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await p.evaluate(async raw=>{
        localStorage.clear();const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
        await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put([JSON.parse(raw)],'swap');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
      },fixtures.normal.cleared);
      await p.goto(`${origin}/index.html`);
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 1 / 8 クリア　連続クリア 1日');
      const preserved=await p.evaluate(async()=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get('swap');r.onsuccess=()=>resolve(r.result)});db.close();return JSON.stringify(value[0]);});
      assert.equal(preserved,fixtures.normal.cleared);assert.equal(await p.evaluate(()=>localStorage.length),0);
      await p.close();
    }
    // Saved comparison sessions are counted without modifying them.
    {
      const p=await browser.newPage({viewport:{width:375,height:800}});
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await p.goto(`${origin}/play-balance.html?mode=daily`);
      const fixtures=await p.evaluate(()=>{
        const result={};
        for(const mode of ['easy','normal','hard','oni','kiwami']) {
          const data=new Map(), store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
          const session=makeBalanceSession(store,mode,{date:'2026-10-30'});session.load();
          const key=`kihamda-balance-daily-v1-${mode}`, order=session.view().puzzle.order;
          result[mode]={partial:store.getItem(key)};
          if(mode==='oni') for(let i=1;i<order.length;i++) session.weigh(order[i-1],order[i]);
          session.setAnswer([...order].reverse());session.finish();result[mode].wrong=store.getItem(key);
          session.restart();if(mode==='oni') for(let i=1;i<order.length;i++) session.weigh(order[i-1],order[i]);
          session.setAnswer(order);session.finish();session.restart();result[mode].cleared=store.getItem(key);
        }
        return result;
      });
      for(const width of [375,1280]) for(const mode of Object.keys(fixtures)) for(const kind of ['partial','wrong','cleared','duplicate','invalid']) {
        await p.setViewportSize({width,height:800});
        await p.goto(`${origin}/play-balance.html?mode=daily`);
        const key=`kihamda-balance-daily-v1-${mode}`, value=kind==='invalid'?'broken':fixtures[mode][kind==='duplicate'?'cleared':kind];
        await p.evaluate(({key,value,kind})=>{localStorage.clear();localStorage.setItem(key,value);if(kind==='duplicate')localStorage.setItem(`${key}-previous`,value);},{key,value,kind});
        const before=await p.evaluate(()=>JSON.stringify({...localStorage}));
        await p.goto(`${origin}/index.html`);
        const expected=kind==='cleared'?1:0;
        await p.waitForFunction(expected=>document.querySelector('.daily-summary').textContent===`今日 ${expected} / 8 クリア　連続クリア ${expected}日`,expected);
        assert.equal(await p.locator('.daily-link').nth(1).locator('.daily-badge').count(),expected);
        assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await p.close();
    }
    // Verify all current sum difficulties and both storage sources at the home entry.
    {
      const levels=JSON.parse(fs.readFileSync('site/sum-levels.json','utf8'));
      const game=fs.readFileSync('site/game.js','utf8');
      assert.deepEqual(levels,JSON.parse(game.match(/sumLevels=(\{[^\n]+\});/)[1]));
      const fixtures=JSON.parse(fs.readFileSync('ops/sum-five-fixtures.json','utf8'));
      const p=await browser.newPage();await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await p.goto(`${origin}/play-sum.html`);
      const normalPuzzle=await p.evaluate(()=>generateSumPuzzle(2026,10,30));
      for(const mode of ['easy','normal','hard','oni','kiwami']) {
        const day=Math.floor(Date.UTC(2026,9,30)/86400000), index=(day+7*Math.floor(day/100))%100;
        const puzzle=mode==='normal'?normalPuzzle:fixtures[mode][index];
        let groups=mode==='normal'?null:(mode==='easy'||mode==='hard'?[puzzle.solution]:puzzle.solution);
        if(!groups) { outer:for(let a=0;a<puzzle.values.length;a++)for(let b=a+1;b<puzzle.values.length;b++)for(let c=b+1;c<puzzle.values.length;c++)if(puzzle.values[a]+puzzle.values[b]+puzzle.values[c]===puzzle.target){groups=[[puzzle.values[a],puzzle.values[b],puzzle.values[c]]];break outer;} }
        const owners=puzzle.values.map(value=>groups.findIndex(group=>group.includes(value)));
        const record={date:'2026-10-30',owners,moves:owners.filter(x=>x>=0).length},key=`sum-${mode}-v2`;
        for(const width of [375,1280]) for(const kind of ['complete','partial','duplicate','database']) {
          await p.setViewportSize({width,height:800});
          await p.evaluate(async ({key,record,kind})=>{
            localStorage.clear();const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
            await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');store.clear();if(kind==='database')store.put([record],key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
            if(kind!=='database'){const item=kind==='partial'?{...record,owners:record.owners.map((v,i)=>i===record.owners.findIndex(x=>x>=0)?-1:v)}:record;localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(item));if(kind==='duplicate')localStorage.setItem(`kihamda-daily-${key}-previous`,JSON.stringify(item));}
          },{key,record,kind});
          const before=await p.evaluate(()=>JSON.stringify({...localStorage})),response=p.waitForResponse(r=>r.url().includes('sum-levels.json'));
          await p.goto(`${origin}/index.html`);assert((await response).ok());await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const expected=['complete','database'].includes(kind)?1:0;
          await p.waitForFunction(expected=>document.querySelector('.daily-summary').textContent===`今日 ${expected} / 8 クリア　連続クリア ${expected}日`,expected);
          assert.equal(await p.locator('.daily-link').nth(5).locator('.daily-badge').count(),expected);assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(kind==='database')assert.deepEqual(await p.evaluate(async key=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get(key);r.onsuccess=()=>resolve(r.result)});db.close();return value},key),[record]);
        }
      }
      await p.close();
    }

    // Verify current bottle histories at the home entry point.
    {
      const levels=JSON.parse(fs.readFileSync('site/sort-levels.json','utf8'));
      assert.deepEqual(levels,JSON.parse(fs.readFileSync('site/game.js','utf8').match(/sortTrialBoards=(\{[^\n]+\});/)[1]));
      const fixtures=JSON.parse(fs.readFileSync('ops/sort-five-fixtures.json','utf8'));
      const p=await browser.newPage();await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const records=[];
      for(const mode of ['easy','normal','hard','oni','kiwami']) {
        const record={date:'2026-10-30',actions:fixtures[mode]},key=`sort-${mode}-v2`;records.push({key,record});
        for(const width of [375,1280]) for(const kind of ['complete','partial','duplicate','database','invalid','after-win']) {
          await p.setViewportSize({width,height:800});
          await p.goto(`${origin}/index.html`);
          await p.evaluate(async ({key,record,kind})=>{
            localStorage.clear();const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
            await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');store.clear();if(kind==='database')store.put([record],key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
            if(kind!=='database'){const item=kind==='partial'?{...record,actions:record.actions.slice(0,-1)}:kind==='invalid'?{...record,actions:[[9,0]]}:kind==='after-win'?{...record,actions:[...record.actions,[0,1]]}:record;localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(item));if(kind==='duplicate')localStorage.setItem(`kihamda-daily-${key}-previous`,JSON.stringify(item));}
          },{key,record,kind});
          const before=await p.evaluate(()=>JSON.stringify({...localStorage})),response=p.waitForResponse(r=>r.url().includes('sort-levels.json'));
          await p.goto(`${origin}/index.html`);assert((await response).ok());const expected=['complete','database'].includes(kind)?1:0;
          await p.waitForFunction(expected=>document.querySelector('.daily-summary').textContent===`今日 ${expected} / 8 クリア　連続クリア ${expected}日`,expected);
          assert.equal(await p.locator('.daily-link').nth(7).locator('.daily-badge').count(),expected);assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(kind==='database')assert.deepEqual(await p.evaluate(async key=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get(key);r.onsuccess=()=>resolve(r.result)});db.close();return value},key),[record]);
        }
      }
      await p.goto(`${origin}/play-swap.html?mode=daily`);
      const comparison=await p.evaluate(async records=>{
        const db=await new Promise(resolve=>{const request=indexedDB.open('kihamda-games-daily');request.onsuccess=()=>resolve(request.result)});
        await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').clear();tx.oncomplete=resolve});db.close();
        const results=[];
        for(const {key,record} of records){
          localStorage.clear();for(const game of ['balance','circuit','lights','garden','sum','path'])localStorage.setItem(`kihamda-daily-${game}-invalid`,'invalid');
          localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify({...record,actions:record.actions.slice(0,-1)}));const partial=await findUntouchedDaily();
          localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(record));const complete=await findUntouchedDaily();results.push({partial,complete});
        }
        return results;
      },records);
      for(const result of comparison){assert.equal(result.partial,'sort');assert.notEqual(result.complete,'sort');}
      await p.close();
    }

    // Verify current path records at the home entry point.
    {
      const levels=JSON.parse(fs.readFileSync('site/path-levels.json','utf8'));
      assert.deepEqual(levels,JSON.parse(fs.readFileSync('site/game.js','utf8').match(/pathLevels=(\{[^\n]+\});/)[1]));
      const fixtures=JSON.parse(fs.readFileSync('ops/path-five-fixtures.json','utf8'));
      const p=await browser.newPage();await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});await p.goto(`${origin}/play-path.html`);
      const normalPuzzle=await p.evaluate(()=>generatePathPuzzle(2026,10,30));
      const pathRecords=[];
      for(const mode of ['easy','normal','hard','oni','kiwami']) {
        const day=Math.floor(Date.UTC(2026,9,30)/86400000),items=fixtures[mode],puzzle=mode==='normal'?normalPuzzle:items[(day+7*Math.floor(day/items.length))%items.length],solution=puzzle.solution,steps=[];
        for(let i=1;i<solution.length;i++){const first=solution[i];if(puzzle.portal?.includes(first))steps.push([first,solution[++i]]);else steps.push([first]);}
        const record={date:'2026-10-30',steps,moves:steps.length},key=`path-${mode}-v2`;pathRecords.push({key,record});
        for(const width of [375,1280]) for(const kind of ['complete','partial','duplicate','database']) {
          await p.setViewportSize({width,height:800});
          await p.evaluate(async ({key,record,kind})=>{
            localStorage.clear();const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
            await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');store.clear();if(kind==='database')store.put([record],key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
            if(kind!=='database'){const item=kind==='partial'?{...record,steps:record.steps.slice(0,-1)}:record;localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(item));if(kind==='duplicate')localStorage.setItem(`kihamda-daily-${key}-previous`,JSON.stringify(item));}
          },{key,record,kind});
          const before=await p.evaluate(()=>JSON.stringify({...localStorage})),response=p.waitForResponse(r=>r.url().includes('path-levels.json'));
          await p.goto(`${origin}/index.html`);assert((await response).ok());await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const expected=['complete','database'].includes(kind)?1:0;
          await p.waitForFunction(expected=>document.querySelector('.daily-summary').textContent===`今日 ${expected} / 8 クリア　連続クリア ${expected}日`,expected);
          assert.equal(await p.locator('.daily-link').nth(6).locator('.daily-badge').count(),expected);assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(kind==='database')assert.deepEqual(await p.evaluate(async key=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get(key);r.onsuccess=()=>resolve(r.result)});db.close();return value},key),[record]);
        }
      }
      await p.goto(`${origin}/play-swap.html?mode=daily`);
      const comparison=await p.evaluate(async records=>{
        const db=await new Promise(resolve=>{const request=indexedDB.open('kihamda-games-daily');request.onsuccess=()=>resolve(request.result)});
        await new Promise(resolve=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').clear();tx.oncomplete=resolve});db.close();
        const results=[];
        for(const {key,record} of records){
          localStorage.clear();for(const game of ['balance','circuit','lights','garden','sum','sort'])localStorage.setItem(`kihamda-daily-${game}-invalid`,'invalid');
          localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify({...record,steps:record.steps.slice(0,-1)}));const partial=await findUntouchedDaily();
          localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(record));const complete=await findUntouchedDaily();
          results.push({partial,complete});
        }
        return results;
      },pathRecords);
      for(const result of comparison){assert.equal(result.partial,'path');assert.notEqual(result.complete,'path');}
      await p.close();
    }

    // Verify current garden records at the home entry point.
    {
      const levels=JSON.parse(fs.readFileSync('site/garden-levels.json','utf8'));
      assert.deepEqual(levels,JSON.parse(fs.readFileSync('site/game.js','utf8').match(/const gardenLevels=(\{[^\n]+\});/)[1]));
      const p=await browser.newPage();await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});await p.goto(`${origin}/index.html`);
      for(const mode of ['easy','normal','hard','oni','kiwami']) {
        const day=Math.floor(Date.UTC(2026,9,30)/86400000),options=levels[mode],n=options.length,size=['oni','kiwami'].includes(mode)?25:16,solution=options[(day+(size===25?7:5)*Math.floor(day/n))%n];
        const record={date:'2026-10-30',cells:Array.from({length:size},(_,i)=>solution&(1<<i)?1:2),moves:12},key=`garden-${mode}-v2`;
        for(const width of [375,1280]) for(const kind of ['complete','partial','duplicate','database']) {
          await p.setViewportSize({width,height:800});
          await p.evaluate(async ({key,record,kind})=>{
            localStorage.clear();const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
            await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');store.clear();if(kind==='database')store.put([record],key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
            if(kind!=='database'){const item=kind==='partial'?{...record,cells:record.cells.map((v,i)=>i===0?(v===1?0:1):v)}:record;localStorage.setItem(`kihamda-daily-${key}`,JSON.stringify(item));if(kind==='duplicate')localStorage.setItem(`kihamda-daily-${key}-previous`,JSON.stringify(item));}
          },{key,record,kind});
          const before=await p.evaluate(()=>JSON.stringify({...localStorage})),response=p.waitForResponse(r=>r.url().includes('garden-levels.json'));
          await p.goto(`${origin}/index.html`);assert((await response).ok());await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const expected=['complete','database'].includes(kind)?1:0;
          await p.waitForFunction(expected=>document.querySelector('.daily-summary').textContent===`今日 ${expected} / 8 クリア　連続クリア ${expected}日`,expected);
          assert.equal(await p.locator('.daily-link').nth(4).locator('.daily-badge').count(),expected);assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),before);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(kind==='database')assert.deepEqual(await p.evaluate(async key=>{const db=await new Promise(resolve=>{const r=indexedDB.open('kihamda-games-daily');r.onsuccess=()=>resolve(r.result)});const value=await new Promise(resolve=>{const r=db.transaction('games').objectStore('games').get(key);r.onsuccess=()=>resolve(r.result)});db.close();return value},key),[record]);
        }
      }
      await p.close();
    }

    const page = await browser.newPage({viewport:{width:375,height:667},hasTouch:true});
    const staticRecall = await (await fetch(`${origin}/play-recall.html`)).text();
    assert(staticRecall.includes('<section id="recall-guide" class="game-guide">'));
    assert(!staticRecall.includes('id="code-guide"'));
    const staticCode = await (await fetch(`${origin}/play-code.html`)).text();
    assert(staticCode.includes('<section id="code-guide" class="game-guide">'));
    assert(!staticCode.includes('id="memory-guide"'));
    const staticMemory = await (await fetch(`${origin}/play-memory.html`)).text();
    assert(staticMemory.includes('<section id="memory-guide" class="game-guide">'));
    assert(!staticMemory.includes('id="slide-guide"'));
    const staticSlide = await (await fetch(`${origin}/play-slide.html`)).text();
    assert(staticSlide.includes('<section id="slide-guide" class="game-guide">'));
    assert(!staticSlide.includes('id="shift-guide"'));
    const staticShift = await (await fetch(`${origin}/play-shift.html`)).text();
    assert(staticShift.includes('<section id="shift-guide" class="game-guide">'));
    assert(!staticShift.includes('id="series-guide"'));
    const staticSeries = await (await fetch(`${origin}/play-series.html`)).text();
    assert(staticSeries.includes('<section id="series-guide" class="game-guide">'));
    assert(!staticSeries.includes('id="mirror-guide"'));
    const staticMirror = await (await fetch(`${origin}/play-mirror.html`)).text();
    assert(staticMirror.includes('<section id="mirror-guide" class="game-guide">'));
    const staticNumber = await (await fetch(`${origin}/play-number.html`)).text();
    assert(staticNumber.includes('<section id="number-guide" class="game-guide">'));
    const staticThree = await (await fetch(`${origin}/play-three.html`)).text();
    assert(staticThree.includes('<section id="three-guide" class="game-guide">'));
    const staticGarden = await (await fetch(`${origin}/play-garden.html`)).text();
    assert(staticGarden.includes('<section id="garden-guide" class="game-guide">'));
    const staticSort = await (await fetch(`${origin}/play-sort.html`)).text();
    assert(staticSort.includes('<section id="sort-guide" class="game-guide">'));
    const staticSwap = await (await fetch(`${origin}/play-swap.html`)).text();
    assert(staticSwap.includes('<section id="swap-guide" class="game-guide">'));
    const staticLights = await (await fetch(`${origin}/play-lights.html`)).text();
    assert(staticLights.includes('<section id="lights-guide" class="game-guide">'));
    const staticBalance = await (await fetch(`${origin}/play-balance.html`)).text();
    assert(staticBalance.includes('<section id="balance-guide" class="game-guide">'));
    assert(staticBalance.includes('比較結果は最大1回だけ逆に表示'));
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    async function checkIcon(){const icon=await page.locator('link[rel=icon]').getAttribute('href');assert(icon.startsWith('data:image/svg+xml,'));assert(await page.evaluate(async url=>{const svg=new DOMParser().parseFromString(await (await fetch(url)).text(),'image/svg+xml');return svg.documentElement.localName==='svg'&&!!svg.querySelector('rect')&&!!svg.querySelector('path')},icon));}
    await page.clock.install({time:new Date('2026-10-30T03:00:00Z')});
    await page.goto(`${origin}/index.html`);
    await page.evaluate(()=>{localStorage.setItem('kihamda-daily-clear-v1-swap-2026-10-30','1');localStorage.setItem('kihamda-daily-clear-v1-path-2026-10-29','1');localStorage.setItem('kihamda-daily-clear-v1-sort-2026-10-28','1');localStorage.setItem('kihamda-daily-clear-v1-balance-2026-10-30','broken');localStorage.setItem('kihamda-daily-result-v1-swap-2026-10-30','3');localStorage.setItem('kihamda-daily-result-v1-balance-2026-10-30','1');localStorage.setItem('kihamda-daily-lights',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:1}));});
    const legacyBefore=await page.evaluate(()=>JSON.stringify({...localStorage}));
    for (const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
      assert.equal(await page.locator('.daily-badge').count(),3);
      assert((await page.locator('.daily-link').first().innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),legacyBefore);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.evaluate(()=>{localStorage.removeItem('kihamda-daily-result-v1-balance-2026-10-30');localStorage.setItem('kihamda-daily-balance',JSON.stringify({date:'2026-10-30',pairs:[[0,1]],answer:[3,1,0,2],count:1,finished:true}));});
    const balanceBefore=await page.evaluate(()=>JSON.stringify({...localStorage}));
    await page.reload();
    assert.equal(await page.locator('.daily-summary').textContent(),'今日 3 / 8 クリア　連続クリア 3日');
    assert((await page.locator('.daily-link').nth(1).innerText()).includes('クリア済み'));
    assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),balanceBefore);
    await page.goto(`${origin}/play-garden.html`);
    const legacyGardenSolution=await page.evaluate(()=>generateLegacyGarden('2026-10-30'));
    const garden={date:'2026-10-30',cells:Array.from({length:16},(_,i)=>Boolean((legacyGardenSolution>>i)&1)),moves:5};
    await page.evaluate(value=>localStorage.setItem('kihamda-daily-garden',JSON.stringify(value)),garden);
    const beforeGarden=await page.evaluate(()=>JSON.stringify({...localStorage}));
    for(const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 4 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(4).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeGarden);
    }
    await page.evaluate(()=>localStorage.setItem('kihamda-daily-circuit',JSON.stringify({date:'2026-10-30',turns:Array(9).fill(0),moves:5})));
    const beforeCircuit=await page.evaluate(()=>JSON.stringify({...localStorage}));
    for(const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 5 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeCircuit);
    }
    await page.goto(`${origin}/play-sort.html?mode=daily`);
    const sortActions=await page.evaluate(()=>{
      const initial=generateDailySortPuzzle(2026,10,30),queue=[[initial,[]]],seen=new Set([JSON.stringify(initial)]);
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
    await page.evaluate(actions=>localStorage.setItem('kihamda-daily-sort',JSON.stringify({date:'2026-10-30',actions})),sortActions);
    const beforeSort=await page.evaluate(()=>JSON.stringify({...localStorage}));
    for(const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 6 / 8 クリア　連続クリア 3日');
      assert((await page.locator('.daily-link').nth(7).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeSort);
    }
    await page.evaluate(async()=>{
      localStorage.clear();const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('kihamda-games-daily',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
      await new Promise(resolve=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');store.put([{date:'2026-10-30',turns:Array(9).fill(0),moves:5}],'circuit');store.put([{date:'2026-10-30',cells:Array(25).fill(false),moves:8}],'lights-kiwami-v2');tx.oncomplete=resolve});db.close();
    });
    for(const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      await page.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 2 / 8 クリア　連続クリア 1日');
      assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
      assert((await page.locator('.daily-link').nth(3).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>localStorage.length),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.evaluate(async()=>{await new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase('kihamda-games-daily');r.onsuccess=resolve;r.onerror=()=>reject(r.error)});});
    await page.goto(`${origin}/play-path.html`);
    const legacyPuzzles=await page.evaluate(()=>{
      const path=generatePathPuzzle(2026,10,30),sum=generateSumPuzzle(2026,10,30);let chosen;
      for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)for(let k=j+1;k<9;k++)if(sum.values[i]+sum.values[j]+sum.values[k]===sum.target)chosen=[i,j,k];
      return {path:{date:'2026-10-30',route:path.solution,moves:15},sum:{date:'2026-10-30',cells:sum.values.map((_,i)=>chosen.includes(i)),moves:3}};
    });
    await page.evaluate(records=>{for(const [game,record] of Object.entries(records))localStorage.setItem(`kihamda-daily-${game}`,JSON.stringify(record));},legacyPuzzles);
    const beforeLegacyPuzzles=await page.evaluate(()=>JSON.stringify({...localStorage}));
    for(const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 2 / 8 クリア　連続クリア 1日');
      assert.equal(await page.locator('.daily-badge').count(),2);
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeLegacyPuzzles);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.evaluate(()=>{localStorage.clear();localStorage.setItem('kihamda-daily-circuit-easy-v2',JSON.stringify({date:'2026-10-30',turns:Array(9).fill(0),moves:2}));});
    const beforeEasyCircuit=await page.evaluate(()=>JSON.stringify({...localStorage}));
    for(const width of [375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
      assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 1日');
      assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
      assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),beforeEasyCircuit);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    for(const id of ['circuit-normal-v3','circuit-linked-v2']) {
      await page.evaluate(id=>{localStorage.clear();localStorage.setItem(`kihamda-daily-${id}`,JSON.stringify({date:'2026-10-30',turns:Array(9).fill(0),moves:3}));},id);
      const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
      for(const width of [375,1280]) {
        await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
        assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 1日');
        assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
        assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }
    for(const [mode,id,size] of [['oni','circuit-oni-v2',4],['kiwami','circuit-kiwami-v2',5]]) {
      await page.goto(`${origin}/play-circuit.html`);
      const fixtures=JSON.parse(require('fs').readFileSync('ops/circuit-fixtures.json','utf8'));
      const record=await page.evaluate(({size,fixtures})=>{
        const day=Math.floor(Date.UTC(2026,9,30)/86400000),index=((day+73*Math.floor(day/256))%256+256)%256,turns=Array(size*size).fill(0);
        fixtures[size][index].presses.forEach((count,i)=>{for(const j of [i,...[-size,size,...(i%size?[-1]:[]),...(i%size<size-1?[1]:[])].map(d=>i+d).filter(j=>j>=0&&j<size*size)])turns[j]=(turns[j]+count)%4;});
        const puzzle=generateHighCircuitPuzzle(2026,10,30,size);
        if(!circuitSolved(puzzle.masks.map((mask,i)=>rotateCircuit(mask,turns[i])),size,puzzle.start,puzzle.end))throw Error('invalid solved fixture');
        return {date:'2026-10-30',turns,moves:3};
      },{size,fixtures});
      await page.evaluate(({id,record})=>{localStorage.clear();localStorage.setItem(`kihamda-daily-${id}`,JSON.stringify(record));},{id,record});
      const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
      for(const width of [375,1280]) {
        await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);
        assert.equal(await page.locator('.daily-summary').textContent(),'今日 1 / 8 クリア　連続クリア 1日');
        assert((await page.locator('.daily-link').nth(2).innerText()).includes('クリア済み'));
        assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),before);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }
    await page.evaluate(()=>localStorage.clear());
    for(const width of [320,375,1280]) {
      await page.setViewportSize({width,height:800});await page.goto(`${origin}/index.html`);await checkIcon();
      assert.equal(await page.title(),'無料ブラウザゲーム | Kihamda Games');
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://game.kihamda.net/');
      assert((await page.locator('meta[name=description]').getAttribute('content')).includes('日替わりパズル'));
      const links=page.locator('.daily-link');assert.equal(await links.count(),8);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const rects=await links.evaluateAll(items=>items.map(el=>{const r=el.getBoundingClientRect();return [r.width,r.height,r.right]}));
      assert(rects.every(([w,h,right])=>w>=44&&h>=44&&right<=width));
      await page.getByRole('link',{name:'このサイトについて'}).click();
      assert.equal(new URL(page.url()).pathname, '/site-info.html');
      assert(await page.getByRole('heading',{name:'ゲームの記録について'}).isVisible());
      assert((await page.locator('main').innerText()).includes('localStorageやIndexedDB'));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    for (const width of [375,1280]) {
      await page.setViewportSize({width,height:800});
      await page.goto(`${origin}/play-path.html`);
      assert(await page.locator('#path-guide').isVisible());
      assert.equal(await page.locator('#path-guide li').count(),5);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.equal(await page.locator('#garden-guide').count(),0);
      await page.goto(`${origin}/play-garden.html`);
      assert(await page.locator('#garden-guide').isVisible());
      assert.equal(await page.locator('#garden-guide li').count(),5);
      assert.equal(await page.locator('#path-guide').count(),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(`${origin}/play-circuit.html`);
      assert(await page.locator('#circuit-guide').isVisible());
      assert.equal(await page.locator('#circuit-guide li').count(),5);
      assert.equal(await page.locator('#path-guide').count(),0);
      assert.equal(await page.locator('#garden-guide').count(),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(`${origin}/play-sum.html`);
      assert(await page.locator('#sum-guide').isVisible());
      assert.equal(await page.locator('#sum-guide li').count(),5);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(`${origin}/play-sort.html`);
      assert(await page.locator('#sort-guide').isVisible());
      assert.equal(await page.locator('#sort-guide li').count(),5);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.goto(`${origin}/play-balance.html`);
      assert(await page.locator('#balance-guide').isVisible());
      assert.equal(await page.locator('#balance-guide li').count(),5);
      await page.locator('.balance-choice').nth(0).click();
      await page.locator('.balance-choice').nth(1).click();
      assert.equal(await page.locator('.balance-history li').count(),1);
      await page.locator('.balance-mode').nth(1).click();
      const selectedBefore = await page.locator('.balance-choice').nth(0).getAttribute('aria-pressed');
      await page.locator('.balance-choice').nth(0).click();
      assert.equal(await page.locator('.balance-choice').nth(0).getAttribute('aria-pressed'),selectedBefore === 'true' ? 'false' : 'true');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.evaluate(() => localStorage.removeItem('kihamda-swap-v1-easy'));
      await page.goto(`${origin}/play-swap.html`);
      assert(await page.locator('#swap-guide').isVisible());
      assert.equal(await page.locator('#swap-guide li').count(),5);
      await page.getByRole('button',{name:'かんたん',exact:true}).click();
      const swapCells=page.locator('#board button');
      const beforeSwap=await swapCells.allTextContents();
      await swapCells.nth(0).click(); await swapCells.nth(1).click();
      const afterSwap=await swapCells.allTextContents();
      assert.equal(afterSwap[0],beforeSwap[1]); assert.equal(afterSwap[1],beforeSwap[0]);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(`${origin}/play-lights.html`);
      assert(await page.locator('#lights-guide').isVisible());
      assert.equal(await page.locator('#lights-guide li').count(),5);
      const lightCells=page.locator('#board button');
      const beforeLights=await lightCells.evaluateAll(bs=>bs.map(b=>b.classList.contains('on')));
      await lightCells.first().click();
      const afterLights=await lightCells.evaluateAll(bs=>bs.map(b=>b.classList.contains('on')));
      assert.deepEqual(afterLights,beforeLights.map((on,i)=>[0,1,4].includes(i)?!on:on));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(`${origin}/play-three.html`);
      assert(await page.locator('#three-guide').isVisible());
      assert.equal(await page.locator('#three-guide li').count(),5);
      await page.getByRole('button',{name:'ふたり',exact:true}).click();
      for (const i of [0,3,1,4,2]) await page.locator('#board button').nth(i).click();
      assert.equal(await page.locator('#status').textContent(),'○の勝ち！');
      assert(await page.locator('.next-daily').isHidden());
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.evaluate(() => localStorage.removeItem('kihamda-number-v1-easy'));
      await page.goto(`${origin}/play-number.html`);
      assert(await page.locator('#number-guide').isVisible());
      assert.equal(await page.locator('#number-guide li').count(),5);
      await page.getByRole('button',{name:'かんたん',exact:true}).click();
      await page.locator('#number-guess').fill('5');
      await page.getByRole('button',{name:'答える',exact:true}).click();
      assert.match(await page.locator('#status').textContent(),/正解|もっと/);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.goto(`${origin}/play-mirror.html`);
      assert.equal(await page.locator('#number-guide').count(),0);

      assert(await page.locator('#mirror-guide').isVisible());
      assert.equal(await page.locator('#mirror-guide li').count(),5);
      await page.evaluate(() => { localStorage.removeItem('kihamda-mirror-v1-oni'); localStorage.removeItem('kihamda-mirror-v1-kiwami'); });
      await page.getByRole('button',{name:'鬼',exact:true}).click();
      await page.locator('#board button').nth(4).click();
      assert.equal(await page.locator('#board button[aria-pressed="true"]').count(),5);
      await page.getByRole('button',{name:'極',exact:true}).click();
      await page.locator('#board button').nth(0).click();
      assert.equal(await page.locator('#board button[aria-pressed="true"]').count(),7);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.getByRole('button',{name:'ふつう',exact:true}).click();
      assert.equal(await page.locator('#three-guide').count(),0);
      assert.equal(await page.locator('#balance-guide').count(),0);
      assert.equal(await page.locator('#swap-guide').count(),0);
      assert.equal(await page.locator('#lights-guide').count(),0);
      assert.equal(await page.locator('#sort-guide').count(),0);
      assert.equal(await page.locator('#sum-guide').count(),0);
      assert.equal(await page.locator('#circuit-guide').count(),0);
      assert.equal(await page.locator('#path-guide').count(),0);
      assert.equal(await page.locator('#garden-guide').count(),0);
    }
    await page.setViewportSize({width:375,height:667});
    await page.goto(`${origin}/index.html`);
    await page.getByRole('button',{name:'記憶',exact:true}).click();
    assert.equal(await page.locator('.card').filter({visible:true}).count(),2);
    await page.locator('.card').filter({hasText:'ぎゃくからメモリー'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-recall.html');
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'3つならべ'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-three.html');
    await page.locator('#board > button').first().click();
    assert.equal(await page.locator('#board > button[aria-disabled=true]').count(),2);
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'かくれた数'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-number.html');
    await page.locator('#number-guess').fill('50');await page.locator('#number-guess').press('Enter');
    assert.equal(await page.locator('.number-history li').count(),1);
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'かがみのもよう'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-mirror.html');
    await page.waitForFunction(()=>document.querySelectorAll('.mirror-sample').length===9);
    const pattern=await page.locator('.mirror-sample').evaluateAll(els=>els.map(el=>el.classList.contains('on')));
    for(let i=0;i<9;i++)if(pattern[Math.floor(i/3)*3+2-i%3])await page.locator('.mirror button').nth(i).click();
    assert((await page.locator('#status').textContent()).includes('クリア'));
    assert(await page.locator('.next-games').isVisible());
    assert.equal(await page.locator('.next-games-links:not(.next-daily) a').count(),2);
    assert(await page.locator('.next-daily').isHidden());
    assert.equal(await page.locator('.next-games a').first().getAttribute('href'),'play-garden.html');
    const mirrorSaved=await page.evaluate(()=>localStorage.getItem('kihamda-mirror-v1-normal'));
    await page.locator('.next-games a').first().click();
    assert.equal(new URL(page.url()).pathname,'/play-garden.html');
    assert.equal(await page.evaluate(()=>localStorage.getItem('kihamda-mirror-v1-normal')),mirrorSaved);
    await page.waitForFunction(()=>document.querySelectorAll('#board button').length===16&&!document.querySelector('#restart').disabled);
    const gardenSolution=await page.evaluate(()=>{
      const clues=[...document.querySelectorAll('.garden-clue')].map(el=>Number(el.textContent)),cols=clues.slice(1,5),rows=clues.slice(5);
      for(let mask=0;mask<65536;mask++)if(rows.every((n,r)=>[0,1,2,3].reduce((v,c)=>v+((mask>>(r*4+c))&1),0)===n)&&cols.every((n,c)=>[0,1,2,3].reduce((v,r)=>v+((mask>>(r*4+c))&1),0)===n))return mask;
      return null;
    });
    assert.notEqual(gardenSolution,null);
    await page.evaluate(()=>localStorage.setItem('kihamda-daily-sum-normal-v2', JSON.stringify({date:'2026-01-01',moves:0})));
    await page.evaluate(()=>localStorage.setItem(`kihamda-daily-clear-v1-path-${todayInTokyo()}`,'1'));
    for(let i=0;i<16;i++)if((gardenSolution>>i)&1){await page.locator('#board button').nth(i).click();await page.waitForFunction(()=>!document.querySelector('#restart').disabled)}
    const dailyLink=page.locator('.next-daily a');
    assert(await dailyLink.isVisible());
    await page.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('おすすめの今日のパズル'));
    assert.notEqual(await dailyLink.getAttribute('href'),'play-sum.html');
    assert.notEqual(await dailyLink.getAttribute('href'),'play-path.html');
    const destination=await dailyLink.getAttribute('href');
    assert.equal(await page.evaluate(()=>localStorage.getItem('kihamda-daily-sum-normal-v2')), '{"date":"2026-01-01","moves":0}');
    await dailyLink.focus();await page.keyboard.press('Enter');
    await page.waitForURL(`**/${destination}`);
    assert.equal(new URL(page.url()).pathname+new URL(page.url()).search,`/${destination}`);
    await page.goBack();
    await page.goBack();
    await page.locator('#restart').click();assert((await page.locator('#status').textContent()).startsWith('0手'));
    assert(await page.locator('.next-games').isHidden());
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'つぎの数は？'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-series.html');
    assert(await page.locator('#series-guide').isVisible());
    assert.equal(await page.locator('#series-guide li').count(), 5);
    await page.evaluate(() => localStorage.removeItem('kihamda-series-v1-normal'));
    await page.reload();
    for(let i=0;i<5;i++){
      assert(await page.locator('.next-games').isHidden());
      await page.locator('.series-choice').first().click();
      await page.locator('.series-next').click();
    }
    assert(await page.locator('.next-games').isVisible());
    assert.equal(await page.locator('.next-games a').first().getAttribute('href'),'play-number.html');
    await page.locator('#restart').click();
    assert(await page.locator('.next-games').isHidden());
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'ぎゃくからメモリー'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-recall.html');
    assert(await page.locator('#recall-guide').isVisible());
    assert.equal(await page.locator('#recall-guide li').count(), 5);
    assert.equal(await page.locator('#code-guide').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'かたちの暗号'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-code.html');
    assert(await page.locator('#code-guide').isVisible());
    assert.equal(await page.locator('#code-guide li').count(), 5);
    assert.equal(await page.locator('#memory-guide').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'ペアをさがせ'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-memory.html');
    assert(await page.locator('#memory-guide').isVisible());
    assert.equal(await page.locator('#memory-guide li').count(), 5);
    assert.equal(await page.locator('#slide-guide').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'ならべてタイル'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-slide.html');
    assert(await page.locator('#slide-guide').isVisible());
    assert.equal(await page.locator('#slide-guide li').count(), 5);
    assert.equal(await page.locator('#shift-guide').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'たてよこシフト'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-shift.html');
    assert(await page.locator('#shift-guide').isVisible());
    assert.equal(await page.locator('#shift-guide li').count(), 5);
    assert.equal(await page.locator('#series-guide').count(), 0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'たし算スワップ'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-swap.html');
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'くらべて順番'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-balance.html');
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'かたちの暗号'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-code.html');
    await page.goto(`${origin}/index.html`);
    await page.getByRole('link', {name:'ひかりのスイッチ ↗'}).click();
    assert.equal(new URL(page.url()).pathname, '/play-lights.html');
    assert.equal(new URL(page.url()).searchParams.get('mode'), 'daily');
    await page.waitForFunction(() => document.querySelector('#category').textContent.startsWith('今日のパズル'));
    for (const [label,id] of [['たし算スワップ ↗','swap'],['くらべて順番 ↗','balance'],['くるくる回路 ↗','circuit'],['かずの花壇 ↗','garden'],['ぴったり3枚 ↗','sum'],['まいにち道つなぎ ↗','path'],['いろわけボトル ↗','sort']]) {
      await page.goto(`${origin}/index.html`);await page.getByRole('link',{name:label}).click();
      assert.equal(new URL(page.url()).pathname,`/play-${id}.html`);
      await page.waitForFunction(() => document.querySelector('#category').textContent.startsWith('今日のパズル'));
      assert((await page.locator('#category').textContent()).startsWith('今日のパズル'));
    }
    await page.goto(`${origin}/index.html`);
    await page.getByRole('link', {name:'このサイトについて'}).click();
    assert.equal(new URL(page.url()).pathname, '/site-info.html');await checkIcon();
    assert.equal(await page.getByRole('link',{name:'Kihamda.NETのお問い合わせフォーム'}).getAttribute('href'),'https://kihamda.net/form');
    assert.equal(await page.getByRole('link',{name:'Kihamda.NETのプライバシーポリシー'}).getAttribute('href'),'https://kihamda.net/privacy-policy');
    await page.goto(`${origin}/index.html`);
    await page.getByRole('link', {name:/ペアをさがせ/}).click();
    assert.equal(new URL(page.url()).pathname, '/play-memory.html');
    await page.goto(`${origin}/index.html`);
    await page.locator('.card').filter({hasText:'まいにち道つなぎ'}).click();
    assert.equal(new URL(page.url()).pathname, '/play-path.html');
    await page.waitForFunction(()=>document.querySelectorAll('#board button').length===16);
    assert.equal(await page.locator('#board button').count(), 16);
    for (const [id, title] of [['three','3つならべ'], ['number','かくれた数'], ['mirror','かがみのもよう'], ['series','つぎの数は？'], ['shift','たてよこシフト'], ['swap','たし算スワップ'], ['balance','くらべて順番'], ['code','かたちの暗号'], ['recall','ぎゃくからメモリー'], ['timing','5秒ぴったり'], ['circuit','くるくる回路'], ['lights','ひかりのスイッチ'], ['memory','ペアをさがせ'], ['order','数字のかけっこ'], ['dodge','ほしよけステップ'], ['sum','ぴったり3枚'], ['slide','ならべてタイル'], ['garden','かずの花壇'], ['path','まいにち道つなぎ'], ['sort','いろわけボトル']]) {
      await page.goto(`${origin}/play-${id}.html?game=invalid`);await checkIcon();
      assert.equal(await page.locator('#title').textContent(), title);
      assert(await page.locator('#board button, #board canvas').count());
      assert.equal(await page.getByRole('link',{name:'このサイトについて'}).getAttribute('href'), '/site-info.html');
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), `https://game.kihamda.net/play-${id}.html`);
      assert.equal(await page.locator('meta[name=description]').getAttribute('content'), (await page.locator('#instructions').textContent()) + ' 無料でブラウザから遊べます。');
      await page.locator('#restart').click();
      assert.equal(await page.locator('#title').textContent(), title);
    }
    await page.goto(`${origin}/play-lights.html?mode=daily`);
    assert((await page.locator('#category').textContent()).startsWith('今日のパズル'));
    await page.goto(`${origin}/play-circuit.html?difficulty=easy`);
    assert.equal(await page.getByRole('button',{name:'かんたん'}).getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#board button').count(),9);
    const noJs = await browser.newContext({javaScriptEnabled:false});
    const plain = await noJs.newPage();
    for (const id of ['three','number','mirror','series','shift','swap','balance','code','recall','timing','circuit','lights','memory','order','dodge','slide','sum','garden','path','sort']) {
      await plain.goto(`${origin}/play-${id}.html`);
      assert(await plain.locator('#instructions').isVisible());
      assert(await plain.locator('noscript p').isVisible());
      if (id === 'order' || id === 'dodge') assert(await plain.locator(`#${id}-guide`).isVisible());
    }
    await noJs.close();
    assert.deepEqual(errors, []);
    console.log('Fixed pages: mobile controls, restart, identity, daily mode and no-JavaScript text passed');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
