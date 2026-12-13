const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(process.env.SITE_DIR||'site'),server=http.createServer((req,res)=>{const reqPath=new URL(req.url,'http://localhost').pathname;const f=path.resolve(root,'.'+(reqPath==='/'?'/index.html':reqPath));if(!f.startsWith(root+path.sep))return res.writeHead(400).end();fs.readFile(f,(e,d)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',{'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}[path.extname(f)]||'text/plain');res.end(d)})});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});try{const url=`http://127.0.0.1:${server.address().port}/`;
for(const width of [320,375,1280]){
 const c=await b.newContext({viewport:{width,height:667},hasTouch:true}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(url);const filters=p.locator('.filters'),cards=p.locator('.card');assert(await filters.isVisible());assert.equal(await cards.count(),20);assert.equal(await cards.filter({visible:true}).count(),20);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const rects=await filters.locator('button').evaluateAll(bs=>bs.map(b=>{let r=b.getBoundingClientRect();return [r.width,r.height,r.right]}));assert(rects.every(([w,h,r])=>w>=44&&h>=44&&r<=width));
 const cases=[['パズル',15],['記憶',2],['スピード',2],['アクション',1],['すべて',20]];for(const [label,count] of cases){const button=filters.getByRole('button',{name:label,exact:true});await button.focus();await p.keyboard.press('Space');assert.equal(await button.getAttribute('aria-pressed'),'true');assert.equal(await filters.locator('[aria-pressed=true]').count(),1);assert.equal(await cards.filter({visible:true}).count(),count);assert.equal(await p.locator('#filter-feedback').textContent(),`${label} ${count}件`);assert(await button.evaluate(el=>el===document.activeElement));}
 const search=p.getByRole('searchbox',{name:'ゲームを検索'});assert(await search.isVisible());const searchBounds=await search.boundingBox();assert(searchBounds.height>=44&&searchBounds.x+searchBounds.width<=width);
 await search.evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));el.value='５秒';el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));});assert.equal(await cards.filter({visible:true}).count(),20);await search.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true})));assert.equal(await cards.filter({visible:true}).count(),1);
 await search.fill('５秒');assert.equal(await cards.filter({visible:true}).count(),1);assert(await p.locator('.card').filter({hasText:'5秒ぴったり'}).isVisible());
 await filters.getByRole('button',{name:'記憶',exact:true}).click();assert.equal(await cards.filter({visible:true}).count(),0);assert(await p.locator('#no-results').isVisible());assert((await p.locator('#filter-feedback').textContent()).includes('見つからなかった'));
 await search.fill('');assert.equal(await cards.filter({visible:true}).count(),2);assert(await p.locator('#no-results').isHidden());await filters.getByRole('button',{name:'すべて',exact:true}).click();await search.fill('花を咲かせよう');assert.equal(await cards.filter({visible:true}).count(),1);await search.fill('');assert.equal(await cards.filter({visible:true}).count(),20);
 await filters.getByRole('button',{name:'記憶',exact:true}).tap();assert(await p.locator('.card').filter({hasText:'ぎゃくからメモリー'}).isVisible());assert(await p.locator('.card').filter({hasText:'5秒ぴったり'}).isHidden());assert.deepEqual(errors,[]);await c.close();console.log(`${width}px: filter categories, keyboard, touch and layout passed`);
}
{
 const c=await b.newContext({viewport:{width:375,height:667}}),p=await c.newPage(),other=await c.newPage();
 for(const page of [p,other])await page.clock.install({time:new Date('2026-10-30T03:00:00Z')});
 await c.addInitScript(()=>localStorage.setItem('kihamda-daily-clear-v1-lights-2026-10-29','1'));
 await p.goto(url);await other.goto(url);
 const summary=p.locator('.daily-summary'), announcement=p.locator('.daily-announcement');
 await summary.waitFor();assert.equal(await summary.textContent(),'今日 0 / 8 クリア　連続クリア 1日（昨日まで）');
 assert.equal(await announcement.getAttribute('role'),'status');assert.equal(await announcement.getAttribute('aria-atomic'),'true');assert.equal(await announcement.textContent(),'');
 const link=p.locator('.daily-links').getByRole('link',{name:/ひかりのスイッチ/});await link.focus();
 await other.evaluate(()=>localStorage.setItem('kihamda-daily-clear-v1-lights-2026-10-30','1'));
 await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent==='今日 1 / 8 クリア　連続クリア 2日');
 assert.equal(await announcement.textContent(),'今日 1 / 8 クリア　連続クリア 2日');
 assert(await p.getByRole('link',{name:/ひかりのスイッチ.*クリア済み/}).isVisible());
 assert(await link.evaluate(el=>el===document.activeElement));
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await c.close();console.log('Daily streak identifies yesterday and updates accessibly without moving focus');
}
{
 const c=await b.newContext(),p=await c.newPage(),requests=new Set();let release,allStarted;
 const gate=new Promise(resolve=>{release=resolve});
 const started=new Promise(resolve=>{allStarted=resolve});
 await c.addInitScript(()=>{for(const game of ['garden','sum','path','sort'])localStorage.setItem(`kihamda-daily-${game}-easy-v2`,'{}')});
 await c.route(/\/(garden|sum|path|sort)-levels\.json$/,async route=>{requests.add(new URL(route.request().url()).pathname);if(requests.size===4)allStarted();await gate;await route.continue()});
 try {
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await Promise.race([started,new Promise(resolve=>setTimeout(resolve,5000))]);
  assert.equal(requests.size,4,'all required daily data requests must start without waiting for each other');
 } finally {release()}
 await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 0 / 8 クリア'));
 await c.close();console.log('Daily data requests start concurrently and invalid records are not counted');
}
{
 const c=await b.newContext(),p=await c.newPage();
 await c.addInitScript(()=>{const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());localStorage.setItem(`kihamda-daily-clear-v1-lights-${today}`,'1');Object.defineProperty(indexedDB,'databases',{value:()=>new Promise(()=>{})})});
 await p.goto(url);await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
 assert(await p.getByRole('link',{name:/ひかりのスイッチ.*クリア済み/}).isVisible());
 await c.close();console.log('Available daily results display while legacy database listing is pending');
}
{
 const date='2026-10-30',day=Math.floor(Date.UTC(2026,9,30)/86400000),fixture=JSON.parse(fs.readFileSync('ops/sum-five-fixtures.json','utf8')).easy[(day+7*Math.floor(day/100))%100];
 const owners=fixture.values.map(value=>fixture.solution.includes(value)?0:-1),record={date,owners,moves:3};
 const c=await b.newContext(),p=await c.newPage();
 await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
 await c.addInitScript(record=>{localStorage.setItem('kihamda-daily-sum-easy-v2',JSON.stringify(record));localStorage.setItem('kihamda-daily-garden-easy-v2','{}');Object.defineProperty(indexedDB,'databases',{value:()=>new Promise(()=>{})})},record);
 let release;const gate=new Promise(resolve=>{release=resolve});
 await c.route(/\/garden-levels\.json$/,async route=>{await gate;await route.continue().catch(()=>{})});
 try {
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'));
  assert(await p.getByRole('link',{name:/ぴったり3枚.*クリア済み/}).isVisible());
 } finally {release();await c.close()}
 console.log('Local daily records display while another data request and database listing are pending');
}
for(const listing of ['rejected','stalled']){
 const c=await b.newContext(),p=await c.newPage();
 await c.addInitScript(listing=>Object.defineProperty(indexedDB,'databases',{value:()=>listing==='rejected'?Promise.reject(new Error('listing failed')):new Promise(()=>{})}),listing);
 await p.goto(url);
 await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 0 / 8 クリア'));
 const record={date:await p.evaluate(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())),cells:Array(16).fill(false),moves:1};
 await p.evaluate(async record=>{const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('kihamda-games-daily',1);req.onupgradeneeded=()=>req.result.createObjectStore('games');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put([record],'lights');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close()},record);
 await p.reload();await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 1 / 8 クリア'),null,{timeout:10000});
 assert(await p.getByRole('link',{name:/ひかりのスイッチ.*クリア済み/}).isVisible());
 assert.deepEqual(await p.evaluate(async()=>{const db=await new Promise(resolve=>{const req=indexedDB.open('kihamda-games-daily');req.onsuccess=()=>resolve(req.result)});const value=await new Promise(resolve=>{const req=db.transaction('games').objectStore('games').get('lights');req.onsuccess=()=>resolve(req.result)});db.close();return value}),[record]);
 await c.close();console.log(`Daily database records remain visible when listing is ${listing}`);
}
const c=await b.newContext({javaScriptEnabled:false}),p=await c.newPage();await p.goto(url);assert(await p.locator('.filters').isHidden());assert(await p.locator('.game-search').isHidden());assert.equal(await p.locator('.card').filter({visible:true}).count(),20);await c.close();console.log('JavaScript disabled: all games visible');
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
