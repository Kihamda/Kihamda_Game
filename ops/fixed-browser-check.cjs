const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.resolve(process.env.SITE_DIR || 'preview');
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return res.writeHead(400).end();
  fs.readFile(file, (error, data) => {
    if (error) return res.writeHead(404).end();
    res.setHeader('Content-Type', {'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript'}[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  });
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const page = await browser.newPage({viewport:{width:375,height:667},hasTouch:true});
    const staticGarden = await (await fetch(`${origin}/play-garden.html`)).text();
    assert(staticGarden.includes('<section id="garden-guide" class="game-guide">'));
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
      await page.goto(`${origin}/play-mirror.html`);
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
    await page.locator('.card').filter({hasText:'たてよこシフト'}).click();
    assert.equal(new URL(page.url()).pathname,'/play-shift.html');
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
      assert.equal(await page.locator('meta[name=description]').getAttribute('content'), await page.locator('#instructions').textContent());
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
    }
    await noJs.close();
    assert.deepEqual(errors, []);
    console.log('Fixed pages: mobile controls, restart, identity, daily mode and no-JavaScript text passed');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
