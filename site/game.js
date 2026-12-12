const circuitRecoveryModules=(()=>{const sources={"./idb-versioned-keys-prototype.cjs":function(require,module,exports){
// Isolated inventory: this module does not read or write browser storage.
const modes = ['easy', 'normal', 'hard', 'oni', 'kiwami'];
const descriptors = [
  ...['path', 'sum', 'garden', 'lights', 'sort'].flatMap(game =>
    modes.map(mode => ({ id: `${game}-${mode}-v2`, game, mode, version: 2 }))),
  ...[
    ['easy', 'easy', 2], ['normal', 'normal', 3], ['hard', 'linked', 2],
    ['oni', 'oni', 2], ['kiwami', 'kiwami', 2],
  ].map(([mode, storageMode, version]) => ({
    id: `circuit-${storageMode}-v${version}`, game: 'circuit', mode, version,
  })),
  ...['path', 'sum', 'garden', 'lights', 'circuit', 'sort', 'balance', 'swap']
    .map(game => ({ id: game, game, mode: 'legacy', version: 1 })),
];
const byId = new Map(descriptors.map(item => [item.id, Object.freeze(item)]));
if (byId.size !== descriptors.length) throw Error('duplicate identifier');
function identifyDailyStorage(id) {
  if (typeof id !== 'string' || !byId.has(id)) return null;
  const descriptor = byId.get(id), key = `kihamda-daily-${id}`;
  return { ...descriptor, keys: [key, `${key}-previous`] };
}
module.exports = { identifyDailyStorage };

},
"./idb-versioned-guard-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
function observeVersionedStorage(store,events,id,snapshot,onChange){
 const identity=identifyDailyStorage(id);if(!identity||!Array.isArray(snapshot)||snapshot.length!==2||!snapshot.every(x=>x===null||typeof x==='string')||typeof onChange!=='function')throw Error('invalid baseline');
 const keys=identity.keys,baseline=[...snapshot];let state='clean';
 function check(){if(state!=='clean')return state;try{if(keys.some((key,i)=>store.getItem(key)!==baseline[i]))state='changed'}catch(_){state='unavailable'}return state}
 function onStorage(event){if(event.storageArea!==store||(event.key!==null&&!keys.includes(event.key)))return;const old=state;if(state==='clean'&&(event.key===null||event.newValue!==baseline[keys.indexOf(event.key)]))state='changed';if(old!==state)onChange(state)}
 events.addEventListener('storage',onStorage);check();return {check,dispose:()=>events.removeEventListener('storage',onStorage)};
}
module.exports={observeVersionedStorage};

},
"./idb-versioned-capture-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {observeVersionedStorage}=require('./idb-versioned-guard-prototype.cjs');
// Reads only the exact selected keys; callers must guard again before any database write.
function captureVersioned(store,events,parse,id,onChange){
 const identity=identifyDailyStorage(id);if(!identity||typeof parse!=='function')return {state:'invalid'};
 let snapshot;try{snapshot=identity.keys.map(key=>store.getItem(key))}catch(_){return {state:'unavailable'}}
 const guard=observeVersionedStorage(store,events,id,snapshot,onChange),before=guard.check();
 if(before!=='clean'){guard.dispose();return {state:before}}
 let result;try{result=parse(id,snapshot)}catch(_){guard.dispose();return {state:'invalid'}}const after=guard.check();
 if(after!=='clean'||result.state!=='ready'){guard.dispose();return {state:after!=='clean'?after:result.state}}
 return {state:'ready',identity:result.identity,records:result.records,snapshot:result.snapshot,guard};
}
module.exports={captureVersioned};


},
"./idb-versioned-import-prototype.cjs":function(require,module,exports){
// Isolated import parser. A caller must supply the exact game/version validator.
const {identifyDailyStorage} = require('./idb-versioned-keys-prototype.cjs');
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function parseImport(id, snapshot, validate) {
  const identity = identifyDailyStorage(id);
  if (!identity || !Array.isArray(snapshot) || snapshot.length !== 2 ||
      !snapshot.every(value => value === null || typeof value === 'string') || typeof validate !== 'function')
    return {state:'invalid'};
  const items = [];
  try {
    for (const raw of snapshot) {
      if (raw === null) continue;
      const item = JSON.parse(raw);
      if (!item || Array.isArray(item) || typeof item !== 'object' || !validDate(item.date) || validate(item, identity) !== true)
        return {state:'invalid'};
      items.push(item);
    }
  } catch (_) { return {state:'invalid'}; }
  if (new Set(items.map(item => item.date)).size !== items.length) return {state:'invalid'};
  items.sort((a,b) => b.date.localeCompare(a.date));
  return {state:'ready', identity, records:items, snapshot:[...snapshot]};
}
module.exports = {parseImport};

},
"./idb-grid-validation-prototype.cjs":function(require,module,exports){
// Mirrors current lights/circuit load conditions; no data is written.
function validateLightsOrCircuit(record,identity){
 if(identity.game==='lights'&&(identity.version===2||identity.mode==='legacy')){
  const size=identity.mode==='kiwami'?5:4;return Array.isArray(record.cells)&&record.cells.length===size*size&&record.cells.every(value=>typeof value==='boolean')&&Number.isSafeInteger(record.moves)&&record.moves>=0;
 }
 if(identity.game==='circuit'&&((identity.mode==='legacy'&&identity.version===1)||(identity.mode==='normal'&&identity.version===3)||(['easy','hard','oni','kiwami'].includes(identity.mode)&&identity.version===2))){
  const size=identity.mode==='kiwami'?5:identity.mode==='oni'?4:3;return Array.isArray(record.turns)&&record.turns.length===size*size&&record.turns.every(value=>Number.isInteger(value)&&value>=0&&value<4)&&Number.isSafeInteger(record.moves)&&record.moves>=0;
 }
 return false;
}
module.exports={validateLightsOrCircuit};

}},cache={};function require(id){if(cache[id])return cache[id].exports;if(!sources[id])throw Error('missing '+id);const module={exports:{}};cache[id]=module;sources[id](require,module,module.exports);return module.exports}const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs'),{parseImport}=require('./idb-versioned-import-prototype.cjs'),{validateLightsOrCircuit}=require('./idb-grid-validation-prototype.cjs');function createParser(){return (id,snapshot)=>{const identity=identifyDailyStorage(id);if(identity?.game!=='circuit'||identity.mode==='legacy')return {state:'invalid'};return parseImport(id,snapshot,validateLightsOrCircuit)}}return {capture:require('./idb-versioned-capture-prototype.cjs').captureVersioned,createParser}})();
// Isolated versioned-circuit import. Legacy lights records remain separate.
function importCircuitIfAbsent({db, id, records, snapshot, guard, valid}) {
  if (!db || !/^circuit-(easy-v2|normal-v3|linked-v2|oni-v2|kiwami-v2)$/.test(id) ||
      !Array.isArray(records) || records.length > 2 || !Array.isArray(snapshot) ||
      snapshot.length !== 2 || typeof guard !== 'function' || typeof valid !== 'function' ||
      !records.every(valid) || new Set(records.map(record => record.date)).size !== records.length) {
    return Promise.resolve('invalid');
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games');
    const request = store.get(id);
    let outcome = 'changed';
    request.onsuccess = () => {
      if (!guard()) return;
      if (request.result !== undefined) { outcome = 'exists'; return; }
      try {
        store.add([...records].sort((a, b) => b.date.localeCompare(a.date)), id);
        store.add({snapshot}, `source:${id}`);
        outcome = 'imported';
      } catch (_) { tx.abort(); }
    };
    tx.oncomplete = () => resolve(outcome);
    tx.onabort = () => reject(tx.error || Error('import aborted'));
    tx.onerror = () => reject(tx.error);
  });
}


// Isolated adapter for circuit. No production script imports this file.
async function openCircuitProgress({db, mode, date, capture, parser, isCurrent}) {
  const id=({easy:'circuit-easy-v2',normal:'circuit-normal-v3',hard:'circuit-linked-v2',oni:'circuit-oni-v2',kiwami:'circuit-kiwami-v2'})[mode];
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  const imported=await importCircuitIfAbsent({db,id,records:capture.records,snapshot:capture.snapshot,guard,valid});
  if(!['imported','exists'].includes(imported)||!guard())return {state:'changed'};
  const read=()=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);tx.oncomplete=()=>resolve({records:records.result,meta:meta.result});tx.onabort=()=>reject(tx.error||Error('read aborted'));tx.onerror=()=>reject(tx.error)});
  const loaded=await read();
  if(!guard())return {state:'changed'};
  if(!Array.isArray(loaded.records)||loaded.records.length>2||!loaded.records.every(valid)||new Set(loaded.records.map(x=>x.date)).size!==loaded.records.length||!loaded.meta)return {state:'invalid'};
  if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot))return {state:'source-conflict',loaded};
  let record=loaded.records.find(item=>item.date===date)??null;
  async function save(next){
    if(!valid(next)||next.date!==date)return 'invalid';
    const expected=JSON.stringify(record);
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);let outcome='changed';
      meta.onsuccess=()=>{
        if(!guard())return;
        const all=records.result;
        if(!Array.isArray(all)||all.length>2||!all.every(valid)||new Set(all.map(x=>x.date)).size!==all.length){outcome='invalid';return}
        if(JSON.stringify(meta.result?.snapshot)!==JSON.stringify(capture.snapshot)){outcome='source-conflict';return}
        if(JSON.stringify(all.find(item=>item.date===date)??null)!==expected){outcome='conflict';return}
        const merged=new Map(all.map(item=>[item.date,item]));merged.set(date,next);const dates=[...merged.keys()].sort().reverse().slice(0,2);
        if(!dates.includes(date)){outcome='too-old';return}
        try{store.put(dates.map(key=>merged.get(key)),id);outcome='saved'}catch(_){tx.abort()}
      };
      tx.oncomplete=()=>resolve(outcome);tx.onabort=()=>reject(tx.error||Error('write aborted'));tx.onerror=()=>reject(tx.error);
    });
    if(result==='saved'&&guard())record=next;
    return result==='saved'&&!guard()?'changed-after-save':result;
  }
  return {state:'ready',record,save,loaded};
}

function describeCircuitRecord(record,mode){if(!record)return '記録なし';const size=mode==='kiwami'?5:mode==='oni'?4:3,[year,month,day]=record.date.split('-').map(Number),generator=mode==='easy'?generateEasyCircuitPuzzle:mode==='hard'?generateHardCircuitPuzzle:generateNormalCircuitPuzzle,puzzle=size===3?generator(year,month,day):generateHighCircuitPuzzle(year,month,day,size),directions=[[1,'上'],[2,'右'],[4,'下'],[8,'左']];return record.moves+'手・道の向き '+record.turns.map((turn,i)=>{const mask=rotateCircuit(puzzle.masks[i],turn),ends=directions.filter(([bit])=>mask&bit).map(([,name])=>name).join('と');return (Math.floor(i/size)+1)+'行'+(i%size+1)+'列 '+ends}).join('、')}
function showCircuitConflict({db,id,mode,loaded,capture,legacyCapture,parser,isCurrent,stop,container}) {
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const before=parser(id,loaded.meta.snapshot);
  if(before.state!=='ready'){stop();return}
  const sources=[{id:'versioned',before:before.records,after:capture.records}];
  const plan=recoveryModules.planChanges(loaded.records,sources,valid);if(plan.state!=='ready'){stop();return}
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  status.textContent='日付ごとに記録を選んでね';container.replaceChildren();const selects=[];
  const describe=record=>describeCircuitRecord(record,mode);
  for(const row of plan.rows){const section=document.createElement('section'),label=document.createElement('label'),select=document.createElement('select'),detail=document.createElement('p');label.textContent=`${row.date} の記録`;select.setAttribute('aria-label',label.textContent);detail.setAttribute('aria-live','polite');
    for(const choice of row.choices){const option=document.createElement('option');option.value=choice.source;option.textContent=choice.source==='database'?'この端末':choice.source==='versioned'?'版付きの元記録':'以前の元記録';select.append(option)}
    const show=()=>{detail.textContent=describe(row.choices.find(x=>x.source===select.value).record)};select.addEventListener('change',show);show();label.append(select);section.append(label,detail);container.append(section);selects.push({date:row.date,select});
  }
  const review=document.createElement('button');review.type='button';review.textContent='選択内容を確認';container.append(review);
  review.onclick=()=>{const choices=selects.map(x=>({date:x.date,source:x.select.value})),selected=recoveryModules.selectChanges(plan,choices,valid);
    if(selected.state!=='ready'){status.textContent=selected.state==='too-old'?'選んだ記録が保存できる2日より古いよ。選び直してね。':'選択内容を確認できないよ。';return}
    const panel=document.createElement('section'),heading=document.createElement('h3'),details=document.createElement('p'),confirm=document.createElement('button'),back=document.createElement('button');heading.textContent='保存内容を確認';heading.tabIndex=-1;details.textContent=`保存する記録：${selected.records.map(x=>`${x.date} ${describe(x)}`).join(' / ')||'なし'}。${selected.evicted.length?`保存対象から外れる記録：${selected.evicted.map(x=>`${x.date} ${describe(x)}`).join(' / ')}。退避には残るよ。`:''}`;confirm.type=back.type='button';confirm.textContent='この内容で保存';back.textContent='選び直す';panel.append(heading,details,confirm,back);container.append(panel);for(const x of selects)x.select.disabled=true;review.disabled=true;heading.focus({preventScroll:true});heading.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    back.onclick=()=>{panel.remove();for(const x of selects)x.select.disabled=false;review.disabled=false;review.focus()};
    confirm.onclick=async()=>{confirm.disabled=back.disabled=true;try{const archive=recoveryModules.createMultiArchive(id,plan,choices,valid,new Date().toISOString());if(!archive){status.textContent='選択内容を確認できないよ。';return}const result=await commitMultiChanges({db,id,archiveId:crypto.randomUUID(),archive,expectedRecords:JSON.stringify(loaded.records),expectedMeta:JSON.stringify(loaded.meta),nextMeta:{snapshot:capture.snapshot},guard,acceptedEviction:true,readArchive:(a,g)=>recoveryModules.readMultiArchive(a,g,valid)});if(!isCurrent())return;if(result!=='saved'||!guard()){stop();return}start()}catch(_){status.textContent='保存できなかったよ。空き容量を確認してね。';back.disabled=false}};
  };
}

let circuitRestartGuard=null,circuitTemporary=false;
const lightsRecoveryModules=(()=>{const sources={"./idb-versioned-keys-prototype.cjs":function(require,module,exports){
// Isolated inventory: this module does not read or write browser storage.
const modes = ['easy', 'normal', 'hard', 'oni', 'kiwami'];
const descriptors = [
  ...['path', 'sum', 'garden', 'lights', 'sort'].flatMap(game =>
    modes.map(mode => ({ id: `${game}-${mode}-v2`, game, mode, version: 2 }))),
  ...[
    ['easy', 'easy', 2], ['normal', 'normal', 3], ['hard', 'linked', 2],
    ['oni', 'oni', 2], ['kiwami', 'kiwami', 2],
  ].map(([mode, storageMode, version]) => ({
    id: `circuit-${storageMode}-v${version}`, game: 'circuit', mode, version,
  })),
  ...['path', 'sum', 'garden', 'lights', 'circuit', 'sort', 'balance', 'swap']
    .map(game => ({ id: game, game, mode: 'legacy', version: 1 })),
];
const byId = new Map(descriptors.map(item => [item.id, Object.freeze(item)]));
if (byId.size !== descriptors.length) throw Error('duplicate identifier');
function identifyDailyStorage(id) {
  if (typeof id !== 'string' || !byId.has(id)) return null;
  const descriptor = byId.get(id), key = `kihamda-daily-${id}`;
  return { ...descriptor, keys: [key, `${key}-previous`] };
}
module.exports = { identifyDailyStorage };

},
"./idb-versioned-guard-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
function observeVersionedStorage(store,events,id,snapshot,onChange){
 const identity=identifyDailyStorage(id);if(!identity||!Array.isArray(snapshot)||snapshot.length!==2||!snapshot.every(x=>x===null||typeof x==='string')||typeof onChange!=='function')throw Error('invalid baseline');
 const keys=identity.keys,baseline=[...snapshot];let state='clean';
 function check(){if(state!=='clean')return state;try{if(keys.some((key,i)=>store.getItem(key)!==baseline[i]))state='changed'}catch(_){state='unavailable'}return state}
 function onStorage(event){if(event.storageArea!==store||(event.key!==null&&!keys.includes(event.key)))return;const old=state;if(state==='clean'&&(event.key===null||event.newValue!==baseline[keys.indexOf(event.key)]))state='changed';if(old!==state)onChange(state)}
 events.addEventListener('storage',onStorage);check();return {check,dispose:()=>events.removeEventListener('storage',onStorage)};
}
module.exports={observeVersionedStorage};

},
"./idb-versioned-capture-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {observeVersionedStorage}=require('./idb-versioned-guard-prototype.cjs');
// Reads only the exact selected keys; callers must guard again before any database write.
function captureVersioned(store,events,parse,id,onChange){
 const identity=identifyDailyStorage(id);if(!identity||typeof parse!=='function')return {state:'invalid'};
 let snapshot;try{snapshot=identity.keys.map(key=>store.getItem(key))}catch(_){return {state:'unavailable'}}
 const guard=observeVersionedStorage(store,events,id,snapshot,onChange),before=guard.check();
 if(before!=='clean'){guard.dispose();return {state:before}}
 let result;try{result=parse(id,snapshot)}catch(_){guard.dispose();return {state:'invalid'}}const after=guard.check();
 if(after!=='clean'||result.state!=='ready'){guard.dispose();return {state:after!=='clean'?after:result.state}}
 return {state:'ready',identity:result.identity,records:result.records,snapshot:result.snapshot,guard};
}
module.exports={captureVersioned};


},
"./idb-versioned-import-prototype.cjs":function(require,module,exports){
// Isolated import parser. A caller must supply the exact game/version validator.
const {identifyDailyStorage} = require('./idb-versioned-keys-prototype.cjs');
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function parseImport(id, snapshot, validate) {
  const identity = identifyDailyStorage(id);
  if (!identity || !Array.isArray(snapshot) || snapshot.length !== 2 ||
      !snapshot.every(value => value === null || typeof value === 'string') || typeof validate !== 'function')
    return {state:'invalid'};
  const items = [];
  try {
    for (const raw of snapshot) {
      if (raw === null) continue;
      const item = JSON.parse(raw);
      if (!item || Array.isArray(item) || typeof item !== 'object' || !validDate(item.date) || validate(item, identity) !== true)
        return {state:'invalid'};
      items.push(item);
    }
  } catch (_) { return {state:'invalid'}; }
  if (new Set(items.map(item => item.date)).size !== items.length) return {state:'invalid'};
  items.sort((a,b) => b.date.localeCompare(a.date));
  return {state:'ready', identity, records:items, snapshot:[...snapshot]};
}
module.exports = {parseImport};

},
"./idb-grid-validation-prototype.cjs":function(require,module,exports){
// Mirrors current lights/circuit load conditions; no data is written.
function validateLightsOrCircuit(record,identity){
 if(identity.game==='lights'&&(identity.version===2||identity.mode==='legacy')){
  const size=identity.mode==='kiwami'?5:4;return Array.isArray(record.cells)&&record.cells.length===size*size&&record.cells.every(value=>typeof value==='boolean')&&Number.isSafeInteger(record.moves)&&record.moves>=0;
 }
 if(identity.game==='circuit'&&((identity.mode==='legacy'&&identity.version===1)||(identity.mode==='normal'&&identity.version===3)||(['easy','hard','oni','kiwami'].includes(identity.mode)&&identity.version===2))){
  const size=identity.mode==='kiwami'?5:identity.mode==='oni'?4:3;return Array.isArray(record.turns)&&record.turns.length===size*size&&record.turns.every(value=>Number.isInteger(value)&&value>=0&&value<4)&&Number.isSafeInteger(record.moves)&&record.moves>=0;
 }
 return false;
}
module.exports={validateLightsOrCircuit};

}},cache={};function require(id){if(cache[id])return cache[id].exports;if(!sources[id])throw Error('missing '+id);const module={exports:{}};cache[id]=module;sources[id](require,module,module.exports);return module.exports}const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs'),{parseImport}=require('./idb-versioned-import-prototype.cjs'),{validateLightsOrCircuit}=require('./idb-grid-validation-prototype.cjs');function createParser(){return (id,snapshot)=>{const identity=identifyDailyStorage(id);if(identity?.game!=='lights'||identity.version!==2)return {state:'invalid'};return parseImport(id,snapshot,validateLightsOrCircuit)}}return {capture:require('./idb-versioned-capture-prototype.cjs').captureVersioned,createParser}})();
// Isolated versioned-lights import. Legacy lights records remain separate.
function importLightsIfAbsent({db, id, records, snapshot, guard, valid}) {
  if (!db || !/^lights-(easy|normal|hard|oni|kiwami)-v2$/.test(id) ||
      !Array.isArray(records) || records.length > 2 || !Array.isArray(snapshot) ||
      snapshot.length !== 2 || typeof guard !== 'function' || typeof valid !== 'function' ||
      !records.every(valid) || new Set(records.map(record => record.date)).size !== records.length) {
    return Promise.resolve('invalid');
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games');
    const request = store.get(id);
    let outcome = 'changed';
    request.onsuccess = () => {
      if (!guard()) return;
      if (request.result !== undefined) { outcome = 'exists'; return; }
      try {
        store.add([...records].sort((a, b) => b.date.localeCompare(a.date)), id);
        store.add({snapshot}, `source:${id}`);
        outcome = 'imported';
      } catch (_) { tx.abort(); }
    };
    tx.oncomplete = () => resolve(outcome);
    tx.onabort = () => reject(tx.error || Error('import aborted'));
    tx.onerror = () => reject(tx.error);
  });
}


// Isolated adapter for lights-v2. No production script imports this file.
async function openLightsProgress({db, mode, date, capture, parser, isCurrent}) {
  const id=`lights-${mode}-v2`;
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  const imported=await importLightsIfAbsent({db,id,records:capture.records,snapshot:capture.snapshot,guard,valid});
  if(!['imported','exists'].includes(imported)||!guard())return {state:'changed'};
  const read=()=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);tx.oncomplete=()=>resolve({records:records.result,meta:meta.result});tx.onabort=()=>reject(tx.error||Error('read aborted'));tx.onerror=()=>reject(tx.error)});
  const loaded=await read();
  if(!guard())return {state:'changed'};
  if(!Array.isArray(loaded.records)||loaded.records.length>2||!loaded.records.every(valid)||new Set(loaded.records.map(x=>x.date)).size!==loaded.records.length||!loaded.meta)return {state:'invalid'};
  if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot))return {state:'source-conflict',loaded};
  let record=loaded.records.find(item=>item.date===date)??null;
  async function save(next){
    if(!valid(next)||next.date!==date)return 'invalid';
    const expected=JSON.stringify(record);
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);let outcome='changed';
      meta.onsuccess=()=>{
        if(!guard())return;
        const all=records.result;
        if(!Array.isArray(all)||all.length>2||!all.every(valid)||new Set(all.map(x=>x.date)).size!==all.length){outcome='invalid';return}
        if(JSON.stringify(meta.result?.snapshot)!==JSON.stringify(capture.snapshot)){outcome='source-conflict';return}
        if(JSON.stringify(all.find(item=>item.date===date)??null)!==expected){outcome='conflict';return}
        const merged=new Map(all.map(item=>[item.date,item]));merged.set(date,next);const dates=[...merged.keys()].sort().reverse().slice(0,2);
        if(!dates.includes(date)){outcome='too-old';return}
        try{store.put(dates.map(key=>merged.get(key)),id);outcome='saved'}catch(_){tx.abort()}
      };
      tx.oncomplete=()=>resolve(outcome);tx.onabort=()=>reject(tx.error||Error('write aborted'));tx.onerror=()=>reject(tx.error);
    });
    if(result==='saved'&&guard())record=next;
    return result==='saved'&&!guard()?'changed-after-save':result;
  }
  return {state:'ready',record,save,loaded};
}

function describeLightsRecord(record,mode){if(!record)return '記録なし';const size=mode==='kiwami'?5:4,positions=record.cells.map((v,i)=>v?(Math.floor(i/size)+1)+'行'+(i%size+1)+'列':null).filter(Boolean).join('、')||'なし';return record.moves+'手・点灯 '+positions}
// Isolated lights conflict UI; all choices are reviewed again in the write transaction.
function showLightsConflict({db,id,mode,loaded,capture,legacyCapture,parser,isCurrent,stop,container}) {
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const before=parser(id,loaded.meta.snapshot);
  if(before.state!=='ready'){stop();return}
  const sources=[{id:'versioned',before:before.records,after:capture.records}];
  const plan=recoveryModules.planChanges(loaded.records,sources,valid);if(plan.state!=='ready'){stop();return}
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  status.textContent='日付ごとに記録を選んでね';container.replaceChildren();const selects=[];
  const describe=record=>describeLightsRecord(record,mode);
  for(const row of plan.rows){const section=document.createElement('section'),label=document.createElement('label'),select=document.createElement('select'),detail=document.createElement('p');label.textContent=`${row.date} の記録`;select.setAttribute('aria-label',label.textContent);detail.setAttribute('aria-live','polite');
    for(const choice of row.choices){const option=document.createElement('option');option.value=choice.source;option.textContent=choice.source==='database'?'この端末':choice.source==='versioned'?'版付きの元記録':'以前の元記録';select.append(option)}
    const show=()=>{detail.textContent=describe(row.choices.find(x=>x.source===select.value).record)};select.addEventListener('change',show);show();label.append(select);section.append(label,detail);container.append(section);selects.push({date:row.date,select});
  }
  const review=document.createElement('button');review.type='button';review.textContent='選択内容を確認';container.append(review);
  review.onclick=()=>{const choices=selects.map(x=>({date:x.date,source:x.select.value})),selected=recoveryModules.selectChanges(plan,choices,valid);
    if(selected.state!=='ready'){status.textContent=selected.state==='too-old'?'選んだ記録が保存できる2日より古いよ。選び直してね。':'選択内容を確認できないよ。';return}
    const panel=document.createElement('section'),heading=document.createElement('h3'),details=document.createElement('p'),confirm=document.createElement('button'),back=document.createElement('button');heading.textContent='保存内容を確認';heading.tabIndex=-1;details.textContent=`保存する記録：${selected.records.map(x=>`${x.date} ${describe(x)}`).join(' / ')||'なし'}。${selected.evicted.length?`保存対象から外れる記録：${selected.evicted.map(x=>`${x.date} ${describe(x)}`).join(' / ')}。退避には残るよ。`:''}`;confirm.type=back.type='button';confirm.textContent='この内容で保存';back.textContent='選び直す';panel.append(heading,details,confirm,back);container.append(panel);for(const x of selects)x.select.disabled=true;review.disabled=true;heading.focus({preventScroll:true});heading.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    back.onclick=()=>{panel.remove();for(const x of selects)x.select.disabled=false;review.disabled=false;review.focus()};
    confirm.onclick=async()=>{confirm.disabled=back.disabled=true;try{const archive=recoveryModules.createMultiArchive(id,plan,choices,valid,new Date().toISOString());if(!archive){status.textContent='選択内容を確認できないよ。';return}const result=await commitMultiChanges({db,id,archiveId:crypto.randomUUID(),archive,expectedRecords:JSON.stringify(loaded.records),expectedMeta:JSON.stringify(loaded.meta),nextMeta:{snapshot:capture.snapshot},guard,acceptedEviction:true,readArchive:(a,g)=>recoveryModules.readMultiArchive(a,g,valid)});if(!isCurrent())return;if(result!=='saved'||!guard()){stop();return}start()}catch(_){status.textContent='保存できなかったよ。空き容量を確認してね。';back.disabled=false}};
  };
}

let lightsRestartGuard=null, lightsTemporary=false;
const gardenRecoveryModules=(()=>{const sources={"./idb-versioned-keys-prototype.cjs":function(require,module,exports){
const modes = ['easy', 'normal', 'hard', 'oni', 'kiwami'];
const descriptors = [
  ...['path', 'sum', 'garden', 'lights', 'sort'].flatMap(game =>
    modes.map(mode => ({ id: `${game}-${mode}-v2`, game, mode, version: 2 }))),
  ...[
    ['easy', 'easy', 2], ['normal', 'normal', 3], ['hard', 'linked', 2],
    ['oni', 'oni', 2], ['kiwami', 'kiwami', 2],
  ].map(([mode, storageMode, version]) => ({
    id: `circuit-${storageMode}-v${version}`, game: 'circuit', mode, version,
  })),
  ...['path', 'sum', 'garden', 'lights', 'circuit', 'sort', 'balance', 'swap']
    .map(game => ({ id: game, game, mode: 'legacy', version: 1 })),
];
const byId = new Map(descriptors.map(item => [item.id, Object.freeze(item)]));
if (byId.size !== descriptors.length) throw Error('duplicate identifier');
function identifyDailyStorage(id) {
  if (typeof id !== 'string' || !byId.has(id)) return null;
  const descriptor = byId.get(id), key = `kihamda-daily-${id}`;
  return { ...descriptor, keys: [key, `${key}-previous`] };
}
module.exports = { identifyDailyStorage };

},"./idb-versioned-guard-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
function observeVersionedStorage(store,events,id,snapshot,onChange){
 const identity=identifyDailyStorage(id);if(!identity||!Array.isArray(snapshot)||snapshot.length!==2||!snapshot.every(x=>x===null||typeof x==='string')||typeof onChange!=='function')throw Error('invalid baseline');
 const keys=identity.keys,baseline=[...snapshot];let state='clean';
 function check(){if(state!=='clean')return state;try{if(keys.some((key,i)=>store.getItem(key)!==baseline[i]))state='changed'}catch(_){state='unavailable'}return state}
 function onStorage(event){if(event.storageArea!==store||(event.key!==null&&!keys.includes(event.key)))return;const old=state;if(state==='clean'&&(event.key===null||event.newValue!==baseline[keys.indexOf(event.key)]))state='changed';if(old!==state)onChange(state)}
 events.addEventListener('storage',onStorage);check();return {check,dispose:()=>events.removeEventListener('storage',onStorage)};
}
module.exports={observeVersionedStorage};

},"./idb-versioned-capture-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {observeVersionedStorage}=require('./idb-versioned-guard-prototype.cjs');
// Reads only the exact selected keys; callers must guard again before any database write.
function captureVersioned(store,events,parse,id,onChange){
 const identity=identifyDailyStorage(id);if(!identity||typeof parse!=='function')return {state:'invalid'};
 let snapshot;try{snapshot=identity.keys.map(key=>store.getItem(key))}catch(_){return {state:'unavailable'}}
 const guard=observeVersionedStorage(store,events,id,snapshot,onChange),before=guard.check();
 if(before!=='clean'){guard.dispose();return {state:before}}
 let result;try{result=parse(id,snapshot)}catch(_){guard.dispose();return {state:'invalid'}}const after=guard.check();
 if(after!=='clean'||result.state!=='ready'){guard.dispose();return {state:after!=='clean'?after:result.state}}
 return {state:'ready',identity:result.identity,records:result.records,snapshot:result.snapshot,guard};
}
module.exports={captureVersioned};


},"./idb-versioned-import-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage} = require('./idb-versioned-keys-prototype.cjs');
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function parseImport(id, snapshot, validate) {
  const identity = identifyDailyStorage(id);
  if (!identity || !Array.isArray(snapshot) || snapshot.length !== 2 ||
      !snapshot.every(value => value === null || typeof value === 'string') || typeof validate !== 'function')
    return {state:'invalid'};
  const items = [];
  try {
    for (const raw of snapshot) {
      if (raw === null) continue;
      const item = JSON.parse(raw);
      if (!item || Array.isArray(item) || typeof item !== 'object' || !validDate(item.date) || validate(item, identity) !== true)
        return {state:'invalid'};
      items.push(item);
    }
  } catch (_) { return {state:'invalid'}; }
  if (new Set(items.map(item => item.date)).size !== items.length) return {state:'invalid'};
  items.sort((a,b) => b.date.localeCompare(a.date));
  return {state:'ready', identity, records:items, snapshot:[...snapshot]};
}
module.exports = {parseImport};

},"./idb-garden-validation-prototype.cjs":function(require,module,exports){
function validateGarden(record,identity){
 if(identity.game!=='garden'||identity.version!==2||!['easy','normal','hard','oni','kiwami'].includes(identity.mode))return false;
 const size=['oni','kiwami'].includes(identity.mode)?5:4;
 return Array.isArray(record.cells)&&record.cells.length===size*size&&record.cells.every(value=>[0,1,2].includes(value))&&Number.isSafeInteger(record.moves)&&record.moves>=0;
}
module.exports={validateGarden};

},},cache={};function require(id){if(cache[id])return cache[id].exports;if(!sources[id])throw Error('missing '+id);const module={exports:{}};cache[id]=module;sources[id](require,module,module.exports);return module.exports}
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');const {parseImport}=require('./idb-versioned-import-prototype.cjs');const {validateGarden}=require('./idb-garden-validation-prototype.cjs');
function createParser(){return (id,snapshot)=>{const identity=identifyDailyStorage(id);if(identity?.game!=='garden'||identity.version!==2)return {state:'invalid'};return parseImport(id,snapshot,validateGarden)}}
return {capture:require('./idb-versioned-capture-prototype.cjs').captureVersioned,createParser}})();

function importGardenIfAbsent({db, id, records, snapshot, guard, valid}) {
  if (!db || !/^garden-(easy|normal|hard|oni|kiwami)-v2$/.test(id) ||
      !Array.isArray(records) || records.length > 2 || !Array.isArray(snapshot) ||
      snapshot.length !== 2 || typeof guard !== 'function' || typeof valid !== 'function' ||
      !records.every(valid) || new Set(records.map(record => record.date)).size !== records.length) {
    return Promise.resolve('invalid');
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games');
    const request = store.get(id);
    let outcome = 'changed';
    request.onsuccess = () => {
      if (!guard()) return;
      if (request.result !== undefined) { outcome = 'exists'; return; }
      try {
        store.add([...records].sort((a, b) => b.date.localeCompare(a.date)), id);
        store.add({snapshot}, `source:${id}`);
        outcome = 'imported';
      } catch (_) { tx.abort(); }
    };
    tx.oncomplete = () => resolve(outcome);
    tx.onabort = () => reject(tx.error || Error('import aborted'));
    tx.onerror = () => reject(tx.error);
  });
}

async function openGardenProgress({db, mode, date, capture, parser, isCurrent}) {
  const id=`garden-${mode}-v2`;
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  const imported=await importGardenIfAbsent({db,id,records:capture.records,snapshot:capture.snapshot,guard,valid});
  if(!['imported','exists'].includes(imported)||!guard())return {state:'changed'};
  const read=()=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);tx.oncomplete=()=>resolve({records:records.result,meta:meta.result});tx.onabort=()=>reject(tx.error||Error('read aborted'));tx.onerror=()=>reject(tx.error)});
  const loaded=await read();
  if(!guard())return {state:'changed'};
  if(!Array.isArray(loaded.records)||loaded.records.length>2||!loaded.records.every(valid)||new Set(loaded.records.map(x=>x.date)).size!==loaded.records.length||!loaded.meta)return {state:'invalid'};
  if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot))return {state:'source-conflict',loaded};
  let record=loaded.records.find(item=>item.date===date)??null;
  async function save(next){
    if(!valid(next)||next.date!==date)return 'invalid';
    const expected=JSON.stringify(record);
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);let outcome='changed';
      meta.onsuccess=()=>{
        if(!guard())return;
        const all=records.result;
        if(!Array.isArray(all)||all.length>2||!all.every(valid)||new Set(all.map(x=>x.date)).size!==all.length){outcome='invalid';return}
        if(JSON.stringify(meta.result?.snapshot)!==JSON.stringify(capture.snapshot)){outcome='source-conflict';return}
        if(JSON.stringify(all.find(item=>item.date===date)??null)!==expected){outcome='conflict';return}
        const merged=new Map(all.map(item=>[item.date,item]));merged.set(date,next);const dates=[...merged.keys()].sort().reverse().slice(0,2);
        if(!dates.includes(date)){outcome='too-old';return}
        try{store.put(dates.map(key=>merged.get(key)),id);outcome='saved'}catch(_){tx.abort()}
      };
      tx.oncomplete=()=>resolve(outcome);tx.onabort=()=>reject(tx.error||Error('write aborted'));tx.onerror=()=>reject(tx.error);
    });
    if(result==='saved'&&guard())record=next;
    return result==='saved'&&!guard()?'changed-after-save':result;
  }
  return {state:'ready',record,save,loaded};
}

function describeGardenRecord(record,mode){if(!record)return '記録なし';const size=['oni','kiwami'].includes(mode)?5:4,positions=value=>record.cells.map((v,i)=>v===value?(Math.floor(i/size)+1)+'行'+(i%size+1)+'列':null).filter(Boolean).join('、')||'なし';return record.moves+'手・花 '+positions(1)+'・空きメモ '+positions(2)}
function showGardenConflict({db,id,mode,loaded,capture,legacyCapture,parser,isCurrent,stop,container}) {
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const before=parser(id,loaded.meta.snapshot);
  if(before.state!=='ready'){stop();return}
  const sources=[{id:'versioned',before:before.records,after:capture.records}];
  const plan=recoveryModules.planChanges(loaded.records,sources,valid);if(plan.state!=='ready'){stop();return}
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  status.textContent='日付ごとに記録を選んでね';container.replaceChildren();const selects=[];
  const describe=record=>describeGardenRecord(record,mode);
  for(const row of plan.rows){const section=document.createElement('section'),label=document.createElement('label'),select=document.createElement('select'),detail=document.createElement('p');label.textContent=`${row.date} の記録`;select.setAttribute('aria-label',label.textContent);detail.setAttribute('aria-live','polite');
    for(const choice of row.choices){const option=document.createElement('option');option.value=choice.source;option.textContent=choice.source==='database'?'この端末':choice.source==='versioned'?'版付きの元記録':'以前の元記録';select.append(option)}
    const show=()=>{detail.textContent=describe(row.choices.find(x=>x.source===select.value).record)};select.addEventListener('change',show);show();label.append(select);section.append(label,detail);container.append(section);selects.push({date:row.date,select});
  }
  const review=document.createElement('button');review.type='button';review.textContent='選択内容を確認';container.append(review);
  review.onclick=()=>{const choices=selects.map(x=>({date:x.date,source:x.select.value})),selected=recoveryModules.selectChanges(plan,choices,valid);
    if(selected.state!=='ready'){status.textContent=selected.state==='too-old'?'選んだ記録が保存できる2日より古いよ。選び直してね。':'選択内容を確認できないよ。';return}
    const panel=document.createElement('section'),heading=document.createElement('h3'),details=document.createElement('p'),confirm=document.createElement('button'),back=document.createElement('button');heading.textContent='保存内容を確認';heading.tabIndex=-1;details.textContent=`保存する記録：${selected.records.map(x=>`${x.date} ${describe(x)}`).join(' / ')||'なし'}。${selected.evicted.length?`保存対象から外れる記録：${selected.evicted.map(x=>`${x.date} ${describe(x)}`).join(' / ')}。退避には残るよ。`:''}`;confirm.type=back.type='button';confirm.textContent='この内容で保存';back.textContent='選び直す';panel.append(heading,details,confirm,back);container.append(panel);for(const x of selects)x.select.disabled=true;review.disabled=true;heading.focus();
    back.onclick=()=>{panel.remove();for(const x of selects)x.select.disabled=false;review.disabled=false;review.focus()};
    confirm.onclick=async()=>{confirm.disabled=back.disabled=true;try{const archive=recoveryModules.createMultiArchive(id,plan,choices,valid,new Date().toISOString());if(!archive){status.textContent='選択内容を確認できないよ。';return}const result=await commitMultiChanges({db,id,archiveId:crypto.randomUUID(),archive,expectedRecords:JSON.stringify(loaded.records),expectedMeta:JSON.stringify(loaded.meta),nextMeta:{snapshot:capture.snapshot},guard,acceptedEviction:true,readArchive:(a,g)=>recoveryModules.readMultiArchive(a,g,valid)});if(!isCurrent())return;if(result!=='saved'||!guard()){stop();return}start()}catch(_){status.textContent='保存できなかったよ。空き容量を確認してね。';back.disabled=false}};
  };
}

function describeSortRecord(record,mode){if(!record)return '記録なし';const tubes=generateTrialSortPuzzle(mode,record.date).tubes.map(t=>[...t]),names=['あか','あお','きいろ'];for(const [from,to] of record.actions)tubes[to].push(tubes[from].pop());return `${record.actions.length}手・`+tubes.map((tube,i)=>`${i+1}番 ${tube.map(color=>names[color]).join('、')||'空'}`).join(' / ')}
function showSortConflict({db,id,mode,loaded,capture,legacyCapture,parser,isCurrent,stop,container}) {
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const before=parser(id,loaded.meta.snapshot);
  if(before.state!=='ready'){stop();return}
  const sources=[{id:'versioned',before:before.records,after:capture.records}];
  const plan=recoveryModules.planChanges(loaded.records,sources,valid);if(plan.state!=='ready'){stop();return}
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  status.textContent='日付ごとに記録を選んでね';container.replaceChildren();const selects=[];
  const describe=record=>describeSortRecord(record,mode);
  for(const row of plan.rows){const section=document.createElement('section'),label=document.createElement('label'),select=document.createElement('select'),detail=document.createElement('p');label.textContent=`${row.date} の記録`;select.setAttribute('aria-label',label.textContent);detail.setAttribute('aria-live','polite');
    for(const choice of row.choices){const option=document.createElement('option');option.value=choice.source;option.textContent=choice.source==='database'?'この端末':choice.source==='versioned'?'版付きの元記録':'以前の元記録';select.append(option)}
    const show=()=>{detail.textContent=describe(row.choices.find(x=>x.source===select.value).record)};select.addEventListener('change',show);show();label.append(select);section.append(label,detail);container.append(section);selects.push({date:row.date,select});
  }
  const review=document.createElement('button');review.type='button';review.textContent='選択内容を確認';container.append(review);
  review.onclick=()=>{const choices=selects.map(x=>({date:x.date,source:x.select.value})),selected=recoveryModules.selectChanges(plan,choices,valid);
    if(selected.state!=='ready'){status.textContent=selected.state==='too-old'?'選んだ記録が保存できる2日より古いよ。選び直してね。':'選択内容を確認できないよ。';return}
    const panel=document.createElement('section'),heading=document.createElement('h3'),details=document.createElement('p'),confirm=document.createElement('button'),back=document.createElement('button');heading.textContent='保存内容を確認';heading.tabIndex=-1;details.textContent=`保存する記録：${selected.records.map(x=>`${x.date} ${describe(x)}`).join(' / ')||'なし'}。${selected.evicted.length?`保存対象から外れる記録：${selected.evicted.map(x=>`${x.date} ${describe(x)}`).join(' / ')}。退避には残るよ。`:''}`;confirm.type=back.type='button';confirm.textContent='この内容で保存';back.textContent='選び直す';panel.append(heading,details,confirm,back);container.append(panel);for(const x of selects)x.select.disabled=true;review.disabled=true;heading.focus();
    back.onclick=()=>{panel.remove();for(const x of selects)x.select.disabled=false;review.disabled=false;review.focus()};
    confirm.onclick=async()=>{confirm.disabled=back.disabled=true;try{const archive=recoveryModules.createMultiArchive(id,plan,choices,valid,new Date().toISOString());if(!archive){status.textContent='選択内容を確認できないよ。';return}const result=await commitMultiChanges({db,id,archiveId:crypto.randomUUID(),archive,expectedRecords:JSON.stringify(loaded.records),expectedMeta:JSON.stringify(loaded.meta),nextMeta:{snapshot:capture.snapshot},guard,acceptedEviction:true,readArchive:(a,g)=>recoveryModules.readMultiArchive(a,g,valid)});if(!isCurrent())return;if(result!=='saved'||!guard()){stop();return}start()}catch(_){status.textContent='保存できなかったよ。空き容量を確認してね。';back.disabled=false}};
  };
}


let gardenRestartGuard=null;
const pathRecoveryModules=(()=>{const sources={"./idb-versioned-keys-prototype.cjs":function(require,module,exports){
// Isolated inventory: this module does not read or write browser storage.
const modes = ['easy', 'normal', 'hard', 'oni', 'kiwami'];
const descriptors = [
  ...['path', 'sum', 'garden', 'lights', 'sort'].flatMap(game =>
    modes.map(mode => ({ id: `${game}-${mode}-v2`, game, mode, version: 2 }))),
  ...[
    ['easy', 'easy', 2], ['normal', 'normal', 3], ['hard', 'linked', 2],
    ['oni', 'oni', 2], ['kiwami', 'kiwami', 2],
  ].map(([mode, storageMode, version]) => ({
    id: `circuit-${storageMode}-v${version}`, game: 'circuit', mode, version,
  })),
  ...['path', 'sum', 'garden', 'lights', 'circuit', 'sort', 'balance', 'swap']
    .map(game => ({ id: game, game, mode: 'legacy', version: 1 })),
];
const byId = new Map(descriptors.map(item => [item.id, Object.freeze(item)]));
if (byId.size !== descriptors.length) throw Error('duplicate identifier');
function identifyDailyStorage(id) {
  if (typeof id !== 'string' || !byId.has(id)) return null;
  const descriptor = byId.get(id), key = `kihamda-daily-${id}`;
  return { ...descriptor, keys: [key, `${key}-previous`] };
}
module.exports = { identifyDailyStorage };

},"./idb-versioned-guard-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
function observeVersionedStorage(store,events,id,snapshot,onChange){
 const identity=identifyDailyStorage(id);if(!identity||!Array.isArray(snapshot)||snapshot.length!==2||!snapshot.every(x=>x===null||typeof x==='string')||typeof onChange!=='function')throw Error('invalid baseline');
 const keys=identity.keys,baseline=[...snapshot];let state='clean';
 function check(){if(state!=='clean')return state;try{if(keys.some((key,i)=>store.getItem(key)!==baseline[i]))state='changed'}catch(_){state='unavailable'}return state}
 function onStorage(event){if(event.storageArea!==store||(event.key!==null&&!keys.includes(event.key)))return;const old=state;if(state==='clean'&&(event.key===null||event.newValue!==baseline[keys.indexOf(event.key)]))state='changed';if(old!==state)onChange(state)}
 events.addEventListener('storage',onStorage);check();return {check,dispose:()=>events.removeEventListener('storage',onStorage)};
}
module.exports={observeVersionedStorage};

},"./idb-versioned-capture-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {observeVersionedStorage}=require('./idb-versioned-guard-prototype.cjs');
// Reads only the exact selected keys; callers must guard again before any database write.
function captureVersioned(store,events,parse,id,onChange){
 const identity=identifyDailyStorage(id);if(!identity||typeof parse!=='function')return {state:'invalid'};
 let snapshot;try{snapshot=identity.keys.map(key=>store.getItem(key))}catch(_){return {state:'unavailable'}}
 const guard=observeVersionedStorage(store,events,id,snapshot,onChange),before=guard.check();
 if(before!=='clean'){guard.dispose();return {state:before}}
 let result;try{result=parse(id,snapshot)}catch(_){guard.dispose();return {state:'invalid'}}const after=guard.check();
 if(after!=='clean'||result.state!=='ready'){guard.dispose();return {state:after!=='clean'?after:result.state}}
 return {state:'ready',identity:result.identity,records:result.records,snapshot:result.snapshot,guard};
}
module.exports={captureVersioned};


},"./idb-versioned-import-prototype.cjs":function(require,module,exports){
// Isolated import parser. A caller must supply the exact game/version validator.
const {identifyDailyStorage} = require('./idb-versioned-keys-prototype.cjs');
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function parseImport(id, snapshot, validate) {
  const identity = identifyDailyStorage(id);
  if (!identity || !Array.isArray(snapshot) || snapshot.length !== 2 ||
      !snapshot.every(value => value === null || typeof value === 'string') || typeof validate !== 'function')
    return {state:'invalid'};
  const items = [];
  try {
    for (const raw of snapshot) {
      if (raw === null) continue;
      const item = JSON.parse(raw);
      if (!item || Array.isArray(item) || typeof item !== 'object' || !validDate(item.date) || validate(item, identity) !== true)
        return {state:'invalid'};
      items.push(item);
    }
  } catch (_) { return {state:'invalid'}; }
  if (new Set(items.map(item => item.date)).size !== items.length) return {state:'invalid'};
  items.sort((a,b) => b.date.localeCompare(a.date));
  return {state:'ready', identity, records:items, snapshot:[...snapshot]};
}
module.exports = {parseImport};

},"./idb-path-validation-prototype.cjs":function(require,module,exports){
// Isolated validation of path-v2 records against their exact dated puzzle.
function makePathRecoveryValidator(levels,generate){
 return (record,identity)=>{
  if(identity.game!=='path'||identity.version!==2||!['easy','normal','hard','oni','kiwami'].includes(identity.mode))return false;
  const day=Math.floor(Date.parse(record.date+'T00:00:00Z')/86400000),items=levels[identity.mode];
  let puzzle;if(identity.mode==='normal'){const [y,m,d]=record.date.split('-').map(Number),p=generate(y,m,d);puzzle={size:4,start:p.start,goal:p.goal,marks:p.checkpoints,portal:[]}}else puzzle=items[((day+7*Math.floor(day/items.length))%items.length+items.length)%items.length];
  const {start,goal,marks}=puzzle,size=puzzle.size||5,portals=puzzle.portal||[];
  const neighbors=i=>[i-size,i+size,...(i%size?[i-1]:[]),...(i%size<size-1?[i+1]:[])].filter(x=>x>=0&&x<size*size);
  if(!Number.isSafeInteger(record.moves)||record.moves<0||!Array.isArray(record.steps)||record.steps.length>size*size-1)return false;
  let trail=[start];for(const step of record.steps){
   if(!Array.isArray(step)||step.length<1||step.length>2||step.some(x=>!Number.isInteger(x)||x<0||x>=size*size)||trail.at(-1)===goal)return false;
   const first=step[0],next=marks.filter(x=>trail.includes(x)).length,mark=marks.indexOf(first);
   if(trail.includes(first)||!neighbors(trail.at(-1)).includes(first)||(mark>=0&&mark!==next))return false;
   if(first===goal&&(trail.length!==size*size-1||next!==marks.length))return false;
   if(portals.includes(first)){if(step.length!==2||step[1]!==portals[portals.indexOf(first)^1]||trail.includes(step[1]))return false}else if(step.length!==1)return false;
   trail.push(...step);
  }
  return !(trail.length===size*size&&trail.at(-1)!==goal);
 };
}
module.exports={makePathRecoveryValidator};

},},cache={};function require(id){if(cache[id])return cache[id].exports;if(!sources[id])throw Error('missing '+id);const module={exports:{}};cache[id]=module;sources[id](require,module,module.exports);return module.exports}
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {parseImport}=require('./idb-versioned-import-prototype.cjs');
const {makePathRecoveryValidator}=require('./idb-path-validation-prototype.cjs');
function createParser({pathLevels,pathGenerator}){const valid=makePathRecoveryValidator(pathLevels,pathGenerator);return (id,snapshot)=>{const identity=identifyDailyStorage(id);if(identity?.game!=='path')return {state:'invalid'};return parseImport(id,snapshot,(record,item)=>{if(item.mode!=='legacy')return valid(record,item);const [y,m,d]=record.date.split('-').map(Number),p=pathGenerator(y,m,d);return Number.isSafeInteger(record.moves)&&record.moves>=0&&Array.isArray(record.route)&&record.route[0]===p.start&&valid({...record,steps:record.route.slice(1).map(x=>[x])},{...item,mode:'normal',version:2})})}}
return {capture:require('./idb-versioned-capture-prototype.cjs').captureVersioned,createParser}})();
function importPathIfAbsent({db,id,versioned,legacy,sourceSnapshot,legacySnapshot,guard,valid,validLegacy}) {
  if(!db||!/^path-(easy|normal|hard|oni|kiwami)-v2$/.test(id)||!Array.isArray(versioned)||!Array.isArray(legacy)||typeof guard!=='function'||typeof valid!=='function'||typeof validLegacy!=='function')return Promise.resolve('invalid');
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),request=store.get(id);let result='changed';
    request.onsuccess=()=>{
      if(!guard())return;
      if(request.result!==undefined){result='exists';return}
      const records=new Map();
      for(const old of legacy){if(id!=='path-normal-v2'||!validLegacy(old)||!Array.isArray(old.route)||old.route.length<1){result='invalid';return}const converted={date:old.date,steps:old.route.slice(1).map(cell=>[cell]),moves:old.moves};if(!valid(converted)){result='invalid';return}records.set(converted.date,converted)}
      for(const current of versioned){if(!valid(current)){result='invalid';return}records.set(current.date,current)}
      const selected=[...records.keys()].sort().reverse().slice(0,2).map(date=>records.get(date));
      try{store.add(selected,id);store.add({snapshot:sourceSnapshot,legacySnapshot},`source:${id}`);result='imported'}catch(_){tx.abort()}
    };
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('import aborted'));tx.onerror=()=>reject(tx.error);
  });
}

// Isolated adapter for path-v2. No production script imports this file.
async function openPathProgress({db, mode, date, capture, legacyCapture, isCurrent}) {
  const id=`path-${mode}-v2`;
  const valid=record=>Number.isSafeInteger(record?.moves)&&record.moves>=0&&!!validPathSteps(generateFivePath(mode,record.date),record.steps);
  const validLegacy=record=>Array.isArray(record?.route)&&record.route[0]===generateFivePath('normal',record.date).start;
  const guard=()=>isCurrent()&&capture.guard.check()==='clean'&&(!legacyCapture||legacyCapture.guard.check()==='clean');
  const legacySnapshot=legacyCapture?.snapshot??[null,null];
  const imported=await importPathIfAbsent({db,id,versioned:capture.records,legacy:legacyCapture?.records??[],sourceSnapshot:capture.snapshot,legacySnapshot,guard,valid,validLegacy});
  if(!['imported','exists'].includes(imported)||!guard())return {state:'changed'};
  const read=()=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);tx.oncomplete=()=>resolve({records:records.result,meta:meta.result});tx.onabort=()=>reject(tx.error||Error('read aborted'));tx.onerror=()=>reject(tx.error)});
  const loaded=await read();
  if(!guard())return {state:'changed'};
  if(!Array.isArray(loaded.records)||loaded.records.length>2||!loaded.records.every(valid)||new Set(loaded.records.map(x=>x.date)).size!==loaded.records.length||!loaded.meta)return {state:'invalid'};
  if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot)||JSON.stringify(loaded.meta.legacySnapshot??[null,null])!==JSON.stringify(legacySnapshot))return {state:'source-conflict',loaded};
  let record=loaded.records.find(item=>item.date===date)??null;
  async function save(next){
    if(!valid(next)||next.date!==date)return 'invalid';
    const expected=JSON.stringify(record);
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);let outcome='changed';
      meta.onsuccess=()=>{
        if(!guard())return;
        const all=records.result;
        if(!Array.isArray(all)||all.length>2||!all.every(valid)||new Set(all.map(x=>x.date)).size!==all.length){outcome='invalid';return}
        if(JSON.stringify(meta.result?.snapshot)!==JSON.stringify(capture.snapshot)||JSON.stringify(meta.result?.legacySnapshot??[null,null])!==JSON.stringify(legacySnapshot)){outcome='source-conflict';return}
        if(JSON.stringify(all.find(item=>item.date===date)??null)!==expected){outcome='conflict';return}
        const merged=new Map(all.map(item=>[item.date,item]));merged.set(date,next);const dates=[...merged.keys()].sort().reverse().slice(0,2);
        if(!dates.includes(date)){outcome='too-old';return}
        try{store.put(dates.map(key=>merged.get(key)),id);outcome='saved'}catch(_){tx.abort()}
      };
      tx.oncomplete=()=>resolve(outcome);tx.onabort=()=>reject(tx.error||Error('write aborted'));tx.onerror=()=>reject(tx.error);
    });
    if(result==='saved'&&guard())record=next;
    return result==='saved'&&!guard()?'changed-after-save':result;
  }
  return {state:'ready',record,save,loaded};
}

function describePathRecord(record,mode){if(!record)return '記録なし';const puzzle=generateFivePath(mode,record.date),size=puzzle.size||5,cells=[puzzle.start,...record.steps.flat()];return record.moves+'手・通った順 '+cells.map(cell=>(Math.floor(cell/size)+1)+'行'+(cell%size+1)+'列').join(' → ')}
// Isolated path conflict UI; all choices are reviewed again in the write transaction.
function showPathConflict({db,id,mode,loaded,capture,legacyCapture,parser,isCurrent,stop,container}) {
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const before=parser(id,loaded.meta.snapshot),oldBefore=legacyCapture?parser('path',loaded.meta.legacySnapshot??[null,null]):null;
  if(before.state!=='ready'||(oldBefore&&oldBefore.state!=='ready')){stop();return}
  const convert=records=>records.map(item=>({date:item.date,steps:item.route.slice(1).map(cell=>[cell]),moves:item.moves}));
  const sources=[{id:'versioned',before:before.records,after:capture.records}];
  if(legacyCapture)sources.push({id:'legacy',before:convert(oldBefore.records),after:convert(legacyCapture.records)});
  const plan=recoveryModules.planChanges(loaded.records,sources,valid);if(plan.state!=='ready'){stop();return}
  const guard=()=>isCurrent()&&capture.guard.check()==='clean'&&(!legacyCapture||legacyCapture.guard.check()==='clean');
  status.textContent='日付ごとに記録を選んでね';container.replaceChildren();const selects=[];
  const describe=record=>describePathRecord(record,mode);
  for(const row of plan.rows){const section=document.createElement('section'),label=document.createElement('label'),select=document.createElement('select'),detail=document.createElement('p');label.textContent=`${row.date} の記録`;select.setAttribute('aria-label',label.textContent);detail.setAttribute('aria-live','polite');
    for(const choice of row.choices){const option=document.createElement('option');option.value=choice.source;option.textContent=choice.source==='database'?'この端末':choice.source==='versioned'?'版付きの元記録':'以前の元記録';select.append(option)}
    const show=()=>{detail.textContent=describe(row.choices.find(x=>x.source===select.value).record)};select.addEventListener('change',show);show();label.append(select);section.append(label,detail);container.append(section);selects.push({date:row.date,select});
  }
  const review=document.createElement('button');review.type='button';review.textContent='選択内容を確認';container.append(review);
  review.onclick=()=>{const choices=selects.map(x=>({date:x.date,source:x.select.value})),selected=recoveryModules.selectChanges(plan,choices,valid);
    if(selected.state!=='ready'){status.textContent=selected.state==='too-old'?'選んだ記録が保存できる2日より古いよ。選び直してね。':'選択内容を確認できないよ。';return}
    const panel=document.createElement('section'),heading=document.createElement('h3'),details=document.createElement('p'),confirm=document.createElement('button'),back=document.createElement('button');heading.textContent='保存内容を確認';heading.tabIndex=-1;details.textContent=`保存する記録：${selected.records.map(x=>`${x.date} ${describe(x)}`).join(' / ')||'なし'}。${selected.evicted.length?`保存対象から外れる記録：${selected.evicted.map(x=>`${x.date} ${describe(x)}`).join(' / ')}。退避には残るよ。`:''}`;confirm.type=back.type='button';confirm.textContent='この内容で保存';back.textContent='選び直す';panel.append(heading,details,confirm,back);container.append(panel);for(const x of selects)x.select.disabled=true;review.disabled=true;heading.focus({preventScroll:true});heading.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    back.onclick=()=>{panel.remove();for(const x of selects)x.select.disabled=false;review.disabled=false;review.focus()};
    confirm.onclick=async()=>{confirm.disabled=back.disabled=true;try{const archive=recoveryModules.createMultiArchive(id,plan,choices,valid,new Date().toISOString());if(!archive){status.textContent='選択内容を確認できないよ。';return}const result=await commitMultiChanges({db,id,archiveId:crypto.randomUUID(),archive,expectedRecords:JSON.stringify(loaded.records),expectedMeta:JSON.stringify(loaded.meta),nextMeta:{snapshot:capture.snapshot,legacySnapshot:legacyCapture?.snapshot??[null,null]},guard,acceptedEviction:true,readArchive:(a,g)=>recoveryModules.readMultiArchive(a,g,valid)});if(!isCurrent())return;if(result!=='saved'||!guard()){stop();return}start()}catch(_){status.textContent='保存できなかったよ。空き容量を確認してね。';back.disabled=false}};
  };
}

let pathRestartGuard=null;
const recoveryModules = (() => { const sources={"./idb-versioned-keys-prototype.cjs":function(require,module,exports){
const modes = ['easy', 'normal', 'hard', 'oni', 'kiwami'];
const descriptors = [...modes.map(mode=>({id:`sum-${mode}-v2`,game:'sum',mode,version:2})),{id:'sum',game:'sum',mode:'legacy',version:1}];
const byId = new Map(descriptors.map(item => [item.id, Object.freeze(item)]));
if (byId.size !== descriptors.length) throw Error('duplicate identifier');
function identifyDailyStorage(id) {
  if (typeof id !== 'string' || !byId.has(id)) return null;
  const descriptor = byId.get(id), key = `kihamda-daily-${id}`;
  return { ...descriptor, keys: [key, `${key}-previous`] };
}
module.exports = { identifyDailyStorage };

},
"./idb-versioned-guard-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
function observeVersionedStorage(store,events,id,snapshot,onChange){
 const identity=identifyDailyStorage(id);if(!identity||!Array.isArray(snapshot)||snapshot.length!==2||!snapshot.every(x=>x===null||typeof x==='string')||typeof onChange!=='function')throw Error('invalid baseline');
 const keys=identity.keys,baseline=[...snapshot];let state='clean';
 function check(){if(state!=='clean')return state;try{if(keys.some((key,i)=>store.getItem(key)!==baseline[i]))state='changed'}catch(_){state='unavailable'}return state}
 function onStorage(event){if(event.storageArea!==store||(event.key!==null&&!keys.includes(event.key)))return;const old=state;if(state==='clean'&&(event.key===null||event.newValue!==baseline[keys.indexOf(event.key)]))state='changed';if(old!==state)onChange(state)}
 events.addEventListener('storage',onStorage);check();return {check,dispose:()=>events.removeEventListener('storage',onStorage)};
}
module.exports={observeVersionedStorage};

},
"./idb-versioned-capture-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {observeVersionedStorage}=require('./idb-versioned-guard-prototype.cjs');
// Reads only the exact selected keys; callers must guard again before any database write.
function captureVersioned(store,events,parse,id,onChange){
 const identity=identifyDailyStorage(id);if(!identity||typeof parse!=='function')return {state:'invalid'};
 let snapshot;try{snapshot=identity.keys.map(key=>store.getItem(key))}catch(_){return {state:'unavailable'}}
 const guard=observeVersionedStorage(store,events,id,snapshot,onChange),before=guard.check();
 if(before!=='clean'){guard.dispose();return {state:before}}
 let result;try{result=parse(id,snapshot)}catch(_){guard.dispose();return {state:'invalid'}}const after=guard.check();
 if(after!=='clean'||result.state!=='ready'){guard.dispose();return {state:after!=='clean'?after:result.state}}
 return {state:'ready',identity:result.identity,records:result.records,snapshot:result.snapshot,guard};
}
module.exports={captureVersioned};


},
"./idb-versioned-parser-prototype.cjs":function(require,module,exports){
const {parseImport}=require('./idb-versioned-import-prototype.cjs');
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {makeSumRecoveryValidator}=require('./idb-sum-validation-prototype.cjs');
function createParser({sum}) {
 const valid=makeSumRecoveryValidator(sum);
 return (id,snapshot)=>{const identity=identifyDailyStorage(id);if(!identity)return {state:'invalid'};return parseImport(id,snapshot,(record,item)=>{
  if(item.mode!=='legacy')return valid(record,item);
  return Number.isSafeInteger(record.moves)&&record.moves>=0&&Array.isArray(record.cells)&&record.cells.length===9&&record.cells.every(x=>typeof x==='boolean')&&record.cells.filter(Boolean).length<=3;
 })};
}
module.exports={createParser};
},
"./idb-versioned-import-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage} = require('./idb-versioned-keys-prototype.cjs');
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function parseImport(id, snapshot, validate) {
  const identity = identifyDailyStorage(id);
  if (!identity || !Array.isArray(snapshot) || snapshot.length !== 2 ||
      !snapshot.every(value => value === null || typeof value === 'string') || typeof validate !== 'function')
    return {state:'invalid'};
  const items = [];
  try {
    for (const raw of snapshot) {
      if (raw === null) continue;
      const item = JSON.parse(raw);
      if (!item || Array.isArray(item) || typeof item !== 'object' || !validDate(item.date) || validate(item, identity) !== true)
        return {state:'invalid'};
      items.push(item);
    }
  } catch (_) { return {state:'invalid'}; }
  if (new Set(items.map(item => item.date)).size !== items.length) return {state:'invalid'};
  items.sort((a,b) => b.date.localeCompare(a.date));
  return {state:'ready', identity, records:items, snapshot:[...snapshot]};
}
module.exports = {parseImport};

},
"./idb-sum-validation-prototype.cjs":function(require,module,exports){
function makeSumRecoveryValidator(generate) {
  return (record, identity) => {
    if(identity.game!=='sum' || identity.version!==2 || !['easy','normal','hard','oni','kiwami'].includes(identity.mode))return false;
    const puzzle=generate(identity.mode,record.date), count=identity.mode==='kiwami'?3:identity.mode==='oni'?2:1;
    return Array.isArray(puzzle?.values) && Array.isArray(record.owners) && record.owners.length===puzzle.values.length &&
      record.owners.every(x=>Number.isInteger(x)&&x>=-1&&x<count) &&
      Array.from({length:count},(_,i)=>record.owners.filter(x=>x===i).length).every(n=>n<=3) &&
      Number.isSafeInteger(record.moves) && record.moves>=0;
  };
}
module.exports={makeSumRecoveryValidator};

},
"./multi-change-model.cjs":function(require,module,exports){
function planChanges(database, sources, valid) {
  const good=records=>Array.isArray(records) && records.length<=2 && records.every(valid) && new Set(records.map(x=>x.date)).size===records.length;
  if(typeof valid!=='function' || !good(database) || !Array.isArray(sources) || new Set(sources.map(x=>x?.id)).size!==sources.length)return {state:'invalid'};
  if(!sources.every(s=>s && typeof s.id==='string' && s.id && s.id!=='database' && good(s.before) && good(s.after)))return {state:'invalid'};
  const map=records=>new Map(records.map(x=>[x.date,x]));
  const databaseByDate=map(database), rows=new Map();
  for(const source of sources){
    const before=map(source.before),after=map(source.after);
    for(const date of new Set([...before.keys(),...after.keys()])) {
      const old=before.get(date)??null, current=after.get(date)??null;
      if(JSON.stringify(old)===JSON.stringify(current))continue;
      if(!rows.has(date))rows.set(date,{date,choices:[{source:'database',record:structuredClone(databaseByDate.get(date)??null)}]});
      rows.get(date).choices.push({source:source.id,record:structuredClone(current)});
    }
  }
  return {state:'ready',rows:[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)),archive:{database:structuredClone(database),sources:structuredClone(sources)}};
}
function selectChanges(plan, choices, valid) {
  if(plan?.state!=='ready'||!Array.isArray(choices)||choices.length!==plan.rows.length)return {state:'invalid'};
  const selected=new Map();
  for(const row of plan.rows){
    const matching=choices.filter(x=>x.date===row.date);
    if(matching.length!==1)return {state:'invalid'};
    const option=row.choices.find(x=>x.source===matching[0].source);
    if(!option || (option.record!==null && !valid(option.record)))return {state:'invalid'};
    selected.set(row.date,option.record);
  }
  const result=new Map(plan.archive.database.map(x=>[x.date,x]));
  for(const [date,record] of selected){if(record===null)result.delete(date);else result.set(date,record)}
  const dates=[...result.keys()].sort().reverse();
  // Do not silently discard a record that the user explicitly selected.
  if(dates.slice(2).some(date=>selected.get(date)!==undefined && selected.get(date)!==null))return {state:'too-old'};
  return {state:'ready',records:structuredClone(dates.slice(0,2).map(date=>result.get(date))),evicted:structuredClone(dates.slice(2).map(date=>result.get(date))),archive:structuredClone(plan.archive)};
}
module.exports={planChanges,selectChanges};

},
"./multi-change-archive.cjs":function(require,module,exports){
const {planChanges,selectChanges}=require('./multi-change-model.cjs');
function createMultiArchive(game, plan, choices, valid, createdAt) {
  if(typeof game!=='string'||!game||typeof createdAt!=='string'||!Number.isFinite(Date.parse(createdAt)))return null;
  const checked=planChanges(plan?.archive?.database,plan?.archive?.sources,valid);
  if(checked.state!=='ready'||JSON.stringify(checked.rows)!==JSON.stringify(plan.rows))return null;
  const result=selectChanges(checked,choices,valid);if(result.state!=='ready')return null;
  return {version:1,game,createdAt,database:checked.archive.database,sources:checked.archive.sources,choices:structuredClone(choices),result:result.records,evicted:result.evicted};
}
function readMultiArchive(archive, game, valid) {
  if(!archive||archive.version!==1||archive.game!==game||typeof archive.createdAt!=='string'||!Number.isFinite(Date.parse(archive.createdAt)))return null;
  const plan=planChanges(archive.database,archive.sources,valid);if(plan.state!=='ready')return null;
  const selected=selectChanges(plan,archive.choices,valid);
  if(selected.state!=='ready'||JSON.stringify(selected.records)!==JSON.stringify(archive.result)||JSON.stringify(selected.evicted)!==JSON.stringify(archive.evicted))return null;
  const entries=[];
  for(const record of archive.database)entries.push({date:record.date,source:'database',record:structuredClone(record)});
  for(const source of archive.sources)for(const phase of ['before','after'])for(const record of source[phase])entries.push({date:record.date,source:`${source.id}-${phase}`,record:structuredClone(record)});
  // Absence and deletion are meaningful alternatives even though no record exists.
  for(const row of plan.rows)for(const choice of row.choices){
    if(choice.source==='database'){if(choice.record===null)entries.push({date:row.date,source:'database',record:null});continue}
    const source=archive.sources.find(item=>item.id===choice.source);
    if(!source.before.some(item=>item.date===row.date))entries.push({date:row.date,source:`${choice.source}-before`,record:null});
    if(choice.record===null)entries.push({date:row.date,source:`${choice.source}-after`,record:null});
  }
  return {entries,plan,selected};
}
module.exports={createMultiArchive,readMultiArchive};

}}, cache={}; function require(id){if(cache[id])return cache[id].exports;if(!(id in sources))throw Error('missing module '+id);const module={exports:{}};cache[id]=module;sources[id](require,module,module.exports);return module.exports;} return {capture:require('./idb-versioned-capture-prototype.cjs').captureVersioned, createParser:require('./idb-versioned-parser-prototype.cjs').createParser, ...require('./multi-change-model.cjs'), ...require('./multi-change-archive.cjs')};})();
async function openDailyDatabase(){return new Promise((resolve,reject)=>{const request=indexedDB.open('kihamda-games-daily',1);request.onupgradeneeded=()=>request.result.createObjectStore('games');request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result)})}
function listRecoveryBackups(db,game){return new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),prefix=`backup:${game}:`,out=[],req=tx.objectStore('games').openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'));req.onsuccess=()=>{const cursor=req.result;if(!cursor)return;out.push({id:cursor.key.slice(prefix.length),createdAt:typeof cursor.value?.createdAt==='string'?cursor.value.createdAt:null});cursor.continue()};tx.oncomplete=()=>resolve(out);tx.onabort=()=>reject(tx.error||Error('list aborted'));tx.onerror=()=>reject(tx.error)})}
function candidatesFromArchive(archive, game, validate) {
  if (!archive || archive.game !== game || !Array.isArray(archive.records) || typeof validate !== 'function') return null;
  const candidates=[];
  for (const record of archive.records) {
    if (!record || validate(record)!==true) return null;
    candidates.push({source:'database',date:record.date,record});
  }
  if (new Set(candidates.map(item=>item.date)).size!==candidates.length) return null;
  if (archive.legacy !== null && archive.legacy !== undefined) {
    if (validate(archive.legacy)!==true) return null;
    candidates.push({source:'localStorage',date:archive.legacy.date,record:archive.legacy});
  }
  return candidates;
}

function deleteReviewedArchive({db,id,archiveId,kind,expectedArchive,expectedMeta,guard}) {
  if(!['basic','multi'].includes(kind)||typeof id!=='string'||!id||typeof archiveId!=='string'||!archiveId)return Promise.resolve('invalid');
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),key=`${kind==='multi'?'multi-backup':'backup'}:${id}:${archiveId}`,archive=store.get(key),meta=store.get(`source:${id}`);let result='changed';
    meta.onsuccess=()=>{if(!guard()||archive.result===undefined||JSON.stringify(archive.result)!==expectedArchive||JSON.stringify(meta.result)!==expectedMeta)return;store.delete(key);result='deleted'};
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('delete aborted'));tx.onerror=()=>reject(tx.error);
  });
}

function offerArchiveDeletion({container,db,id,archiveId,kind,archive,meta,guard,onDeleted,onConfirming=()=>{},archiveLabel='',candidateCount=null}) {
  const button=document.createElement('button'),notice=document.createElement('p');
  button.type='button';button.textContent='この退避を整理';notice.setAttribute('role','status');container.append(button,notice);
  button.onclick=()=>{
    button.disabled=true;onConfirming(true);const panel=document.createElement('section'),title=document.createElement('h3'),message=document.createElement('p'),confirm=document.createElement('button'),cancel=document.createElement('button');
    title.textContent='退避を削除';title.tabIndex=-1;message.textContent=`${archiveLabel?archiveLabel+'。':''}${candidateCount===null?'':`この退避の候補${candidateCount}件をまとめて削除するよ。`}削除した退避は元に戻せないよ。現在のゲーム記録とほかの退避は残るよ。`;confirm.type=cancel.type='button';confirm.textContent='この退避を削除';cancel.textContent='やめる';panel.append(title,message,confirm,cancel);container.append(panel);title.focus();
    cancel.onclick=()=>{panel.remove();button.disabled=false;onConfirming(false);button.focus()};
    confirm.onclick=async()=>{confirm.disabled=cancel.disabled=true;try{const result=await deleteReviewedArchive({db,id,archiveId,kind,expectedArchive:JSON.stringify(archive),expectedMeta:JSON.stringify(meta),guard});if(result==='deleted'){notice.textContent='退避を削除したよ。';onDeleted();return}notice.textContent='記録が変わったよ。一覧を開き直してね。'}catch(_){notice.textContent='削除できなかったよ。一覧を開き直してね。'}finally{cancel.disabled=!guard()}};
  };
}

function archiveReviewRead(db, id, archiveId, kind='basic') {
  return new Promise((resolve, reject) => {
    const tx=db.transaction('games','readonly'), store=tx.objectStore('games');
    const live=store.get(id), meta=store.get(`source:${id}`), archive=store.get(`${kind==='multi'?'multi-backup':'backup'}:${id}:${archiveId}`);
    tx.oncomplete=()=>resolve({records:live.result, meta:meta.result, archive:archive.result});
    tx.onabort=()=>reject(tx.error || Error('read aborted'));
    tx.onerror=()=>reject(tx.error);
  });
}
function archiveReviewRestore(db, id, archiveId, source, date, expectedRecords, expectedArchive, expectedMeta, removeDate, valid, guard, kind='basic', readMulti) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('games','readwrite'),store=tx.objectStore('games');
    const live=store.get(id),meta=store.get(`source:${id}`),archive=store.get(`${kind==='multi'?'multi-backup':'backup'}:${id}:${archiveId}`);let result='changed';
    archive.onsuccess=()=>{
      if(!guard() || JSON.stringify(live.result)!==expectedRecords || JSON.stringify(meta.result)!==expectedMeta || JSON.stringify(archive.result)!==expectedArchive)return;
      const records=live.result, candidates=kind==='multi'?readMulti(archive.result,id,valid)?.entries:candidatesFromArchive(archive.result,id,valid);
      if(!Array.isArray(records) || records.length>2 || !records.every(valid) || new Set(records.map(x=>x.date)).size!==records.length || !candidates){result='invalid';return}
      const matches=candidates.filter(x=>x.source===source && x.date===date);
      if(matches.length!==1){result='invalid';return}
      const candidate=matches[0].record, next=new Map(records.map(x=>[x.date,x]));if(candidate===null)next.delete(date);else next.set(date,candidate);
      let dates=[...next.keys()].sort().reverse().slice(0,2);
      if(candidate!==null&&!dates.includes(date)){
        if(!removeDate||removeDate===date||!records.some(item=>item.date===removeDate)){result='too-old';return}
        next.delete(removeDate);dates=[...next.keys()].sort().reverse().slice(0,2);
        if(!dates.includes(date)){result='too-old';return}
      }
      store.add({game:id,records,legacy:candidate,createdAt:new Date().toISOString()},`backup:${id}:${crypto.randomUUID()}`);
      store.put(dates.map(key=>next.get(key)),id);result='saved';
    };
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('restore aborted'));tx.onerror=()=>reject(tx.error);
  });
}
function listMultiRecoveryBackups(db,id) {
  return new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),prefix=`multi-backup:${id}:`,items=[],request=tx.objectStore('games').openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'));
    request.onsuccess=()=>{const cursor=request.result;if(!cursor)return;items.push({id:cursor.key.slice(prefix.length),createdAt:typeof cursor.value?.createdAt==='string'?cursor.value.createdAt:null,kind:'multi'});cursor.continue()};
    tx.oncomplete=()=>resolve(items);tx.onabort=()=>reject(tx.error||Error('list aborted'));tx.onerror=()=>reject(tx.error);
  });
}
async function openSumArchiveReview({db,id,valid,guard,container,onRestored,readMulti,expectedMeta,describe}) {
  const status=document.createElement('p'), list=document.createElement('div');
  status.setAttribute('role','status');status.tabIndex=-1;container.replaceChildren(status,list);status.textContent='退避した記録を読み込んでいるよ';
  try {
    const items=[...(await listRecoveryBackups(db,id)).map(x=>({...x,kind:'basic'})),...await listMultiRecoveryBackups(db,id)];if(!guard()){status.textContent='記録が変わったよ。画面を開き直してね。';return}
    items.sort((a,b)=>(b.createdAt??'').localeCompare(a.createdAt??'')||a.id.localeCompare(b.id));
    list.replaceChildren();status.textContent=items.length?`${items.length}件の退避`:'退避した記録はないよ';let offset=0;
    async function showNext(focusFirst=false){
     const previousCount=list.querySelectorAll('button[data-archive-id]').length;
     for(const item of items.slice(offset,offset+10)){
      const loaded=await archiveReviewRead(db,id,item.id,item.kind);if(!guard()||JSON.stringify(loaded.meta)!==expectedMeta){status.textContent='記録が変わったよ。画面を開き直してね。';list.replaceChildren();return}
      const candidates=item.kind==='multi'?readMulti(loaded.archive,id,valid)?.entries:candidatesFromArchive(loaded.archive,id,valid),section=document.createElement('section'),heading=document.createElement('h3');
      heading.textContent=item.createdAt?`退避日時 ${item.createdAt}`:'退避日時不明';section.append(heading);
      if(!candidates){const p=document.createElement('p');p.textContent='記録の形式を確認できないよ';section.append(p)}
      else for(const candidate of candidates){
        const p=document.createElement('p'),button=document.createElement('button'),labels={database:'端末の記録',localStorage:'別のタブの記録','versioned-before':'版付きの元記録・変更前','versioned-after':'版付きの元記録・変更後','legacy-before':'以前の元記録・変更前','legacy-after':'以前の元記録・変更後'};p.textContent=`${labels[candidate.source]??candidate.source} ${candidate.date} ${describe(candidate.record)}`;
        button.type='button';button.textContent='この記録を比較';button.dataset.source=candidate.source;button.dataset.date=candidate.date;button.dataset.archiveId=item.id;button.dataset.kind=item.kind;
        button.onclick=async()=>{
          list.querySelectorAll('button').forEach(b=>b.disabled=true);
          try {
            const reviewed=await archiveReviewRead(db,id,item.id,item.kind);
            if(!guard()||JSON.stringify(reviewed.meta)!==expectedMeta||!Array.isArray(reviewed.records)||!reviewed.records.every(valid)||new Set(reviewed.records.map(x=>x.date)).size!==reviewed.records.length){status.textContent='記録が変わったか、確認できないよ。画面を開き直してね。';return}
            const reviewedCandidates=item.kind==='multi'?readMulti(reviewed.archive,id,valid)?.entries:candidatesFromArchive(reviewed.archive,id,valid),found=reviewedCandidates?.filter(x=>x.date===candidate.date&&x.source===candidate.source);
            if(JSON.stringify(reviewed.archive)!==JSON.stringify(loaded.archive)||found?.length!==1||JSON.stringify(found[0].record)!==JSON.stringify(candidate.record)){status.textContent='退避した記録が変わったよ。画面を開き直してね。';return}
            const current=reviewed.records.find(x=>x.date===candidate.date)??null, panel=document.createElement('section'),title=document.createElement('h3'),comparison=document.createElement('p'),restore=document.createElement('button'),back=document.createElement('button');
            title.textContent='記録を比較';title.tabIndex=-1;comparison.textContent=`${candidate.date}　現在：${describe(current)}　復元する記録：${describe(candidate.record)}`;
            panel.append(title,comparison);let removeSelect=null;const dates=[...new Set([...reviewed.records.map(x=>x.date),candidate.date])].sort().reverse();
            if(candidate.record!==null&&dates.indexOf(candidate.date)>=2){const label=document.createElement('label'),note=document.createElement('p');label.textContent='保存対象から外す日';removeSelect=document.createElement('select');removeSelect.setAttribute('aria-label',label.textContent);const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='選んでね';removeSelect.append(placeholder);for(const record of reviewed.records){const option=document.createElement('option');option.value=record.date;option.textContent=record.date;removeSelect.append(option)}label.append(removeSelect);note.textContent='保存できるのは2日分だよ。外した記録も退避に残るよ。';panel.append(note,label)}
            restore.type=back.type='button';restore.textContent='この記録を復元';back.textContent='一覧に戻る';panel.append(restore,back);list.hidden=true;container.append(panel);title.focus();
            back.onclick=()=>{panel.remove();list.hidden=false;list.querySelectorAll('button').forEach(b=>b.disabled=false);button.focus()};
            offerArchiveDeletion({container:panel,db,id,archiveId:item.id,kind:item.kind,archive:reviewed.archive,meta:reviewed.meta,guard,archiveLabel:item.createdAt?`退避日時 ${item.createdAt}`:'退避日時不明',candidateCount:reviewedCandidates.length,onConfirming:active=>{restore.disabled=back.disabled=active},onDeleted:async()=>{await openSumArchiveReview({db,id,valid,guard,container,onRestored,readMulti,expectedMeta,describe});const notice=container.querySelector('[role=status]');if(notice){notice.textContent+='。選んだ退避を削除したよ。';notice.focus()}}});
            restore.onclick=async()=>{restore.disabled=back.disabled=true;try{
              const result=await archiveReviewRestore(db,id,item.id,candidate.source,candidate.date,JSON.stringify(reviewed.records),JSON.stringify(reviewed.archive),expectedMeta,removeSelect?.value??null,valid,guard,item.kind,readMulti);
              if(result==='saved'){status.textContent=guard()?'復元したよ。画面を開き直してね。':'復元後に別のタブの記録が変わったよ。画面を開き直して確認してね。';onRestored();return}
              status.textContent=result==='too-old'?'保存対象から外す日を選んでね。':'記録が変わったか、確認できないよ。画面を開き直してね。';if(result==='too-old')restore.disabled=false;
            }catch(_){status.textContent=guard()?'保存できなかったよ。空き容量を確認してね。':'別のタブの記録が変わったよ。画面を開き直してね。'}finally{back.disabled=!guard()}};
          }catch(_){status.textContent='記録を読み込めなかったよ。画面を開き直してね。'}
        };section.append(p,button);
      }list.append(section);
     }
     offset=Math.min(offset+10,items.length);if(offset<items.length){const more=document.createElement('button');more.type='button';more.textContent=`続きを表示（残り${items.length-offset}件）`;more.onclick=async event=>{more.disabled=true;more.remove();try{await showNext(event.detail===0)}catch(_){status.textContent='退避した記録を読み込めなかったよ。画面を開き直してね。'}};list.append(more)}
     if(focusFirst)(list.querySelectorAll('button[data-archive-id]')[previousCount]??list.querySelector('button:last-child'))?.focus();
    }
    await showNext();
  }catch(_){status.textContent='退避した記録を読み込めなかったよ。画面を開き直してね。'}
}

function commitMultiChanges({db,id,archiveId,archive,expectedRecords,expectedMeta,nextMeta,guard,acceptedEviction,readArchive}) {
  return new Promise((resolve,reject)=>{
    const checked=readArchive(archive,id);
    if(!checked || (checked.selected.evicted.length && !acceptedEviction)){resolve('invalid');return}
    const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);let result='changed';
    meta.onsuccess=()=>{
      if(!guard() || JSON.stringify(records.result)!==expectedRecords || JSON.stringify(meta.result)!==expectedMeta || JSON.stringify(records.result)!==JSON.stringify(archive.database))return;
      store.add(archive,`multi-backup:${id}:${archiveId}`);store.put(checked.selected.records,id);store.put(nextMeta,`source:${id}`);result='saved';
    };
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('transaction aborted'));tx.onerror=()=>reject(tx.error);
  });
}

function openRecoveryDatabase(onInterrupted, timeoutMs=5000) {
  return new Promise((resolve,reject)=>{
    let settled=false;
    const timer=setTimeout(()=>{settled=true;reject(Error('database open timed out'))},timeoutMs);
    openDailyDatabase().then(db=>{
      if(settled){db.close();return}
      settled=true;clearTimeout(timer);
      db.onversionchange=()=>{db.close();onInterrupted()};
      db.onclose=()=>onInterrupted();
      resolve(db);
    },error=>{if(settled)return;settled=true;clearTimeout(timer);reject(error)});
  });
}

let sumRestartGuard=null;
async function startRecoverySum(reset) {
  const generation=runGeneration, mode=sumDifficulty, date=todayInTokyo(), id=`sum-${mode}-v2`;
  const isCurrent=()=>generation===runGeneration && date===todayInTokyo();
  const puzzle=generateFiveSum(mode,date), count=mode==='kiwami'?3:mode==='oni'?2:1;
  const describeSum=record=>{if(!record)return '記録なし';const values=generateFiveSum(mode,record.date).values,names=count===3?['小','中','大']:['1組目','2組目'];const picked=record.owners.map((owner,i)=>owner<0?null:`${values[i]}（${i+1}枚目）${count===1?'':` ${names[owner]}`}`).filter(Boolean);return `${record.moves}手・${picked.join('、')||'選択なし'}`};
  const parser=recoveryModules.createParser({sum:generateFiveSum});
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const parseRecords=records=>Array.isArray(records) && records.length<=2 && records.every(valid) && new Set(records.map(x=>x.date)).size===records.length;
  let db, capture, legacyCapture, snapshot='null', record=null, busy=false, stopped=false, group=0;
  const modes=document.createElement('div');modes.className='lights-modes sum-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
  const groupNode=document.createElement('div');groupNode.className='sum-groups';groupNode.setAttribute('role','group');groupNode.setAttribute('aria-label','選ぶ組');
  const recovery=document.createElement('section');recovery.className='sum-recovery';
  status.before(modes,groupNode,recovery);
  category.textContent=`今日のパズル ${date}`;instructions.textContent=mode==='hard'?`3枚の合計を${puzzle.target}にしよう。偶数2枚の合計は${puzzle.evenSum}だよ。`:mode==='oni'?`カードを重ねず、合計${puzzle.targets[0]}と${puzzle.targets[1]}の組を作ろう。`:mode==='kiwami'?`3枚ずつ分けよう。合計は、中は小より${puzzle.offsets[0]}、大は中より${puzzle.offsets[1]}大きくする。`:'3枚の数字を選び、合計を目標の数に合わせよう。';status.textContent='記録を読み込んでいるよ';
  board.classList.add('sum');restart.disabled=true;
  let dateExpired=false;
  function checkDate(){if(date===todayInTokyo()||dateExpired||generation!==runGeneration)return;dateExpired=true;stopped=true;capture?.guard?.dispose();legacyCapture?.guard?.dispose();board.querySelectorAll('button').forEach(b=>b.disabled=true);recovery.querySelectorAll('button,select').forEach(b=>b.disabled=true);restart.disabled=false;status.textContent='日付が変わったよ。今日の問題を開いてね。';refreshDailyDate()}
  const dateTimer=window.setInterval(checkDate,1000);document.addEventListener('visibilitychange',checkDate);
  cleanup=()=>{sumRestartGuard=null;stopped=true;window.clearInterval(dateTimer);document.removeEventListener('visibilitychange',checkDate);capture?.guard?.dispose();legacyCapture?.guard?.dispose();db?.close();modes.remove();groupNode.remove();recovery.remove();restart.disabled=false};
  function playWithoutSave(){if(!isCurrent()||stopped)return;cleanup();cleanup=()=>{};sumFiveVolatile(false);const notice=document.querySelector('#record');notice.hidden=false;notice.textContent='記録を読み込めないため、今回の進み具合は保存されないよ。'}
  function stop(message){if(!isCurrent()||stopped)return;stopped=true;status.textContent=message;board.querySelectorAll('button').forEach(b=>b.disabled=true);recovery.querySelectorAll('button,select').forEach(b=>b.disabled=true);restart.disabled=true;}
  function guard(){return isCurrent()&&!stopped&&capture?.guard.check()==='clean'&&(!legacyCapture||legacyCapture.guard.check()==='clean')}
  function legacySnapshot(){return legacyCapture?.snapshot??[null,null]}
  function lock(value){busy=value;restart.disabled=value;for(const node of [modes,groupNode,board,recovery])for(const b of node.querySelectorAll('button'))b.disabled=value;}
  function read(){return new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),store=tx.objectStore('games'),data=store.get(id),meta=store.get(`source:${id}`);tx.oncomplete=()=>resolve({records:data.result,meta:meta.result});tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('read aborted'))})}
  // The reviewed source snapshot and database snapshot are checked again in the transaction.
  function transact(expected, replacement, sourceSnapshot, archive){return new Promise((resolve,reject)=>{
    const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),get=store.get(id),meta=store.get(`source:${id}`);let result;
    meta.onsuccess=()=>{if(!guard()){result='changed';return}const records=get.result;
      if(!parseRecords(records)){result='invalid';return}const current=records.find(x=>x.date===date)??null;
      if(JSON.stringify(current)!==expected){result='conflict';return}
      const sourceMeta=meta.result;if(!sourceMeta||JSON.stringify(sourceMeta.snapshot)!==JSON.stringify(sourceSnapshot)||JSON.stringify(sourceMeta.legacySnapshot??[null,null])!==JSON.stringify(legacySnapshot())){result='source-conflict';return}
      const next=new Map(records.map(x=>[x.date,x]));if(replacement===null)next.delete(date);else if(valid(replacement))next.set(date,replacement);else{result='invalid';return}
      const keys=[...next.keys()].sort().reverse().slice(0,2);if(replacement&&!keys.includes(date)){result='too-old';return}
      if(archive)store.add({game:id,records,legacy:replacement,createdAt:new Date().toISOString()},`backup:${id}:${crypto.randomUUID()}`);
      store.put(keys.map(k=>next.get(k)),id);result='saved';
    };
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('write aborted'));
  })}
  function importFirst(){return new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),req=store.get(id);let result;
    req.onsuccess=()=>{if(!guard()){result='changed';return}if(req.result!==undefined){result='exists';return}const merged=new Map((legacyCapture?.records??[]).map(item=>[item.date,{date:item.date,owners:item.cells.map(x=>x?0:-1),moves:item.moves}]));for(const item of capture.records)merged.set(item.date,item);const records=[...merged.keys()].sort().reverse().slice(0,2).map(date=>merged.get(date));if(!parseRecords(records)){result='invalid';return}store.add(records,id);store.add({snapshot:capture.snapshot,legacySnapshot:legacySnapshot()},`source:${id}`);result='imported'};
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('import aborted'));
  })}
  function render(preferredCard=-1){if(!guard())return;const focusedCard=preferredCard>=0&&(document.activeElement===document.body||board.contains(document.activeElement))?preferredCard:[...board.querySelectorAll('button')].indexOf(document.activeElement),focusedGroup=[...groupNode.querySelectorAll('button')].indexOf(document.activeElement);board.replaceChildren();groupNode.replaceChildren();const owners=record?.owners??Array(puzzle.values.length).fill(-1),moves=record?.moves??0,names=count===3?['小','中','大']:['1組目','2組目'];
    const groups=Array.from({length:count},(_,i)=>puzzle.values.filter((_,j)=>owners[j]===i)),sums=groups.map(g=>g.reduce((a,b)=>a+b,0));
    const won=groups.every(g=>g.length===3)&&(mode==='hard'?sums[0]===puzzle.target&&groups[0].filter(x=>x%2===0).length===2&&groups[0].filter(x=>x%2===0).reduce((a,b)=>a+b,0)===puzzle.evenSum:mode==='oni'?sums.every((n,i)=>n===puzzle.targets[i]):mode==='kiwami'?sums[1]-sums[0]===puzzle.offsets[0]&&sums[2]-sums[1]===puzzle.offsets[1]:sums[0]===puzzle.target);
    if(count>1)for(let i=0;i<count;i++){const b=document.createElement('button');b.type='button';b.textContent=`${names[i]} ${groups[i].length}/3`;b.setAttribute('aria-pressed',String(group===i));b.onclick=()=>{group=i;render()};groupNode.append(b)}
    status.textContent=won?`クリア！ ${moves}手`:count===1?`目標 ${puzzle.target}　選択 ${groups[0].length}枚　合計 ${sums[0]}`:'合計　'+sums.map((n,i)=>`${names[i]} ${n}`).join('　');
    puzzle.values.forEach((value,i)=>{const b=button(String(value),async()=>{if(busy||won||!guard())return;const next=[...owners];if(next[i]===group)next[i]=-1;else if(next.filter(x=>x===group).length<3)next[i]=group;else return;await save({date,owners:next,moves:moves+1},document.activeElement===b?i:-1)});const owner=owners[i];b.className=owner<0?'':`sum-group-${owner}`;if(count>1&&owner>=0){const mark=document.createElement('small');mark.className='sum-group-label';mark.textContent=names[owner];mark.setAttribute('aria-hidden','true');b.append(mark)}b.setAttribute('aria-pressed',String(owner>=0));b.setAttribute('aria-disabled',String(won));b.setAttribute('aria-label',`${value}${owner>=0?(count===1?' 選択中':` ${names[owner]}`):''}`)});
    if(focusedCard>=0)board.querySelectorAll('button')[focusedCard]?.focus();else if(focusedGroup>=0)groupNode.querySelectorAll('button')[focusedGroup]?.focus();
    if(won)offerCopy(`ぴったり3枚 ${sumLabels[mode]} ${date} ${moves}手\nhttps://game.kihamda.net/play-sum.html?difficulty=${mode}&version=2&date=${date}`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}
  }
  async function save(next,focusedCard=-1,resetGroup=false){lock(true);try{const result=await transact(snapshot,next,capture.snapshot,false);if(!isCurrent())return;if(result!=='saved'){stop('記録が変わったか、保存できなかったよ。画面を開き直してね。');return}if(!guard()){stop('別のタブの記録が変わったよ。画面を開き直してね。');return}record=next;snapshot=JSON.stringify(next);if(resetGroup)group=0;else markGameStarted();render(focusedCard)}catch(_){stop('記録を保存できなかったよ。画面を開き直してね。')}finally{if(isCurrent()&&!stopped)lock(false)}}
  function setupModes(){for(const [value,label] of Object.entries(sumLabels)){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.difficulty=value;b.setAttribute('aria-pressed',String(value===mode));b.onclick=event=>{if(value!==mode&&!busy){sumDifficulty=value;start();if(event.detail===0)document.querySelector(`.sum-modes [data-difficulty="${value}"]`)?.focus()}};modes.append(b)}}
  function showConflict(current,legacy,previousSource,previousLegacy){status.textContent='記録を選んでね';recovery.replaceChildren();
    for(const [name,label,value] of [['この端末の記録','この端末の記録を使う',current],['別のタブの記録','別のタブの記録を使う',legacy]]){const option=document.createElement('section');option.className='sum-recovery-option';const heading=document.createElement('h2');heading.textContent=name;const detail=document.createElement('p');detail.textContent=value?`${value.moves}手：${value.owners.map((owner,i)=>owner<0?null:`${puzzle.values[i]}（${i+1}枚目） ${count===1?'選択中':`${owner+1}組`}`).filter(Boolean).join('、')||'選択なし'}`:'記録なし';const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async event=>{if(busy)return;const keyboard=event.detail===0;lock(true);try{const result=await resolveConflict(current,value,legacy,previousSource,previousLegacy);if(!isCurrent())return;if(result!=='saved'||!guard()){stop('記録が変わったよ。画面を開き直してね。');return}recovery.replaceChildren();record=value;snapshot=JSON.stringify(value);render();if(keyboard&&document.activeElement===document.body)board.querySelector('button')?.focus()}catch(_){stop('記録を保存できなかったよ。画面を開き直してね。')}finally{if(isCurrent()&&!stopped)lock(false)}};option.append(heading,detail,b);recovery.append(option)}
  }
  function resolveConflict(expected,chosen,legacy,previousSource,previousLegacy){return new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),req=store.get(id),meta=store.get(`source:${id}`);let result;
    meta.onsuccess=()=>{if(!guard()){result='changed';return}const records=req.result;if(!parseRecords(records)){result='invalid';return}const current=records.find(x=>x.date===date)??null;if(JSON.stringify(current)!==JSON.stringify(expected)||JSON.stringify(meta.result?.snapshot)!==JSON.stringify(previousSource)||JSON.stringify(meta.result?.legacySnapshot??[null,null])!==JSON.stringify(previousLegacy)){result='conflict';return}
      const next=new Map(records.map(x=>[x.date,x]));if(chosen===null)next.delete(date);else if(valid(chosen))next.set(date,chosen);else{result='invalid';return}const keys=[...next.keys()].sort().reverse().slice(0,2);if(chosen&&!keys.includes(date)){result='too-old';return}
      store.add({game:id,records,legacy,createdAt:new Date().toISOString()},`backup:${id}:${crypto.randomUUID()}`);store.put(keys.map(k=>next.get(k)),id);store.put({snapshot:capture.snapshot,legacySnapshot:legacySnapshot()},`source:${id}`);result='saved';
    };tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('restore aborted'))})}
  function showMultiConflict(loaded,previousVersion,previousOld){
    const convert=records=>records.map(item=>({date:item.date,owners:item.cells.map(x=>x?0:-1),moves:item.moves}));
    const sources=[{id:'versioned',before:previousVersion.records,after:capture.records}];
    if(legacyCapture)sources.push({id:'legacy',before:convert(previousOld.records),after:convert(legacyCapture.records)});
    const plan=recoveryModules.planChanges(loaded.records,sources,valid);if(plan.state!=='ready'){stop('記録を確認できないよ。画面を開き直してね。');return}
    status.textContent='日付ごとに記録を選んでね';recovery.replaceChildren();
    const selects=[],description=describeSum;
    for(const row of plan.rows){const section=document.createElement('section'),label=document.createElement('label'),select=document.createElement('select'),detail=document.createElement('p');label.textContent=`${row.date} の記録`;select.setAttribute('aria-label',label.textContent);detail.setAttribute('aria-live','polite');
      for(const choice of row.choices){const option=document.createElement('option');option.value=choice.source;option.textContent=choice.source==='database'?'この端末':choice.source==='versioned'?'版付きの元記録':'以前の元記録';select.append(option)}
      const updateDetail=()=>{detail.textContent=description(row.choices.find(x=>x.source===select.value).record)};select.addEventListener('change',updateDetail);updateDetail();label.append(select);section.append(label,detail);recovery.append(section);selects.push({date:row.date,select});}
    const review=document.createElement('button');review.type='button';review.textContent='選択内容を確認';recovery.append(review);
    review.onclick=()=>{const choices=selects.map(x=>({date:x.date,source:x.select.value})),result=recoveryModules.selectChanges(plan,choices,valid);
      if(result.state!=='ready'){status.textContent=result.state==='too-old'?'選んだ記録が保存できる2日より古いよ。選び直してね。':'選択内容を確認できないよ。';return}
      const panel=document.createElement('section'),heading=document.createElement('h3'),details=document.createElement('p'),confirm=document.createElement('button'),back=document.createElement('button');
      heading.textContent='保存内容を確認';heading.tabIndex=-1;details.textContent=`保存する記録：${result.records.map(x=>`${x.date} ${description(x)}`).join(' / ')||'なし'}。${result.evicted.length?`保存対象から外れる記録：${result.evicted.map(x=>`${x.date} ${description(x)}`).join(' / ')}。退避には残るよ。`:''}`;
      confirm.type=back.type='button';confirm.textContent='この内容で保存';back.textContent='選び直す';panel.append(heading,details,confirm,back);for(const x of selects)x.select.disabled=true;review.disabled=true;recovery.append(panel);heading.focus();
      back.onclick=()=>{panel.remove();for(const x of selects)x.select.disabled=false;review.disabled=false;review.focus()};
      confirm.onclick=async()=>{confirm.disabled=back.disabled=true;try{
        const archive=recoveryModules.createMultiArchive(id,plan,choices,valid,new Date().toISOString());if(!archive){status.textContent='選択内容を確認できないよ。';return}
        const outcome=await commitMultiChanges({db,id,archiveId:crypto.randomUUID(),archive,expectedRecords:JSON.stringify(loaded.records),expectedMeta:JSON.stringify(loaded.meta),nextMeta:{snapshot:capture.snapshot,legacySnapshot:legacySnapshot()},guard,acceptedEviction:true,readArchive:(a,g)=>recoveryModules.readMultiArchive(a,g,valid)});
        if(!isCurrent())return;if(outcome!=='saved'){stop('記録が変わったよ。画面を開き直してね。');return}if(!guard()){stop('保存後に別のタブの記録が変わったよ。画面を開き直して確認してね。');return}start();
      }catch(_){if(!guard())stop('別のタブの記録が変わったよ。画面を開き直してね。');else{status.textContent='保存できなかったよ。空き容量を確認してね。';back.disabled=false}}};
    };
  }
  try {
    setupModes();
    capture=recoveryModules.capture(localStorage,window,parser,id,()=>stop('別のタブの記録が変わったよ。画面を開き直してね。'));
    if(capture.state!=='ready'){playWithoutSave();return}
    if(mode==='normal'){legacyCapture=recoveryModules.capture(localStorage,window,parser,'sum',()=>stop('以前の記録が変わったよ。画面を開き直してね。'));if(legacyCapture.state!=='ready'){playWithoutSave();return}}
    db=await openRecoveryDatabase(()=>stop('記録の保存先が変わったよ。画面を開き直してね。'));if(!isCurrent()||stopped){db.close();return}
    const imported=await importFirst();if(!isCurrent()||stopped)return;if(!['imported','exists'].includes(imported)||!guard()){stop('元の記録が変わったよ。画面を開き直してね。');return}
    const loaded=await read();if(!guard())return;if(!parseRecords(loaded.records)||!loaded.meta||!Array.isArray(loaded.meta.snapshot)){playWithoutSave();return}
    record=loaded.records.find(x=>x.date===date)??null;snapshot=JSON.stringify(record);
    const previousLegacy=loaded.meta.legacySnapshot??[null,null];
    const versionChanged=JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot),oldChanged=JSON.stringify(previousLegacy)!==JSON.stringify(legacySnapshot());
    const versionBefore=parser(id,loaded.meta.snapshot),oldBefore=legacyCapture?parser('sum',previousLegacy):null;
    if(versionBefore.state!=='ready'||(legacyCapture&&oldBefore.state!=='ready')){playWithoutSave();return}
    const otherDays=items=>items.filter(x=>x.date!==date).sort((a,b)=>a.date.localeCompare(b.date));
    const versionOther=versionChanged&&JSON.stringify(otherDays(versionBefore.records))!==JSON.stringify(otherDays(capture.records));
    const oldOther=oldChanged&&JSON.stringify(otherDays(oldBefore.records))!==JSON.stringify(otherDays(legacyCapture.records));
    if((versionChanged&&oldChanged)||versionOther||oldOther){showMultiConflict(loaded,versionBefore,oldBefore);restart.disabled=true;return}
    if(JSON.stringify(previousLegacy)!==JSON.stringify(legacySnapshot())){
      if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot)){stop('複数の記録が変わったよ。復旧画面の対応を待ってね。');return}
      const previous=parser('sum',previousLegacy);if(previous.state!=='ready'){stop('以前の取込状態を確認できないよ。');return}
      const otherDays=items=>items.filter(x=>x.date!==date).sort((a,b)=>a.date.localeCompare(b.date));
      if(JSON.stringify(otherDays(previous.records))!==JSON.stringify(otherDays(legacyCapture.records))){stop('別の日の記録も変わったよ。復旧画面の対応を待ってね。');return}
      const old=legacyCapture.records.find(x=>x.date===date)??null,legacy=old?{date:old.date,owners:old.cells.map(x=>x?0:-1),moves:old.moves}:null;
      showConflict(record,legacy,loaded.meta.snapshot,previousLegacy);restart.disabled=true;return
    }
    if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot)){
      const previous=parser(id,loaded.meta.snapshot);if(previous.state!=='ready'){stop('以前の取込状態を確認できないよ。');return}
      const otherDays=items=>items.filter(x=>x.date!==date).sort((a,b)=>a.date.localeCompare(b.date));
      if(JSON.stringify(otherDays(previous.records))!==JSON.stringify(otherDays(capture.records))){stop('別の日の記録も変わったよ。復旧画面の対応を待ってね。');return}
      const legacy=capture.records.find(x=>x.date===date)??null;showConflict(record,legacy,loaded.meta.snapshot,previousLegacy);restart.disabled=true;return
    }
    const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.textContent='退避した記録を見る';
    archiveButton.onclick=event=>{if(busy||!guard())return;lock(true);status.before(recovery);status.textContent='退避した記録';
      const back=document.createElement('button'),content=document.createElement('div');back.type='button';back.textContent='ゲームに戻る';back.onclick=()=>start();
      recovery.replaceChildren(back,content);if(event.detail===0)back.focus();openSumArchiveReview({db,id,valid,guard,container:content,describe:describeSum,readMulti:recoveryModules.readMultiArchive,expectedMeta:JSON.stringify(loaded.meta),onRestored:()=>{back.textContent='復元した記録を開く'}});
    };board.after(recovery);recovery.append(archiveButton);
    restart.disabled=false;sumRestartGuard=()=>save({date,owners:Array(puzzle.values.length).fill(-1),moves:0},-1,true);
    if(reset)await save({date,owners:Array(puzzle.values.length).fill(-1),moves:0},-1,true);else render();
  } catch(_){playWithoutSave()}
}

const threeFive=(()=>{
const kiwamiBases=['XOX.....O.O...X.',"XXOX.O......O...","XXOX.....O..O...","XXO..OX....O....","XXO....X....O.O.","XXO.OO..X.......","XXO.O...X.O.....","XXOO.O......X...","XXO.O.....O..X.."];
const configs={easy:{size:3,initial:'.........',limit:null},normal:{size:3,initial:'.........',limit:null},hard:{size:3,initial:'.........',limit:null},oni:{size:3,initial:'..OX.....',limit:3},kiwami:{size:4,initial:'XOX.....O.O...X.',limit:3}};
function lines(size){const result=[];for(let y=0;y<size;y++)for(let x=0;x<size;x++)for(const [dy,dx] of [[0,1],[1,0],[1,1],[1,-1]]){const q=Array.from({length:3},(_,i)=>[y+dy*i,x+dx*i]);if(q.every(([r,c])=>r>=0&&r<size&&c>=0&&c<size))result.push(q.map(([r,c])=>r*size+c))}return result}
function line(board,size,mark){return lines(size).find(a=>a.every(i=>board[i]===mark))||null}
function put(board,i,mark){if(!Number.isInteger(i)||i<0||i>=board.length||board[i]!=='.')throw Error('invalid move');return board.slice(0,i)+mark+board.slice(i+1)}
function choices(board){return Array.from(board,(_,i)=>i).filter(i=>board[i]==='.')}
function force(board,size,turn,remaining,memo=new Map()){if(line(board,size,'X'))return true;if(line(board,size,'O')||remaining===0||!board.includes('.'))return false;const key=board+turn+remaining;if(memo.has(key))return memo.get(key);const moves=choices(board);const result=turn==='X'?moves.some(i=>force(put(board,i,turn),size,'O',remaining-1,memo)):moves.every(i=>force(put(board,i,turn),size,'X',remaining,memo));memo.set(key,result);return result}
function minimax(board,turn,memo=new Map()){if(line(board,3,'X'))return 1;if(line(board,3,'O'))return -1;if(!board.includes('.'))return 0;const key=board+turn;if(memo.has(key))return memo.get(key);const scores=choices(board).map(i=>minimax(put(board,i,turn),turn==='X'?'O':'X',memo));const result=turn==='X'?Math.max(...scores):Math.min(...scores);memo.set(key,result);return result}
function computer(board,mode,remaining,random=Math.random){const config=configs[mode],moves=choices(board);if(!moves.length)throw Error('no moves');if(mode==='easy')return moves[Math.floor(random()*moves.length)];if(mode==='normal'){for(const p of ['O','X'])for(const i of moves)if(line(put(board,i,p),3,p))return i;return moves[Math.floor(random()*moves.length)]}if(mode==='hard'){const memo=new Map();let best=Infinity,selected=moves[0];for(const i of moves){const score=minimax(put(board,i,'O'),'X',memo);if(score<best){best=score;selected=i}}return selected}const memo=new Map();let best=-1,selected=moves[0];for(const i of moves){const next=put(board,i,'O');let cost;if(line(next,config.size,'O'))cost=Infinity;else{cost=remaining+1;for(let n=1;n<=remaining;n++)if(force(next,config.size,'X',n,memo)){cost=n;break}}if(cost>best){best=cost;selected=i}}return selected}
function sym(board,size,id){let out=Array(board.length).fill('.');for(let i=0;i<board.length;i++){let y=Math.floor(i/size),x=i%size;if(id>=4)x=size-1-x;for(let j=0;j<id%4;j++)[y,x]=[x,size-1-y];out[y*size+x]=board[i]}return out.join('')}
function replay(mode,variant,actions){const c=configs[mode];if(!c||!Number.isInteger(variant)||variant<0||variant>(mode==='kiwami'?kiwamiBases.length*8-1:7)||!Array.isArray(actions)||actions.length>9)return null;let board=sym(mode==='kiwami'?kiwamiBases[Math.floor(variant/8)]:c.initial,c.size,variant%8),finished=false,result=null;for(let k=0;k<actions.length;k++){const action=actions[k];if(finished||!action||!Number.isInteger(action.p))return null;try{board=put(board,action.p,'X')}catch(_){return null}if(line(board,c.size,'X')){finished=true;result='win'}else if(!board.includes('.')){finished=true;result='draw'}else if(c.limit!==null&&k+1>=c.limit){finished=true;result='loss'}if(finished){if(action.c!==null)return null;continue}if(!Number.isInteger(action.c))return null;try{board=put(board,action.c,'O')}catch(_){return null}if(line(board,c.size,'O')){finished=true;result='loss'}else if(!board.includes('.')){finished=true;result='draw'}}return {board,finished,result,turns:actions.length}}
function session(store,mode,{random=Math.random}={}){const config=configs[mode];if(!config)throw Error('unknown mode');const key=`kihamda-three-v1-${mode}`;let snapshot=null,current=null,offline=false;
  function fresh(games=0,wins=0,draws=0){return {version:1,mode,variant:Math.floor(random()*(mode==='kiwami'?kiwamiBases.length*8:8)),actions:[],games,wins,draws}}
  function valid(v){if(!v||v.version!==1||v.mode!==mode||![v.games,v.wins,v.draws].every(x=>Number.isSafeInteger(x)&&x>=0)||v.wins+v.draws>v.games)return false;const p=replay(mode,v.variant,v.actions);return !!p&&(!p.finished||v.games>0)&&(!(p.result==='win')||v.wins>0)&&(!(p.result==='draw')||v.draws>0)}
  function read(){try{const raw=store.getItem(key),value=raw===null?null:JSON.parse(raw);if(value!==null&&!valid(value))return null;return {raw,value}}catch(_){return null}}
  function save(next){if(!valid(next))throw Error('invalid session');if(offline){current=next;return {ok:true,warning:'unavailable'}}const old=read();if(!old){offline=true;current=next;return {ok:true,warning:'unavailable'}}if(old.raw!==snapshot)return {ok:false,reason:'conflict'};try{const raw=JSON.stringify(next);store.setItem(key,raw);snapshot=raw;current=next;return {ok:true}}catch(_){offline=true;current=next;return {ok:true,warning:'unavailable'}}}
  function load(){const old=read();if(!old){offline=true;current=fresh();return {ok:true,warning:'unavailable'}}snapshot=old.raw;if(old.value){current=old.value;return {ok:true}}const result=save(fresh());if(result.ok)return result;const latest=read();if(latest&&latest.value){snapshot=latest.raw;current=latest.value;return {ok:true}}offline=true;current=fresh();return {ok:true,warning:'unavailable'}}
  function move(index){const p=replay(mode,current.variant,current.actions);if(p.finished)throw Error('finished');const placed=put(p.board,index,'X'),last=line(placed,config.size,'X')||!placed.includes('.')||config.limit!==null&&p.turns+1>=config.limit;const reply=last?null:computer(placed,mode,config.limit===null?null:config.limit-p.turns-1,random),actions=[...current.actions,{p:index,c:reply}],next=replay(mode,current.variant,actions);return save({...current,actions,games:current.games+Number(next.finished),wins:current.wins+Number(next.result==='win'),draws:current.draws+Number(next.result==='draw')})}
  function restart(){return save(fresh(current.games,current.wins,current.draws))}return {load,move,restart,view:()=>({...current,actions:current.actions.map(a=>({...a}))})};
}
return {configs,lines,line,put,choices,force,minimax,computer,sym,replay,session};

})();
let threeDifficulty='normal',threeRestartGuard=null;
const numberFive=(()=>{
const configs={easy:{max:10,limit:4,moduli:[]},normal:{max:100,limit:7,moduli:[]},hard:{max:100,limit:5,moduli:[4]},oni:{max:200,limit:5,moduli:[3,4]},kiwami:{max:1000,limit:4,moduli:[3,4,7]}};
function progress(mode,answer,guesses){const config=configs[mode];if(!config||!Number.isInteger(answer)||answer<1||answer>config.max||!Array.isArray(guesses)||guesses.length>config.limit)return null;let low=1,high=config.max,finished=false,won=false;for(const guess of guesses){if(finished||!Number.isInteger(guess)||guess<low||guess>high)return null;if(guess===answer){won=true;finished=true}else if(guess<answer)low=guess+1;else high=guess-1;}if(guesses.length===config.limit)finished=true;return {low,high,finished,won}}
function makeSession(store,mode,{random=Math.random}={}){const config=configs[mode];if(!config)throw Error('unknown mode');const key=`kihamda-number-v1-${mode}`;let snapshot=null,current=null,offline=false;
  function fresh(games=0,wins=0){return {version:1,mode,answer:1+Math.floor(random()*config.max),guesses:[],games,wins}}
  function valid(v){if(!v||v.version!==1||v.mode!==mode||!Number.isSafeInteger(v.games)||!Number.isSafeInteger(v.wins)||v.games<0||v.wins<0||v.wins>v.games)return false;const p=progress(mode,v.answer,v.guesses);return !!p&&(!p.finished||v.games>0)&&(!p.won||v.wins>0)}
  function read(){try{const raw=store.getItem(key),value=raw===null?null:JSON.parse(raw);if(value!==null&&!valid(value))return null;return {raw,value}}catch(_){return null}}
  function save(next){if(!valid(next))throw Error('invalid session');if(offline){current=next;return {ok:true,warning:'unavailable'}}const old=read();if(!old){offline=true;current=next;return {ok:true,warning:'unavailable'}}if(old.raw!==snapshot)return {ok:false,reason:'conflict'};try{const raw=JSON.stringify(next);store.setItem(key,raw);snapshot=raw;current=next;return {ok:true}}catch(_){offline=true;current=next;return {ok:true,warning:'unavailable'}}}
  function load(){const old=read();if(!old){offline=true;current=fresh();return {ok:true,warning:'unavailable'}}snapshot=old.raw;if(old.value){current=old.value;return {ok:true}}const result=save(fresh());if(result.ok)return result;const latest=read();if(latest&&latest.value){snapshot=latest.raw;current=latest.value;return {ok:true}}offline=true;current=fresh();return {ok:true,warning:'unavailable'}}
  function guess(value){const next=[...current.guesses,value],p=progress(mode,current.answer,next);if(!p||progress(mode,current.answer,current.guesses).finished)throw Error('invalid guess');return save({...current,guesses:next,games:current.games+Number(p.finished),wins:current.wins+Number(p.won)})}
  function restart(){return save(fresh(current.games,current.wins))}
  return {load,guess,restart,view:()=>({...current,guesses:[...current.guesses]})};
}
return {configs,progress,makeSession};})();
let numberDifficulty='normal',numberRestartGuard=null;
const mirrorFive=(()=>{
function transform(bits,size,{rotate=false,mirror=true}={}){
  let result=0;for(let r=0;r<size;r++)for(let c=0;c<size;c++)if(bits&(1<<(r*size+c))){let y=r,x=c;if(rotate)[y,x]=[c,size-1-r];if(mirror)x=size-1-x;result|=1<<(y*size+x)}return result;
}
function mask(size,mode,index){
  const row=Math.floor(index/size),col=index%size;if(!Number.isInteger(index)||index<0||index>=size*size)throw Error('invalid index');let out=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const hit=mode==='oni'?Math.abs(y-row)+Math.abs(x-col)<=1:mode==='kiwami'?y===row||x===col:y===row&&x===col;if(hit)out|=1<<(y*size+x)}return out;
}
function create(mode,sample){const size=mode==='easy'?2:mode==='kiwami'?4:3;if(!['easy','normal','hard','oni','kiwami'].includes(mode)||!Number.isInteger(sample)||sample<=0||sample>=1<<(size*size))throw Error('invalid puzzle');return {version:1,mode,size,sample,target:transform(sample,size,{rotate:mode==='hard'})};}
function play(puzzle,board,index){return board^mask(puzzle.size,puzzle.mode,index)}
function makeSession(store,mode,{random=Math.random,normalPattern=generateMirrorPattern}={}){
  const key=`kihamda-mirror-v1-${mode}`,size=mode==='easy'?2:mode==='kiwami'?4:3;let snapshot=null,current=null,offline=false;
  function makeSample(){
    if(mode==='normal')return normalPattern(random).reduce((bits,on,i)=>bits|(on?1<<i:0),0);
    if(mode==='hard'||mode==='oni'){
      const pool=[];for(let selection=1;selection<512;selection++){
        let count=0,target=0;for(let i=0;i<9;i++)if(selection&(1<<i)){count++;target^=mode==='oni'?mask(3,mode,i):1<<i}
        if(mode==='hard'?(count<3||count>6):count!==7)continue;
        const sample=mode==='oni'?transform(target,3):target;
        if(sample!==transform(sample,3,{rotate:mode==='hard'}))pool.push(sample);
      }
      return pool[Math.floor(random()*pool.length)];
    }
    const count=mode==='easy'?1+Math.floor(random()*2):11;
    const indexes=Array.from({length:size*size},(_,i)=>i);let bits=0;
    for(let i=0;i<count;i++){const j=i+Math.floor(random()*(indexes.length-i));[indexes[i],indexes[j]]=[indexes[j],indexes[i]];bits^=mode==='oni'||mode==='kiwami'?mask(size,mode,indexes[i]):1<<indexes[i]}
    return mode==='oni'||mode==='kiwami'?transform(bits,size):bits;
  }
  function fresh(wins=0){return {version:1,mode,sample:makeSample(),board:0,moves:0,wins,finished:false}}
  function valid(v){return v&&v.version===1&&v.mode===mode&&Number.isInteger(v.sample)&&v.sample>0&&v.sample<2**(size*size)&&Number.isInteger(v.board)&&v.board>=0&&v.board<2**(size*size)&&Number.isSafeInteger(v.moves)&&v.moves>=0&&Number.isSafeInteger(v.wins)&&v.wins>=0&&typeof v.finished==='boolean'&&v.finished===(v.board===create(mode,v.sample).target)&&(!v.finished||v.wins>0)&&(!v.moves?v.board===0:true)}
  function read(){try{const raw=store.getItem(key),v=raw===null?null:JSON.parse(raw);if(v!==null&&!valid(v))return null;return {raw,v}}catch(_){return null}}
  function save(next){if(!valid(next))throw Error('invalid session');if(offline){current=next;return {ok:true,warning:'unavailable'}}const old=read();if(!old){offline=true;current=next;return {ok:true,warning:'unavailable'}}if(old.raw!==snapshot)return {ok:false,reason:'conflict'};try{const raw=JSON.stringify(next);store.setItem(key,raw);snapshot=raw;current=next;return {ok:true}}catch(_){offline=true;current=next;return {ok:true,warning:'unavailable'}}}
  function load(){const old=read();if(!old){offline=true;current=fresh();return {ok:true,warning:'unavailable'}}snapshot=old.raw;if(old.v){current=old.v;return {ok:true}}const result=save(fresh());if(result.ok)return result;const latest=read();if(latest&&latest.v){snapshot=latest.raw;current=latest.v;return {ok:true}}offline=true;current=fresh();return {ok:true,warning:'unavailable'}}
  function move(index){if(current.finished)throw Error('finished');const board=play(create(mode,current.sample),current.board,index),finished=board===create(mode,current.sample).target;return save({...current,board,moves:current.moves+1,finished,wins:current.wins+Number(finished)})}
  function restart(){return save(fresh(current.wins))}
  return {load,move,restart,view:()=>({...current})};
}
return {transform,mask,create,play,makeSession};

})();
let mirrorDifficulty='normal',mirrorRestartGuard=null;
const seriesFive=(()=>{
// Candidate families for the number-sequence game; not yet connected to the site.
function sequence(mode,params){
  if(mode==='easy'){
    const [start,step]=params,all=Array.from({length:5},(_,i)=>start+i*step);
    return {terms:all.slice(0,4),answer:all[4],hint:`毎回${step}を足す`,explanation:`前の数に${step}を足す。`};
  }
  if(mode==='hard'){
    const [start,step,growth]=params,all=[start];
    for(let i=0;i<5;i++)all.push(all.at(-1)+step+i*growth);
    return {terms:all.slice(0,5),answer:all[5],hint:`最初は${step}、次は${step+growth}を足す`,explanation:`足す数は${step}から${growth}ずつ増える。`};
  }
  if(mode==='oni'){
    const [a,da,b,db]=params,all=Array.from({length:9},(_,i)=>i%2?b+Math.floor(i/2)*db:a+Math.floor(i/2)*da);
    return {terms:all.slice(0,8),answer:all[8],hint:`奇数番目は${da}ずつ増える`,explanation:`奇数番目は${da}ずつ、偶数番目は${db}ずつ増える。`};
  }
  if(mode==='kiwami'){
    const all=[...params];while(all.length<9)all.push((all.at(-2)+all.at(-1))%7);
    return {terms:all.slice(0,8),answer:all[8],hint:'前の2つの和を7で割った余り',explanation:`${all[6]}と${all[7]}の和を7で割った余りは${all[8]}。`};
  }
  throw Error('unknown mode');
}
function extremeCandidates(){
  const all=[];
  for(let a=0;a<7;a++)for(let b=0;b<7;b++)if(a||b){
    const q=sequence('kiwami',[a,b]);all.push({...q,rule:'和'});
  }
  for(let a=0;a<7;a++)for(let d=1;d<7;d++){
    const values=[a];for(let i=0;i<8;i++)values.push((values.at(-1)+d+i)%7);
    all.push({terms:values.slice(0,8),answer:values[8],rule:'増分',explanation:`足す数が${d}から1ずつ増え、7で割った余りを使う。`});
  }
  for(let a=0;a<7;a++)for(let d=1;d<7;d++)for(let e=1;e<7;e++)if(d!==e){
    const values=[a];for(let i=0;i<8;i++)values.push((values.at(-1)+(i%2?e:d))%7);
    all.push({terms:values.slice(0,8),answer:values[8],rule:'交互',explanation:`${d}と${e}を交互に足し、7で割った余りを使う。`});
  }
  const outcomes=new Map();for(const q of all){const key=q.terms.join(',');if(!outcomes.has(key))outcomes.set(key,new Set());outcomes.get(key).add(q.answer)}
  return all.filter(q=>outcomes.get(q.terms.join(',')).size===1).map(q=>({...q,hint:'7で割った余り。和・増える足し数・交互の足し数のいずれか。'}));
}
function candidates(mode){const out=[];
  if(mode==='easy')for(let a=1;a<=5;a++)for(let d=1;d<=3;d++)out.push(sequence(mode,[a,d]));
  if(mode==='hard')for(let a=1;a<=5;a++)for(let d=1;d<=3;d++)for(let k=1;k<=3;k++)out.push(sequence(mode,[a,d,k]));
  if(mode==='oni')for(let a=1;a<=4;a++)for(let d=1;d<=3;d++)for(let b=10;b<=13;b++)for(let e=2;e<=4;e++)out.push(sequence(mode,[a,d,b,e]));
  if(mode==='kiwami')return extremeCandidates();
  return out;
}




function createSeriesSession(store,mode,{random=Math.random,normalQuestions=null}={}){
  const key=`kihamda-series-v1-${mode}`,bank=mode==='normal'?(typeof normalQuestions==='function'?normalQuestions():normalQuestions):candidates(mode);
  if(!Array.isArray(bank)||bank.length<5)throw Error('missing questions');
  let snapshot=null,current=null,offline=false;
  const questionValid=q=>q&&Array.isArray(q.terms)&&q.terms.length>=4&&q.terms.length<=8&&q.terms.every(Number.isSafeInteger)&&Number.isSafeInteger(q.answer)&&typeof q.hint==='string'&&typeof q.explanation==='string';
  function normalValid(q){
    if(!questionValid(q)||q.terms.length!==4||!Array.isArray(q.choices)||q.choices.length!==4||new Set(q.choices).size!==4||!q.choices.every(n=>Number.isSafeInteger(n)&&n>=0)||!q.choices.includes(q.answer))return false;
    const [a,b,c,d]=q.terms;let expected;
    if(q.hint==='同じ数を足す'){const step=b-a;if(step<2||step>6||c-b!==step||d-c!==step)return false;expected=d+step;}
    else if(q.hint==='同じ数をかける'){const factor=b/a;if(![2,3].includes(factor)||c!==b*factor||d!==c*factor)return false;expected=d*factor;}
    else if(q.hint==='2つの数を交互に足す'){const first=b-a,second=c-b;if(first<1||first>3||second<4||second>6||d-c!==first)return false;expected=d+second;}
    else if(q.hint==='連続する数の2乗'){const start=Math.sqrt(a);if(!Number.isInteger(start)||start<1||start>4||b!==(start+1)**2||c!==(start+2)**2||d!==(start+3)**2)return false;expected=(start+4)**2;}
    else if(q.hint==='同じ数を引く'){const step=a-b;if(step<2||step>5||b-c!==step||c-d!==step)return false;expected=d-step;}
    else return false;
    return expected===q.answer;
  }
  const pick=()=>{const pool=[...(mode==='normal'&&typeof normalQuestions==='function'?normalQuestions():bank)],out=[];while(out.length<5){const i=Math.floor(random()*pool.length);out.push(pool.splice(i,1)[0])}return out};
  const fresh=(best=null,bestNoHint=null)=>({version:1,mode,questions:pick(),answers:[],hints:[],awaiting:false,best,bestNoHint});
  function valid(v){
    if(!v||v.version!==1||v.mode!==mode||!Array.isArray(v.questions)||v.questions.length!==5||!v.questions.every(questionValid)||!Array.isArray(v.answers)||v.answers.length>5||!v.answers.every(Number.isSafeInteger)||!Array.isArray(v.hints)||v.hints.length!==v.answers.length+(v.answers.length<5?1:0)||!v.hints.every(x=>typeof x==='boolean')||typeof v.awaiting!=='boolean'||v.awaiting&&!v.answers.length)return false;
    if(![v.best,v.bestNoHint].every(x=>x===null||Number.isInteger(x)&&x>=0&&x<=5))return false;
    if(mode==='normal'){if(!v.questions.every(normalValid))return false;}
    else{const possible=new Set(bank.map(q=>JSON.stringify(q)));if(!v.questions.every(q=>possible.has(JSON.stringify(q))))return false;}
    return true;
  }
  function initial(best=null,bestNoHint=null){return {...fresh(best,bestNoHint),hints:[false]}}
  function read(){try{const raw=store.getItem(key),v=raw===null?null:JSON.parse(raw);if(v!==null&&!valid(v))return null;return {raw,v}}catch(_){return null}}
  function save(next){if(!valid(next))throw Error('invalid session');if(offline){current=next;return {ok:true,warning:'unavailable'}}const prev=read();if(!prev){offline=true;current=next;return {ok:true,warning:'unavailable'}}if(prev.raw!==snapshot)return {ok:false,reason:'conflict'};try{const raw=JSON.stringify(next);store.setItem(key,raw);snapshot=raw;current=next;return {ok:true}}catch(_){offline=true;current=next;return {ok:true,warning:'unavailable'}}}
  function load(){const old=read();if(!old){offline=true;current=initial();return {ok:true,warning:'unavailable'}}snapshot=old.raw;if(old.v){current=old.v;return {ok:true}}return save(initial())}
  function hint(){if(current.answers.length===5||current.awaiting)throw Error('finished or awaiting');const hints=[...current.hints];hints[hints.length-1]=true;return save({...current,hints})}
  function answer(value){const index=current.answers.length;if(index===5||current.awaiting||!Number.isSafeInteger(value))throw Error('invalid answer');const answers=[...current.answers,value],hints=[...current.hints];let {best,bestNoHint}=current;if(answers.length===5){const score=answers.reduce((sum,a,i)=>sum+Number(a===current.questions[i].answer),0);best=Math.max(best??0,score);if(!hints.some(Boolean))bestNoHint=Math.max(bestNoHint??0,score)}else hints.push(false);return save({...current,answers,hints,awaiting:true,best,bestNoHint})}
  function advance(){if(!current.awaiting)throw Error('not awaiting');return save({...current,awaiting:false})}
  function restart(){return save(initial(current.best,current.bestNoHint))}
  return {key,load,hint,answer,advance,restart,view:()=>structuredClone(current)};
}


return {createSeriesSession};})();
let seriesDifficulty='normal',seriesRestartGuard=null;
const shiftFive=(()=>{
const candidates={"hard":[{"start":"248951763","route":[["row",2],["column",2],["column",2],["row",0],["row",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"926853147","route":[["column",0],["row",2],["column",2],["row",2],["row",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"246358791","route":[["row",2],["column",2],["row",0],["column",0],["row",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"912358674","route":[["column",0],["row",0],["row",0],["column",2],["row",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"917852436","route":[["column",2],["column",2],["column",0],["row",2],["row",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"174952836","route":[["row",0],["column",2],["column",2],["row",2],["row",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"713452986","route":[["column",2],["column",2],["column",0],["column",0],["row",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"913754826","route":[["column",2],["row",2],["column",2],["column",0],["row",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"134957826","route":[["row",0],["column",2],["row",2],["column",2],["row",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"413957268","route":[["row",2],["column",2],["row",2],["column",2],["row",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"296358714","route":[["row",2],["column",2],["row",0],["row",0],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"329856147","route":[["column",0],["row",2],["row",2],["row",0],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"163754982","route":[["row",0],["column",2],["column",0],["row",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"914352867","route":[["row",2],["column",2],["column",2],["row",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"918357246","route":[["column",2],["row",2],["row",2],["column",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"189354726","route":[["row",0],["column",2],["row",2],["column",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"891352476","route":[["row",0],["row",0],["column",2],["column",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"189352764","route":[["row",2],["row",0],["column",2],["column",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"918352647","route":[["row",2],["row",2],["column",2],["column",2],["column",0],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"341658972","route":[["column",0],["column",0],["row",0],["row",0],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"689352174","route":[["row",0],["column",2],["column",0],["row",0],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"968352741","route":[["row",2],["column",2],["column",0],["row",0],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"681952743","route":[["row",2],["row",0],["column",2],["row",0],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"981352674","route":[["column",0],["row",0],["column",2],["row",0],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"968752143","route":[["column",0],["row",2],["column",2],["row",0],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"184957236","route":[["row",0],["column",2],["row",2],["row",2],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"189753426","route":[["row",0],["column",2],["column",0],["row",2],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"184953267","route":[["row",2],["row",0],["column",2],["row",2],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"984753126","route":[["column",0],["row",0],["column",2],["row",2],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"984752163","route":[["column",0],["row",2],["row",0],["column",2],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"189752463","route":[["row",0],["column",0],["row",2],["column",2],["column",2],["column",0],["row",2],["row",2],["row",0],["row",0]]},{"start":"431258697","route":[["column",0],["row",2],["row",2],["row",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"143958672","route":[["row",0],["row",0],["column",0],["row",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"318952674","route":[["column",2],["row",0],["column",0],["row",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"931658724","route":[["row",2],["column",0],["column",0],["row",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"384952671","route":[["row",0],["column",2],["column",0],["row",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"634258197","route":[["row",0],["column",0],["row",2],["row",2],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"689453721","route":[["column",2],["row",0],["column",2],["row",2],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"638951724","route":[["column",2],["row",2],["row",0],["column",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"934158726","route":[["row",2],["column",0],["row",0],["column",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"638952741","route":[["row",2],["column",2],["row",0],["column",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"963758214","route":[["row",2],["column",0],["row",2],["column",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"963158247","route":[["row",2],["row",2],["column",0],["column",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"984152673","route":[["column",0],["row",0],["column",2],["column",0],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"481752639","route":[["column",0],["row",2],["row",0],["column",2],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"814952673","route":[["row",0],["column",0],["row",0],["column",2],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"481952736","route":[["row",2],["column",0],["row",0],["column",2],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"981652473","route":[["column",0],["column",0],["row",0],["column",2],["row",0],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"416258739","route":[["row",2],["row",2],["column",0],["row",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"184257396","route":[["row",0],["column",2],["column",0],["row",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"418257963","route":[["row",2],["column",2],["column",0],["row",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"483257196","route":[["column",0],["row",0],["column",2],["row",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"187456293","route":[["column",2],["row",0],["column",2],["row",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"647358129","route":[["row",0],["column",0],["row",0],["column",0],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"671358429","route":[["row",0],["row",0],["column",0],["column",0],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"718354296","route":[["column",2],["row",2],["column",0],["column",0],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"187359426","route":[["row",0],["column",2],["column",0],["column",0],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"184759263","route":[["row",2],["row",0],["column",2],["column",0],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"784359126","route":[["column",0],["row",0],["column",2],["column",0],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"839456721","route":[["column",2],["row",0],["row",0],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"483259167","route":[["column",0],["row",2],["row",0],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"189457263","route":[["column",2],["row",2],["row",0],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"834759126","route":[["row",0],["column",0],["row",0],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"783159426","route":[["column",0],["column",0],["row",0],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"489756123","route":[["column",2],["column",0],["row",0],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"184259367","route":[["row",0],["column",0],["row",2],["column",2],["row",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"931852476","route":[["column",0],["column",0],["row",0],["row",0],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"483652197","route":[["column",0],["row",2],["row",2],["row",0],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"783152469","route":[["column",0],["column",0],["row",2],["row",0],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"184652397","route":[["row",0],["column",0],["row",2],["row",2],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"184752693","route":[["row",2],["row",0],["column",0],["row",2],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"784352169","route":[["column",0],["row",0],["column",0],["row",2],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"718652493","route":[["column",0],["row",2],["column",0],["row",2],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"187352469","route":[["row",0],["column",0],["column",0],["row",2],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"718352694","route":[["row",2],["column",0],["column",0],["row",2],["column",2],["column",2],["row",2],["row",2],["row",0],["row",0]]},{"start":"419256873","route":[["row",0],["column",0],["column",0],["row",2],["row",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"862953471","route":[["column",0],["row",0],["column",2],["row",2],["row",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"846352719","route":[["row",2],["column",2],["row",2],["column",0],["row",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"948756231","route":[["column",0],["row",2],["row",0],["column",0],["row",2],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"489156273","route":[["row",0],["column",0],["row",0],["column",0],["row",2],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"243958176","route":[["column",2],["column",2],["row",0],["column",0],["row",2],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"246153879","route":[["column",2],["row",0],["column",0],["column",0],["row",2],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"247358961","route":[["row",2],["column",2],["column",2],["row",0],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"924856713","route":[["row",2],["column",0],["column",0],["row",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"682351974","route":[["row",0],["row",0],["column",2],["row",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"682357941","route":[["row",2],["row",0],["row",0],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"687354192","route":[["column",2],["row",0],["row",0],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"672354198","route":[["row",0],["column",2],["row",0],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"327951846","route":[["column",2],["column",0],["row",2],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"278351946","route":[["row",0],["column",2],["row",2],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"782354196","route":[["row",0],["row",0],["column",2],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"278354961","route":[["row",2],["row",0],["column",2],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"327954861","route":[["column",0],["row",2],["column",2],["column",2],["column",0],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"618357942","route":[["row",2],["row",0],["column",0],["row",0],["column",2],["row",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"287456139","route":[["row",0],["column",0],["row",0],["column",0],["row",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"198752436","route":[["row",0],["column",2],["column",2],["column",0],["row",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"941852736","route":[["row",0],["row",0],["column",2],["column",2],["row",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"894752136","route":[["column",0],["row",0],["column",2],["column",2],["row",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"819456273","route":[["row",0],["column",0],["row",0],["row",0],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"286953714","route":[["row",2],["column",2],["row",0],["row",0],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"928356147","route":[["column",0],["row",2],["row",2],["row",0],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"928756341","route":[["row",2],["column",0],["row",2],["row",0],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"892456173","route":[["row",0],["row",0],["column",0],["row",0],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"968453721","route":[["row",2],["column",0],["row",0],["column",2],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"813957246","route":[["column",2],["row",2],["row",2],["column",2],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"138952764","route":[["row",2],["row",0],["column",2],["column",2],["column",0],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"681753429","route":[["row",0],["row",0],["column",0],["row",2],["column",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"768453129","route":[["column",0],["row",0],["column",0],["row",2],["column",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"138759426","route":[["row",0],["column",2],["column",0],["row",2],["column",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"139856724","route":[["column",2],["row",0],["column",2],["row",2],["column",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"813259467","route":[["column",0],["row",2],["column",2],["row",2],["column",2],["row",2],["column",0],["row",2],["row",0],["row",0]]},{"start":"286354719","route":[["row",2],["column",2],["row",2],["row",0],["row",0],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"286357149","route":[["row",2],["row",2],["column",2],["row",0],["row",0],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"287354916","route":[["column",2],["row",2],["column",2],["row",0],["row",0],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"287351964","route":[["row",2],["column",2],["column",2],["row",0],["row",0],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"326954781","route":[["row",2],["column",2],["column",0],["row",2],["row",0],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"612354978","route":[["row",0],["row",0],["column",2],["row",2],["row",0],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"916854723","route":[["row",2],["column",2],["column",0],["column",0],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"914852376","route":[["column",2],["column",2],["column",0],["column",0],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"631954872","route":[["row",0],["row",0],["column",2],["column",0],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"963854172","route":[["column",0],["row",0],["column",2],["column",0],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"164952873","route":[["column",2],["row",0],["column",2],["column",0],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"681354729","route":[["row",2],["row",0],["row",0],["column",2],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"381954672","route":[["column",0],["row",0],["row",0],["column",2],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"684352971","route":[["column",2],["row",0],["row",0],["column",2],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"641352978","route":[["row",0],["column",2],["row",0],["column",2],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"481352976","route":[["row",0],["row",0],["column",2],["column",2],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]},{"start":"148352769","route":[["row",2],["row",0],["column",2],["column",2],["row",2],["column",0],["column",0],["row",2],["row",0],["row",0]]}],"oni":[{"start":"312645978","route":[["column",2],["column",1],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"943672815","route":[["column",1],["column",1],["row",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"175348692","route":[["column",2],["column",2],["row",0],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"628915347","route":[["column",0],["column",0],["row",0],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"738912645","route":[["column",0],["column",0],["row",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"935618742","route":[["column",2],["column",2],["row",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"692718453","route":[["column",2],["row",2],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"768312945","route":[["column",0],["row",0],["row",0],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"649827315","route":[["row",1],["column",1],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"642785319","route":[["column",2],["column",1],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"615749382","route":[["column",2],["column",2],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"825719346","route":[["column",2],["row",0],["column",2],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"612795483","route":[["column",1],["row",2],["column",2],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"685197342","route":[["row",1],["column",2],["column",2],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"312648579","route":[["column",2],["row",2],["row",2],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"693782415","route":[["column",0],["row",0],["column",1],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"342687159","route":[["column",2],["row",2],["column",1],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"345689712","route":[["column",2],["column",2],["column",1],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"312675984","route":[["column",1],["row",2],["row",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"671942385","route":[["column",0],["column",0],["row",0],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"981372645","route":[["column",1],["column",1],["row",0],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"347982156","route":[["column",0],["row",2],["column",1],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"984312675","route":[["column",1],["row",0],["row",0],["column",1],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"745893612","route":[["row",1],["column",2],["column",2],["column",1],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"312945768","route":[["column",0],["row",2],["row",2],["column",2],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"147389652","route":[["column",1],["row",0],["column",2],["column",2],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"315849726","route":[["column",0],["row",2],["column",2],["column",2],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"248375619","route":[["column",1],["column",1],["row",0],["row",0],["column",2],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"279318645","route":[["column",2],["column",2],["row",0],["row",0],["column",2],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"815379426","route":[["column",1],["row",2],["column",2],["row",0],["column",2],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"579312648","route":[["column",2],["row",0],["row",0],["column",2],["column",2],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",1],["row",0],["row",0]]},{"start":"185962374","route":[["row",0],["column",1],["column",0],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"518962743","route":[["row",2],["column",1],["column",0],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"568972314","route":[["column",1],["column",1],["column",0],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512964378","route":[["column",2],["column",1],["column",0],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"574918362","route":[["column",2],["column",2],["column",0],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"362574918","route":[["column",2],["column",1],["column",1],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"314568972","route":[["column",2],["column",2],["column",1],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"743518962","route":[["row",0],["column",2],["column",2],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"374518629","route":[["row",2],["column",2],["column",2],["column",0],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"629374518","route":[["row",0],["column",2],["column",1],["column",1],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"962374185","route":[["row",2],["column",2],["column",1],["column",1],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"964378512","route":[["column",2],["column",2],["column",1],["column",1],["row",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"572819643","route":[["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"563872914","route":[["column",1],["column",1],["column",0],["row",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"342598617","route":[["column",2],["column",1],["column",1],["row",2],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"983517642","route":[["row",0],["column",2],["column",2],["row",2],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"965872314","route":[["column",1],["column",1],["row",0],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"527168943","route":[["row",2],["column",1],["row",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"165892374","route":[["column",1],["row",0],["column",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"527698314","route":[["column",1],["row",1],["column",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"675892314","route":[["row",0],["column",1],["column",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"567928314","route":[["row",1],["column",1],["column",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"562894317","route":[["column",2],["column",1],["column",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"514867392","route":[["column",2],["column",2],["column",1],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"924817365","route":[["column",2],["row",0],["column",2],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512874693","route":[["column",1],["row",2],["column",2],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"945817362","route":[["row",0],["column",2],["column",2],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"594178362","route":[["row",1],["column",2],["column",2],["column",0],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512968347","route":[["column",2],["column",0],["row",2],["column",1],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"573892614","route":[["column",0],["row",0],["column",1],["column",1],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"362598147","route":[["column",2],["row",2],["column",1],["column",1],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"364597812","route":[["column",2],["column",2],["column",1],["column",1],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"314578692","route":[["column",2],["column",1],["row",2],["column",2],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"543817962","route":[["column",0],["row",0],["column",2],["column",2],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"194875362","route":[["column",0],["row",1],["column",2],["column",2],["column",0],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"368792145","route":[["column",0],["row",2],["column",1],["row",0],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"164398572","route":[["column",2],["column",2],["column",1],["row",0],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"179862345","route":[["row",0],["column",0],["column",0],["row",2],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"315967842","route":[["column",2],["column",2],["column",0],["row",2],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"674398512","route":[["column",2],["column",2],["row",0],["column",1],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"863924175","route":[["row",2],["column",2],["row",1],["column",1],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"624397518","route":[["column",2],["row",0],["column",2],["column",1],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"863947512","route":[["column",2],["row",1],["column",2],["column",1],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"648397512","route":[["row",0],["column",2],["column",2],["column",1],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"864973512","route":[["row",1],["column",2],["column",2],["column",1],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"362974815","route":[["column",1],["column",0],["row",2],["column",2],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"168397542","route":[["column",1],["row",0],["column",2],["column",2],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"314967825","route":[["column",0],["row",2],["column",2],["column",2],["column",1],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"524917368","route":[["column",2],["column",0],["column",0],["row",0],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"914387625","route":[["column",1],["row",2],["column",2],["row",0],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"612874395","route":[["column",1],["column",0],["column",0],["row",2],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"728394615","route":[["row",0],["column",1],["column",1],["row",2],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"548917362","route":[["column",0],["column",0],["row",0],["column",2],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"194573628","route":[["row",2],["column",0],["row",1],["column",2],["column",2],["row",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"532719648","route":[["column",2],["row",2],["column",0],["row",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"543792618","route":[["column",1],["column",1],["row",2],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512748693","route":[["column",2],["column",1],["row",2],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"925718643","route":[["row",0],["column",2],["row",2],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"613827594","route":[["column",0],["row",1],["column",1],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"563927814","route":[["row",1],["column",1],["column",1],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"563792148","route":[["row",2],["column",1],["column",1],["column",0],["row",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"519872364","route":[["column",0],["row",2],["column",1],["row",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"316579482","route":[["column",2],["column",2],["column",1],["row",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"342875619","route":[["row",1],["column",2],["column",1],["column",1],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"873145629","route":[["column",1],["row",1],["row",0],["column",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"382175964","route":[["row",2],["row",2],["row",1],["column",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"385179426","route":[["row",2],["column",2],["row",1],["column",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"873519426","route":[["row",2],["row",0],["column",2],["column",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"879512643","route":[["column",2],["row",0],["column",2],["column",2],["row",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"168792354","route":[["column",1],["row",0],["column",1],["row",0],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"865927314","route":[["row",1],["column",1],["column",1],["row",0],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"961782354","route":[["column",1],["row",0],["row",0],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"195276384","route":[["row",1],["row",1],["row",0],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"619827543","route":[["column",0],["row",2],["row",1],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512768439","route":[["column",2],["row",2],["row",2],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"569278314","route":[["row",1],["row",1],["column",1],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"564789312","route":[["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"584971362","route":[["row",1],["row",1],["column",2],["column",2],["column",0],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"362578419","route":[["column",2],["column",1],["row",2],["row",2],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"569872413","route":[["column",1],["row",2],["column",0],["row",2],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512678349","route":[["row",1],["column",2],["column",0],["row",2],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"612875349","route":[["column",0],["row",1],["column",2],["row",2],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"315679842","route":[["column",2],["row",1],["column",2],["row",2],["column",1],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"512974386","route":[["column",1],["column",0],["row",2],["row",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"342985617","route":[["column",1],["row",1],["column",1],["row",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"315947682","route":[["column",2],["row",1],["column",1],["row",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"314975682","route":[["row",1],["column",2],["column",1],["row",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"584917326","route":[["column",0],["row",2],["column",2],["row",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"538719462","route":[["column",0],["row",0],["row",0],["column",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"843951762","route":[["row",1],["row",1],["row",0],["column",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"385197624","route":[["column",2],["row",2],["row",1],["column",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"314579286","route":[["column",1],["row",2],["row",2],["column",2],["column",2],["column",0],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"361782945","route":[["column",0],["row",2],["column",1],["row",0],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"673982145","route":[["row",0],["column",0],["row",2],["column",1],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"362985147","route":[["column",2],["column",0],["row",2],["column",1],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"165387942","route":[["column",2],["column",2],["row",2],["column",1],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]},{"start":"142893567","route":[["column",1],["row",1],["column",2],["column",1],["row",0],["column",1],["column",2],["column",2],["column",1],["column",1],["column",0],["column",0],["row",1],["row",0],["row",0]]}],"kiwami":[{"start":"125764389","route":[["row",0],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"623584719","route":[["row",0],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"143569782","route":[["row",0],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"327486195","route":[["row",2],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"875316429","route":[["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"587163429","route":[["row",1],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"762138459","route":[["row",1],["column",1],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"827396154","route":[["row",0],["column",1],["row",2],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"782396541","route":[["row",2],["column",1],["row",2],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"673459182","route":[["row",0],["column",0],["row",0],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"367594182","route":[["row",1],["column",0],["row",0],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"691352487","route":[["row",0],["column",2],["row",0],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"165493782","route":[["row",0],["column",0],["row",1],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"516934782","route":[["row",1],["column",0],["row",1],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"516493827","route":[["row",2],["column",0],["row",1],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"796835412","route":[["row",1],["column",1],["row",1],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"796583124","route":[["row",2],["column",1],["row",1],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"713592864","route":[["row",2],["column",2],["row",1],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"163859724","route":[["row",0],["column",0],["row",2],["column",2],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"657483219","route":[["row",0],["column",1],["row",0],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"137469285","route":[["row",0],["column",2],["row",0],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"713694285","route":[["row",1],["column",2],["row",0],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"713469852","route":[["row",2],["column",2],["row",0],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"716234589","route":[["row",0],["column",0],["row",1],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"671342589","route":[["row",1],["column",0],["row",1],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"745639281","route":[["row",0],["column",2],["row",1],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"714863592","route":[["row",0],["column",0],["row",2],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"615493872","route":[["row",0],["column",1],["row",2],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"561934872","route":[["row",1],["column",1],["row",2],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"573624891","route":[["row",1],["column",2],["row",2],["column",0],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"512834679","route":[["row",1],["column",0],["row",0],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"826573419","route":[["row",0],["column",1],["row",0],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"682735419","route":[["row",1],["column",1],["row",0],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"136589472","route":[["row",0],["column",2],["row",0],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"861354279","route":[["row",1],["column",0],["row",1],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"861435792","route":[["row",2],["column",0],["row",1],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"312875469","route":[["row",0],["column",1],["row",1],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"231758469","route":[["row",1],["column",1],["row",1],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"231875694","route":[["row",2],["column",1],["row",1],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"561837294","route":[["row",1],["column",0],["row",2],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"281935764","route":[["row",1],["column",1],["row",2],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"281593647","route":[["row",2],["column",1],["row",2],["column",1],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"739615482","route":[["row",1],["column",2],["row",0],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"293685714","route":[["row",2],["column",1],["row",1],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"752691483","route":[["row",0],["column",2],["row",1],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"275691834","route":[["row",2],["column",2],["row",1],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"735869214","route":[["row",0],["column",0],["row",2],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"632519874","route":[["row",0],["column",1],["row",2],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"263195874","route":[["row",1],["column",1],["row",2],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"263519748","route":[["row",2],["column",1],["row",2],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"279645813","route":[["row",1],["column",2],["row",2],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"279564138","route":[["row",2],["column",2],["row",2],["column",2],["row",1],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"138256794","route":[["row",0],["column",0],["row",0],["column",0],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"813562794","route":[["row",1],["column",0],["row",0],["column",0],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"813256947","route":[["row",2],["column",0],["row",0],["column",0],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"871569342","route":[["row",1],["column",0],["row",2],["column",0],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"513846972","route":[["row",0],["column",1],["row",2],["column",0],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"351846729","route":[["row",2],["column",1],["row",2],["column",0],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"312896745","route":[["row",2],["column",0],["row",0],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"592376148","route":[["row",2],["column",1],["row",0],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"516943872","route":[["row",1],["column",2],["row",0],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"519863274","route":[["row",0],["column",0],["row",1],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"951863742","route":[["row",2],["column",0],["row",1],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"261739854","route":[["row",1],["column",1],["row",1],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"513796248","route":[["row",0],["column",0],["row",2],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"351967248","route":[["row",1],["column",0],["row",2],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"351796482","route":[["row",2],["column",0],["row",2],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"912346758","route":[["row",0],["column",1],["row",2],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"291463758","route":[["row",1],["column",1],["row",2],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"291346587","route":[["row",2],["column",1],["row",2],["column",1],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"362548791","route":[["row",1],["column",0],["row",0],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"362854917","route":[["row",2],["column",0],["row",0],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"764513892","route":[["row",1],["column",2],["row",0],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"732541896","route":[["row",0],["column",2],["row",1],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"273415896","route":[["row",1],["column",2],["row",1],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"273541968","route":[["row",2],["column",2],["row",1],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"256314789","route":[["row",2],["column",1],["row",2],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"274583916","route":[["row",1],["column",2],["row",2],["column",2],["row",2],["column",0],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"423586179","route":[["row",0],["column",0],["row",0],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"821376549","route":[["row",0],["column",1],["row",0],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"182763549","route":[["row",1],["column",1],["row",0],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"148563279","route":[["row",0],["column",0],["row",1],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"213698574","route":[["row",1],["column",2],["row",1],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"213869745","route":[["row",2],["column",2],["row",1],["column",0],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"452376819","route":[["row",0],["column",0],["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"245763819","route":[["row",1],["column",0],["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"758216349","route":[["row",0],["column",1],["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"875162349","route":[["row",1],["column",1],["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"875216493","route":[["row",2],["column",1],["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"846792315","route":[["row",1],["column",2],["row",0],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"564127389","route":[["row",1],["column",1],["row",1],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"564712893","route":[["row",2],["column",1],["row",1],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"825769314","route":[["row",0],["column",2],["row",1],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"582697314","route":[["row",1],["column",2],["row",1],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"582769143","route":[["row",2],["column",2],["row",1],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"842176593","route":[["row",0],["column",0],["row",2],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"284761593","route":[["row",1],["column",0],["row",2],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"284176935","route":[["row",2],["column",0],["row",2],["column",1],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"185792364","route":[["row",1],["column",1],["row",0],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"185279643","route":[["row",2],["column",1],["row",0],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"169842375","route":[["row",1],["column",2],["row",0],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"169284753","route":[["row",2],["column",2],["row",0],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"816923574","route":[["row",1],["column",0],["row",1],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"965872314","route":[["row",0],["column",1],["row",1],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"596728314","route":[["row",1],["column",1],["row",1],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"596872143","route":[["row",2],["column",1],["row",1],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"865249713","route":[["row",0],["column",1],["row",2],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"586249137","route":[["row",2],["column",1],["row",2],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"195283746","route":[["row",0],["column",2],["row",2],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"519832746","route":[["row",1],["column",2],["row",2],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"519283467","route":[["row",2],["column",2],["row",2],["column",2],["row",0],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"183462579","route":[["row",0],["column",0],["row",0],["column",0],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"318624579","route":[["row",1],["column",0],["row",0],["column",0],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"512693478","route":[["row",1],["column",2],["row",0],["column",0],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"516423879","route":[["row",0],["column",0],["row",1],["column",0],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"821673594","route":[["row",2],["column",1],["row",1],["column",0],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"761283459","route":[["row",1],["column",0],["row",1],["column",1],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"214758369","route":[["row",0],["column",1],["row",1],["column",1],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"421758693","route":[["row",2],["column",1],["row",1],["column",1],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"468297351","route":[["row",1],["column",2],["row",1],["column",1],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"584691372","route":[["row",0],["column",2],["row",1],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"458916372","route":[["row",1],["column",2],["row",1],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"458691723","route":[["row",2],["column",2],["row",1],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"462819537","route":[["row",2],["column",1],["row",2],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"594863712","route":[["row",0],["column",2],["row",2],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"459638712","route":[["row",1],["column",2],["row",2],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"459863127","route":[["row",2],["column",2],["row",2],["column",2],["row",1],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]},{"start":"127486593","route":[["row",0],["column",0],["row",0],["column",0],["row",2],["column",1],["row",0],["column",0],["row",0],["column",0],["row",0],["column",0]]}]};
const configurations={
 easy:{size:2,start:'2134',cap:null},normal:{size:3,start:'231564789',cap:null},hard:{size:3,start:'389652147',cap:null,centerFixed:true},oni:{size:3,start:'564978312',cap:17,checkpoint:'789'},kiwami:{size:3,start:'231564789',cap:13,alternating:true}
};
function create(mode,{index=null,normalStart=null}={}){const p=configurations[mode];if(!p)throw Error('unknown mode');const sample=index===null?null:mode==='easy'?{start:['2134','1243','3214','1432'][index%4]}:candidates[mode]?.[index%candidates[mode].length];return {version:1,mode,...p,...(sample?{start:sample.start}:{}),...(mode==='normal'&&normalStart!==null?{start:normalStart}:{})}}
function daily(mode,date){const ms=Date.parse(date+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date||!candidates[mode])throw Error('invalid daily puzzle');let h=2166136261;for(const c of `shift-v1:${mode}:${date}`){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}const parity=((Math.floor(ms/86400000)%2)+2)%2;return create(mode,{index:((h>>>0)%64)*2+parity})}
function validPuzzle(p){if(!p||!configurations[p.mode]||p.version!==1)return false;const base=configurations[p.mode];if(p.mode!=='normal')return false;if(p.size!==3||p.cap!==null||typeof p.start!=='string'||!/^([1-9]){9}$/.test(p.start)||new Set(p.start).size!==9||p.start==='123456789')return false;let inversions=0;for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)if(p.start[i]>p.start[j])inversions++;return inversions%2===0&&Object.keys(p).sort().join(',')==='cap,mode,size,start,version'}
function initial(p){return {board:p.start,phase:0,moves:[],finished:false}}
function goal(size){return Array.from({length:size*size},(_,i)=>String(i+1)).join('')}
function shift(board,size,axis,index){const x=[...board];if(axis==='row'){const i=index*size,tail=x[i+size-1];for(let j=size-1;j>0;j--)x[i+j]=x[i+j-1];x[i]=tail}else{const tail=x[(size-1)*size+index];for(let j=size-1;j>0;j--)x[j*size+index]=x[(j-1)*size+index];x[index]=tail}return x.join('')}
function play(p,s,axis,index){if(s.finished||!['row','column'].includes(axis)||!Number.isInteger(index)||index<0||index>=p.size)throw Error('invalid move');if(p.centerFixed&&index===1)throw Error('center fixed');if(p.alternating&&s.moves.length&&s.moves.at(-1).axis===axis)throw Error('alternate axes');if(p.cap!==null&&s.moves.length>=p.cap)throw Error('out of moves');const board=shift(s.board,p.size,axis,index),phase=p.checkpoint&&(s.phase||board.startsWith(p.checkpoint))?1:0,finished=board===goal(p.size)&&(!p.checkpoint||phase===1);return {board,phase,moves:[...s.moves,{axis,index}],finished}}
function undo(p,s){if(!s.moves.length)return s;return s.moves.slice(0,-1).reduce((state,m)=>play(p,state,m.axis,m.index),initial(p))}
function valid(p,s){if(!s||!Array.isArray(s.moves)||typeof s.board!=='string'||typeof s.finished!=='boolean')return false;let actual=initial(p);try{for(const m of s.moves)actual=play(p,actual,m.axis,m.index)}catch(_){return false}return actual.board===s.board&&actual.phase===s.phase&&actual.finished===s.finished}


function wrapDaily(store,mode,date){const key=`kihamda-shift-v1-${mode}-daily`,previous=key+'-previous';function records(){const found=new Map();for(const name of [key,previous]){const raw=store.getItem(name);if(raw===null)continue;const value=JSON.parse(raw);if(typeof value?.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.date))throw Error('invalid daily storage');found.set(value.date,raw)}return found}return {key,store:{getItem(){return records().get(date)??null},setItem(_,raw){const found=records();found.set(date,raw);const days=[...found.keys()].sort().reverse().slice(0,2);if(!days.includes(date))throw Error('older day');if(days[1])store.setItem(previous,found.get(days[1]));else store.removeItem(previous);store.setItem(key,found.get(days[0]))}}}}
function makeSession(store,mode,{date=null,index=null,normalStart=null,normalGenerator=null}={}){const puzzle=date?daily(mode,date):create(mode,{index,normalStart}),initialKey=`kihamda-shift-v1-${mode}`;let key=initialKey;if(date){const wrapper=wrapDaily(store,mode,date);store=wrapper.store;key=wrapper.key}const allowed=date?[puzzle]:[create(mode),...(['hard','oni','kiwami'].includes(mode)?Array.from({length:128},(_,index)=>create(mode,{index})):mode==='easy'?Array.from({length:4},(_,index)=>create(mode,{index})):[])];let snapshot=null,current=null,offline=false;
function isValid(value){return !!value&&value.version===1&&value.mode===mode&&value.date===date&&(mode==='normal'?validPuzzle(value.puzzle):allowed.some(p=>JSON.stringify(p)===JSON.stringify(value.puzzle)))&&Number.isSafeInteger(value.wins)&&value.wins>=0&&typeof value.scored==='boolean'&&valid(value.puzzle,value.state)&&(!value.state.finished||value.scored&&value.wins>0)}
function read(){try{const raw=store.getItem(key),value=raw===null?null:JSON.parse(raw);if(value!==null&&!isValid(value))return null;return {raw,value}}catch(_){return null}}
function save(next){if(!isValid(next))throw Error('invalid session');if(offline){current=next;return {ok:true,warning:'unavailable'}}const old=read();if(!old){offline=true;current=next;return {ok:true,warning:'unavailable'}}if(old.raw!==snapshot)return {ok:false,reason:'conflict'};try{const raw=JSON.stringify(next);store.setItem(key,raw);snapshot=raw;current=next;return {ok:true}}catch(_){offline=true;current=next;return {ok:true,warning:'unavailable'}}}
function load(){const old=read();if(!old){offline=true;current={version:1,mode,date,puzzle,wins:0,scored:false,state:initial(puzzle)};return {ok:true,warning:'unavailable'}}snapshot=old.raw;if(old.value){current=old.value;return {ok:true}}return save({version:1,mode,date,puzzle,wins:0,scored:false,state:initial(puzzle)})}
function move(axis,index){const state=play(current.puzzle,current.state,axis,index);return save({...current,state,scored:current.scored||state.finished,wins:current.wins+(state.finished&&!current.scored?1:0)})}
function back(){return save({...current,state:undo(current.puzzle,current.state)})}
function restart(){let puzzle=current.puzzle;if(mode==='normal'&&normalGenerator){puzzle=create(mode,{normalStart:normalGenerator()})}else if(!date&&allowed.length>1){const first=Math.floor(Math.random()*allowed.length);for(let i=0;i<allowed.length;i++){const candidate=allowed[(first+i)%allowed.length];if(JSON.stringify(candidate)!==JSON.stringify(current.puzzle)){puzzle=candidate;break}}}return save({...current,puzzle,scored:false,state:initial(puzzle)})}
return {key,load,move,back,restart,view:()=>structuredClone(current)}
}

return {makeSession};
})();
let shiftDifficulty='normal',shiftRestartGuard=null;
let swapDifficulty='normal',swapRestartGuard=null;
const makeBalanceSession=(()=>{
// Versioned comparison puzzles and difficulty-specific progress.
const configs={easy:{size:3,limit:null},normal:{size:4,limit:null},hard:{size:4,limit:5},oni:{size:5,limit:8},kiwami:{size:4,limit:11}};
function permutation(size,random){const values=Array.from({length:size},(_,i)=>i);for(let i=size-1;i>0;i--){const j=Math.floor(random()*(i+1));[values[i],values[j]]=[values[j],values[i]]}return values}
function makePuzzle(mode,random=Math.random){const config=configs[mode];if(!config)throw Error('unknown difficulty');return {version:1,mode,order:permutation(config.size,random),lieAt:mode==='kiwami'?Math.floor(random()*12):0}}
function dailyPuzzle(date,mode){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!configs[mode])throw Error('invalid puzzle');let seed=2166136261;for(const char of `balance-v1:${date}:${mode}`){seed^=char.charCodeAt(0);seed=Math.imul(seed,16777619)}const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};return makePuzzle(mode,random)}
function compare(puzzle,history,a,b){const config=configs[puzzle.mode];if(!config||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=config.size||b>=config.size||a===b)throw Error('invalid comparison');if(config.limit!==null&&history.length>=config.limit)throw Error('no comparisons remaining');let lighter=puzzle.order.indexOf(a)<puzzle.order.indexOf(b)?a:b;if(puzzle.lieAt===history.length+1)lighter=lighter===a?b:a;return {a,b,lighter}}
function hasAdjacentEvidence(state){return state.answer.slice(1).every((b,i)=>{const a=state.answer[i];return state.history.some(x=>x.a===a&&x.b===b||x.a===b&&x.b===a)})}
function validate(puzzle,state){const config=configs[puzzle?.mode];if(!config||puzzle.version!==1||!Array.isArray(puzzle.order)||puzzle.order.length!==config.size||new Set(puzzle.order).size!==config.size||puzzle.order.some(x=>!Number.isInteger(x)||x<0||x>=config.size)||!Number.isInteger(puzzle.lieAt)||puzzle.lieAt<0||puzzle.lieAt>(puzzle.mode==='kiwami'?11:0))return false;
 if(!state||!Array.isArray(state.history)||config.limit!==null&&state.history.length>config.limit||!Number.isSafeInteger(state.count)||state.count<state.history.length||config.limit!==null&&state.count!==state.history.length||!Array.isArray(state.answer)||state.answer.length>config.size||new Set(state.answer).size!==state.answer.length||state.answer.some(x=>!Number.isInteger(x)||x<0||x>=config.size)||typeof state.finished!=='boolean'||state.finished&&state.answer.length!==config.size)return false;
 if(config.limit===null&&new Set(state.history.map(item=>[item?.a,item?.b].sort().join('-'))).size!==state.history.length)return false;
 const prefix=[];try{for(const item of state.history){const expected=compare(puzzle,prefix,item.a,item.b);if(item.lighter!==expected.lighter)return false;prefix.push(item)}}catch(_){return false}return puzzle.mode!=='oni'||!state.finished||hasAdjacentEvidence(state)}




// Keep the newest two daily sessions per mode and refuse to overwrite newer days.
function dailyStore(store,mode,date){
 const key=`kihamda-balance-daily-v1-${mode}`,previous=`${key}-previous`;
 function records(){const found=new Map();for(const name of [previous,key]){const raw=store.getItem(name);if(raw===null)continue;let value;try{value=JSON.parse(raw)}catch(_){throw Error('invalid daily storage')}if(!value||typeof value.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.date))throw Error('invalid daily storage');found.set(value.date,raw)}return found}
 return {getItem(){return records().get(date)??null},setItem(_key,raw){const found=records();found.set(date,raw);const days=[...found.keys()].sort().reverse().slice(0,2);if(!days.includes(date))throw Error('older daily session');if(days.length===2)store.setItem(previous,found.get(days[1]));else store.removeItem(previous);store.setItem(key,found.get(days[0]))},removeItem(){throw Error('unsupported')}};
}
function makeSession(store,mode,{date=null,random=Math.random}={}){
 const config=configs[mode];if(!config)throw Error('unknown difficulty');
 const key=date?`kihamda-balance-v1-${mode}-${date}`:`kihamda-balance-v1-${mode}`;
 const puzzle=()=>date?dailyPuzzle(date,mode):makePuzzle(mode,random);
 function valid(value){if(!value||value.version!==1||value.mode!==mode||value.date!==date||!Number.isSafeInteger(value.plays)||value.plays<0||!Number.isSafeInteger(value.wins)||value.wins<0||value.wins>value.plays||value.puzzle?.mode!==mode||date&&JSON.stringify(value.puzzle)!==JSON.stringify(dailyPuzzle(date,mode))||!validate(value.puzzle,value.state))return false;const solved=value.state.finished&&value.state.answer.every((v,i)=>v===value.puzzle.order[i]);return !value.state.finished||value.plays>0&&(!solved||value.wins>0)}
 const storage=createSession(date?dailyStore(store,mode,date):store,key,valid);let current=null,offline=false;
 function commit(next){if(!valid(next))throw Error('invalid progress');if(offline){current=next;return {ok:true,warning:'unavailable'}}const result=storage.save(next);if(result.ok){current=next;return result}if(result.reason==='conflict')return result;offline=true;current=next;return {ok:true,warning:'unavailable'}}
 function load(){const result=storage.load();offline=!result.ok;if(result.ok&&result.value){current=result.value;return {ok:true}}const initial={version:1,mode,date,plays:0,wins:0,puzzle:puzzle(),state:{history:[],count:0,answer:[],finished:false}};return commit(initial)}
 function weigh(a,b){if(current.state.finished)throw Error('finished');const next=structuredClone(current),item=compare(next.puzzle,next.state.history,a,b);if(config.limit!==null||!next.state.history.some(x=>x.a===a&&x.b===b||x.a===b&&x.b===a))next.state.history.push(item);next.state.count++;return commit(next)}
 function setAnswer(answer){if(current.state.finished)throw Error('finished');const next=structuredClone(current);next.state.answer=[...answer];return commit(next)}
 function finish(){if(current.state.finished||current.state.answer.length!==config.size||mode==='oni'&&!hasAdjacentEvidence(current.state))throw Error('invalid answer');const next=structuredClone(current);next.state.finished=true;next.plays++;if(next.state.answer.every((v,i)=>v===next.puzzle.order[i]))next.wins++;return commit(next)}
 function restart(){const next=structuredClone(current);next.puzzle=puzzle();next.state={history:[],count:0,answer:[],finished:false};return commit(next)}
 function view(){return structuredClone(current)}
 return {key,load,weigh,setAnswer,finish,restart,view};
}


return makeSession;
})();
let balanceDifficulty='normal',balanceRestartGuard=null;
// Sequential tab conflict detection. It does not make simultaneous writes atomic.
function createSession(store,key,validate){
 let snapshot=null,available=false;
 function read(){try{const raw=store.getItem(key);return {raw,value:raw===null?null:JSON.parse(raw)}}catch(_){return null}}
 function load(){const state=read();if(!state||state.value!==null&&!validate(state.value)){available=false;return {ok:false}}snapshot=state.raw;available=true;return {ok:true,value:state.value}}
 function save(value){if(!available||!validate(value))return {ok:false,reason:'unavailable'};const state=read();if(!state||state.value!==null&&!validate(state.value)){available=false;return {ok:false,reason:'unavailable'}}if(state.raw!==snapshot){available=false;return {ok:false,reason:'conflict'}}try{const raw=JSON.stringify(value);store.setItem(key,raw);snapshot=raw;return {ok:true}}catch(_){available=false;return {ok:false,reason:'unavailable'}}}
 function clear(){if(!available)return {ok:false,reason:'unavailable'};const state=read();if(!state||state.value!==null&&!validate(state.value)){available=false;return {ok:false,reason:'unavailable'}}if(state.raw!==snapshot){available=false;return {ok:false,reason:'conflict'}}try{store.removeItem(key);snapshot=null;return {ok:true}}catch(_){available=false;return {ok:false,reason:'unavailable'}}}
 return {load,save,clear};
}
function makeValidator(mode,{alphabet,length,repeats,limit}){
 const validCode=code=>Array.isArray(code)&&code.length===length&&code.every(n=>Number.isInteger(n)&&n>=0&&n<alphabet)&&(repeats||new Set(code).size===length);
 return s=>!!s&&s.version===2&&s.mode===mode&&validCode(s.answer)&&Array.isArray(s.attempts)&&s.attempts.length<=limit&&s.attempts.every((guess,i)=>validCode(guess)&&(i===s.attempts.length-1||guess.some((value,j)=>value!==s.answer[j])));
}


// One storage value holds progress and score so finishing cannot update only one.

function validEnvelope(value,mode,config){
 if(!value||value.version!==3||value.mode!==mode||!Number.isSafeInteger(value.games)||!Number.isSafeInteger(value.wins)||value.games<0||value.wins<0||value.wins>value.games)return false;
 if(!(value.best===null||Number.isSafeInteger(value.best)&&value.best>0&&value.best<=config.limit))return false;
 if((value.wins===0)!==(value.best===null))return false;
 if(value.session===null)return true;
 const session=value.session,validSession=makeValidator(mode,config);
 if(!validSession({...session,version:2,mode}))return false;
 const solved=session.attempts.some(guess=>guess.every((n,i)=>n===session.answer[i]));
 const done=solved||session.attempts.length===config.limit;
 return session.scored===done&&(!done||value.games>0)&&(!solved||value.wins>0&&value.best<=session.attempts.length);
}
function submit(value,guess,mode,config){
 if(!validEnvelope(value,mode,config)||!value.session||value.session.scored)throw Error('invalid session');
 const next=JSON.parse(JSON.stringify(value));next.session.attempts.push(guess);
 const validSession=makeValidator(mode,config);if(!validSession({...next.session,version:2,mode}))throw Error('invalid guess');
 const won=guess.every((n,i)=>n===next.session.answer[i]),done=won||next.session.attempts.length===config.limit;
 if(done){next.session.scored=true;next.games++;if(won){next.wins++;next.best=next.best===null?next.session.attempts.length:Math.min(next.best,next.session.attempts.length)}}
 if(!validEnvelope(next,mode,config))throw Error('invalid transition');return next;
}




function gameAdapter(store,mode,config,answerFactory){
 const persistence=createSession(store,`kihamda-code-v3-${mode}`,value=>validEnvelope(value,mode,config));
 let current=null,offline=false;
 function newSession(){return {answer:answerFactory(),attempts:[],scored:false}}
 function commit(candidate){
  if(!validEnvelope(candidate,mode,config))throw Error('invalid state');
  if(offline){current=candidate;return {ok:true,warning:'unavailable'}}
  const result=persistence.save(candidate);
  if(result.ok){current=candidate;return result}
  if(result.reason==='conflict')return result;
  offline=true;current=candidate;return {ok:true,warning:'unavailable'};
 }
 function load(){
  const result=persistence.load();offline=!result.ok;
  if(result.ok&&result.value){current=result.value;if(current.session===null){const saved=commit({...current,session:newSession()});return {...saved,value:current}}return {ok:true,value:current}}
  const candidate={version:3,mode,games:0,wins:0,best:null,session:newSession()};
  if(offline){current=candidate;return {ok:true,value:current,warning:'unavailable'}}
  const saved=commit(candidate);return {...saved,value:current};
 }
 function play(guess){const next=submit(current,guess,mode,config);return commit(next)}
 function restart(){if(!current)throw Error('not loaded');return commit({...current,session:newSession()})}
 function view(){return JSON.parse(JSON.stringify(current))}
 return {load,play,restart,view};
}


let codeDifficulty='normal',codeRestartGuard=null;
let recallDifficulty='normal';
function recallAnswer(mode,sequence){
 if(mode==='easy'||mode==='normal')return [...sequence].reverse();
 if(mode==='hard')return [...sequence].reverse().map(value=>(value+1)%4);
 if(mode==='oni')return sequence.filter((_,i)=>i%2===1).reverse().concat(sequence.filter((_,i)=>i%2===0).reverse());
 if(mode==='kiwami')return [...sequence].reverse().filter((value,i,reversed)=>reversed.indexOf(value)===i).map(value=>(value+1)%4);
 throw Error('unknown mode');
}


function timingCreateSession(mode,clues){
 let started=null,intervals=[],result=null;
 return {
  start(now){if(started!==null||result?.state==='complete')throw Error('cannot start');if(!Number.isFinite(now))throw Error('invalid clock');started=now;},
  stop(now){if(started===null||!Number.isFinite(now)||now<started)throw Error('invalid stop');const duration=Math.round(now-started);started=null;const candidate=intervals.concat(duration),next=timingEvaluate(mode,candidate,clues);if(next.state==='invalid-reference'){intervals=[];result=next;return next;}intervals=candidate;result=next;return next;},
  cancel(){started=null;intervals=[];result=null;},
  snapshot(){return {running:started!==null,intervals:[...intervals],result};}
 };
}


let timingDifficulty="normal";
let timingChallenges=null;
function timingChallengePools(){
  if(timingChallenges)return timingChallenges;
  const oni=[],kiwami=[];
  for(let n=0;n<81;n++){let value=n;const items=Array.from({length:4},()=>{const digit=value%3;value=Math.floor(value/3);return 1000+1000*digit});if(items[0]!==items[3]||items[1]!==items[2])oni.push(items)}
  for(let n=0;n<3125;n++){let value=n;const items=Array.from({length:5},()=>{const digit=value%5;value=Math.floor(value/5);return 1000+500*digit});const sums=items.map((v,i)=>v+items[(i+1)%5]);if(new Set(items).size>=3&&new Set(sums).size>=4)kiwami.push(items)}
  return timingChallenges={oni,kiwami};
}
// Time measurements are integer milliseconds. No state is stored here.
function timingInferIntervals([ab,bc,cd,de,ea]){
  if(![ab,bc,cd,de,ea].every(Number.isSafeInteger))throw Error('invalid clues');
  const numerator=ab-bc+cd-de+ea;if(numerator%2)throw Error('intervals are not integral milliseconds');
  const a=numerator/2,b=ab-a,c=bc-b,d=cd-c,e=de-d,answer=[a,b,c,d,e];
  if(answer.some(n=>n<=0))throw Error('intervals must be positive');
  return answer;
}
function timingEvaluate(mode,durations,clues){
  if(!Array.isArray(durations)||durations.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('invalid durations');
  let targets;
  if(mode==='easy')targets=[3000];
  else if(mode==='normal')targets=[5000];
  else if(mode==='hard'){
    if(!durations.length)return {state:'waiting',targets:[],differences:[]};
    const base=durations[0];if(base<1000||base>2000)return {state:'invalid-reference',targets:[],differences:[]};
    targets=[base,base*2,base*3];
  }else if(mode==='oni')targets=clues.slice().reverse();
  else if(mode==='kiwami')targets=timingInferIntervals(clues);
  else throw Error('unknown mode');
  if(durations.length>targets.length)throw Error('too many intervals');
  const differences=durations.map((value,i)=>Math.abs(value-targets[i]));
  const scored=mode==='hard'?differences.slice(1):differences;
  return {state:durations.length===targets.length?'complete':'waiting',targets,differences,totalError:scored.reduce((a,b)=>a+b,0)};
}


let dodgeDifficulty='normal';
let orderDifficulty='normal';
const orderLabels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
function orderSequence(mode){
  if(mode==='easy')return [1,2,3,4];
  if(mode==='normal')return Array.from({length:16},(_,i)=>i+1);
  if(mode==='hard')return Array.from({length:16},(_,i)=>i%2===0?i/2+1:16-Math.floor(i/2));
  if(mode==='oni')return Array.from({length:16},(_,i)=>i%2===0?i+1:17-i);
  let n=1;return Array.from({length:16},()=>{const value=n;n=n*3%17;return value});
}
function orderFive(){
  const mode=orderDifficulty,seq=orderSequence(mode),size=mode==='easy'?2:4,nums=shuffle(seq),legacyKey='kihamda-order-best';
  let index=0,started=null,errors=0,hints=0,hintValue=null,aborted=false,finished=false;
  category.textContent=mode==='easy'?'数字':'スピード';board.classList.add('order-five');board.dataset.orderSize=size;board.style.setProperty('--order-size',size);
  const group=document.createElement('div');group.className='lights-modes order-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
  for(const [value,label] of Object.entries(orderLabels)){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(mode===value));b.addEventListener('click',event=>{if(mode===value)return;const interrupted=index>0&&!finished;orderDifficulty=value;start();if(interrupted){status.textContent='前のゲームを中止したよ';announcement.textContent=status.textContent}if(event.detail===0)document.querySelector(`.order-modes [data-difficulty="${value}"]`)?.focus()});group.append(b)}status.before(group);
  const hint=document.createElement('button');hint.type='button';hint.className='path-undo order-hint';hint.textContent='ヒント';const toolbar=document.createElement('div');toolbar.className='order-toolbar';status.before(toolbar);toolbar.append(status,hint);
  const rules={easy:'1から4まで順番に押そう。',normal:'1から16まで順番に押そう。最初のタップで計測開始！',hard:'残った数の小さい方と大きい方を交互に押そう。',oni:'小さい奇数と大きい偶数を交互に押そう。',kiwami:'1から始め、3倍して17以上なら17未満まで17を引こう。'};instructions.textContent=rules[mode];
  function readBest(key){const raw=localStorage.getItem(key);if(raw===null||!raw.trim())return null;const value=Number(raw);return Number.isFinite(value)&&value>=0?value:null}
  function updateBest(key,seconds){try{const old=readBest(key);if(old===null||seconds<old)localStorage.setItem(key,String(seconds));return old===null?seconds:Math.min(old,seconds)}catch(_){return null}}
  if(mode==='normal'){try{const best=readBest(legacyKey);record.hidden=best===null;record.textContent=best===null?'':`自己ベスト ${best.toFixed(2)}秒`}catch(_){record.hidden=false;record.textContent='記録を読み込めないため、保存できない場合があるよ。'}}
  hint.addEventListener('click',()=>{if(finished||aborted)return;hints++;hintValue=seq[index];announcement.textContent=`次は${hintValue}`;render()});
  const buttons=nums.map(n=>button(n,event=>{
    if(aborted||finished)return;
    if(n!==seq[index]){errors++;announcement.textContent='ちがうよ';render();return}
    const needsFocus=event?.detail===0&&document.activeElement===buttons[nums.indexOf(n)];
    if(index===0){started=performance.now();markGameStarted()}index++;hintValue=null;
    if(index===seq.length){finished=true;hint.disabled=true;if(mode!=='easy'){
      const seconds=(performance.now()-started)/1000,key=`kihamda-order-${mode}-v2-${errors?'errors':'perfect'}-${hints?'hint':'plain'}`;
      const categoryBest=updateBest(key,seconds),condition=`${errors?'まちがいあり':'まちがいなし'}・${hints?'ヒントあり':'ヒントなし'}`;
      let oldBest=null,legacyFailed=false;
      if(mode==='normal'){if(!hints){oldBest=updateBest(legacyKey,seconds);legacyFailed=oldBest===null}else{try{oldBest=readBest(legacyKey)}catch(_){legacyFailed=true}}}
      record.hidden=false;record.textContent=categoryBest===null?'このブラウザでは記録を保存できないよ':`${condition}の自己ベスト ${categoryBest.toFixed(2)}秒${oldBest===null?'':`（ふつうの従来記録 ${oldBest.toFixed(2)}秒）`}${legacyFailed?'。従来の記録を確認または保存できなかったよ。':''}`;
      status.textContent=`ゴール！ ${seconds.toFixed(2)}秒　まちがい ${errors}回　ヒント ${hints}回`;
    }else status.textContent=`クリア！ まちがい ${errors}回　ヒント ${hints}回`;}
    else render();
    if(needsFocus){const i=nums.indexOf(n),remaining=buttons.slice(i+1).concat(buttons.slice(0,i)).find(b=>!b.disabled);(remaining||restart).focus()}
  }));
  function render(){
    buttons.forEach((b,i)=>{const done=seq.slice(0,index).includes(nums[i]);b.disabled=done;b.className=done?'matched':''});hint.disabled=finished||aborted;
    if(aborted){status.textContent='計測を中止したよ。もう一度を押してね';return}if(finished)return;
    status.textContent=hintValue!==null?`次は ${hintValue}`:mode==='easy'||mode==='normal'?`次は ${seq[index]}`:`${index} / ${seq.length}　${index?`前は ${seq[index-1]}`:'1からスタート'}`;
  }
  const cancel=()=>{if(mode!=='easy'&&document.hidden&&started!==null&&!finished){aborted=true;hintValue=null;render()}};document.addEventListener('visibilitychange',cancel);
  cleanup=()=>{document.removeEventListener('visibilitychange',cancel);group.remove();toolbar.before(status);toolbar.remove()};render();
}

let memoryDifficulty='normal';
const memoryStates={};
const memoryLabels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
const memoryShapes=['●','▲','■','★'],memoryShapeNames=['まる','さんかく','しかく','ほし'];
const memorySymbolNames={'●':'まる','◆':'ひし形','▲':'さんかく','★':'ほし','♥':'ハート','☀':'たいよう','✿':'はな','■':'しかく'};
function memoryFive(reset){
  const mode=memoryDifficulty,size=mode==='easy'?2:4;
  const storageKey=`kihamda-memory-${mode}-v2`;
  function pairMatches(a,b,round){return mode==='easy'||mode==='normal'?a.symbol===b.symbol:mode==='hard'?Math.floor((a.number-1)/2)===Math.floor((b.number-1)/2):mode==='oni'?a.shape===b.shape&&a.number+b.number===5:round%2===0?a.number===b.number:a.shape===b.shape}
  function stateFrom(cards,history,turns,undos){
    if(!Array.isArray(cards)||cards.length!==size*size||!Array.isArray(history)||!Number.isSafeInteger(turns)||!Number.isSafeInteger(undos)||turns<0||undos<0||turns<history.length+undos)return null;
    if(mode==='easy'||mode==='normal'){
      const types=mode==='easy'?['●','▲']:['●','◆','▲','★','♥','☀','✿','■'];
      if(cards.some(c=>!c||Object.keys(c).length!==1||!types.includes(c.symbol))||types.some(symbol=>cards.filter(c=>c.symbol===symbol).length!==2))return null;
    }else if(mode==='hard'){
      if(cards.some(c=>!c||Object.keys(c).length!==1||!Number.isInteger(c.number)||c.number<1||c.number>16)||new Set(cards.map(c=>c.number)).size!==16)return null;
    }else if(cards.some(c=>!c||Object.keys(c).length!==2||!Number.isInteger(c.shape)||c.shape<0||c.shape>3||!Number.isInteger(c.number)||c.number<1||c.number>4)||new Set(cards.map(c=>`${c.shape}:${c.number}`)).size!==16)return null;
    const matched=[];
    for(const [round,pair] of history.entries()){
      if(!Array.isArray(pair)||pair.length!==2||pair.some(i=>!Number.isInteger(i)||i<0||i>=cards.length||matched.includes(i))||pair[0]===pair[1]||!pairMatches(cards[pair[0]],cards[pair[1]],round))return null;
      matched.push(...pair);
    }
    return {cards,matched,open:[],history:history.map(pair=>[...pair]),turns,undos,locked:false};
  }
  let readFailed=false;
  function readRaw(){try{return {raw:localStorage.getItem(storageKey),available:true}}catch(_){readFailed=true;return {raw:null,available:false}}}
  function load(){const current=readRaw();try{if(!current.raw)return null;const data=JSON.parse(current.raw);if(data.version!==2)return null;const restored=stateFrom(data.cards,data.history,data.turns,data.undos);if(restored)restored.snapshot=current.raw;return restored}catch(_){return null}}
  function persist(){if(readFailed||state.unsafe){state.unsafe=true;record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ';return false}try{const raw=JSON.stringify({version:2,cards:state.cards,history:state.history,turns:state.turns,undos:state.undos});localStorage.setItem(storageKey,raw);state.snapshot=raw;return true}catch(_){record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ';return false}}
  function fresh(){
    let cards;
    if(mode==='easy'||mode==='normal'){
      const symbols=mode==='easy'?['●','▲']:['●','◆','▲','★','♥','☀','✿','■'];
      cards=shuffle([...symbols,...symbols]).map(symbol=>({symbol}));
    }else if(mode==='hard')cards=shuffle(Array.from({length:16},(_,i)=>({number:i+1})));
    else cards=shuffle(Array.from({length:16},(_,i)=>({shape:Math.floor(i/4),number:i%4+1})));
    return stateFrom(cards,[],0,0);
  }
  let conflictOnReset=false;
  if(reset&&memoryStates[mode]){readFailed=!!memoryStates[mode].unsafe;const current=readRaw();conflictOnReset=current.available&&current.raw!==memoryStates[mode].snapshot}
  if(conflictOnReset)memoryStates[mode]=load()||fresh();else if(reset)memoryStates[mode]=fresh();else if(!memoryStates[mode])memoryStates[mode]=load()||fresh();
  const state=memoryStates[mode];if(state.snapshot===undefined)state.snapshot=readRaw().raw;if(readFailed||state.unsafe){state.unsafe=true;record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ'}if(reset&&!conflictOnReset)persist();let timer=0;
  function isCurrent(){const current=readRaw();if(!current.available){state.unsafe=true;record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ';return true}if(state.unsafe||current.raw===state.snapshot)return true;memoryStates[mode]=load()||fresh();if(memoryStates[mode].snapshot===undefined)memoryStates[mode].snapshot=current.raw;start();status.textContent='別のタブの新しい記録を表示したよ';return false}
  category.textContent='記憶';board.classList.add('memory-five');board.dataset.memorySize=size;board.style.setProperty('--memory-size',size);
  const group=document.createElement('div');group.className='lights-modes memory-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
  for(const [value,label] of Object.entries(memoryLabels)){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(value===mode));b.addEventListener('click',event=>{if(value===mode)return;memoryDifficulty=value;start();if(event.detail===0)document.querySelector(`.memory-modes [data-difficulty="${value}"]`)?.focus()});group.append(b)}
  status.before(group);
  const undo=document.createElement('button');undo.type='button';undo.className='path-undo memory-undo';undo.textContent='1組もどす';
  const toolbar=document.createElement('div');toolbar.className='memory-toolbar';status.before(toolbar);toolbar.append(status,undo);
  cleanup=()=>{clearTimeout(timer);state.open=[];state.locked=false;group.remove();toolbar.before(status);toolbar.remove()};
  const matchedCount=()=>state.matched.length/2;
  const currentRule=()=>matchedCount()%2===0?'number':'shape';
  const cardText=card=>card.symbol??(card.shape===undefined?String(card.number):`${memoryShapes[card.shape]}${card.number}`);
  const cardName=card=>card.symbol?memorySymbolNames[card.symbol]:(card.shape===undefined?`${card.number}`:`${memoryShapeNames[card.shape]} ${card.number}`);
  const buttons=state.cards.map((card,i)=>button('？',event=>{
    if(state.locked||state.matched.includes(i)||state.open.includes(i))return;
    if(!isCurrent()){if(event?.detail===0)(board.querySelector(':scope > button:not(:disabled)')||restart).focus();return}
    state.open.push(i);
    markGameStarted();
    if(state.open.length===2){
      state.turns++;const [a,b]=state.open;
      if(pairMatches(state.cards[a],state.cards[b],matchedCount())){
        const focused=buttons.indexOf(document.activeElement),needsFocus=event?.detail===0&&state.open.includes(focused);
        state.matched.push(a,b);state.history.push([a,b]);state.open=[];persist();render();
        if(mode==='kiwami'&&state.matched.length<state.cards.length)announcement.textContent=`次は${currentRule()==='number'?'同じ数字':'同じ形'}をそろえよう`;
        if(needsFocus){const remaining=buttons.slice(focused+1).concat(buttons.slice(0,focused)).find(x=>!x.disabled);(remaining||restart).focus()}
      }else{state.locked=true;persist();render();timer=setTimeout(()=>{state.open=[];state.locked=false;render()},700)}
    }else render();
  }));
  undo.addEventListener('click',event=>{
    if(!state.history.length||state.locked)return;
    if(!isCurrent()){if(event.detail===0)(document.querySelector('.memory-undo:not(:disabled)')||board.querySelector(':scope > button:not(:disabled)')||restart).focus();return}
    const pair=state.history.pop();state.matched=state.matched.filter(i=>!pair.includes(i));state.open=[];state.undos++;persist();render();
    if(mode==='kiwami')announcement.textContent=`組を戻したよ。今は${currentRule()==='number'?'同じ数字':'同じ形'}をそろえよう`;
    if(event.detail===0&&undo.disabled)(buttons.find(x=>!x.disabled)||restart).focus();
  });
  function render(){
    const won=state.matched.length===state.cards.length;
    instructions.textContent=mode==='easy'||mode==='normal'?'カードを2枚ずつめくって、同じ絵をそろえよう。':mode==='hard'?'奇数とその次の偶数を組にしよう。':mode==='oni'?'同じ形で、数字の合計が5になる組を作ろう。':`今は${currentRule()==='number'?'同じ数字':'同じ形'}。次は${currentRule()==='number'?'同じ形':'同じ数字'}。`;
    buttons.forEach((b,i)=>{const card=state.cards[i],matched=state.matched.includes(i),open=state.open.includes(i);b.textContent=matched||open?cardText(card):'？';b.className=matched?'matched':open?'flipped':'';b.disabled=matched;b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${matched?`${cardName(card)} そろったカード`:open?cardName(card):'伏せたカード'}`)});
    undo.disabled=!state.history.length||state.locked;
    status.textContent=won?`クリア！ ${state.turns}回・戻す ${state.undos}回`:`${matchedCount()}組 / ${state.cards.length/2}組${state.undos?`　戻す ${state.undos}回`:''}`;
  }
  render();
  if(conflictOnReset)status.textContent='別のタブの新しい記録を表示したよ';
}

const slideCandidates={"hard":[{"board":"438706215"},{"board":"146058237"},{"board":"852410736"},{"board":"102346875"},{"board":"024651783"},{"board":"017836452"},{"board":"673140285"},{"board":"024875136"},{"board":"623587140"},{"board":"526401378"},{"board":"216470538"},{"board":"613754208"},{"board":"428615703"},{"board":"852316407"},{"board":"726534018"},{"board":"518432670"},{"board":"710654832"},{"board":"475326801"},{"board":"861435270"},{"board":"316052487"},{"board":"726183405"},{"board":"473856120"},{"board":"132054678"},{"board":"521786403"},{"board":"624380715"},{"board":"253401867"},{"board":"326784510"},{"board":"350417286"},{"board":"840256173"},{"board":"472061583"},{"board":"628435710"},{"board":"704532186"},{"board":"074153268"},{"board":"532470816"},{"board":"804136752"},{"board":"675301482"},{"board":"812754036"},{"board":"014327586"},{"board":"023465178"},{"board":"634210785"},{"board":"105326874"},{"board":"458736210"},{"board":"361052478"},{"board":"520817436"},{"board":"721804563"},{"board":"231475608"},{"board":"056423718"},{"board":"721503648"},{"board":"436701285"},{"board":"416057823"},{"board":"462570381"},{"board":"234670185"},{"board":"581206347"},{"board":"156347082"},{"board":"304716825"},{"board":"147320586"},{"board":"635410827"},{"board":"364158720"},{"board":"240186753"},{"board":"013754682"},{"board":"126708354"},{"board":"061458723"},{"board":"348716502"},{"board":"043186527"},{"board":"720186534"},{"board":"326405817"},{"board":"436758021"},{"board":"862157043"},{"board":"128035674"},{"board":"872461503"},{"board":"527613480"},{"board":"157403268"},{"board":"150427863"},{"board":"726158430"},{"board":"042563187"},{"board":"263057814"},{"board":"801426753"},{"board":"104726835"},{"board":"365407218"},{"board":"385460217"},{"board":"027134856"},{"board":"728501436"},{"board":"423760581"},{"board":"243758160"},{"board":"107325486"},{"board":"624135708"},{"board":"182457360"},{"board":"831057462"},{"board":"638405712"},{"board":"108752634"},{"board":"320586417"},{"board":"051462837"},{"board":"126035847"},{"board":"328146075"},{"board":"378406215"},{"board":"405316872"},{"board":"203157648"},{"board":"126873450"},{"board":"281450763"},{"board":"174306582"}],"oni":[{"board":"140268753"},{"board":"750684321"},{"board":"761502834"},{"board":"520768143"},{"board":"158027643"},{"board":"518647023"},{"board":"047586231"},{"board":"763518240"},{"board":"703281546"},{"board":"837640251"},{"board":"675024183"},{"board":"824076531"},{"board":"346852107"},{"board":"683417052"},{"board":"031857246"},{"board":"803174562"},{"board":"608254317"},{"board":"014367852"},{"board":"580471263"},{"board":"438271506"},{"board":"563804127"},{"board":"214837506"},{"board":"385412706"},{"board":"365027148"},{"board":"821375046"},{"board":"673108425"},{"board":"482513670"},{"board":"125764380"},{"board":"618372450"},{"board":"715264038"},{"board":"748561230"},{"board":"258416037"},{"board":"726305481"},{"board":"280615374"},{"board":"825607314"},{"board":"467815032"},{"board":"846057231"},{"board":"410763852"},{"board":"835124607"},{"board":"764351208"},{"board":"387514602"},{"board":"276450381"},{"board":"704132856"},{"board":"815720346"},{"board":"137846025"},{"board":"478213560"},{"board":"536087412"},{"board":"620514783"},{"board":"810356724"},{"board":"487610523"},{"board":"561472380"},{"board":"208463751"},{"board":"204561387"},{"board":"583764021"},{"board":"074863125"},{"board":"672145083"},{"board":"502678134"},{"board":"728143605"},{"board":"612503487"},{"board":"627510384"},{"board":"475608132"},{"board":"261374850"},{"board":"042718653"},{"board":"072651834"},{"board":"740263815"},{"board":"107428635"},{"board":"732015468"},{"board":"560172843"},{"board":"480326571"},{"board":"172483650"},{"board":"312876504"},{"board":"651370482"},{"board":"618753024"},{"board":"563427180"},{"board":"071654832"},{"board":"086547231"},{"board":"835261074"},{"board":"351862740"},{"board":"240653871"},{"board":"472056183"},{"board":"561347820"},{"board":"164538720"},{"board":"312487065"},{"board":"704168325"},{"board":"634582071"},{"board":"378516420"},{"board":"286530417"},{"board":"106852473"},{"board":"568207143"},{"board":"814602735"},{"board":"724850163"},{"board":"137648502"},{"board":"367401582"},{"board":"704635821"},{"board":"043876521"},{"board":"502487136"},{"board":"425683170"},{"board":"624078351"},{"board":"481627350"},{"board":"671205834"}],"kiwami":[{"board":"285304716","limit":43},{"board":"680523174","limit":41},{"board":"562041873","limit":42},{"board":"873250614","limit":40},{"board":"260475138","limit":41},{"board":"071236458","limit":41},{"board":"431706582","limit":41},{"board":"836512470","limit":39},{"board":"407362815","limit":40},{"board":"408312765","limit":42},{"board":"602815743","limit":38},{"board":"078413562","limit":41},{"board":"518263074","limit":41},{"board":"127843065","limit":41},{"board":"750834162","limit":39},{"board":"283451067","limit":41},{"board":"230468157","limit":41},{"board":"234871056","limit":43},{"board":"421087536","limit":40},{"board":"325674180","limit":43},{"board":"247506318","limit":43},{"board":"562031847","limit":42},{"board":"702643815","limit":38},{"board":"014726358","limit":43},{"board":"265348017","limit":41},{"board":"520417386","limit":43},{"board":"027683415","limit":37},{"board":"547216830","limit":41},{"board":"635728104","limit":38},{"board":"205187436","limit":40},{"board":"712435860","limit":41},{"board":"807153642","limit":40},{"board":"625130748","limit":42},{"board":"023874156","limit":41},{"board":"256813704","limit":40},{"board":"120537468","limit":43},{"board":"170253864","limit":43},{"board":"073164258","limit":41},{"board":"620145837","limit":43},{"board":"721683054","limit":43},{"board":"208713645","limit":42},{"board":"106258743","limit":42},{"board":"834251706","limit":42},{"board":"216075438","limit":40},{"board":"813750246","limit":42},{"board":"463820715","limit":38},{"board":"460532718","limit":43},{"board":"287651430","limit":39},{"board":"604213758","limit":42},{"board":"608247315","limit":38},{"board":"158672304","limit":40},{"board":"246038715","limit":42},{"board":"027841653","limit":39},{"board":"623054781","limit":40},{"board":"830754621","limit":43},{"board":"357204186","limit":41},{"board":"482501673","limit":41},{"board":"356807214","limit":39},{"board":"250376148","limit":43},{"board":"512768430","limit":41},{"board":"075418362","limit":41},{"board":"026758143","limit":37},{"board":"085214637","limit":43},{"board":"501682437","limit":40},{"board":"450638712","limit":43},{"board":"163280457","limit":38},{"board":"820716534","limit":41},{"board":"203654781","limit":42},{"board":"571482036","limit":43},{"board":"637185024","limit":37},{"board":"453870216","limit":40},{"board":"280461573","limit":41},{"board":"210436758","limit":43},{"board":"706283415","limit":38},{"board":"237458016","limit":41},{"board":"342658017","limit":43},{"board":"246351780","limit":41},{"board":"230817645","limit":43},{"board":"680451327","limit":43},{"board":"482651703","limit":40},{"board":"430782156","limit":41},{"board":"608752431","limit":38},{"board":"130462785","limit":41},{"board":"518302674","limit":43},{"board":"357814026","limit":39},{"board":"247561083","limit":43},{"board":"042651873","limit":43},{"board":"085134627","limit":41},{"board":"560832147","limit":39},{"board":"618023745","limit":40},{"board":"416537208","limit":42},{"board":"678201453","limit":41},{"board":"263851470","limit":41},{"board":"287051643","limit":40},{"board":"562301847","limit":43},{"board":"045681732","limit":43},{"board":"127653804","limit":40},{"board":"251068437","limit":42},{"board":"027438156","limit":41},{"board":"516203874","limit":41}]};
let slideDifficulty='normal';
const slideStates={};
const slideLabels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};

function slideFive(reset){
  const mode=slideDifficulty, size=mode==='easy'?2:3, solved=size===2?'1230':'123456780';
  const neighbors=i=>[i-size,i+size,...(i%size?[i-1]:[]),...(i%size<size-1?[i+1]:[])].filter(j=>j>=0&&j<size*size);
  const staged=mode==='oni'||mode==='kiwami',storageKey=`kihamda-slide-${mode}-v2`;
  function stateFrom(initial,limit,actions){
    if(typeof initial!=='string'||initial.length!==size*size||[...initial].sort().join('')!==[...solved].sort().join('')||!Array.isArray(actions)||actions.length>10000)return null;
    if(mode==='hard'||staged){const allowed=slideCandidates[mode].find(p=>p.board===initial);if(!allowed||limit!==(allowed.limit??null))return null}
    else {
      if(limit!==null)return null;
      const a=[...initial].filter(x=>x!=='0').map(Number);let inversions=0;
      for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(a[i]>a[j])inversions++;
      if(size===3?inversions%2!==0:(inversions+size-Math.floor(initial.indexOf('0')/size))%2!==1)return null;
    }
    const state={initial,tiles:[...initial].map(Number),limit,history:[],actions:[],phase:false};
    for(const tile of actions){
      const z=state.tiles.indexOf(0),i=state.tiles.indexOf(tile);
      if(!Number.isInteger(tile)||tile===0||!neighbors(z).includes(i)||state.limit!==null&&state.actions.length>=state.limit||state.tiles.join('')===solved&&(!staged||state.phase))return null;
      state.history.push({tiles:[...state.tiles],phase:state.phase});state.actions.push(tile);
      [state.tiles[z],state.tiles[i]]=[state.tiles[i],state.tiles[z]];
      if(staged&&!state.phase&&state.tiles.slice(0,3).join('')==='876')state.phase=true;
    }
    return state;
  }
  let readFailed=false;
  function readRaw(){try{return {raw:localStorage.getItem(storageKey),available:true}}catch(_){readFailed=true;return {raw:null,available:false}}}
  function load(){const read=readRaw();try{if(!read.raw)return null;const data=JSON.parse(read.raw);if(data.version!==2)return null;const value=stateFrom(data.initial,data.limit,data.actions);if(value)value.snapshot=read.raw;return value}catch(_){return null}}
  function persist(){if(readFailed||state.unsafe){state.unsafe=true;record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ';return false}try{const raw=JSON.stringify({version:2,initial:state.initial,limit:state.limit,actions:state.actions});localStorage.setItem(storageKey,raw);state.snapshot=raw;return true}catch(_){record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ';return false}}
  function fresh(){
    if(mode==='hard'||mode==='oni'||mode==='kiwami'){
      const pool=slideCandidates[mode],p=pool[Math.floor(Math.random()*pool.length)];
      return stateFrom(p.board,p.limit??null,[]);
    }
    const tiles=[...solved].map(Number);let empty=tiles.indexOf(0),previous=-1;
    const count=mode==='easy'?1+Math.floor(Math.random()*3):35;
    for(let n=0;n<count;n++){const choices=neighbors(empty).filter(i=>i!==previous),next=choices[Math.floor(Math.random()*choices.length)];[tiles[empty],tiles[next]]=[tiles[next],tiles[empty]];previous=empty;empty=next}
    return stateFrom(tiles.join(''),null,[]);
  }
  let conflictOnReset=false;
  if(reset&&slideStates[mode]){readFailed=!!slideStates[mode].unsafe;const current=readRaw();conflictOnReset=current.available&&current.raw!==slideStates[mode].snapshot}
  if(conflictOnReset)slideStates[mode]=load()||fresh();
  else if(reset)slideStates[mode]=fresh();
  else if(!slideStates[mode])slideStates[mode]=load()||fresh();
  let state=slideStates[mode];
  if(state.snapshot===undefined)state.snapshot=readRaw().raw;if(readFailed||state.unsafe){state.unsafe=true;record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ'}
  if(reset&&!conflictOnReset)persist();
  function isCurrent(){
    const current=readRaw();if(!current.available){state.unsafe=true;record.hidden=false;record.textContent='このブラウザでは途中の記録を保存できないよ';return true}if(state.unsafe||current.raw===state.snapshot)return true;
    slideStates[mode]=load()||fresh();if(slideStates[mode].snapshot===undefined)slideStates[mode].snapshot=current.raw;
    start();status.textContent='別のタブの新しい記録を表示したよ';return false;
  }
  category.textContent='パズル';board.classList.add('slide');board.dataset.slideSize=size;board.style.setProperty('--slide-size',size);
  const modes=document.createElement('div');modes.className='lights-modes slide-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
  for(const [value,label] of Object.entries(slideLabels)){
    const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(mode===value));
    option.addEventListener('click',event=>{if(value===mode)return;slideDifficulty=value;start();if(event.detail===0)document.querySelector(`.slide-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option);
  }
  status.before(modes);
  const undo=document.createElement('button');undo.type='button';undo.className='path-undo slide-undo';undo.textContent='1手もどす';
  const toolbar=document.createElement('div');toolbar.className='slide-toolbar';status.before(toolbar);toolbar.append(status,undo);
  cleanup=()=>{modes.remove();toolbar.before(status);toolbar.remove()};
  const buttons=state.tiles.map((_,i)=>button('',event=>{
    const empty=state.tiles.indexOf(0), won=isWon();
    if(won||!neighbors(empty).includes(i)||state.limit!==null&&state.history.length>=state.limit)return;
    const needsFocus=event?.detail===0&&document.activeElement===buttons[i];
    if(!isCurrent()){if(needsFocus){const target=board.querySelectorAll(':scope > button')[i];(target&&!target.disabled?target:board.querySelector(':scope > button:not(:disabled)')||restart).focus()}return}
    state.history.push({tiles:[...state.tiles],phase:state.phase});state.actions.push(state.tiles[i]);
    [state.tiles[empty],state.tiles[i]]=[state.tiles[i],state.tiles[empty]];
    if(staged&&!state.phase&&state.tiles.slice(0,3).join('')==='876')state.phase=true;
    persist();markGameStarted();render();if(needsFocus)(isWon()?restart:buttons[empty]).focus();
  }));
  function isWon(){return state.tiles.join('')===solved&&(!staged||state.phase)}
  undo.addEventListener('click',event=>{
    if(!state.history.length)return;
    if(!isCurrent()){if(event.detail===0)(document.querySelector('.slide-undo:not(:disabled)')||board.querySelector(':scope > button:not(:disabled)')||restart).focus();return}
    const previous=state.history.pop();state.actions.pop();state.tiles=previous.tiles;state.phase=previous.phase;persist();render();
    if(event.detail===0&&undo.disabled)(board.querySelector(':scope > button:not(:disabled)')||restart).focus();
  });
  function render(){
    const empty=state.tiles.indexOf(0),won=isWon(),used=state.history.length;
    instructions.textContent=mode==='easy'?'数字を空きマスへ動かして、1から3まで並べよう。':staged?(state.phase?'次は1から8まで並べよう。':'まず上の段を8・7・6に並べよう。'):'数字を空きマスへ動かして、1から8まで並べよう。';
    buttons.forEach((b,i)=>{const v=state.tiles[i],movable=v!==0&&neighbors(empty).includes(i)&&!won&&(state.limit===null||used<state.limit);b.textContent=v||'';b.disabled=v===0;b.className=v===0?'slide-empty':movable?'slide-movable':'';b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${v||'空き'}${movable?' 動かせる':''}`)});
    undo.disabled=!state.history.length;
    status.textContent=won?`クリア！ ${used}手で並べたよ`:state.limit!==null&&used>=state.limit?'手数いっぱい。1手もどしてね':`${used}手${state.limit!==null?` / ${state.limit}手`:''}`;
  }
  render();
  if(conflictOnReset)status.textContent='別のタブの新しい記録を表示したよ';
}

const params = new URLSearchParams(location.search);
const swapRequested=params.get('difficulty'),swapVersion=params.get('version'),swapLevels=['easy','normal','hard','oni','kiwami'];
const invalidSwapLink=params.get('mode')==='daily'&&((swapRequested!==null&&!swapLevels.includes(swapRequested))||(swapVersion!==null&&swapVersion!=='1')||(swapRequested!==null&&swapRequested!=='normal'&&swapVersion!=='1'));
if(swapLevels.includes(swapRequested))swapDifficulty=swapRequested;
const balanceRequested=params.get('difficulty'),balanceVersion=params.get('version'),balanceLevels=['easy','normal','hard','oni','kiwami'];
const invalidBalanceLink=params.get('mode')==='daily'&&((balanceRequested!==null&&!balanceLevels.includes(balanceRequested))||(balanceVersion!==null&&balanceVersion!=='1')||(balanceRequested!==null&&balanceRequested!=='normal'&&balanceVersion!=='1'));
if(balanceLevels.includes(balanceRequested))balanceDifficulty=balanceRequested;
let circuitDifficulty=['easy','hard','oni','kiwami','legacy'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
const circuitVersions={easy:'2',normal:'3',hard:'2',oni:'2',kiwami:'2',legacy:'1'};
const circuitRequested=params.get('difficulty')||'normal',circuitVersion=params.get('version');
const invalidCircuitLink=circuitVersion!==null && (!Object.hasOwn(circuitVersions,circuitRequested)||circuitVersions[circuitRequested]!==circuitVersion);
let lightsDifficulty=['easy','hard','oni','kiwami','legacy'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
const lightsRequested=params.get('difficulty')||'normal',lightsVersion=params.get('version'),lightsVersions={easy:'2',normal:'2',hard:'2',oni:'2',kiwami:'2',legacy:'1'};
let sortDifficulty=['easy','hard','oni','kiwami','legacy'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
const sortRequested=params.get('difficulty')||'normal',sortVersion=params.get('version'),sortVersions={easy:'2',normal:'2',hard:'2',oni:'2',kiwami:'2',legacy:'1'};
const invalidSortLink=sortVersion!==null&&(!Object.hasOwn(sortVersions,sortRequested)||sortVersions[sortRequested]!==sortVersion);
let gardenDifficulty=['easy','hard','oni','kiwami','legacy'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
const gardenRequested=params.get('difficulty')||'normal',gardenVersion=params.get('version'),gardenVersions={easy:'2',normal:'2',hard:'2',oni:'2',kiwami:'2',legacy:'1'},invalidGardenLink=gardenVersion!==null&&(!Object.hasOwn(gardenVersions,gardenRequested)||gardenVersions[gardenRequested]!==gardenVersion);
const invalidLightsLink=lightsVersion!==null&&(!Object.hasOwn(lightsVersions,lightsRequested)||lightsVersions[lightsRequested]!==lightsVersion);
const lightsBoards={"easy":[19,39,78,140,305,626,1252,2248,4880,10016,12544,20032,29184,35968,51200,58368],"normal":[122,184,209,229,261,344,364,410,430,499,539,559,582,688,729,749,781,848,868,975,1062,1103,1147,1165,1209,1232,1328,1369,1435,1478,1522,1562,1669,1713,1752,1959,2058,2135,2147,2197,2209,2300,2421,2487,2526,2538,2614,2717,2729,2752,2804,2848,2955,3083,3135,3170,3232,3357,3392,3678,4179,4396,4421,4465,4590,4614,4658,4719,4781,4804,4900,4941,4985,5007,5051,5074,5202,5510,5639,5683,5742,5804,5829,5905,6008,6074,6099,6119,6570,6784,6889,6996,7008,7062,7115,7167,7424,7912,7996,8290,8630,8707,8759,8798,8860,8949,8993,9032,9098,9175,9187,9315,9416,9500,9537,9589,9694,9730,9782,9823,9885,9920,9972,10004,10057,10109,10123,10175,10210,10468,10968,11020,11283,11303,11342,11404,11569,11674,11890,11993,12112,12132,12198,12239,12283,12310,12322,12415,12477,12500,12596,12637,12649,12703,12715,12738,12867,13116,13141,13153,13310,13335,13347,13438,13448,13500,13525,13569,13672,13738,13763,13815,13890,13952,14230,14500,14585,14660,14726,14811,14831,15290,15374,15443,15463,15564,15608,15660,15729,15922,16144,16484,16754,16945,17004,17171,17191,17230,17292,17420,17555,17575,17614,17658,17841,17924,17968,18075,18095,18118,18162,18361,18404,18646,18984,19075,19127,19178,19349,19400,19477,19489,19528,19580,19646,19715,19997,20009,20084,20098,20191,20203,20287,20310,20322,20384,20477,20496,20932,21521,21767,21811,21870,21912,21932,22354,22416,22624,22912,22964,23649,23838,23875,23927,24028,24040,24064,24354,24609,24648,24835,24887,24926,24988,25000,25152,25442,25504,25632,26100,26636,26705,26771,26791,26830,26926,26951,26995,27057,27096,27116,27378,27410,27728,27748,28036,28732,28757,28769,28926,28995,29236,29277,29289,29343,29355,29378,29462,29474,29567,29629,29846,30080,30312,30378,30403,30455,30600,30677,30906,31300,31344,31366,31451,31471,31632,31652,31737,32050,32300,32369,32526,32595,32615,32716,32940,33444,33798,33842,33883,33903,33988,34064,34169,34318,34362,34387,34407,34508,34673,34858,34883,34935,35048,35157,35350,35584,35871,35883,35906,36020,36061,36073,36157,36192,36246,36258,36351,36478,36488,36540,36565,36577,36803,37604,38002,38224,38419,38439,38478,38540,38705,38744,39584,39744,39796,40224,40418,40609,40648,40732,40835,40887,40926,41088,41312,41608,41832,42752,43058,43280,43474,43534,43603,43623,43665,43724,43820,43889,43911,43955,44014,44688,44708,44868,45248,45344,45768,46408,46912,47218,47280,47440,47460,47635,47655,47694,47756,47921,48305,48396,48531,48551,48590,48868,49138,49220,49286,49330,49371,49391,49490,49657,49681,49740,49806,49850,49875,49895,49927,49971,50030,50092,50161,50220,50704,50724,51140,51252,51293,51305,51359,51371,51394,51478,51490,51583,51645,51720,51772,51797,51809,51966,52035,52200,52328,52394,52419,52471,52693,52886,53120,53296,53712,53732,54232,54321,54547,54567,54606,54668,55154,55360,55650,55712,55841,56067,56119,56158,56220,56776,56864,57332,57448,57514,57539,57591,57813,58006,58420,58461,58473,58527,58539,58562,58646,58658,58751,58813,58848,58940,58965,58977,59134,59203,59368,59436,59920,60356,60484,60550,60635,60655,60754,60816,60921,60945,61114,61191,61235,61294,61356,61896,61984,62400,62452,62528,62818,63009,63048,63235,63287,63326,63388,63537,63763,63783,63822,63884,64100,64370,64560,64754,64996,65036,65171,65191,65230,65457,65496],"hard":[949,1823,1910,2013,2319,2906,3290,3493,3727,3771,3814,3846,3931,3993,4013,4331,5251,5354,5438,5463,5628,6233,6253,6319,6342,6479,6523,6712,7256,7276,7367,7411,7546,7608,7633,7653,7737,7826,8006,8173,8410,8551,8652,9241,9636,10398,10519,10531,10684,10721,10914,11126,11229,11510,11595,11939,12857,12946,13051,13188,13880,14126,14151,14316,14401,14654,14921,14973,15039,15074,15199,15211,15764,16087,16099,16234,16296,16321,16373,16565,16791,17033,17398,17748,18268,18483,18542,18764,18808,18830,18899,19026,19245,19899,19942,20586,20757,20926,21003,21055,21078,21193,21245,21277,21289,21471,21483,21611,22026,22078,22103,22165,22268,22312,22554,22885,23078,23119,23163,23181,23225,23248,23300,23344,23385,23405,23451,23471,23579,24186,24248,24273,24293,24519,24563,24816,25253,25336,25368,25690,25841,25893,25998,26127,26171,26317,26361,26393,26413,26480,26546,26587,26607,27159,27210,27639,27777,28158,28235,28287,28297,28349,28372,28384,28468,28509,28521,28575,28587,28610,28985,29074,29094,29179,29639,29742,29767,29811,29932,30033,30053,30226,30573,30815,30827,30996,31049,31101,31167,31799,31850,31900,31912,31937,31989,32138,32215,32227,32457,32694,32893,33078,33119,33131,33193,33308,33397,33598,33635,33697,33788,34241,34708,34761,35119,35309,35502,35527,35571,35706,35768,35793,35813,36646,36731,36925,37067,37119,37151,37163,37186,37238,37341,37353,37429,37468,37534,37655,37667,37706,37758,37857,38039,38051,38090,38273,38325,38646,38793,38948,38989,39033,39055,39099,39142,39259,39279,39321,39341,39408,39448,39642,39845,39973,40012,40056,40078,40167,40282,40473,40806,41061,41349,41581,41869,41997,42041,42150,42191,42235,42267,42287,42310,42416,42457,42477,42501,42650,42670,42695,42739,42874,42936,42961,42981,43146,43223,43370,44105,44157,44171,44223,44290,44383,44395,44445,44457,44480,44609,44862,45052,45093,45402,45509,45593,45613,45839,45883,45926,46029,46157,46223,46267,46290,46310,46489,46509,46576,46616,46661,46727,46771,46810,46830,46993,47013,47096,47306,47541,47862,47947,48009,48084,48096,48137,48331,48502,48641,48693,48732,48798,48919,48931,48970,49448,50324,50377,50429,50473,50548,50655,50667,50881,51068,51134,51655,52114,52242,52589,52655,52782,52807,52851,53048,53073,53093,53242,53322,53557,53791,53803,53878,53940,53981,54025,54077,54347,54409,54774,54814,54826,54903,54913,54965,55004,55048,55191,55203,55242,55354,55461,55770,55899,55961,56048,56294,56335,56379,56422,56525,56601,56621,56688,56754,56922,56984,57073,57125,57164,57230,57709,57775,57902,57927,57971,58092,58168,58193,58213,58259,58318,58362,59012,59193,59478,59540,59593,59645,59689,59778,59871,59883,60010,60072,60181,60284,60350,60478,61035,61398,61455,61499,61542,61584,61645,61721,61741,61808,62042,62104,62245,62609,62629,62744,62855,62899,62938,63129,63462,63563,63625,63712,63990,64030,64129,64181,64220,64407,64419,64458,64586,64821,64860,64926,65142,65289],"oni":[1632,4080,4137,4226,4500,5160,6148,6218,7173,7342,8216,8371,8462,10241,10293,10332,10570,10632,10761,14868,15106,16513,16604,16648,16803,16842,17673,18439,18705,18725,20673,21016,21140,21378,26214,28804,30008,32788,32841,33026,33061,33345,33546,33623,34962,36873,36948,37026,37377,37896,41016,42113,42130,44052,50562,52484,57362,60097],"kiwami":[17,1048577,32777,524297,65553,262161,2177,1048833,16777473,2097665,16781313,8421377,16842753,1310721,1026,32786,524306,2306,8450,8388866,16777730,5122,6146,264194,12290,20482,2101250,8392706,73730,270338,81922,8454146,1572866,36,516,131076,4132,4612,36868,528388,294916,196612,589828,393220,16392,1048616,2120,8264,2097224,5128,263176,6152,67592,264200,12296,20488,2101256,8392712,73736,16809992,2359304,16777232,8388656,1048656,16777296,8336,1052688,16842768,1310736,2621456,4256,65696,262304,131360,524576,4194592,4640,135200,528416,4198432,196640,589856,393248,9437216,18874400,64,32960,524480,4194496,33344,131648,4194880,18496,8390720,266304,2105408,8396864,2113600,163904,655424,17825856,131200,4194432,33152,524672,4194688,4736,66176,262784,36992,528512,295040,589952,256,9472,8389888,2099456,8390912,69888,2105600,164096,655616,17826048,37376,135680,4198912,295424,197120,393728,9437696,18874880,9216,2098176,2102272,8393728,271360,10240,18432,2103296,8394752,83968,8456192,1181696,2361344,4096,2109440,8400896,2117632,8409088,167936,561152,4231168,659456,4722688,8462336,16916480,2367488,8404992,4227072,65536,262144,4718592,17825792]};
const id = document.body.dataset.game || params.get('game');
const relatedGames = {
  three:['code','balance'], number:['series','balance'], mirror:['garden','lights'],
  series:['number','sum'], shift:['slide','swap'], swap:['sum','shift'],
  balance:['code','number'], code:['balance','memory'], recall:['memory','order'],
  timing:['order','dodge'], circuit:['path','lights'], lights:['circuit','garden'],
  memory:['recall','mirror'], order:['recall','timing'], dodge:['timing','order'],
  sum:['swap','garden'], slide:['shift','sort'], garden:['sum','mirror'],
  path:['circuit','sort'], sort:['slide','path']
};
const board = document.querySelector('#board'), status = document.querySelector('#status'), announcement = document.querySelector('#announcement');
const title = document.querySelector('#title'), instructions = document.querySelector('#instructions');
const category = document.querySelector('#category'), controls = document.querySelector('#controls'), record = document.querySelector('#record'), copyResult = document.querySelector('#copy-result'), copyFeedback = document.querySelector('#copy-feedback');
// Analytics is opt-in through the deployment-generated Google tag.
function trackGameEvent(name, details={}) {
  if (typeof window.gtag === 'function') window.gtag('event', name, {game_id:id, ...details});
}
let analyticsStarted=false, analyticsCleared=false;
let cleanup = () => {}, runGeneration = 0, currentDailyStorage = null, sortRestartGuard = null;
const shuffle = values => { const a = [...values]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let sumDifficulty=['easy','hard','oni','kiwami'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
const sumRequested=params.get('difficulty'),sumVersion=params.get('version'),sumDate=params.get('date');
const sumDateMs=Date.parse(`${sumDate}T00:00:00Z`);
function todayInTokyo() {
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const part=type=>parts.find(item=>item.type===type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
const swapDate=sumDate,invalidSwapDate=swapDate!==null&&(params.get('mode')!=='daily'||!/^\d{4}-\d{2}-\d{2}$/.test(swapDate)||!Number.isFinite(sumDateMs)||new Date(sumDateMs).toISOString().slice(0,10)!==swapDate||swapDate<'1970-01-01'||swapDate>todayInTokyo()||!swapLevels.includes(swapRequested)||swapVersion!=='1');
const balanceDate=sumDate,invalidBalanceDate=balanceDate!==null&&(params.get('mode')!=='daily'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(balanceDate)||!Number.isFinite(sumDateMs)||new Date(sumDateMs).toISOString().slice(0,10)!==balanceDate||balanceDate<'1970-01-01'||balanceDate>todayInTokyo()||!balanceLevels.includes(balanceRequested)||balanceVersion!=='1');
const circuitDate=sumDate;
const invalidCircuitDate=circuitDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(circuitDate)||!Number.isFinite(sumDateMs)||new Date(sumDateMs).toISOString().slice(0,10)!==circuitDate||circuitDate<'1970-01-01'||circuitDate>todayInTokyo()||!Object.hasOwn(circuitVersions,params.get('difficulty'))||circuitVersion!==circuitVersions[circuitRequested]);
const invalidSumLink=(sumRequested!==null&&!['easy','normal','hard','oni','kiwami'].includes(sumRequested))||(sumVersion!==null&&sumVersion!=='2')||(sumDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(sumDate)||!Number.isFinite(sumDateMs)||new Date(sumDateMs).toISOString().slice(0,10)!==sumDate||sumDate<'1970-01-01'||sumDate>todayInTokyo()||sumVersion!=='2'||sumRequested===null));
const validDatedLegacy=sumDate!==null&&sumRequested==='legacy'&&sumVersion==='1'&&/^\d{4}-\d{2}-\d{2}$/.test(sumDate)&&Number.isFinite(sumDateMs)&&new Date(sumDateMs).toISOString().slice(0,10)===sumDate&&sumDate>='1970-01-01'&&sumDate<=todayInTokyo();
const sortDate=sumDate,invalidSortDate=sortDate!==null&&(params.get('mode')!=='daily'||(invalidSumLink&&!validDatedLegacy));
const lightsDate=sumDate,invalidLightsDate=lightsDate!==null&&(params.get('mode')!=='daily'||(invalidSumLink&&!validDatedLegacy));
const sumLabels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'},sumLevels={"easy":[{"values":[1,2,3,6,7,8],"target":6},{"values":[1,3,4,5,6,9],"target":8},{"values":[1,2,4,6,8,9],"target":7},{"values":[1,3,4,6,7,9],"target":8},{"values":[1,3,4,5,7,8],"target":8},{"values":[1,2,4,6,7,8],"target":7},{"values":[2,3,5,6,7,8],"target":10},{"values":[1,3,4,5,6,8],"target":8},{"values":[3,4,5,6,7,8],"target":12},{"values":[1,4,5,6,7,8],"target":10},{"values":[2,4,5,6,8,9],"target":11},{"values":[1,2,6,7,8,9],"target":9},{"values":[2,3,4,5,8,9],"target":9},{"values":[2,3,5,7,8,9],"target":10},{"values":[1,2,3,4,5,9],"target":6},{"values":[1,4,5,6,7,9],"target":10},{"values":[1,2,5,6,7,8],"target":8},{"values":[1,3,4,5,7,9],"target":8},{"values":[3,4,5,6,7,9],"target":12},{"values":[1,2,3,4,5,9],"target":7},{"values":[1,3,4,5,6,7],"target":8},{"values":[1,3,4,5,6,7],"target":9},{"values":[1,2,3,4,7,8],"target":6},{"values":[1,2,4,5,7,9],"target":7},{"values":[2,3,4,5,7,8],"target":9},{"values":[2,3,5,6,7,9],"target":10},{"values":[2,3,4,5,7,8],"target":10},{"values":[2,4,5,6,8,9],"target":12},{"values":[1,2,3,5,6,8],"target":6},{"values":[1,2,4,5,8,9],"target":7},{"values":[1,2,4,5,7,9],"target":8},{"values":[1,2,3,6,7,8],"target":9},{"values":[1,3,5,7,8,9],"target":9},{"values":[1,2,4,5,7,9],"target":10},{"values":[3,4,5,6,8,9],"target":12},{"values":[2,4,6,7,8,9],"target":12},{"values":[1,2,3,4,7,9],"target":6},{"values":[1,3,5,6,7,8],"target":9},{"values":[1,2,6,7,8,9],"target":10},{"values":[1,2,4,5,6,8],"target":7},{"values":[1,3,6,7,8,9],"target":10},{"values":[1,3,4,5,7,8],"target":9},{"values":[2,4,5,6,7,8],"target":11},{"values":[1,3,5,6,8,9],"target":9},{"values":[1,3,4,5,8,9],"target":8},{"values":[2,3,4,5,8,9],"target":10},{"values":[1,2,3,4,5,9],"target":8},{"values":[1,2,3,6,7,8],"target":10},{"values":[1,2,4,5,8,9],"target":8},{"values":[1,3,5,6,7,9],"target":9},{"values":[1,2,3,4,5,8],"target":6},{"values":[1,3,4,6,7,9],"target":10},{"values":[2,3,5,7,8,9],"target":12},{"values":[2,3,4,5,7,9],"target":9},{"values":[2,3,6,7,8,9],"target":11},{"values":[2,3,5,6,7,8],"target":11},{"values":[1,3,4,5,7,8],"target":10},{"values":[1,2,5,7,8,9],"target":8},{"values":[1,2,3,5,6,8],"target":8},{"values":[1,5,6,7,8,9],"target":12},{"values":[1,3,5,7,8,9],"target":11},{"values":[2,3,6,7,8,9],"target":12},{"values":[1,2,4,6,7,9],"target":7},{"values":[1,2,3,4,5,9],"target":9},{"values":[1,3,5,6,8,9],"target":10},{"values":[1,2,4,5,8,9],"target":10},{"values":[1,2,3,4,5,6],"target":6},{"values":[1,2,5,6,8,9],"target":8},{"values":[2,3,5,6,7,9],"target":11},{"values":[1,2,3,6,7,9],"target":6},{"values":[1,2,4,6,8,9],"target":9},{"values":[2,3,4,5,7,8],"target":11},{"values":[1,2,5,6,8,9],"target":9},{"values":[1,2,3,6,7,8],"target":12},{"values":[1,4,5,7,8,9],"target":10},{"values":[1,3,4,5,6,7],"target":10},{"values":[1,2,3,5,6,9],"target":6},{"values":[1,2,3,4,5,9],"target":10},{"values":[1,2,3,4,5,6],"target":7},{"values":[1,2,4,6,7,9],"target":9},{"values":[1,3,6,7,8,9],"target":11},{"values":[2,3,4,5,6,7],"target":9},{"values":[1,2,3,4,5,6],"target":8},{"values":[2,3,5,6,8,9],"target":10},{"values":[1,3,6,7,8,9],"target":12},{"values":[2,4,5,6,7,8],"target":12},{"values":[1,2,5,7,8,9],"target":10},{"values":[1,3,4,5,7,8],"target":11},{"values":[1,2,4,7,8,9],"target":7},{"values":[1,4,5,6,8,9],"target":10},{"values":[1,3,4,6,7,8],"target":8},{"values":[2,3,5,6,7,9],"target":12},{"values":[1,2,4,7,8,9],"target":10},{"values":[3,4,5,7,8,9],"target":12},{"values":[1,2,3,5,6,7],"target":6},{"values":[2,4,5,7,8,9],"target":11},{"values":[1,2,4,7,8,9],"target":11},{"values":[1,2,3,5,7,8],"target":6},{"values":[1,2,5,6,7,8],"target":9},{"values":[1,2,4,5,7,8],"target":7}],"hard":[{"values":[1,2,4,9,12,13,15,16,18],"target":23,"evenSum":22},{"values":[4,5,6,7,8,10,14,19,20],"target":29,"evenSum":10},{"values":[1,2,4,6,13,14,15,17,19],"target":21,"evenSum":20},{"values":[2,4,5,7,9,12,14,15,16],"target":21,"evenSum":6},{"values":[2,3,4,5,6,9,14,16,19],"target":25,"evenSum":6},{"values":[4,5,7,10,11,14,16,19,20],"target":25,"evenSum":20},{"values":[2,4,5,8,10,11,13,16,18],"target":17,"evenSum":6},{"values":[2,7,8,9,10,11,12,13,20],"target":21,"evenSum":14},{"values":[2,5,7,8,13,14,18,19,20],"target":27,"evenSum":20},{"values":[2,4,6,8,11,15,17,18,20],"target":21,"evenSum":6},{"values":[4,5,6,7,12,14,15,16,18],"target":25,"evenSum":10},{"values":[4,5,7,8,9,10,13,17,20],"target":29,"evenSum":24},{"values":[3,4,5,8,11,12,14,18,20],"target":27,"evenSum":24},{"values":[3,4,5,11,12,13,14,15,16],"target":21,"evenSum":18},{"values":[5,6,8,11,12,13,15,16,18],"target":31,"evenSum":26},{"values":[1,6,8,9,11,12,14,16,19],"target":29,"evenSum":28},{"values":[5,7,8,13,14,15,17,18,20],"target":33,"evenSum":28},{"values":[2,5,7,9,13,14,16,18,19],"target":25,"evenSum":20},{"values":[1,2,3,5,7,8,11,12,16],"target":15,"evenSum":14},{"values":[1,2,3,7,8,12,15,16,17],"target":21,"evenSum":20},{"values":[5,8,9,10,12,13,14,15,20],"target":33,"evenSum":28},{"values":[4,5,6,8,10,12,16,17,18],"target":27,"evenSum":10},{"values":[2,7,8,10,14,17,18,19,20],"target":29,"evenSum":10},{"values":[1,2,6,9,10,16,17,18,19],"target":25,"evenSum":24},{"values":[3,4,7,8,13,16,18,19,20],"target":29,"evenSum":26},{"values":[3,4,6,8,9,13,15,16,17],"target":23,"evenSum":20},{"values":[3,6,7,10,13,15,16,18,20],"target":31,"evenSum":28},{"values":[1,2,3,5,6,8,9,15,18],"target":15,"evenSum":14},{"values":[1,2,3,6,7,8,10,15,20],"target":11,"evenSum":10},{"values":[2,4,6,9,10,11,13,14,20],"target":19,"evenSum":6},{"values":[2,3,4,5,6,7,9,14,17],"target":19,"evenSum":16},{"values":[1,2,4,6,8,10,11,15,17],"target":21,"evenSum":6},{"values":[4,6,10,11,13,16,18,19,20],"target":33,"evenSum":14},{"values":[2,5,6,8,9,10,11,14,16],"target":19,"evenSum":8},{"values":[3,8,11,15,16,17,18,19,20],"target":37,"evenSum":34},{"values":[3,5,6,7,9,11,14,18,20],"target":23,"evenSum":20},{"values":[3,4,6,7,9,12,13,16,18],"target":19,"evenSum":16},{"values":[1,4,5,6,8,9,18,19,20],"target":15,"evenSum":14},{"values":[1,4,5,6,9,12,13,17,20],"target":19,"evenSum":18},{"values":[1,2,6,7,10,15,16,17,20],"target":37,"evenSum":36},{"values":[1,2,3,6,8,13,15,16,20],"target":27,"evenSum":26},{"values":[4,5,6,7,8,11,13,16,17],"target":25,"evenSum":20},{"values":[4,5,6,7,9,10,11,16,19],"target":25,"evenSum":20},{"values":[2,4,5,6,10,11,17,18,19],"target":25,"evenSum":6},{"values":[1,6,8,11,12,14,15,16,17],"target":29,"evenSum":28},{"values":[3,4,8,9,10,13,14,16,18],"target":31,"evenSum":28},{"values":[1,3,6,9,13,15,17,18,19],"target":25,"evenSum":24},{"values":[3,4,5,8,10,11,17,19,20],"target":31,"evenSum":28},{"values":[4,5,8,9,15,16,17,18,19],"target":29,"evenSum":12},{"values":[3,5,7,10,11,14,17,19,20],"target":27,"evenSum":24},{"values":[4,5,6,7,11,12,14,15,20],"target":29,"evenSum":24},{"values":[3,7,8,10,11,12,17,19,20],"target":31,"evenSum":28},{"values":[3,4,5,11,12,14,15,16,17],"target":23,"evenSum":20},{"values":[2,4,6,11,13,14,15,16,17],"target":21,"evenSum":6},{"values":[2,3,6,9,12,13,14,16,18],"target":21,"evenSum":8},{"values":[3,5,8,9,11,13,14,17,18],"target":25,"evenSum":22},{"values":[5,6,7,8,13,14,15,16,18],"target":31,"evenSum":26},{"values":[5,6,7,10,12,13,16,17,20],"target":35,"evenSum":30},{"values":[1,4,6,7,10,11,13,18,19],"target":23,"evenSum":22},{"values":[1,4,5,6,8,11,12,16,20],"target":17,"evenSum":16},{"values":[3,7,8,10,12,13,15,16,19],"target":25,"evenSum":22},{"values":[6,9,11,12,13,15,16,18,20],"target":33,"evenSum":24},{"values":[1,5,8,10,11,12,15,19,20],"target":31,"evenSum":30},{"values":[2,3,4,6,8,9,10,11,19],"target":15,"evenSum":6},{"values":[3,4,7,10,11,12,13,17,20],"target":27,"evenSum":24},{"values":[1,4,6,10,11,14,17,19,20],"target":27,"evenSum":26},{"values":[1,4,5,6,12,13,15,16,18],"target":21,"evenSum":20},{"values":[3,4,5,6,7,10,12,14,15],"target":23,"evenSum":20},{"values":[2,3,4,5,6,7,10,11,17],"target":15,"evenSum":12},{"values":[1,2,4,6,7,15,16,17,19],"target":23,"evenSum":22},{"values":[2,7,10,11,12,13,14,16,18],"target":25,"evenSum":18},{"values":[1,2,3,5,10,14,16,18,19],"target":21,"evenSum":20},{"values":[1,2,4,9,10,12,15,18,19],"target":21,"evenSum":20},{"values":[3,4,8,13,16,17,18,19,20],"target":37,"evenSum":34},{"values":[4,7,9,10,11,14,15,16,18],"target":27,"evenSum":20},{"values":[1,2,3,4,6,10,12,15,16],"target":21,"evenSum":20},{"values":[3,4,7,9,11,13,14,15,20],"target":27,"evenSum":24},{"values":[3,6,8,12,13,14,18,19,20],"target":33,"evenSum":30},{"values":[3,4,6,9,10,12,14,17,18],"target":31,"evenSum":28},{"values":[1,2,4,5,11,14,15,16,17],"target":17,"evenSum":16},{"values":[1,2,4,5,9,10,13,16,18],"target":19,"evenSum":18},{"values":[2,3,8,9,12,13,14,15,20],"target":23,"evenSum":10},{"values":[2,5,6,8,13,14,16,18,20],"target":29,"evenSum":16},{"values":[1,2,6,7,9,10,11,19,20],"target":23,"evenSum":22},{"values":[5,6,7,8,12,13,14,16,19],"target":29,"evenSum":24},{"values":[1,2,3,6,8,11,12,16,19],"target":23,"evenSum":22},{"values":[1,2,3,5,6,7,8,13,14],"target":11,"evenSum":10},{"values":[2,3,4,12,13,17,18,19,20],"target":25,"evenSum":6},{"values":[2,3,4,6,8,13,16,17,20],"target":23,"evenSum":6},{"values":[3,7,8,9,11,12,13,17,19],"target":23,"evenSum":20},{"values":[1,4,6,8,11,16,18,19,20],"target":35,"evenSum":34},{"values":[2,4,5,9,11,13,15,17,18],"target":29,"evenSum":20},{"values":[1,3,4,8,13,16,18,19,20],"target":23,"evenSum":22},{"values":[1,3,4,8,11,12,13,18,19],"target":23,"evenSum":22},{"values":[1,4,6,7,10,12,13,16,18],"target":21,"evenSum":20},{"values":[2,6,12,13,14,15,16,17,19],"target":31,"evenSum":14},{"values":[2,6,7,8,11,14,15,19,20],"target":27,"evenSum":8},{"values":[1,3,5,10,11,14,17,18,20],"target":29,"evenSum":28},{"values":[1,2,5,9,10,11,13,16,19],"target":27,"evenSum":26},{"values":[2,4,5,6,9,10,11,13,20],"target":17,"evenSum":6}],"oni":[{"values":[2,4,5,6,9,10,13,15,16],"targets":[19,29]},{"values":[1,4,6,7,12,13,14,15,16],"targets":[25,27]},{"values":[2,3,4,6,7,8,10,15,20],"targets":[18,24]},{"values":[3,6,9,10,11,16,17,18,19],"targets":[34,35]},{"values":[3,5,6,8,12,13,14,17,20],"targets":[30,32]},{"values":[6,7,10,11,13,15,16,19,20],"targets":[35,39]},{"values":[1,2,4,5,9,13,14,16,19],"targets":[24,29]},{"values":[2,3,5,7,11,13,16,17,20],"targets":[30,31]},{"values":[1,2,4,8,10,13,14,18,20],"targets":[26,28]},{"values":[3,6,8,10,11,13,14,18,19],"targets":[29,31]},{"values":[2,4,7,8,9,10,11,15,18],"targets":[23,25]},{"values":[1,4,5,6,7,9,12,15,19],"targets":[23,24]},{"values":[2,4,5,6,9,10,11,15,19],"targets":[23,27]},{"values":[1,2,7,8,10,12,13,14,20],"targets":[25,30]},{"values":[1,2,3,10,12,15,17,18,19],"targets":[28,34]},{"values":[1,2,7,9,12,13,16,19,20],"targets":[28,35]},{"values":[3,6,10,12,13,14,15,16,19],"targets":[30,36]},{"values":[3,6,7,11,14,16,17,18,20],"targets":[33,39]},{"values":[1,2,3,4,6,10,14,15,20],"targets":[22,23]},{"values":[2,4,7,10,11,13,14,15,20],"targets":[27,30]},{"values":[5,7,8,10,15,16,17,19,20],"targets":[35,37]},{"values":[1,2,6,9,10,11,15,16,18],"targets":[23,32]},{"values":[1,3,9,10,15,16,17,18,20],"targets":[29,37]},{"values":[1,3,5,9,10,11,12,15,18],"targets":[23,25]},{"values":[1,4,6,7,11,13,15,17,18],"targets":[26,31]},{"values":[3,5,7,9,13,14,15,16,17],"targets":[29,31]},{"values":[1,2,9,11,12,14,15,16,17],"targets":[25,35]},{"values":[1,2,6,10,11,13,14,17,20],"targets":[27,30]},{"values":[3,5,9,12,14,15,17,18,19],"targets":[31,39]},{"values":[1,5,11,13,14,15,17,19,20],"targets":[36,39]},{"values":[1,2,4,9,13,14,16,17,20],"targets":[27,30]},{"values":[3,4,6,8,11,13,16,17,19],"targets":[23,34]},{"values":[1,2,4,6,7,12,13,16,20],"targets":[22,24]},{"values":[1,2,7,11,12,13,15,17,20],"targets":[26,32]},{"values":[2,3,6,9,11,16,17,19,20],"targets":[30,36]},{"values":[2,6,8,10,11,13,14,18,20],"targets":[27,37]},{"values":[3,6,7,8,10,13,14,16,17],"targets":[28,31]},{"values":[3,4,7,9,10,15,16,17,18],"targets":[26,32]},{"values":[1,4,6,7,8,9,11,12,20],"targets":[23,26]},{"values":[3,5,6,7,8,9,11,14,17],"targets":[21,27]},{"values":[4,5,9,10,13,14,15,17,20],"targets":[31,35]},{"values":[2,3,7,11,12,14,17,18,20],"targets":[27,38]},{"values":[1,8,11,14,16,17,18,19,20],"targets":[39,42]},{"values":[2,5,9,10,11,12,15,17,19],"targets":[29,34]},{"values":[1,2,3,8,12,13,14,15,17],"targets":[24,26]},{"values":[1,4,5,8,12,13,14,17,20],"targets":[23,32]},{"values":[2,3,7,9,12,15,16,17,18],"targets":[30,32]},{"values":[2,5,7,9,11,12,15,19,20],"targets":[26,34]},{"values":[1,2,8,9,10,12,14,15,16],"targets":[23,28]},{"values":[1,7,9,12,13,14,15,16,17],"targets":[28,35]},{"values":[1,5,8,10,11,12,15,18,20],"targets":[29,30]},{"values":[1,6,9,13,14,17,18,19,20],"targets":[32,41]},{"values":[2,3,7,10,13,14,16,17,18],"targets":[29,31]},{"values":[1,3,5,8,13,14,18,19,20],"targets":[26,37]},{"values":[1,2,3,4,5,7,10,15,20],"targets":[20,23]},{"values":[1,4,6,7,8,9,10,15,20],"targets":[19,27]},{"values":[3,6,8,11,12,17,18,19,20],"targets":[33,39]},{"values":[3,5,8,10,12,13,14,15,19],"targets":[31,33]},{"values":[2,5,8,9,10,13,14,17,19],"targets":[27,30]},{"values":[1,3,8,10,12,13,14,16,19],"targets":[28,33]},{"values":[1,2,4,8,9,12,13,14,18],"targets":[25,26]},{"values":[1,4,7,8,9,10,14,19,20],"targets":[27,29]},{"values":[3,5,6,7,9,10,12,18,20],"targets":[26,30]},{"values":[1,4,5,6,7,9,12,16,20],"targets":[20,28]},{"values":[1,4,9,10,11,13,14,17,19],"targets":[27,30]},{"values":[3,5,11,12,14,16,17,19,20],"targets":[35,37]},{"values":[3,4,5,10,12,13,14,17,19],"targets":[29,31]},{"values":[2,4,6,7,9,10,14,16,19],"targets":[23,31]},{"values":[1,2,3,4,8,11,12,14,18],"targets":[19,25]},{"values":[4,6,7,11,12,15,17,19,20],"targets":[32,37]},{"values":[1,2,3,5,7,8,11,13,17],"targets":[18,22]},{"values":[1,6,7,10,11,12,14,17,18],"targets":[27,32]},{"values":[1,2,3,5,9,11,12,15,17],"targets":[19,24]},{"values":[1,3,6,8,11,12,14,17,18],"targets":[25,27]},{"values":[1,2,3,7,10,13,15,18,20],"targets":[26,31]},{"values":[4,5,7,8,10,11,12,16,20],"targets":[26,30]},{"values":[2,6,8,9,10,13,14,15,20],"targets":[27,32]},{"values":[1,2,3,4,11,13,14,18,19],"targets":[26,28]},{"values":[3,4,5,7,9,10,11,18,20],"targets":[21,30]},{"values":[3,11,12,13,16,17,18,19,20],"targets":[41,43]},{"values":[3,4,5,9,10,12,15,16,20],"targets":[25,32]},{"values":[1,6,9,10,11,12,13,15,20],"targets":[28,31]},{"values":[2,3,6,7,9,11,13,19,20],"targets":[24,27]},{"values":[1,2,4,5,9,13,17,18,19],"targets":[22,25]},{"values":[1,6,7,9,11,13,17,19,20],"targets":[32,35]},{"values":[3,7,9,10,12,13,14,15,18],"targets":[29,33]},{"values":[1,3,5,6,7,11,14,17,20],"targets":[23,30]},{"values":[1,2,3,4,5,6,11,14,20],"targets":[12,25]},{"values":[2,8,9,11,12,13,15,16,19],"targets":[32,35]},{"values":[1,6,7,8,11,12,14,16,20],"targets":[24,32]},{"values":[1,2,3,5,9,14,16,17,18],"targets":[23,25]},{"values":[1,7,9,12,13,14,15,16,20],"targets":[29,38]},{"values":[2,4,5,6,7,11,12,17,20],"targets":[26,27]},{"values":[1,3,4,5,9,10,16,18,19],"targets":[25,27]},{"values":[5,8,10,11,14,15,17,18,19],"targets":[35,36]},{"values":[2,3,5,6,9,11,13,16,19],"targets":[25,28]},{"values":[2,4,7,12,14,15,16,18,20],"targets":[29,39]},{"values":[1,6,7,10,12,13,14,15,20],"targets":[29,32]},{"values":[1,2,7,8,9,11,12,15,16],"targets":[20,30]},{"values":[2,5,6,7,8,11,13,15,19],"targets":[21,29]}],"kiwami":[{"values":[2,4,5,6,9,10,13,15,16],"offsets":[10,3],"targets":[19,29,32],"counts":[3,4,3]},{"values":[1,4,6,7,12,13,14,15,16],"offsets":[2,9],"targets":[25,27,36],"counts":[3,3,3]},{"values":[2,3,4,6,7,8,10,15,20],"offsets":[6,9],"targets":[18,24,33],"counts":[3,3,3]},{"values":[3,6,9,10,11,16,17,18,19],"offsets":[1,5],"targets":[34,35,40],"counts":[3,3,3]},{"values":[3,5,6,8,12,13,14,17,20],"offsets":[2,4],"targets":[30,32,36],"counts":[3,3,3]},{"values":[6,7,10,11,13,15,16,19,20],"offsets":[4,4],"targets":[35,39,43],"counts":[3,4,3]},{"values":[1,2,4,5,9,13,14,16,19],"offsets":[5,1],"targets":[24,29,30],"counts":[3,3,3]},{"values":[2,3,5,7,11,13,16,17,20],"offsets":[1,2],"targets":[30,31,33],"counts":[3,3,3]},{"values":[1,2,4,8,10,13,14,18,20],"offsets":[2,8],"targets":[26,28,36],"counts":[3,3,3]},{"values":[3,6,8,10,11,13,14,18,19],"offsets":[2,11],"targets":[29,31,42],"counts":[3,3,3]},{"values":[2,4,7,8,9,10,11,15,18],"offsets":[2,11],"targets":[23,25,36],"counts":[3,3,3]},{"values":[1,4,5,6,7,9,12,15,19],"offsets":[1,7],"targets":[23,24,31],"counts":[3,3,3]},{"values":[2,4,5,6,9,10,11,15,19],"offsets":[4,4],"targets":[23,27,31],"counts":[3,3,3]},{"values":[1,2,7,8,10,12,13,14,20],"offsets":[5,2],"targets":[25,30,32],"counts":[3,3,3]},{"values":[1,2,3,10,12,15,17,18,19],"offsets":[6,1],"targets":[28,34,35],"counts":[3,3,3]},{"values":[1,2,7,9,12,13,16,19,20],"offsets":[7,1],"targets":[28,35,36],"counts":[3,3,3]},{"values":[3,6,10,12,13,14,15,16,19],"offsets":[6,6],"targets":[30,36,42],"counts":[3,3,3]},{"values":[3,6,7,11,14,16,17,18,20],"offsets":[6,1],"targets":[33,39,40],"counts":[3,3,4]},{"values":[1,2,3,4,6,10,14,15,20],"offsets":[1,7],"targets":[22,23,30],"counts":[3,3,3]},{"values":[2,4,7,10,11,13,14,15,20],"offsets":[3,9],"targets":[27,30,39],"counts":[3,3,3]},{"values":[5,7,8,10,15,16,17,19,20],"offsets":[2,8],"targets":[35,37,45],"counts":[3,3,3]},{"values":[1,2,6,9,10,11,15,16,18],"offsets":[9,1],"targets":[23,32,33],"counts":[3,3,3]},{"values":[1,3,9,10,15,16,17,18,20],"offsets":[8,6],"targets":[29,37,43],"counts":[3,3,3]},{"values":[1,3,5,9,10,11,12,15,18],"offsets":[2,11],"targets":[23,25,36],"counts":[3,3,3]},{"values":[1,4,6,7,11,13,15,17,18],"offsets":[5,4],"targets":[26,31,35],"counts":[3,3,4]},{"values":[3,5,7,9,13,14,15,16,17],"offsets":[2,8],"targets":[29,31,39],"counts":[4,3,3]},{"values":[1,2,9,11,12,14,15,16,17],"offsets":[10,2],"targets":[25,35,37],"counts":[3,3,3]},{"values":[1,2,6,10,11,13,14,17,20],"offsets":[3,7],"targets":[27,30,37],"counts":[3,3,3]},{"values":[3,5,9,12,14,15,17,18,19],"offsets":[8,3],"targets":[31,39,42],"counts":[3,3,3]},{"values":[1,5,11,13,14,15,17,19,20],"offsets":[3,1],"targets":[36,39,40],"counts":[3,3,3]},{"values":[1,2,4,9,13,14,16,17,20],"offsets":[3,9],"targets":[27,30,39],"counts":[3,3,3]},{"values":[3,4,6,8,11,13,16,17,19],"offsets":[11,6],"targets":[23,34,40],"counts":[3,3,3]},{"values":[1,2,4,6,7,12,13,16,20],"offsets":[2,11],"targets":[22,24,35],"counts":[3,3,3]},{"values":[1,2,7,11,12,13,15,17,20],"offsets":[6,8],"targets":[26,32,40],"counts":[3,3,3]},{"values":[2,3,6,9,11,16,17,19,20],"offsets":[6,1],"targets":[30,36,37],"counts":[3,3,3]},{"values":[2,6,8,10,11,13,14,18,20],"offsets":[10,1],"targets":[27,37,38],"counts":[3,4,3]},{"values":[3,6,7,8,10,13,14,16,17],"offsets":[3,4],"targets":[28,31,35],"counts":[3,4,3]},{"values":[3,4,7,9,10,15,16,17,18],"offsets":[6,9],"targets":[26,32,41],"counts":[3,3,3]},{"values":[1,4,6,7,8,9,11,12,20],"offsets":[3,3],"targets":[23,26,29],"counts":[3,3,3]},{"values":[3,5,6,7,8,9,11,14,17],"offsets":[6,5],"targets":[21,27,32],"counts":[3,4,3]},{"values":[4,5,9,10,13,14,15,17,20],"offsets":[4,6],"targets":[31,35,41],"counts":[3,3,3]},{"values":[2,3,7,11,12,14,17,18,20],"offsets":[11,1],"targets":[27,38,39],"counts":[3,3,3]},{"values":[1,8,11,14,16,17,18,19,20],"offsets":[3,1],"targets":[39,42,43],"counts":[3,3,3]},{"values":[2,5,9,10,11,12,15,17,19],"offsets":[5,3],"targets":[29,34,37],"counts":[3,4,3]},{"values":[1,2,3,8,12,13,14,15,17],"offsets":[2,9],"targets":[24,26,35],"counts":[3,3,3]},{"values":[1,4,5,8,12,13,14,17,20],"offsets":[9,7],"targets":[23,32,39],"counts":[3,3,3]},{"values":[2,3,7,9,12,15,16,17,18],"offsets":[2,5],"targets":[30,32,37],"counts":[3,3,4]},{"values":[2,5,7,9,11,12,15,19,20],"offsets":[8,6],"targets":[26,34,40],"counts":[3,3,3]},{"values":[1,2,8,9,10,12,14,15,16],"offsets":[5,8],"targets":[23,28,36],"counts":[3,3,3]},{"values":[1,7,9,12,13,14,15,16,17],"offsets":[7,6],"targets":[28,35,41],"counts":[3,3,3]},{"values":[1,5,8,10,11,12,15,18,20],"offsets":[1,11],"targets":[29,30,41],"counts":[3,3,3]},{"values":[1,6,9,13,14,17,18,19,20],"offsets":[9,3],"targets":[32,41,44],"counts":[3,3,3]},{"values":[2,3,7,10,13,14,16,17,18],"offsets":[2,9],"targets":[29,31,40],"counts":[3,3,3]},{"values":[1,3,5,8,13,14,18,19,20],"offsets":[11,1],"targets":[26,37,38],"counts":[3,3,3]},{"values":[1,2,3,4,5,7,10,15,20],"offsets":[3,1],"targets":[20,23,24],"counts":[3,3,3]},{"values":[1,4,6,7,8,9,10,15,20],"offsets":[8,7],"targets":[19,27,34],"counts":[3,3,3]},{"values":[3,6,8,11,12,17,18,19,20],"offsets":[6,3],"targets":[33,39,42],"counts":[3,3,3]},{"values":[3,5,8,10,12,13,14,15,19],"offsets":[2,2],"targets":[31,33,35],"counts":[3,3,4]},{"values":[2,5,8,9,10,13,14,17,19],"offsets":[3,10],"targets":[27,30,40],"counts":[4,3,3]},{"values":[1,3,8,10,12,13,14,16,19],"offsets":[5,2],"targets":[28,33,35],"counts":[3,3,3]},{"values":[1,2,4,8,9,12,13,14,18],"offsets":[1,4],"targets":[25,26,30],"counts":[3,3,3]},{"values":[1,4,7,8,9,10,14,19,20],"offsets":[2,7],"targets":[27,29,36],"counts":[3,3,3]},{"values":[3,5,6,7,9,10,12,18,20],"offsets":[4,4],"targets":[26,30,34],"counts":[3,3,3]},{"values":[1,4,5,6,7,9,12,16,20],"offsets":[8,4],"targets":[20,28,32],"counts":[3,3,3]},{"values":[1,4,9,10,11,13,14,17,19],"offsets":[3,11],"targets":[27,30,41],"counts":[3,3,3]},{"values":[3,5,11,12,14,16,17,19,20],"offsets":[2,8],"targets":[35,37,45],"counts":[3,3,3]},{"values":[3,4,5,10,12,13,14,17,19],"offsets":[2,6],"targets":[29,31,37],"counts":[3,3,3]},{"values":[2,4,6,7,9,10,14,16,19],"offsets":[8,2],"targets":[23,31,33],"counts":[3,3,3]},{"values":[1,2,3,4,8,11,12,14,18],"offsets":[6,4],"targets":[19,25,29],"counts":[3,3,3]},{"values":[4,6,7,11,12,15,17,19,20],"offsets":[5,5],"targets":[32,37,42],"counts":[3,3,3]},{"values":[1,2,3,5,7,8,11,13,17],"offsets":[4,5],"targets":[18,22,27],"counts":[3,4,3]},{"values":[1,6,7,10,11,12,14,17,18],"offsets":[5,5],"targets":[27,32,37],"counts":[3,3,3]},{"values":[1,2,3,5,9,11,12,15,17],"offsets":[5,8],"targets":[19,24,32],"counts":[3,3,3]},{"values":[1,3,6,8,11,12,14,17,18],"offsets":[2,11],"targets":[25,27,38],"counts":[3,3,3]},{"values":[1,2,3,7,10,13,15,18,20],"offsets":[5,1],"targets":[26,31,32],"counts":[3,3,3]},{"values":[4,5,7,8,10,11,12,16,20],"offsets":[4,7],"targets":[26,30,37],"counts":[3,3,3]},{"values":[2,6,8,9,10,13,14,15,20],"offsets":[5,6],"targets":[27,32,38],"counts":[3,4,3]},{"values":[1,2,3,4,11,13,14,18,19],"offsets":[2,3],"targets":[26,28,31],"counts":[3,3,3]},{"values":[3,4,5,7,9,10,11,18,20],"offsets":[9,6],"targets":[21,30,36],"counts":[3,4,3]},{"values":[3,11,12,13,16,17,18,19,20],"offsets":[2,2],"targets":[41,43,45],"counts":[4,3,3]},{"values":[3,4,5,9,10,12,15,16,20],"offsets":[7,5],"targets":[25,32,37],"counts":[3,3,3]},{"values":[1,6,9,10,11,12,13,15,20],"offsets":[3,7],"targets":[28,31,38],"counts":[3,4,3]},{"values":[2,3,6,7,9,11,13,19,20],"offsets":[3,12],"targets":[24,27,39],"counts":[3,3,3]},{"values":[1,2,4,5,9,13,17,18,19],"offsets":[3,16],"targets":[22,25,41],"counts":[3,3,3]},{"values":[1,6,7,9,11,13,17,19,20],"offsets":[3,1],"targets":[32,35,36],"counts":[3,3,3]},{"values":[3,7,9,10,12,13,14,15,18],"offsets":[4,6],"targets":[29,33,39],"counts":[3,3,4]},{"values":[1,3,5,6,7,11,14,17,20],"offsets":[7,1],"targets":[23,30,31],"counts":[3,3,3]},{"values":[1,2,3,4,5,6,11,14,20],"offsets":[13,4],"targets":[12,25,29],"counts":[3,3,3]},{"values":[2,8,9,11,12,13,15,16,19],"offsets":[3,3],"targets":[32,35,38],"counts":[4,3,3]},{"values":[1,6,7,8,11,12,14,16,20],"offsets":[8,7],"targets":[24,32,39],"counts":[3,3,3]},{"values":[1,2,3,5,9,14,16,17,18],"offsets":[2,12],"targets":[23,25,37],"counts":[3,3,3]},{"values":[1,7,9,12,13,14,15,16,20],"offsets":[9,2],"targets":[29,38,40],"counts":[3,3,3]},{"values":[2,4,5,6,7,11,12,17,20],"offsets":[1,4],"targets":[26,27,31],"counts":[3,3,3]},{"values":[1,3,4,5,9,10,16,18,19],"offsets":[2,6],"targets":[25,27,33],"counts":[3,3,3]},{"values":[5,8,10,11,14,15,17,18,19],"offsets":[1,10],"targets":[35,36,46],"counts":[3,4,3]},{"values":[2,3,5,6,9,11,13,16,19],"offsets":[3,3],"targets":[25,28,31],"counts":[3,3,3]},{"values":[2,4,7,12,14,15,16,18,20],"offsets":[10,1],"targets":[29,39,40],"counts":[3,3,3]},{"values":[1,6,7,10,12,13,14,15,20],"offsets":[3,5],"targets":[29,32,37],"counts":[3,3,3]},{"values":[1,2,7,8,9,11,12,15,16],"offsets":[10,1],"targets":[20,30,31],"counts":[3,3,3]},{"values":[2,5,6,7,8,11,13,15,19],"offsets":[8,7],"targets":[21,29,36],"counts":[3,3,3]}]};
let pathDifficulty=['easy','hard','oni','kiwami'].includes(params.get('difficulty'))?params.get('difficulty'):'normal';
const pathDate=sumDate,invalidPathLink=invalidSumLink;
const gardenDate=sumDate;
const pathLabels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'},pathLevels={"easy":[{"size":3,"start":0,"goal":2,"marks":[]},{"size":3,"start":0,"goal":4,"marks":[]},{"size":3,"start":0,"goal":6,"marks":[]},{"size":3,"start":0,"goal":8,"marks":[]},{"size":3,"start":2,"goal":0,"marks":[]},{"size":3,"start":2,"goal":4,"marks":[]},{"size":3,"start":2,"goal":6,"marks":[]},{"size":3,"start":2,"goal":8,"marks":[]},{"size":3,"start":4,"goal":0,"marks":[]},{"size":3,"start":4,"goal":2,"marks":[]},{"size":3,"start":4,"goal":6,"marks":[]},{"size":3,"start":4,"goal":8,"marks":[]},{"size":3,"start":6,"goal":0,"marks":[]},{"size":3,"start":6,"goal":2,"marks":[]},{"size":3,"start":6,"goal":4,"marks":[]},{"size":3,"start":6,"goal":8,"marks":[]},{"size":3,"start":8,"goal":0,"marks":[]},{"size":3,"start":8,"goal":2,"marks":[]},{"size":3,"start":8,"goal":4,"marks":[]},{"size":3,"start":8,"goal":6,"marks":[]}],"hard":[{"size":4,"start":0,"goal":12,"marks":[4,8,5]},{"size":4,"start":3,"goal":0,"marks":[2,1,7]},{"size":4,"start":15,"goal":3,"marks":[11,6,10]},{"size":4,"start":12,"goal":15,"marks":[13,10,8]},{"size":4,"start":3,"goal":15,"marks":[7,9,5]},{"size":4,"start":15,"goal":12,"marks":[14,5,10]},{"size":4,"start":12,"goal":0,"marks":[8,6,13]},{"size":4,"start":0,"goal":3,"marks":[1,10,8]},{"size":4,"start":12,"goal":0,"marks":[3,10,4]},{"size":4,"start":0,"goal":3,"marks":[14,9,2]},{"size":4,"start":3,"goal":15,"marks":[10,9,11]},{"size":4,"start":15,"goal":12,"marks":[8,5,13]},{"size":4,"start":15,"goal":3,"marks":[1,5,7]},{"size":4,"start":12,"goal":15,"marks":[3,6,14]},{"size":4,"start":0,"goal":12,"marks":[11,10,8]},{"size":4,"start":3,"goal":0,"marks":[5,6,2]},{"size":4,"start":0,"goal":12,"marks":[8,9,1]},{"size":4,"start":3,"goal":0,"marks":[1,9,10]},{"size":4,"start":15,"goal":3,"marks":[7,5,10]},{"size":4,"start":12,"goal":15,"marks":[14,6,8]},{"size":4,"start":3,"goal":15,"marks":[11,9,1]},{"size":4,"start":15,"goal":12,"marks":[13,5,3]},{"size":4,"start":12,"goal":0,"marks":[4,6,11]},{"size":4,"start":0,"goal":3,"marks":[2,9,5]},{"size":4,"start":12,"goal":0,"marks":[1,6,8]},{"size":4,"start":0,"goal":3,"marks":[11,10,1]},{"size":4,"start":3,"goal":15,"marks":[12,9,7]},{"size":4,"start":15,"goal":12,"marks":[1,5,14]},{"size":4,"start":15,"goal":3,"marks":[2,6,11]},{"size":4,"start":12,"goal":15,"marks":[7,10,13]},{"size":4,"start":0,"goal":12,"marks":[15,9,4]},{"size":4,"start":3,"goal":0,"marks":[13,5,2]},{"size":4,"start":0,"goal":12,"marks":[8,5,11]},{"size":4,"start":3,"goal":0,"marks":[1,6,12]},{"size":4,"start":15,"goal":3,"marks":[7,10,1]},{"size":4,"start":3,"goal":15,"marks":[11,2,1]},{"size":4,"start":15,"goal":12,"marks":[13,11,3]},{"size":4,"start":12,"goal":0,"marks":[4,13,11]},{"size":4,"start":0,"goal":3,"marks":[2,4,14]},{"size":4,"start":12,"goal":0,"marks":[15,1,8]},{"size":4,"start":0,"goal":3,"marks":[8,7,1]},{"size":4,"start":3,"goal":15,"marks":[2,14,7]},{"size":4,"start":15,"goal":3,"marks":[2,9,10]},{"size":4,"start":0,"goal":12,"marks":[9,6,1]},{"size":4,"start":3,"goal":0,"marks":[5,10,11]},{"size":4,"start":15,"goal":3,"marks":[6,9,12]},{"size":4,"start":12,"goal":15,"marks":[10,5,1]},{"size":4,"start":15,"goal":12,"marks":[9,10,7]},{"size":4,"start":12,"goal":0,"marks":[5,9,15]},{"size":4,"start":0,"goal":3,"marks":[6,5,13]},{"size":4,"start":12,"goal":0,"marks":[11,5,9]},{"size":4,"start":0,"goal":3,"marks":[12,6,5]},{"size":4,"start":3,"goal":15,"marks":[1,10,6]},{"size":4,"start":15,"goal":12,"marks":[11,9,10]},{"size":4,"start":15,"goal":3,"marks":[1,2,10]},{"size":4,"start":12,"goal":15,"marks":[3,11,9]},{"size":4,"start":0,"goal":12,"marks":[11,13,5]},{"size":4,"start":3,"goal":0,"marks":[14,4,6]},{"size":4,"start":0,"goal":12,"marks":[9,1,15]},{"size":4,"start":3,"goal":0,"marks":[5,7,8]},{"size":4,"start":12,"goal":15,"marks":[6,5,8]},{"size":4,"start":3,"goal":15,"marks":[9,5,1]},{"size":4,"start":15,"goal":12,"marks":[5,6,3]},{"size":4,"start":12,"goal":0,"marks":[6,10,11]},{"size":4,"start":0,"goal":3,"marks":[10,9,14]},{"size":4,"start":12,"goal":0,"marks":[15,6,10]},{"size":4,"start":0,"goal":3,"marks":[8,10,9]},{"size":4,"start":3,"goal":15,"marks":[14,10,5]},{"size":4,"start":15,"goal":12,"marks":[4,9,6]},{"size":4,"start":15,"goal":3,"marks":[0,6,9]},{"size":4,"start":12,"goal":15,"marks":[2,10,5]},{"size":4,"start":0,"goal":12,"marks":[7,9,6]},{"size":4,"start":3,"goal":0,"marks":[15,5,10]},{"size":4,"start":0,"goal":12,"marks":[10,5,14]},{"size":4,"start":15,"goal":3,"marks":[5,14,13]},{"size":4,"start":12,"goal":15,"marks":[6,8,0]},{"size":4,"start":3,"goal":15,"marks":[9,2,4]},{"size":4,"start":15,"goal":12,"marks":[5,11,1]},{"size":4,"start":12,"goal":0,"marks":[6,13,3]},{"size":4,"start":0,"goal":3,"marks":[10,4,11]},{"size":4,"start":12,"goal":0,"marks":[13,1,10]},{"size":4,"start":0,"goal":3,"marks":[15,11,9]},{"size":4,"start":3,"goal":15,"marks":[8,13,5]},{"size":4,"start":15,"goal":12,"marks":[2,4,6]},{"size":4,"start":15,"goal":3,"marks":[12,1,9]},{"size":4,"start":12,"goal":15,"marks":[4,7,5]},{"size":4,"start":0,"goal":12,"marks":[1,14,6]},{"size":4,"start":3,"goal":0,"marks":[13,12,10]},{"size":4,"start":0,"goal":12,"marks":[10,3,11]},{"size":4,"start":3,"goal":0,"marks":[9,15,12]},{"size":4,"start":15,"goal":3,"marks":[5,12,1]},{"size":4,"start":12,"goal":15,"marks":[6,0,11]},{"size":4,"start":3,"goal":15,"marks":[9,4,8]},{"size":4,"start":15,"goal":12,"marks":[5,2,0]},{"size":4,"start":12,"goal":0,"marks":[6,11,2]},{"size":4,"start":0,"goal":3,"marks":[10,13,7]},{"size":4,"start":12,"goal":0,"marks":[1,5,6]},{"size":4,"start":0,"goal":3,"marks":[11,6,10]},{"size":4,"start":3,"goal":15,"marks":[12,10,9]},{"size":4,"start":15,"goal":12,"marks":[1,9,5]},{"size":4,"start":15,"goal":3,"marks":[8,6,5]},{"size":4,"start":12,"goal":15,"marks":[0,10,6]},{"size":4,"start":0,"goal":12,"marks":[2,9,10]},{"size":4,"start":3,"goal":0,"marks":[8,4,9]},{"size":4,"start":0,"goal":12,"marks":[6,1,3]},{"size":4,"start":3,"goal":0,"marks":[10,7,14]},{"size":4,"start":15,"goal":3,"marks":[9,14,4]},{"size":4,"start":12,"goal":15,"marks":[5,8,3]},{"size":4,"start":3,"goal":15,"marks":[5,2,13]},{"size":4,"start":15,"goal":12,"marks":[6,11,8]},{"size":4,"start":12,"goal":0,"marks":[10,14,15]},{"size":4,"start":0,"goal":3,"marks":[9,8,13]},{"size":4,"start":12,"goal":0,"marks":[11,2,6]},{"size":4,"start":0,"goal":3,"marks":[12,11,10]},{"size":4,"start":3,"goal":15,"marks":[1,13,9]},{"size":4,"start":15,"goal":12,"marks":[11,4,5]},{"size":4,"start":15,"goal":3,"marks":[4,0,5]},{"size":4,"start":12,"goal":15,"marks":[1,3,6]},{"size":4,"start":0,"goal":12,"marks":[3,15,10]},{"size":4,"start":3,"goal":0,"marks":[11,12,9]},{"size":4,"start":0,"goal":12,"marks":[6,3,13]},{"size":4,"start":3,"goal":0,"marks":[10,14,13]},{"size":4,"start":15,"goal":3,"marks":[9,8,0]},{"size":4,"start":12,"goal":15,"marks":[5,1,7]},{"size":4,"start":3,"goal":15,"marks":[5,4,14]},{"size":4,"start":15,"goal":12,"marks":[14,10,6]},{"size":4,"start":12,"goal":0,"marks":[8,9,6]},{"size":4,"start":0,"goal":3,"marks":[1,4,9]},{"size":4,"start":12,"goal":0,"marks":[10,1,4]},{"size":4,"start":0,"goal":3,"marks":[10,11,2]},{"size":4,"start":3,"goal":15,"marks":[5,13,11]},{"size":4,"start":15,"goal":12,"marks":[5,0,13]},{"size":4,"start":15,"goal":3,"marks":[9,0,7]},{"size":4,"start":12,"goal":15,"marks":[6,2,14]},{"size":4,"start":0,"goal":12,"marks":[6,11,8]},{"size":4,"start":3,"goal":0,"marks":[10,9,1]},{"size":4,"start":0,"goal":12,"marks":[8,5,6]},{"size":4,"start":3,"goal":0,"marks":[1,6,9]},{"size":4,"start":15,"goal":3,"marks":[7,14,9]},{"size":4,"start":12,"goal":15,"marks":[14,8,6]},{"size":4,"start":3,"goal":15,"marks":[11,1,5]},{"size":4,"start":15,"goal":12,"marks":[13,7,5]},{"size":4,"start":12,"goal":0,"marks":[4,15,10]},{"size":4,"start":0,"goal":3,"marks":[2,12,10]},{"size":4,"start":12,"goal":0,"marks":[6,7,8]},{"size":4,"start":0,"goal":3,"marks":[9,14,1]},{"size":4,"start":3,"goal":15,"marks":[5,9,7]},{"size":4,"start":15,"goal":12,"marks":[5,9,10]},{"size":4,"start":15,"goal":3,"marks":[9,6,10]},{"size":4,"start":12,"goal":15,"marks":[6,11,9]},{"size":4,"start":0,"goal":12,"marks":[6,13,5]},{"size":4,"start":3,"goal":0,"marks":[9,8,6]},{"size":4,"start":0,"goal":12,"marks":[9,2,10]},{"size":4,"start":3,"goal":0,"marks":[5,15,10]},{"size":4,"start":15,"goal":3,"marks":[6,12,5]},{"size":4,"start":12,"goal":15,"marks":[10,1,5]},{"size":4,"start":3,"goal":15,"marks":[10,4,9]},{"size":4,"start":15,"goal":12,"marks":[9,6,5]},{"size":4,"start":12,"goal":0,"marks":[9,13,10]},{"size":4,"start":0,"goal":3,"marks":[5,4,10]},{"size":4,"start":12,"goal":0,"marks":[6,2,5]},{"size":4,"start":0,"goal":3,"marks":[9,11,6]},{"size":4,"start":3,"goal":15,"marks":[9,12,10]},{"size":4,"start":15,"goal":12,"marks":[6,0,9]},{"size":4,"start":15,"goal":3,"marks":[5,4,6]},{"size":4,"start":12,"goal":15,"marks":[5,2,10]},{"size":4,"start":0,"goal":12,"marks":[6,10,9]},{"size":4,"start":3,"goal":0,"marks":[6,5,1]},{"size":4,"start":0,"goal":12,"marks":[4,5,8]},{"size":4,"start":3,"goal":0,"marks":[2,7,5]},{"size":4,"start":15,"goal":3,"marks":[11,14,7]},{"size":4,"start":12,"goal":15,"marks":[13,4,10]},{"size":4,"start":3,"goal":15,"marks":[7,1,11]},{"size":4,"start":15,"goal":12,"marks":[14,3,9]},{"size":4,"start":12,"goal":0,"marks":[8,15,4]},{"size":4,"start":0,"goal":3,"marks":[1,13,6]},{"size":4,"start":12,"goal":0,"marks":[8,7,4]},{"size":4,"start":0,"goal":3,"marks":[5,10,2]},{"size":4,"start":3,"goal":15,"marks":[7,9,11]},{"size":4,"start":15,"goal":12,"marks":[10,6,13]},{"size":4,"start":15,"goal":3,"marks":[10,8,7]},{"size":4,"start":12,"goal":15,"marks":[9,0,14]},{"size":4,"start":0,"goal":12,"marks":[5,2,8]},{"size":4,"start":3,"goal":0,"marks":[6,7,1]},{"size":4,"start":0,"goal":12,"marks":[5,1,9]},{"size":4,"start":3,"goal":0,"marks":[6,11,5]},{"size":4,"start":15,"goal":3,"marks":[10,12,6]},{"size":4,"start":12,"goal":15,"marks":[9,1,10]},{"size":4,"start":3,"goal":15,"marks":[6,5,10]},{"size":4,"start":15,"goal":12,"marks":[11,10,5]},{"size":4,"start":12,"goal":0,"marks":[13,9,10]},{"size":4,"start":0,"goal":3,"marks":[4,5,8]},{"size":4,"start":12,"goal":0,"marks":[3,5,1]},{"size":4,"start":0,"goal":3,"marks":[14,6,7]},{"size":4,"start":3,"goal":15,"marks":[4,10,14]},{"size":4,"start":15,"goal":12,"marks":[3,9,8]},{"size":4,"start":15,"goal":3,"marks":[13,6,2]},{"size":4,"start":12,"goal":15,"marks":[5,14,11]},{"size":4,"start":0,"goal":12,"marks":[10,8,13]},{"size":4,"start":3,"goal":0,"marks":[8,1,4]},{"size":4,"start":0,"goal":12,"marks":[1,4,3]},{"size":4,"start":3,"goal":0,"marks":[7,2,14]},{"size":4,"start":15,"goal":3,"marks":[14,11,4]},{"size":4,"start":12,"goal":15,"marks":[8,13,3]},{"size":4,"start":3,"goal":15,"marks":[2,7,13]},{"size":4,"start":15,"goal":12,"marks":[11,13,5]},{"size":4,"start":12,"goal":0,"marks":[13,4,10]},{"size":4,"start":0,"goal":3,"marks":[4,2,8]},{"size":4,"start":12,"goal":0,"marks":[3,8,1]},{"size":4,"start":0,"goal":3,"marks":[14,1,7]},{"size":4,"start":3,"goal":15,"marks":[4,7,14]},{"size":4,"start":15,"goal":12,"marks":[3,14,8]},{"size":4,"start":15,"goal":3,"marks":[13,11,2]},{"size":4,"start":12,"goal":15,"marks":[7,9,11]},{"size":4,"start":0,"goal":12,"marks":[15,5,13]},{"size":4,"start":3,"goal":0,"marks":[13,6,4]},{"size":4,"start":0,"goal":12,"marks":[1,9,11]},{"size":4,"start":3,"goal":0,"marks":[7,5,12]},{"size":4,"start":15,"goal":3,"marks":[14,6,1]},{"size":4,"start":12,"goal":15,"marks":[8,6,4]},{"size":4,"start":3,"goal":15,"marks":[2,9,0]},{"size":4,"start":15,"goal":12,"marks":[11,5,2]},{"size":4,"start":12,"goal":0,"marks":[13,10,14]},{"size":4,"start":0,"goal":3,"marks":[4,9,12]},{"size":4,"start":12,"goal":0,"marks":[7,6,1]},{"size":4,"start":0,"goal":3,"marks":[9,2,6]},{"size":4,"start":3,"goal":15,"marks":[9,11,10]},{"size":4,"start":15,"goal":12,"marks":[4,13,9]},{"size":4,"start":15,"goal":3,"marks":[0,7,6]},{"size":4,"start":12,"goal":15,"marks":[2,14,10]},{"size":4,"start":0,"goal":12,"marks":[7,8,9]},{"size":4,"start":3,"goal":0,"marks":[15,1,5]},{"size":4,"start":0,"goal":12,"marks":[5,4,14]},{"size":4,"start":3,"goal":0,"marks":[6,1,9]},{"size":4,"start":15,"goal":3,"marks":[10,7,9]},{"size":4,"start":12,"goal":15,"marks":[9,14,4]},{"size":4,"start":3,"goal":15,"marks":[6,11,0]},{"size":4,"start":15,"goal":12,"marks":[10,13,2]},{"size":4,"start":12,"goal":0,"marks":[9,4,7]},{"size":4,"start":0,"goal":3,"marks":[5,2,15]},{"size":4,"start":12,"goal":0,"marks":[14,8,5]},{"size":4,"start":0,"goal":3,"marks":[9,5,6]},{"size":4,"start":3,"goal":15,"marks":[9,6,10]},{"size":4,"start":15,"goal":12,"marks":[4,10,9]},{"size":4,"start":15,"goal":3,"marks":[0,10,6]},{"size":4,"start":12,"goal":15,"marks":[2,9,10]},{"size":4,"start":0,"goal":12,"marks":[7,5,9]},{"size":4,"start":3,"goal":0,"marks":[15,6,5]},{"size":4,"start":0,"goal":12,"marks":[5,9,14]},{"size":4,"start":3,"goal":0,"marks":[6,9,10]},{"size":4,"start":15,"goal":3,"marks":[10,5,13]},{"size":4,"start":12,"goal":15,"marks":[9,6,0]},{"size":4,"start":3,"goal":15,"marks":[6,9,4]},{"size":4,"start":15,"goal":12,"marks":[10,6,7]},{"size":4,"start":12,"goal":0,"marks":[9,10,15]},{"size":4,"start":0,"goal":3,"marks":[5,9,13]},{"size":4,"start":12,"goal":0,"marks":[10,5,2]},{"size":4,"start":0,"goal":3,"marks":[13,6,11]},{"size":4,"start":3,"goal":15,"marks":[0,10,13]},{"size":4,"start":15,"goal":12,"marks":[7,9,4]},{"size":4,"start":15,"goal":3,"marks":[9,7,1]},{"size":4,"start":12,"goal":15,"marks":[1,14,7]},{"size":4,"start":0,"goal":12,"marks":[3,8,14]},{"size":4,"start":3,"goal":0,"marks":[11,1,8]},{"size":4,"start":0,"goal":12,"marks":[2,8,10]},{"size":4,"start":3,"goal":0,"marks":[11,1,13]},{"size":4,"start":15,"goal":3,"marks":[13,7,0]},{"size":4,"start":12,"goal":15,"marks":[4,10,2]},{"size":4,"start":3,"goal":15,"marks":[1,10,12]},{"size":4,"start":15,"goal":12,"marks":[3,10,5]},{"size":4,"start":12,"goal":0,"marks":[15,9,7]},{"size":4,"start":0,"goal":3,"marks":[12,5,15]},{"size":4,"start":12,"goal":0,"marks":[10,4,3]},{"size":4,"start":0,"goal":3,"marks":[13,2,15]},{"size":4,"start":3,"goal":15,"marks":[0,11,12]},{"size":4,"start":15,"goal":12,"marks":[6,14,0]},{"size":4,"start":15,"goal":3,"marks":[8,11,0]},{"size":4,"start":12,"goal":15,"marks":[1,9,3]},{"size":4,"start":0,"goal":12,"marks":[6,9,11]},{"size":4,"start":3,"goal":0,"marks":[14,5,13]},{"size":4,"start":0,"goal":12,"marks":[7,4,10]},{"size":4,"start":3,"goal":0,"marks":[14,2,13]},{"size":4,"start":15,"goal":3,"marks":[8,7,5]},{"size":4,"start":12,"goal":15,"marks":[5,9,6]},{"size":4,"start":3,"goal":15,"marks":[5,7,9]}],"oni":[{"size":5,"start":0,"goal":24,"marks":[15,8,16]},{"size":5,"start":4,"goal":20,"marks":[1,13,6]},{"size":5,"start":24,"goal":0,"marks":[4,16,8]},{"size":5,"start":20,"goal":4,"marks":[24,11,18]},{"size":5,"start":4,"goal":20,"marks":[23,6,18]},{"size":5,"start":24,"goal":0,"marks":[15,13,16]},{"size":5,"start":20,"goal":4,"marks":[2,18,7]},{"size":5,"start":0,"goal":24,"marks":[14,16,8]},{"size":5,"start":24,"goal":0,"marks":[17,7,22]},{"size":5,"start":20,"goal":4,"marks":[6,13,10]},{"size":5,"start":0,"goal":24,"marks":[7,16,1]},{"size":5,"start":4,"goal":20,"marks":[18,6,9]},{"size":5,"start":20,"goal":4,"marks":[17,7,21]},{"size":5,"start":0,"goal":24,"marks":[16,13,5]},{"size":5,"start":4,"goal":20,"marks":[18,7,13]},{"size":5,"start":24,"goal":0,"marks":[16,8,17]},{"size":5,"start":0,"goal":24,"marks":[23,3,7]},{"size":5,"start":4,"goal":20,"marks":[15,19,12]},{"size":5,"start":24,"goal":0,"marks":[1,20,17]},{"size":5,"start":20,"goal":4,"marks":[9,0,12]},{"size":5,"start":4,"goal":20,"marks":[21,5,7]},{"size":5,"start":24,"goal":0,"marks":[5,3,12]},{"size":5,"start":20,"goal":4,"marks":[8,23,17]},{"size":5,"start":0,"goal":24,"marks":[18,15,12]},{"size":5,"start":24,"goal":0,"marks":[7,4,18]},{"size":5,"start":20,"goal":4,"marks":[12,24,16]},{"size":5,"start":0,"goal":24,"marks":[17,15,6]},{"size":5,"start":4,"goal":20,"marks":[12,1,8]},{"size":5,"start":20,"goal":4,"marks":[6,15,19]},{"size":5,"start":0,"goal":24,"marks":[13,1,21]},{"size":5,"start":4,"goal":20,"marks":[18,9,0]},{"size":5,"start":24,"goal":0,"marks":[11,23,4]},{"size":5,"start":0,"goal":24,"marks":[21,19,8]},{"size":5,"start":4,"goal":20,"marks":[5,21,13]},{"size":5,"start":24,"goal":0,"marks":[8,5,16]},{"size":5,"start":20,"goal":4,"marks":[18,3,11]}],"kiwami":[{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,12]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,17]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,12]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,6,7]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,5]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,21,16]},{"start":20,"goal":3,"portal":[6,22],"marks":[7,15,11]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,14,12]},{"start":23,"goal":0,"portal":[2,20],"marks":[16,18,21]},{"start":15,"goal":4,"portal":[10,14],"marks":[7,16,5]},{"start":1,"goal":24,"portal":[0,22],"marks":[10,8,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[7,8,15]},{"start":21,"goal":4,"portal":[0,14],"marks":[11,9,5]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,2,19]},{"start":3,"goal":20,"portal":[14,24],"marks":[6,5,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[2,18,3]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,16,10]},{"start":4,"goal":15,"portal":[0,24],"marks":[5,16,6]},{"start":24,"goal":1,"portal":[2,20],"marks":[3,6,13]},{"start":20,"goal":9,"portal":[0,4],"marks":[5,18,6]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,1,12]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,8,7]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,18,13]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,13]},{"start":23,"goal":0,"portal":[6,16],"marks":[8,5,10]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,19,3]},{"start":1,"goal":24,"portal":[4,18],"marks":[16,14,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[6,22,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[12,19,11]},{"start":5,"goal":24,"portal":[8,22],"marks":[7,23,9]},{"start":3,"goal":20,"portal":[12,18],"marks":[13,17,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[8,3,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,11,13]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,11,12]},{"start":24,"goal":1,"portal":[4,16],"marks":[21,14,11]},{"start":20,"goal":9,"portal":[6,14],"marks":[5,22,19]},{"start":4,"goal":21,"portal":[6,20],"marks":[14,9,18]},{"start":24,"goal":5,"portal":[12,22],"marks":[2,18,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[17,8,16]},{"start":0,"goal":19,"portal":[2,8],"marks":[15,6,17]},{"start":23,"goal":0,"portal":[10,18],"marks":[17,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[17,8,19]},{"start":1,"goal":24,"portal":[2,14],"marks":[13,18,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[11,14,6]},{"start":21,"goal":4,"portal":[10,12],"marks":[11,16,2]},{"start":5,"goal":24,"portal":[12,16],"marks":[17,18,2]},{"start":3,"goal":20,"portal":[8,12],"marks":[6,11,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[3,7,22]},{"start":0,"goal":23,"portal":[12,22],"marks":[14,16,15]},{"start":4,"goal":15,"portal":[12,20],"marks":[19,16,22]},{"start":24,"goal":1,"portal":[8,10],"marks":[22,6,11]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,12]},{"start":4,"goal":21,"portal":[10,24],"marks":[7,16,8]},{"start":24,"goal":5,"portal":[2,10],"marks":[13,6,18]},{"start":20,"goal":3,"portal":[4,14],"marks":[18,6,17]},{"start":0,"goal":19,"portal":[8,18],"marks":[22,7,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[11,6,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,16,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,7,21]},{"start":9,"goal":20,"portal":[8,14],"marks":[17,23,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[7,18,6]},{"start":5,"goal":24,"portal":[10,20],"marks":[17,18,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[17,2,18]},{"start":19,"goal":0,"portal":[14,24],"marks":[17,8,18]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,7]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,12]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,17]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,6,2]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,0]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,21,17]},{"start":20,"goal":3,"portal":[6,22],"marks":[7,15,12]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,14,17]},{"start":23,"goal":0,"portal":[2,20],"marks":[15,18,21]},{"start":15,"goal":4,"portal":[10,14],"marks":[2,16,5]},{"start":1,"goal":24,"portal":[0,22],"marks":[15,8,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[12,8,15]},{"start":21,"goal":4,"portal":[0,14],"marks":[10,9,5]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,3,19]},{"start":3,"goal":20,"portal":[14,24],"marks":[11,5,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[1,18,3]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,16,5]},{"start":4,"goal":15,"portal":[0,24],"marks":[5,16,1]},{"start":24,"goal":1,"portal":[2,20],"marks":[3,6,14]},{"start":20,"goal":9,"portal":[0,4],"marks":[5,17,6]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,1,7]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,8,2]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,18,14]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,14]},{"start":23,"goal":0,"portal":[6,16],"marks":[3,5,10]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,24,3]},{"start":1,"goal":24,"portal":[4,18],"marks":[21,14,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[5,22,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[12,24,11]},{"start":5,"goal":24,"portal":[8,22],"marks":[2,23,9]},{"start":3,"goal":20,"portal":[12,18],"marks":[14,17,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[7,3,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,11,14]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,11,17]},{"start":24,"goal":1,"portal":[4,16],"marks":[21,14,10]},{"start":20,"goal":9,"portal":[6,14],"marks":[5,22,24]},{"start":4,"goal":21,"portal":[6,20],"marks":[14,9,19]},{"start":24,"goal":5,"portal":[12,22],"marks":[7,18,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[17,8,15]},{"start":0,"goal":19,"portal":[2,8],"marks":[15,6,22]},{"start":23,"goal":0,"portal":[10,18],"marks":[22,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[22,8,19]},{"start":1,"goal":24,"portal":[2,14],"marks":[12,18,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[11,19,6]},{"start":21,"goal":4,"portal":[10,12],"marks":[11,16,1]},{"start":5,"goal":24,"portal":[12,16],"marks":[17,23,2]},{"start":3,"goal":20,"portal":[8,12],"marks":[5,11,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[3,7,17]},{"start":0,"goal":23,"portal":[12,22],"marks":[14,16,20]},{"start":4,"goal":15,"portal":[12,20],"marks":[24,16,22]},{"start":24,"goal":1,"portal":[8,10],"marks":[21,6,11]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,16]},{"start":4,"goal":21,"portal":[10,24],"marks":[7,16,9]},{"start":24,"goal":5,"portal":[2,10],"marks":[13,6,23]},{"start":20,"goal":3,"portal":[4,14],"marks":[18,11,17]},{"start":0,"goal":19,"portal":[8,18],"marks":[17,7,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[12,6,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,11,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,2,21]},{"start":9,"goal":20,"portal":[8,14],"marks":[12,23,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[7,13,6]},{"start":5,"goal":24,"portal":[10,20],"marks":[12,18,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[17,1,18]},{"start":19,"goal":0,"portal":[14,24],"marks":[16,8,18]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,6]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,13]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,18]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,11,7]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,1]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,20,16]},{"start":20,"goal":3,"portal":[6,22],"marks":[2,15,11]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,9,12]},{"start":23,"goal":0,"portal":[2,20],"marks":[16,13,21]},{"start":15,"goal":4,"portal":[10,14],"marks":[3,16,5]},{"start":1,"goal":24,"portal":[0,22],"marks":[20,8,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[11,8,15]},{"start":21,"goal":4,"portal":[0,14],"marks":[7,10,2]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,2,14]},{"start":3,"goal":20,"portal":[14,24],"marks":[6,0,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[2,17,3]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,17,22]},{"start":4,"goal":15,"portal":[0,24],"marks":[5,17,6]},{"start":24,"goal":1,"portal":[2,20],"marks":[3,6,19]},{"start":20,"goal":9,"portal":[0,4],"marks":[3,18,2]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,0,12]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,13,7]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,17,13]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,9]},{"start":23,"goal":0,"portal":[6,16],"marks":[4,5,10]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,23,3]},{"start":1,"goal":24,"portal":[4,18],"marks":[20,14,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[0,22,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[12,23,11]},{"start":5,"goal":24,"portal":[8,22],"marks":[7,23,4]},{"start":3,"goal":20,"portal":[12,18],"marks":[13,16,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[8,4,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,12,13]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,11,22]},{"start":24,"goal":1,"portal":[4,16],"marks":[21,19,11]},{"start":20,"goal":9,"portal":[6,14],"marks":[5,22,23]},{"start":4,"goal":21,"portal":[6,20],"marks":[14,9,24]},{"start":24,"goal":5,"portal":[12,22],"marks":[13,8,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[12,8,16]},{"start":0,"goal":19,"portal":[2,8],"marks":[15,1,17]},{"start":23,"goal":0,"portal":[10,18],"marks":[21,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[17,3,19]},{"start":1,"goal":24,"portal":[2,14],"marks":[13,19,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[11,24,6]},{"start":21,"goal":4,"portal":[10,12],"marks":[11,16,0]},{"start":5,"goal":24,"portal":[12,16],"marks":[17,22,2]},{"start":3,"goal":20,"portal":[8,12],"marks":[0,11,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[7,8,22]},{"start":0,"goal":23,"portal":[12,22],"marks":[14,16,21]},{"start":4,"goal":15,"portal":[12,20],"marks":[23,16,22]},{"start":24,"goal":1,"portal":[8,10],"marks":[20,6,11]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,21]},{"start":4,"goal":21,"portal":[10,24],"marks":[12,16,8]},{"start":24,"goal":5,"portal":[2,10],"marks":[12,6,18]},{"start":20,"goal":3,"portal":[4,14],"marks":[13,6,17]},{"start":0,"goal":19,"portal":[8,18],"marks":[22,3,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[11,5,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,10,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,3,21]},{"start":9,"goal":20,"portal":[8,14],"marks":[17,24,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[7,18,11]},{"start":5,"goal":24,"portal":[10,20],"marks":[17,23,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[17,6,18]},{"start":19,"goal":0,"portal":[14,24],"marks":[17,7,18]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,5]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,18]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,19]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,11,2]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,6]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,20,17]},{"start":20,"goal":3,"portal":[6,22],"marks":[2,15,12]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,9,17]},{"start":23,"goal":0,"portal":[2,20],"marks":[15,13,21]},{"start":15,"goal":4,"portal":[10,14],"marks":[2,17,5]},{"start":1,"goal":24,"portal":[0,22],"marks":[21,8,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[12,7,15]},{"start":21,"goal":4,"portal":[0,14],"marks":[7,10,11]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,3,14]},{"start":3,"goal":20,"portal":[14,24],"marks":[11,0,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[1,17,3]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,17,21]},{"start":4,"goal":15,"portal":[0,24],"marks":[5,17,1]},{"start":24,"goal":1,"portal":[2,20],"marks":[3,11,14]},{"start":20,"goal":9,"portal":[0,4],"marks":[3,18,1]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,0,7]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,13,2]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,17,14]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,4]},{"start":23,"goal":0,"portal":[6,16],"marks":[9,5,10]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,18,3]},{"start":1,"goal":24,"portal":[4,18],"marks":[15,14,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[1,22,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[12,18,11]},{"start":5,"goal":24,"portal":[8,22],"marks":[2,23,4]},{"start":3,"goal":20,"portal":[12,18],"marks":[14,16,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[7,4,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,12,14]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,10,12]},{"start":24,"goal":1,"portal":[4,16],"marks":[21,19,10]},{"start":20,"goal":9,"portal":[6,14],"marks":[5,21,19]},{"start":4,"goal":21,"portal":[6,20],"marks":[14,9,23]},{"start":24,"goal":5,"portal":[12,22],"marks":[13,9,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[12,8,15]},{"start":0,"goal":19,"portal":[2,8],"marks":[15,1,22]},{"start":23,"goal":0,"portal":[10,18],"marks":[20,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[22,3,19]},{"start":1,"goal":24,"portal":[2,14],"marks":[12,19,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[11,23,6]},{"start":21,"goal":4,"portal":[10,12],"marks":[11,16,5]},{"start":5,"goal":24,"portal":[12,16],"marks":[17,18,7]},{"start":3,"goal":20,"portal":[8,12],"marks":[1,11,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[1,16,11]},{"start":0,"goal":23,"portal":[12,22],"marks":[13,16,15]},{"start":4,"goal":15,"portal":[12,20],"marks":[18,16,22]},{"start":24,"goal":1,"portal":[8,10],"marks":[15,6,11]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,22]},{"start":4,"goal":21,"portal":[10,24],"marks":[12,16,9]},{"start":24,"goal":5,"portal":[2,10],"marks":[12,6,23]},{"start":20,"goal":3,"portal":[4,14],"marks":[13,11,17]},{"start":0,"goal":19,"portal":[8,18],"marks":[22,4,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[12,5,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,5,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,7,20]},{"start":9,"goal":20,"portal":[8,14],"marks":[12,24,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[7,13,11]},{"start":5,"goal":24,"portal":[10,20],"marks":[12,23,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[17,11,18]},{"start":19,"goal":0,"portal":[14,24],"marks":[1,17,8]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,10]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,19]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,14]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,12,7]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,7]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,15,16]},{"start":20,"goal":3,"portal":[6,22],"marks":[1,15,11]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,4,12]},{"start":23,"goal":0,"portal":[2,20],"marks":[16,18,22]},{"start":15,"goal":4,"portal":[10,14],"marks":[3,17,5]},{"start":1,"goal":24,"portal":[0,22],"marks":[16,8,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[11,7,15]},{"start":21,"goal":4,"portal":[0,14],"marks":[12,10,11]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,2,9]},{"start":3,"goal":20,"portal":[14,24],"marks":[6,1,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[2,18,4]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,17,20]},{"start":4,"goal":15,"portal":[0,24],"marks":[10,16,6]},{"start":24,"goal":1,"portal":[2,20],"marks":[3,11,19]},{"start":20,"goal":9,"portal":[0,4],"marks":[3,18,6]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,5,12]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,12,7]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,15,13]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,3]},{"start":23,"goal":0,"portal":[6,16],"marks":[8,14,5]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,19,2]},{"start":1,"goal":24,"portal":[4,18],"marks":[16,19,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[6,21,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[12,19,16]},{"start":5,"goal":24,"portal":[8,22],"marks":[7,23,3]},{"start":3,"goal":20,"portal":[12,18],"marks":[13,15,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[8,9,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,7,13]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,10,17]},{"start":24,"goal":1,"portal":[4,16],"marks":[20,14,11]},{"start":20,"goal":9,"portal":[6,14],"marks":[5,21,24]},{"start":4,"goal":21,"portal":[6,20],"marks":[13,16,9]},{"start":24,"goal":5,"portal":[12,22],"marks":[13,4,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[18,15,17]},{"start":0,"goal":19,"portal":[2,8],"marks":[20,6,17]},{"start":23,"goal":0,"portal":[10,18],"marks":[15,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[17,8,24]},{"start":1,"goal":24,"portal":[2,14],"marks":[13,3,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[11,18,6]},{"start":21,"goal":4,"portal":[10,12],"marks":[11,16,6]},{"start":5,"goal":24,"portal":[12,16],"marks":[17,23,7]},{"start":3,"goal":20,"portal":[8,12],"marks":[2,11,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[1,15,11]},{"start":0,"goal":23,"portal":[12,22],"marks":[13,16,20]},{"start":4,"goal":15,"portal":[12,20],"marks":[18,16,13]},{"start":24,"goal":1,"portal":[8,10],"marks":[16,6,11]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,17]},{"start":4,"goal":21,"portal":[10,24],"marks":[6,19,7]},{"start":24,"goal":5,"portal":[2,10],"marks":[6,16,12]},{"start":20,"goal":3,"portal":[4,14],"marks":[13,12,8]},{"start":0,"goal":19,"portal":[8,18],"marks":[22,9,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[11,10,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,0,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,2,20]},{"start":9,"goal":20,"portal":[8,14],"marks":[17,19,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[6,18,1]},{"start":5,"goal":24,"portal":[10,20],"marks":[17,22,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[12,2,13]},{"start":19,"goal":0,"portal":[14,24],"marks":[2,17,8]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,11]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,24]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,13]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,12,2]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,8]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,15,17]},{"start":20,"goal":3,"portal":[6,22],"marks":[1,15,12]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,4,17]},{"start":23,"goal":0,"portal":[2,20],"marks":[15,18,22]},{"start":15,"goal":4,"portal":[10,14],"marks":[7,16,0]},{"start":1,"goal":24,"portal":[0,22],"marks":[10,13,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[7,8,10]},{"start":21,"goal":4,"portal":[0,14],"marks":[7,5,11]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,3,9]},{"start":3,"goal":20,"portal":[14,24],"marks":[11,1,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[1,18,4]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,17,15]},{"start":4,"goal":15,"portal":[0,24],"marks":[10,16,1]},{"start":24,"goal":1,"portal":[2,20],"marks":[4,6,13]},{"start":20,"goal":9,"portal":[0,4],"marks":[3,17,2]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,5,7]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,12,2]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,15,14]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,8]},{"start":23,"goal":0,"portal":[6,16],"marks":[7,14,5]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,24,2]},{"start":1,"goal":24,"portal":[4,18],"marks":[21,19,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[5,21,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[17,19,16]},{"start":5,"goal":24,"portal":[8,22],"marks":[2,23,3]},{"start":3,"goal":20,"portal":[12,18],"marks":[14,15,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[7,9,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,7,14]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,10,22]},{"start":24,"goal":1,"portal":[4,16],"marks":[20,14,10]},{"start":20,"goal":9,"portal":[6,14],"marks":[5,21,23]},{"start":4,"goal":21,"portal":[6,20],"marks":[13,16,14]},{"start":24,"goal":5,"portal":[12,22],"marks":[13,3,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[13,15,17]},{"start":0,"goal":19,"portal":[2,8],"marks":[20,6,22]},{"start":23,"goal":0,"portal":[10,18],"marks":[16,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[22,8,24]},{"start":1,"goal":24,"portal":[2,14],"marks":[12,3,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[11,17,6]},{"start":21,"goal":4,"portal":[10,12],"marks":[11,16,7]},{"start":5,"goal":24,"portal":[12,16],"marks":[17,22,7]},{"start":3,"goal":20,"portal":[8,12],"marks":[7,11,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[1,20,11]},{"start":0,"goal":23,"portal":[12,22],"marks":[13,16,21]},{"start":4,"goal":15,"portal":[12,20],"marks":[18,11,13]},{"start":24,"goal":1,"portal":[8,10],"marks":[17,6,11]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,18]},{"start":4,"goal":21,"portal":[10,24],"marks":[6,14,7]},{"start":24,"goal":5,"portal":[2,10],"marks":[6,16,13]},{"start":20,"goal":3,"portal":[4,14],"marks":[13,12,9]},{"start":0,"goal":19,"portal":[8,18],"marks":[22,14,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[12,10,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,1,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,3,20]},{"start":9,"goal":20,"portal":[8,14],"marks":[12,19,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[6,13,1]},{"start":5,"goal":24,"portal":[10,20],"marks":[12,22,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[17,2,13]},{"start":19,"goal":0,"portal":[14,24],"marks":[3,17,8]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,16]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,23]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,8]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,17,7]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,9]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,10,16]},{"start":20,"goal":3,"portal":[6,22],"marks":[0,15,11]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,3,12]},{"start":23,"goal":0,"portal":[2,20],"marks":[16,13,22]},{"start":15,"goal":4,"portal":[10,14],"marks":[2,16,0]},{"start":1,"goal":24,"portal":[0,22],"marks":[15,13,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[12,8,10]},{"start":21,"goal":4,"portal":[0,14],"marks":[12,5,11]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,2,7]},{"start":3,"goal":20,"portal":[14,24],"marks":[6,2,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[2,17,4]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,17,10]},{"start":4,"goal":15,"portal":[0,24],"marks":[10,17,6]},{"start":24,"goal":1,"portal":[2,20],"marks":[4,6,14]},{"start":20,"goal":9,"portal":[0,4],"marks":[3,17,1]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,10,12]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,17,7]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,10,13]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,7]},{"start":23,"goal":0,"portal":[6,16],"marks":[8,9,5]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,23,2]},{"start":1,"goal":24,"portal":[4,18],"marks":[20,19,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[0,21,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[12,24,16]},{"start":5,"goal":24,"portal":[8,22],"marks":[23,12,9]},{"start":3,"goal":20,"portal":[12,18],"marks":[13,10,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[8,14,10]},{"start":0,"goal":23,"portal":[8,16],"marks":[3,6,13]},{"start":4,"goal":15,"portal":[16,18],"marks":[19,5,12]},{"start":24,"goal":1,"portal":[4,16],"marks":[20,19,11]},{"start":20,"goal":9,"portal":[6,14],"marks":[0,22,19]},{"start":4,"goal":21,"portal":[6,20],"marks":[13,15,9]},{"start":24,"goal":5,"portal":[12,22],"marks":[13,2,23]},{"start":20,"goal":3,"portal":[10,14],"marks":[13,15,12]},{"start":0,"goal":19,"portal":[2,8],"marks":[20,1,17]},{"start":23,"goal":0,"portal":[10,18],"marks":[11,6,3]},{"start":15,"goal":4,"portal":[0,2],"marks":[17,3,24]},{"start":1,"goal":24,"portal":[2,14],"marks":[13,4,10]},{"start":9,"goal":20,"portal":[4,22],"marks":[12,14,7]},{"start":21,"goal":4,"portal":[10,12],"marks":[17,16,3]},{"start":5,"goal":24,"portal":[12,16],"marks":[18,8,13]},{"start":3,"goal":20,"portal":[8,12],"marks":[5,6,14]},{"start":19,"goal":0,"portal":[4,12],"marks":[1,21,11]},{"start":0,"goal":23,"portal":[12,22],"marks":[14,16,11]},{"start":4,"goal":15,"portal":[12,20],"marks":[18,10,5]},{"start":24,"goal":1,"portal":[8,10],"marks":[17,6,12]},{"start":20,"goal":9,"portal":[2,8],"marks":[15,7,23]},{"start":4,"goal":21,"portal":[10,24],"marks":[6,9,7]},{"start":24,"goal":5,"portal":[2,10],"marks":[6,17,12]},{"start":20,"goal":3,"portal":[4,14],"marks":[13,15,8]},{"start":0,"goal":19,"portal":[8,18],"marks":[22,13,12]},{"start":23,"goal":0,"portal":[16,22],"marks":[11,15,14]},{"start":15,"goal":4,"portal":[6,20],"marks":[13,2,18]},{"start":1,"goal":24,"portal":[4,6],"marks":[12,7,15]},{"start":9,"goal":20,"portal":[8,14],"marks":[12,18,2]},{"start":21,"goal":4,"portal":[16,20],"marks":[6,18,0]},{"start":5,"goal":24,"portal":[10,20],"marks":[17,21,2]},{"start":3,"goal":20,"portal":[0,4],"marks":[17,1,13]},{"start":19,"goal":0,"portal":[14,24],"marks":[4,17,8]},{"start":0,"goal":23,"portal":[2,4],"marks":[1,3,15]},{"start":4,"goal":15,"portal":[8,14],"marks":[9,16,22]},{"start":24,"goal":1,"portal":[16,22],"marks":[23,21,9]},{"start":20,"goal":9,"portal":[10,22],"marks":[5,17,2]},{"start":4,"goal":21,"portal":[2,12],"marks":[3,10,14]},{"start":24,"goal":5,"portal":[2,14],"marks":[3,10,17]},{"start":20,"goal":3,"portal":[6,22],"marks":[0,15,12]},{"start":0,"goal":19,"portal":[10,18],"marks":[13,3,17]},{"start":23,"goal":0,"portal":[2,20],"marks":[15,13,22]},{"start":15,"goal":4,"portal":[10,14],"marks":[3,16,0]},{"start":1,"goal":24,"portal":[0,22],"marks":[20,13,5]},{"start":9,"goal":20,"portal":[0,16],"marks":[11,8,10]},{"start":21,"goal":4,"portal":[0,14],"marks":[7,9,11]},{"start":5,"goal":24,"portal":[4,12],"marks":[8,3,7]},{"start":3,"goal":20,"portal":[14,24],"marks":[11,2,22]},{"start":19,"goal":0,"portal":[8,20],"marks":[1,17,4]},{"start":0,"goal":23,"portal":[4,18],"marks":[11,17,5]},{"start":4,"goal":15,"portal":[0,24],"marks":[10,17,1]},{"start":24,"goal":1,"portal":[2,20],"marks":[4,6,19]},{"start":20,"goal":9,"portal":[0,4],"marks":[3,17,6]},{"start":4,"goal":21,"portal":[6,8],"marks":[3,10,7]},{"start":24,"goal":5,"portal":[18,22],"marks":[9,17,2]},{"start":20,"goal":3,"portal":[12,16],"marks":[23,10,14]},{"start":0,"goal":19,"portal":[6,22],"marks":[5,18,2]},{"start":23,"goal":0,"portal":[6,16],"marks":[7,9,5]},{"start":15,"goal":4,"portal":[8,16],"marks":[12,18,2]},{"start":1,"goal":24,"portal":[4,18],"marks":[15,19,8]},{"start":9,"goal":20,"portal":[14,16],"marks":[1,21,18]},{"start":21,"goal":4,"portal":[8,20],"marks":[17,24,16]},{"start":5,"goal":24,"portal":[8,22],"marks":[23,13,9]},{"start":3,"goal":20,"portal":[12,18],"marks":[14,10,23]},{"start":19,"goal":0,"portal":[16,22],"marks":[7,14,10]}]};
function generateFivePath(difficulty,date){
  const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000),items=pathLevels[difficulty];
  return difficulty==='normal'?(()=>{const [y,m,d]=date.split('-').map(Number),p=generatePathPuzzle(y,m,d);return {size:4,start:p.start,goal:p.goal,marks:p.checkpoints,portal:[]}})():items[((day+7*Math.floor(day/items.length))%items.length+items.length)%items.length];
}
function validPathSteps(puzzle,value){
  const {start:startCell,goal,marks}=puzzle,size=puzzle.size||5,portals=puzzle.portal||[],neighbors=i=>[i-size,i+size,...(i%size?[i-1]:[]),...(i%size<size-1?[i+1]:[])].filter(x=>x>=0&&x<size*size);
  if(!Array.isArray(value)||value.length>size*size-1)return null;let trail=[startCell],done=[];for(const step of value){if(!Array.isArray(step)||step.length<1||step.length>2||step.some(x=>!Number.isInteger(x)||x<0||x>=size*size)||trail.at(-1)===goal)return null;const first=step[0],current=trail.at(-1),next=marks.filter(x=>trail.includes(x)).length,mark=marks.indexOf(first);if(trail.includes(first)||!neighbors(current).includes(first)||(mark>=0&&mark!==next))return null;if(first===goal&&(trail.length!==size*size-1||next!==marks.length))return null;if(portals.includes(first)){if(step.length!==2||step[1]!==portals[portals.indexOf(first)^1]||trail.includes(step[1]))return null}else if(step.length!==1)return null;trail.push(...step);done.push([...step])}if(trail.length===size*size&&trail.at(-1)!==goal)return null;return {trail,done}
}
async function pathFive(reset) {
  if(pathDate!==null){pathFiveVolatile(reset);record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';return}
  const generation=runGeneration,mode=pathDifficulty,isCurrent=()=>generation===runGeneration&&date===todayInTokyo();let db,capture,legacyCapture,busy=false,stopped=false,progress,parser;
  const date=todayInTokyo(),puzzle=generateFivePath(pathDifficulty,date);
  const {start:startCell,goal,marks}=puzzle,size=puzzle.size||5,portals=puzzle.portal||[],neighbors=i=>[i-size,i+size,...(i%size?[i-1]:[]),...(i%size<size-1?[i+1]:[])].filter(x=>x>=0&&x<size*size);
  category.textContent=`今日のパズル ${date}`;instructions.textContent=pathDifficulty==='normal'?gameCatalog.path.instructions:`すべてのマスを1回ずつ通ってゴールしよう。${marks.length?'数字は1から順に通るよ。':''}${portals.length?'ワープに入ると、もう一方へ移動するよ。':''}`;
  const group=document.createElement('div');group.className='lights-modes path-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
  for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(value===pathDifficulty));b.addEventListener('click',event=>{if(value===pathDifficulty)return;pathDifficulty=value;start();if(event.detail===0)document.querySelector(`.path-modes [data-difficulty="${value}"]`)?.focus()});group.append(b)}status.before(group);
  const back=document.createElement('button');back.type='button';back.className='path-undo';back.textContent='1手もどす';board.after(back);cleanup=()=>{group.remove();back.remove()};
  let route=[startCell],steps=[],moves=0,won=false;board.classList.add('path');board.dataset.pathSize=size;board.style.setProperty('--path-size',size);
  let dateExpired=false;function checkDate(){if(date===todayInTokyo()||dateExpired||generation!==runGeneration)return;dateExpired=true;stopped=true;capture?.guard?.dispose();legacyCapture?.guard?.dispose();board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);back.disabled=true;restart.disabled=false;status.textContent='日付が変わったよ。今日の問題を開いてね。';refreshDailyDate()}const dateTimer=window.setInterval(checkDate,1000);document.addEventListener('visibilitychange',checkDate);const originalCleanup=cleanup;cleanup=()=>{stopped=true;window.clearInterval(dateTimer);document.removeEventListener('visibilitychange',checkDate);pathRestartGuard=null;capture?.guard?.dispose();legacyCapture?.guard?.dispose();db?.close();restart.disabled=false;originalCleanup()};
  const stop=()=>{if(!isCurrent()||stopped)return;stopped=true;status.textContent='記録が変わったよ。画面を開き直してね。';restart.disabled=true;back.disabled=true;document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);board.querySelectorAll('button').forEach(b=>b.disabled=true)};
  restart.disabled=true;back.disabled=true;status.textContent='記録を読み込んでいるよ';
  try {
    parser=pathRecoveryModules.createParser({pathLevels,pathGenerator:generatePathPuzzle});
    capture=pathRecoveryModules.capture(localStorage,window,parser,`path-${mode}-v2`,stop);
    if(capture.state!=='ready')throw Error('source invalid');
    if(mode==='normal'){legacyCapture=pathRecoveryModules.capture(localStorage,window,parser,'path',stop);if(legacyCapture.state!=='ready')throw Error('legacy invalid')}
    db=await openRecoveryDatabase(stop);if(!isCurrent()||stopped){db.close();return}
    progress=await openPathProgress({db,mode,date,capture,legacyCapture,isCurrent:()=>isCurrent()&&!stopped});if(!isCurrent()||stopped)return;if(progress.state==='source-conflict'){const container=document.createElement('section');container.className='sum-recovery';status.before(container);const previousCleanup=cleanup;cleanup=()=>{container.remove();previousCleanup()};showPathConflict({db,id:(["path",mode,"v2"].join("-")),mode,loaded:progress.loaded,capture,legacyCapture,parser,isCurrent:()=>isCurrent()&&!stopped,stop,container});return}if(progress.state==='changed'){stop();return}if(progress.state!=='ready')throw Error(progress.state);
  }catch(_){if(isCurrent()&&!stopped){cleanup();cleanup=()=>{};pathFiveVolatile(false);const notice=document.querySelector('#record');notice.hidden=false;notice.textContent='記録を読み込めないため、今回の進み具合は保存されないよ。'}return}
  const saved=progress.record,valid=saved&&validPathSteps(puzzle,saved.steps);if(valid){route=valid.trail;steps=valid.done;moves=saved.moves}won=route.at(-1)===goal;
  const buttons=[];
  async function persist(){if(busy||stopped||!isCurrent())return false;busy=true;restart.disabled=true;back.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);try{const result=await progress.save({date,steps:steps.map(x=>[...x]),moves});if(result!=='saved'){stop();if(result==='too-old')status.textContent='この日の記録は保存できないよ。新しい2日分の記録を残しているよ。';return false}return isCurrent()&&!stopped}catch(_){if(isCurrent()&&!stopped){stop();status.textContent='保存できなかったよ。画面を開き直してね。'}return false}finally{busy=false;if(isCurrent()&&!stopped){restart.disabled=false;board.querySelectorAll('button').forEach(b=>b.disabled=false)}}}
  const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.className='path-archive';archiveButton.textContent='退避した記録を見る';board.after(archiveButton);const priorCleanup=cleanup;cleanup=()=>{archiveButton.remove();priorCleanup()};
  archiveButton.onclick=event=>{if(busy||stopped||!isCurrent())return;busy=true;restart.disabled=true;back.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);group.querySelectorAll('button').forEach(b=>b.disabled=true);archiveButton.disabled=true;
    const section=document.createElement('section'),returnButton=document.createElement('button'),content=document.createElement('div');section.className='sum-recovery';returnButton.type='button';returnButton.textContent='ゲームに戻る';returnButton.onclick=()=>start();section.append(returnButton,content);archiveButton.after(section);const prior=cleanup;cleanup=()=>{section.remove();prior()};status.textContent='退避した記録';if(event.detail===0)returnButton.focus();
    const guard=()=>isCurrent()&&!stopped&&capture.guard.check()==='clean'&&(!legacyCapture||legacyCapture.guard.check()==='clean');const valid=record=>parser(['path',mode,'v2'].join('-'),[JSON.stringify(record),null]).state==='ready';const describe=record=>describePathRecord(record,mode);
    openSumArchiveReview({db,id:['path',mode,'v2'].join('-'),valid,guard,container:content,describe,readMulti:recoveryModules.readMultiArchive,expectedMeta:JSON.stringify(progress.loaded.meta),onRestored:()=>{returnButton.textContent='復元した記録を開く'}});
  };
  restart.disabled=false;
  pathRestartGuard=async(event)=>{if(busy||stopped)return;route=[startCell];steps=[];moves=0;won=false;if(await persist()){render();if(event?.detail===0)restart.focus()}};
  if(reset){await pathRestartGuard();if(!isCurrent()||stopped)return}
  async function undo(event){if(busy||stopped)return;const step=steps.pop();if(!step)return;route.splice(-step.length);moves++;won=false;if(await persist()){render();if(event?.detail===0)buttons[route.at(-1)]?.focus()}}
  back.addEventListener('click',undo);
  async function move(i,event){if(busy||stopped)return;const previous=steps.length?route[route.length-1-steps.at(-1).length]:null;if(i===previous){undo(event);return}if(won)return;if(route.includes(i)){status.textContent='通ったマスには戻れないよ。1つ前のマスを押してね。';return}if(!neighbors(route.at(-1)).includes(i)){status.textContent='上下左右の隣のマスを押してね。';return}const next=marks.filter(x=>route.includes(x)).length,mark=marks.indexOf(i);if(mark>=0&&mark!==next){status.textContent='数字は1から順番に通ろう。';return}if(i===goal&&(route.length!==size*size-1||next!==marks.length)){status.textContent='数字とほかのマスをすべて通ってからゴールしよう。';return}const step=[i];if(portals.includes(i)){const other=portals[portals.indexOf(i)^1];if(route.includes(other))return;step.push(other)}route.push(...step);steps.push(step);moves++;won=route.at(-1)===goal;if(!await persist())return;markGameStarted();render();if(event?.detail===0)buttons[route.at(-1)]?.focus();if(step.length===2){announcement.textContent=`ワープ！ ${Math.floor(step[1]/size)+1}行${step[1]%size+1}列へ`;if(event?.detail===0)buttons[step[1]].focus()}}
  for(let i=0;i<size*size;i++)buttons.push(button('',event=>move(i,event)));
  function render(){const current=route.at(-1),next=marks.filter(i=>route.includes(i)).length,previous=steps.length?route[route.length-1-steps.at(-1).length]:null;buttons.forEach((b,i)=>{const tag=marks.indexOf(i),position=route.indexOf(i),label=i===startCell?'スタート':i===goal?'ゴール':tag>=0?`数字${tag+1}`:portals.includes(i)?'ワープ':'マス';b.textContent=i===startCell?'始':i===goal?'終':tag>=0?String(tag+1):portals.includes(i)?'↔':position>=0?'・':'';b.className=`path-cell${position>=0?' on':''}${i===current?' path-current':''}${portals.includes(i)?' path-portal':''}`;b.dataset.step=position>=0?String(position+1):'';b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${label}${position>=0?` 通過${position+1}番目`:''}${i===current?' 現在地':''}`);b.setAttribute('aria-pressed',String(position>=0));b.setAttribute('aria-disabled',String(won&&i!==previous))});back.disabled=steps.length===0;status.textContent=won?`クリア！ ${moves}手`:`${route.length} / ${size*size}マス`;if(won)offerCopy(`まいにち道つなぎ ${pathLabels[pathDifficulty]} ${date} ${moves}手\nhttps://game.kihamda.net/play-path.html?difficulty=${pathDifficulty}&version=2&date=${date}`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}}
  render();
}

function generateFiveSum(difficulty,date){
  if(difficulty==='normal'){const [y,m,d]=date.split('-').map(Number);return generateSumPuzzle(y,m,d)}
  const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000),items=sumLevels[difficulty];
  return items[((day+7*Math.floor(day/items.length))%items.length+items.length)%items.length];
}
function validDailySumRecord(saved,mode){
  const puzzle=generateFiveSum(mode,saved.date),count=mode==='kiwami'?3:mode==='oni'?2:1;
  return Array.isArray(saved.owners)&&saved.owners.length===puzzle.values.length&&saved.owners.every(x=>Number.isInteger(x)&&x>=-1&&x<count)&&Array.from({length:count},(_,i)=>saved.owners.filter(x=>x===i).length).every(n=>n<=3)&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;
}
function sumFive(reset){ if(sumDate!==null){sumFiveVolatile(reset);record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}else startRecoverySum(reset); }
function sumFiveVolatile(reset){
  const date=sumDate??todayInTokyo(),puzzle=generateFiveSum(sumDifficulty,date);
  const {values,target,targets,evenSum,offsets}=puzzle,count=sumDifficulty==='kiwami'?3:sumDifficulty==='oni'?2:1,names=count===3?['小','中','大']:['1組目','2組目'];category.textContent=sumDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;
  instructions.textContent=sumDifficulty==='hard'?`3枚の合計を${target}にしよう。偶数2枚の合計は${evenSum}だよ。`:sumDifficulty==='oni'?`カードを重ねず、合計${targets[0]}と${targets[1]}の組を作ろう。`:sumDifficulty==='kiwami'?`3枚ずつ分けよう。合計は、中は小より${offsets[0]}、大は中より${offsets[1]}大きくする。`:'3枚の数字を選び、合計を目標の数に合わせよう。';
  const modes=document.createElement('div');modes.className='lights-modes sum-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');for(const [value,label] of Object.entries(sumLabels)){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(value===sumDifficulty));b.addEventListener('click',event=>{if(value===sumDifficulty)return;sumDifficulty=value;start();if(event.detail===0)document.querySelector(`.sum-modes [data-difficulty="${value}"]`)?.focus()});modes.append(b)}status.before(modes);
  const group=document.createElement('div');group.className='sum-groups';group.setAttribute('role','group');group.setAttribute('aria-label','選ぶ組');let active=0;const groupButtons=[];if(count>1){for(let i=0;i<count;i++){const b=document.createElement('button');b.type='button';b.addEventListener('click',()=>{active=i;render()});group.append(b);groupButtons.push(b)}status.before(group)}cleanup=()=>{modes.remove();group.remove()};
  board.classList.add('sum');const storage={save:()=>true};let owners=Array(values.length).fill(-1),moves=0,won=false;
  const buttons=values.map((value,i)=>button(String(value),()=>{if(won)return;const owner=owners[i];if(owner===active)owners[i]=-1;else if(owners.filter(x=>x===active).length<3)owners[i]=active;else return;moves++;if(!storage.save({owners,moves})){recoverDailyConflict();return}markGameStarted();render()}));
  function render(){const groups=Array.from({length:count},(_,i)=>values.filter((_,j)=>owners[j]===i)),sums=groups.map(g=>g.reduce((a,b)=>a+b,0));won=groups.every(g=>g.length===3)&&(sumDifficulty==='hard'?sums[0]===target&&groups[0].filter(x=>x%2===0).length===2&&groups[0].filter(x=>x%2===0).reduce((a,b)=>a+b,0)===evenSum:sumDifficulty==='oni'?sums.every((n,i)=>n===targets[i]):sumDifficulty==='kiwami'?sums[1]-sums[0]===offsets[0]&&sums[2]-sums[1]===offsets[1]:sums[0]===target);
    buttons.forEach((b,i)=>{const owner=owners[i];b.replaceChildren(document.createTextNode(String(values[i])));if(count>1&&owner>=0){const mark=document.createElement('small');mark.className='sum-group-label';mark.textContent=names[owner];mark.setAttribute('aria-hidden','true');b.append(mark)}b.className=owner<0?'':`sum-group-${owner}`;b.setAttribute('aria-pressed',String(owner>=0));b.setAttribute('aria-disabled',String(won));b.setAttribute('aria-label',`${values[i]}${owner>=0?(count===1?' 選択中':` ${names[owner]}`):''}`)});groupButtons.forEach((b,i)=>{b.textContent=`${names[i]} ${groups[i].length}/3`;b.setAttribute('aria-pressed',String(i===active))});status.textContent=won?`クリア！ ${moves}手`:count===1?`目標 ${target}　選択 ${groups[0].length}枚　合計 ${sums[0]}`:'合計　'+sums.map((n,i)=>`${names[i]} ${n}`).join('　');if(won)offerCopy(`ぴったり3枚 ${sumLabels[sumDifficulty]} ${date} ${moves}手\nhttps://game.kihamda.net/play-sum.html?difficulty=${sumDifficulty}&version=2&date=${date}`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}}
  render();
}


function button(label, action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', action); board.append(b); return b; }
function offerResultCopy(game, date, moves) {
  const text = `${gameCatalog[game].title} ${date} ${moves}手\nhttps://game.kihamda.net/play-${game}.html${['lights','sort'].includes(game) ? '?mode=daily' : ''}`;
  offerCopy(text);
}
function shareProgressGrid(result) {
  const match=result.match(/(\d+)(手|回)/);
  if (!match) return '🟩 クリア';
  const count=Number(match[1]), shown=Math.min(count,25);
  const cells='🟩'.repeat(shown)+'⬜'.repeat(Math.max(5,Math.ceil(shown/5)*5)-shown);
  const rows=Array.from(cells.matchAll(/(?:🟩|⬜){5}/gu), row=>row[0]);
  return `進捗（🟩 = 1${match[2]}${count>25?'、25マスまで表示':''}）\n${rows.join('\n')}`;
}
let offeredShareText = null;
function offerCopy(text) {
  const dailyDate=category.textContent.match(/^今日のパズル (\d{4}-\d{2}-\d{2})$/)?.[1];
  const isDailyResult=dailyDate===todayInTokyo() && /^(クリア！|ゴール！|正解！)/.test(status.textContent);
  const challengeDate=category.textContent.match(/^チャレンジ (\d{4}-\d{2}-\d{2})$/)?.[1];
  const staleDate=category.textContent.match(/^(\d{4}-\d{2}-\d{2}) の問題$/)?.[1];
  const shareDate=dailyDate||challengeDate||staleDate;
  if (shareDate && ['swap','balance','circuit','lights','garden','sum','path','sort'].includes(id)) {
    const [result,url]=text.split('\n');
    const shareParams=new URL(url).searchParams;
    const level=shareParams.get('difficulty')||'normal';
    const label={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極',legacy:'以前の問題'}[level];
    const number=Math.floor(Date.parse(`${shareDate}T00:00:00Z`)/86400000)+1;
    const outcome=/クリア|正解/.test(result)?'':'クリア ';
    text=`${result.replace(shareDate, `${label&&!result.includes(label)?`${label} `:''}${outcome}#${number} ${shareDate}`)}\n${shareProgressGrid(result)}\n#KihamdaGames\n同じ問題に挑戦\n${url}`;
  }
  if (isDailyResult && ['swap','balance','circuit','lights','garden','sum','path','sort'].includes(id)) {
    try {
      const key=`kihamda-daily-clear-v1-${id}-${dailyDate}`;
      if (localStorage.getItem(key)===null) localStorage.setItem(key,'1');
    } catch (_) { /* The game remains playable when storage is unavailable. */ }
  }
  if (!copyResult.hidden && copyResult.onclick && offeredShareText === text) return;
  offeredShareText = text;
  copyFeedback.hidden = true;
  copyFeedback.textContent = '';
  copyResult.hidden = false;
  document.querySelector('#manual-copy')?.remove();
  const shareResult=document.querySelector('#share-result'), shareX=document.querySelector('#share-x');
  shareResult.hidden=typeof navigator.share!=='function';
  shareX.href=`https://twitter.com/intent/tweet?${new URLSearchParams({text})}`;
  let copyAttempt = 0;
  const copyHandler = async (event, focusAtStart = document.activeElement) => {
    const generation = runGeneration, attempt = ++copyAttempt, startedDate = todayInTokyo();
    let message;
    try { await navigator.clipboard.writeText(text); message = '結果をコピーしたよ'; }
    catch (_) { message = 'コピーできなかったよ'; }
    if (attempt !== copyAttempt || generation !== runGeneration || copyResult.onclick !== copyHandler || copyResult.hidden || (['path','sum'].includes(id) && activeDailyDate!==null && startedDate!==todayInTokyo())) return;
    copyFeedback.textContent = message;
    copyFeedback.hidden = false;
    document.querySelector('#manual-copy')?.remove();
    if (message !== '結果をコピーしたよ') {
      const wrapper=document.createElement('div'),label=document.createElement('label'),manual=document.createElement('textarea');
      wrapper.id='manual-copy';label.htmlFor='manual-copy-text';label.textContent='下の文章を選んでコピーしてね';
      manual.id='manual-copy-text';manual.readOnly=true;manual.rows=5;manual.value=text;
      wrapper.append(label,manual);copyFeedback.after(wrapper);
      if (document.activeElement === focusAtStart) { manual.focus(); manual.select(); }
    }
  };
  copyResult.onclick = copyHandler;
  shareResult.onclick=async()=>{
    const generation=runGeneration, attempt=++copyAttempt, startedDate=todayInTokyo(), focusAtStart=document.activeElement;
    const urlStart=text.lastIndexOf('\n');
    const shareData=urlStart<0?{text}:{text:text.slice(0,urlStart),url:text.slice(urlStart+1)};
    try { await navigator.share(shareData); }
    catch (error) { if(error?.name!=='AbortError' && generation===runGeneration && attempt===copyAttempt && copyResult.onclick===copyHandler && !copyResult.hidden && (!['path','sum'].includes(id) || activeDailyDate===null || startedDate===todayInTokyo())) await copyHandler(null, focusAtStart); }
  };
}
// Keep the newest day and one earlier day without letting an old tab replace newer progress.
function dailyStorage(game, date, validateRecord=()=>true) {
  const key=`kihamda-daily-${game}`, previousKey=`${key}-previous`;
  let snapshot=null, tracking=false, readFailed=false;
  function read(name) {
    let raw;
    try {raw=window.localStorage.getItem(name);} catch (_) {readFailed=true;showStorageUnavailable();return null;}
    if(raw===null) return null;
    try {
      const value=JSON.parse(raw);
      if(!value || typeof value!=='object' || Array.isArray(value) || !validDate(value.date) || !validateRecord(value)) throw Error('invalid daily record');
      return value;
    } catch (_) {readFailed=true;showStorageUnavailable();return null;}
  }
  const validDate=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const time=Date.parse(value+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value};
  function currentRecord() {
    const current=read(key), previous=read(previousKey);
    if(current && previous && current.date===previous.date){readFailed=true;showStorageUnavailable();return null;}
    return current?.date===date ? current : previous?.date===date ? previous : null;
  }
  function hasConflict() {
    readFailed=false;
    const saved=currentRecord();
    return tracking && !readFailed && JSON.stringify(saved)!==snapshot;
  }
  return {
    load() {
      const saved=currentRecord(); snapshot=JSON.stringify(saved); tracking=true; currentDailyStorage=this; return saved;
    },
    isCurrent() { return !hasConflict(); },
    save(value) {
      try {
        if(hasConflict()) return false;
        if(readFailed) return true;
        const records=new Map();
        for(const item of [read(previousKey),read(key)]) if(validDate(item?.date)) records.set(item.date,item);
        if(readFailed) return true;
        records.set(date,{...value,date});
        const newest=[...records.keys()].sort().reverse().slice(0,2);
        if(!newest.includes(date)){showStorageUnavailable('この日の記録は保存できないよ');return true;}
        if(newest.length>1) window.localStorage.setItem(previousKey,JSON.stringify(records.get(newest[1])));
        else window.localStorage.removeItem(previousKey);
        window.localStorage.setItem(key,JSON.stringify(records.get(newest[0])));
        snapshot=JSON.stringify(currentRecord()); tracking=true;
      } catch (_) {showStorageUnavailable();}
      return true;
    },
    clear() {
      try {
        readFailed=false;
        const current=read(key), previous=read(previousKey);
        if(readFailed || current && previous && current.date===previous.date) {if(!readFailed)showStorageUnavailable();return;}
        if(current?.date===date) window.localStorage.removeItem(key);
        if(previous?.date===date) window.localStorage.removeItem(previousKey);
      } catch (_) {showStorageUnavailable();}
    }
  };
}
function showStorageUnavailable(message='進行状況を保存できないよ') {
  document.body.classList.add('storage-unavailable');
  record.textContent=message;
  record.hidden=false;
}
// Keep a daily best separately so the legacy progress format remains readable.
function legacyDailyBest(game,date,result=null) {
  const key=`kihamda-daily-result-v1-${game}-${date}`;
  const valid=value=>Number.isSafeInteger(value)&&value>=0&&(game==='swap'||value<=1);
  try {
    const raw=window.localStorage.getItem(key),saved=raw===null?null:JSON.parse(raw);
    if(saved!==null&&!valid(saved))throw Error('invalid result');
    let best=saved;
    if(result!==null&&valid(result)&&(best===null||(game==='swap'?result<best:result>best))){best=result;window.localStorage.setItem(key,JSON.stringify(best));}
    return best;
  } catch(_){showStorageUnavailable();return null;}
}
function generateLegacyGarden(date) {
    const patterns=[2495,57104,39391,3065,39195,32516,64913,30544,1872,7984,64708,12022,50429,7949,40433,53727,823,5973,63094,61188,11259,2300,15138,37019,62978,11067,51448,35083,1254,57233,35227,45839,64526,3890,827,11782,26400,3357,8439,65152,24532,5119,947,58026,4076,64920,3921,41134,40880,56568,1367,59532,28174,62007,62066,49032,53198,2991,36812,43791,24674,35229,56640,47371,1010,2995,45840,33021,205,1876,54348,28516,64400,1841,29169,55513,24413,61666,61262,3293,61516,14111,1906,59407,63705,19664,64785,39120,2233,54284,2302,57506,6585,47904,60428,5495,21983,39197,4875,52943,11170,26482,8095,8934,11002,41147,17743,3686,36480,686,36088,19692,28710,59936,1102,32515,41146,46000,24823,29463,2954,29554,2987,39135,61905,34990,17872,37275];
    const day = Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
    const cycle=((day % 73728)+73728)%73728;
    const permutation=n=>{const pool=[0,1,2,3],result=[];for(let size=4;size>0;size--){result.push(pool.splice(n%size,1)[0]);n=Math.floor(n/size);}return result;};
    const base=patterns[cycle%patterns.length], rowOrder=permutation(Math.floor(cycle/128)%24), colOrder=permutation(Math.floor(cycle/3072)%24);
    let solution=0;for(let r=0;r<4;r++)for(let c=0;c<4;c++)if((base>>(rowOrder[r]*4+colOrder[c]))&1)solution|=1<<(r*4+c);
    return solution;
}
function dailyProgress(game, date, count=16) {
  const valid=saved => Array.isArray(saved.cells) && saved.cells.length === count && saved.cells.every(value => typeof value === 'boolean') && Number.isSafeInteger(saved.moves) && saved.moves >= 0;
  const storage=dailyStorage(game,date,valid);
  return {
    load() {
      const saved=storage.load();
      if (saved && valid(saved)) return saved;
      return null;
    },
    save(cells, moves) { return storage.save({cells,moves}); },
    clear() { storage.clear(); }
  };
}
function generateSumPuzzle(year, month, dayOfMonth) {
  const day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  let seed=(day ^ 0x9e3779b9) >>> 0;
  if(!seed) seed=1;
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0;};
  const pool=Array.from({length:15},(_,i)=>i+1);
  for(let i=pool.length-1;i>0;i--){const j=random()%(i+1);[pool[i],pool[j]]=[pool[j],pool[i]];}
  const values=pool.slice(0,9),counts=new Map();
  for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)for(let k=j+1;k<9;k++){
    const total=values[i]+values[j]+values[k];counts.set(total,(counts.get(total)||0)+1);
  }
  let targets=[...counts].filter(([,count])=>count>=2&&count<=5).map(([value])=>value).sort((a,b)=>a-b);
  if(!targets.length) targets=[...counts.keys()].sort((a,b)=>a-b);
  return {values,target:targets[random()%targets.length]};
}
function pathNeighbors(index) {
  return [index-4,index+4,...(index%4?[index-1]:[]),...(index%4<3?[index+1]:[])].filter(i=>i>=0&&i<16);
}
const pathPuzzlesByStart=new Map();
function generatePathPuzzle(year, month, dayOfMonth) {
  const day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  let seed=day>>>0;
  seed=Math.imul(seed^(seed>>>16),0x7feb352d);
  seed=Math.imul(seed^(seed>>>15),0x846ca68b);
  seed=(seed^(seed>>>16))>>>0 || 1;
  const start=((day%16)+16)%16;
  if(!pathPuzzlesByStart.has(start)){
    const path=[start],boards=new Map();
    function enumerate(visited){
      if(path.length===16){
        const checkpoints=[path[4],path[8],path[12]],goal=path[15];
        const key=[...checkpoints,goal].join(',');
        if(!boards.has(key))boards.set(key,{start,checkpoints,goal,solution:[...path]});
        return;
      }
      for(const next of pathNeighbors(path[path.length-1])){
        if(visited&(1<<next))continue;
        path.push(next);enumerate(visited|(1<<next));path.pop();
      }
    }
    enumerate(1<<start);
    pathPuzzlesByStart.set(start,[...boards.values()]);
  }
  const boards=pathPuzzlesByStart.get(start);
  return boards[seed%boards.length];
}
// Each reverse step is the inverse of a legal forward move.
function generateSortPuzzle(random = Math.random) {
  let tubes;
  do {
    tubes = [[0,0,0],[1,1,1],[2,2,2],[]];
    let previous = '';
    for (let step=0;step<24;step++) {
      const options=[];
      for(let from=0;from<4;from++) for(let to=0;to<4;to++) {
        const source=tubes[from], target=tubes[to];
        if(from===to || !source.length || target.length===3) continue;
        if(source.length>1 && source[source.length-2]!==source[source.length-1]) continue;
        if(`${to},${from}`===previous) continue;
        options.push([from,to]);
      }
      if(!options.length) break;
      const [from,to]=options[Math.floor(random()*options.length)];
      tubes[to].push(tubes[from].pop()); previous=`${from},${to}`;
    }
  } while (tubes.filter(t=>new Set(t).size>1).length<2);
  return tubes;
}
function generateDailySortPuzzle(year, month, dayOfMonth) {
  // Templates were enumerated from winning states; each needs at least five moves.
  const patterns = ["000121122","001012221","001120122","001201122","001211220","001221102","002021211","002112102","002121201","002211012","010012122","010102212","010122021","010210212","010220121","011010222","011100222","011200212","011210202","011221020","012010212","012021210","012102102","012120021","012200121","012210120","012221001","020021211","020111202","020121021","020210112","020221101","021011202","021021210","021102210","021121002","021201102","021210201","021221010","022012101","022101210","022111200","022201101","100012221","100120212","100201221","100212120","100221210","101020212","101102202","101201202","101212002","101222010","102011022","102020211","102101202","102120021","102201012","102210210","102221100","110022012","110120220","110202102","110220021","111200022","112002201","112020120","112102002","112200210","120001122","120012012","120021210","120102201","120121020","120202011","120211200","121000212","121010220","121021020","121120020","121202010","122001012","122010102","122021001","122102010","122210001","200021121","200111022","200121012","200210121","201001212","201012021","201021120","201101220","201120012","201201012","201212001","202001121","202012110","202101201","202111020","202201011","210001221","210012102","210022101","210102201","210120120","210201012","210212010","211001202","211012020","211022010","211122000","211212000","212002101","212012010","212100201","212120010","212210100","220011210","220101021","220110120","220201011","221001120","221011002","221021100","221102100","221210001"];
  const day = Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  const index=((day%patterns.length)+patterns.length)%patterns.length;
  const rotation=((Math.floor(day/patterns.length)%4)+4)%4;
  const tubes=patterns[index].match(/.{3}/g).map(group=>Array.from(group,Number));
  tubes.push([]);
  return [...tubes.slice(rotation),...tubes.slice(0,rotation)];
}
// Rotate a four-bit mask clockwise: north, east, south, west.
function rotateCircuit(mask, turns=1) {
  for(let i=0;i<turns;i++) mask=((mask << 1) & 15) | (mask >> 3);
  return mask;
}
function generateCircuitPuzzle(year, month, dayOfMonth) {
  const day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  let seed=(day ^ 0xa5b35705)>>>0;
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0;};
  const paths=[[0,3,6,7,4,1,2,5,8],[0,1,2,5,4,3,6,7,8]];
  const path=paths[random()%paths.length], masks=Array(9).fill(0);
  const directions=[[-3,1],[1,2],[3,4],[-1,8]];
  for(let i=0;i<path.length-1;i++) {
    const a=path[i], b=path[i+1], bit=directions.find(([delta])=>delta===b-a)[1];
    masks[a]|=bit; masks[b]|=rotateCircuit(bit,2);
  }
  masks[0]|=8; masks[8]|=2;
  const turns=masks.map(()=>random()%4);
  if(circuitSolved(masks.map((mask,i)=>rotateCircuit(mask,turns[i])))) turns[0]=(turns[0]+1)%4;
  return {masks,turns};
}
function generateEasyCircuitPuzzle(year, month, dayOfMonth) {
  const layouts=[[10,10,12,6,10,9,3,10,10],[12,6,12,5,5,5,3,9,3]];
  const options=layouts.flatMap((masks,layout)=>{
    const corners=masks.flatMap((mask,i)=>rotateCircuit(mask,2)!==mask?[i]:[]),choices=corners.map(i=>[i]);
    for(let a=0;a<corners.length;a++)for(let b=a+1;b<corners.length;b++)choices.push([corners[a],corners[b]]);
    return choices.map(indices=>({layout,indices}));
  });
  const day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  const {layout,indices}=options[((day%options.length)+options.length)%options.length];
  const turns=Array(9).fill(0);for(const index of indices)turns[index]=1;
  return {masks:[...layouts[layout]],turns};
}
function circuitTemplateIndex(day, count) {
  const cycle=Math.floor(day/count);return ((day+73*cycle)%count+count)%count;
}
function generateNormalCircuitPuzzle(year, month, dayOfMonth) {
  const templates=["5g","5m9y","78","5mhr","bk","5n4n","td","5nch","zo","62a8","144","62vn","15x","632u","1s1","659c","1x1","6hw7","2o1","6i3k","9ht","6ioo","9pw","6ivo","a9s","6l1o","agg","6lu7","aid","6o7n","b2o","6ogj","b84","6p2j","ba8","6re8","bed","6xrf","bv4","6xyd","c0l","6yjx","c2o","6yr5","c6p","711r","c8k","71n4","cud","71uc","czl","740s","dgk","7ac6","dm9","7al0","do4","7b73","dsx","7dhw","e90","7dpm","eep","7eat","eio","7ehz","ekx","7gu8","f10","7ju8","f79","7kne","fc0","7mzw","fdt","7n92","j01","7nyz","jc5","7q5m","jxs","7qds","kjk","7qyy","kpw","7r64","ks4","7u33","lc5","7woc","lhs","7xgc","ljp","7zp7","lo4","80f3","m9s","80n0","mc1","82u0","mgg","831m","mxt","83mz","n3l","83u7","n7k","86y0","n9t","89d7","npw","8a5k","nw5","8chb","o0w","8d34","o2p","8dbk","oo1","8fm3","oth","8fp3","1eqc","8ga9","1esg","8gh6","1ewl","8iuf","1fed","8jm7","1fk1","8sbs","1fo4","8v9r","1fq8","8w3j","1g6d","8yf3","1gcw","8z67","1gh1","8ze4","1gj5","91ko","1h50","91su","1ha9","92e3","1o84","92lb","1oac","94rz","1oud","94ys","1p04","95k0","1p28","95qy","1p6d","9b3k","1pn4","9bto","1psl","9c1n","1puo","9e8k","1pyp","9eg8","1q0k","9f1m","1ql1","9f8s","1qpw","9hfg","1qro","9hm7","1rdg","9i7f","1rfk","9ied","1rk1","9kr8","1s1h","9liz","1s75","9qw7","1sb8","9r3g","1sdc","9row","1sth","9rw1","1t00","9u6j","1t45","9us1","1t69","9uz7","1ts4","9x5i","1txd","9xec","1xk5","9y0f","1xvo","a0cb","1ych","a9ze","1yio","aalm","1yno","aatr","1z4w","ad0r","1zad","ad81","1zcg","adti","1zh0","ae0q","1zxc","ah4w","202t","ajju","204x","akcf","2091","aps5","20pd","aqdn","20wx","aqks","211x","asr7","21is","asyk","21ol","atjp","21sw","atqo","21v5","attr","22f8","aw45","22h0","awpl","22lc","awwr","22n5","b5eb","237l","b5lq","239t","b66t","23e8","b6ds"], layouts=[[10,10,12,6,10,9,3,10,10],[12,6,12,5,5,5,3,9,3]];
  const day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  const encoded=parseInt(templates[circuitTemplateIndex(day,templates.length)],36);
  return {masks:[...layouts[encoded>>18]],turns:Array.from({length:9},(_,i)=>(encoded>>(2*i))&3)};
}
function generateHighCircuitPuzzle(year,month,dayOfMonth,size){
 const tables={"4":["0003ac6a663c56c53939","0003a36a693356c53939","0003a36a693c56c5c939","0003a36a693c56c53639","0003a36a693c56c539c9","0003a36a693c56c53936","0003ac9a993c56c53939","0003ac9a693c56c5c939","0003ac9a693c56c53639","0003ac9a693c56c539c9","0003ac9a693c56c53936","0003ac6a993356c53939","0003ac6a993c56353939","0003ac6a69cc56c53939","0003ac6a993c56c53639","0003ac6a993c56c539c9","0003ac6a993c56c53936","0003ac6a663c56c5c939","0003ac6a663c56c539c9","0003ac6a663c56c53936","0003ac6a69cc56c5c939","0003ac6a69cc56c53639","0003ac6a69cc56c53936","0003ac6a693359c53939","0003ac6a693356c5c939","0003ac6a693356c53639","0003ac6a693c56c53639","0003ac6a693356c539c9","0003ac6a693c56c5c936","04079c6c955c693c3aa9","04079c6c955369cc3aa9","04079c6c955369333aa9","04079c6c9553693c3aa6","0407636c955369cc3aa9","0407636c955369333aa9","0407636c9553693c3aa6","04076c9c9553993c3aa9","04076c9c9553663c3aa9","04076c9c9553693ccaa9","0003ac6a693c56c539c9","04076c636553693c3aa9","04076c639553993c3aa9","04076c639553663c3aa9","04076c639553693ccaa9","04076c6c655c693c3aa9","04076c6c655369cc3aa9","04076c6c655369333aa9","04076c6c6553693c3aa6","04076c6c955c993c3aa9","04076c6c955c663c3aa9","04076c6c955c693ccaa9","04076c6c9553663c3aa6","04076c6c6553693c3aa9","04076c6c955369cccaa9","04076c6c9553693ccaa6","040f9aa396c569393aaa","040f9aac96c569c93aaa","040f9aac96c569363aaa","040f9aac96c56939caaa","040f6aa366c569393aaa","040f6aa396c599393aaa","040f6aa396c56939caaa","040f6aac66c569c93aaa","040f6aac66c569363aaa","040f6aac99c569363aaa","04076c6c955c693c3aa9","040f6aac963599393aaa","040f6aac96c599363aaa","040f6aac96c569c9caaa","040f6aac96c56936caaa","040f9aa396a9696c3a93","040f9aac96a6696c3a93","040f9aac96a9699c3a93","040f9aac96a969633a93","040f9aac96a9696cca93","040f9aac96a9696c3a63","040f9aac96a9696c3a9c","040f6aa366a9696c3a93","04076c6c955369333aa9","040f6aa399a9696c3a93","040f6aa396a9996c3a93","040f6aa396a9666c3a93","040f6aa396a9699c3a93","040f6aa396a9696cca93","040f6aa396a9696c3a9c","040f6aac66a6696c3a93","040f6aac66a9699c3a93","040f6aac66a969633a93","040f6aac66a9696c3a63","040f6aac66a9696c3a9c","040f6aac99a969633a93","040f6aac66c569393aaa","040f6aac99a9696c3a9c","040f6aac96a6996c3a93","040f6aac96a6666c3a93","040f6aac96a6696cca93","040f6aac96a6696c3a63","040f6aac96a999633a93","040f6aac96a9996c3a63","040f6aac96a9996c3a9c","040f6aac96a9666c3a9c","040f6aac96a9699cca93","040f6aac96a96963ca93","040f6aac96a9696cca9c","040f6aac66a9696c3a93","040f9c6393956aa93aaa","040f9c6c93656aa93aaa","040f9c6c93956aa63aaa","040f9c6c93956aa9caaa","040f636c93959aa93aaa","040f636c93956aa9caaa","040f6c9c63956aa93aaa","040f6c9c93959aa93aaa","040f6c9c93956aa63aaa","040f6c9c93956aa9caaa","040f6c6363956aa93aaa","040f6c639c956aa93aaa","040f6aac96a9996c3a93","040f6c6393959aa93aaa","040f6c6c93659aa93aaa","040f9c6c95556955ca93","040f9c6c955569553a9c","040f636c955569553a63","040f6c9c955599553a93","040f6c9c955566553a93","040f6c63955599553a93","040f6c63955566553a93","040f6c6c655569553a9c","08039ac63c55c555c939","08036a363c55c5553639","08039aaa3c6cc3953aa9","08036ac93c5535553939","08036ac93c55c555c939","08036ac6cc55c55539c9","08036ac6cc55c5553936","08036ac63355c55539c9","08036ac63355c5553936","08039aaa3aacc6c5c939","08039aaa3aacc6c53639","08039aaa3aacc6c539c9","08036aaacaacc6353939","08036aaacaacc6c53639","08036aaacaacc6c539c9","08036aaa3c6c33953aa9","08036aaacaacc6c53936","08036aaa3aa3c6c5c939","08036aaa3aa3c6c539c9","08036aaa3aac36c539c9","08036aaa3aac36c53936","08036aaa3aacc9c53936","08036aaa3aacc635c939","08036aaa3aacc6c5c936","08039aaa3c9cc3953aa9","08039aaa3c63c3953aa9","08039aaa3c6cc395caa9","08039aaa3c6cc3953aa6","08036ac6cc39c3ac3aa9","08036aaacc63c3953aa9","08036aaacc6cc3653aa9","08036aaacc6cc3953aa6","08036aaa3c9c33953aa9","08036aaa3c9cc395caa9","08036aaa3c6333953aa9","08036aaa3c63cc953aa9","08036aaa3c63c395caa9","08036aaa3c6c33953aa6","08036aaa3c6cc395caa6","08039ac93c39c3ac3aa9","08039ac63cc9c3ac3aa9","08036ac63c3933ac3aa9","08039ac63c36c3ac3aa9","08039ac63c39c3a33aa9","08039ac63c39c3accaa9","08039ac63c39c3ac3aa6","08036a36cc39c3ac3aa9","08036a363c3933ac3aa9","08036a363c39c3a33aa9","08036a363c39c3accaa9","08036ac9cc39c3ac3aa9","08036ac93339c3ac3aa9","08036ac93c3933ac3aa9","08036ac93c39ccac3aa9","080b6aac3c66c5563939","08036ac93c39c3accaa9","08036ac93c39c3ac3aa6","08036ac6cc36c3ac3aa9","08036ac6cc39c3a33aa9","08036ac6cc39c3ac3aa6","08036ac63339c3a33aa9","08036ac63339c3ac3aa6","08036ac63cc933ac3aa9","08036ac63cc9c3accaa9","08036ac63cc9c3ac3aa6","08036ac63c3633ac3aa9","08036ac63c36ccac3aa9","080b6aac3c6935563939","08036ac63c36c3accaa9","08036ac63c3933a33aa9","08036ac63c3933ac3aa6","08036ac63c39ccac3aa6","08036ac63c39c3a3caa9","08036ac63c39c3accaa6","080b9aa33c69c5563939","080b9aac3c99c5563939","080b9aac3c69c5593939","080b9aac3c69c55639c9","080b9aac3c69c5563936","080b6aa33369c5563939","0c0f9c6c53953c69a93a","080b6aa33c6935563939","080b6aa33c69c556c939","080b6aa33c69c5563639","080b6aaccc69c5593939","080b6aaccc69c55639c9","080b6aaccc69c5563936","080b6aac3369c5593939","080b6aac3369c55639c9","080b6aac3369c5563936","080b6aac3c9935563939","080b6aac3c99c556c939","080b6aac3c99c5563639","0c0f636c53953c69a93a","080b6aac3c6635563939","080b6aac3c66c556c939","080b6aac3c66c5563639","080b6aac3c6935593939","080b6aac3c6935563936","080b6aac3c69c559c939","0c0f9c6353953c69a93a","0c0f9c6c53953369a93a","0c0f9c6c53953c99a93a","0c0f9c6c53953c66a93a","0c0f9c6c53953c69a63a","0c0f9c6c53953c69a9ca","0c0f6c6353953c69a93a","0c0f636c5395cc69a93a","0c0f636c53953c99a93a","0c0f636c53953c66a93a","0c0f636c53953c69a63a","0c0f636c53953c69a9ca","0c0f6c9c5395cc69a93a","0c0f6c9c53953369a93a","0c0f6c9c53953c66a93a","0c0f6c9c53953c69a63a","0c0f6c9c53953c69a9ca","0c0f6c635395cc69a93a","0c0f6c6353953369a93a","0c0f6c6c53953369a93a","0c0f6c6353953c99a93a","0c0f6c6353953c69a63a","0c0f6c6353953c69a9ca","0c0f6c6c5c953c66a93a","0c0f6c6c5365cc69a93a","0c0f6c6c5395cc66a93a","0c0f6c6c5395cc69a9ca","0c0f6c6c53953c66a63a"],"5":["0004ac6aa633ac3ac696a93c3aaa9","0004ac6aa695cc3c395696c53a939","0004ac6c6695393c6ac696c53a939","0004ac6c6695393c56c633953aaa9","0004c6ac6396956c5695396c3aaa9","0004c6ac6336956a96956c3c393a9","0004c6c6a3956c6c3c553a953aaa9","0004c6c6a3953c6ca695393c3aaa9","0004c6c6a3953c6a9695cc3c393a9","0004c6aaa53c6c3c395696953a939","0004c6ac656c393c3ac696c53a939","0004c6ac653c693c56c693953aaa9","000eac6ac693c53a9536a93c3aaa9","000eac6ac69569569565a695393a9","000ec6aac396a96a96a56c6c393a9","0018aac6c6939553ac556c39393aa","0018aac6c6c335556a95396c3aa93","0018aac6c6c395535a956c6c39393","0018ac6ac695693c53c635693a93a","0018ac6ac693c53c695695c93a93a","0018ac6ac633c53c695693c53aa93","0018ac6ac695c95693c556a9393aa","0018ac6ac695695633c53c693a93a","0018ac6ac693c556a9556c693a93a","0018c6aac396c56c539539cc3aa93","0018c6aac336c56a93956c6c39393","0018c6aac396596a96c56c5539393","0018c6c6c393956ccc5539393aaaa","0018c6c6c393956c6a95696c3aa93","0018c6c6c393956aaa956ccc39393","0018c6aac56c693c53c695693a93a","0018c6aac53a953c695695693a93a","0018c6aac53c693ca3c693c53aa93","0a046aac656c5595395636c53a939","0a046aac656a9593c696a96c3aaa9","0a046ac6a5c93c93ac56aa953aaa9","0a046ac6a5696c93c696a93c3aaa9","0a046ac6a5693c95cc5695553a939","0a046ac6a5693c956a9633ac3aaa9","0a046c6c65395596c55693353aaa9","0a046c6c65695596a95696c53a939","0a046c6aa5535c93c696a93c3aaa9","0a046c6aa5556c95695696c53a939","0a046c6c655539953ac636c53a939","0a046aac63ac39ac3ac696953a939","0a046aac635c39ac56c693953aaa9","0a046aac63c635c53c555695393a9","0a046ac6a3c53cc56c555695393a9","0a046aaaa3c6acc39695cc3c393a9","0a046aac63c695c53c553ca53a939","0a046ac6a3953cc53c553c553a939","0a046aac63ac69c696c53a953aaa9","0a0e6aaac56c6995696696c53a939","0a0e6ac6c5695595693633ac3aaa9","0a0e6c6ac5396996c56693353aaa9","0a0e6c6ac5696996a96696c53a939","0a0e6c6ac5539593c536a93c3aaa9","0a0e6aaac3ac69c635655695393a9","0a0e6aaac3c6c5c39535cc3c393a9","0a0e6ac6c3c395c3ac356c6c393a9","0a0e6aaac396a9c53c653c553a939","0a0e6ac6c3c335c56c35393c3aaa9","0a186aaac56ac5939396a96c3aa93","0a186ac6c5695595695635693a93a","0a186ac6c5695595695693953aa93","0a186c6ac5696996c3c693a93aaaa","0a186c6ac5539595695695693a93a","0a186c6ac553c595c95693c53aa93","0a186aaac3c6c5a95396596c3aa93","0a186ac6c3c395a96a96a9cc3aa93","0a186ac6c39395c56c555539393aa","0a186ac6c3c335c56a95556c39393","0a186aaac3ac69c633c556a9393aa","0a186aaac3c6c5c39555cc5539393","0a186ac6c3c395c3ac556ca539393","0a186aaac396a9c53ac53c693a93a","0a186ac6c3c5a5c539553c693a93a","0a186aaac3ac69c633c53c693a93a","0a186aaac3aac5c6a9556c693a93a","0a186ac6c3c395c56c5539a53aa93","0a186aaac35c69c693c53ac53aa93","14046aac63c635695695693c93aa9","14046ac6a3c53c696c556a9593aa9","14046ac6a3c53c695695c93c93aa9","14046aaaa56c6c393956c69593939","14046aac65cc39393ac6c6c593939","14046c6c6539693aaac6c6c593939","14046aac656c3939a6c6c39593aa9","14046c6c6539393ac6c6939593aa9","14046c6c6539553ac396c35c93aa9","14046ac6a5c93c53ac53c695a93a9","14046ac6a5696c53c693c53ca93a9","14046c6aa553ac539693c53ca93a9","14046aac63c695693c539695a93a9","14046ac6a3c53c693c53c635a93a9","14046ac6a3953c695693c53ca93a9","14046c6aa539cc56a95396c5aa939","14046aac656c39556ac396c5aa939","14046c6c65393956aac336c5aa939","140e6c6ac539693ac3a6c35c93aa9","140e6c6ac5a3c553c533c53ca93a9","140e6aaac3acc96a9563c695a93a9","14186aaac3c6c569a395696c93a93","14186ac6c3c395696c55c93993aaa","14186ac6c3c395696a9569cc93a93","14186aaac5cc693953c6c5699393a","14186aaac56a95396956c5699393a","14186c6ac539693a93c6c5699393a","14186aaac56c693953c693c593a93","14186c6ac539693ac3c6c39593a93","14186aaac396c5695393c56ca9393","14186ac6c3c335696c53c539a93aa","14186ac6c3c39569ca93c56ca9393","14186aaac3ac696a93c396a9a93aa","0004ac6aa693ac3a6696a93c3aaa9","0004ac6aa6956c3c3956c6c53a939","0004ac6c6695393c3ac696653a939","0004ac6c66c5393c56c693953aaa9","0004c6ac6396c56c5695393c3aaa9","0004c6ac6396956ac6956c3c393a9","0004c6c6a3953c6c3c559a953aaa9","0004c6c6a3953c6c5695399c3aaa9","0004c6c6a3c53c6a96956c3c393a9","0004c6aaa53c3c3c395696c53a939","0004c6ac653c393c9ac696c53a939","0004c6ac653c393c56c6c3953aaa9","000eac6ac693c53ac536a99c3aaa9","000eac6ac6c5695695655695393a9","000ec6aac396596a96a56c3c393a9","0018aac6c6c395535c556c39393aa","0018aac6c6c395556a95996c3aa93","0018aac6c6c39553aa956c3c39393","0018ac6ac6c5693c53c695693a93a","0018ac6ac693653c695695693a93a","0018ac6ac693c53c395693c53aa93","0018ac6ac695695693c5a6a9393aa","0018ac6ac695695693c53c393a93a","0018ac6ac6c3c556a9553c693a93a","0018c6aac396656c5395396c3aa93","0018c6aac396c56ac3956c6c39393","0018c6aac396a96a96c53c5539393","0018c6c6c393956c6c5539993aaaa","0018c6c6c3c3956c6a95396c3aa93","0018c6c6c393c56aaa956c6c39393","0018c6aac53c693ca3c695693a93a","0018c6aac53ac53c6956c5693a93a","0018c6aac53c693c53c693653aa93","0a046aac653c5595395696c53a939","0a046aac656ac593c696a93c3aaa9","0a046ac6a5693c935c56aa953aaa9","0a046ac6a5693c93c696593c3aaa9","0a046ac6a5693c956c5695a53a939","0a046ac6a5393c956a9693ac3aaa9","0a046c6c6539a596c55693953aaa9","0a046c6c65395596595696c53a939","0a046c6aa553ac93c696593c3aaa9","0a046c6aa5556c95395696653a939","0a046c6c65a539953ac696c53a939","0a046aac63ac99ac3ac696c53a939","0a046aac63ac39aca6c693953aaa9","0a046aac63c695c53c55a695393a9","0a046ac6a3c53cc53c5556c5393a9","0a046aaaa366acc396956c3c393a9","0a046aac63c6c5c53c553c553a939","0a046ac6a3c53cc59c553c553a939","0a046aac63ac39c696c59a953aaa9","0a0e6aaac56c6995396696653a939","0a0e6ac6c5395595693693ac3aaa9","0a0e6c6ac5393996c56693953aaa9","0a0e6c6ac5396996596696c53a939","0a0e6c6ac553c593c536593c3aaa9","0a0e6aaac3ac69c6956556c5393a9","0a0e6aaac366c5c395356c3c393a9","0a0e6ac6c3c3c5c3ac356c3c393a9","0a0e6aaac3c6a9c59c653c553a939","0a0e6ac6c3c395c56c35993c3aaa9","0a186aaac56ac593c396a93c3aa93","0a186ac6c5395595695695693a93a","0a186ac6c569a595695693c53aa93","0a186c6ac539699663c693a93aaaa","0a186c6ac553c5956956c5693a93a","0a186c6ac553c595695693653aa93","0a186aaac366c5a95396a96c3aa93","0a186ac6c3c3c5a96a96a96c3aa93","0a186ac6c3c395c53c555539393aa","0a186ac6c3c395c56a95a56c39393","0a186aaac3ac69c693c55659393aa","0a186aaac366c5c395556c5539393","0a186ac6c3c3c5c3ac556c5539393","0a186aaac3c6a9c59ac53c693a93a","0a186ac6c3c555c539559c693a93a","0a186aaac3ac69c693c53c393a93a","0a186aaac35ac5c6a9553c693a93a","0a186ac6c3c3c5c56c5539553aa93","0a186aaac3ac69c6c3c53ac53aa93","14046aac63c695695695393c93aa9","14046ac6a3c53c693c556ac593aa9","14046ac6a3653c695695693c93aa9","14046aaaa56c3c393956c6c593939","14046aac656c39399ac6c6c593939","14046c6c6539393aaac666c593939","14046aac656c393956c6c3c593aa9","14046c6c6599393ac6c6c39593aa9","14046c6c6539a53ac396c3ac93aa9","14046ac6a5693c535c53c695a93a9","14046ac6a5693c53c693653ca93a9","14046c6aa553ac53c693c59ca93a9","14046aac636695693c53c695a93a9","14046ac6a3c59c693c53c695a93a9","14046ac6a3c53c69a693c53ca93a9","14046c6aa5396c56a953c6c5aa939","14046aac656c39553ac39665aa939","14046c6c65993956aac396c5aa939","140e6c6ac539393ac3a6c3ac93aa9","140e6c6ac553c5536533c53ca93a9","140e6aaac3ac696a95636695a93a9","14186aaac3c6c5695395693c93a93","14186ac6c36395696c55693993aaa","14186ac6c3c3c5696a95696c93a93","14186aaac56c6939a3c6c5699393a","14186aaac56ac539695665699393a","14186c6ac539693ac3c6c5399393a","14186aaac53c693953c6c3c593a93","14186c6ac539393ac3c6c3c593a93","14186aaac3c6c569a393c56ca9393","14186ac6c3c395696c536539a93aa","14186ac6c3c395696a93c53ca9393","14186aaac35c696a93c3c6a9a93aa","0004ac6aa693ac3ac696a96c3aaa9","0004ac6aa6356c3c395696c53a939","0004ac6c6695693c3ac696c53a939","0004ac6c6695393ca6c693953aaa9","0004c6ac6396956c5695693c3aaa9","0004c6ac6396956a96956c6c393a9","0004c6c6a3353c6c3c553a953aaa9","0004c6c6a3956c6c5695393c3aaa9","0004c6c6a3953c6a36956c3c393a9","0004c6aaa53c6c3c395636c53a939","0004c6ac653c393c3ac696953a939","0004c6ac656c393c56c693953aaa9","000eac6ac693953ac536a93c3aaa9","000eac6ac695695635655695393a9","000ec6aac396a96a96a5cc3c393a9","0018aac6c6c39553ac556c69393aa","0018aac6c69395556a95396c3aa93","0018aac6c6c33553aa956c6c39393","0018ac6ac695693ca3c695693a93a","0018ac6ac693c53c695635693a93a","0018ac6ac693c53c695693953aa93","0018ac6ac635695693c556a9393aa","0018ac6ac695c95693c53c693a93a","0018ac6ac693c55659553c693a93a","0018c6aac396c56c5395696c3aa93","0018c6aac396c56a93956ccc39393","0018c6aac336a96a96c56c5539393","0018c6c6c393356c6c5539393aaaa"]};
 const day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000),table=tables[size],entry=table[circuitTemplateIndex(day,table.length)];
 return {size,start:parseInt(entry.slice(0,2),16),end:parseInt(entry.slice(2,4),16),masks:[...entry.slice(4)].map(x=>parseInt(x,16)),turns:Array(size*size).fill(0)};
}
function generateHardCircuitPuzzle(year, month, dayOfMonth) {
  const templates=["1","5m9t","1c","5mag","2p","5mb8","44","5mc4","5s","5md5","74","5mha","80","5mi0","8h","5mis","91","5mk3","ac","5n2y","b5","5n48","cg","5n9i","dc","5nb4","sh","5pg4","ut","5ph0","zk","5pik","10w","5q81","139","5q94","169","5slp","1n4","5smd","1r5","5ssh","1sh","5stv","1vk","5tm8","2dh","5vro","2f4","5vss","2ht","5vth","2jo","5w0g","2kx","5wkc","2nl","5yx0","2q9","5yxk","35w","5yy9","378","5yz0","38k","5z44","3b4","5zpf","3cx","5zqc","3yc","6239","41t","6250","4qo","62v6","4s4","658w","4w4","659s","5j8","6611","5kg","68fk","5n4","6bkd","5ro","6blc","6io","6br7","6kg","6ccg","7b4","6epy","7ww","6equ","8pc","6fi8","8xs","6hwl","9hx","6l1f","9kg","6l3k","9n4","6o7k","9oh","6o89","9ts","6o90","aas","6oei","adg","6ozv","b28","6rcz","b4g","6s74","buo","6uj9","bw4","6ups","c01","6xpc","cnl","70u9","coh","70us","cpt","70w0","cr4","70wk","csh","7130","cu8","71o2","cw0","740p","dg0","747g","dhs","7763","dkg","7775","dmo","7ac5","e9w","7aio","edd","7dhp","f0k","7dj4","f2o","7dpc","f5s","7gni","fwg","7goi","glc","7jt6","hq8","7q4i","iys","7q56","j44","7qbk","jwh","7tar","lcg","7wg4","m4w","7wh6","m9c","82tc","mcg","8fer","mgw","8ffl","n40","8fgu","oow","8fm8","1el1","8g7a","1em8","8iku","1en4","8ilu","1eo1","8lqq","1eph","8ow0","1eq8","8owm","1erk","8oxw","1ev4","8s1u","1fcw","8s2p","1fes","8s3p","1fjk","8v7l","1g74","8w00","1g8w","8yfk","1gas","94pt","1gxt","97us","1h0k","97w1","1h38","9b1u","1hqc","9hcm","1i00","9i4g","1ji8","9qtc","1kw0","9tzh","1l1d","9u0s","1loh","9u1a","1mh0","9u74","1n9g","9usc","1o1w","9x50","1p6o","9xc4","1r7k","a0ar","1rcw","a0bl","1rg4","a0j4","1s01","a3gx","1t10","a48w","1tvk","a7g2","1uhc","aj9o","20ox","amgw","20qp","avy8","229t","b5dt"];
  const layouts=[[10,10,12,6,10,9,3,10,10],[12,6,12,5,5,5,3,9,3]],day=Math.floor(Date.UTC(year,month-1,dayOfMonth)/86400000);
  const encoded=parseInt(templates[circuitTemplateIndex(day,templates.length)],36);
  return {masks:[...layouts[encoded>>18]],turns:Array.from({length:9},(_,i)=>(encoded>>(2*i))&3)};
}
function circuitTrace(masks, size=3, start=0, end=8) {
  let index=start, incoming=8, visited=0;
  const reached=[];
  while(true) {
    if(visited & (1<<index) || !(masks[index]&incoming)) return {reached,won:false};
    visited|=1<<index; reached.push(index);
    const outgoing=masks[index]^incoming;
    if(index===end && outgoing===2) return {reached,won:visited===(1<<(size*size))-1};
    const row=Math.floor(index/size), col=index%size;
    if((outgoing===1&&row===0)||(outgoing===2&&col===size-1)||(outgoing===4&&row===size-1)||(outgoing===8&&col===0)) return {reached,won:false};
    const delta={1:-size,2:1,4:size,8:-1}[outgoing];
    if(delta===undefined) return {reached,won:false};
    index+=delta; incoming=rotateCircuit(outgoing,2);
  }
}
function circuitSolved(masks, size=3, start=0, end=8) { return circuitTrace(masks,size,start,end).won; }
function generateDailyBalance(date) {
  const [year,month,day]=date.split('-').map(Number), dayNumber=Math.floor(Date.UTC(year,month-1,day)/86400000);
  const cycle=Math.floor(dayNumber/24), dayInCycle=((dayNumber%24)+24)%24;
  let index=((dayInCycle+7*cycle)%24+24)%24;
  const pool=[0,1,2,3], result=[];
  for(const divisor of [6,2,1,1]) {const choice=Math.floor(index/divisor);index%=divisor;result.push(pool.splice(choice,1)[0]);}
  return result;
}
function swapSums(values) {
  return [0,1,2].map(row=>values.slice(row*3,row*3+3).reduce((a,b)=>a+b,0))
    .concat([0,1,2].map(col=>values[col]+values[col+3]+values[col+6]));
}
function generateSwapPuzzle(random=Math.random) {
  const mix=items=>{const result=[...items];for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}return result;};
  const goal=mix([1,2,3,4,5,6,7,8,9]), targets=swapSums(goal);
  let values;
  for(let attempt=0;attempt<20;attempt++) {
    values=mix(goal);
    if(!swapSums(values).every((sum,index)=>sum===targets[index]))return {goal,targets,values};
  }
  values=[...goal];[values[0],values[4]]=[values[4],values[0]];
  return {goal,targets,values};
}
function generateDailySwap(date) {
  let seed=(Math.floor(Date.parse(`${date}T00:00:00Z`)/86400000)^0x7a1234b5)>>>0 || 1;
  return generateSwapPuzzle(()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;});
}
function shiftLine(values, axis, index) {
  const next=[...values], cells=axis==='row' ? [index*3,index*3+1,index*3+2] : [index,index+3,index+6];
  cells.forEach((cell,i)=>{next[cells[(i+1)%3]]=values[cell];});
  return next;
}
function generateShiftPuzzle(random=Math.random) {
  let values=[1,2,3,4,5,6,7,8,9];const scramble=[];
  for(let i=0;i<12;i++) {
    const move=Math.floor(random()*6), axis=move<3?'row':'column', index=move%3;
    values=shiftLine(values,axis,index);scramble.push([axis,index]);
  }
  if(values.every((value,index)=>value===index+1)) {
    values=shiftLine(values,'row',0);scramble.push(['row',0]);
  }
  return {values,scramble};
}
function generateNumberQuiz(random=Math.random) {
  const n=(min,max)=>min+Math.floor(random()*(max-min+1));
  const arithmetic=()=>{const start=n(1,9),step=n(2,6);return {terms:Array.from({length:4},(_,i)=>start+step*i),answer:start+step*4,hint:'同じ数を足す',explanation:`前の数に${step}を足すよ。`}};
  const multiply=()=>{const start=n(1,3),factor=n(2,3);return {terms:Array.from({length:4},(_,i)=>start*factor**i),answer:start*factor**4,hint:'同じ数をかける',explanation:`前の数に${factor}をかけるよ。`}};
  const alternating=()=>{const start=n(1,5),first=n(1,3),second=n(4,6),terms=[start];for(let i=0;i<3;i++)terms.push(terms.at(-1)+(i%2?second:first));return {terms,answer:terms.at(-1)+second,hint:'2つの数を交互に足す',explanation:`${first}と${second}を交互に足すよ。`}};
  const squares=()=>{const start=n(1,4);return {terms:Array.from({length:4},(_,i)=>(start+i)**2),answer:(start+4)**2,hint:'連続する数の2乗',explanation:`${start}、${start+1}、${start+2}、${start+3}、${start+4}をそれぞれ2乗するよ。`}};
  const descending=()=>{const step=n(2,5),start=n(4,8)*step;return {terms:Array.from({length:4},(_,i)=>start-step*i),answer:start-step*4,hint:'同じ数を引く',explanation:`前の数から${step}を引くよ。`}};
  const questions=[arithmetic(),multiply(),alternating(),squares(),descending()];
  for(const question of questions){const choices=new Set([question.answer]);for(let offset=1;choices.size<4;offset++) {if(question.answer-offset>=0)choices.add(question.answer-offset);if(choices.size<4)choices.add(question.answer+offset)}question.choices=[...choices];for(let i=question.choices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[question.choices[i],question.choices[j]]=[question.choices[j],question.choices[i]]}}
  for(let i=questions.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[questions[i],questions[j]]=[questions[j],questions[i]]}
  return questions;
}
function generateMirrorPattern(random=Math.random) {
  const indices=Array.from({length:9},(_,i)=>i);
  for(let i=indices.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[indices[i],indices[j]]=[indices[j],indices[i]];}
  const count=3+Math.floor(random()*4),filled=new Set(indices.slice(0,count));
  const pattern=Array.from({length:9},(_,i)=>filled.has(i));
  if([0,3,6].every(i=>pattern[i]===pattern[i+2])){
    const value=count===6;
    const index=[0,3,6].find(i=>pattern[i]===value);
    pattern[index]=!value;
  }
  return pattern;
}
let threeMode='solo';
const threeLines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function threeWinningLine(cells) {
  return threeLines.find(([a,b,c])=>cells[a] && cells[a]===cells[b] && cells[b]===cells[c]) ?? null;
}
function threeWinner(cells) {
  const line=threeWinningLine(cells);return line ? cells[line[0]] : null;
}
function chooseThreeMove(cells,random=Math.random) {
  const empty=cells.flatMap((v,i)=>v===null?[i]:[]);
  for(const mark of ['computer','player']) for(const index of empty) {
    const trial=[...cells];trial[index]=mark;
    if(threeWinner(trial)===mark)return index;
  }
  return empty.length?empty[Math.floor(random()*empty.length)]:null;
}
const sortTrialBoards={"easy":[["00|111|222|0",1],["000|11|222|1",1],["000|111|22|2",1],["00|111|0|222",1],["000|11|1|222",1],["000|111|2|22",1],["00|222|111|0",1],["000|22|111|2",1],["000|222|11|1",1],["00|222|0|111",1],["000|22|2|111",1],["000|222|1|11",1],["00|0|111|222",1],["000|1|11|222",1],["000|2|111|22",1],["00|0|222|111",1],["000|2|22|111",1],["000|1|222|11",1],["11|000|222|1",1],["111|00|222|0",1],["111|000|22|2",1],["11|000|1|222",1],["111|00|0|222",1],["111|000|2|22",1],["11|222|000|1",1],["111|22|000|2",1],["111|222|00|0",1],["11|222|1|000",1],["111|22|2|000",1],["111|222|0|00",1],["11|1|000|222",1],["111|0|00|222",1],["111|2|000|22",1],["11|1|222|000",1],["111|2|22|000",1],["111|0|222|00",1],["22|000|111|2",1],["222|00|111|0",1],["222|000|11|1",1],["22|000|2|111",1],["222|00|0|111",1],["222|000|1|11",1],["22|111|000|2",1],["222|11|000|1",1],["222|111|00|0",1],["22|111|2|000",1],["222|11|1|000",1],["222|111|0|00",1],["22|2|000|111",1],["222|0|00|111",1],["222|1|000|11",1],["22|2|111|000",1],["222|1|11|000",1],["222|0|111|00",1],["0|00|111|222",1],["1|000|11|222",1],["2|000|111|22",1],["0|00|222|111",1],["2|000|22|111",1],["1|000|222|11",1],["1|11|000|222",1],["0|111|00|222",1],["2|111|000|22",1],["1|11|222|000",1],["2|111|22|000",1],["0|111|222|00",1],["2|22|000|111",1],["0|222|00|111",1],["1|222|000|11",1],["2|22|111|000",1],["1|222|11|000",1],["0|222|111|00",1]],"normal":[["001|2|22|011",5],["2|110|22|010",5],["012|1|22|010",5],["021|1|22|010",5],["022|11|2|010",5],["0|102|22|011",5],["0|101|222|01",5],["0|120|22|011",5],["00|122|2|011",5],["00|121|22|01",5],["002|11|1|022",5],["1|11|220|020",5],["011|1|22|020",5],["012|11|2|020",5],["021|11|2|020",5],["0|11|201|022",5],["0|111|202|02",5],["0|11|210|022",5],["00|1|211|022",5],["00|11|212|02",5],["2|110|22|100",5],["012|1|22|100",5],["010|1|222|10",5],["021|1|22|100",5],["022|11|2|100",5],["020|11|22|10",5],["001|2|22|101",5],["0|102|22|101",5],["0|120|22|101",5],["00|122|2|101",5],["00|112|0|122",5],["00|0|221|121",5],["0|100|22|121",5],["00|102|2|121",5],["00|120|2|121",5],["0|11|200|122",5],["00|1|201|122",5],["00|11|202|12",5],["00|1|210|122",5],["000|1|212|12",5],["1|11|220|200",5],["011|1|22|200",5],["012|11|2|200",5],["010|11|22|20",5],["021|11|2|200",5],["020|111|2|20",5],["002|11|1|202",5],["0|11|201|202",5],["0|11|210|202",5],["00|1|211|202",5],["00|0|221|211",5],["0|100|22|211",5],["00|102|2|211",5],["00|101|22|21",5],["00|120|2|211",5],["000|121|2|21",5],["00|112|0|212",5],["0|11|200|212",5],["00|1|201|212",5],["00|1|210|212",5],["001|2|011|22",5],["2|110|010|22",5],["012|1|010|22",5],["021|1|010|22",5],["022|11|010|2",5],["0|101|01|222",5],["0|102|011|22",5],["0|120|011|22",5],["00|121|01|22",5],["00|122|011|2",5],["002|11|022|1",5],["1|11|020|220",5],["011|1|020|22",5],["012|11|020|2",5],["021|11|020|2",5],["0|11|022|201",5],["0|111|02|202",5],["0|11|022|210",5],["00|1|022|211",5],["00|11|02|212",5],["2|110|100|22",5],["010|1|10|222",5],["012|1|100|22",5],["021|1|100|22",5],["020|11|10|22",5],["022|11|100|2",5],["001|2|101|22",5],["0|102|101|22",5],["0|120|101|22",5],["00|122|101|2",5],["00|112|122|0",5],["0|100|121|22",5],["00|102|121|2",5],["00|0|121|221",5],["00|120|121|2",5],["0|11|122|200",5],["00|1|122|201",5],["00|11|12|202",5],["00|1|122|210",5],["000|1|12|212",5],["1|11|200|220",5],["011|1|200|22",5],["010|11|20|22",5],["012|11|200|2",5],["021|11|200|2",5],["020|111|20|2",5],["002|11|202|1",5],["0|11|202|201",5],["0|11|202|210",5],["00|1|202|211",5],["0|100|211|22",5],["00|101|21|22",5],["00|102|211|2",5],["00|0|211|221",5],["00|120|211|2",5],["000|121|21|2",5],["00|112|212|0",5],["0|11|212|200",5],["00|1|212|201",5],["00|1|212|210",5],["002|1|11|022",5],["1|220|11|020",5],["021|2|11|020",5],["012|2|11|020",5],["011|22|1|020",5],["0|201|11|022",5],["0|202|111|02",5],["0|210|11|022",5],["00|211|1|022",5],["00|212|11|02",5],["001|22|2|011",5],["2|22|110|010",5],["022|2|11|010",5],["021|22|1|010",5],["012|22|1|010",5],["0|22|102|011",5],["0|222|101|01",5],["0|22|120|011",5],["00|2|122|011",5],["00|22|121|01",5],["1|220|11|200",5],["021|2|11|200",5],["020|2|111|20",5],["012|2|11|200",5],["011|22|1|200",5],["010|22|11|20",5],["002|1|11|202",5],["0|201|11|202",5],["0|210|11|202",5],["00|211|1|202",5],["00|221|0|211",5],["00|0|112|212",5],["0|200|11|212",5],["00|201|1|212",5],["00|210|1|212",5],["0|22|100|211",5],["00|2|102|211",5],["00|22|101|21",5],["00|2|120|211",5],["000|2|121|21",5],["2|22|110|100",5],["022|2|11|100",5],["021|22|1|100",5],["020|22|11|10",5],["012|22|1|100",5],["010|222|1|10",5],["001|22|2|101",5],["0|22|102|101",5],["0|22|120|101",5],["00|2|122|101",5],["00|0|112|122",5],["0|200|11|122",5],["00|201|1|122",5],["00|202|11|12",5],["00|210|1|122",5],["000|212|1|12",5],["00|221|0|121",5],["0|22|100|121",5],["00|2|102|121",5],["00|2|120|121",5],["002|1|022|11",5],["1|220|020|11",5],["021|2|020|11",5],["012|2|020|11",5],["011|22|020|1",5],["0|202|02|111",5],["0|201|022|11",5],["0|210|022|11",5],["00|212|02|11",5],["00|211|022|1",5],["001|22|011|2",5],["2|22|010|110",5],["022|2|010|11",5],["021|22|010|1",5],["012|22|010|1",5],["0|22|011|102",5],["0|222|01|101",5],["0|22|011|120",5],["00|2|011|122",5],["00|22|01|121",5],["1|220|200|11",5],["020|2|20|111",5],["021|2|200|11",5],["012|2|200|11",5],["010|22|20|11",5],["011|22|200|1",5],["002|1|202|11",5],["0|201|202|11",5],["0|210|202|11",5],["00|211|202|1",5],["00|221|211|0",5],["0|200|212|11",5],["00|201|212|1",5],["00|0|212|112",5],["00|210|212|1",5],["0|22|211|100",5],["00|2|211|102",5],["00|22|21|101",5],["00|2|211|120",5],["000|2|21|121",5],["2|22|100|110",5],["022|2|100|11",5],["020|22|10|11",5],["021|22|100|1",5],["012|22|100|1",5],["010|222|10|1",5],["001|22|101|2",5],["0|22|101|102",5],["0|22|101|120",5],["00|2|101|122",5],["0|200|122|11",5],["00|202|12|11",5],["00|201|122|1",5],["00|0|122|112",5],["00|210|122|1",5],["000|212|12|1",5],["00|221|121|0",5],["0|22|121|100",5],["00|2|121|102",5],["00|2|121|120",5],["001|011|2|22",5],["2|010|110|22",5],["012|010|1|22",5],["021|010|1|22",5],["022|010|11|2",5],["0|01|101|222",5],["0|011|102|22",5],["0|011|120|22",5],["00|01|121|22",5],["00|011|122|2",5],["002|022|11|1",5],["1|020|11|220",5],["011|020|1|22",5],["012|020|11|2",5],["021|020|11|2",5],["0|02|111|202",5],["0|022|11|201",5],["0|022|11|210",5],["00|02|11|212",5],["00|022|1|211",5],["2|100|110|22",5],["010|10|1|222",5],["012|100|1|22",5],["020|10|11|22",5],["021|100|1|22",5],["022|100|11|2",5],["001|101|2|22",5],["0|101|102|22",5],["0|101|120|22",5],["00|101|122|2",5],["0|121|100|22",5],["00|121|102|2",5],["00|121|0|221",5],["00|121|120|2",5],["0|122|11|200",5],["00|12|11|202",5],["00|122|1|201",5],["00|122|1|210",5],["000|12|1|212",5],["00|122|112|0",5],["1|200|11|220",5],["010|20|11|22",5],["011|200|1|22",5],["012|200|11|2",5],["020|20|111|2",5],["021|200|11|2",5],["002|202|11|1",5],["0|202|11|201",5],["0|202|11|210",5],["00|202|1|211",5],["0|211|100|22",5],["00|21|101|22",5],["00|211|102|2",5],["00|211|0|221",5],["00|211|120|2",5],["000|21|121|2",5],["0|212|11|200",5],["00|212|1|201",5],["00|212|1|210",5],["00|212|112|0",5],["002|022|1|11",5],["1|020|220|11",5],["021|020|2|11",5],["012|020|2|11",5],["011|020|22|1",5],["0|02|202|111",5],["0|022|201|11",5],["0|022|210|11",5],["00|02|212|11",5],["00|022|211|1",5],["001|011|22|2",5],["2|010|22|110",5],["022|010|2|11",5],["021|010|22|1",5],["012|010|22|1",5],["0|01|222|101",5],["0|011|22|102",5],["0|011|22|120",5],["00|01|22|121",5],["00|011|2|122",5],["1|200|220|11",5],["020|20|2|111",5],["021|200|2|11",5],["010|20|22|11",5],["012|200|2|11",5],["011|200|22|1",5],["002|202|1|11",5],["0|202|201|11",5],["0|202|210|11",5],["00|202|211|1",5],["0|212|200|11",5],["00|212|201|1",5],["00|212|0|112",5],["00|212|210|1",5],["0|211|22|100",5],["00|21|22|101",5],["00|211|2|102",5],["00|211|2|120",5],["000|21|2|121",5],["00|211|221|0",5],["2|100|22|110",5],["020|10|22|11",5],["022|100|2|11",5],["021|100|22|1",5],["010|10|222|1",5],["012|100|22|1",5],["001|101|22|2",5],["0|101|22|102",5],["0|101|22|120",5],["00|101|2|122",5],["0|122|200|11",5],["00|12|202|11",5],["00|122|201|1",5],["00|122|0|112",5],["00|122|210|1",5],["000|12|212|1",5],["0|121|22|100",5],["00|121|2|102",5],["00|121|2|120",5],["00|121|221|0",5],["110|2|22|100",5],["2|001|22|101",5],["102|0|22|101",5],["120|0|22|101",5],["122|00|2|101",5],["1|012|22|100",5],["1|010|222|10",5],["1|021|22|100",5],["11|022|2|100",5],["11|020|22|10",5],["112|00|0|122",5],["0|00|221|121",5],["100|0|22|121",5],["102|00|2|121",5],["120|00|2|121",5],["1|00|210|122",5],["1|000|212|12",5],["1|00|201|122",5],["11|0|200|122",5],["11|00|202|12",5],["2|001|22|011",5],["102|0|22|011",5],["101|0|222|01",5],["120|0|22|011",5],["122|00|2|011",5],["121|00|22|01",5],["110|2|22|010",5],["1|012|22|010",5],["1|021|22|010",5],["11|022|2|010",5],["11|002|1|022",5],["11|1|220|020",5],["1|011|22|020",5],["11|012|2|020",5],["11|021|2|020",5],["1|00|211|022",5],["11|0|210|022",5],["11|00|212|02",5],["11|0|201|022",5],["111|0|202|02",5],["0|00|221|211",5],["100|0|22|211",5],["102|00|2|211",5],["101|00|22|21",5],["120|00|2|211",5],["121|000|2|21",5],["112|00|0|212",5],["1|00|210|212",5],["1|00|201|212",5],["11|0|200|212",5],["11|1|220|200",5],["1|011|22|200",5],["11|012|2|200",5],["11|010|22|20",5],["11|021|2|200",5],["111|020|2|20",5],["11|002|1|202",5],["1|00|211|202",5],["11|0|210|202",5],["11|0|201|202",5],["110|2|100|22",5],["2|001|101|22",5],["102|0|101|22",5],["120|0|101|22",5],["122|00|101|2",5],["1|010|10|222",5],["1|012|100|22",5],["1|021|100|22",5],["11|020|10|22",5],["11|022|100|2",5],["112|00|122|0",5],["0|00|121|221",5],["100|0|121|22",5],["102|00|121|2",5],["120|00|121|2",5],["1|00|122|210",5],["1|000|12|212",5],["1|00|122|201",5],["11|0|122|200",5],["11|00|12|202",5],["2|001|011|22",5],["101|0|01|222",5],["102|0|011|22",5],["120|0|011|22",5],["121|00|01|22",5],["122|00|011|2",5],["110|2|010|22",5],["1|012|010|22",5],["1|021|010|22",5],["11|022|010|2",5],["11|002|022|1",5],["1|011|020|22",5],["11|012|020|2",5],["11|1|020|220",5],["11|021|020|2",5],["1|00|022|211",5],["11|0|022|210",5],["11|00|02|212",5],["11|0|022|201",5],["111|0|02|202",5],["0|00|211|221",5],["100|0|211|22",5],["101|00|21|22",5],["102|00|211|2",5],["120|00|211|2",5],["121|000|21|2",5],["112|00|212|0",5],["1|00|212|210",5],["1|00|212|201",5],["11|0|212|200",5],["1|011|200|22",5],["11|010|20|22",5],["11|012|200|2",5],["11|1|200|220",5],["11|021|200|2",5],["111|020|20|2",5],["11|002|202|1",5],["1|00|202|211",5],["11|0|202|210",5],["11|0|202|201",5],["112|0|00|122",5],["0|221|00|121",5],["120|2|00|121",5],["102|2|00|121",5],["100|22|0|121",5],["1|210|00|122",5],["1|212|000|12",5],["1|201|00|122",5],["11|200|0|122",5],["11|202|00|12",5],["110|22|2|100",5],["2|22|001|101",5],["122|2|00|101",5],["120|22|0|101",5],["102|22|0|101",5],["1|22|012|100",5],["1|222|010|10",5],["1|22|021|100",5],["11|2|022|100",5],["11|22|020|10",5],["0|221|00|211",5],["120|2|00|211",5],["121|2|000|21",5],["102|2|00|211",5],["100|22|0|211",5],["101|22|00|21",5],["112|0|00|212",5],["1|210|00|212",5],["1|201|00|212",5],["11|200|0|212",5],["11|220|1|200",5],["11|1|002|202",5],["1|211|00|202",5],["11|210|0|202",5],["11|201|0|202",5],["1|22|011|200",5],["11|2|012|200",5],["11|22|010|20",5],["11|2|021|200",5],["111|2|020|20",5],["2|22|001|011",5],["122|2|00|011",5],["120|22|0|011",5],["121|22|00|01",5],["102|22|0|011",5],["101|222|0|01",5],["110|22|2|010",5],["1|22|012|010",5],["1|22|021|010",5],["11|2|022|010",5],["11|1|002|022",5],["1|211|00|022",5],["11|210|0|022",5],["11|212|00|02",5],["11|201|0|022",5],["111|202|0|02",5],["11|220|1|020",5],["1|22|011|020",5],["11|2|012|020",5],["11|2|021|020",5],["112|0|122|00",5],["0|221|121|00",5],["120|2|121|00",5],["102|2|121|00",5],["100|22|121|0",5],["1|212|12|000",5],["1|210|122|00",5],["1|201|122|00",5],["11|202|12|00",5],["11|200|122|0",5],["110|22|100|2",5],["2|22|101|001",5],["122|2|101|00",5],["120|22|101|0",5],["102|22|101|0",5],["1|22|100|012",5],["1|222|10|010",5],["1|22|100|021",5],["11|2|100|022",5],["11|22|10|020",5],["0|221|211|00",5],["121|2|21|000",5],["120|2|211|00",5],["102|2|211|00",5],["101|22|21|00",5],["100|22|211|0",5],["112|0|212|00",5],["1|210|212|00",5],["1|201|212|00",5],["11|200|212|0",5],["11|220|200|1",5],["1|211|202|00",5],["11|210|202|0",5],["11|1|202|002",5],["11|201|202|0",5],["1|22|200|011",5],["11|2|200|012",5],["11|22|20|010",5],["11|2|200|021",5],["111|2|20|020",5],["2|22|011|001",5],["122|2|011|00",5],["121|22|01|00",5],["120|22|011|0",5],["102|22|011|0",5],["101|222|01|0",5],["110|22|010|2",5],["1|22|010|012",5],["1|22|010|021",5],["11|2|010|022",5],["1|211|022|00",5],["11|212|02|00",5],["11|210|022|0",5],["11|1|022|002",5],["11|201|022|0",5],["111|202|02|0",5],["11|220|020|1",5],["1|22|020|011",5],["11|2|020|012",5],["11|2|020|021",5],["110|100|2|22",5],["2|101|001|22",5],["102|101|0|22",5],["120|101|0|22",5],["122|101|00|2",5],["1|10|010|222",5],["1|100|012|22",5],["1|100|021|22",5],["11|10|020|22",5],["11|100|022|2",5],["112|122|00|0",5],["0|121|00|221",5],["100|121|0|22",5],["102|121|00|2",5],["120|121|00|2",5],["1|12|000|212",5],["1|122|00|210",5],["1|122|00|201",5],["11|12|00|202",5],["11|122|0|200",5],["2|011|001|22",5],["101|01|0|222",5],["102|011|0|22",5],["121|01|00|22",5],["120|011|0|22",5],["122|011|00|2",5],["110|010|2|22",5],["1|010|012|22",5],["1|010|021|22",5],["11|010|022|2",5],["1|020|011|22",5],["11|020|012|2",5],["11|020|1|220",5],["11|020|021|2",5],["1|022|00|211",5],["11|02|00|212",5],["11|022|0|210",5],["11|022|0|201",5],["111|02|0|202",5],["11|022|002|1",5],["0|211|00|221",5],["101|21|00|22",5],["100|211|0|22",5],["102|211|00|2",5],["121|21|000|2",5],["120|211|00|2",5],["112|212|00|0",5],["1|212|00|210",5],["1|212|00|201",5],["11|212|0|200",5],["1|200|011|22",5],["11|20|010|22",5],["11|200|012|2",5],["11|200|1|220",5],["11|200|021|2",5],["111|20|020|2",5],["1|202|00|211",5],["11|202|0|210",5],["11|202|0|201",5],["11|202|002|1",5],["112|122|0|00",5],["0|121|221|00",5],["120|121|2|00",5],["102|121|2|00",5],["100|121|22|0",5],["1|12|212|000",5],["1|122|210|00",5],["1|122|201|00",5],["11|12|202|00",5],["11|122|200|0",5],["110|100|22|2",5],["2|101|22|001",5],["122|101|2|00",5],["120|101|22|0",5],["102|101|22|0",5],["1|10|222|010",5],["1|100|22|012",5],["1|100|22|021",5],["11|10|22|020",5],["11|100|2|022",5],["0|211|221|00",5],["121|21|2|000",5],["120|211|2|00",5],["101|21|22|00",5],["102|211|2|00",5],["100|211|22|0",5],["112|212|0|00",5],["1|212|210|00",5],["1|212|201|00",5],["11|212|200|0",5],["1|202|211|00",5],["11|202|210|0",5],["11|202|1|002",5],["11|202|201|0",5],["1|200|22|011",5],["11|20|22|010",5],["11|200|2|012",5],["11|200|2|021",5],["111|20|2|020",5],["11|200|220|1",5],["2|011|22|001",5],["121|01|22|00",5],["122|011|2|00",5],["120|011|22|0",5],["101|01|222|0",5],["102|011|22|0",5],["110|010|22|2",5],["1|010|22|012",5],["1|010|22|021",5],["11|010|2|022",5],["1|022|211|00",5],["11|02|212|00",5],["11|022|210|0",5],["11|022|1|002",5],["11|022|201|0",5],["111|02|202|0",5],["1|020|22|011",5],["11|020|2|012",5],["11|020|2|021",5],["11|020|220|1",5],["220|1|11|200",5],["1|002|11|202",5],["201|0|11|202",5],["210|0|11|202",5],["211|00|1|202",5],["2|021|11|200",5],["2|020|111|20",5],["2|012|11|200",5],["22|011|1|200",5],["22|010|11|20",5],["221|00|0|211",5],["0|00|112|212",5],["200|0|11|212",5],["201|00|1|212",5],["210|00|1|212",5],["2|00|120|211",5],["2|000|121|21",5],["2|00|102|211",5],["22|0|100|211",5],["22|00|101|21",5],["1|002|11|022",5],["201|0|11|022",5],["202|0|111|02",5],["210|0|11|022",5],["211|00|1|022",5],["212|00|11|02",5],["220|1|11|020",5],["2|021|11|020",5],["2|012|11|020",5],["22|011|1|020",5],["22|001|2|011",5],["22|2|110|010",5],["2|022|11|010",5],["22|021|1|010",5],["22|012|1|010",5],["2|00|122|011",5],["22|0|120|011",5],["22|00|121|01",5],["22|0|102|011",5],["222|0|101|01",5],["0|00|112|122",5],["200|0|11|122",5],["201|00|1|122",5],["202|00|11|12",5],["210|00|1|122",5],["212|000|1|12",5],["221|00|0|121",5],["2|00|120|121",5],["2|00|102|121",5],["22|0|100|121",5],["22|2|110|100",5],["2|022|11|100",5],["22|021|1|100",5],["22|020|11|10",5],["22|012|1|100",5],["222|010|1|10",5],["22|001|2|101",5],["2|00|122|101",5],["22|0|120|101",5],["22|0|102|101",5],["220|1|200|11",5],["1|002|202|11",5],["201|0|202|11",5],["210|0|202|11",5],["211|00|202|1",5],["2|020|20|111",5],["2|021|200|11",5],["2|012|200|11",5],["22|010|20|11",5],["22|011|200|1",5],["221|00|211|0",5],["0|00|212|112",5],["200|0|212|11",5],["201|00|212|1",5],["210|00|212|1",5],["2|00|211|120",5],["2|000|21|121",5],["2|00|211|102",5],["22|0|211|100",5],["22|00|21|101",5],["1|002|022|11",5],["202|0|02|111",5],["201|0|022|11",5],["210|0|022|11",5],["212|00|02|11",5],["211|00|022|1",5],["220|1|020|11",5],["2|021|020|11",5],["2|012|020|11",5],["22|011|020|1",5],["22|001|011|2",5],["2|022|010|11",5],["22|021|010|1",5],["22|2|010|110",5],["22|012|010|1",5],["2|00|011|122",5],["22|0|011|120",5],["22|00|01|121",5],["22|0|011|102",5],["222|0|01|101",5],["0|00|122|112",5],["200|0|122|11",5],["202|00|12|11",5],["201|00|122|1",5],["210|00|122|1",5],["212|000|12|1",5],["221|00|121|0",5],["2|00|121|120",5],["2|00|121|102",5],["22|0|121|100",5],["2|022|100|11",5],["22|020|10|11",5],["22|021|100|1",5],["22|2|100|110",5],["22|012|100|1",5],["222|010|10|1",5],["22|001|101|2",5],["2|00|101|122",5],["22|0|101|120",5],["22|0|101|102",5],["221|0|00|211",5],["0|112|00|212",5],["210|1|00|212",5],["201|1|00|212",5],["200|11|0|212",5],["2|120|00|211",5],["2|121|000|21",5],["2|102|00|211",5],["22|100|0|211",5],["22|101|00|21",5],["220|11|1|200",5],["1|11|002|202",5],["211|1|00|202",5],["210|11|0|202",5],["201|11|0|202",5],["2|11|021|200",5],["2|111|020|20",5],["2|11|012|200",5],["22|1|011|200",5],["22|11|010|20",5],["0|112|00|122",5],["210|1|00|122",5],["212|1|000|12",5],["201|1|00|122",5],["200|11|0|122",5],["202|11|00|12",5],["221|0|00|121",5],["2|120|00|121",5],["2|102|00|121",5],["22|100|0|121",5],["22|110|2|100",5],["22|2|001|101",5],["2|122|00|101",5],["22|120|0|101",5],["22|102|0|101",5],["2|11|022|100",5],["22|1|021|100",5],["22|11|020|10",5],["22|1|012|100",5],["222|1|010|10",5],["1|11|002|022",5],["211|1|00|022",5],["210|11|0|022",5],["212|11|00|02",5],["201|11|0|022",5],["202|111|0|02",5],["220|11|1|020",5],["2|11|021|020",5],["2|11|012|020",5],["22|1|011|020",5],["22|2|001|011",5],["2|122|00|011",5],["22|120|0|011",5],["22|121|00|01",5],["22|102|0|011",5],["222|101|0|01",5],["22|110|2|010",5],["2|11|022|010",5],["22|1|021|010",5],["22|1|012|010",5],["221|0|211|00",5],["0|112|212|00",5],["210|1|212|00",5],["201|1|212|00",5],["200|11|212|0",5],["2|121|21|000",5],["2|120|211|00",5],["2|102|211|00",5],["22|101|21|00",5],["22|100|211|0",5],["220|11|200|1",5],["1|11|202|002",5],["211|1|202|00",5],["210|11|202|0",5],["201|11|202|0",5],["2|11|200|021",5],["2|111|20|020",5],["2|11|200|012",5],["22|1|200|011",5],["22|11|20|010",5],["0|112|122|00",5],["212|1|12|000",5],["210|1|122|00",5],["201|1|122|00",5],["202|11|12|00",5],["200|11|122|0",5],["221|0|121|00",5],["2|120|121|00",5],["2|102|121|00",5],["22|100|121|0",5],["22|110|100|2",5],["2|122|101|00",5],["22|120|101|0",5],["22|2|101|001",5],["22|102|101|0",5],["2|11|100|022",5],["22|1|100|021",5],["22|11|10|020",5],["22|1|100|012",5],["222|1|10|010",5],["1|11|022|002",5],["211|1|022|00",5],["212|11|02|00",5],["210|11|022|0",5],["201|11|022|0",5],["202|111|02|0",5],["220|11|020|1",5],["2|11|020|021",5],["2|11|020|012",5],["22|1|020|011",5],["2|122|011|00",5],["22|121|01|00",5],["22|120|011|0",5],["22|2|011|001",5],["22|102|011|0",5],["222|101|01|0",5],["22|110|010|2",5],["2|11|010|022",5],["22|1|010|021",5],["22|1|010|012",5],["220|200|1|11",5],["1|202|002|11",5],["201|202|0|11",5],["210|202|0|11",5],["211|202|00|1",5],["2|20|020|111",5],["2|200|021|11",5],["2|200|012|11",5],["22|20|010|11",5],["22|200|011|1",5],["221|211|00|0",5],["0|212|00|112",5],["200|212|0|11",5],["201|212|00|1",5],["210|212|00|1",5],["2|21|000|121",5],["2|211|00|120",5],["2|211|00|102",5],["22|21|00|101",5],["22|211|0|100",5],["1|022|002|11",5],["202|02|0|111",5],["201|022|0|11",5],["212|02|00|11",5],["210|022|0|11",5],["211|022|00|1",5],["220|020|1|11",5],["2|020|021|11",5],["2|020|012|11",5],["22|020|011|1",5],["2|010|022|11",5],["22|010|021|1",5],["22|010|2|110",5],["22|010|012|1",5],["2|011|00|122",5],["22|01|00|121",5],["22|011|0|120",5],["22|011|0|102",5],["222|01|0|101",5],["22|011|001|2",5],["0|122|00|112",5],["202|12|00|11",5],["200|122|0|11",5],["201|122|00|1",5],["212|12|000|1",5],["210|122|00|1",5],["221|121|00|0",5],["2|121|00|120",5],["2|121|00|102",5],["22|121|0|100",5],["2|100|022|11",5],["22|10|020|11",5],["22|100|021|1",5],["22|100|2|110",5],["22|100|012|1",5],["222|10|010|1",5],["2|101|00|122",5],["22|101|0|120",5],["22|101|0|102",5],["22|101|001|2",5],["221|211|0|00",5],["0|212|112|00",5],["210|212|1|00",5],["201|212|1|00",5],["200|212|11|0",5],["2|21|121|000",5],["2|211|120|00",5],["2|211|102|00",5],["22|21|101|00",5],["22|211|100|0",5],["220|200|11|1",5],["1|202|11|002",5],["211|202|1|00",5],["210|202|11|0",5],["201|202|11|0",5],["2|20|111|020",5],["2|200|11|021",5],["2|200|11|012",5],["22|20|11|010",5],["22|200|1|011",5],["0|122|112|00",5],["212|12|1|000",5],["210|122|1|00",5],["202|12|11|00",5],["201|122|1|00",5],["200|122|11|0",5],["221|121|0|00",5],["2|121|120|00",5],["2|121|102|00",5],["22|121|100|0",5],["2|101|122|00",5],["22|101|120|0",5],["22|101|2|001",5],["22|101|102|0",5],["2|100|11|022",5],["22|10|11|020",5],["22|100|1|021",5],["22|100|1|012",5],["222|10|1|010",5],["22|100|110|2",5],["1|022|11|002",5],["212|02|11|00",5],["211|022|1|00",5],["210|022|11|0",5],["202|02|111|0",5],["201|022|11|0",5],["220|020|11|1",5],["2|020|11|021",5],["2|020|11|012",5],["22|020|1|011",5],["2|011|122|00",5],["22|01|121|00",5],["22|011|120|0",5],["22|011|2|001",5],["22|011|102|0",5],["222|01|101|0",5],["2|010|11|022",5],["22|010|1|021",5],["22|010|1|012",5],["22|010|110|2",5],["010|2|110|22",5],["010|012|1|22",5],["010|021|1|22",5],["010|022|11|2",5],["01|0|101|222",5],["011|0|102|22",5],["011|001|2|22",5],["01|00|121|22",5],["011|0|120|22",5],["011|00|122|2",5],["020|1|11|220",5],["020|011|1|22",5],["020|012|11|2",5],["020|021|11|2",5],["02|0|111|202",5],["022|0|11|201",5],["02|00|11|212",5],["022|0|11|210",5],["022|00|1|211",5],["022|002|11|1",5],["100|2|110|22",5],["10|010|1|222",5],["100|012|1|22",5],["10|020|11|22",5],["100|021|1|22",5],["100|022|11|2",5],["101|0|102|22",5],["101|001|2|22",5],["101|0|120|22",5],["101|00|122|2",5],["121|0|100|22",5],["121|00|102|2",5],["121|00|0|221",5],["121|00|120|2",5],["12|00|11|202",5],["122|0|11|200",5],["122|00|1|201",5],["12|000|1|212",5],["122|00|1|210",5],["122|00|112|0",5],["200|1|11|220",5],["20|010|11|22",5],["200|011|1|22",5],["200|012|11|2",5],["20|020|111|2",5],["200|021|11|2",5],["202|0|11|201",5],["202|0|11|210",5],["202|00|1|211",5],["202|002|11|1",5],["21|00|101|22",5],["211|0|100|22",5],["211|00|102|2",5],["211|00|0|221",5],["21|000|121|2",5],["211|00|120|2",5],["212|0|11|200",5],["212|00|1|201",5],["212|00|1|210",5],["212|00|112|0",5],["020|1|220|11",5],["020|021|2|11",5],["020|012|2|11",5],["020|011|22|1",5],["02|0|202|111",5],["022|0|201|11",5],["022|002|1|11",5],["02|00|212|11",5],["022|0|210|11",5],["022|00|211|1",5],["010|2|22|110",5],["010|022|2|11",5],["010|021|22|1",5],["010|012|22|1",5],["01|0|222|101",5],["011|0|22|102",5],["01|00|22|121",5],["011|0|22|120",5],["011|00|2|122",5],["011|001|22|2",5],["200|1|220|11",5],["20|020|2|111",5],["200|021|2|11",5],["20|010|22|11",5],["200|012|2|11",5],["200|011|22|1",5],["202|0|201|11",5],["202|002|1|11",5],["202|0|210|11",5],["202|00|211|1",5],["212|0|200|11",5],["212|00|201|1",5],["212|00|0|112",5],["212|00|210|1",5],["21|00|22|101",5],["211|0|22|100",5],["211|00|2|102",5],["21|000|2|121",5],["211|00|2|120",5],["211|00|221|0",5],["100|2|22|110",5],["10|020|22|11",5],["100|022|2|11",5],["100|021|22|1",5],["10|010|222|1",5],["100|012|22|1",5],["101|0|22|102",5],["101|0|22|120",5],["101|00|2|122",5],["101|001|22|2",5],["12|00|202|11",5],["122|0|200|11",5],["122|00|201|1",5],["122|00|0|112",5],["12|000|212|1",5],["122|00|210|1",5],["121|0|22|100",5],["121|00|2|102",5],["121|00|2|120",5],["121|00|221|0",5],["101|2|001|22",5],["101|102|0|22",5],["101|120|0|22",5],["101|122|00|2",5],["10|1|010|222",5],["100|1|012|22",5],["100|110|2|22",5],["10|11|020|22",5],["100|1|021|22",5],["100|11|022|2",5],["121|0|00|221",5],["121|100|0|22",5],["121|102|00|2",5],["121|120|00|2",5],["12|1|000|212",5],["122|1|00|210",5],["12|11|00|202",5],["122|1|00|201",5],["122|11|0|200",5],["122|112|00|0",5],["011|2|001|22",5],["01|101|0|222",5],["011|102|0|22",5],["01|121|00|22",5],["011|120|0|22",5],["011|122|00|2",5],["010|1|012|22",5],["010|110|2|22",5],["010|1|021|22",5],["010|11|022|2",5],["020|1|011|22",5],["020|11|012|2",5],["020|11|1|220",5],["020|11|021|2",5],["02|11|00|212",5],["022|1|00|211",5],["022|11|0|210",5],["02|111|0|202",5],["022|11|0|201",5],["022|11|002|1",5],["211|0|00|221",5],["21|101|00|22",5],["211|100|0|22",5],["211|102|00|2",5],["21|121|000|2",5],["211|120|00|2",5],["212|1|00|210",5],["212|1|00|201",5],["212|11|0|200",5],["212|112|00|0",5],["20|11|010|22",5],["200|1|011|22",5],["200|11|012|2",5],["200|11|1|220",5],["20|111|020|2",5],["200|11|021|2",5],["202|1|00|211",5],["202|11|0|210",5],["202|11|0|201",5],["202|11|002|1",5],["121|0|221|00",5],["121|120|2|00",5],["121|102|2|00",5],["121|100|22|0",5],["12|1|212|000",5],["122|1|210|00",5],["122|112|0|00",5],["12|11|202|00",5],["122|1|201|00",5],["122|11|200|0",5],["101|2|22|001",5],["101|122|2|00",5],["101|120|22|0",5],["101|102|22|0",5],["10|1|222|010",5],["100|1|22|012",5],["10|11|22|020",5],["100|1|22|021",5],["100|11|2|022",5],["100|110|22|2",5],["211|0|221|00",5],["21|121|2|000",5],["211|120|2|00",5],["21|101|22|00",5],["211|102|2|00",5],["211|100|22|0",5],["212|1|210|00",5],["212|112|0|00",5],["212|1|201|00",5],["212|11|200|0",5],["202|1|211|00",5],["202|11|210|0",5],["202|11|1|002",5],["202|11|201|0",5],["20|11|22|010",5],["200|1|22|011",5],["200|11|2|012",5],["20|111|2|020",5],["200|11|2|021",5],["200|11|220|1",5],["011|2|22|001",5],["01|121|22|00",5],["011|122|2|00",5],["011|120|22|0",5],["01|101|222|0",5],["011|102|22|0",5],["010|1|22|012",5],["010|1|22|021",5],["010|11|2|022",5],["010|110|22|2",5],["02|11|212|00",5],["022|1|211|00",5],["022|11|210|0",5],["022|11|1|002",5],["02|111|202|0",5],["022|11|201|0",5],["020|1|22|011",5],["020|11|2|012",5],["020|11|2|021",5],["020|11|220|1",5],["202|1|002|11",5],["202|201|0|11",5],["202|210|0|11",5],["202|211|00|1",5],["20|2|020|111",5],["200|2|021|11",5],["200|220|1|11",5],["20|22|010|11",5],["200|2|012|11",5],["200|22|011|1",5],["212|0|00|112",5],["212|200|0|11",5],["212|201|00|1",5],["212|210|00|1",5],["21|2|000|121",5],["211|2|00|120",5],["21|22|00|101",5],["211|2|00|102",5],["211|22|0|100",5],["211|221|00|0",5],["022|1|002|11",5],["02|202|0|111",5],["022|201|0|11",5],["02|212|00|11",5],["022|210|0|11",5],["022|211|00|1",5],["020|2|021|11",5],["020|220|1|11",5],["020|2|012|11",5],["020|22|011|1",5],["010|2|022|11",5],["010|22|021|1",5],["010|22|2|110",5],["010|22|012|1",5],["01|22|00|121",5],["011|2|00|122",5],["011|22|0|120",5],["01|222|0|101",5],["011|22|0|102",5],["011|22|001|2",5],["122|0|00|112",5],["12|202|00|11",5],["122|200|0|11",5],["122|201|00|1",5],["12|212|000|1",5],["122|210|00|1",5],["121|2|00|120",5],["121|2|00|102",5],["121|22|0|100",5],["121|221|00|0",5],["10|22|020|11",5],["100|2|022|11",5],["100|22|021|1",5],["100|22|2|110",5],["10|222|010|1",5],["100|22|012|1",5],["101|2|00|122",5],["101|22|0|120",5],["101|22|0|102",5],["101|22|001|2",5],["212|0|112|00",5],["212|210|1|00",5],["212|201|1|00",5],["212|200|11|0",5],["21|2|121|000",5],["211|2|120|00",5],["211|221|0|00",5],["21|22|101|00",5],["211|2|102|00",5],["211|22|100|0",5],["202|1|11|002",5],["202|211|1|00",5],["202|210|11|0",5],["202|201|11|0",5],["20|2|111|020",5],["200|2|11|021",5],["20|22|11|010",5],["200|2|11|012",5],["200|22|1|011",5],["200|220|11|1",5],["122|0|112|00",5],["12|212|1|000",5],["122|210|1|00",5],["12|202|11|00",5],["122|201|1|00",5],["122|200|11|0",5],["121|2|120|00",5],["121|221|0|00",5],["121|2|102|00",5],["121|22|100|0",5],["101|2|122|00",5],["101|22|120|0",5],["101|22|2|001",5],["101|22|102|0",5],["10|22|11|020",5],["100|2|11|022",5],["100|22|1|021",5],["10|222|1|010",5],["100|22|1|012",5],["100|22|110|2",5],["022|1|11|002",5],["02|212|11|00",5],["022|211|1|00",5],["022|210|11|0",5],["02|202|111|0",5],["022|201|11|0",5],["020|2|11|021",5],["020|2|11|012",5],["020|22|1|011",5],["020|220|11|1",5],["01|22|121|00",5],["011|2|122|00",5],["011|22|120|0",5],["011|22|2|001",5],["01|222|101|0",5],["011|22|102|0",5],["010|2|11|022",5],["010|22|1|021",5],["010|22|1|012",5],["010|22|110|2",5],["011|2|22|010",6],["2|100|22|011",6],["0|101|22|012",6],["0|121|22|010",6],["00|121|2|012",6],["022|11|1|020",6],["1|11|200|022",6],["0|11|202|021",6],["0|11|212|020",6],["00|1|212|021",6],["011|2|22|100",6],["010|1|22|102",6],["020|1|22|101",6],["020|11|2|102",6],["2|100|22|101",6],["00|122|0|121",6],["0|11|202|120",6],["00|1|202|121",6],["00|0|211|122",6],["00|1|212|120",6],["010|1|22|201",6],["010|11|2|202",6],["022|11|1|200",6],["020|11|2|201",6],["1|11|200|202",6],["0|101|22|210",6],["00|101|2|212",6],["00|122|0|211",6],["00|121|2|210",6],["00|0|211|212",6],["011|2|010|22",6],["2|100|011|22",6],["0|101|012|22",6],["0|121|010|22",6],["00|121|012|2",6],["022|11|020|1",6],["1|11|022|200",6],["0|11|021|202",6],["0|11|020|212",6],["00|1|021|212",6],["011|2|100|22",6],["010|1|102|22",6],["020|1|101|22",6],["020|11|102|2",6],["2|100|101|22",6],["00|122|121|0",6],["0|11|120|202",6],["00|1|121|202",6],["00|0|122|211",6],["00|1|120|212",6],["010|1|201|22",6],["010|11|202|2",6],["020|11|201|2",6],["022|11|200|1",6],["1|11|202|200",6],["0|101|210|22",6],["00|101|212|2",6],["00|121|210|2",6],["00|122|211|0",6],["00|0|212|211",6],["022|1|11|020",6],["1|200|11|022",6],["0|202|11|021",6],["0|212|11|020",6],["00|212|1|021",6],["011|22|2|010",6],["2|22|100|011",6],["0|22|101|012",6],["0|22|121|010",6],["00|2|121|012",6],["022|1|11|200",6],["020|2|11|201",6],["010|2|11|202",6],["010|22|1|201",6],["1|200|11|202",6],["00|211|0|212",6],["0|22|101|210",6],["00|2|101|212",6],["00|2|121|210",6],["020|2|11|102",6],["020|22|1|101",6],["011|22|2|100",6],["010|22|1|102",6],["2|22|100|101",6],["0|202|11|120",6],["00|202|1|121",6],["00|211|0|122",6],["00|212|1|120",6],["00|0|122|121",6],["022|1|020|11",6],["1|200|022|11",6],["0|202|021|11",6],["0|212|020|11",6],["00|212|021|1",6],["011|22|010|2",6],["2|22|011|100",6],["0|22|012|101",6],["0|22|010|121",6],["00|2|012|121",6],["022|1|200|11",6],["020|2|201|11",6],["010|2|202|11",6],["010|22|201|1",6],["1|200|202|11",6],["00|211|212|0",6],["0|22|210|101",6],["00|2|212|101",6],["00|2|210|121",6],["020|2|102|11",6],["020|22|101|1",6],["010|22|102|1",6],["011|22|100|2",6],["2|22|101|100",6],["0|202|120|11",6],["00|202|121|1",6],["00|212|120|1",6],["00|211|122|0",6],["00|0|121|122",6],["011|010|2|22",6],["2|011|100|22",6],["0|012|101|22",6],["0|010|121|22",6],["00|012|121|2",6],["022|020|11|1",6],["1|022|11|200",6],["0|021|11|202",6],["0|020|11|212",6],["00|021|1|212",6],["010|102|1|22",6],["011|100|2|22",6],["020|101|1|22",6],["020|102|11|2",6],["2|101|100|22",6],["00|121|122|0",6],["0|120|11|202",6],["00|121|1|202",6],["00|120|1|212",6],["010|201|1|22",6],["010|202|11|2",6],["020|201|11|2",6],["022|200|11|1",6],["1|202|11|200",6],["0|210|101|22",6],["00|212|101|2",6],["00|210|121|2",6],["00|212|0|211",6],["022|020|1|11",6],["1|022|200|11",6],["0|021|202|11",6],["0|020|212|11",6],["00|021|212|1",6],["011|010|22|2",6],["2|011|22|100",6],["0|012|22|101",6],["0|010|22|121",6],["00|012|2|121",6],["020|201|2|11",6],["022|200|1|11",6],["010|202|2|11",6],["010|201|22|1",6],["1|202|200|11",6],["00|212|211|0",6],["0|210|22|101",6],["00|212|2|101",6],["00|210|2|121",6],["020|102|2|11",6],["020|101|22|1",6],["010|102|22|1",6],["011|100|22|2",6],["2|101|22|100",6],["0|120|202|11",6],["00|121|202|1",6],["00|120|212|1",6],["00|121|0|122",6],["100|2|22|101",6],["1|010|22|102",6],["1|020|22|101",6],["11|020|2|102",6],["122|00|0|121",6],["0|00|211|122",6],["1|00|212|120",6],["1|00|202|121",6],["11|0|202|120",6],["100|2|22|011",6],["101|0|22|012",6],["121|0|22|010",6],["121|00|2|012",6],["2|011|22|010",6],["11|022|1|020",6],["1|00|212|021",6],["11|0|212|020",6],["11|1|200|022",6],["11|0|202|021",6],["101|0|22|210",6],["101|00|2|212",6],["122|00|0|211",6],["121|00|2|210",6],["0|00|211|212",6],["1|010|22|201",6],["11|010|2|202",6],["11|022|1|200",6],["11|020|2|201",6],["11|1|200|202",6],["100|2|101|22",6],["1|010|102|22",6],["1|020|101|22",6],["11|020|102|2",6],["122|00|121|0",6],["0|00|122|211",6],["1|00|120|212",6],["1|00|121|202",6],["11|0|120|202",6],["100|2|011|22",6],["101|0|012|22",6],["121|0|010|22",6],["121|00|012|2",6],["2|011|010|22",6],["11|022|020|1",6],["1|00|021|212",6],["11|0|020|212",6],["11|1|022|200",6],["11|0|021|202",6],["101|0|210|22",6],["101|00|212|2",6],["121|00|210|2",6],["122|00|211|0",6],["0|00|212|211",6],["1|010|201|22",6],["11|010|202|2",6],["11|020|201|2",6],["11|022|200|1",6],["11|1|202|200",6],["122|0|00|121",6],["0|211|00|122",6],["1|212|00|120",6],["1|202|00|121",6],["11|202|0|120",6],["100|22|2|101",6],["1|22|010|102",6],["1|22|020|101",6],["11|2|020|102",6],["122|0|00|211",6],["121|2|00|210",6],["101|2|00|212",6],["101|22|0|210",6],["0|211|00|212",6],["11|200|1|202",6],["1|22|010|201",6],["11|2|010|202",6],["11|2|020|201",6],["121|2|00|012",6],["121|22|0|010",6],["100|22|2|011",6],["101|22|0|012",6],["2|22|011|010",6],["1|212|00|021",6],["11|212|0|020",6],["11|200|1|022",6],["11|202|0|021",6],["11|1|022|020",6],["122|0|121|00",6],["0|211|122|00",6],["1|212|120|00",6],["1|202|121|00",6],["11|202|120|0",6],["100|22|101|2",6],["1|22|102|010",6],["1|22|101|020",6],["11|2|102|020",6],["122|0|211|00",6],["121|2|210|00",6],["101|2|212|00",6],["101|22|210|0",6],["0|211|212|00",6],["11|200|202|1",6],["1|22|201|010",6],["11|2|202|010",6],["11|2|201|020",6],["121|2|012|00",6],["121|22|010|0",6],["101|22|012|0",6],["100|22|011|2",6],["2|22|010|011",6],["1|212|021|00",6],["11|212|020|0",6],["11|202|021|0",6],["11|200|022|1",6],["11|1|020|022",6],["100|101|2|22",6],["1|102|010|22",6],["1|101|020|22",6],["11|102|020|2",6],["122|121|00|0",6],["0|122|00|211",6],["1|120|00|212",6],["1|121|00|202",6],["11|120|0|202",6],["101|012|0|22",6],["100|011|2|22",6],["121|010|0|22",6],["121|012|00|2",6],["2|010|011|22",6],["11|020|022|1",6],["1|021|00|212",6],["11|020|0|212",6],["11|021|0|202",6],["101|210|0|22",6],["101|212|00|2",6],["121|210|00|2",6],["122|211|00|0",6],["0|212|00|211",6],["1|201|010|22",6],["11|202|010|2",6],["11|201|020|2",6],["11|202|1|200",6],["122|121|0|00",6],["0|122|211|00",6],["1|120|212|00",6],["1|121|202|00",6],["11|120|202|0",6],["100|101|22|2",6],["1|102|22|010",6],["1|101|22|020",6],["11|102|2|020",6],["121|210|2|00",6],["122|211|0|00",6],["101|212|2|00",6],["101|210|22|0",6],["0|212|211|00",6],["11|202|200|1",6],["1|201|22|010",6],["11|202|2|010",6],["11|201|2|020",6],["121|012|2|00",6],["121|010|22|0",6],["101|012|22|0",6],["100|011|22|2",6],["2|010|22|011",6],["1|021|212|00",6],["11|020|212|0",6],["11|021|202|0",6],["11|020|1|022",6],["200|1|11|202",6],["2|020|11|201",6],["2|010|11|202",6],["22|010|1|201",6],["211|00|0|212",6],["2|00|121|210",6],["2|00|101|212",6],["22|0|101|210",6],["200|1|11|022",6],["202|0|11|021",6],["212|0|11|020",6],["212|00|1|021",6],["1|022|11|020",6],["22|011|2|010",6],["2|00|121|012",6],["22|0|121|010",6],["22|2|100|011",6],["22|0|101|012",6],["202|0|11|120",6],["202|00|1|121",6],["211|00|0|122",6],["212|00|1|120",6],["0|00|122|121",6],["2|020|11|102",6],["22|020|1|101",6],["22|011|2|100",6],["22|010|1|102",6],["22|2|100|101",6],["200|1|202|11",6],["2|020|201|11",6],["2|010|202|11",6],["22|010|201|1",6],["211|00|212|0",6],["2|00|210|121",6],["2|00|212|101",6],["22|0|210|101",6],["200|1|022|11",6],["202|0|021|11",6],["212|0|020|11",6],["212|00|021|1",6],["1|022|020|11",6],["22|011|010|2",6],["2|00|012|121",6],["22|0|010|121",6],["22|2|011|100",6],["22|0|012|101",6],["202|0|120|11",6],["202|00|121|1",6],["212|00|120|1",6],["211|00|122|0",6],["0|00|121|122",6],["2|020|102|11",6],["22|020|101|1",6],["22|010|102|1",6],["22|011|100|2",6],["22|2|101|100",6],["211|0|00|212",6],["2|121|00|210",6],["2|101|00|212",6],["22|101|0|210",6],["200|11|1|202",6],["2|11|020|201",6],["2|11|010|202",6],["22|1|010|201",6],["211|0|00|122",6],["212|1|00|120",6],["202|1|00|121",6],["202|11|0|120",6],["0|122|00|121",6],["22|100|2|101",6],["2|11|020|102",6],["22|1|020|101",6],["22|1|010|102",6],["212|1|00|021",6],["212|11|0|020",6],["200|11|1|022",6],["202|11|0|021",6],["1|11|022|020",6],["2|121|00|012",6],["22|121|0|010",6],["22|100|2|011",6],["22|101|0|012",6],["22|2|011|010",6],["211|0|212|00",6],["2|121|210|00",6],["2|101|212|00",6],["22|101|210|0",6],["200|11|202|1",6],["2|11|201|020",6],["2|11|202|010",6],["22|1|201|010",6],["211|0|122|00",6],["212|1|120|00",6],["202|1|121|00",6],["202|11|120|0",6],["0|122|121|00",6],["22|100|101|2",6],["2|11|102|020",6],["22|1|101|020",6],["22|1|102|010",6],["212|1|021|00",6],["212|11|020|0",6],["202|11|021|0",6],["200|11|022|1",6],["1|11|020|022",6],["2|121|012|00",6],["22|121|010|0",6],["22|101|012|0",6],["22|100|011|2",6],["22|2|010|011",6],["200|202|1|11",6],["2|201|020|11",6],["2|202|010|11",6],["22|201|010|1",6],["211|212|00|0",6],["2|210|00|121",6],["2|212|00|101",6],["22|210|0|101",6],["202|021|0|11",6],["200|022|1|11",6],["212|020|0|11",6],["212|021|00|1",6],["1|020|022|11",6],["22|010|011|2",6],["2|012|00|121",6],["22|010|0|121",6],["22|012|0|101",6],["202|120|0|11",6],["202|121|00|1",6],["212|120|00|1",6],["211|122|00|0",6],["0|121|00|122",6],["2|102|020|11",6],["22|101|020|1",6],["22|102|010|1",6],["22|101|2|100",6],["211|212|0|00",6],["2|210|121|00",6],["2|212|101|00",6],["22|210|101|0",6],["200|202|11|1",6],["2|201|11|020",6],["2|202|11|010",6],["22|201|1|010",6],["212|120|1|00",6],["211|122|0|00",6],["202|121|1|00",6],["202|120|11|0",6],["0|121|122|00",6],["22|101|100|2",6],["2|102|11|020",6],["22|101|1|020",6],["22|102|1|010",6],["212|021|1|00",6],["212|020|11|0",6],["202|021|11|0",6],["200|022|11|1",6],["1|020|11|022",6],["2|012|121|00",6],["22|010|121|0",6],["22|012|101|0",6],["22|010|2|011",6],["010|011|2|22",6],["012|0|101|22",6],["010|0|121|22",6],["012|00|121|2",6],["020|022|11|1",6],["021|0|11|202",6],["020|0|11|212",6],["021|00|1|212",6],["102|010|1|22",6],["101|020|1|22",6],["102|020|11|2",6],["101|2|100|22",6],["121|00|122|0",6],["120|0|11|202",6],["121|00|1|202",6],["120|00|1|212",6],["201|010|1|22",6],["202|010|11|2",6],["201|020|11|2",6],["202|1|11|200",6],["210|0|101|22",6],["212|00|101|2",6],["210|00|121|2",6],["212|00|0|211",6],["020|022|1|11",6],["021|0|202|11",6],["020|0|212|11",6],["021|00|212|1",6],["010|011|22|2",6],["012|0|22|101",6],["010|0|22|121",6],["012|00|2|121",6],["201|020|2|11",6],["202|010|2|11",6],["201|010|22|1",6],["202|1|200|11",6],["212|00|211|0",6],["210|0|22|101",6],["212|00|2|101",6],["210|00|2|121",6],["102|020|2|11",6],["101|020|22|1",6],["102|010|22|1",6],["101|2|22|100",6],["120|0|202|11",6],["121|00|202|1",6],["120|00|212|1",6],["121|00|0|122",6],["101|100|2|22",6],["102|1|010|22",6],["101|1|020|22",6],["102|11|020|2",6],["121|122|00|0",6],["120|1|00|212",6],["121|1|00|202",6],["120|11|0|202",6],["012|101|0|22",6],["010|121|0|22",6],["012|121|00|2",6],["010|2|011|22",6],["020|11|022|1",6],["021|1|00|212",6],["020|11|0|212",6],["021|11|0|202",6],["210|101|0|22",6],["212|101|00|2",6],["210|121|00|2",6],["212|0|00|211",6],["201|1|010|22",6],["202|11|010|2",6],["201|11|020|2",6],["202|11|1|200",6],["121|122|0|00",6],["120|1|212|00",6],["121|1|202|00",6],["120|11|202|0",6],["101|100|22|2",6],["102|1|22|010",6],["101|1|22|020",6],["102|11|2|020",6],["210|121|2|00",6],["212|101|2|00",6],["210|101|22|0",6],["212|0|211|00",6],["202|11|200|1",6],["201|1|22|010",6],["202|11|2|010",6],["201|11|2|020",6],["012|121|2|00",6],["010|121|22|0",6],["012|101|22|0",6],["010|2|22|011",6],["021|1|212|00",6],["020|11|212|0",6],["021|11|202|0",6],["020|11|1|022",6],["202|200|1|11",6],["201|2|020|11",6],["202|2|010|11",6],["201|22|010|1",6],["212|211|00|0",6],["210|2|00|121",6],["212|2|00|101",6],["210|22|0|101",6],["021|202|0|11",6],["020|212|0|11",6],["021|212|00|1",6],["020|1|022|11",6],["010|22|011|2",6],["012|2|00|121",6],["010|22|0|121",6],["012|22|0|101",6],["120|202|0|11",6],["121|202|00|1",6],["120|212|00|1",6],["121|0|00|122",6],["102|2|020|11",6],["101|22|020|1",6],["102|22|010|1",6],["101|22|2|100",6],["212|211|0|00",6],["210|2|121|00",6],["212|2|101|00",6],["210|22|101|0",6],["202|200|11|1",6],["201|2|11|020",6],["202|2|11|010",6],["201|22|1|010",6],["120|212|1|00",6],["121|202|1|00",6],["120|202|11|0",6],["121|0|122|00",6],["101|22|100|2",6],["102|2|11|020",6],["101|22|1|020",6],["102|22|1|010",6],["021|212|1|00",6],["020|212|11|0",6],["021|202|11|0",6],["020|1|11|022",6],["012|2|121|00",6],["010|22|121|0",6],["012|22|101|0",6],["010|22|2|011",6]],"hard":[["012|212||010",9],["|121|202|010",9],["|120|201|012",9],["|120|210|012",9],["|120|212|010",9],["021||121|020",9],["|101|212|020",9],["|102|210|021",9],["|120|210|021",9],["|121|210|020",9],["020||212|101",9],["021||210|102",9],["021||202|101",9],["021||201|102",9],["202|102||101",9],["|120|020|121",9],["010||202|121",9],["012||201|120",9],["021||201|120",9],["020||201|121",9],["010|121||202",9],["012|120||201",9],["012|101||202",9],["012|102||201",9],["101||201|202",9],["020|101||212",9],["021|102||210",9],["010|102||212",9],["012|102||210",9],["|010|210|212",9],["012|212|010|",9],["|121|010|202",9],["|120|012|201",9],["|120|010|212",9],["|120|012|210",9],["021||020|121",9],["|102|021|210",9],["|101|020|212",9],["|120|021|210",9],["|121|020|210",9],["020||101|212",9],["021||102|210",9],["021||102|201",9],["021||101|202",9],["202|102|101|",9],["|120|121|020",9],["012||120|201",9],["010||121|202",9],["021||120|201",9],["020||121|201",9],["012|101|202|",9],["012|102|201|",9],["010|121|202|",9],["012|120|201|",9],["101||202|201",9],["010|102|212|",9],["012|102|210|",9],["020|101|212|",9],["021|102|210|",9],["|010|212|210",9],["021|121||020",9],["|212|101|020",9],["|210|102|021",9],["|210|120|021",9],["|210|121|020",9],["012||212|010",9],["|202|121|010",9],["|201|120|012",9],["|210|120|012",9],["|212|120|010",9],["012||101|202",9],["012||102|201",9],["101|201||202",9],["|210|010|212",9],["012||102|210",9],["010||102|212",9],["020|212||101",9],["021|210||102",9],["021|202||101",9],["021|201||102",9],["202||102|101",9],["010|202||121",9],["012|201||120",9],["020|201||121",9],["021|201||120",9],["|020|120|121",9],["021|121|020|",9],["|212|020|101",9],["|210|021|102",9],["|210|020|121",9],["|210|021|120",9],["012||010|212",9],["|201|012|120",9],["|202|010|121",9],["|210|012|120",9],["|212|010|120",9],["012||201|102",9],["012||202|101",9],["101|201|202|",9],["|210|212|010",9],["012||210|102",9],["010||212|102",9],["021|202|101|",9],["021|201|102|",9],["020|212|101|",9],["021|210|102|",9],["202||101|102",9],["020|201|121|",9],["021|201|120|",9],["010|202|121|",9],["012|201|120|",9],["|020|121|120",9],["012|010|212|",9],["|012|120|201",9],["|010|121|202",9],["|010|120|212",9],["|012|120|210",9],["021|020||121",9],["|021|102|210",9],["|020|101|212",9],["|020|121|210",9],["|021|120|210",9],["021|102||201",9],["021|101||202",9],["202|101|102|",9],["|121|120|020",9],["021|120||201",9],["020|121||201",9],["012|201|102|",9],["012|202|101|",9],["101|202||201",9],["010|212|102|",9],["012|210|102|",9],["|212|010|210",9],["021|020|121|",9],["|021|210|102",9],["|020|212|101",9],["|020|210|121",9],["|021|210|120",9],["012|010||212",9],["|012|201|120",9],["|010|202|121",9],["|010|212|120",9],["|012|210|120",9],["012|201||102",9],["012|202||101",9],["101|202|201|",9],["|212|210|010",9],["012|210||102",9],["010|212||102",9],["021|102|201|",9],["021|101|202|",9],["202|101||102",9],["020|121|201|",9],["021|120|201|",9],["|121|020|120",9],["102|202||101",9],["|021|201|102",9],["|021|202|101",9],["120||020|121",9],["|021|201|120",9],["|020|201|121",9],["121||202|010",9],["120||201|012",9],["120||212|010",9],["120||210|012",9],["212|012||010",9],["|021|121|020",9],["101||212|020",9],["102||210|021",9],["120||210|021",9],["121||210|020",9],["101|020||212",9],["102|021||210",9],["102|010||212",9],["102|012||210",9],["010||210|212",9],["121|010||202",9],["120|012||201",9],["101|012||202",9],["102|012||201",9],["|101|201|202",9],["102|202|101|",9],["|021|101|202",9],["|021|102|201",9],["120||121|020",9],["|021|120|201",9],["|020|121|201",9],["121||010|202",9],["120||012|201",9],["120||012|210",9],["120||010|212",9],["212|012|010|",9],["|021|020|121",9],["102||021|210",9],["101||020|212",9],["120||021|210",9],["121||020|210",9],["102|010|212|",9],["102|012|210|",9],["101|020|212|",9],["102|021|210|",9],["010||212|210",9],["101|012|202|",9],["102|012|201|",9],["121|010|202|",9],["120|012|201|",9],["|101|202|201",9],["120|020||121",9],["|201|021|120",9],["|201|020|121",9],["102||202|101",9],["|201|021|102",9],["|202|021|101",9],["102||010|212",9],["102||012|210",9],["010|210||212",9],["|201|101|202",9],["102||012|201",9],["101||012|202",9],["121|202||010",9],["120|201||012",9],["120|212||010",9],["120|210||012",9],["212||012|010",9],["101|212||020",9],["102|210||021",9],["121|210||020",9],["120|210||021",9],["|121|021|020",9],["120|020|121|",9],["|201|121|020",9],["|201|120|021",9],["102||101|202",9],["|201|102|021",9],["|202|101|021",9],["102||210|012",9],["102||212|010",9],["010|210|212|",9],["|201|202|101",9],["102||201|012",9],["101||202|012",9],["120|212|010|",9],["120|210|012|",9],["121|202|010|",9],["120|201|012|",9],["212||010|012",9],["121|210|020|",9],["120|210|021|",9],["101|212|020|",9],["102|210|021|",9],["|121|020|021",9],["102|101|202|",9],["|101|021|202",9],["|102|021|201",9],["120|121||020",9],["|121|020|201",9],["|120|021|201",9],["120|012||210",9],["120|010||212",9],["212|010|012|",9],["|020|021|121",9],["120|021||210",9],["121|020||210",9],["102|210|012|",9],["102|212|010|",9],["010|212||210",9],["101|202|012|",9],["102|201|012|",9],["|202|101|201",9],["120|121|020|",9],["|121|201|020",9],["|120|201|021",9],["102|101||202",9],["|101|202|021",9],["|102|201|021",9],["102|210||012",9],["102|212||010",9],["010|212|210|",9],["|202|201|101",9],["102|201||012",9],["101|202||012",9],["120|012|210|",9],["120|010|212|",9],["212|010||012",9],["121|020|210|",9],["120|021|210|",9],["|020|121|021",9],["201|101||202",9],["|012|102|201",9],["|012|101|202",9],["210||010|212",9],["|012|102|210",9],["|010|102|212",9],["212||101|020",9],["210||102|021",9],["210||121|020",9],["210||120|021",9],["121|021||020",9],["|012|212|010",9],["202||121|010",9],["201||120|012",9],["210||120|012",9],["212||120|010",9],["202|010||121",9],["201|012||120",9],["201|020||121",9],["201|021||120",9],["020||120|121",9],["212|020||101",9],["210|021||102",9],["202|021||101",9],["201|021||102",9],["|202|102|101",9],["201|101|202|",9],["|012|202|101",9],["|012|201|102",9],["210||212|010",9],["|012|210|102",9],["|010|212|102",9],["212||020|101",9],["210||021|102",9],["210||021|120",9],["210||020|121",9],["121|021|020|",9],["|012|010|212",9],["201||012|120",9],["202||010|121",9],["210||012|120",9],["212||010|120",9],["201|020|121|",9],["201|021|120|",9],["202|010|121|",9],["201|012|120|",9],["020||121|120",9],["202|021|101|",9],["201|021|102|",9],["212|020|101|",9],["210|021|102|",9],["|202|101|102",9],["210|010||212",9],["|102|012|210",9],["|102|010|212",9],["201||101|202",9],["|102|012|201",9],["|101|012|202",9],["201||020|121",9],["201||021|120",9],["020|120||121",9],["|102|202|101",9],["201||021|102",9],["202||021|101",9],["212|101||020",9],["210|102||021",9],["210|121||020",9],["210|120||021",9],["121||021|020",9],["202|121||010",9],["201|120||012",9],["212|120||010",9],["210|120||012",9],["|212|012|010",9],["210|010|212|",9],["|102|212|010",9],["|102|210|012",9],["201||202|101",9],["|102|201|012",9],["|101|202|012",9],["201||120|021",9],["201||121|020",9],["020|120|121|",9],["|102|101|202",9],["201||102|021",9],["202||101|021",9],["210|121|020|",9],["210|120|021|",9],["212|101|020|",9],["210|102|021|",9],["121||020|021",9],["212|120|010|",9],["210|120|012|",9],["202|121|010|",9],["201|120|012|",9],["|212|010|012",9],["201|202|101|",9],["|202|012|101",9],["|201|012|102",9],["210|212||010",9],["|212|010|102",9],["|210|012|102",9],["210|021||120",9],["210|020||121",9],["121|020|021|",9],["|010|012|212",9],["210|012||120",9],["212|010||120",9],["201|120|021|",9],["201|121|020|",9],["020|121||120",9],["202|101|021|",9],["201|102|021|",9],["|101|202|102",9],["210|212|010|",9],["|212|102|010",9],["|210|102|012",9],["201|202||101",9],["|202|101|012",9],["|201|102|012",9],["201|120||021",9],["201|121||020",9],["020|121|120|",9],["|101|102|202",9],["201|102||021",9],["202|101||021",9],["210|021|120|",9],["210|020|121|",9],["121|020||021",9],["212|010|120|",9],["210|012|120|",9],["|010|212|012",9],["010|012|212|",9],["010||120|212",9],["012||120|210",9],["020|021||121",9],["020||121|210",9],["021||120|210",9],["102|021||201",9],["101|021||202",9],["101|202|102|",9],["121||120|020",9],["121|020||201",9],["120|021||201",9],["201|012|102|",9],["202|012|101|",9],["202|101||201",9],["210|012|102|",9],["212|010|102|",9],["212||010|210",9],["020|021|121|",9],["020||210|121",9],["021||210|120",9],["010|012||212",9],["010||212|120",9],["012||210|120",9],["201|012||102",9],["202|012||101",9],["202|101|201|",9],["212||210|010",9],["212|010||102",9],["210|012||102",9],["102|021|201|",9],["101|021|202|",9],["101|202||102",9],["120|021|201|",9],["121|020|201|",9],["121||020|120",9],["101|102|202|",9],["101||021|202",9],["102||021|201",9],["121|120||020",9],["121||020|201",9],["120||021|201",9],["012|120||210",9],["010|120||212",9],["010|212|012|",9],["020||021|121",9],["020|121||210",9],["021|120||210",9],["210|102|012|",9],["212|102|010|",9],["212|010||210",9],["201|102|012|",9],["202|101|012|",9],["202||101|201",9],["121|120|020|",9],["121||201|020",9],["120||201|021",9],["101|102||202",9],["101||202|021",9],["102||201|021",9],["210|102||012",9],["212|102||010",9],["212|010|210|",9],["202||201|101",9],["202|101||012",9],["201|102||012",9],["012|120|210|",9],["010|120|212|",9],["010|212||012",9],["021|120|210|",9],["020|121|210|",9],["020||121|021",9],["202|201|101|",9],["202||012|101",9],["201||012|102",9],["212|210||010",9],["212||010|102",9],["210||012|102",9],["021|210||120",9],["020|210||121",9],["020|121|021|",9],["010||012|212",9],["010|212||120",9],["012|210||120",9],["120|201|021|",9],["121|201|020|",9],["121|020||120",9],["102|201|021|",9],["101|202|021|",9],["101||202|102",9],["212|210|010|",9],["212||102|010",9],["210||102|012",9],["202|201||101",9],["202||101|012",9],["201||102|012",9],["120|201||021",9],["121|201||020",9],["121|020|120|",9],["101||102|202",9],["101|202||021",9],["102|201||021",9],["021|210|120|",9],["020|210|121|",9],["020|121||021",9],["012|210|120|",9],["010|212|120|",9],["010||212|012",9]],"oni":[["|211|221|000",10],["12|211|2|000",10],["112|212||000",10],["1|212|21|000",10],["1|221|21|000",10],["112|221||000",10],["1|22|211|000",10],["112|2|21|000",10],["11|2|212|000",10],["11|222|1|000",10],["111|222|0|00",10],["111|220||002",10],["111|220|20|0",10],["111|2|202|00",10],["111|2|20|002",10],["111|22|200|0",10],["111|202||002",10],["111|202|20|0",10],["111|200|2|02",10],["111|200|220|",10],["111|022||002",10],["111|022|20|0",10],["111|020|2|02",10],["111|020|220|",10],["111|002|2|02",10],["111|002|220|",10],["111|0|220|02",10],["111|0|22|020",10],["111|00|2|022",10],["111|000|22|2",10],["112|000|221|",10],["|121|212|000",10],["110|222||001",10],["121|000|221|",10],["121|2|21|000",10],["12|21|21|000",10],["122|112|000|",10],["101|222||001",10],["100|110||222",10],["211|000|221|",10],["212|12|1|000",10],["21|12|12|000",10],["212|112|000|",10],["221|112|000|",10],["|112|122|000",10],["21|1|122|000",10],["221||121|000",10],["2|12|121|000",10],["2|122|11|000",10],["2|12|112|000",10],["221|12|1|000",10],["22|121|1|000",10],["221||112|000",10],["22|2|111|000",10],["222|0|111|00",10],["222|101|1|00",10],["222|10|1|001",10],["222|100|11|0",10],["222|10|110|0",10],["222||110|001",10],["222|110|100|",10],["222||101|001",10],["222|10|101|0",10],["222|1|100|01",10],["222||011|001",10],["222|10|011|0",10],["222|110|010|",10],["222|1|010|01",10],["222|1|001|01",10],["222|110|001|",10],["222|1|00|011",10],["222|110|0|01",10],["222|11|0|010",10],["222|11|000|1",10],["220||111|002",10],["202||111|002",10],["200||220|111",10],["010|101||222",10],["010|222|1|01",10],["020||202|111",10],["020|2|111|02",10],["222|101|0|01",10],["222|10|01|01",10],["222|10|10|01",10],["222|10|1|010",10],["111|02|20|02",10],["111|0|202|02",10],["111|20|20|02",10],["111|2|20|020",10],["010|222|1|10",10],["01|222|10|10",10],["01|222|01|10",10],["01|222|0|101",10],["222|101|0|10",10],["200|02|2|111",10],["202|0|20|111",10],["202|002||111",10],["220|0|20|111",10],["220|002||111",10],["2|002|20|111",10],["2|00|202|111",10],["22|0|200|111",10],["222|00|0|111",10],["222|000|1|11",10],["221|000||112",10],["221|000|21|1",10],["2|000|212|11",10],["2|000|21|112",10],["22|000|211|1",10],["212|000||112",10],["212|000|21|1",10],["211|000|2|12",10],["122|000||112",10],["122|000|21|1",10],["121|000|2|12",10],["112|000|2|12",10],["1|000|221|12",10],["1|000|22|121",10],["11|000|2|122",10],["222|001||110",10],["002|022|111|",10],["20|02|20|111",10],["2|020|20|111",10],["001|011||222",10],["222|010||110",10],["02|202|0|111",10],["02|20|02|111",10],["002|202|111|",10],["002|220|111|",10],["2|22|000|111",10],["1|222|000|11",10],["022|2|00|111",10],["02|2|002|111",10],["020|22|0|111",10],["02|220|0|111",10],["|220|002|111",10],["010|222|0|11",10],["01|222|0|110",10],["011|222|00|1",10],["01|222|001|1",10],["|222|001|110",10],["002||022|111",10],["|220|020|111",10],["02|2|020|111",10],["0|20|022|111",10],["001|222|011|",10],["|222|010|110",10],["01|222|010|1",10],["0|222|011|10",10],["|222|100|110",10],["01|222|100|1",10],["001|222|101|",10],["0|222|101|10",10],["0|222|110|10",10],["001|222|110|",10],["0|222|11|100",10],["001|222|1|10",10],["00|222|1|101",10],["00|222|111|0",10],["|221|000|112",10],["|212|000|112",10],["2|121|000|12",10],["12|000|21|12",10],["1|000|212|12",10],["21|000|21|12",10],["2|000|21|121",10],["020|2|111|20",10],["02|20|111|20",10],["02|02|111|20",10],["02|0|111|202",10],["21|12|000|21",10],["2|121|000|21",10],["12|12|000|21",10],["1|12|000|212",10],["111|0|202|20",10],["1|000|212|21",10],["111|0|00|222",10],["111|2|000|22",10],["110||001|222",10],["110|10|0|222",10],["1|101|00|222",10],["1|10|001|222",10],["11|100|0|222",10],["112||000|221",10],["112|12|000|2",10],["1|121|000|22",10],["1|12|000|221",10],["11|122|000|2",10],["101||001|222",10],["101|10|0|222",10],["100|1|01|222",10],["121||000|221",10],["121|12|000|2",10],["122|1|000|21",10],["211||000|221",10],["211|12|000|2",10],["212|1|000|21",10],["221|1|000|21",10],["2|112|000|21",10],["2|11|000|212",10],["22|1|000|211",10],["111||002|220",10],["10|10|01|222",10],["1|10|010|222",10],["111||020|220",10],["01|01|10|222",10],["01|0|101|222",10],["1|000|11|222",10],["2|000|111|22",10],["010|0|11|222",10],["01|0|110|222",10],["011|00|1|222",10],["01|001|1|222",10],["|001|110|222",10],["020|0|111|22",10],["02|0|111|220",10],["022|00|111|2",10],["02|002|111|2",10],["|002|111|220",10],["|010|110|222",10],["01|010|1|222",10],["0|011|10|222",10],["|020|111|220",10],["02|020|111|2",10],["0|022|111|20",10],["|200|111|220",10],["02|200|111|2",10],["0|202|111|20",10],["0|220|111|20",10],["0|22|111|200",10],["002|2|111|20",10],["00|2|111|202",10],["|000|112|221",10],["|000|121|221",10],["121|21|2|000",11],["122|211||000",11],["|212|211|000",11],["|221|211|000",11],["112||212|000",11],["1|21|212|000",11],["1|222|11|000",11],["112|22|1|000",11],["11|22|12|000",11],["110|222|1|00",11],["11|222|10|00",11],["11|222|01|00",11],["11|222|0|001",11],["111|22|02|00",11],["111|22|0|002",11],["111|222|00|0",11],["111|220|200|",11],["111||202|002",11],["111|20|202|0",11],["111|202|200|",11],["111|20|2|020",11],["111|200||022",11],["111|02|202|0",11],["111|022|200|",11],["111|020||022",11],["111|002||022",11],["111|02|2|020",11],["11|000|221|2",11],["11|000|22|21",11],["111|00|220|2",11],["111|00|22|20",11],["111|000|2|22",11],["112|122|000|",11],["110|100||222",11],["222|101||001",11],["121|122|000|",11],["122|000|211|",11],["101|100||222",11],["100|222||011",11],["211|122|000|",11],["212|000|211|",11],["221|000|211|",11],["211||122|000",11],["212|1|12|000",11],["|122|121|000",11],["|122|112|000",11],["221|121||000",11],["2|121|12|000",11],["2|22|111|000",11],["221|2|11|000",11],["22|21|11|000",11],["220|2|111|00",11],["22|20|111|00",11],["22|02|111|00",11],["22|0|111|002",11],["222|01|11|00",11],["222|0|11|001",11],["222|00|111|0",11],["222|101|10|0",11],["222|100|110|",11],["222|100|101|",11],["222||100|011",11],["222|1|10|010",11],["222|101|01|0",11],["222|100|011|",11],["222||010|011",11],["222||001|011",11],["222|1|01|010",11],["22|112|000|1",11],["22|11|000|12",11],["222|1|000|11",11],["222|110|00|1",11],["222|11|00|10",11],["220||200|111",11],["202||200|111",11],["200||111|022",11],["20|020|2|111",11],["200|022||111",11],["|002|202|111",11],["20|0|202|111",11],["22|002|0|111",11],["22|00|02|111",11],["222|0|00|111",11],["222|001|0|11",11],["222|00|01|11",11],["22|000|12|11",11],["22|000|1|112",11],["222|00|10|11",11],["222|00|1|110",11],["222|000|11|1",11],["|000|212|112",11],["21|000|212|1",11],["21|000|2|121",11],["211|000||122",11],["12|000|212|1",11],["121|000||122",11],["112|000||122",11],["12|000|2|121",11],["022|002|111|",11],["010|222||110",11],["011|001||222",11],["022|020|111|",11],["011|010||222",11],["222|011||100",11],["022|200|111|",11],["22|2|000|111",11],["20|22|00|111",11],["2|220|00|111",11],["21|22|000|11",11],["2|221|000|11",11],["12|22|000|11",11],["1|22|000|112",11],["10|222|00|11",11],["1|222|00|110",11],["11|222|000|1",11],["022||002|111",11],["020|2|02|111",11],["020|220||111",11],["010|222|01|1",11],["011|222|001|",11],["022||020|111",11],["|200|022|111",11],["0|202|02|111",11],["011|222|010|",11],["|222|011|100",11],["0|222|01|101",11],["010|222|10|1",11],["011|222|100|",11],["|222|101|100",11],["|222|110|100",11],["0|222|10|101",11],["0|222|111|00",11],["002|22|111|0",11],["00|22|111|02",11],["001|222|11|0",11],["00|222|11|01",11],["|211|000|122",11],["11|01|00|222",11],["11|0|001|222",11],["111|00|0|222",11],["111|02|00|22",11],["111|0|002|22",11],["11|21|000|22",11],["11|2|000|221",11],["111|20|00|22",11],["111|2|00|220",11],["111|22|000|2",11],["|101|001|222",11],["10|101|0|222",11],["|121|000|221",11],["12|121|000|2",11],["10|1|010|222",11],["100||011|222",11],["12|1|000|212",11],["122||000|211",11],["21|121|000|2",11],["212||000|211",11],["221||000|211",11],["21|1|000|212",11],["020||111|220",11],["111||022|200",11],["10|00|11|222",11],["1|00|110|222",11],["11|000|1|222",11],["12|000|11|22",11],["1|000|112|22",11],["20|00|111|22",11],["2|00|111|220",11],["21|000|11|22",11],["2|000|11|221",11],["22|000|111|2",11],["010||110|222",11],["010|01|1|222",11],["020|02|111|2",11],["|011|100|222",11],["0|01|101|222",11],["|022|111|200",11],["0|02|111|202",11],["020|20|111|2",11],["|202|111|200",11],["|220|111|200",11],["0|20|111|202",11],["|000|122|211",11],["121|212||000",12],["122|21|1|000",12],["|211|212|000",12],["|222|111|000",12],["12|22|11|000",12],["1|22|112|000",12],["10|222|11|00",12],["1|222|110|00",12],["112|2|12|000",12],["1|221|12|000",12],["1|22|121|000",12],["11|2|122|000",12],["110|222|10|0",12],["1|222|101|00",12],["1|222|10|001",12],["11|222|100|0",12],["1|222|011|00",12],["1|222|01|001",12],["110|222|01|0",12],["11|222|010|0",12],["111|2|022|00",12],["111|2|02|002",12],["111|220|02|0",12],["111|22|020|0",12],["11|222|001|0",12],["11|222|00|01",12],["111|22|002|0",12],["111|22|00|02",12],["111|222|000|",12],["111|200|202|",12],["111|202||020",12],["111|20|0|022",12],["111|020|202|",12],["111|02|200|2",12],["111|022||020",12],["1|000|22|211",12],["112|000|2|21",12],["11|000|2|212",12],["111|0|22|200",12],["111|002|2|20",12],["111|00|2|202",12],["11|000|21|22",12],["11|000|2|221",12],["111|00|20|22",12],["111|00|2|220",12],["111|000||222",12],["122|121|000|",12],["100|101||222",12],["121|000|212|",12],["12|000|211|2",12],["101|222||010",12],["10|222|0|011",12],["100|222|1|01",12],["212|121|000|",12],["21|122|000|1",12],["211|000|212|",12],["211|2|12|000",12],["212||121|000",12],["|121|122|000",12],["21|22|11|000",12],["2|221|11|000",12],["20|22|111|00",12],["2|220|111|00",12],["221|21|1|000",12],["2|212|11|000",12],["2|21|112|000",12],["22|211|1|000",12],["220|20|111|0",12],["2|202|111|00",12],["2|20|111|002",12],["22|200|111|0",12],["2|022|111|00",12],["2|02|111|002",12],["220|02|111|0",12],["22|020|111|0",12],["222|011|1|00",12],["222|01|1|001",12],["222|010|11|0",12],["222|01|110|0",12],["22|002|111|0",12],["22|00|111|02",12],["222|001|11|0",12],["222|00|11|01",12],["222|000|111|",12],["222|101|100|",12],["222|0|10|011",12],["222||101|010",12],["222|101|010|",12],["222|100|01|1",12],["222||011|010",12],["2|11|000|122",12],["221|1|000|12",12],["22|1|000|121",12],["22|12|000|11",12],["22|1|000|112",12],["222||000|111",12],["222|10|00|11",12],["222|1|00|110",12],["222|1|001|10",12],["222|1|00|101",12],["222|11|0|100",12],["200||202|111",12],["202||111|020",12],["20|0|111|022",12],["200|2|111|02",12],["202|020||111",12],["20|022|0|111",12],["2|002|02|111",12],["2|00|022|111",12],["220|0|02|111",12],["22|0|020|111",12],["22|02|00|111",12],["22|0|002|111",12],["222|01|00|11",12],["222|0|001|11",12],["222|001|01|1",12],["222|0|010|11",12],["222|0|01|110",12],["222|00|011|1",12],["2|000|122|11",12],["2|000|12|112",12],["221|000|12|1",12],["22|000|121|1",12],["222|0|100|11",12],["222|0|10|110",12],["222|001|10|1",12],["222|00|101|1",12],["22|000|112|1",12],["22|000|11|12",12],["222|00|110|1",12],["222|00|11|10",12],["212|000||121",12],["21|000|1|122",12],["122|000||121",12],["020|022|111|",12],["010|011||222",12],["222|01|1|100",12],["222|011|0|10",12],["222|010||101",12],["020|202|111|",12],["022|20|111|0",12],["220|2|00|111",12],["22|20|00|111",12],["221|2|000|11",12],["22|21|000|11",12],["202|2|00|111",12],["20|2|002|111",12],["200|22|0|111",12],["20|220|0|111",12],["212|2|000|11",12],["21|2|000|112",12],["211|22|000|1",12],["21|221|000|1",12],["122|2|000|11",12],["12|2|000|112",12],["121|22|000|1",12],["12|221|000|1",12],["100|222|0|11",12],["10|222|0|110",12],["101|222|00|1",12],["10|222|001|1",12],["112|22|000|1",12],["11|22|000|12",12],["110|222|00|1",12],["11|222|00|10",12],["020||022|111",12],["010|222|011|",12],["2|200|02|111",12],["|202|020|111",12],["1|222|01|100",12],["|222|010|101",12],["010|222|101|",12],["011|222|10|0",12],["|222|100|101",12],["02|22|111|00",12],["0|22|111|002",12],["01|222|11|00",12],["0|222|11|001",12],["0|220|111|02",12],["0|22|111|020",12],["00|2|111|022",12],["0|222|110|01",12],["0|222|11|010",12],["00|222|1|011",12],["|212|000|121",12],["1|21|000|122",12],["2|211|000|12",12],["1|011|00|222",12],["1|01|001|222",12],["110|01|0|222",12],["11|010|0|222",12],["11|001|0|222",12],["11|00|01|222",12],["111|002|0|22",12],["111|00|02|22",12],["111|020|0|22",12],["111|02|0|220",12],["111|022|00|2",12],["111|02|002|2",12],["1|211|000|22",12],["1|21|000|221",12],["112|21|000|2",12],["11|212|000|2",12],["111|200|0|22",12],["111|20|0|220",12],["111|202|00|2",12],["111|20|002|2",12],["11|221|000|2",12],["11|22|000|21",12],["111|220|00|2",12],["111|22|00|20",12],["101||010|222",12],["10|0|011|222",12],["121||000|212",12],["12|2|000|211",12],["211||000|212",12],["111|2|02|200",12],["111|0|022|20",12],["111||020|202",12],["100|0|11|222",12],["10|0|110|222",12],["101|00|1|222",12],["10|001|1|222",12],["110|00|1|222",12],["11|00|10|222",12],["112|000|1|22",12],["11|000|12|22",12],["121|000|1|22",12],["12|000|1|221",12],["122|000|11|2",12],["12|000|112|2",12],["200|0|111|22",12],["20|0|111|220",12],["202|00|111|2",12],["20|002|111|2",12],["211|000|1|22",12],["21|000|1|221",12],["212|000|11|2",12],["21|000|112|2",12],["220|00|111|2",12],["22|00|111|20",12],["221|000|11|2",12],["22|000|11|21",12],["1|01|100|222",12],["|010|101|222",12],["2|02|111|200",12],["|020|111|202",12],["|200|111|202",12],["2|000|12|211",12],["1|000|122|21",12],["|000|121|212",12],["12|212|1|000",13],["12|21|12|000",13],["112|212|000|",13],["112|221|000|",13],["122|2|11|000",13],["12|2|112|000",13],["121|22|1|000",13],["12|221|1|000",13],["|221|112|000",13],["101|222|1|00",13],["10|222|1|001",13],["100|222|11|0",13],["10|222|110|0",13],["|222|110|001",13],["112||122|000",13],["|221|121|000",13],["12|2|121|000",13],["1|21|122|000",13],["110|222|100|",13],["|222|101|001",13],["10|222|101|0",13],["1|222|100|01",13],["|222|011|001",13],["10|222|011|0",13],["110|222|010|",13],["1|222|010|01",13],["111||022|002",13],["111|20|022|0",13],["111|220|020|",13],["111|2|020|02",13],["1|222|001|01",13],["110|222|001|",13],["1|222|00|011",13],["110|222|0|01",13],["11|222|0|010",13],["111|2|002|02",13],["111|220|002|",13],["111|2|00|022",13],["111|220|0|02",13],["111|22|0|020",13],["|220|111|002",13],["|202|111|002",13],["111|202|0|02",13],["111|20|02|02",13],["222|011||001",13],["110|010||222",13],["|022|111|002",13],["111|020|20|2",13],["111|02|20|20",13],["110|001||222",13],["12|000|2|211",13],["112|000||212",13],["111|02|2|200",13],["111|002||202",13],["1|000|211|22",13],["112|000|21|2",13],["11|000|212|2",13],["112|000||221",13],["111|0|200|22",13],["111|002|20|2",13],["111|00|202|2",13],["111|002||220",13],["121|000|21|2",13],["12|000|21|21",13],["101|222|0|01",13],["10|222|01|01",13],["10|222|10|01",13],["10|222|1|010",13],["212|12|000|1",13],["21|12|000|12",13],["21|21|12|000",13],["21|2|121|000",13],["221|000|121|",13],["221|000|112|",13],["212|2|11|000",13],["21|2|112|000",13],["211|22|1|000",13],["21|221|1|000",13],["202|2|111|00",13],["20|2|111|002",13],["200|22|111|0",13],["20|220|111|0",13],["221|211||000",13],["|212|112|000",13],["21|212|1|000",13],["2|211|12|000",13],["220|200|111|",13],["20|202|111|0",13],["2|200|111|02",13],["20|022|111|0",13],["220|020|111|",13],["2|020|111|02",13],["222|011|10|0",13],["222|010|1|01",13],["222|010|110|",13],["2|002|111|02",13],["220|002|111|",13],["2|00|111|022",13],["220|0|111|02",13],["22|0|111|020",13],["222|001|1|01",13],["222|001|110|",13],["222|0|110|01",13],["222|0|11|010",13],["222|00|1|011",13],["222|01|10|01",13],["222|0|101|01",13],["220||020|111",13],["222|10|010|1",13],["222|10|01|10",13],["220||002|111",13],["21|1|000|122",13],["221||000|121",13],["2|122|000|11",13],["221|12|000|1",13],["22|121|000|1",13],["221||000|112",13],["222|100|0|11",13],["222|101|00|1",13],["222|10|001|1",13],["222||001|110",13],["222||001|101",13],["222|1|01|100",13],["202|0|111|02",13],["20|02|111|02",13],["20|20|111|02",13],["20|2|111|020",13],["202|02|0|111",13],["20|02|02|111",13],["202|002|111|",13],["|002|022|111",13],["20|0|022|111",13],["2|02|020|111",13],["2|022|00|111",13],["2|02|002|111",13],["220|02|0|111",13],["22|020|0|111",13],["222|010|0|11",13],["222|01|0|110",13],["222|011|00|1",13],["222|01|001|1",13],["222|001|011|",13],["222||010|110",13],["222|01|010|1",13],["222|0|011|10",13],["|000|122|112",13],["21|000|122|1",13],["2|000|121|12",13],["222||100|110",13],["222|01|100|1",13],["222|001|101|",13],["222|0|101|10",13],["2|000|112|12",13],["2|000|11|122",13],["221|000|1|12",13],["22|000|1|121",13],["222|0|110|10",13],["222|0|11|100",13],["222|001|1|10",13],["222|00|1|101",13],["212||000|112",13],["212|000|1|12",13],["21|000|12|12",13],["100|222||110",13],["101|001||222",13],["122||000|112",13],["222|010|1|10",13],["222|01|10|10",13],["222|01|01|10",13],["222|01|0|101",13],["02|202|111|0",13],["02|20|111|02",13],["220|20|0|111",13],["2|202|00|111",13],["2|20|002|111",13],["22|200|0|111",13],["221|21|000|1",13],["2|212|000|11",13],["2|21|000|112",13],["22|211|000|1",13],["202||002|111",13],["202|20|0|111",13],["200|2|02|111",13],["200|220||111",13],["212|21|000|1",13],["211|2|000|12",13],["211|221|000|",13],["122|21|000|1",13],["121|2|000|12",13],["121|221|000|",13],["100|222|01|1",13],["101|222|0|10",13],["101|222|001|",13],["112|2|000|12",13],["1|221|000|12",13],["1|22|000|121",13],["11|2|000|122",13],["110|222|0|10",13],["1|222|001|10",13],["1|222|00|101",13],["11|222|0|100",13],["20|20|02|111",13],["2|20|020|111",13],["10|222|01|10",13],["1|222|010|10",13],["01|222|101|0",13],["01|222|10|01",13],["022|2|111|00",13],["020|22|111|0",13],["02|220|111|0",13],["011|222|1|00",13],["010|222|11|0",13],["01|222|110|0",13],["|220|111|020",13],["0|20|111|022",13],["|222|110|010",13],["0|222|10|011",13],["12|21|000|12",13],["1|212|000|12",13],["21|21|000|12",13],["2|21|000|121",13],["|011|001|222",13],["10|011|0|222",13],["1|010|01|222",13],["1|001|01|222",13],["1|00|011|222",13],["110|0|01|222",13],["11|0|010|222",13],["111|002|02|2",13],["111|0|020|22",13],["111|0|02|220",13],["111|00|022|2",13],["111|020||220",13],["111|020|02|2",13],["111|022|0|20",13],["111|022|002|",13],["|211|000|221",13],["12|211|000|2",13],["1|212|000|21",13],["111|200||220",13],["111|200|02|2",13],["111|202|0|20",13],["111|202|002|",13],["1|221|000|21",13],["1|22|000|211",13],["112|2|000|21",13],["11|2|000|212",13],["111|220|0|20",13],["111|2|002|20",13],["111|2|00|202",13],["111|22|0|200",13],["101|0|01|222",13],["10|01|01|222",13],["121|000||221",13],["121|2|000|21",13],["12|21|000|21",13],["211|000||221",13],["200||111|220",13],["111|20|02|20",13],["111|2|020|20",13],["111|02|02|20",13],["111|0|02|202",13],["100||110|222",13],["100|01|1|222",13],["101|0|10|222",13],["110|0|10|222",13],["1|001|10|222",13],["1|00|101|222",13],["11|0|100|222",13],["112|000|12|2",13],["1|000|121|22",13],["1|000|12|221",13],["11|000|122|2",13],["121|000|12|2",13],["122|000|1|21",13],["122|000|112|",13],["200|02|111|2",13],["202|0|111|20",13],["211|000|12|2",13],["212|000|1|21",13],["212|000|112|",13],["220|0|111|20",13],["2|002|111|20",13],["2|00|111|202",13],["22|0|111|200",13],["221|000|1|21",13],["2|000|112|21",13],["2|000|11|212",13],["22|000|1|211",13],["10|01|10|222",13],["1|010|10|222",13],["20|02|111|20",13],["2|020|111|20",13],["21|000|12|21",13],["2|000|121|21",13],["12|000|12|21",13],["1|000|12|212",13],["122|211|000|",14],["112|000|212|",14],["122||112|000",14],["121|2|12|000",14],["121|221||000",14],["101|222|10|0",14],["100|222|110|",14],["122||121|000",14],["|211|122|000",14],["1|212|12|000",14],["100|222|101|",14],["|222|100|011",14],["1|222|10|010",14],["101|222|01|0",14],["100|222|011|",14],["|222|010|011",14],["111|202|02|0",14],["111|200|022|",14],["111||020|022",14],["|222|001|011",14],["110|222||010",14],["1|222|01|010",14],["111||002|022",14],["111|220||020",14],["111|2|02|020",14],["|200|111|022",14],["100|011||222",14],["222|010||011",14],["|020|111|022",14],["222|001||011",14],["|002|111|022",14],["122|000||211",14],["121|000|2|21",14],["111|022||200",14],["111|020|2|20",14],["111|002|202|",14],["211|000|122|",14],["221|121|000|",14],["212||112|000",14],["212|21|1|000",14],["211|221||000",14],["202|20|111|0",14],["200|220|111|",14],["211|212||000",14],["2|21|121|000",14],["200|202|111|",14],["2|20|111|020",14],["202|02|111|0",14],["200|022|111|",14],["222|01|101|0",14],["222|011|100|",14],["220||111|020",14],["2|02|111|020",14],["222||110|010",14],["222|01|1|010",14],["200||022|111",14],["211||000|122",14],["212|1|000|12",14],["222|101|001|",14],["222||011|100",14],["222|1|010|10",14],["202|0|02|111",14],["|022|020|111",14],["|022|002|111",14],["220|020||111",14],["2|020|02|111",14],["222|010|01|1",14],["222|011|001|",14],["222|011|010|",14],["222|0|01|101",14],["212|000|12|1",14],["|000|121|122",14],["222|010|10|1",14],["222||101|100",14],["|000|112|122",14],["221|000||121",14],["2|000|12|121",14],["222||110|100",14],["222|001||101",14],["222|0|10|101",14],["101|222||100",14],["121||000|122",14],["110|222||100",14],["112||000|122",14],["220|200||111",14],["|202|002|111",14],["20|202|0|111",14],["221|211|000|",14],["21|212|000|1",14],["202|200||111",14],["20|2|020|111",14],["212|211|000|",14],["21|2|000|121",14],["12|212|000|1",14],["10|222|010|1",14],["|221|000|121",14],["12|2|000|121",14],["|222|001|101",14],["10|222|0|101",14],["020|220|111|",14],["010|222|110|",14],["0|202|111|02",14],["0|222|101|01",14],["101|01|0|222",14],["|010|011|222",14],["|001|011|222",14],["110||010|222",14],["1|01|010|222",14],["111|002|022|",14],["111|02|020|2",14],["111|020|022|",14],["111|02|0|202",14],["121|21|000|2",14],["|212|000|211",14],["111|20|020|2",14],["111|202||200",14],["|221|000|211",14],["112||000|212",14],["1|21|000|212",14],["111|220||200",14],["111||002|202",14],["111|20|0|202",14],["212|000||211",14],["202||111|200",14],["221|000||211",14],["220||111|200",14],["10|010|1|222",14],["101||100|222",14],["110||100|222",14],["|001|101|222",14],["10|0|101|222",14],["112|000|122|",14],["12|000|121|2",14],["121|000|122|",14],["12|000|1|212",14],["20|020|111|2",14],["21|000|121|2",14],["|002|111|202",14],["20|0|111|202",14],["|000|112|212",14],["21|000|1|212",14]],"kiwami":[["120|210|10|2",17],["12|210|10|20",17],["121|210||020",17],["120|210||021",17],["120|21|1|020",17],["120|212||010",17],["120|210||012",17],["12|210|2|010",17],["120|02|112|0",17],["12|020|112|0",17],["121|202||001",17],["121|202|10|0",17],["120|202|110|",17],["121|201||002",17],["12|201|102|0",17],["122|201|100|",17],["12|200|110|2",17],["121|02|12|00",17],["121|0|12|002",17],["121|200|120|",17],["121|200|102|",17],["121||100|022",17],["121|2|10|020",17],["102||112|020",17],["10|0|112|022",17],["101|202|12|0",17],["101|200|122|",17],["101||120|022",17],["101||102|022",17],["101|220|10|2",17],["101|22|10|20",17],["101|220||021",17],["101|2|12|020",17],["101|221||020",17],["10|2|120|021",17],["100||122|021",17],["102|2|110|20",17],["10|2|110|202",17],["112|020|120|",17],["112|0|120|02",17],["112|0|12|020",17],["112|02|10|02",17],["112|0|102|02",17],["120|02|121|0",17],["12|020|121|0",17],["12|002|121|0",17],["12|00|121|02",17],["102||121|020",17],["10|0|121|022",17],["100|212|120|",17],["102|210|120|",17],["100|210|12|2",17],["110|20|120|2",17],["110|20|12|20",17],["120|201|120|",17],["102|201|120|",17],["100|201|12|2",17],["100|202|121|",17],["|202|120|011",17],["|201|122|010",17],["1|202|12|010",17],["|200|121|012",17],["1|20|120|012",17],["110|202|10|2",17],["110|20|102|2",17],["110||102|202",17],["120|202|101|",17],["12|200|101|2",17],["102|2|101|20",17],["10|2|101|202",17],["10|20|101|22",17],["10|2|101|220",17],["122|0|10|012",17],["122||102|010",17],["120||102|012",17],["122|0|10|021",17],["120||102|021",17],["102||102|021",17],["|210|101|022",17],["1|210|102|02",17],["|212|100|021",17],["1|212|10|020",17],["122||101|020",17],["|211|102|020",17],["12|1|012|002",17],["121|202|01|0",17],["120|202|011|",17],["12|201|012|0",17],["122|201|010|",17],["121|200|012|",17],["121||010|022",17],["120|1|01|022",17],["120||012|021",17],["120||012|012",17],["102|1|01|022",17],["102||012|021",17],["101||012|022",17],["2|211|010|02",17],["|212|010|021",17],["2|21|021|001",17],["101|212|02|0",17],["101|210|022|",17],["102|21|021|0",17],["102|211|020|",17],["100|212|021|",17],["|212|020|011",17],["2|210|02|011",17],["|210|021|012",17],["|210|021|021",17],["2|201|02|011",17],["|201|021|012",17],["|202|021|011",17],["122|1|020|01",17],["121||020|012",17],["2|211|001|02",17],["|212|001|021",17],["122|1|002|01",17],["121||002|012",17],["120||022|011",17],["120|2|021|01",17],["120|221||010",17],["121|220||010",17],["121|2|02|010",17],["122||012|010",17],["122||021|010",17],["|211|022|010",17],["1|212|02|010",17],["110|212||020",17],["|210|011|022",17],["1|210|012|02",17],["112|210||020",17],["1|212|01|020",17],["122||011|020",17],["121|2|01|020",17],["|211|012|020",17],["|211|021|020",17],["101|201|2|02",17],["101|202||021",17],["102|201||021",17],["120|201||021",17],["121|201||020",17],["121|20|0|021",17],["21|201|01|02",17],["2|201|01|021",17],["101|012|202|",17],["102|012|201|",17],["102|01|202|1",17],["102|010|212|",17],["102|012|210|",17],["10|012|212|0",17],["01|021|20|21",17],["0|021|201|21",17],["|012|212|010",17],["121|021||020",17],["0|01|221|201",17],["10|1|220|210",17],["102|020||211",17],["101|020|2|21",17],["10|021|2|210",17],["100|021||212",17],["102|1|200|21",17],["102||201|210",17],["102||210|210",17],["101|022||210",17],["101||200|212",17],["120|1|200|21",17],["120||201|210",17],["121||200|210",17],["0|011|20|212",17],["|010|201|212",17],["121|012||200",17],["121|010|2|20",17],["120|01|2|201",17],["120|011||202",17],["0|012|211|20",17],["|012|210|201",17],["|012|201|201",17],["122|010||201",17],["|010|211|202",17],["0|021|211|20",17],["|021|210|201",17],["|020|211|201",17],["100|1|21|202",17],["101||210|202",17],["100|1|21|220",17],["101||210|220",17],["101|002|212|",17],["101|0|212|20",17],["102|001|212|",17],["102||211|200",17],["102|0|21|201",17],["100||212|201",17],["|011|212|200",17],["1|010|212|20",17],["0|011|20|221",17],["|010|201|221",17],["110|012|202|",17],["112|010|202|",17],["1|010|202|21",17],["|012|200|211",17],["1|012|20|210",17],["100||202|211",17],["101|0|202|21",17],["|011|202|210",17],["120|10|21|20",17],["120|1|210|20",17],["102|12|02|01",17],["102|1|02|012",17],["102|0|12|012",17],["10|02|12|012",17],["210|120|2|10",17],["210|12|20|10",17],["210|20|120|1",17],["21|20|120|10",17],["210|2|12|010",17],["210||120|012",17],["212||120|010",17],["210||121|020",17],["210||120|021",17],["21|1|120|020",17],["212|21|01|00",17],["212|21|0|001",17],["212|210|100|",17],["212|201|100|",17],["212|20|1|010",17],["212|200||011",17],["210|221|01|0",17],["21|221|010|0",17],["210|220|101|",17],["21|220|100|1",17],["212||101|002",17],["212|20|101|0",17],["212||102|001",17],["21|201|102|0",17],["211|200|102|",17],["201|221||010",17],["20|221|0|011",17],["202|21|101|0",17],["202|211|100|",17],["202|210||011",17],["202|201||011",17],["202|20|110|1",17],["202|20|11|10",17],["202||110|012",17],["202||112|010",17],["202|21|1|010",17],["20|210|1|012",17],["200|211||012",17],["201|220|1|10",17],["20|220|1|101",17],["221|210|010|",17],["221|210|0|01",17],["221|21|0|010",17],["221|201|0|01",17],["221|20|01|01",17],["210|212|01|0",17],["21|212|010|0",17],["21|212|001|0",17],["21|212|00|01",17],["201|212||010",17],["20|212|0|011",17],["200|210|121|",17],["201|210|120|",17],["200|21|120|1",17],["220|210|10|1",17],["220|21|10|10",17],["210|210|102|",17],["201|210|102|",17],["200|21|102|1",17],["200|212|101|",17],["2|210|10|021",17],["2|21|101|020",17],["220|201||101",17],["220|201|10|1",17],["220|20|101|1",17],["210|202|101|",17],["21|202|100|1",17],["201|202|1|10",17],["20|202|1|101",17],["20|202|10|11",17],["20|202|1|110",17],["211|201||020",17],["210|201||021",17],["211|20|0|021",17],["201|201||012",17],["210|201||012",17],["211|20|0|012",17],["211|202||010",17],["2|201|120|01",17],["2|20|121|010",17],["212|021|100|",17],["212|020||011",17],["21|021|2|001",17],["212|02|101|0",17],["210|022|101|",17],["21|021|102|0",17],["211|020|102|",17],["210|021||021",17],["210|021||012",17],["210|02|2|011",17],["202|021||011",17],["201|021||012",17],["201|02|2|011",17],["1|020|122|01",17],["|020|121|012",17],["1|012|12|002",17],["201|012|12|0",17],["201|010|122|",17],["202|01|121|0",17],["202|011|120|",17],["200|012|121|",17],["|010|121|022",17],["1|01|120|022",17],["|012|120|021",17],["|012|120|012",17],["1|01|102|022",17],["|012|102|021",17],["|012|101|022",17],["211|010|2|02",17],["212|010||021",17],["1|002|122|01",17],["|002|121|012",17],["210|011||022",17],["210|012|1|02",17],["210||112|020",17],["212||110|020",17],["211|001|2|02",17],["212|001||021",17],["212|01|1|020",17],["211|021||020",17],["211|012||020",17],["|011|122|020",17],["2|01|121|020",17],["212|02|1|010",17],["211|022||010",17],["|021|122|010",17],["|012|122|010",17],["220||121|010",17],["|022|120|011",17],["2|021|120|01",17],["221||120|010",17],["2|02|121|010",17],["202|1|102|01",17],["202||101|012",17],["201||102|012",17],["212|0|10|012",17],["212||102|010",17],["210||102|012",17],["12|02|102|01",17],["1|02|102|012",17],["202|101|021|",17],["201|102|021|",17],["201|101|02|2",17],["201|120|021|",17],["201|121|020|",17],["20|121|021|0",17],["02|10|012|12",17],["0|102|012|12",17],["|121|021|020",17],["212||012|010",17],["0|112|02|102",17],["210|100|2|12",17],["210|102||120",17],["212|100||120",17],["201|100|2|12",17],["201|102||120",17],["201|120||120",17],["201||010|122",17],["202|1|010|12",17],["20|1|012|120",17],["200||012|121",17],["20|110|2|120",17],["202|100||121",17],["202||011|120",17],["0|10|022|121",17],["|102|020|121",17],["202|120||110",17],["202|121|0|10",17],["202|121|001|",17],["201|121|002|",17],["200|12|2|110",17],["201|12|0|102",17],["201|122||100",17],["200|121||102",17],["|121|022|100",17],["2|121|020|10",17],["0|10|022|112",17],["|102|020|112",17],["220|101|021|",17],["221|101|020|",17],["2|101|020|12",17],["|100|021|122",17],["2|10|021|120",17],["200|101||122",17],["202|101|0|12",17],["|101|022|120",17],["202|120||101",17],["200|12|2|101",17],["212||021|100",17],["212|1|020|10",17],["210||022|101",17],["210|1|02|102",17],["0|122|021|10",17],["|120|021|102",17],["|102|021|102",17],["211||020|102",17],["|122|020|101",17],["0|122|012|10",17],["|122|010|102",17],["|120|012|102",17],["201|01|21|02",17],["201|01|2|021",17],["201|21|0|021",17],["20|21|01|021",17],["201|021|01|2",17],["201|02|01|21",17],["202|021||101",17],["201|021||102",17],["201|02|2|101",17],["201|020||121",17],["201|021||120",17],["20|021|0|121",17],["121|002|021|",17],["1|002|021|12",17],["1|002|02|121",17],["12|002|01|12",17],["1|002|012|12",17],["202|011|021|",17],["201|012|021|",17],["201|011|02|2",17],["210|021|021|",17],["210|012|021|",17],["210|011|02|2",17],["212|011|020|",17],["212|0|02|101",17],["21|0|021|102",17],["21|001|021|2",17],["21|001|02|21",17],["121|02|020|1",17],["12|021|020|1",17],["112|02|020|1",17],["11|02|020|12",17],["1|01|020|122",17],["|012|020|121",17],["121|02|002|1",17],["12|021|002|1",17],["212|020||110",17],["212|020|01|1",17],["212|021|001|",17],["210|020||112",17],["210|02|012|1",17],["210|022|011|",17],["211|02|001|2",17],["12|020|02|11",17],["1|020|02|112",17],["211|020|021|",17],["211|020|012|",17],["|020|011|122",17],["2|020|01|121",17],["1|01|002|122",17],["|012|002|121",17],["212|010|02|1",17],["211|010|022|",17],["|010|021|122",17],["|010|012|122",17],["221|010|01|2",17],["22|010|01|21",17],["221|010||120",17],["220|010||121",17],["2|010|02|121",17],["|011|022|120",17],["2|01|021|120",17],["2|012|001|21",17],["2|01|001|212",17],["212|001|01|2",17],["21|001|012|2",17],["|001|012|212",17],["212|021|010|",17],["211|02|010|2",17],["21|01|010|22",17],["2|01|010|221",17],["2|012|010|21",17],["2|01|010|212",17],["201|0|012|12",17],["202|0|01|121",17],["1|022|01|120",17],["|021|012|120",17],["|012|012|120",17],["|022|010|121",17],["1|022|01|102",17],["|022|012|101",17],["|021|012|102",17],["20|2|120|110",17],["202|010|12|1",17],["20|012|120|1",17],["202||121|100",17],["201|2|12|100",17],["201||120|102",17],["201||120|120",17],["210|2|12|100",17],["210||120|102",17],["212||120|100",17],["0|022|121|10",17],["|020|121|102",17],["0|02|102|112",17],["212|020|10|1",17],["210|02|102|1",17],["|020|101|122",17],["0|021|10|122",17],["|021|102|120",17],["|021|102|102",17],["0|012|10|122",17],["|012|102|120",17],["|010|102|122",17],["200|2|101|12",17],["202||101|120",17],["0|022|112|10",17],["|020|112|102",17],["200|2|110|12",17],["202||110|120",17],["201||100|122",17],["201|0|102|12",17],["201|002||121",17],["202|001||121",17],["202|0|10|121",17],["200||120|121",17],["200||102|121",17],["|022|100|121",17],["2|020|10|121",17],["221|020||101",17],["|021|122|100",17],["2|021|120|10",17],["220|021||101",17],["2|020|12|101",17],["200||122|101",17],["202|0|12|101",17],["|022|120|101",17],["|022|102|101",17],["210|20|10|12",17],["210|2|10|120",17],["210|010|2|12",17],["210|012||120",17],["212|010||120",17],["210|021||120",17],["210|020||121",17],["21|020|1|120",17],["102||202|101",17],["120|020||121",17],["02|012|12|10",17],["0|012|12|102",17],["12|01|02|102",17],["1|012|02|102",17],["021|201|2|01",17],["02|201|21|01",17],["220|210||101",17],["220|21|1|100",17],["201|202|011|",17],["210|202|011|",17],["21|202|0|101",17],["211|202||100",17],["221|201|010|",17],["221|20|011|0",17],["|202|012|110",17],["210|20|012|1",17],["211|200|012|",17],["|202|010|112",17],["21|202|010|1",17],["20|212|010|1",17],["200|212|011|",17],["201|212||100",17],["210|212||100",17],["|212|002|101",17],["|212|001|102",17],["201|21|0|102",17],["200|211||102",17],["20|212|0|101",17],["202|201|10|1",17],["202|20|101|1",17],["202|210||101",17],["202|21|1|100",17],["201|211|020|",17],["201|210|021|",17],["20|211|021|0",17],["201|220|101|",17],["201|221|01|0",17],["20|221|01|01",17],["202|211|010|",17],["201|201|012|",17],["201|210|012|",17],["20|211|012|0",17],["201|2|01|120",17],["20|2|010|121",17],["210|220|1|10",17],["21|220|10|10",17],["212|201|010|",17],["212|20|011|0",17],["212|210|0|01",17],["212|21|0|010",17],["210|200||121",17],["210|201||120",17],["21|200|1|120",17],["212|200||101",17],["210|210||102",17],["210|201||102",17],["21|200|1|102",17],["210|2|021|10",17],["21|2|020|101",17],["210|221||010",17],["121|202||100",17],["120|20|2|110",17],["120|20|012|1",17],["12|202|010|1",17],["120|201||120",17],["120|201||102",17],["12|201|2|100",17],["120|212||100",17],["120|210||102",17],["12|210|2|100",17],["121|0|022|10",17],["121||020|102",17],["102|0|02|112",17],["101||020|122",17],["102|210|02|1",17],["10|212|020|1",17],["102||021|102",17],["102||021|120",17],["10|0|021|122",17],["102||010|122",17],["102||012|120",17],["10|0|012|122",17],["101|200|2|12",17],["101|202||120",17],["112|0|022|10",17],["112||020|102",17],["120|200||121",17],["102|200||121",17],["10|2|020|121",17],["100||022|121",17],["110|200|2|12",17],["110|202||120",17],["100|201||122",17],["102|201|0|12",17],["|201|002|121",17],["|202|001|121",17],["10|202|0|121",17],["12|202|0|101",17],["122|200||101",17],["120||022|101",17],["102||022|101",17],["|221|020|101",17],["122||021|100",17],["120|2|021|10",17],["|220|021|101",17],["12|2|020|101",17],["21|201|021|0",17],["21|20|021|01",17],["2|201|02|101",17],["|201|021|102",17],["|202|021|101",17],["0|20|021|121",17],["|201|021|120",17],["|201|020|121",17],["0|212|012|10",17],["|212|010|102",17],["|210|012|102",17],["1|202|01|102",17],["|202|012|101",17],["|201|012|102",17],["12|02|012|10",17],["12|0|012|102",17],["012|1|102|02",17],["01|12|102|02",17],["012|210|120|",17],["010|212|120|",17],["010|210|12|2",17],["021|210|120|",17],["020|210|121|",17],["020|21|120|1",17],["|202|102|101",17],["020||120|121",17],["021|212||001",17],["020|212|1|01",17],["020|212|110|",17],["020|210|112|",17],["02|211|2|001",17],["02|210|1|012",17],["022|210||011",17],["020|211||012",17],["020||122|011",17],["020|2|121|01",17],["012||121|002",17],["01|1|122|002",17],["010|221|120|",17],["010|2|121|02",17],["010|220|121|",17],["01|2|120|021",17],["011||120|022",17],["010|211||022",17],["010|212|1|02",17],["010||122|021",17],["002|1|12|012",17],["012||121|020",17],["01|1|122|020",17],["011|201|2|02",17],["011|202||021",17],["012|201||021",17],["001|21|2|021",17],["011|210|2|02",17],["012|210||021",17],["021|210||021",17],["0|212|101|02",17],["0|21|102|021",17],["011|212||020",17],["021|212||010",17],["02|211|2|010",17],["022|1|102|01",17],["022||101|012",17],["021||102|012",17],["022|1|120|01",17],["021||120|012",17],["012||120|012",17],["0|202|121|01",17],["0|201|12|012",17],["022||121|010",17],["10|210|20|12",17],["10|210|2|120",17],["20|210|1|120",17],["20|21|10|120",17],["212|012|001|",17],["101|012|022|",17],["102|012|021|",17],["102|01|022|1",17],["121|010|022|",17],["120|012|012|",17],["120|012|021|",17],["120|01|022|1",17],["121|01|0|202",17],["12|012|0|201",17],["12|012|002|1",17],["12|01|002|12",17],["212|010|01|2",17],["21|010|012|2",17],["2|010|02|211",17],["|010|021|212",17],["21|02|001|21",17],["2|021|001|21",17],["2|001|02|211",17],["|001|021|212",17],["120||010|221",17],["120|021|01|2",17],["120|022|011|",17],["121||010|220",17],["121|02|010|2",17],["121|002|012|",17],["122|002|01|1",17],["122|012|010|",17],["122|021|010|",17],["|022|010|211",17],["1|02|010|212",17],["121|01|020|2",17],["122|011|020|",17],["|012|020|211",17],["|021|020|211",17],["110||020|212",17],["|011|022|210",17],["1|012|02|210",17],["112||020|210",17],["1|01|020|212",17],["121|020|012|",17],["122|020|01|1",17],["1|020|021|12",17],["1|020|02|121",17],["102|021|0|21",17],["101|02|0|212",17],["|020|011|212",17],["2|02|011|210",17],["|021|012|210",17],["|021|021|210",17],["2|02|011|201",17],["|021|011|202",17],["|021|012|201",17],["|021|002|121",17],["101|212||200",17],["10|210|1|220",17],["101|21|020|2",17],["10|210|021|2",17],["102|210||210",17],["102|210||201",17],["102|21|1|200",17],["121|210||200",17],["120|210||201",17],["120|21|1|200",17],["0|212|011|20",17],["|212|010|201",17],["0|201|01|221",17],["120|201|01|2",17],["121|20|010|2",17],["|202|010|211",17],["0|20|012|211",17],["|201|012|210",17],["|201|012|201",17],["0|20|021|211",17],["|201|021|210",17],["|201|020|211",17],["100|202|1|21",17],["101|202||210",17],["0|221|011|20",17],["|221|010|201",17],["102|200||211",17],["102|201|0|21",17],["102||001|212",17],["101||002|212",17],["100|220|1|21",17],["101|220||210",17],["101|20|0|212",17],["100|210||212",17],["100|201||212",17],["|200|011|212",17],["1|20|010|212",17],["101|21|0|202",17],["100|211||202",17],["|210|011|202",17],["|201|011|202",17],["112||010|202",17],["|211|012|200",17],["1|210|012|20",17],["110||012|202",17],["1|21|010|202",17],["102|02|012|1",17],["102|02|01|12",17],["102|1|01|202",17],["102||012|201",17],["101||012|202",17],["102||010|212",17],["102||012|210",17],["10|0|012|212",17],["120|20|10|21",17],["120|20|1|210",17],["120|1|020|21",17],["120||021|210",17],["121||020|210",17],["120||012|210",17],["120||010|212",17],["12|2|010|210",17],["210||010|212",17],["201|101||202",17],["01|21|021|20",17],["0|21|021|201",17],["21|01|02|201",17],["2|01|021|201",17],["102|202|110|",17],["102|010|122|",17],["102|012|120|",17],["10|012|122|0",17],["101|020|122|",17],["102|021|102|",17],["102|021|120|",17],["10|021|122|0",17],["102|02|1|210",17],["10|020|1|212",17],["102|02|112|0",17],["10|02|112|02",17],["101|202|10|2",17],["101|20|102|2",17],["101|2|12|200",17],["101||120|202",17],["120|2|110|20",17],["12|20|110|20",17],["110|2|12|200",17],["110||120|202",17],["102|022|101|",17],["120|022|101|",17],["12|0|101|202",17],["122||101|200",17],["112|020|102|",17],["112|022|10|0",17],["|021|101|220",17],["120|021|10|2",17],["122|021|100|",17],["|020|101|221",17],["12|020|101|2",17],["10|020|121|2",17],["100|022|121|",17],["102||121|200",17],["120||121|200",17],["|001|121|202",17],["100||122|201",17],["102|0|12|201",17],["|002|121|201",17],["10|0|121|202",17],["121|020|102|",17],["121|022|10|0",17],["121|0|120|02",17],["121|0|12|020",17],["121||100|202",17],["120|012|1|20",17],["12|010|1|202",17],["120||120|201",17],["120||102|201",17],["12|2|100|201",17],["120||100|212",17],["120||102|210",17],["12|2|100|210",17],["120||112|020",17],["202|010||211",17],["201|01|0|221",17],["201|01|120|2",17],["20|010|121|2",17],["201|012||201",17],["201|012||210",17],["20|012|0|211",17],["201|020||211",17],["201|021||210",17],["20|021|0|211",17],["202|1|100|21",17],["202||101|210",17],["210|1|10|220",17],["212||101|200",17],["210|021|10|2",17],["21|020|101|2",17],["210||102|210",17],["210||102|201",17],["21|1|102|200",17],["210||121|200",17],["210||120|201",17],["21|1|120|200",17],["212|011|0|20",17],["212|010||201",17],["220|1|100|21",17],["220||101|210",17],["201|011||202",17],["210|011||202",17],["21|0|101|202",17],["211||100|202",17],["221|011|0|20",17],["221|010||201",17],["211|012||200",17],["210|012|1|20",17],["|012|110|202",17],["|010|112|202",17],["21|010|1|202",17],["20|010|1|212",17],["200|011||212",17],["201||100|212",17],["210||100|212",17],["|002|101|212",17],["200||102|211",17],["201|0|102|21",17],["|001|102|212",17],["20|0|101|212",17],["12|012|102|0",17],["12|012|10|02",17],["0|012|10|212",17],["|012|102|210",17],["|010|102|212",17],["1|01|102|202",17],["|012|102|201",17],["|012|101|202",17],["21|021|01|20",17],["21|021|0|201",17],["0|021|121|20",17],["|021|120|201",17],["|020|121|201",17],["2|02|101|201",17],["|021|101|202",17],["|021|102|201",17],["|201|101|202",17],["010|210||212",17],["20|10|120|21",17],["20|1|120|210",17],["10|20|12|210",17],["10|2|120|210",17],["120|020|112|",18],["121|202|100|",18],["120|201|102|",18],["12|201|100|2",18],["120|20|110|2",18],["121|020|12|0",18],["121|02|120|0",18],["121|0|10|022",18],["121||102|020",18],["102|0|112|02",18],["101|202|120|",18],["101|200|12|2",18],["101|2|102|20",18],["101|2|10|202",18],["101||122|020",18],["102||120|021",18],["10|0|122|021",18],["102||110|202",18],["112||120|020",18],["120|020|121|",18],["120|0|121|02",18],["12|0|121|020",18],["102|0|121|02",18],["10|02|121|02",18],["10|210|120|2",18],["10|210|12|20",18],["10|201|120|2",18],["10|201|12|20",18],["|202|121|010",18],["|201|120|012",18],["110|202|102|",18],["120|20|101|2",18],["12|20|101|20",18],["102||101|202",18],["102|20|101|2",18],["10|202|101|2",18],["12|02|10|012",18],["12|0|102|012",18],["12|02|10|021",18],["12|0|102|021",18],["|210|102|021",18],["|212|101|020",18],["121|202|010|",18],["120|201|012|",18],["120|12|01|02",18],["120|1|012|02",18],["102|12|01|02",18],["102|1|012|02",18],["2|21|010|021",18],["101|212|020|",18],["102|210|021|",18],["21|210|02|01",18],["2|210|021|01",18],["21|201|02|01",18],["2|201|021|01",18],["12|1|020|012",18],["2|21|001|021",18],["12|1|002|012",18],["120|1|022|01",18],["120||021|012",18],["121||022|010",18],["2|211|02|010",18],["|212|021|010",18],["2|210|011|02",18],["|210|012|021",18],["|212|011|020",18],["122|1|01|020",18],["121||012|020",18],["101|020||212",18],["102|021||210",18],["102|10|20|21",18],["102|1|20|210",18],["120|10|20|21",18],["120|1|20|210",18],["0|01|201|212",18],["121|010||202",18],["120|012||201",18],["01|012|21|20",18],["0|012|21|201",18],["01|021|21|20",18],["0|021|21|201",18],["10|1|210|202",18],["10|1|210|220",18],["101||212|200",18],["102|1|21|200",18],["102||210|201",18],["0|011|212|20",18],["|010|212|201",18],["0|01|201|221",18],["|010|202|211",18],["0|012|20|211",18],["|012|201|210",18],["100|1|202|21",18],["101||202|210",18],["212|210|01|0",18],["212|21|010|0",18],["212|201||010",18],["212|20|0|011",18],["210|221|010|",18],["210|220|10|1",18],["212|200|101|",18],["210|201|102|",18],["21|200|102|1",18],["201|221|0|01",18],["202|210|101|",18],["202|21|100|1",18],["202|201|1|10",18],["202|20|1|101",18],["202|211||010",18],["201|210||012",18],["20|211|0|012",18],["201|220||101",18],["221|210||010",18],["210|212|010|",18],["210|212|0|01",18],["21|212|0|010",18],["201|212|0|01",18],["20|212|01|01",18],["20|210|120|1",18],["20|21|120|10",18],["20|210|102|1",18],["20|21|102|10",18],["220|201|101|",18],["210|202|10|1",18],["21|202|10|10",18],["201|202||101",18],["201|202|10|1",18],["20|202|101|1",18],["21|201|0|021",18],["21|20|01|021",18],["21|201|0|012",18],["21|20|01|012",18],["212|020|101|",18],["210|021|102|",18],["210|021|2|01",18],["210|02|21|01",18],["201|021|2|01",18],["201|02|21|01",18],["1|020|12|012",18],["201|012|120|",18],["202|010|121|",18],["12|01|120|02",18],["1|012|120|02",18],["12|01|102|02",18],["1|012|102|02",18],["21|010|2|021",18],["1|002|12|012",18],["210|011|2|02",18],["210|012||021",18],["21|001|2|021",18],["212|011||020",18],["1|01|122|020",18],["|012|121|020",18],["212|021||010",18],["211|02|2|010",18],["1|022|120|01",18],["|021|120|012",18],["|022|121|010",18],["210|10|20|12",18],["210|10|2|120",18],["201|10|20|12",18],["201|10|2|120",18],["202||010|121",18],["201||012|120",18],["0|102|02|121",18],["202|121||100",18],["20|120|2|110",18],["201|120||102",18],["201|12|2|100",18],["0|121|022|10",18],["|121|020|102",18],["0|102|02|112",18],["|101|020|122",18],["0|10|021|122",18],["|102|021|120",18],["200|101|2|12",18],["202|101||120",18],["20|120|2|101",18],["212||020|101",18],["210||021|102",18],["02|12|021|10",18],["0|12|021|102",18],["02|12|012|10",18],["0|12|012|102",18],["|002|021|121",18],["201|01|021|2",18],["201|01|02|21",18],["210|01|021|2",18],["210|01|02|21",18],["121|021|020|",18],["1|021|020|12",18],["1|02|020|121",18],["12|01|020|12",18],["1|012|020|12",18],["121|021|002|",18],["212|020|011|",18],["210|021|012|",18],["210|02|011|2",18],["21|021|001|2",18],["121|020|02|1",18],["12|020|021|1",18],["1|020|01|122",18],["|020|012|121",18],["1|012|002|12",18],["212|010|021|",18],["211|010|02|2",18],["2|010|012|21",18],["2|010|01|212",18],["|010|022|121",18],["1|01|022|120",18],["|012|021|120",18],["|012|001|212",18],["212|001|012|",18],["21|021|010|2",18],["21|02|010|21",18],["212|01|010|2",18],["21|012|010|2",18],["|012|010|212",18],["12|02|01|120",18],["1|02|012|120",18],["12|02|01|102",18],["1|02|012|102",18],["201|20|12|10",18],["201|2|120|10",18],["210|20|12|10",18],["210|2|120|10",18],["0|02|121|102",18],["02|021|10|12",18],["0|021|102|12",18],["02|012|10|12",18],["0|012|102|12",18],["20|2|101|120",18],["0|02|112|102",18],["20|2|110|120",18],["201|2|100|12",18],["201||102|120",18],["202||100|121",18],["0|022|10|121",18],["|020|102|121",18],["0|021|122|10",18],["|021|120|102",18],["|020|122|101",18],["200|2|12|101",18],["202||120|101",18],["220|210|1|10",18],["210|202||101",18],["21|202|1|100",18],["221|201|01|0",18],["210|201|012|",18],["211|20|012|0",18],["211|202|010|",18],["201|212|010|",18],["20|212|011|0",18],["201|210||102",18],["200|21|1|102",18],["200|212||101",18],["202|201|101|",18],["202|210|1|10",18],["202|21|10|10",18],["201|21|021|0",18],["20|21|021|01",18],["201|21|012|0",18],["20|21|012|01",18],["212|201|01|0",18],["212|20|01|01",18],["212|210||010",18],["210|20|1|120",18],["21|20|10|120",18],["210|20|1|102",18],["21|20|10|102",18],["120|201|2|10",18],["12|201|20|10",18],["120|210|2|10",18],["12|210|20|10",18],["121|0|02|102",18],["102|0|021|12",18],["10|02|021|12",18],["102|0|012|12",18],["10|02|012|12",18],["101|20|2|120",18],["112|0|02|102",18],["102||020|121",18],["10|0|022|121",18],["110|20|2|120",18],["100|201|2|12",18],["102|201||120",18],["100|202||121",18],["120|202||101",18],["12|200|2|101",18],["122|0|021|10",18],["120||021|102",18],["122||020|101",18],["020|212||011",18],["021|21|2|001",18],["021|210||012",18],["02|210|2|011",18],["020|1|122|01",18],["020||121|012",18],["012|1|12|002",18],["010||121|022",18],["012||120|021",18],["01|1|120|022",18],["010|211|2|02",18],["010|212||021",18],["012|1|12|020",18],["01|201|21|02",18],["01|201|2|021",18],["01|210|21|02",18],["01|210|2|021",18],["021|21|2|010",18],["02|12|102|01",18],["02|1|102|012",18],["02|12|120|01",18],["02|1|120|012",18],["102|012|02|1",18],["102|01|02|12",18],["120|012|02|1",18],["120|01|02|12",18],["212|010|012|",18],["21|010|02|21",18],["2|010|021|21",18],["2|001|021|21",18],["120|021|012|",18],["120|022|01|1",18],["121|022|010|",18],["12|002|012|1",18],["2|02|010|211",18],["|021|010|212",18],["121|012|020|",18],["122|01|020|1",18],["2|011|02|210",18],["|012|021|210",18],["|011|020|212",18],["12|020|012|1",18],["12|020|01|12",18],["|020|021|121",18],["21|02|01|210",18],["2|021|01|210",18],["21|02|01|201",18],["2|021|01|201",18],["102|210|1|20",18],["102|21|10|20",18],["120|210|1|20",18],["120|21|10|20",18],["0|212|01|201",18],["01|20|012|21",18],["0|201|012|21",18],["01|20|021|21",18],["0|201|021|21",18],["10|202|1|210",18],["0|221|01|201",18],["102|200|1|21",18],["102|201||210",18],["10|220|1|210",18],["101|200||212",18],["0|20|011|212",18],["|201|010|212",18],["101|210||202",18],["100|21|1|202",18],["0|211|012|20",18],["|210|012|201",18],["|211|010|202",18],["102|012|12|0",18],["10|012|12|02",18],["102|021|12|0",18],["10|021|12|02",18],["101|202|102|",18],["101|20|12|20",18],["101|2|120|20",18],["110|2|120|20",18],["120||101|202",18],["12|2|101|200",18],["112|02|102|0",18],["120|021|102|",18],["122|021|10|0",18],["122|020|101|",18],["102|020|121|",18],["10|022|121|0",18],["100|2|12|201",18],["102||120|201",18],["100||121|202",18],["121|02|102|0",18],["121|02|10|02",18],["121||120|020",18],["120|2|10|201",18],["12|20|10|201",18],["120|2|10|210",18],["12|20|10|210",18],["201|012|0|21",18],["20|012|01|21",18],["201|021|0|21",18],["20|021|01|21",18],["202|1|10|210",18],["210|1|102|20",18],["21|10|102|20",18],["210|1|120|20",18],["21|10|120|20",18],["212|01|0|201",18],["220|1|10|210",18],["210||101|202",18],["21|1|100|202",18],["221|01|0|201",18],["211|012|0|20",18],["210|012||201",18],["211|010||202",18],["201|010||212",18],["20|011|0|212",18],["200|1|102|21",18],["201||102|210",18],["200||101|212",18],["120|201|10|2",19],["12|201|10|20",19],["121|020|120|",19],["121|0|102|02",19],["101|20|120|2",19],["101||102|202",19],["102|0|12|021",19],["10|02|12|021",19],["120||121|020",19],["102|202|101|",19],["120|12|02|01",19],["120|1|02|012",19],["2|21|021|010",19],["21|210|01|02",19],["2|210|01|021",19],["12|1|012|020",19],["102|10|21|20",19],["102|1|210|20",19],["0|01|212|201",19],["01|012|20|21",19],["0|012|201|21",19],["10|1|202|210",19],["212|210|010|",19],["212|201|0|01",19],["210|20|102|1",19],["21|20|102|10",19],["202|210|10|1",19],["202|201||101",19],["201|21|0|012",19],["20|21|01|012",19],["210|212||010",19],["201|202|101|",19],["210|01|21|02",19],["210|01|2|021",19],["1|012|12|020",19],["21|021|2|010",19],["12|02|120|01",19],["1|02|120|012",19],["201|120|2|10",19],["201|12|20|10",19],["0|121|02|102",19],["02|10|021|12",19],["0|102|021|12",19],["20|101|2|120",19],["|021|020|121",19],["210|021|01|2",19],["210|02|01|21",19],["121|020|021|",19],["1|020|012|12",19],["21|010|021|2",19],["|010|012|212",19],["12|01|02|120",19],["1|012|02|120",19],["212|012|010|",19],["201|20|10|12",19],["201|2|10|120",19],["0|02|102|121",19],["02|021|12|10",19],["0|021|12|102",19],["20|2|120|101",19],["210|202|1|10",19],["21|201|012|0",19],["21|20|012|01",19],["201|212|01|0",19],["20|210|1|102",19],["20|21|10|102",19],["102|0|02|121",19],["10|201|20|12",19],["10|201|2|120",19],["120|20|2|101",19],["12|02|021|10",19],["12|0|021|102",19],["021|210|2|01",19],["02|210|21|01",19],["020|1|12|012",19],["012|1|120|02",19],["01|12|120|02",19],["010|21|2|021",19],["120|02|012|1",19],["120|02|01|12",19],["2|021|010|21",19],["12|012|020|1",19],["21|01|02|210",19],["2|01|021|210",19],["102|20|10|21",19],["102|20|1|210",19],["0|201|01|212",19],["10|210|1|202",19],["01|21|012|20",19],["0|21|012|201",19],["120|2|101|20",19],["12|021|102|0",19],["12|021|10|02",19],["102|02|121|0",19],["10|20|12|201",19],["10|2|120|201",19],["210|1|10|202",19],["21|012|01|20",19],["21|012|0|201",19],["201|01|0|212",19],["20|10|102|21",19],["20|1|102|210",19]]};
function generateTrialSortPuzzle(mode,date){const items=sortTrialBoards[mode],n=items.length,day=date===null?null:Math.floor(Date.parse(date+'T00:00:00Z')/86400000),index=day===null?Math.floor(Math.random()*n):((day+7*Math.floor(day/n))%n+n)%n,[key,limit]=items[index];return {tubes:key.split('|').map(x=>[...x].map(Number)),limit};}

const gardenLevels={"easy":[1,3,7,15,17,51,273,4369,16,48,112,240,514,1360,4113,8738,256,768,1792,3840,4097,12291,8706,17476,4096,12288,28672,61440,16388,36873,17472,34952],"normal":[23,55,275,279,307,311,319,375,383,823,887,4407,4919,27,59,277,283,341,371,415,443,447,827,955,4439,4923,29,87,281,285,409,435,501,477,479,883,1399,4467,4979,39,93,305,369,563,567,575,631,503,947,1501,4507,5043,43,103,337,433,614,627,687,699,507,1367,1655,4531,5463,46,110,401,465,682,691,758,750,509,1373,1774,4565,5469,71,115,547,551,787,791,799,1143,639,1397,1847,4887,5493,77,117,550,555,803,881,895,1245,703,1493,1879,4977,5589,78,118,554,558,817,1111,1009,1262,751,1639,1895,5041,5939,113,155,562,626,818,1141,1015,1815,759,1646,1907,5399,5973,114,157,610,690,1109,1237,1119,1831,763,1654,1909,5489,6555,116,171,674,738,1126,1303,1231,1863,766,1766,1910,5585,6557,139,174,785,1095,1228,1393,1270,1905,1151,1843,2491,5907,6585,141,179,802,1101,1301,1575,1311,1906,1247,1877,2525,5937,6617,142,185,1093,1102,1349,1650,1407,1908,1263,1894,2747,5969,6963,177,186,1094,1140,1361,1811,1521,2235,1271,2459,2798,6003,7065,178,205,1100,1236,1364,1841,1527,2269,1277,2461,2875,6427,7509,184,206,1108,1252,1574,1873,1583,2286,1278,2489,2971,6577,7577,209,213,1124,1809,1606,2203,1663,2843,1823,2521,2987,6609,9015,212,217,1220,1826,1634,2233,1778,2859,1839,2731,2995,6931,9019,216,220,1297,1860,1636,2265,1783,2955,1871,2734,3001,6961,9075,226,230,1348,2187,2201,2331,1855,2993,2033,2746,3002,7057,9139,228,234,1570,2189,2218,2481,1903,2994,2034,2794,3293,7091,9831,232,236,1604,2190,2252,2603,2037,3000,2036,2867,3310,7445,9838,263,775,2185,2232,2329,2738,2207,3357,2239,2969,3421,7505,9846,267,779,2186,2264,2441,2835,2255,3405,2271,2986,3485,7569,9958,269,880,2188,2280,2449,2865,2298,3469,2287,3277,3533,7637,10035,368,944,2200,2833,2456,2961,2335,3537,2299,3278,3541,8759,10086,432,1287,2216,2850,2602,3149,2495,3540,2301,3292,3545,8807,10923,464,1293,2248,2952,2698,3284,2545,3544,2302,3308,3548,8819,10926,519,1392,2321,3345,2722,3349,2555,3630,2847,3413,3694,8875,10938,523,1488,2440,3396,2728,3409,2607,3662,2863,3481,3758,8883,10986,526,1543,2594,3464,3148,3473,2751,3726,2959,3532,3790,8934,11059,624,1550,2696,3618,3212,3622,2802,3810,3057,3686,3814,8999,11178,688,1648,3140,3652,3268,3682,2811,3812,3058,3754,3818,9074,11878,736,1760,3208,3720,3272,3746,2879,3816,3064,3788,3820,9138,11946,1031,1795,4115,4119,4147,4151,2991,4215,3359,4927,4415,9767,12599,1037,1797,4117,4123,4181,4211,3065,4283,3407,5107,4447,9842,12603,1038,1798,4121,4125,4249,4275,3151,4317,3471,5471,4511,9954,12659,1136,1840,4145,4209,4867,4871,3295,4479,3569,5621,4595,10019,12723,1232,1872,4177,4273,4912,5040,3316,4543,3572,6559,4597,10034,12855,1248,1888,4241,4305,5381,5383,3325,4575,3576,6649,4601,10082,12859,1793,2315,4355,4359,5456,5584,3423,4599,3631,7987,4895,10099,12915,1794,2317,4357,4363,6409,5891,3535,4603,3663,8021,5105,10795,12979,1796,2480,4361,4365,6544,5968,3577,4605,3727,8089,5407,10930,13079,1808,2512,4400,4464,8243,6411,3695,5895,3826,9023,5617,10978,13083,1824,2571,4432,4528,8294,6608,3791,5919,3828,9203,6431,11043,13095,1856,2574,4496,4560,8362,6915,3834,6000,3832,9839,6641,11058,13099,2059,2736,4865,5889,8963,7056,3859,6129,3863,9974,7955,11170,13169,2061,2784,4880,5904,9008,7429,3865,6923,3867,10927,7957,11187,13170,2062,2819,5377,6015,9734,7568,3878,6943,3869,11002,7961,11814,13233,2224,2825,5392,6135,9824,7991,3889,7088,3879,12083,7985,11874,13234,2256,2826,6401,6913,10762,8051,3895,7153,3883,12134,8017,11938,14099,2272,2864,6416,6928,10912,8115,3909,7437,3886,12202,8081,12006,14115,2817,2960,8227,7103,12307,8247,3916,7455,3911,12343,8767,12567,14129,2818,2976,8230,7163,12323,8307,3924,7632,3917,12347,8815,12657,14130,2824,3085,8234,7425,12337,8371,3933,7665,3918,12403,8879,12721,15123,2832,3086,8242,7440,12338,8967,3940,7959,3953,12467,8947,12839,15139,2848,3280,8290,7647,12547,9136,3950,7963,3954,12607,8950,12914,15153,2944,3296,8354,7677,12592,9735,3957,7965,3956,12787,8954,12978,15154,3329,3333,8707,8055,12803,9952,3977,8049,3979,12863,9007,14097,17751,3332,3337,8710,8123,12848,9987,3980,8113,3981,13043,9202,14114,17757,3336,3340,8714,8157,13057,10080,3992,8145,3982,13063,9775,14193,17781,3344,3408,8752,8231,13058,10763,3997,8311,4017,13067,9970,15121,17877,3392,3472,8800,8235,13072,10976,4008,8379,4018,13087,10799,15138,18023,3456,3520,8864,8238,13088,11011,4014,8430,4024,13103,10994,15281,18030,3586,3590,8962,8306,13183,11168,4025,8831,4049,13168,12067,17495,18038,3588,3594,8992,8370,13247,11782,4036,8895,4052,13232,12070,17511,18150,3592,3596,9730,8418,13303,11936,4045,8943,4056,13297,12074,17525,18261,3616,3680,9760,8711,13307,12087,4053,8951,4066,13298,12082,17613,18278,3648,3744,10754,8715,14143,12147,4060,8955,4068,14083,12130,17621,19661,3712,3776,10784,8718,14323,12211,4074,8958,4072,14128,12194,17638,19662,4103,5119,12305,8816,15167,12311,4159,9991,4223,15107,12407,17735,19676,4107,5631,12322,8880,15347,12401,4255,10031,4287,15152,12475,17780,19692,4109,6655,12545,8928,16183,12551,4341,10096,4319,16147,12575,17876,19797,4208,7999,12560,9986,16187,12720,4879,10226,4343,16163,12785,17991,19916,4272,8031,12802,10016,16243,12807,5391,11019,4347,16177,12847,18036,20070,4304,8095,12832,10111,16307,12976,6415,11055,4349,16178,13042,18148,20172,5888,8179,14207,10231,16469,14081,7939,11184,5903,17759,14087,18245,20823,6143,8181,14327,11010,16486,14112,7945,11250,6128,17909,14192,18260,20829,6912,8185,15295,11040,16588,15105,8016,11790,6927,18031,15115,18276,20853,7167,9215,15355,11199,17669,15136,8255,11823,7152,18166,15280,18293,20949,7424,9983,16247,11259,17744,16151,8367,12000,7439,19663,16145,19533,21591,7679,11007,16315,11778,17926,16241,8438,12018,7664,19708,16162,19668,21597,8063,12095,16453,11808,18016,16471,8975,12071,7943,20309,17503,19684,21621,8127,12143,16454,12015,19468,16501,9743,12075,7947,20326,17519,19781,21717,8159,12207,16460,12030,19648,16597,10767,12078,7949,20428,17615,19796,21783,8183,12275,16468,12151,20501,17671,12035,12146,8048,20567,17653,19908,21789,8187,12278,16484,12219,20549,17872,12042,12210,8112,20573,17654,19925,21831,8189,12282,16580,12270,20561,17927,12128,12258,8144,20597,17660,20038,21837,8199,12295,17413,16455,20564,18144,12319,16503,8319,20693,17743,20068,21873,8203,12299,17414,16461,20741,18181,12415,16605,8383,20831,17908,20164,21876,8206,12400,17420,16462,20816,18272,12529,16622,8431,20981,17999,20198,21969,8304,12464,17488,16500,21509,19469,12535,17535,8439,21599,18164,20759,21972,8368,12799,17504,16596,21584,19680,12559,17631,8443,21749,19535,20849,22293,8416,13055,17600,16612,21761,19717,12815,17647,8446,21767,19700,20945,22341,9984,14080,17668,17415,21764,19904,14095,17655,9999,21773,20293,21575,22353,10239,15104,17728,17421,21776,19974,15119,17661,10224,21791,20294,21620,22356,11008,16159,17924,17422,21824,20160,16129,17662,11023,21839,20300,21716,23829,11263,16175,17984,17520,21887,20311,16135,18183,11248,21872,20308,22289,23877,11776,16369,19460,17616,21983,20341,16144,18255,11791,21968,20324,22340,23889,12031,16370,19520,17632,22007,20437,16240,18288,12016,22001,20420,22385,23892,12159,17919,20497,18180,22013,20503,16479,18420,12039,22004,20599,23825,25191,12223,18175,20548,18240,22367,20593,16591,19725,12043,22277,20701,23876,25198,12271,19711,20737,18303,22517,20743,16630,19791,12046,22352,20767,24017,25206,12279,20319,20752,18423,23903,20944,17679,19920,12144,23813,20977,25127,25318,12283,20335,21508,19716,24053,21511,17935,19956,12208,23888,21583,25202,25703,12286,20431,21568,19776,24407,21712,19471,19982,12256,24341,21748,25314,25710,16391,20469,22399,19935,24413,22273,20229,20047,16511,24389,22279,25671,25718,16397,20470,22519,19965,24437,22336,20236,20192,16607,24401,22384,25716,25830,16398,20476,24031,19972,24533,23809,20320,20212,16623,24404,23821,25828,26151,16496,20487,24061,20032,24614,23872,20511,20295,16631,24679,24016,26402,26158,16592,20493,24439,20207,24646,24343,20607,20301,16637,24686,24337,26436,26183,16608,20592,24541,20222,24674,24433,20721,20302,16638,24694,24388,26482,26190,18176,20688,24610,20343,24676,24615,20727,20340,18191,24806,24695,28194,26226,18431,20991,24644,20445,25094,24690,20751,20436,18416,25199,24814,28228,26228,19712,21759,25090,20462,25184,25095,21519,20452,19727,25334,25135,28386,26338,19967,22272,25120,28689,25606,25312,22287,28695,19952,25711,25330,28947,26340,19968,23808,25604,28706,25696,25607,23823,28711,19983,25846,25679,28977,26406,20223,24351,25664,28740,26114,25824,24321,28743,20208,26119,25844,29009,26438,20351,24399,26495,28929,26116,26370,24327,28785,20231,26126,26375,29043,26466,20447,24561,26615,28944,26144,26432,24336,28786,20237,26159,26480,29219,26468,20463,24564,28399,29055,26176,28162,24432,28788,20238,26191,28174,29234,28198,20471,24583,28414,29175,26239,28224,24623,28935,20336,26224,28384,29282,28230,20477,24590,28535,29186,26351,28455,24703,28959,20432,26336,28450,29299,28258,20478,24688,28654,29216,26359,28530,24818,29040,20448,26354,28484,29457,28260,28673,24800,29567,29311,26366,28691,24823,29169,28703,26356,28727,29474,28979,28674,25343,29687,29431,26479,28721,25103,29191,28719,26374,28759,29553,29013,28676,25855,30079,29700,26614,28753,25615,29231,28751,26464,28775,29765,29235,28688,26368,30199,29760,28271,28931,26383,29296,28913,28166,28787,29780,29286,28704,28160,30335,29823,28406,29008,28175,29426,28914,28256,28789,29796,29459,28736,28463,30455,29943,28519,29187,28418,29703,28916,28454,28790,29813,29475,28928,28495,30527,30495,28526,29280,28423,29775,28943,28486,29447,29969,29489,29183,28658,30559,30511,28534,29441,28448,29808,29168,28514,29552,30020,29490,29184,28660,30575,30543,28646,29472,28528,29940,29199,28516,29959,30065,29781,29439,28675,30707,30705,29503,29701,28735,30465,29424,28723,30064,30242,29798,29696,28677,30709,30706,29683,29792,28783,30466,29711,28757,30215,30276,29973,29951,28678,30710,30708,30047,29953,28917,30468,29936,28774,30320,30322,30021,32543,28720,32567,32535,30197,30016,29455,30480,32513,29443,30467,30483,30033,32559,28752,32599,32551,30319,30210,29967,30496,32514,29488,30469,30499,30036,32591,28768,32615,32583,30454,30272,30223,30528,32516,29957,30470,30513,30246,32753,29440,32627,32625,32563,32531,32515,32529,32528,30032,30512,30533,30278,32754,29952,32629,32626,32597,32561,32518,32546,32544,30214,30544,30545,30306,32756,30208,32630,32628,32614,32593,32592,32580,32576,30304,30560,30562,30308,32779,35327,32905,32907,32921,32923,32927,32955,32959,35231,34975,34971,35227,32781,35583,32906,32909,32938,32953,32975,32989,32991,35321,34991,34987,35229,32782,36095,32908,32910,32972,32985,33018,33006,33007,35503,35023,35001,35257,32944,36767,32920,32952,35081,35083,35087,35007,33019,35578,35065,35021,35289,32976,36783,32936,32984,35216,35280,35343,35039,33021,36047,35066,35033,35499,32992,36815,32968,33000,35338,35339,35855,35055,33022,36092,35068,35050,35502,35584,36857,34825,34827,35488,35552,36617,35067,35599,36761,35215,35211,35514,35839,36858,34826,34829,35852,35593,36620,35069,35824,36778,35320,35256,35562,36096,36860,34828,34830,36032,35744,36768,35070,36111,36812,35471,35288,35737,36351,36875,34960,34992,36889,35853,36895,35595,36336,37019,35576,35467,35754,36352,36877,34976,35024,37001,36064,37055,35727,36367,37021,35983,35512,36045,36607,37040,35008,35040,37009,36105,37105,35760,36592,37049,36088,35560,36046,36799,37072,35080,35592,37016,36288,37115,35832,36619,37081,36745,35721,36060,36831,37375,35200,35712,37129,36362,37135,36109,36621,37279,36746,35736,36076,36847,39167,35336,35775,37264,36544,38927,36239,36622,37369,36748,35752,36249,36859,39680,35456,35835,38921,36763,39695,36304,36784,39071,36760,35769,36300,36861,40192,35848,36104,39056,36793,40207,36344,36816,39161,36776,35981,36522,36862,40735,35968,36224,39169,36825,40705,36366,36832,39179,36808,36056,36556,45057,40847,36881,36319,39176,36891,40715,36495,45087,39181,37051,36072,37275,45058,40945,37000,36349,39184,37041,40720,36576,45103,39199,37085,36233,37277,45064,40952,37121,36360,39296,37131,40880,36600,45199,39311,37151,36248,37305,45072,40971,37136,36480,39359,37328,41007,36747,45297,39344,37361,36296,37337,45088,40974,38920,36591,39391,38923,41151,36749,45298,39376,39055,36313,39067,45184,41136,39040,36606,39419,39120,41202,36750,45304,39409,39160,36490,39069,45312,41184,39871,36795,39421,39681,41211,36792,45327,39416,39691,36520,39097,45567,41727,39931,36829,39839,39808,41487,36824,45552,39689,39856,36552,39129,45568,43263,40415,36846,39929,40193,43023,36840,45583,39824,40205,36586,39195,45823,43776,40445,45073,40351,40320,43791,45083,45808,40201,40400,37147,39197,47104,44544,40891,45090,40441,40731,44559,45099,47119,40336,40721,37297,39307,47359,44847,40925,45192,40859,40881,44802,45195,47344,40729,40840,37329,39309,48927,44943,40994,45313,40861,41003,44811,45233,48897,40841,41147,39051,39345,48943,45042,41096,45328,40889,41138,44832,45234,48898,40849,41198,39096,39352,49039,45048,41474,45503,40921,41483,44976,45240,48904,40856,41519,39128,39377,49137,45059,41504,45563,41002,41696,45119,45323,48912,41131,41714,39697,39384,49138,45065,43016,45570,41098,43019,45231,45343,48928,41134,43151,39816,39705,49144,45066,43136,45600,41122,43232,45305,45488,49024,41146,43256,39857,39817,53249,45104,43967,45759,41128,43778,45839,45553,53279,41194,43787,40209,39825,53252,45200,44027,45819,41482,43904,47375,45579,53327,41647,43952,40328,39832,53256,45216,44783,47112,41632,44546,47631,45615,53391,41722,44558,40401,40217,53264,45824,44798,47232,43018,44672,48899,45744,53489,43183,44768,41515,40329,53312,47360,44987,47295,43168,44843,48906,45810,53492,43258,44834,41650,40337,53376,47616,45038,47355,43522,44978,49040,47115,53496,43531,44936,41698,40344,53504,49165,46015,47903,43528,45075,49231,47247,53519,43534,45115,43147,41643,53759,49166,46075,47919,43552,45105,49375,47280,53744,43567,45211,43192,41646,54272,49360,47551,48015,43648,45201,49396,47352,54287,43663,45227,43240,41658,54527,49376,47611,48113,43711,45315,49405,47873,54512,43696,45235,43810,41706,55296,50431,47807,48114,43759,45456,50191,47874,55311,43744,45241,43912,43179,55551,51455,47867,48120,43771,45571,51215,47880,55536,43762,45242,43954,43182,57119,52480,47935,48923,43774,45728,52495,47888,57089,43768,45835,44578,43194,57167,52736,48031,48939,43951,45825,52751,47904,57092,43786,46000,44680,43242,57231,53071,48047,49035,44026,45856,52996,48000,57096,43936,47371,44770,43563,57329,53135,48115,49073,44719,47113,53005,48913,57104,44554,47536,45331,43566,57332,53236,48121,49074,44794,47264,53056,48930,57152,44704,47627,45361,43659,57336,53240,48122,49080,44971,47361,53200,49032,57216,44842,47792,45457,43662,57346,53253,48955,53265,44974,47488,53343,53277,57391,44938,47875,45491,43698,57348,53257,49051,53316,44986,47618,53455,53325,57423,44962,47881,45603,43704,57352,53260,49067,53384,45034,47744,53497,53389,57487,44968,47882,45618,43746,57376,53328,49075,53505,45887,48915,54543,53457,57586,45107,47920,45730,43752,57408,53392,49081,53520,46067,48945,55567,53460,57588,45209,48016,45747,43818,57472,53440,49082,53727,47519,49041,56335,53464,57592,45226,48032,45841,43914,57856,54528,49220,53757,47609,49229,57093,53517,57871,45827,49373,45858,43938,58111,55552,49288,54276,47791,49364,57100,53535,58096,45872,49390,46001,43944,58368,56320,50180,54336,47866,50189,57232,53712,58383,47369,50255,47241,44586,58623,57350,50240,54495,48947,50400,57455,53745,58608,47504,50420,47256,44682,59392,57354,51208,54525,49049,51213,57551,54285,59407,47626,51343,47272,44706,59647,57356,51328,55304,49066,51424,57594,54351,59632,47776,51448,47289,44712,61231,57440,52703,55424,49228,52484,58895,54480,61186,49357,52493,47377,45363,61263,57504,52733,55519,49292,52608,59919,54516,61188,49358,52688,47496,45465,61327,57536,52975,55549,49348,52740,60431,55309,61192,49372,52750,47537,45619,61426,58880,52990,56607,49352,52864,61190,55439,61216,49388,52960,47650,45738,61428,59904,53213,56655,50188,53069,61196,55504,61248,50383,53060,47752,45843,61432,60416,53230,56719,50368,53204,61344,55544,61312,50428,53128,47794,45859,61823,61759,54751,56817,51212,53269,61459,56577,61463,51407,53341,47891,45873,61887,61791,54781,56820,51392,53329,61465,56580,61467,51452,53405,47907,45874,61919,61855,55775,56824,52228,53393,61478,56584,61469,52237,53453,47921,47257,61943,61939,55805,57117,52232,53509,61489,56592,61479,52238,53461,48009,47274,61947,61941,56543,57165,52288,53648,61495,56640,61483,52303,53465,48017,47385,61949,61945,56573,57229,52352,54277,61509,56704,61486,52367,53468,48034,47497,62079,62015,56671,57297,52447,54464,61516,57105,61511,52432,54541,50253,47505,62143,62063,56735,57300,52463,54529,61524,57156,61517,52448,54736,50388,47512,62191,62127,56783,57304,52477,54592,61533,57224,61518,52468,55565,50404,47658,62199,62195,56821,57378,52478,55305,61540,57390,61553,52472,55760,51341,47754,62203,62198,56825,57412,52687,55488,61550,57422,61554,52492,56333,51416,47778,62206,62202,56828,57480,52732,55553,61557,57486,61556,52672,56528,51432,47784,62591,62239,57181,57858,52943,55680,61577,57570,61579,52748,56581,52548,50381,62687,62255,57245,57888,52988,56324,61580,57572,61581,52928,56585,52616,50382,62703,62449,57293,58095,53197,56448,61592,57576,61582,53068,56588,52692,50396,62711,62450,57301,58110,53198,57109,61597,57870,61617,53132,56656,52804,50412,62717,62559,57305,58372,53212,57169,61608,57903,61618,53188,56720,52872,51405,62718,62575,57308,58432,53228,57233,61614,58080,61624,53192,56768,52964,51406,63263,62671,59119,58607,54623,57382,61625,58098,61649,53333,57454,53525,51420,63279,62709,59134,58622,54773,57442,61636,58382,61652,53401,57518,53585,51436,63311,62710,60143,59400,55711,57506,61645,58447,61656,53452,57550,53649,52301,63473,62716,60158,59520,55801,57862,61653,58592,61666,54533,57574,53717,52302,63474,62751,60655,59631,56527,58016,61660,58612,61668,54608,57578,54341,52365,63476,62799,60670,59646,56572,58374,61674,59406,61672,55561,57580,54356,52366,63679,62961,61039,60975,57173,58560,61699,59535,61703,55696,58894,54468,52436,63711,62964,61103,61007,57241,58882,61705,59616,61707,56332,59104,54485,52440,63727,63023,61135,61071,57292,58944,61776,59640,61709,56512,59918,54545,52452,63739,63055,61174,61170,58991,59402,61955,60930,61808,57446,60128,54596,52456,63741,63218,61178,61172,59126,59584,61962,60932,61872,57514,60430,54737,52556,63742,63220,61180,61176,60079,59906,62048,60936,61904,57548,60640,55433,52620,64287,63647,61294,61230,60154,60032,62209,60960,61959,58886,60934,55448,52676,64303,63663,61358,61262,60623,60420,62215,60992,61963,58976,60938,55496,52680,64399,63695,61390,61326,60668,60544,62224,61056,61966,59914,60940,55513,52812,64497,63737,61414,61410,61286,61222,62320,61218,62064,60064,61024,55569,52876,64498,63738,61418,61412,61354,61282,62469,61252,62128,60428,61088,55688,52932,64504,63740,61420,61416,61388,61346,62476,61320,62176,60608,61120,55761,52936,64799,63775,62327,61815,62263,61751,62560,61719,62471,61747,61715,56388,53589,64847,63887,62395,61883,62267,61811,62721,61723,62477,61781,61717,56456,53657,64911,63985,62839,61917,62323,61875,62727,61725,62478,61849,61721,56532,54357,65009,63992,62941,62071,62387,62007,62736,61809,62576,62003,61745,56597,54476,65012,64047,63095,62139,62807,62067,62832,61873,62672,62054,61777,56645,54549,65016,64143,63214,62190,62813,62131,62978,61905,62688,62122,61841,56657,54597,65071,64242,63287,62583,62837,62231,62983,61991,63233,62227,61987,56713,54609,65103,64248,63319,62685,62933,62321,63008,61995,63234,62243,61990,56721,54612,65167,64591,63335,62702,63079,62551,63088,61998,63236,62257,61994,56772,55449,65266,64655,63347,63255,63086,62581,63235,62066,63248,62258,62002,57894,55500,65268,64756,63349,63271,63094,62677,63238,62130,63264,62549,62050,57954,55577,65272,64760,63350,63303,63206,62743,63312,62178,63296,62566,62114,58018,55689,65303,65299,63931,63345,63283,62833,63497,62535,63499,62668,62225,58086,55697,65307,65301,63965,63346,63317,63015,63500,62541,63501,62741,62242,58438,55704,65309,65305,64187,63348,63334,63090,63648,62542,63502,62789,62533,58468,56396,65319,65315,64238,63675,63899,63251,63745,62580,63664,62801,62534,58564,56460,65323,65318,64315,63709,63901,63281,63755,62676,63696,62804,62540,58598,56516,65326,65322,64411,63726,63929,63313,63760,62692,63712,63014,62548,58914,56520,65351,65329,64427,64283,63961,63643,63920,63249,64257,63046,62564,58948,57958,65357,65330,64435,64299,64171,63673,64002,63266,64258,63074,62660,59106,58026,65358,65349,64441,64395,64174,63705,64011,63300,64264,63076,62737,59530,58470,65393,65350,64442,64433,64186,63771,64032,63627,64272,63641,62788,59560,58572,65394,65356,64733,64434,64234,63921,64176,63629,64288,63658,63010,59592,58918,65396,65361,64750,64440,64307,64043,64259,63630,64384,63692,63044,59626,58950,65419,65364,64861,64797,64409,64178,64266,63672,64769,63769,63625,59938,58978,65421,65378,64925,64845,64426,64275,64400,63704,64772,63881,63626,60040,58980,65422,65380,64973,64909,64717,64305,64516,63720,64776,63889,63628,60130,59562,65457,65417,64981,64977,64718,64401,64525,64273,64784,63896,63640,60484,59596,65458,65418,64985,64980,64732,64589,64576,64290,64832,64042,63656,60552,59946,65464,65420,64988,64984,64748,64724,64720,64392,64896,64138,63688,60644,60042,65489,65425,65134,65070,64853,64789,64773,64785,65026,64162,63761,60966,60066,65492,65432,65198,65102,64921,64849,64780,64836,65028,64168,63880,60998,60072,65496,65442,65230,65166,64972,64913,64912,64904,65032,64588,64034,61026,60492,65506,65448,65254,65250,65126,65062,65030,65058,65056,64652,64136,61066,60556,65508,65476,65258,65252,65194,65122,65036,65092,65088,64708,64580,61090,60612,65512,65480,65260,65256,65228,65186,65184,65160,65152,64712,64648,61124,60616],"hard":[352,353,358,359,361,367,446,556,557,737,829,1362,1363,1371,1561,1567,1832,1936,1937,1942,1943,1945,2417,2422,2423,2425,2951,2996,2997,3004,3005,4141,4225,4257,4289,4321,4457,4769,4833,5131,5161,5163,5165,5179,5181,5195,5224,5225,5227,5228,5229,5240,5241,5243,5244,5245,5313,5345,5353,5356,5357,5371,5421,5481,5485,5844,5857,6100,6102,6289,6321,6347,6353,6363,6385,6833,6897,7010,7377,7409,7721,7722,7723,7921,7981,8345,8377,8441,8889,8953,9977,10505,11017,11049,11734,12041,12073,12137,1090,1098,2150,2158,4645,2431,5359,1553,4449,5666,4455,1670,1678,5655,5187,1951,5220,2528,6512,9558,5467,7635,6032,11462,4463,7093,7727,11728,6521,6041,6033,11774,8201,8233,8713,8745,11742,8297,8809,12247,27607,11223,11710,9175,11095,11735,5672,27070,10711,5928,10686,7720,11159,8663,14526,10430,9737,9769,14774,12734,12726,9107,11694,11678,10670,11112,9833,10062,10078,12281,11257,11495,12217,9447,11193,10745,10681,9905,12185,11161,23958,21624,19742,10649,11534,14339,14851,14883,14579,14515,14483,20613,20677,20709,26518,21701,21733,22245,1664,5648,11456,6527,23479,4917,14137,4448,11743,8801,11471,9552,6047,9567,15831,5459,9768,9286,9287,25938,9559,15825,9294,25396,11470,23473,21881,24934,23472,15824,9295,27511,28667,27643,28603,27579,26999,27131,27067,26583,28094,25559,27479,19646,17367,26519,31166,27543,25495,14782,27415,23966,25047,18622,21736,16855,28571,27547,26839,14120,18647,14642,19287,26967,18775,20005,27035,19825,27624,24587,24619,26545,25099,17022,25131,24683,25195,15938,26123,26155,27093,23838,23830,26219,19207,16355,16291,15267,16259,15907,15971,24309,23797,24069,27110,23765,23941,22917,9280,23487,26128,21311,27119,21303,27788,15839,30615,30911,30225,24928,13663,29025,28319,13655,32143,25124,29762,27104,30034,26255,29039,27842,29492,26735,26794,26246,26734,26254,29031,30646,32503,31479,31991,30967,30614,31415,30903,32118,32182,32054,30134,32050,30130,31094,32158,31158,31030,32142,29110,31162,31154,31026,29114,29106,31959,30935,28060,32140,28044,19612,30132,30102,29108,23437,30871,29005,29001,30439,29415,29209,29927,29211,28903,29351,28839,18136,29895,28871,27934,30906,26810,28807,21908,26363,25339,24827,25275,24763,24731,28523,28459,27435,28114,28427,27403,26891,48607,34432,39295,35311,33866,36042,33407,34912,34440,34372,34926,38815,36511,34446,33324,35500,33378,39869,35296,38235,34447,35772,36315,37231,34927,36314,34639,38809,35305,36505,35304,32843,32792,32856,32824,32888,33867,33880,33912,33293,33353,33357,33355,33485,33483,33325,33377,33385,33389,33379,33387,33505,33513,33517,33507,33515,33336,33400,33401,33395,33403,33533,35403,34379,35435,34482,34424,36123,34075,33176,33240,33085,33208,33213,33272,34264,34296,36196,33720,33784,34633,34629,34637,34808,36683,39170,39682,40706,39714,40738,40802,37010,37042,37554,37225,37106,37618,38642,63391,44511,48335,44239,38528,44238,40172,52159,46144,48023,48320,46431,51887,46416,39008,51886,47550,48601,48593,38543,46417,39392,48600,39023,48328,40592,40618,39401,40600,39400,48592,37393,36866,37378,36898,37410,38417,38402,38434,37185,37441,37697,37457,45889,45649,37217,34369,37473,37729,36417,37489,34625,38721,45921,41585,45681,36962,37474,37996,51415,38124,48961,46248,38481,46312,44315,38498,45528,37518,40946,40882,37159,39922,45351,39858,40850,39826,48515,39410,39346,38008,41697,40490,39314,43666,48998,48934,48902,47910,47878,47366,40986,41018,41082,37963,41530,41402,41370,63983,63383,62269,62261,44510,62992,52937,63863,59886,57823,59016,62811,62803,59496,52158,61792,60191,61807,57892,46425,59872,52152,58434,48329,60610,44504,43753,46159,44496,52144,59022,46088,49142,49078,48118,48054,46152,49046,48022,45121,37928,45633,46120,56360,54081,46145,59863,38440,46657,51671,46632,43927,45665,56424,49623,54504,47606,47542,40513,52801,51414,51652,53841,46184,53873,45726,47510,54295,45400,45062,45574,48257,45094,55374,45606,46598,46630,50980,45158,45670,38469,43911,43910,46694,46762,49420,50444,50508,49660,50300,50812,43002,41978,42762,38537,41914,42794,42858,64987,64986,64715,64714,63382,63376,63272,64444,64436,64391,62260,63977,63976,62802,63862,63856,61886,63119,61799,61801,61793,61798,62999,63001,62993,62998,62177,61997,61989,61996,61988,61142,59390,58878,58366,57854,60882,58846,57822,60390,60374,60358,60118,60356,60116,59878,60311,59862,59846,60183,59606,59861,59860,59844,59605,59604,58302,57790,51670,60179,56897,57128,60114,59858,59602,55477,57758,58482,58738,59006,58494,58505,57982,58509,57470,58462,57438,56092,57918,57406,43926,57813,54392,57374,54869,53116,53084,52572,53020,52508,51484,46838,45814,45750,46153,45302,45238,45206],"oni":[9158383,32436996,26447905,4320751,32436134,17305941,21262302,31166497,30337956,8908015,17280239,9005022,30338916,32466052,8097124,8121968,28402654,1926077,28379361,31322913,28381377,17699099,6221628,16275984,32459461,15838704,26523681,16237732,12731887,27756015,16100720,1926014,8026640,1925982,32272226,31593697,16221531,17141623,17332909,3284222,15942622,1097584,16221457,17323290,16231140,1103134,4263998,32451161,32451009,26111905,28239681,15391777,16643600,32445360,31687812,16146564,32445170,16662916,30446063,27130657,21621793,17329965,16224401,16274324,17271931,15995804,3063535,32438952,32437929,32437896,30309032,2194366,15299518,1117651,19369025,14186398,25445337,18254915,32437295,25453505,32406027,32405000,23561315,16489732,7859630,26054928,31386253,13790959,16510089,4680638,30371407,23129847,1121131,17052392,31516606,16485444,18919159,2157815,17068772,2842558,7249007,3301310,16496552,4807614,16495664,1246641,17050327,14186302,32429576,5789630,17050587,22234000,17066831,17195733,2940015,24865040,32428556,26092253,14413597,2332946,11318337,11393296,21121982,2332950,2334006,17240193,1184240,16280446,16641078,24332222,16500367,6784751,32369195,13338351,1129584,15614910,24616065,19722087,16483534,19172983,1130773,32423594,2801598,26297116,16513178,10648303,16414648,3029743,1132465,1132469,3383202,17269861,2407931,24497217,12295458,20433985,9010104,1192894,1134849,16500932,24548388,9003995,1137903,1138053,17070020,1138238,12442689,25326319,17043187,26015407,16414488,7571735,7571767,17059297,16503714,3511023,4327926,16486503,28208400,16486526,28568641,11107131,16486818,2265839,28957730,28349167,30446319,29128201,24611013,29027393,26079753,3783978,6522358,2669667,14631836,14750654,16486934,12431018,24775614,4428150,17063770,31236847,6527254,28962606,3534126,1511580,16498894,2882462,5798814,1150458,31420996,4911037,32402589,31387268,24367012,2872080,30566302,31888450,32398850,1156013,16730896,32396041,17357935,17570305,5172855,17586790,7068432,25658607,32392129,32370209,1162354,23837793,16064788,13985552,12303920,10105758,13592336,8580603,28271297,1168641,28569528,32385111,15960564,29289986,29068336,21111247,17592205,3701530,31950021,17349747,31957231,15967151,31723748,30810351,24352226,16729052,9531262,3226675,30295982,16929534,14301448,10306493,19236583,1630078,23843951,17197965,2135919,2184062,16823521,1192400,17906881,3690366,1192446,27813743,30651521,16369394,12436350,32326442,19760751,30570896,14317968,1293494,27821935,10307389,32358489,9337485,10339132,32212715,25056400,22288644,19180399,32352827,9357242,5798428,15311742,5929748,4487325,12306290,16615730,14318356,29066338,3901306,16616202,29653661,16938465,2987371,16936027,9230201,16936876,10278776,26072872,20567394,2479715,24259783,24616080,4339989,10404634,9356121,5758096,28588552,9530735,29069968,31408961,16691361,15882640,17671279,16090928,14383760,17663847,1950556,16090448,5323838,1649502,32319809,29313857,4487311,5323934,1236406,15391905,32317529,4336797,16094057,30580964,13561488,29406436,1242398,27018177,16375316,9534216,19825911,8681677,32300559,7985058,1287664,4969278,17197143,2397807,16356644,13545665,20007742,1260458,32288609,1911614,4275476,18299140,10044378,16354223,4275605,29279784,17201108,32281424,16356260,30338448,1273779,17980816,24742718,4618317,17259920,1282795,31551262,17699572,21939447,1285822,28402462,24185744,15849140,2338107,17713363,3386779,17722276,32218000,15825800,25019696,15828307,31964291,1689373,4705505,15833137,28263107,15837552,4275548,4275549,17467131,16611588,29281795,1301990,29245953,9352299,28842782,29201456,2743066,8688763,4401662,31927492,16815227,16832107,17723341,31927431,31732868,1307708,31765669,32246634,18194543,29637860,32208776,15900386,8043746,2259710,1314905,5074686,6418351,20844624,32173998,8056574,17633545,1315287,16706622,1315313,32239115,22384720,5083393,6450942,32238724,25506065,22515792,1347701,10719151,20157697,32238338,13898576,25662721,32237718,16699108,22255873,15388591,16444526,18027841,9103102,13396670,14837502,32204552,4886447,1318387,29323344,20815105,17768713,1319897,32234052,16692484,7919358,16700476,29914989,4155472,29947753,16849735,16704574,26718465,15199271,32230574,32222247,24178422,1324091,5509584,16865603,9367102,32229934,13518590,16857433,9095087,18692176,1325432,32007022,9581520,1325524,15305775,10536879,8439727,1325880,19012067,29909869,8860049,3611856,22224257,16680042,22696400,32228067,1326389,20281424,32042793,16874307,25986991,16305762,32227524,30806488,16680220,32226986,21840145,5509201,5156606,27978670,4697007,22090021,9334523,16689387,4493431,31223876,28043176,7515055,5051165,4528215,16689293,32220092,1334341,28765290,4950959,5511383,22417748,1334635,20307201,32218243,25721772,23972944,16699676,16866846,27881386,4592727,4920093,13759745,10724271,5673047,27912106,24009808,32213674,21041637,1924176,27815849,16866772,22092229,5708884,32213546,32213542,5708886,32213507,18740481,29226241,12510744,32212718,16858199,32212527,5740753,15592483,16858611,17130395,1348699,28348737,32172996,7270046,16182952,28578128,6975198,4451503,5205724,32206226,5172988,7793892,5170941,28217936,3414107,29110872,21737143,16182532,9170607,1381469,1348957,5107375,6507951,28378529,32012228,28382625,15789804,30748961,28586448,8589595,30961540,15879902,29517231,29912964,28350947,24267486,28391713,5008990,28512706,9376667,29912869,17382267,30702160,32075554,32195236,17781143,4801303,2915067,9351902,19835614,9170347,3337968,8498619,32187306,30642469,4687966,31589796,1371560,25753441,16004036,10665647,16432396,8720721,10424648,32170142,24816674,32169667,7257135,1384861,21558959,20253121,17769305,32169474,32169070,29947629,29652655,17107699,3235518,16431016,12286494,24381921,17124311,14230488,24889680,32010829,1386962,14218814,17245129,19335649,19369441,23615151,16315932,16438804,4249278,25668929,1388030,15576385,19192871,7396642,2593142,1390676,28391745,20419042,22575440,16051490,21467521,1391705,30959209,16448186,1392981,13960528,22856001,29704537,32159815,21057873,5156542,30321342,2861743,17127192,32156554,15575727,15772335,2289331,1398875,4528593,5510615,2142123,5463361,21436677,28042762,31420484,24613188,31396676,29025801,25721582,30359881,29827145,16429976,30491612,3194530,6785302,16429332,16346448,16421553,11248303,28597584,11463739,22776510,16556719,1406408,6754647,31265740,17120529,4657617,4659665,17646539,8550046,1413669,28676386,8991579,3414395,8720731,17634166,17634022,28807427,28776706,5393583,27592161,16277150,2317982,24207006,29623745,1418672,15906201,32135377,15805264,27690465,5797438,22303919,1813328,31852993,15898001,1700381,6975070,20716368,11377488,17636082,1422253,1422417,13337775,18039454,17751219,15802716,30901540,2812666,28043906,28398945,15799108,23011998,8449467,25104468,11444894,2649818,29019184,32120981,12107688,25607211,17649223,8906081,32118987,15897520,6909776,26382511,15896752,4678095,15896624,25721441,8253264,17095731,15901421,11629921,5641565,30740964,17653570,1830425,8972079,1522770,1554517,11372335,16287354,8947503,2603158,23024001,32091050,16558824,10979243,11315838,29017826,27968425,16558114,32090626,28034723,22181956,5496193,11322043,11289274,6852222,29833489,20421840,25707438,11249467,22313156,1471701,22313684,13908932,16997857,22297564,3903905,32075034,17503164,4949431,30033860,16053934,18325921,4953135,17524823,1553499,10544431,17767191,1490269,32064098,11044143,3033819,2861359,12486120,15379038,7429537,2934522,25065556,2019899,31363375,14586159,21973135,17526466,4713889,11839208,17522002,12109544,32042075,9271373,20196833,17787713,27763137,14307870,24040503,5299774,8079824,26490415,3234366,15804880,11872720,32036516,32036389,19343841,17733167,18928687,24036407,19842103,23346658,14272029,21059921,21060417,24401360,16296826,29263778,24395013,28033707,29141551,28033579,4472279,12174011,17790416,32023068,12371626,1537417,1537420,27855422,12240411,26780207,13104577,15631841,15804760,8481243,27173840,1806817,2375003,25456158,29178440,29266896,14968350,17762883,32005859,32005858,30712289,32005799,32005797,1550618,17763283,8857691,4283934,15767216,1551800,24849360,24155940,5853725,25990191,15766811,31861187,1555373,31999057,11271120,15776024,17786632,16832443,2412001,1695418,24468052,4290647,2868986,28984033,2802363,31990716,29271608,29082178,10330654,25589712,2639547,1565740,1658832,28857057,21964879,1645086,17749539,31893924,29763044,15766441,15298512,1774110,16190404,4663742,1568170,1568172,24646174,17783956,4284368,3919387,4699421,15005153,4699485,3917339,30686692,3104720,28379678,1570728,16814201,3043279,31976652,26447920,1579794,16737422,28193305,17758156,31962216,17759080,7220175,16722326,14749783,14511024,6942433,14445488,31748745,9675262,19771105,19783169,16839913,16840445,13862037,31596693,24250511,2482017,16838585,16838269,1601399,14610224,1725334,22575617,8881662,31950287,6680417,20123855,21950340,28848922,22802276,31941839,6025060,10555611,21622501,11604187,31935886,1621304,16662814,19820486,11677150,21466849,28595745,16198064,31748763,21880353,24210992,16191698,14877950,4976225,9563640,17558641,15863992,1961324,18414113,19678145,31911364,16478020,22998572,18170134,1917718,27425487,14517552,1809830,22136112,16464142,10206510,19028687,6838991,1658807,24071745,17093915,1663261,17092337,17100589,20704833,1945530,18103600,13075902,8881598,18321551,20576833,6912950,27755593,8088503,25094821,28643371,2781142,31877851,14150948,21982724,17609584,1680297,4283806,15939496,28643530,2649942,15926717,4881328,31865576,15940520,23872451,15948162,19552463,26578989,16322830,1732529,24331158,19692035,17624125,17612593,19970123,17748942,1824610,12661118,31829064,15469391,23247951,16969633,18667368,27755881,14148836,20453914,10565690,25924272,6014452,1829214,19148111,17494756,3005206,16061527,15440560,2758799,9581726,23970657,8630430,15883138,31603945,31636619,10632446,22824769,1832688,17470543,31750683,17279311,31533199,30551181,28647856,19164097,1832366,1824166,18597296,10563902,2993470,29513409,17672783,23624385,31757741,5397936,19743435,17743959,31750760,2624219,19401435,15817956,4742071,1804650,7885751,4139282,9514489,31749660,27733064,1804775,31749653,4757229,31749636,15818436,10527227,22804260,11275211,21945892,30761904,14406952,2370503,2233264,17731742,3226130,28391938,31747907,14140588,2382403,31188156,9245616,15822123,28686408,28863774,21137149,13542885,26045519,1807016,4965333,21971685,17732456,10564954,1807206,27356446,31747155,1944655,17748040,8500510,28815401,1959198,24068677,2906819,31171644,25086469,8501690,4253157,4037345,15797988,14124344,31744633,23878372,28585192,14590689,1946703,2517723,19803083,21558885,12519834,28158689,31740776,24856978,2645814,29860073,3218306,25441512,15820093,30319973,6206177,17750164,30719144,28157007,12405022,4283312,31368271,31738587,15803677,24197857,12663728,29680765,3029707,17742284,4735799,15811867,17758472,25018654,15796082,30915720,3753783,6519728,2521543,26788126,1832356,15366223,23754831,6971312,1819602,9352937,17751714,1822038,5943582,8325406,31731884,25220833,15821672,15821071,9930168,4413360,23624387,28401377,12661244,19684070,7066386,10090408,29423465,20662678,31725282,20662430,3694451,30908556,23210199,2709362,15799140,15634511,30843085,19717635,19682914,26576808,29521633,17751236,17751217,31721835,1935272,31611075,1833559,31710338,1844155,16882544,16671884,2027265,26508033,13528286,5172950,9770075,13003998,21752708,16149570,12741854,19667568,28056176,19733104,16147628,9933915,5172788,12030075,4958430,10391951,18661232,16139182,31650852,17150225,24217968,1909657,15398452,5299390,19593870,28579184,31632298,18089453,19218519,14335400,9766329,31618316,31618217,4750004,1936727,15887854,21426093,3107998,15888109,21042017,13528222,18960731,8721688,17666114,5542753,23817374,24799910,4943604,6975220,22982324,10755419,3239055,28579178,22701796,8105103,24865442,13347983,30773545,18944979,1939722,1939810,11801080,4745972,21548965,24874127,7048335,29856104,9368719,6027798,16000865,5172541,28390241,8884568,13954216,8884508,3084871,23686724,5795446,31606487,1948002,27660778,26012733,30993464,24669731,15861429,11499663,20660318,7895792,2014244,8437673,11447454,28921950,26515312,1954417,5926640,31599548,24881310,15673487,2011048,13168553,15878898,1956369,17675305,19875983,31597485,1956947,8328006,1957397,8077766,3766834,15864760,14124445,8580393,20475522,23269843,6800549,30151408,26078302,2003095,5195479,29112898,28390760,13821156,2003429,23742372,4441261,31550862,2003571,11842651,10763355,31550724,17535611,22193892,28597082,23614372,5168660,23646116,8894555,29521648,19423170,7022727,27103503,18325769,16277174,19205073,27593681,11463742,14083246,7204367,11461694,2870799,16273124,18970833,17283337,13301263,23385125,23923281,22116438,23165141,13909429,20144065,21478669,7425520,4487133,2197230,24609874,15655684,8941483,24260327,4353981,9531325,7180355,7462147,14829303,20205159,2982983,5155773,29119554,30151524,23910466,24546039,24873398,21238260,4469476,24873782,26305467,14382344,12307979,7377829,3424107,31363948,31363916,4426661,9146524,21447415,30282472,8666862,2194362,12742557,2201458,18188535,20017082,14585957,13706141,15644808,4749988,13706109,5383908,2256055,8688509,25006166,30672765,18170685,15445220,24759574,31245385,31244377,13351832,18188919,4954372,31236173,29201675,3413859,18220775,2334646,24233238,29313105,15642693,5012198,4486909,30830333,9236552,25078855,2857250,31124765,9359688,8467322,17983229,3576551,8100226,19992375,29781689,8468392,8468394,26897692,29093146,3215291,5608165,25069751,4526823,20016307,9356236,5153220,4678564,5202860,26802456,26768666,26144972,13317032,2390890,29093266,4462317,9009000,20091319,20082359,8721258,25498472,8055943,29200712,3412839,25498104,30570233,30568088,21041652,21467476,14813879,11374947,18813597,31068913,24184119,2538215,25457864,18582327,27543291,8108292,24709943,7408439,18354813,4231805,12811192,29083922,15641028,28587579,27356616,28603435,21728212,18117947,15232968,8228919,2616462,24155059,28859475,17914395,6066231,11420584,30272552,22264913,10153373,21949590,14411165,30828265,24045651,24315830,7006423,27548258,30810365,30786833,20452183,24184177,8568556,17892701,24724755,8829675,18605339,2842534,30708600,3062990,24075409,10529646,24198292,12094178,22961236,14410885,13167901,10771322,30698540,9351242,24201140,22791445,19177186,25051217,3055330,18106085,30567336,9681832,9370253,30687989,9370190,15089378,9369805,2866586,30686893,22640727,9281614,22068509,27314088,2872130,24202034,22103985,13545580,9041832,30675820,9705321,15104738,22283377,30655764,15494914,18413851,18648135,30609553,26120552,10818408,8754026,2954102,4353687,24799383,8776782,18479195,11453288,26481512,23751829,11374859,21752980,21128949,18715490,27595626,28119930,20082422,13823369,22068501,18595997,7071895,9629069,15012715,10415753,17985201,26406153,28407656,18446421,18380885,14026670,20510801,15450582,30544081,30532888,26714237,11629865,28660241,24908307,3043275,24395025,8065954,10763883,11448226,30491964,24397395,24397393,5326103,13961137,9156024,9172252,30482873,22286615,21250673,24025623,8907916,30446453,22974999,15101890,5155309,18471003,15117220,20845079,3108618,6585063,26845980,8121060,3665174,14389780,8098661,28536088,14970723,8111044,4035674,19138291,6001476,21923300,10023194,25989659,4035171,28848952,19010299,3903642,26288568,19405681,4749037,6346678,19405435,29208650,19815622,7499399,7499254,20452195,4345765,22178951,29517764,25661721,10575378,28805201,18625307,19962619,20454139,11307771,21460228,12110571,29067834,28686395,28940347,12740548,15461476,4878158,12108523,28938929,5205892,12874980,6769806,6741070,18649787,28350523,4941774,18780699,18684443,4943566,4713676,4943814,28840721,28877358,15035844,28872763,28348467,5207301,28356913,14904524,12808142,20222001,10396203,11820379,10326889,4950949,14394285,9661707,28597594,21861108,13921417,11824206,15559942,23825330,21122980,17903707,10326107,17863033,13100206,5173156,17863537,4976364,7204580,6380950,15359566,23768758,28470355,27356315,7265349,27628410,11241338,21183573,27672298,20016274,27205905,18811219,14743276,14743470,18288821,18109715,18306197,22155729],"kiwami":[1936527,1940623,2985111,2989207,4033671,4037767,4612923,4617019,4645179,4649275,4710459,4714555,4875099,4879195,4940379,4944475,4972635,4976731,5137179,5141275,5169435,5173531,5202459,5206555,7037523,7041619,7069779,7073875,8118339,8122435,9179037,9183133,9211293,9215389,9276573,9280669,8687037,8691133,9703341,9707437,8654781,8658877,7856163,7860259,5759019,5763115,5693739,5697835,15982689,15986785,15917409,15921505,13820265,13824361,16244769,16248865,14147625,14151721,16179489,16183585,15885153,15889249,13788009,13792105,12739449,12743545,12422277,12426373,10325133,10329229,10259853,10263949,24867394,24863298,23851090,23846994,24899650,24895554,25698268,25694172,27795412,27791316,27860692,27856596,17571742,17567646,17637022,17632926,19734166,19730070,17309662,17305566,19406806,19402710,17374942,17370846,17669278,17665182,19766422,19762326,20814982,20810886,21132154,21128058,23229298,23225202,23294578,23290482,31617904,31613808,30569320,30565224,29520760,29516664,28941508,28937412,28909252,28905156,28843972,28839876,28679332,28675236,28614052,28609956,28581796,28577700,28417252,28413156,28384996,28380900,28351972,28347876,26516908,26512812,26484652,26480556,25436092,25431996,24375394,24371298,24343138,24339042,24277858,24273762]};
const gardenLabels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極',legacy:'以前の問題'};
function setupGardenUI(date) {
  const group=document.createElement('div');group.className='lights-modes garden-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
  for(const value of ['easy','normal','hard','oni','kiwami']){const b=document.createElement('button');b.type='button';b.textContent=gardenLabels[value];b.dataset.difficulty=value;b.setAttribute('aria-pressed',String(gardenDifficulty===value));b.addEventListener('click',event=>{if(value===gardenDifficulty)return;gardenDifficulty=value;start();if(event.detail===0)document.querySelector(`.garden-modes [data-difficulty="${value}"]`)?.focus()});group.append(b)}status.before(group);
  if(gardenDate!==null)return ()=>group.remove();
  let old=false;try{for(const k of ['kihamda-daily-garden','kihamda-daily-garden-previous']){const raw=localStorage.getItem(k);if(raw===null)continue;try{if(JSON.parse(raw)?.date===date)old=true}catch(_){old=true}}}catch(_){old=true}
  let legacy=null,notice=null;const open=event=>{gardenDifficulty=gardenDifficulty==='legacy'?'normal':'legacy';start();if(event.detail===0)(gardenDifficulty==='legacy'?document.querySelector('.garden-legacy'):document.querySelector('.garden-modes [data-difficulty="normal"]'))?.focus()};
  if(old||gardenDifficulty==='legacy'){legacy=document.createElement('button');legacy.type='button';legacy.className='circuit-legacy garden-legacy';legacy.textContent=gardenDifficulty==='legacy'?'ふつうに戻る':'以前の問題を開く';legacy.addEventListener('click',open);status.before(legacy)}
  if(gardenVersion===null&&gardenRequested==='normal'&&gardenDifficulty==='normal'){notice=document.createElement('details');notice.className='circuit-notice';const summary=document.createElement('summary');summary.textContent='以前のリンクについて';const text=document.createElement('p');text.textContent='以前の共有リンクでは、今の「ふつう」が開くよ。以前の問題も今日の日付で遊べるよ。';notice.append(summary,text);if(!legacy){const b=document.createElement('button');b.type='button';b.className='circuit-legacy garden-legacy';b.textContent='以前の問題を開く';b.addEventListener('click',open);notice.append(b)}board.after(notice)}
  return ()=>{group.remove();legacy?.remove();notice?.remove()};
}
async function gardenFive(reset){
  if(gardenDate!==null){gardenFiveVolatile(reset);record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';return}
  const generation=runGeneration,selected=gardenDifficulty,isCurrent=()=>generation===runGeneration&&date===todayInTokyo();let db,capture,progress,parser,busy=false,stopped=false;
  const date=todayInTokyo(),large=['oni','kiwami'].includes(gardenDifficulty),size=large?5:4,diagonal=['hard','oni','kiwami'].includes(gardenDifficulty),extreme=gardenDifficulty==='kiwami',day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000),options=gardenLevels[gardenDifficulty],n=options.length,solution=options[((day+(large?7:5)*Math.floor(day/n))%n+n)%n],bit=i=>(solution>>>i)&1,rows=Array.from({length:size},(_,r)=>Array.from({length:size},(_,c)=>bit(r*size+c)).reduce((a,b)=>a+b,0)),cols=Array.from({length:size},(_,c)=>Array.from({length:size},(_,r)=>bit(r*size+c)).reduce((a,b)=>a+b,0)),diag=Array.from({length:size},(_,i)=>bit(i*(size+1))).reduce((a,b)=>a+b,0),anti=Array.from({length:size},(_,i)=>bit((i+1)*(size-1))).reduce((a,b)=>a+b,0),region=[0,1,size,size+1].reduce((a,i)=>a+bit(i),0);
  category.textContent=`今日のパズル ${date}`;instructions.textContent=extreme?'行、列、対角線の数を合わせよう。中央以外の点対称の2マスは、どちらか1つに花を置くよ。':diagonal?'行、列、対角線の花の数を合わせよう。':gameCatalog.garden.instructions;const removeModes=setupGardenUI(date);
  const tools=document.createElement('div');tools.className='garden-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','置くもの');let mode=1;for(const [value,label] of [[1,'花を置く'],[2,'空きをメモ']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(value===mode));b.addEventListener('click',()=>{mode=value;for(const [i,x] of [...tools.children].entries())x.setAttribute('aria-pressed',String(i+1===mode))});tools.append(b)}status.before(tools);let hints=null;if(diagonal){hints=document.createElement('p');hints.className='garden-extra';hints.textContent=`↘ ${diag}個・↙ ${anti}個${extreme?`　枠の4マスは${region}個。選んだマスの対称位置は橙の枠`:''}`;status.before(hints)}cleanup=()=>{removeModes();tools.remove();hints?.remove()};
  board.classList.add('garden');board.dataset.gardenSize=size;board.style.setProperty('--garden-size',size);let cells=Array(size*size).fill(0),moves=0;const valid=saved=>Array.isArray(saved.cells)&&saved.cells.length===size*size&&saved.cells.every(v=>[0,1,2].includes(v))&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;const stop=()=>{if(stopped||!isCurrent())return;stopped=true;status.textContent='記録が変わったよ。画面を開き直してね。';restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select').forEach(b=>b.disabled=true)};
  let dateExpired=false;function checkDate(){if(date===todayInTokyo()||dateExpired||generation!==runGeneration)return;dateExpired=true;stopped=true;capture?.guard?.dispose();board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);restart.disabled=false;status.textContent='日付が変わったよ。今日の問題を開いてね。';refreshDailyDate()}const dateTimer=window.setInterval(checkDate,1000);document.addEventListener('visibilitychange',checkDate);
  const oldCleanup=cleanup;cleanup=()=>{stopped=true;window.clearInterval(dateTimer);document.removeEventListener('visibilitychange',checkDate);capture?.guard?.dispose();db?.close();gardenRestartGuard=null;restart.disabled=false;oldCleanup()};
  restart.disabled=true;status.textContent='記録を読み込んでいるよ';
  try {parser=gardenRecoveryModules.createParser({sum:generateFiveSum,pathLevels,pathGenerator:generatePathPuzzle,sortTrial:generateTrialSortPuzzle,sortLegacy:generateSortPuzzle});capture=gardenRecoveryModules.capture(localStorage,window,parser,`garden-${selected}-v2`,stop);if(capture.state!=='ready')throw Error('source invalid');db=await openRecoveryDatabase(stop);if(!isCurrent()||stopped){db.close();return}progress=await openGardenProgress({db,mode:selected,date,capture,parser,isCurrent:()=>isCurrent()&&!stopped});if(!isCurrent()||stopped)return;if(progress.state==='source-conflict'){const container=document.createElement('section');container.className='sum-recovery';status.before(container);const previous=cleanup;cleanup=()=>{container.remove();previous()};showGardenConflict({db,id:["garden",selected,"v2"].join("-"),mode:selected,loaded:progress.loaded,capture,parser,isCurrent:()=>isCurrent()&&!stopped,stop,container});return}if(progress.state!=='ready')throw Error(progress.state)}catch(e){if(isCurrent()&&!stopped){cleanup();cleanup=()=>{};gardenFiveVolatile(false);const notice=document.querySelector('#record');notice.hidden=false;notice.textContent='記録を読み込めないため、今回の進み具合は保存されないよ。'}return}
  const saved=progress.record;if(saved&&valid(saved)){cells=saved.cells.slice();moves=saved.moves}
  async function persist(){if(busy||stopped||!isCurrent())return false;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);try{const result=await progress.save({date,cells:[...cells],moves});if(result!=='saved'){stop();if(result==='too-old')status.textContent='この日の記録は保存できないよ。新しい2日分の記録を残しているよ。';return false}return isCurrent()&&!stopped}catch(_){if(isCurrent()&&!stopped){stop();status.textContent='保存できなかったよ。画面を開き直してね。'}return false}finally{busy=false;if(isCurrent()&&!stopped){restart.disabled=false;board.querySelectorAll('button').forEach(b=>b.disabled=false)}}}
  const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.className='path-archive';archiveButton.textContent='退避した記録を見る';board.after(archiveButton);const priorCleanup=cleanup;cleanup=()=>{archiveButton.remove();priorCleanup()};
  archiveButton.onclick=event=>{if(busy||stopped||!isCurrent())return;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.garden-modes button,.garden-tools button,.garden-legacy').forEach(b=>b.disabled=true);archiveButton.disabled=true;const section=document.createElement('section'),returnButton=document.createElement('button'),content=document.createElement('div');section.className='sum-recovery';returnButton.type='button';returnButton.textContent='ゲームに戻る';returnButton.onclick=()=>start();section.append(returnButton,content);archiveButton.after(section);const prior=cleanup;cleanup=()=>{section.remove();prior()};status.textContent='退避した記録';if(event.detail===0)returnButton.focus();const guard=()=>isCurrent()&&!stopped&&capture.guard.check()==='clean';const valid=record=>parser(['garden',selected,'v2'].join('-'),[JSON.stringify(record),null]).state==='ready';openSumArchiveReview({db,id:['garden',selected,'v2'].join('-'),valid,guard,container:content,describe:record=>describeGardenRecord(record,selected),readMulti:recoveryModules.readMultiArchive,expectedMeta:JSON.stringify(progress.loaded.meta),onRestored:()=>{returnButton.textContent='復元した記録を開く'}})};
  restart.disabled=false;gardenRestartGuard=async event=>{if(busy||stopped)return;copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;cells=Array(size*size).fill(0);moves=0;if(await persist()){render();if(event?.detail===0)restart.focus()}};

  const clue=(value,label)=>{const el=document.createElement('span');el.className='garden-clue';el.textContent=value;el.setAttribute('aria-label',label);board.append(el)};clue('','');cols.forEach((v,c)=>clue(v,`${c+1}列の目標 ${v}`));const buttons=[];
  for(let r=0;r<size;r++){clue(rows[r],`${r+1}行の目標 ${rows[r]}`);for(let c=0;c<size;c++){const i=r*size+c;buttons.push(button('',async event=>{if(busy||stopped||cells.every((v,j)=>(v===1)===Boolean(solution&(1<<j))))return;cells[i]=cells[i]===mode?0:mode;moves++;if(await persist()){markGameStarted();render();if(event.detail===0)buttons[i].focus()}}))}}
  function render(){const won=cells.every((v,i)=>(v===1)===Boolean(solution&(1<<i)));buttons.forEach((b,i)=>{const r=Math.floor(i/size),c=i%size,mark=diagonal?[r===c?'↘':'',r+c===size-1?'↙':''].join(''):'';b.className=`${cells[i]===1?'on':cells[i]===2?'garden-mark':''}${extreme&&r<2&&c<2?' garden-region':''}`;b.replaceChildren();const text=document.createElement('span');text.textContent=cells[i]===1?'✿':cells[i]===2?'×':'·';b.append(text);if(mark){const tag=document.createElement('span');tag.className='garden-diagonal';tag.textContent=mark;tag.setAttribute('aria-hidden','true');b.append(tag)}b.onfocus=()=>{if(extreme&&i!==12)buttons[size*size-1-i].classList.add('garden-pair')};b.onblur=()=>{buttons.forEach(x=>x.classList.remove('garden-pair'))};b.setAttribute('aria-pressed',String(cells[i]!==0));b.setAttribute('aria-label',`${r+1}行${c+1}列 ${cells[i]===1?'花':cells[i]===2?'空きメモ':'未選択'} 行の目標${rows[r]} 列の目標${cols[c]}${mark?` ${mark}の対角線`:''}${extreme&&i!==12?` 点対称は${size-r}行${size-c}列`:''}`)});const focused=buttons.indexOf(document.activeElement);if(extreme&&focused>=0&&focused!==12)buttons[size*size-1-focused].classList.add('garden-pair');status.textContent=won?`クリア！ ${moves}手で咲かせたよ`:`${moves}手`;if(won)offerCopy(`かずの花壇 ${gardenLabels[gardenDifficulty]} ${date} ${moves}手\nhttps://game.kihamda.net/play-garden.html?difficulty=${gardenDifficulty}&version=2&date=${date}`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}}
  if(reset){await gardenRestartGuard();if(!isCurrent()||stopped)return}else render();
}

function threeFiveGame(){
  const mode=threeDifficulty,config=threeFive.configs[mode],size=config.size,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
  category.textContent='対戦パズル';board.classList.add('three');board.dataset.threeSize=String(size);board.style.setProperty('--three-size',size);
  instructions.textContent=mode==='oni'?'○の番。あと3手以内に3つ並べて勝とう。':mode==='kiwami'?'4×4で○の番。あと3手以内に縦・横・斜めに3つ並べて勝とう。':mode==='hard'?'最善の相手に、引き分け以上を目指そう。':gameCatalog.three.instructions;
  const players=document.createElement('div');players.className='three-modes';players.setAttribute('role','group');players.setAttribute('aria-label','遊ぶ人数');for(const [value,label] of [['solo','ひとり'],['duo','ふたり']]){const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.mode=value;option.setAttribute('aria-pressed',String(value===threeMode));option.addEventListener('click',event=>{if(value===threeMode)return;threeMode=value;start();if(event.detail===0)document.querySelector(`.three-modes [data-mode="${value}"]`)?.focus()});players.append(option)}status.before(players);
  const modes=document.createElement('div');modes.className='three-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.difficulty=value;option.setAttribute('aria-pressed',String(value===mode));option.addEventListener('click',event=>{if(value===mode)return;threeDifficulty=value;start();if(event.detail===0)document.querySelector(`.three-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);
  const storage={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)},session=threeFive.session(storage,mode),loaded=session.load();let warning=loaded.warning||null,conflicted=false,state=session.view();
  const refresh=document.createElement('button');refresh.type='button';refresh.className='three-five-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);const buttons=[];
  function showRecord(){record.hidden=!warning&&!conflicted&&!state.games;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':`勝ち ${state.wins}回・引き分け ${state.draws}回 / ${state.games}回`;refresh.hidden=!conflicted}
  function update(next){if(!next.ok){conflicted=true;showRecord();render();return false}warning=next.warning||warning;state=session.view();showRecord();return true}
  function render(){const p=threeFive.replay(mode,state.variant,state.actions),win=threeFive.line(p.board,size,'X')||threeFive.line(p.board,size,'O');buttons.forEach((b,i)=>{const mark=p.board[i];b.textContent=mark==='X'?'○':mark==='O'?'×':'';b.classList.toggle('three-winner',!!win?.includes(i));b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${mark==='X'?'あなたの丸':mark==='O'?'コンピューターのバツ':'空き'}`);b.setAttribute('aria-disabled',String(conflicted||p.finished||mark!=='.'))});if(p.finished){const result=p.result==='win'?'あなたの勝ち！':p.result==='draw'?'引き分け':config.limit!==null&&!threeFive.line(p.board,size,'O')?'手数いっぱい':'コンピューターの勝ち';status.textContent=result;offerCopy(`3つならべ${mode==='normal'?'':` ${labels[mode]}`} ${result}\nhttps://game.kihamda.net/play-three.html`)}else status.textContent=config.limit===null?'あなたの番　○を置こう':`あと${config.limit-p.turns}手　○を置こう`}
  for(let i=0;i<size*size;i++)buttons.push(button('',event=>{const before=threeFive.replay(mode,state.variant,state.actions);if(conflicted||before.finished||before.board[i]!=='.')return;if(update(session.move(i))){markGameStarted();const last=state.actions.at(-1);announcement.textContent=`あなたは${Math.floor(i/size)+1}行${i%size+1}列に置いたよ。${last.c===null?'':`コンピューターは${Math.floor(last.c/size)+1}行${last.c%size+1}列に置いたよ。`}`;render();if(threeFive.replay(mode,state.variant,state.actions).finished&&event.detail===0)restart.focus()}}));
  threeRestartGuard=()=>{if(conflicted)return;if(update(session.restart())){announcement.textContent='';copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';render()}};cleanup=()=>{threeRestartGuard=null;players.remove();modes.remove();refresh.remove();board.style.removeProperty('--three-size');delete board.dataset.threeSize};showRecord();render();
}

const games = {
  three() {
    if(threeMode==='solo'){threeFiveGame();return;}
    category.textContent='対戦パズル';board.classList.add('three');
    const modeGroup=document.createElement('div');modeGroup.className='three-modes';modeGroup.setAttribute('role','group');modeGroup.setAttribute('aria-label','遊ぶ人数');
    for(const [value,label] of [['solo','ひとり'],['duo','ふたり']]){
      const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.mode=value;option.setAttribute('aria-pressed',String(value===threeMode));
      option.addEventListener('click',event=>{if(value===threeMode)return;threeMode=value;start();if(event.detail===0)document.querySelector(`.three-modes [data-mode="${value}"]`).focus();});
      modeGroup.append(option);
    }
    status.before(modeGroup);cleanup=()=>modeGroup.remove();
    const cells=Array(9).fill(null),buttons=[];let finished=false,turn='player';
    const markName=mark=>mark==='player'?'○':'×';
    function render() {
      const line=threeWinningLine(cells),winner=line ? cells[line[0]] : null;finished=!!winner||cells.every(Boolean);
      buttons.forEach((cell,index)=>{
        const mark=cells[index];cell.classList.toggle('three-winner',!!line?.includes(index));cell.textContent=mark ? markName(mark) : '';
        const name=mark==='player'?(threeMode==='duo'?'丸':'あなたの丸'):mark==='computer'?(threeMode==='duo'?'バツ':'コンピューターのバツ'):'空き';
        cell.setAttribute('aria-label',`${Math.floor(index/3)+1}行${index%3+1}列 ${name}`);
        cell.setAttribute('aria-disabled',String(finished||!!mark));
      });
      let result=winner==='player'?'あなたの勝ち！':winner==='computer'?'コンピューターの勝ち':'引き分け';
      if(threeMode==='duo' && winner)result=`${markName(winner)}の勝ち！`;
      status.textContent=finished?result:threeMode==='duo'?`${markName(turn)}の番`:'あなたの番　○を置こう';
      if(finished)offerCopy(`3つならべ ${threeMode==='duo'?result:(winner==='player'?'勝ち':winner==='computer'?'負け':'引き分け')}\nhttps://game.kihamda.net/play-three.html`);
    }
    for(let i=0;i<9;i++)buttons.push(button('',event=>{
      if(finished||cells[i])return;
      const placed=turn;cells[i]=placed;markGameStarted();let reply=null;
      if(threeMode==='solo' && !threeWinner(cells)&&cells.some(value=>value===null)){reply=chooseThreeMove(cells);cells[reply]='computer';}
      if(threeMode==='duo')turn=turn==='player'?'computer':'player';
      const who=threeMode==='duo'?markName(placed):'あなた';
      announcement.textContent=`${who}は${Math.floor(i/3)+1}行${i%3+1}列に置いたよ。${reply===null?'':`コンピューターは${Math.floor(reply/3)+1}行${reply%3+1}列に置いたよ。`}`;
      render();if(finished && event?.detail===0)restart.focus();
    }));
    render();
  },
  number() {
    const mode=numberDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'},config=numberFive.configs[mode];
    category.textContent='数あて';board.classList.add('number');instructions.textContent=`1から${config.max}の数を、大小のヒントを使って${config.limit}回以内に当てよう。`;
    const modes=document.createElement('div');modes.className='number-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===mode));option.addEventListener('click',event=>{if(value===mode)return;numberDifficulty=value;start();if(event.detail===0)document.querySelector(`.number-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);
    const storage={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)},session=numberFive.makeSession(storage,mode),loaded=session.load();let state=session.view(),warning=loaded.warning||null,conflicted=false;
    const refresh=document.createElement('button');refresh.type='button';refresh.className='number-five-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);
    function showRecord(){record.hidden=!warning&&!conflicted&&!state.games;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':`正解 ${state.wins} / ${state.games}回`;refresh.hidden=!conflicted}
    function update(next){if(!next.ok){conflicted=true;showRecord();render();return false}warning=next.warning||warning;state=session.view();showRecord();return true}
    const clues=document.createElement('p');clues.className='number-five-clues';clues.textContent=config.moduli.map(m=>`${m}で割った余りは${state.answer%m}`).join('、');clues.hidden=!config.moduli.length;
    const form=document.createElement('form');form.className='number-form';form.noValidate=true;
    const label=document.createElement('label');label.htmlFor='number-guess';label.textContent='予想する数';
    const input=document.createElement('input');input.id='number-guess';input.type='text';input.inputMode='numeric';input.autocomplete='off';input.setAttribute('aria-describedby','number-hint number-error');
    const submit=document.createElement('button');submit.type='submit';submit.textContent='答える';
    const hint=document.createElement('p');hint.id='number-hint';const error=document.createElement('p');error.id='number-error';error.setAttribute('role','status');
    const historyTitle=document.createElement('h2');historyTitle.textContent='これまでのヒント';const history=document.createElement('ol');history.className='number-history';form.append(label,input,submit,hint,error);board.append(clues,form,historyTitle,history);
    function render(){const p=numberFive.progress(mode,state.answer,state.guesses),last=state.guesses.at(-1);history.replaceChildren();for(const value of state.guesses){const item=document.createElement('li');item.textContent=value===state.answer?`${value}：正解！`:`${value}：もっと${value<state.answer?'大きい':'小さい'}`;history.append(item)}historyTitle.hidden=!state.guesses.length;hint.textContent=`答えの範囲：${p.low}〜${p.high}`;input.disabled=submit.disabled=p.finished||conflicted;if(p.finished){status.textContent=p.won?`正解！ ${state.guesses.length}回で当てたよ`:`答えは ${state.answer} だったよ`;offerCopy(`かくれた数${mode==='normal'?'':` ${labels[mode]}`} ${state.guesses.length}回で${p.won?'正解':'挑戦'}\nhttps://game.kihamda.net/play-number.html`)}else status.textContent=`${last===undefined?'':`${last}：もっと${last<state.answer?'大きい':'小さい'}。`}残り ${config.limit-state.guesses.length}回`}
    form.addEventListener('submit',event=>{event.preventDefault();const p=numberFive.progress(mode,state.answer,state.guesses);if(p.finished||conflicted)return;const text=input.value.normalize('NFKC').trim(),guess=Number(text);if(!/^\d+$/.test(text)||!Number.isSafeInteger(guess)||guess<1||guess>config.max){error.textContent=`1から${config.max}の整数を入力してね。`;input.setAttribute('aria-invalid','true');return}if(guess<p.low||guess>p.high){error.textContent=`${p.low}から${p.high}の数を入力してね。`;input.setAttribute('aria-invalid','true');return}error.textContent='';input.removeAttribute('aria-invalid');if(update(session.guess(guess))){markGameStarted();input.value='';render();if(numberFive.progress(mode,state.answer,state.guesses).finished)restart.focus()}});
    numberRestartGuard=()=>{if(conflicted)return;if(update(session.restart())){analyticsStarted=false;analyticsCleared=false;announcement.textContent='';input.value='';error.textContent='';input.removeAttribute('aria-invalid');clues.textContent=config.moduli.map(m=>`${m}で割った余りは${state.answer%m}`).join('、');copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';render()}};cleanup=()=>{numberRestartGuard=null;modes.remove();refresh.remove()};showRecord();render();
  },
  mirror() {
    const mode=mirrorDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'},size=mode==='easy'?2:mode==='kiwami'?4:3;
    const rules={easy:'お手本を左右反転して作ろう。',normal:gameCatalog.mirror.instructions,hard:'お手本を時計回りに90度回してから、左右反転して作ろう。',oni:'お手本を左右反転して作ろう。押したマスと上下左右が切り替わるよ。',kiwami:'お手本を左右反転して作ろう。押したマスの行と列が切り替わるよ。'};
    instructions.textContent=rules[mode];category.textContent='図形パズル';board.classList.add('mirror');board.dataset.mirrorSize=String(size);board.style.setProperty('--mirror-size',size);
    const modes=document.createElement('div');modes.className='mirror-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===mode));option.addEventListener('click',event=>{if(value===mode)return;mirrorDifficulty=value;start();if(event.detail===0)document.querySelector(`.mirror-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);
    const storage={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)};
    const session=mirrorFive.makeSession(storage,mode),loaded=session.load();let warning=loaded.warning||null,conflicted=false,state=session.view();const buttons=[],samples=[];
    const refresh=document.createElement('button');refresh.type='button';refresh.className='mirror-five-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);
    function showRecord(){record.hidden=!warning&&!conflicted&&!state.wins;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':`クリア ${state.wins}回`;refresh.hidden=!conflicted}
    function update(next){if(!next.ok){conflicted=true;showRecord();render();return false}warning=next.warning||warning;state=session.view();showRecord();return true}
    for(const label of ['お手本','こたえ']){const heading=document.createElement('span');heading.className='mirror-heading';heading.textContent=label;board.append(heading)}
    for(let row=0;row<size;row++){
      for(let col=0;col<size;col++){const cell=document.createElement('span');cell.setAttribute('role','img');samples.push(cell);board.append(cell)}
      for(let col=0;col<size;col++){const i=row*size+col,cell=button('',()=>{if(conflicted||state.finished)return;if(update(session.move(i))){markGameStarted();render()}});buttons.push(cell)}
    }
    function render(){samples.forEach((cell,i)=>{const on=Boolean(state.sample&(1<<i));cell.className=on?'mirror-sample on':'mirror-sample';cell.textContent=on?'●':'・';cell.setAttribute('aria-label',`お手本 ${Math.floor(i/size)+1}行${i%size+1}列 ${on?'ぬり':'空き'}`)});buttons.forEach((cell,i)=>{const on=Boolean(state.board&(1<<i));cell.className=on?'on':'';cell.textContent=on?'●':'・';cell.setAttribute('aria-pressed',String(on));cell.setAttribute('aria-disabled',String(state.finished||conflicted));cell.setAttribute('aria-label',`こたえ ${Math.floor(i/size)+1}行${i%size+1}列 ${on?'ぬり':'空き'}`)});status.textContent=state.finished?`クリア！ ${state.moves}手でできたよ`:`${state.moves}手`;if(state.finished)offerCopy(`かがみのもよう${mode==='normal'?'':` ${labels[mode]}`} ${state.moves}手でクリア\nhttps://game.kihamda.net/play-mirror.html`)}
    mirrorRestartGuard=()=>{if(conflicted)return;if(update(session.restart())){analyticsStarted=false;analyticsCleared=false;announcement.textContent='';copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';render()}};cleanup=()=>{mirrorRestartGuard=null;modes.remove();refresh.remove();board.style.removeProperty('--mirror-size');delete board.dataset.mirrorSize};showRecord();render();
  },
  series() {
    const mode=seriesDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    category.textContent='数のクイズ';board.classList.add('series');
    const modes=document.createElement('div');modes.className='series-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(mode===value));option.addEventListener('click',event=>{if(mode===value)return;seriesDifficulty=value;start();if(event.detail===0)document.querySelector(`.series-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);
    const rules={easy:'同じ数を足す数列だよ。',normal:gameCatalog.series.instructions,hard:'足す数が同じずつ増えるよ。',oni:'奇数番目と偶数番目を別々に見ると、それぞれ同じ数ずつ増えるよ。',kiwami:'7で割った余りを使うよ。前2つの和、1ずつ増える足し数、2種類の数を交互に足す規則のいずれかだよ。'};instructions.textContent=rules[mode];
    const store={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value)};
    const session=seriesFive.createSeriesSession(store,mode,{normalQuestions:generateNumberQuiz});let loaded=session.load(),warning=loaded.warning||null,conflicted=false,state=session.view();
    const refresh=document.createElement('button');refresh.type='button';refresh.className='series-five-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;record.after(refresh);refresh.addEventListener('click',()=>start());
    function showRecord(){record.hidden=!warning&&!conflicted&&(state.best===null||state.awaiting||state.answers.length>0&&state.answers.length<5);record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':`ベスト ${state.best} / 5問${state.bestNoHint===null?'':`　ヒントなし ${state.bestNoHint} / 5問`}`;refresh.hidden=!conflicted}
    function update(next){if(!next.ok){conflicted=true;showRecord();render();return false}warning=next.warning||warning;state=session.view();showRecord();return true}
    function choices(q){if(mode==='normal')return q.choices;const values=new Set([q.answer]);for(let d=1;values.size<4;d++){if(q.answer-d>=0)values.add(q.answer-d);if(values.size<4&&(mode!=='kiwami'||q.answer+d<=6))values.add(q.answer+d)}const result=[...values],shift=q.terms.reduce((a,b)=>a+b,0)%4;return result.slice(shift).concat(result.slice(0,shift))}
    function render(){
      board.replaceChildren();const answered=state.answers.length,waiting=state.awaiting,index=waiting?answered-1:answered;
      if(index===5){status.textContent=`${state.answers.reduce((n,x,i)=>n+Number(x===state.questions[i].answer),0)} / 5問正解`;offerCopy(`つぎの数は？${mode==='normal'?'':` ${labels[mode]}`} ${state.answers.reduce((n,x,i)=>n+Number(x===state.questions[i].answer),0)} / 5問正解\nhttps://game.kihamda.net/play-series.html`);return}
      const q=state.questions[index];status.textContent=`${index+1}問目 / 5問`;
      const sequence=document.createElement('p');sequence.className='series-sequence';sequence.textContent=`${q.terms.join('　')}　？`;board.append(sequence);
      if(!waiting){const hint=button(state.hints[index]?'ヒントを見る':'ヒントを使う',event=>{if(!state.hints[index]&&update(session.hint())){render();if(event.detail===0)board.querySelector('.series-choice')?.focus()}});hint.className='series-five-hint';hint.disabled=conflicted||state.hints[index];
      if(state.hints[index]){const text=document.createElement('p');text.className='series-hint';text.textContent=mode==='kiwami'?{和:'前の2つを足す',増分:'足す数が1ずつ増える',交互:'2つの数を交互に足す'}[q.rule]:q.hint;board.append(text)}}
      for(const value of choices(q)){const option=button(waiting?`${value}${value===q.answer?' 正解':value===state.answers[index]?' 選んだ':''}`:String(value),event=>{if(conflicted||waiting)return;if(update(session.answer(value))){markGameStarted();render();if(event.detail===0)board.querySelector('.series-next')?.focus()}});option.className='series-choice';option.dataset.value=String(value);option.setAttribute('aria-disabled',String(waiting||conflicted));}
      if(waiting){const feedback=document.createElement('p');feedback.className='series-feedback';feedback.setAttribute('role','status');feedback.textContent=`${state.answers[index]===q.answer?'正解！':'おしい！'} 答えは${q.answer}。${q.explanation}`;board.append(feedback);const next=button(index===4?'結果を見る':'次の問題',event=>{if(update(session.advance())){render();if(event.detail===0)(board.querySelector('.series-choice')||restart).focus()}});next.className='series-next';next.disabled=conflicted;}
    }
    seriesRestartGuard=()=>{if(conflicted)return;if(update(session.restart())){analyticsStarted=false;analyticsCleared=false;announcement.textContent='';copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';render()}};cleanup=()=>{seriesRestartGuard=null;modes.remove();refresh.remove()};showRecord();render();
  },
  shift() {
    const level=shiftDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    const modes=document.createElement('div');modes.className='shift-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.difficulty=value;option.setAttribute('aria-pressed',String(value===level));option.addEventListener('click',e=>{if(value===level)return;shiftDifficulty=value;start();if(e.detail===0)document.querySelector(`.shift-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}
    const descriptions={normal:gameCatalog.shift.instructions,easy:'行や列を動かして、1から4まで並べよう。',hard:'まん中の行と列を動かさず、1から9まで並べよう。',oni:'上の段に7・8・9を並べてから、17回以内に1から9まで並べよう。',kiwami:'行と列を交互に動かし、13回以内に1から9まで並べよう。'};instructions.textContent=descriptions[level];category.textContent='パズル';board.classList.add('shift');status.before(modes);
    const store={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value),removeItem:key=>window.localStorage.removeItem(key)};
    const session=shiftFive.makeSession(store,level,{index:level==='normal'?null:Math.floor(Math.random()*(level==='easy'?4:128)),normalStart:level==='normal'?generateShiftPuzzle().values.join(''):null,normalGenerator:()=>generateShiftPuzzle().values.join('')});const loaded=session.load();let warning=loaded.warning||null,conflicted=false,state=session.view();const size=state.puzzle.size;board.dataset.shiftSize=String(size);
    const refresh=document.createElement('button');refresh.type='button';refresh.className='shift-five-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);
    function showRecord(){record.hidden=!warning&&!conflicted&&state.wins===0;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':`クリア ${state.wins}回`;refresh.hidden=!conflicted}
    function update(result){if(!result.ok){conflicted=true;showRecord();render();return false}warning=result.warning||warning;state=session.view();showRecord();return true}
    const cells=[],controls=[];function move(axis,index){if(conflicted||state.state.finished)return;try{if(update(session.move(axis,index))){markGameStarted();const values=state.state.board,line=axis==='row'?[...values.slice(index*size,index*size+size)]:Array.from({length:size},(_,row)=>values[row*size+index]);announcement.textContent=`${index+1}${axis==='row'?'行':'列'} ${line.join('、')}`}}catch(e){announcement.textContent=e.message==='alternate axes'?'行と列を交互に動かしてね':'これ以上動かせないよ'}render()}
    for(let row=0;row<size;row++){for(let col=0;col<size;col++){const cell=document.createElement('span');cell.className='shift-cell';cell.setAttribute('role','img');cell.style.gridColumn=String(col+1);cell.style.gridRow=String(row+1);board.append(cell);cells.push(cell)}const control=button('→',()=>move('row',row));control.className='shift-control';control.style.gridColumn=String(size+1);control.style.gridRow=String(row+1);control.setAttribute('aria-label',`${row+1}行を右へ動かす`);controls.push({button:control,axis:'row',index:row})}
    for(let col=0;col<size;col++){const control=button('↓',()=>move('column',col));control.className='shift-control';control.style.gridColumn=String(col+1);control.style.gridRow=String(size+1);control.setAttribute('aria-label',`${col+1}列を下へ動かす`);controls.push({button:control,axis:'column',index:col})}
    const undo=button('戻す',()=>{if(update(session.back()))announcement.textContent='一手戻したよ';render()});undo.className='shift-undo';undo.style.gridColumn=String(size+1);undo.style.gridRow=String(size+1);undo.setAttribute('aria-label','一手戻す');
    function render(){const progress=state.state,count=progress.moves.length,last=progress.moves.at(-1)?.axis,cap=state.puzzle.cap;cells.forEach((cell,i)=>{cell.textContent=progress.board[i];cell.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${progress.board[i]}`)});for(const x of controls){const unavailable=conflicted||progress.finished||level==='hard'&&x.index===1;x.button.disabled=unavailable;x.button.setAttribute('aria-disabled',String(unavailable))}undo.disabled=conflicted||!count;undo.setAttribute('aria-disabled',String(undo.disabled));const direction=level==='kiwami'?(last?`次は${last==='row'?'列':'行'}`:'行か列を選ぼう'):level==='oni'?(progress.phase?'次は1から9':'まず上の段に7・8・9'):'';status.textContent=progress.finished?`クリア！ ${count}回で並べたよ`:cap===null?`${count}回 ${direction}`:`あと${cap-count}回 ${direction}`;if(progress.finished)offerCopy(`たてよこシフト ${labels[level]} ${count}回でクリア\nhttps://game.kihamda.net/play-shift.html`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}}
    shiftRestartGuard=()=>{if(conflicted)return;if(!update(session.restart()))return;announcement.textContent='';render()};cleanup=()=>{shiftRestartGuard=null;delete board.dataset.shiftSize;modes.remove();refresh.remove()};showRecord();render();
  },
  swap(reset) {
    const daily=params.get('mode')==='daily',date=daily?(swapDate??todayInTokyo()):null,level=swapDifficulty;
    const labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    const modes=document.createElement('div');modes.className='swap-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.difficulty=value;option.setAttribute('aria-pressed',String(value===level));option.addEventListener('click',e=>{if(value===level)return;swapDifficulty=value;start();if(e.detail===0)document.querySelector(`.swap-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}
    if(level==='normal'){games.swapLegacy(reset);status.before(modes);const previous=cleanup;cleanup=()=>{previous();modes.remove()};return}
    category.textContent=swapDate!==null?`チャレンジ ${date}`:daily?`今日のパズル ${date}`:'パズル';board.classList.add('swap');status.before(modes);
    const descriptions={easy:'数を入れ替えて、行と列の合計をそろえよう。',hard:'6回以内に入れ替えて、行と列の合計をそろえよう。',oni:'隣り合う数を入れ替えて、行と列の合計をそろえよう。',kiwami:'隣り合う数を横・縦交互に入れ替え、12回以内に合計をそろえよう。'};instructions.textContent=descriptions[level]+' 右と下は「いまの合計 / 目標」だよ。';
    const temporary=new Map(),store=swapDate!==null?{getItem:key=>temporary.get(key)??null,setItem:(key,value)=>temporary.set(key,value),removeItem:key=>temporary.delete(key)}:{getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value),removeItem:key=>window.localStorage.removeItem(key)};
    const session=swapFive.makeSession(store,level,{date,index:Math.floor(Math.random()*(level==='kiwami'||level==='oni'?128:level==='hard'?72:16))});let result=session.load(),warning=result.warning||null,conflicted=false,selected=null,state=session.view();if(reset&&result.ok){result=session.restart();state=session.view()}
    const size=Math.sqrt(state.puzzle.start.length);board.dataset.swapSize=String(size);
    const refresh=document.createElement('button');refresh.type='button';refresh.className='swap-five-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);
    function showRecord(){if(swapDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';return}record.hidden=!warning&&!conflicted&&state.plays===0;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':daily&&state.best!==undefined?`今日のベスト ${state.best}回`:`クリア ${state.wins}回`;refresh.hidden=!conflicted}
    function update(next){if(!next.ok){conflicted=true;showRecord();render();return false}warning=next.warning||warning;state=session.view();showRecord();return true}
    const cells=state.state.values.map((_,i)=>{const cell=button('',()=>{if(conflicted||state.state.finished)return;if(selected===null){selected=i;render();return}if(selected===i){selected=null;render();return}const before=selected;selected=null;try{if(update(session.move(before,i))){markGameStarted();announcement.textContent='入れ替えたよ'}}catch(e){announcement.textContent=e.message==='not adjacent'?'隣り合うマスを選んでね':e.message==='wrong direction'?'横と縦を交互に入れ替えてね':'これ以上入れ替えられないよ'}render()});cell.style.gridColumn=String(i%size+1);cell.style.gridRow=String(Math.floor(i/size)+1);return cell});
    const clues=state.puzzle.targets.map((_,i)=>{const clue=document.createElement('span');clue.className='swap-clue';clue.setAttribute('role','img');clue.style.gridColumn=String(i<size?size+1:i-size+1);clue.style.gridRow=String(i<size?i+1:size+1);board.append(clue);return clue});
    const undo=document.createElement('button');undo.type='button';undo.className='swap-five-undo';undo.textContent='一手戻す';undo.addEventListener('click',()=>{selected=null;if(update(session.back()))announcement.textContent='一手戻したよ';render()});board.after(undo);
    function render(){const progress=state.state,sums=swapFive.sums(progress.values),count=progress.moves.length,cap=state.puzzle.cap,last=progress.moves.at(-1)?.direction;cells.forEach((cell,i)=>{cell.textContent=String(progress.values[i]);cell.setAttribute('aria-pressed',String(selected===i));cell.setAttribute('aria-disabled',String(conflicted||progress.finished));cell.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${progress.values[i]}${selected===i?' 選択中':''}`)});clues.forEach((clue,i)=>{clue.textContent=`${sums[i]} / ${state.puzzle.targets[i]}`;clue.setAttribute('aria-label',`${i<size?`${i+1}行`:`${i-size+1}列`} 合計 ${sums[i]} 目標 ${state.puzzle.targets[i]}`);clue.classList.toggle('matched',sums[i]===state.puzzle.targets[i])});undo.disabled=conflicted||progress.finished||count===0;const next=level==='kiwami'?(last?`次は${last==='horizontal'?'縦':'横'}`:'横か縦を選ぼう'):'';status.textContent=progress.finished?`クリア！ ${count}回でそろえたよ`:cap!==null?`あと${cap-count}回 ${next}`:`${count}回 ${next}`;if(progress.finished)offerCopy(`たし算スワップ ${labels[level]}${daily?` ${date}`:''} ${count}回でクリア\nhttps://game.kihamda.net/play-swap.html${daily?`?mode=daily&difficulty=${level}&version=1&date=${date}`:''}`)}
    swapRestartGuard=()=>{if(conflicted)return;if(!update(session.restart()))return;selected=null;announcement.textContent='';copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';render()};cleanup=()=>{swapRestartGuard=null;delete board.dataset.swapSize;modes.remove();refresh.remove();undo.remove()};showRecord();render();
  },
  swapLegacy(reset) {

    const daily=params.get('mode')==='daily', date=daily?(swapDate??todayInTokyo()):null;
    category.textContent=swapDate!==null?`チャレンジ ${date}`:daily?`今日のパズル ${date}`:'パズル';board.classList.add('swap');
    if(swapDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}
    let puzzle=daily?generateDailySwap(date):generateSwapPuzzle();
    const validPermutation=a=>Array.isArray(a)&&a.length===9&&a.every(n=>Number.isInteger(n)&&n>=1&&n<=9)&&new Set(a).size===9;
    const validDaily=saved=>validPermutation(saved.values)&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;
    const storage=daily&&swapDate===null?dailyStorage('swap',date,validDaily):null;
    const normalKey='kihamda-swap-normal-v1';
    let normalSnapshot=null, normalOffline=false, wins=0;
    if(!daily){
      try {
        normalSnapshot=localStorage.getItem(normalKey);
        if(normalSnapshot!==null){
          const saved=JSON.parse(normalSnapshot);
          if(saved.version!==1||!validPermutation(saved.goal)||!validPermutation(saved.values)||!Number.isSafeInteger(saved.moves)||saved.moves<0||!Number.isSafeInteger(saved.wins)||saved.wins<0)throw Error('invalid record');
          puzzle={goal:saved.goal,targets:swapSums(saved.goal),values:saved.values};wins=saved.wins;
        }
      } catch(_){normalOffline=true;showStorageUnavailable();}
    }
    const targets=puzzle.targets, values=puzzle.values;
    let selected=null,moves=0,won=false;
    if(!daily&&!normalOffline&&normalSnapshot!==null)moves=JSON.parse(normalSnapshot).moves;
    function saveNormal(){
      if(normalOffline)return true;
      try {
        if(localStorage.getItem(normalKey)!==normalSnapshot)return false;
        const raw=JSON.stringify({version:1,goal:puzzle.goal,values,moves,wins});
        localStorage.setItem(normalKey,raw);normalSnapshot=raw;
      } catch(_){normalOffline=true;showStorageUnavailable();}
      return true;
    }
    if(!daily&&!saveNormal()){recoverDailyConflict();return;}
    if(storage){
      if(reset)storage.clear();
      const saved=storage.load();
      if(saved && validDaily(saved)){values.splice(0,9,...saved.values);moves=saved.moves;}
    }
    const cells=values.map((_,i)=>{
      const cell=button('',()=>{
        if(won)return;
        if(selected===null){selected=i;}
        else if(selected===i){selected=null;}
        else {
          [values[selected],values[i]]=[values[i],values[selected]];selected=null;moves++;
          if(storage && !storage.save({values:[...values],moves})){recoverDailyConflict();return;}
          if(!daily){if(swapSums(values).every((sum,index)=>sum===targets[index]))wins++;if(!saveNormal()){recoverDailyConflict();return;}}
          markGameStarted();
        }
        render();
      });
      cell.style.gridColumn=String(i%3+1);cell.style.gridRow=String(Math.floor(i/3)+1);
      return cell;
    });
    const clues=targets.map((_,i)=>{
      const clue=document.createElement('span');clue.className='swap-clue';clue.setAttribute('role','img');
      clue.style.gridColumn=String(i<3?4:i-2);clue.style.gridRow=String(i<3?i+1:4);
      board.append(clue);return clue;
    });
    function render() {
      const sums=swapSums(values);won=sums.every((sum,i)=>sum===targets[i]);
      cells.forEach((cell,i)=>{
        cell.textContent=String(values[i]);cell.setAttribute('aria-pressed',String(selected===i));cell.setAttribute('aria-disabled',String(won));
        cell.setAttribute('aria-label',`${Math.floor(i/3)+1}行${i%3+1}列 ${values[i]}${selected===i?' 選択中':''}`);
      });
      clues.forEach((clue,i)=>{
        clue.textContent=`${sums[i]} / ${targets[i]}`;
        clue.setAttribute('aria-label',`${i<3?`${i+1}行`:`${i-2}列`} 合計 ${sums[i]} 目標 ${targets[i]}`);
        clue.classList.toggle('matched',sums[i]===targets[i]);
      });
      status.textContent=won?`クリア！ ${moves}回でそろえたよ`:selected===null?`${moves}回　マスを2つ選んでね`:`${moves}回　入れ替えるマスを選んでね`;
      const best=daily&&swapDate===null?legacyDailyBest('swap',date,won?moves:null):null;
      if(!document.body.classList.contains('storage-unavailable')){
        if(daily&&best!==null){record.hidden=false;record.textContent=`今日のベスト ${best}回`;}
        else if(!daily&&wins){record.hidden=false;record.textContent=`クリア ${wins}回`;}
      }
      if(won)offerCopy(`たし算スワップ${swapDate!==null?' ふつう':''}${daily?` ${date}`:''} ${moves}回でクリア\nhttps://game.kihamda.net/play-swap.html${daily?`?mode=daily&difficulty=normal&version=1&date=${date}`:''}`);
    }
    if(!daily){
      swapRestartGuard=()=>{
        if(!normalOffline){try{if(localStorage.getItem(normalKey)!==normalSnapshot){recoverDailyConflict();return;}}catch(_){normalOffline=true;showStorageUnavailable();}}
        puzzle=generateSwapPuzzle();values.splice(0,9,...puzzle.values);moves=0;
        if(!saveNormal()){recoverDailyConflict();return;}
        start();
      };
      cleanup=()=>{swapRestartGuard=null;};
    }
    render();
  },
  balance(reset) {
    const daily=params.get('mode')==='daily',date=daily?(balanceDate??todayInTokyo()):null,level=balanceDifficulty;
    const configs={easy:[3,null],normal:[4,null],hard:[4,5],oni:[5,8],kiwami:[4,11]},[size,limit]=configs[level];
    category.textContent=balanceDate!==null?`チャレンジ ${date}`:daily?`今日のパズル ${date}`:'推理';board.classList.add('balance');board.style.setProperty('--balance-columns',size);
    const labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'},names=['まる','さんかく','ひし形','しかく','ほし'],symbols=['●','▲','◆','■','★'];
    if(daily&&level==='normal'){
      games.balanceLegacy(reset);const modes=document.createElement('div');modes.className='balance-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
      for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.difficulty=value;option.setAttribute('aria-pressed',String(value===level));option.addEventListener('click',e=>{if(value===level)return;balanceDifficulty=value;start();if(e.detail===0)document.querySelector(`.balance-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);const previousCleanup=cleanup;cleanup=()=>{previousCleanup();modes.remove();board.style.removeProperty('--balance-columns')};return;
    }
    const descriptions={easy:'形を2つずつくらべて、軽い順に3つ並べよう。',normal:gameCatalog.balance.instructions,hard:'5回以内にくらべて、軽い順に4つ並べよう。',oni:'8回以内にくらべて、軽い順に5つ並べよう。隣り合う形はすべてくらべてね。',kiwami:'11回以内に4つを並べよう。くらべた結果は最大1回だけ逆になるよ。'};
    instructions.textContent=descriptions[level];
    const modes=document.createElement('div');modes.className='balance-five-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.textContent=label;option.dataset.difficulty=value;option.setAttribute('aria-pressed',String(value===level));option.addEventListener('click',e=>{if(value===level)return;balanceDifficulty=value;start();if(e.detail===0)document.querySelector(`.balance-five-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);
    const temporary=new Map(),store=balanceDate!==null?{getItem:key=>temporary.get(key)??null,setItem:(key,value)=>temporary.set(key,value),removeItem:key=>temporary.delete(key)}:{getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value),removeItem:key=>window.localStorage.removeItem(key)};
    const session=makeBalanceSession(store,level,{date});let result=session.load();if(reset&&result.ok)result=session.restart();let state=session.view(),warning=result.warning||null,conflicted=result.reason==='conflict',mode='compare',selected=[];
    const refresh=document.createElement('button');refresh.type='button';refresh.className='balance-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);
    function showRecord(){if(balanceDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';return}record.hidden=!warning&&!conflicted&&state.plays===0;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':state.plays?`正解 ${state.wins} / ${state.plays}回`:'';refresh.hidden=!conflicted}
    function update(result){if(!result.ok){conflicted=true;showRecord();render();return false}warning=result.warning||warning;state=session.view();showRecord();return true}
    const compareMode=button('くらべる',()=>{mode='compare';selected=[];render()}),answerMode=button('順番を選ぶ',()=>{mode='answer';selected=[];render()});compareMode.className=answerMode.className='balance-mode';
    const prompt=document.createElement('p');prompt.className='balance-prompt';board.append(prompt);
    const choices=symbols.slice(0,size).map((symbol,i)=>{const b=button(symbol,()=>{if(conflicted||state.state.finished)return;if(mode==='compare'){
      if(selected.includes(i))selected=[];else if(!selected.length)selected=[i];else{const first=selected[0];selected=[];if(!update(session.weigh(first,i)))return;markGameStarted();const item=limit===null?state.state.history.find(x=>x.a===first&&x.b===i||x.a===i&&x.b===first):state.state.history.at(-1);announcement.textContent=`${names[item.lighter]} が軽い。${names[item.lighter===item.a?item.b:item.a]} が重い。`}
    }else{const answer=[...state.state.answer],at=answer.indexOf(i);if(at>=0)answer.splice(at,1);else answer.push(i);if(!update(session.setAnswer(answer)))return;markGameStarted();announcement.textContent=answer.length?`軽い順：${answer.map(x=>names[x]).join(' → ')}`:'選択を解除したよ'}render()});b.className='balance-choice';b.setAttribute('aria-label',names[i]);return b});
    const submit=button('答える',e=>{if(conflicted||state.state.finished||state.state.answer.length!==size)return;if(level==='oni'&&!state.state.answer.slice(1).every((b,i)=>state.state.history.some(x=>x.a===state.state.answer[i]&&x.b===b||x.a===b&&x.b===state.state.answer[i]))){announcement.textContent='並べた順に隣り合う形をすべてくらべてね';prompt.textContent=announcement.textContent;return}if(!update(session.finish()))return;markGameStarted();announcement.textContent='';render();if(e?.detail===0)restart.focus()});submit.className='balance-submit';
    const history=document.createElement('ul');history.className='balance-history';history.tabIndex=-1;history.setAttribute('aria-label','比較した結果');board.append(history);
    function render(){const progress=state.state,finished=progress.finished,exhausted=limit!==null&&progress.count>=limit;compareMode.hidden=answerMode.hidden=finished;compareMode.disabled=conflicted||exhausted;answerMode.disabled=conflicted;compareMode.setAttribute('aria-pressed',String(mode==='compare'));answerMode.setAttribute('aria-pressed',String(mode==='answer'));if(exhausted&&mode==='compare'){mode='answer';compareMode.setAttribute('aria-pressed','false');answerMode.setAttribute('aria-pressed','true')}
      prompt.hidden=finished;prompt.textContent=mode==='compare'?(selected.length?`${names[selected[0]]} とくらべる形を選ぼう`:'くらべる形を2つ選ぼう'):(progress.answer.length?`軽い順：${progress.answer.map(i=>names[i]).join(' → ')}`:`軽い順に${size}つ選ぼう`);
      choices.forEach((b,i)=>{b.hidden=finished;b.disabled=conflicted;b.setAttribute('aria-pressed',String((mode==='compare'?selected:progress.answer).includes(i)))});submit.hidden=finished||mode!=='answer';submit.disabled=conflicted||progress.answer.length!==size;
      history.replaceChildren();history.tabIndex=progress.history.length?0:-1;const shown=new Set();for(const item of progress.history){const pair=[item.a,item.b].sort().join('-');if(level==='normal'&&shown.has(pair))continue;shown.add(pair);const li=document.createElement('li');li.textContent=`${names[item.lighter]} が軽い → ${names[item.lighter===item.a?item.b:item.a]} が重い`;history.append(li)}
      if(finished){const won=progress.answer.every((v,i)=>v===state.puzzle.order[i]);status.textContent=won?`正解！ ${progress.count}回くらべたよ`:`おしい！ 答え：${state.puzzle.order.map(i=>names[i]).join(' → ')}（${progress.count}回）`;if(won)offerCopy(`くらべて順番${level==='normal'?'':` ${labels[level]}`}${daily?` ${date}`:''} ${progress.count}回で正解\nhttps://game.kihamda.net/play-balance.html${daily?`?mode=daily&difficulty=${level}&version=1&date=${date}`:''}`)}
      else status.textContent=limit===null?`${progress.count}回くらべたよ`:`あと ${limit-progress.count}回くらべられるよ`;
    }
    balanceRestartGuard=()=>{if(conflicted)return;if(!update(session.restart()))return;mode='compare';selected=[];announcement.textContent='';copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';render()};
    cleanup=()=>{balanceRestartGuard=null;modes.remove();refresh.remove();board.style.removeProperty('--balance-columns')};showRecord();render();
  },

  balanceLegacy(reset) {
    const daily=params.get('mode')==='daily', date=daily?(balanceDate??todayInTokyo()):null;
    category.textContent=balanceDate!==null?`チャレンジ ${date}`:daily?`今日のパズル ${date}`:'推理';board.classList.add('balance');
    if(balanceDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}
    const symbols=['●','▲','◆','■'], names=['まる','さんかく','ひし形','しかく'];
    const order=daily?generateDailyBalance(date):shuffle([0,1,2,3]), comparisons=new Map(), selected=[], answer=[];
    const validIndex=i=>Number.isInteger(i)&&i>=0&&i<4;
    const validDaily=saved=>Array.isArray(saved.pairs) && saved.pairs.length<=6 && saved.pairs.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(validIndex)&&pair[0]!==pair[1]) && new Set(saved.pairs.map(pair=>[...pair].sort().join('-'))).size===saved.pairs.length && Array.isArray(saved.answer) && saved.answer.length<=4 && saved.answer.every(validIndex) && new Set(saved.answer).size===saved.answer.length && Number.isSafeInteger(saved.count) && saved.count>=saved.pairs.length && typeof saved.finished==='boolean' && (!saved.finished||saved.answer.length===4);
    const storage=daily&&balanceDate===null?dailyStorage('balance',date,validDaily):null;
    let mode='compare', count=0, finished=false;
    function comparison(first,second) {
      const light=order.indexOf(first)<order.indexOf(second)?first:second, heavy=light===first?second:first;
      comparisons.set([first,second].sort().join('-'),`${names[light]} が軽い → ${names[heavy]} が重い`);
      return `${names[light]} が軽い。${names[heavy]} が重い。`;
    }
    if(storage){
      if(reset)storage.clear();
      const saved=storage.load();
      if(saved && validDaily(saved)) {
        saved.pairs.forEach(pair=>comparison(...pair));answer.push(...saved.answer);count=saved.count;finished=saved.finished;
      }
    }
    function save() {return !storage || storage.save({pairs:[...comparisons.keys()].map(key=>key.split('-').map(Number)),answer:[...answer],count,finished});}
    function finishText(){return answer.every((value,i)=>value===order[i])?`正解！ ${count}回くらべたよ`:`おしい！ 答え：${order.map(i=>names[i]).join(' → ')}（${count}回）`;}
    function offerBalanceCopy(){if(answer.every((value,i)=>value===order[i]))offerCopy(`くらべて順番${daily?` ${date}`:''} ${count}回で正解\nhttps://game.kihamda.net/play-balance.html${daily?`?mode=daily&difficulty=normal&version=1&date=${date}`:''}`);}

    const compareMode=button('くらべる',()=>{mode='compare';selected.length=0;render();});
    const answerMode=button('順番を選ぶ',()=>{mode='answer';selected.length=0;render();});
    compareMode.className=answerMode.className='balance-mode';
    const prompt=document.createElement('p');prompt.className='balance-prompt';board.append(prompt);
    const choices=symbols.map((symbol,i)=>{
      const b=button(symbol,()=>{
        if(finished)return;
        if(mode==='compare'){
          if(selected.includes(i)) selected.length=0;
          else if(!selected.length) selected.push(i);
          else {
            const first=selected.pop();
            announcement.textContent=comparison(first,i);count++;
            if(!save()){recoverDailyConflict();return;}
            markGameStarted();
          }
        } else {
          const at=answer.indexOf(i);
          if(at>=0)answer.splice(at,1);else if(answer.length<4)answer.push(i);
          if(!save()){recoverDailyConflict();return;}
          markGameStarted();
          announcement.textContent=answer.length?`軽い順：${answer.map(value=>names[value]).join(' → ')}`:'選択を解除したよ';
        }
        render();
      });
      b.className='balance-choice';b.setAttribute('aria-label',names[i]);return b;
    });
    const submit=button('答える',e=>{
      if(finished||answer.length!==4)return;
      finished=true;
      if(!save()){recoverDailyConflict();return;}
      markGameStarted();announcement.textContent='';
      render();if(e?.detail===0)restart.focus();
    });submit.className='balance-submit';
    const history=document.createElement('ul');history.className='balance-history';history.setAttribute('aria-label','比較した結果');board.append(history);
    function render(){
      compareMode.hidden=answerMode.hidden=finished;
      compareMode.setAttribute('aria-pressed',String(mode==='compare'));answerMode.setAttribute('aria-pressed',String(mode==='answer'));
      prompt.hidden=finished;
      prompt.textContent=mode==='compare'?(selected.length?`${names[selected[0]]} とくらべる形を選ぼう`:'くらべる形を2つ選ぼう'):(answer.length?`軽い順：${answer.map(i=>names[i]).join(' → ')}`:'軽い順に4つ選ぼう');
      choices.forEach((b,i)=>{b.hidden=finished;b.setAttribute('aria-pressed',String((mode==='compare'?selected:answer).includes(i)));});
      submit.hidden=finished||mode!=='answer';submit.disabled=answer.length!==4;
      history.replaceChildren();for(const text of comparisons.values()){const li=document.createElement('li');li.textContent=text;history.append(li);}
      const best=daily&&balanceDate===null?legacyDailyBest('balance',date,finished?Number(answer.every((value,i)=>value===order[i])):null):null;
      if(best!==null&&!document.body.classList.contains('storage-unavailable')){record.hidden=false;record.textContent=best?'今日のベスト 正解':'今日のベスト 不正解';}
      if(!finished)status.textContent=`${count}回くらべたよ`;
      else {status.textContent=finishText();offerBalanceCopy();}
    }
    render();
  },
  code(reset) {
    category.textContent='推理';board.classList.add('code');status.setAttribute('aria-live','off');
    const mode=codeDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    const config={easy:[3,2,false,4,'both'],normal:[4,3,false,6,'both'],hard:[5,4,false,6,'both'],oni:[4,4,true,10,'exact'],kiwami:[5,4,true,16,'parity']}[mode];
    const [alphabet,length,repeats,limit,clue]=config;
    const modes=document.createElement('div');modes.className='lights-modes code-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(mode===value));option.addEventListener('click',event=>{if(value===mode)return;codeDifficulty=value;start();if(event.detail===0)document.querySelector(`.code-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}status.before(modes);
    const symbols=['●','▲','◆','■','★'],names=['まる','さんかく','ひし形','しかく','ほし'];
    instructions.textContent=mode==='normal'?gameCatalog.code.instructions:clue==='parity'?'同じ形を使えるよ。位置が合う数の偶数・奇数を手がかりに4つ当てよう。0個も偶数だよ。':clue==='exact'?'同じ形を使えるよ。位置も同じ数を手がかりに4つ当てよう。':`${alphabet}種類から${length}つ選ぼう。同じ形は使えないよ。`;
    const factory=()=>repeats?Array.from({length},()=>Math.floor(Math.random()*alphabet)):shuffle(Array.from({length:alphabet},(_,i)=>i)).slice(0,length);
    const store={getItem:key=>window.localStorage.getItem(key),setItem:(key,value)=>window.localStorage.setItem(key,value),removeItem:key=>window.localStorage.removeItem(key)};
    const adapter=gameAdapter(store,mode,{alphabet,length,repeats,limit},factory);let loadResult=adapter.load();if(reset&&loadResult.ok)loadResult=adapter.restart();
    let state=adapter.view(),answer=state.session.answer,selection=[],attempts=state.session.attempts.map(score),finished=state.session.scored,conflicted=loadResult.reason==='conflict',warning=loadResult.warning||null;
    function score(values){const exact=values.filter((value,i)=>answer[i]===value).length,counts=Array(alphabet).fill(0),used=Array(alphabet).fill(0);answer.forEach(x=>counts[x]++);values.forEach(x=>used[x]++);return {values:[...values],exact,present:counts.reduce((n,x,i)=>n+Math.min(x,used[i]),0)-exact}}
    board.after(record);const refresh=document.createElement('button');refresh.type='button';refresh.className='code-refresh';refresh.textContent='最新の記録を読み込む';refresh.hidden=true;refresh.addEventListener('click',()=>start());record.after(refresh);
    function showRecord(){record.hidden=!warning&&!conflicted&&state.games===0;record.textContent=conflicted?'別のタブで更新されたよ。最新の記録を読み込んでね。':warning?'このブラウザでは記録を保存できないよ':state.games?`正解 ${state.wins} / ${state.games}回${state.best===null?'':`・最少 ${state.best}回`}`:'';refresh.hidden=!conflicted}
    showRecord();
    const selected=document.createElement('p');selected.className='code-selected';selected.setAttribute('aria-live','polite');board.append(selected);board.style.setProperty('--code-columns',alphabet);
    const choices=symbols.slice(0,alphabet).map((symbol,i)=>{const b=button(symbol,()=>{if(finished||conflicted)return;const index=selection.indexOf(i);if(!repeats&&index>=0)selection.splice(index,1);else if(selection.length<length)selection.push(i);render()});b.className='code-choice';b.setAttribute('aria-label',names[i]);return b});
    const undo=button('1つ戻す',()=>{if(!finished&&!conflicted){selection.pop();render()}});undo.className='code-undo';
    const submit=button('答える',e=>{
      if(finished||conflicted||selection.length!==length)return;
      const attempt=score(selection),result=adapter.play([...selection]);
      if(!result.ok){conflicted=true;showRecord();render();return}
      markGameStarted();warning=result.warning||warning;state=adapter.view();attempts.push(attempt);selection.length=0;finished=state.session.scored;showRecord();render();
      const detail=clue==='parity'?`位置が同じ数：${attempt.exact%2?'奇数':'偶数'}`:clue==='exact'?`位置も同じ ${attempt.exact}`:`位置も同じ ${attempt.exact}、形だけ同じ ${attempt.present}`;announcement.textContent=`${detail}。${status.textContent}`;if(e?.detail===0)(finished?restart:choices[0]).focus();
    });submit.className='code-submit';
    const history=document.createElement('ol');history.className='code-history';history.setAttribute('aria-label','回答の履歴');history.tabIndex=-1;board.append(history);
    function render(){selected.hidden=finished;selected.textContent=selection.length?`選んだ順：${selection.map(i=>names[i]).join('・')}`:`形を${length}つ選んでね`;choices.forEach((b,i)=>{b.hidden=finished;b.disabled=finished||conflicted||(selection.length===length&&(repeats||!selection.includes(i)));repeats?b.removeAttribute('aria-pressed'):b.setAttribute('aria-pressed',String(selection.includes(i)))});undo.hidden=finished;undo.disabled=conflicted||selection.length===0;submit.hidden=finished;submit.disabled=conflicted||selection.length!==length;history.replaceChildren();history.tabIndex=attempts.length?0:-1;for(const attempt of attempts){const li=document.createElement('li'),feedback=clue==='parity'?`位置が同じ数：${attempt.exact%2?'奇数':'偶数'}`:clue==='exact'?`位置も同じ ${attempt.exact}`:`位置も同じ ${attempt.exact}、形だけ同じ ${attempt.present}`;li.textContent=`${attempt.values.map(i=>names[i]).join('・')}：${feedback}`;history.append(li)}status.textContent=finished?(attempts.at(-1).exact===length?`正解！ ${attempts.length}回で当てたよ`:`答えは ${answer.map(i=>names[i]).join('・')} だったよ`):`あと ${limit-attempts.length}回`}
    codeRestartGuard=()=>{if(conflicted)return;const result=adapter.restart();if(!result.ok){conflicted=true;showRecord();render();return}warning=result.warning||warning;state=adapter.view();answer=state.session.answer;selection=[];attempts=[];finished=false;analyticsStarted=false;analyticsCleared=false;announcement.textContent='';showRecord();render()};
    cleanup=()=>{codeRestartGuard=null;modes.remove();refresh.remove();status.after(record);board.style.removeProperty('--code-columns')};render();
  },
  recall() {
    const mode=recallDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    category.textContent='記憶';document.body.classList.add('recall-mode');board.classList.add('recall');
    const heading=document.querySelector('.play-heading'),headingContent=instructions.parentElement;heading.after(instructions);
    const modes=document.createElement('div');modes.className='lights-modes recall-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(mode===value));option.addEventListener('click',event=>{if(value===mode)return;recallDifficulty=value;start();if(event.detail===0)document.querySelector(`.recall-modes [data-difficulty="${value}"]`)?.focus()});modes.append(option)}
    status.before(modes);board.after(record);
    const symbols=['●','▲','◆','■'],names=['まる','さんかく','ひし形','しかく'],recordKey=`kihamda-recall-v2-${mode}`;
    const descriptions={easy:'覚えた形を、後ろから押そう。',normal:gameCatalog.recall.instructions,hard:'後ろから、次の形に変えて押そう。まる→さんかく→ひし形→しかく→まる。',oni:'偶数番目を後ろから、次に奇数番目を後ろから押そう。',kiwami:'同じ形は最後だけ残す。逆順にして、それぞれ次の形へ。まる→さんかく→ひし形→しかく→まる。'};
    instructions.textContent=descriptions[mode];
    const sequence=[];
    function extend(){const previous=sequence.at(-1),choice=Math.floor(Math.random()*(sequence.length?3:4));sequence.push(sequence.length&&choice>=previous?choice+1:choice)}
    const first={easy:2,normal:3,hard:3,oni:4,kiwami:6}[mode],last={easy:3,normal:5,hard:5,oni:6,kiwami:8}[mode];
    if(mode==='kiwami'){
      const initial=[0,1,2,3];for(let i=3;i>0;i--){const j=Math.floor(Math.random()*(i+1));[initial[i],initial[j]]=[initial[j],initial[i]]}sequence.push(...initial);while(sequence.length<first)extend();
      for(let i=sequence.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[sequence[i],sequence[j]]=[sequence[j],sequence[i]]}
    }else for(let i=0;i<first;i++)extend();
    let position=0,mistakes=0,phase='preview',expected=[];
    function readBest(){const raw=localStorage.getItem(recordKey),value=Number(raw);return raw!==null&&raw.trim()&&Number.isSafeInteger(value)&&value>=0?value:null}
    function displayBest(){try{const best=readBest();record.hidden=best===null;record.textContent=best===null?'':`最少の間違い ${best}回`}catch(_){record.hidden=false;record.textContent='記録を読み込めないため、保存できない場合があるよ。'}}
    function saveBest(){try{const best=readBest();if(best===null||mistakes<best)localStorage.setItem(recordKey,String(mistakes));displayBest()}catch(_){record.hidden=false;record.textContent='記録を保存できなかったよ'}}
    displayBest();
    const ready=button('覚えた',e=>{
      if(phase==='complete'){start();if(e?.detail===0)board.querySelector('.recall-ready').focus();return}
      if(phase!=='preview')return;
      expected=recallAnswer(mode,sequence);phase='input';position=0;ready.hidden=true;choices.forEach(b=>b.disabled=false);
      status.textContent=`順に押そう　0 / ${expected.length}`;if(e?.detail===0)choices[0].focus();
    });ready.className='recall-ready';
    const choices=symbols.map((symbol,i)=>{
      const b=button(symbol,e=>{
        if(phase!=='input')return;
        markGameStarted();
        if(i!==expected[position]){mistakes++;showPreview(true);if(e?.detail===0)ready.focus();return}
        position++;
        if(position<expected.length){status.textContent=`順に押そう　${position} / ${expected.length}`;return}
        if(sequence.length<last){extend();showPreview(false);if(e?.detail===0)ready.focus();return}
        phase='complete';choices.forEach(item=>item.disabled=true);ready.hidden=false;ready.textContent='もう一度';
        status.textContent=`クリア！ 間違い ${mistakes}回`;saveBest();if(e?.detail===0)ready.focus();
      });b.setAttribute('aria-label',names[i]);return b;
    });
    function showPreview(retry){phase='preview';ready.hidden=false;ready.textContent='覚えた';choices.forEach(b=>b.disabled=true);status.textContent=`${retry?'もう一度覚えよう':'覚えよう'}：${sequence.map(i=>names[i]).join('・')}`}
    cleanup=()=>{modes.remove();status.after(record);headingContent.append(instructions);document.body.classList.remove('recall-mode')};showPreview(false);
  },
  timing() {
    const mode=timingDifficulty,labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    const recordKey=`kihamda-timing-v2-${mode}`;category.textContent='時間感覚';document.body.classList.add('timing-mode');board.classList.add('timing');
    const heading=document.querySelector('.play-heading'),headingContent=instructions.parentElement;heading.after(instructions);
    let clues,session,sequence;
    function newChallenge(){
      const pools=mode==='oni'||mode==='kiwami'?timingChallengePools():null;
      const intervals=mode==='kiwami'?pools.kiwami[Math.floor(Math.random()*pools.kiwami.length)]:[];
      clues=intervals.map((value,i)=>value+intervals[(i+1)%intervals.length]);
      sequence=mode==='oni'?pools.oni[Math.floor(Math.random()*pools.oni.length)]:[];
      session=timingCreateSession(mode,mode==='oni'?sequence:clues);
    }
    newChallenge();
    const modes=document.createElement('div');modes.className='lights-modes timing-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(value===mode));b.addEventListener('click',event=>{if(value===mode)return;timingDifficulty=value;start();if(event.detail===0)document.querySelector(`.timing-modes [data-difficulty="${value}"]`)?.focus()});modes.append(b)}status.before(modes);modes.after(board);
    const seconds=n=>String(n/1000);
    const format=n=>(Math.round(n/10)/100).toFixed(2);
    function showRules(){const rules={easy:'3秒を目安にストップしよう。',normal:gameCatalog.timing.instructions,hard:'最初に1〜2秒を作り、次は2倍、最後は3倍にしよう。'};instructions.textContent=mode==='oni'?`${sequence.map(seconds).join('、')}秒の間隔を覚えて、逆順に作ろう。`:mode==='kiwami'?`A+B=${seconds(clues[0])}、B+C=${seconds(clues[1])}、C+D=${seconds(clues[2])}、D+E=${seconds(clues[3])}、E+A=${seconds(clues[4])}秒。Aから順に区間を作ろう。`:rules[mode]}
    showRules();
    const progress=document.createElement('progress');progress.max=3000;progress.value=0;progress.hidden=true;progress.setAttribute('aria-label','3秒までの目安');
    let frame=0,startedAt=0;
    function stopProgress(){cancelAnimationFrame(frame);progress.hidden=true;progress.value=0}
    function tick(now){progress.value=Math.min(3000,Math.max(0,now-startedAt));if(progress.value<3000)frame=requestAnimationFrame(tick)}
    function readBest(){const raw=localStorage.getItem(recordKey),value=Number(raw);return raw!==null&&raw.trim()&&Number.isFinite(value)&&value>=0?value:null}
    function showBest(){try{const best=readBest();record.hidden=best===null;record.textContent=best===null?'':`差の合計のベスト ${format(best)}秒`}catch(_){record.hidden=false;record.textContent='記録を読み込めないため、保存できない場合があるよ。'}}
    function saveBest(value){try{const old=readBest();if(old===null||value<old)localStorage.setItem(recordKey,String(value));showBest()}catch(_){record.hidden=false;record.textContent='記録を保存できなかったよ'}}
    showBest();
    const control=button('スタート',()=>{
      const current=session.snapshot();
      if(current.result?.state==='complete'){
        analyticsStarted=false;analyticsCleared=false;newChallenge();showRules();
        if(mode==='oni'||mode==='kiwami'){copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;control.textContent='スタート';status.textContent='スタートを押してね';return}
      }
      if(!session.snapshot().running){
        copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';
        markGameStarted();startedAt=performance.now();session.start(startedAt);
        if(mode==='oni'){instructions.style.minHeight=`${instructions.getBoundingClientRect().height}px`;instructions.textContent='覚えた間隔を逆順に作ろう。'}
        if(mode==='easy'){progress.hidden=false;frame=requestAnimationFrame(tick)}
        control.textContent='ストップ';status.textContent=`${session.snapshot().intervals.length+1}区間目を計測中`;return;
      }
      stopProgress();const result=session.stop(performance.now());
      if(result.state==='invalid-reference'){control.textContent='スタート';status.textContent='最初は1〜2秒でやり直そう';return}
      const snapshot=session.snapshot(),last=snapshot.intervals.at(-1),difference=result.differences.at(-1);
      control.textContent=result.state==='complete'?'もう一度':'次の区間';
      status.textContent=`${snapshot.intervals.length}区間目 ${format(last)}秒　差 ${format(difference)}秒${result.state==='complete'?`　完了・差の合計 ${format(result.totalError)}秒`:''}`;
      if(result.state==='complete'){
        saveBest(result.totalError);showRules();
        const times=snapshot.intervals.map(format).join('、');
        const condition=mode==='kiwami'?`（A+B=${seconds(clues[0])}、B+C=${seconds(clues[1])}、C+D=${seconds(clues[2])}、D+E=${seconds(clues[3])}、E+A=${seconds(clues[4])}秒）`:mode==='oni'?`（提示 ${sequence.map(seconds).join('、')}秒）`:'';
        const text=`5秒ぴったり ${labels[mode]} ${times}秒${condition}（差の合計 ${format(result.totalError)}秒）\nhttps://game.kihamda.net/play-timing.html`;
        offerCopy(text);
      }
    });
    board.append(progress);status.textContent='スタートを押してね';
    const cancel=()=>{if(document.hidden&&(session.snapshot().running||(session.snapshot().intervals.length&&session.snapshot().result?.state!=='complete'))){stopProgress();session.cancel();showRules();control.textContent='スタート';status.textContent='計測を中止したよ'}};
    document.addEventListener('visibilitychange',cancel);
    cleanup=()=>{stopProgress();modes.remove();instructions.style.minHeight='';headingContent.append(instructions);document.body.classList.remove('timing-mode');document.querySelector('#grid-keyboard-help').after(board);document.removeEventListener('visibilitychange',cancel)};
  },
  lights(reset) {
    if(params.get('mode')==='daily'&&lightsDifficulty!=='legacy'&&!lightsTemporary&&lightsDate===null)return lightsFive(reset);
    const daily=params.get('mode')==='daily',size=lightsDifficulty==='kiwami'?5:4;
    let cells=Array(size*size).fill(false),moves=0,progress=null,dailyDate=null;
    const toggle=i=>{const x=i%size,y=Math.floor(i/size);for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a>=0&&a<size&&b>=0&&b<size)cells[b*size+a]=!cells[b*size+a]}};
    const group=document.createElement('div');group.className='lights-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
    for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===lightsDifficulty));option.addEventListener('click',event=>{if(value===lightsDifficulty)return;lightsDifficulty=value;start();if(event.detail===0)document.querySelector(`.lights-modes [data-difficulty="${value}"]`)?.focus()});group.append(option)}
    status.before(group);
    let legacyButton=null,notice=null;
    if(daily){
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),part=type=>parts.find(item=>item.type===type).value;
      const date=lightsDate??`${part('year')}-${part('month')}-${part('day')}`;dailyDate=date;category.textContent=lightsDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;
      if(lightsDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}
      let oldRecord=false;try{for(const key of ['kihamda-daily-lights','kihamda-daily-lights-previous']){const raw=localStorage.getItem(key);if(raw===null)continue;try{if(JSON.parse(raw)?.date===date)oldRecord=true}catch(_){oldRecord=true}}}catch(_){oldRecord=true}
      if(lightsDate===null&&(oldRecord||lightsDifficulty==='legacy')){legacyButton=document.createElement('button');legacyButton.type='button';legacyButton.className='circuit-legacy';legacyButton.textContent=lightsDifficulty==='legacy'?'ふつうに戻る':'以前の問題を開く';legacyButton.addEventListener('click',event=>{lightsDifficulty=lightsDifficulty==='legacy'?'normal':'legacy';start();if(event.detail===0)(lightsDifficulty==='legacy'?document.querySelector('.circuit-legacy'):document.querySelector('.lights-modes [data-difficulty="normal"]'))?.focus()});board.after(legacyButton)}
      if(lightsVersion===null&&lightsRequested==='normal'&&lightsDifficulty==='normal'){notice=document.createElement('details');notice.className='circuit-notice';const summary=document.createElement('summary');summary.textContent='以前のリンクについて';const text=document.createElement('p');text.textContent='以前の共有リンクでは、今の「ふつう」が開くよ。以前の問題も今日の日付で遊べるよ。';notice.append(summary,text);if(!legacyButton){const open=document.createElement('button');open.type='button';open.className='circuit-legacy';open.textContent='以前の問題を開く';open.addEventListener('click',event=>{lightsDifficulty='legacy';start();if(event.detail===0)document.querySelector('.circuit-legacy')?.focus()});notice.append(open)}board.after(notice)}
      progress=lightsTemporary||lightsDate!==null?null:dailyProgress(lightsDifficulty==='legacy'?'lights':`lights-${lightsDifficulty}-v2`,date,size*size);
      if(lightsDifficulty==='legacy') {let seed=Number(date.replace(/\D/g,''))>>>0;const indices=[...Array(16).keys()];for(let i=indices.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[indices[i],indices[j]]=[indices[j],indices[i]]}indices.slice(0,8).forEach(toggle);if(!cells.some(Boolean))toggle(0)}
      else {const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000),options=lightsBoards[lightsDifficulty],n=options.length,index=((day+7*Math.floor(day/n))%n+n)%n,bits=options[index];cells=cells.map((_,i)=>Boolean(bits&(1<<i)))}
    }else{category.textContent='パズル';const options=lightsBoards[lightsDifficulty==='legacy'?'normal':lightsDifficulty],bits=options[Math.floor(Math.random()*options.length)];cells=cells.map((_,i)=>Boolean(bits&(1<<i)))}
    cleanup=()=>{group.remove();legacyButton?.remove();notice?.remove()};
    if(progress){if(reset)progress.clear();const saved=progress.load();if(saved){cells=saved.cells;moves=saved.moves}}
    board.dataset.lightsSize=size;board.style.setProperty('--lights-columns',size);
    const buttons=cells.map((_,i)=>button('',()=>{if(!cells.some(Boolean))return;toggle(i);moves++;if(progress&&!progress.save(cells,moves)){recoverDailyConflict();return}markGameStarted();render()}));
    function render(){const won=!cells.some(Boolean);cells.forEach((on,i)=>{buttons[i].className=on?'on':'';buttons[i].textContent=on?'✦':'·';buttons[i].setAttribute('aria-disabled',String(won));buttons[i].setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${on?'点灯':'消灯'}`)});status.textContent=cells.some(Boolean)?`${moves}手`:`クリア！ ${moves}手で消せたよ`;if(daily&&won)offerCopy(`ひかりのスイッチ ${{easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極',legacy:'以前の問題'}[lightsDifficulty]} ${dailyDate} ${moves}手\nhttps://game.kihamda.net/play-lights.html?mode=daily&difficulty=${lightsDifficulty}&version=${lightsDifficulty==='legacy'?'1':'2'}&date=${dailyDate}`)}render();
  },
  memory(reset) { return memoryFive(reset); },
  order() { return orderFive(); },
  sum(reset) { sumFive(reset); },
  path(reset) { pathFive(reset); },
  circuit(reset) {
    if(circuitDifficulty!=='legacy'&&!circuitTemporary&&circuitDate===null)return circuitFive(reset);
    const date=circuitDate??todayInTokyo(),dateParts=date.split('-').map(Number);
    const part=type=>dateParts[{year:0,month:1,day:2}[type]];
    category.textContent=circuitDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;
    if(circuitDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}
    const modeGroup=document.createElement('div');modeGroup.className='circuit-modes';modeGroup.setAttribute('role','group');modeGroup.setAttribute('aria-label','難易度');
    for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]) {
      const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===circuitDifficulty));
      option.addEventListener('click',event=>{if(value===circuitDifficulty)return;circuitDifficulty=value;start();if(event.detail===0)document.querySelector(`.circuit-modes [data-difficulty="${value}"]`).focus();});
      modeGroup.append(option);
    }
    status.before(modeGroup);
    let oldRecord=false,validOldRecord=false;
    try {
      for(const key of ['kihamda-daily-circuit','kihamda-daily-circuit-previous']) {
        const raw=localStorage.getItem(key);if(raw===null)continue;
        try { const saved=JSON.parse(raw);if(saved?.date===date){oldRecord=true;validOldRecord ||= Array.isArray(saved.turns)&&saved.turns.length===9&&saved.turns.every(n=>Number.isInteger(n)&&n>=0&&n<4)&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;} }
        catch (_) { oldRecord=true; }
      }
    } catch (_) { oldRecord=true; }
    let legacyButton=null;
    if(circuitDate===null&&(oldRecord||circuitDifficulty==='legacy')) {
      legacyButton=document.createElement('button');legacyButton.type='button';legacyButton.className='circuit-legacy';
      legacyButton.textContent=circuitDifficulty==='legacy'?'ふつうに戻る':validOldRecord?'以前の記録を開く':'以前の問題を開く';
      legacyButton.addEventListener('click',event=>{circuitDifficulty=circuitDifficulty==='legacy'?'normal':'legacy';start();if(event.detail===0){const focus=circuitDifficulty==='legacy'?document.querySelector('.circuit-legacy'):document.querySelector('.circuit-modes [data-difficulty="normal"]');focus?.focus();}});
      status.before(legacyButton);
    }
    let legacyNotice=null;
    if(circuitDate===null && circuitVersion===null && circuitRequested==='normal' && circuitDifficulty==='normal') {
      legacyNotice=document.createElement('details');legacyNotice.className='circuit-notice';
      const summary=document.createElement('summary');summary.textContent='以前のリンクについて';
      const text=document.createElement('p');text.textContent='以前の共有リンクでは、今の「ふつう」が開くよ。以前の問題も今日の日付で遊べるよ。';
      legacyNotice.append(summary,text);
      if(!legacyButton) {
        const oldLink=document.createElement('button');oldLink.type='button';oldLink.className='circuit-legacy';oldLink.textContent='以前の問題を開く';
        oldLink.addEventListener('click',event=>{circuitDifficulty='legacy';start();if(event.detail===0)document.querySelector('.circuit-legacy')?.focus();});
        legacyNotice.append(oldLink);
      }
      board.after(legacyNotice);
    }
    cleanup=()=>{modeGroup.remove();legacyButton?.remove();legacyNotice?.remove()};
    const generator=circuitDifficulty==='easy'?generateEasyCircuitPuzzle:circuitDifficulty==='hard'?generateHardCircuitPuzzle:circuitDifficulty==='legacy'?generateCircuitPuzzle:generateNormalCircuitPuzzle;
    if(['hard','oni','kiwami'].includes(circuitDifficulty))instructions.textContent='押したマスと上下左右の道が回るよ。始から終まで、すべてのマスをつなげてね。';
    if(['easy','legacy'].includes(circuitDifficulty))instructions.textContent='マスを押して道を回そう。左の始から右の終まで、すべてのマスをつなげてね。';
    const size=circuitDifficulty==='oni'?4:circuitDifficulty==='kiwami'?5:3;
    const puzzle=size===3?generator(part('year'),part('month'),part('day')):generateHighCircuitPuzzle(part('year'),part('month'),part('day'),size);
    const {masks,turns:initial,start:begin=0,end=8}=puzzle;
    board.style.setProperty('--circuit-columns',size);board.dataset.circuitSize=size;board.dataset.circuitDifficulty=circuitDifficulty;
    const valid=saved=>Array.isArray(saved.turns)&&saved.turns.length===size*size&&saved.turns.every(n=>Number.isInteger(n)&&n>=0&&n<4)&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;
    const storage=circuitTemporary||circuitDate!==null?{clear(){},load(){return null},save(){return true}}:dailyStorage(circuitDifficulty==='easy'?'circuit-easy-v2':circuitDifficulty==='hard'?'circuit-linked-v2':circuitDifficulty==='normal'?'circuit-normal-v3':circuitDifficulty==='oni'?'circuit-oni-v2':circuitDifficulty==='kiwami'?'circuit-kiwami-v2':'circuit',date,valid); let turns=[...initial], moves=0;
    try {
      if(reset) storage.clear();
      const saved=storage.load();
      if(saved && valid(saved)) {
        turns=[...saved.turns]; moves=saved.moves;
      }
    } catch (_) {}
    board.classList.add('circuit');
    const directions=[[1,'上'],[2,'右'],[4,'下'],[8,'左']];
    const affected=i=>['hard','oni','kiwami'].includes(circuitDifficulty)?[i,...[-size,size,...(i%size?[-1]:[]),...(i%size<size-1?[1]:[])].map(delta=>i+delta).filter(j=>j>=0&&j<size*size)]:circuitDifficulty==='normal'&&i%3<2?[i,i+1]:[i];
    const buttons=turns.map((_,i)=>button('',()=>{
      if(circuitSolved(masks.map((mask,j)=>rotateCircuit(mask,turns[j])),size,begin,end)) return;
      const group=affected(i);
      for(const j of group)turns[j]=(turns[j]+1)%4; moves++;
      if(!storage.save({turns,moves})){recoverDailyConflict();return;}
      markGameStarted();render();
    }));
    if(['hard','normal','oni','kiwami'].includes(circuitDifficulty)) {
      const highlight=i=>{const selected=i===null?[]:affected(i);buttons.forEach((b,j)=>b.classList.toggle('circuit-affected',selected.includes(j)));};
      let lastTouch=null;
      buttons.forEach((b,i)=>{
        b.addEventListener('focus',()=>highlight(i));b.addEventListener('blur',()=>highlight(null));
        b.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'){lastTouch=i;highlight(i);}});
        b.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')lastTouch=null;const active=document.activeElement;if(!board.contains(active)||!active.matches(':focus-visible'))highlight(i);});
        b.addEventListener('pointerleave',()=>{const active=document.activeElement;highlight(board.contains(active)&&active.matches(':focus-visible')?buttons.indexOf(active):lastTouch);});
      });
    }
    function render(){
      const current=masks.map((mask,i)=>rotateCircuit(mask,turns[i])), {reached,won}=circuitTrace(current,size,begin,end);
      buttons.forEach((b,i)=>{
        const mask=current[i], ends=directions.filter(([bit])=>mask&bit).map(([,name])=>name).join('と');
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('aria-hidden','true');
        for(const [bit,x,y] of [[1,50,0],[2,100,50],[4,50,100],[8,0,50]]) if(mask&bit){
          const line=document.createElementNS('http://www.w3.org/2000/svg','line');
          for(const [name,value] of Object.entries({x1:50,y1:50,x2:x,y2:y})) line.setAttribute(name,String(value));
          svg.append(line);
        }
        b.replaceChildren(svg); b.dataset.endpoint=i===begin?'始':i===end?'終':'';
        b.classList.toggle('circuit-connected',reached.includes(i));
        b.setAttribute('aria-disabled',String(won));
        const linked=['normal','hard','oni','kiwami'].includes(circuitDifficulty);
        const neighbors=affected(i).filter(j=>j!==i).map(j=>`${Math.floor(j/size)+1}行${j%size+1}列`);
        const operation=linked?(neighbors.length?` 押すとこのマスと${neighbors.join('、')}が回る`:' 押すとこのマスが回る'):'';
        b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${i===begin?'始点 ':i===end?'終点 ':''}${ends}につながる道${reached.includes(i)?' 始点から接続':''}${operation}`);
      });
      status.textContent=won?`クリア！ ${moves}手でつながったよ`:`${moves}手　つながり ${reached.length} / ${size*size}`;
      if(won) offerCopy(`くるくる回路 ${circuitDifficulty==='easy'?'かんたん':circuitDifficulty==='hard'?'難関':circuitDifficulty==='legacy'?'以前の問題':circuitDifficulty==='oni'?'鬼':circuitDifficulty==='kiwami'?'極':'ふつう'} ${date} ${moves}手\nhttps://game.kihamda.net/play-circuit.html?difficulty=${circuitDifficulty}&version=${circuitDifficulty==='normal'?'3':circuitDifficulty==='legacy'?'1':'2'}&date=${date}`);
    }
    render();
  },
  async sort(reset, temporary=false) {
    const daily=params.get('mode')==='daily';
    let date=null, initial,trial=null;const trialMode=sortDifficulty==='legacy'?null:sortDifficulty;
    const group=document.createElement('div');group.className='lights-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
    for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]) {const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===sortDifficulty));option.addEventListener('click',event=>{if(value===sortDifficulty)return;sortDifficulty=value;start();if(event.detail===0)document.querySelector(`.lights-modes [data-difficulty="${value}"]`)?.focus()});group.append(option)}
    status.before(group);let legacyButton=null,notice=null;
    if(daily){
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
      const part=type=>Number(parts.find(item=>item.type===type).value);
      date=sortDate??`${part('year')}-${String(part('month')).padStart(2,'0')}-${String(part('day')).padStart(2,'0')}`;
      category.textContent=sortDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;
      if(sortDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}
      let oldRecord=false;try{for(const key of ['kihamda-daily-sort','kihamda-daily-sort-previous']){const raw=localStorage.getItem(key);if(raw===null)continue;try{if(JSON.parse(raw)?.date===date)oldRecord=true}catch(_){oldRecord=true}}}catch(_){oldRecord=true}
      const openLegacy=event=>{sortDifficulty=sortDifficulty==='legacy'?'normal':'legacy';start();if(event.detail===0)(sortDifficulty==='legacy'?document.querySelector('.circuit-legacy'):document.querySelector('.lights-modes [data-difficulty="normal"]'))?.focus()};
      if(sortDate===null&&(oldRecord||sortDifficulty==='legacy')){legacyButton=document.createElement('button');legacyButton.type='button';legacyButton.className='circuit-legacy';legacyButton.textContent=sortDifficulty==='legacy'?'ふつうに戻る':'以前の問題を開く';legacyButton.addEventListener('click',openLegacy);board.after(legacyButton)}
      if(sortDate===null&&sortVersion===null&&sortRequested==='normal'&&sortDifficulty==='normal'){notice=document.createElement('details');notice.className='circuit-notice';const summary=document.createElement('summary');summary.textContent='以前のリンクについて';const text=document.createElement('p');text.textContent='以前の共有リンクでは、今の「ふつう」が開くよ。以前の問題も今日の日付で遊べるよ。';notice.append(summary,text);if(!legacyButton){const open=document.createElement('button');open.type='button';open.className='circuit-legacy';open.textContent='以前の問題を開く';open.addEventListener('click',openLegacy);notice.append(open)}board.after(notice)}
      if(trialMode){trial=generateTrialSortPuzzle(trialMode,date);initial=trial.tubes}else initial=generateDailySortPuzzle(...date.split('-').map(Number));
    } else {category.textContent='パズル';if(trialMode){trial=generateTrialSortPuzzle(trialMode,null);initial=trial.tubes}else initial=generateSortPuzzle();}
    cleanup=()=>{group.remove();legacyButton?.remove();notice?.remove()};
    const fixedTargets=['oni','kiwami'].includes(trialMode),moveLimit=trialMode==='kiwami'?trial.limit:null;if(fixedTargets)instructions.textContent=moveLimit?`${moveLimit}手以内に、決まった色のボトルに玉をそろえよう。`:'決まった色のボトルに玉をそろえよう。空きか、同じ色の上に移せるよ。';
    board.classList.add('sort');
    const names=['あか','あお','きいろ'], symbols=['●','▲','◆'];
    let tubes=initial.map(t=>[...t]), selected=null, history=[], actions=[], won=false;
    const isWon=state=>fixedTargets?state.every((t,i)=>i===3?t.length===0:t.length===3&&t.every(c=>c===i)):state.every(t=>!t.length || (t.length===3 && t.every(c=>c===t[0])));
    const canMove=(state,from,to)=>Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&from<4&&to>=0&&to<4&&from!==to&&state[from].length>0&&state[to].length<3&&(!state[to].length||state[to].at(-1)===state[from].at(-1));
    const replay=(saved,base,limit,keepHistory=true)=>{
      if(!Array.isArray(saved.actions)||saved.actions.length>10000||(limit!==null&&saved.actions.length>limit))return null;
      const state=base.map(t=>[...t]),past=[];
      for(const action of saved.actions){
        if(!Array.isArray(action)||action.length!==2||isWon(state)||!canMove(state,action[0],action[1]))return null;
        if(keepHistory)past.push(state.map(t=>[...t]));state[action[1]].push(state[action[0]].pop());
      }
      return {state,past};
    };
    let connected=null, busy=false, stopped=false, db=null, capture=null;
    const generation=runGeneration, current=()=>generation===runGeneration&&date===todayInTokyo();
    if(daily&&trialMode&&!temporary&&sortDate===null){
      const oldCleanup=cleanup;
      let expired=false;const checkDate=()=>{if(generation!==runGeneration||date===todayInTokyo()||expired)return;expired=true;stopped=true;capture?.guard?.dispose();board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);restart.disabled=false;status.textContent='日付が変わったよ。今日の問題を開いてね。';refreshDailyDate()};
      const timer=window.setInterval(checkDate,1000);document.addEventListener('visibilitychange',checkDate);
      cleanup=()=>{stopped=true;window.clearInterval(timer);document.removeEventListener('visibilitychange',checkDate);capture?.guard?.dispose();db?.close();sortRestartGuard=null;restart.disabled=false;oldCleanup()};
      const stop=()=>{if(stopped||!current())return;stopped=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);restart.disabled=true;status.textContent='記録が変わったよ。画面を開き直してね。'};
      restart.disabled=true;status.textContent='記録を読み込んでいるよ';
      try{
        const parser=sortRecoveryModules.createParser(generateTrialSortPuzzle);
        capture=sortRecoveryModules.capture(localStorage,window,parser,`sort-${trialMode}-v2`,stop);
        if(capture.state!=='ready')throw Error(capture.state);
        db=await openRecoveryDatabase(stop);
        if(!current()||stopped){db.close();return}
        connected=await openSortProgress({db,mode:trialMode,date,capture,parser,isCurrent:()=>current()&&!stopped});
        if(!current()||stopped)return;
        if(connected.state==='source-conflict'){const container=document.createElement('section');container.className='sum-recovery';status.before(container);const previous=cleanup;cleanup=()=>{container.remove();previous()};showSortConflict({db,id:`sort-${trialMode}-v2`,mode:trialMode,loaded:connected.loaded,capture,parser,isCurrent:()=>current()&&!stopped,stop,container});return}
        if(connected.state!=='ready')throw Error(connected.state);
      }catch(_){if(current()&&!stopped){cleanup();cleanup=()=>{};await games.sort(false,true);record.hidden=false;record.textContent='記録を読み込めないため、今回の進み具合は保存されないよ。'}return}
      restart.disabled=false;
    }
    const storage=temporary||sortDate!==null?{clear(){},load(){return null},save(){return true}}:daily?dailyStorage(trialMode?`sort-${trialMode}-v2`:'sort',date,value=>{
      const oldTrial=trialMode?generateTrialSortPuzzle(trialMode,value.date):null;
      const base=oldTrial?oldTrial.tubes:generateDailySortPuzzle(...value.date.split('-').map(Number));
      return !!replay(value,base,trialMode==='kiwami'?oldTrial.limit:null,false);
    }):null;
    if(daily){
      if(reset&&!connected)storage.clear();
      const saved=connected?connected.record:storage.load(),loaded=saved&&replay(saved,initial,moveLimit);
      if(loaded){tubes=loaded.state;history=loaded.past;actions=saved.actions.map(a=>[...a]);}
    }
    const save=async()=>{
      if(!connected)return !storage || storage.save({actions});
      if(busy||stopped||!current())return false;
      busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);
      try{return await connected.save({date,actions:actions.map(a=>[...a])})==='saved'}catch(_){return false}finally{busy=false;if(current()&&!stopped){restart.disabled=false;board.querySelectorAll('button').forEach(b=>b.disabled=false)}}
    };
    if(connected)sortRestartGuard=async()=>{if(busy||stopped||!current())return;copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;tubes=initial.map(t=>[...t]);history=[];actions=[];selected=null;if(await save()){if(current()&&!stopped)render()}else if(current()) {stopped=true;status.textContent='記録を保存できないよ。画面を開き直してね。'}};
    const buttons=Array.from({length:4},(_,index)=>button('',async()=>{
      if(busy||stopped||(connected&&!current())||won||moveLimit!==null&&actions.length>=moveLimit)return;
      if(selected===null) {
        if(!tubes[index].length){status.textContent='玉のあるボトルを選んでね';return;}
        selected=index;
      } else if(selected===index) selected=null;
      else {
        if(!canMove(tubes,selected,index)) {status.textContent='空きか、同じ色の上に移してね';return;}
        history.push(tubes.map(t=>[...t]));actions.push([selected,index]);
        tubes[index].push(tubes[selected].pop());selected=null;
        if(!await save()){if(generation!==runGeneration||(connected&&!current()))return;if(connected){stopped=true;status.textContent='記録を保存できないよ。画面を開き直してね。'}else recoverDailyConflict();return;}
        if(generation===runGeneration&&(!connected||current()))markGameStarted();
      }
      if(generation===runGeneration&&(!connected||current()))render();
    }));
    buttons.forEach(b=>{let armed=false;b.addEventListener('keydown',event=>{if(event.key===' '){event.preventDefault();if(!event.repeat)armed=true}});b.addEventListener('keyup',event=>{if(event.key===' '&&armed){event.preventDefault();armed=false;if(document.activeElement===b)b.click()}});b.addEventListener('blur',()=>{armed=false})});
    const undo=button('一手戻す',async()=>{
      if(busy||stopped||(connected&&!current())||!history.length)return;
      copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;tubes=history.pop();actions.pop();selected=null;if(!await save()){if(generation!==runGeneration||(connected&&!current()))return;if(connected){stopped=true;status.textContent='記録を保存できないよ。画面を開き直してね。'}else recoverDailyConflict();return;}if(generation===runGeneration&&(!connected||current()))render();
    });
    undo.className='sort-undo';
    function render(){
      won=isWon(tubes);
      buttons.forEach((b,index)=>{
        const tube=tubes[index];b.replaceChildren();
        if(fixedTargets){const target=document.createElement('span');target.className='sort-target';target.textContent=index===3?'空':names[index];b.append(target)}
        for(let slot=2;slot>=0;slot--){
          const span=document.createElement('span'), color=tube[slot];
          span.className=color===undefined?'sort-slot':`sort-slot sort-color-${color}`;
          span.textContent=color===undefined?'':symbols[color];b.append(span);
        }
        b.className=selected===index?'sort-selected':'';
        b.setAttribute('aria-pressed',String(selected===index));
        b.setAttribute('aria-label',`${index+1}番のボトル ${fixedTargets?(index===3?'目標は空 ':`目標は${names[index]} `):''}${tube.length ? `下から${tube.map(c=>names[c]).join('、')}` : '空'}${selected===index?' 選択中':''}`);
      });
      undo.setAttribute('aria-disabled',String(!history.length));
      status.textContent=won?`クリア！ ${actions.length}手でそろえたよ`:moveLimit!==null&&actions.length>=moveLimit?'手数いっぱい。一手戻すか、もう一度を押してね':selected===null?`${actions.length}手${moveLimit!==null?` / ${moveLimit}手`:''}`: `${selected+1}番を選択中。移す先を押してね`;
      if(won&&daily){if(trialMode)offerCopy(`いろわけボトル ${{easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'}[trialMode]} ${date} ${actions.length}手\nhttps://game.kihamda.net/play-sort.html?mode=daily&difficulty=${trialMode}&version=2&date=${date}`);else offerCopy(`いろわけボトル 以前の問題 ${date} ${actions.length}手\nhttps://game.kihamda.net/play-sort.html?mode=daily&difficulty=legacy&version=1&date=${date}`);}
      else {copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';}
    }
    if(connected){
      const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.className='path-archive';archiveButton.textContent='退避した記録を見る';board.after(archiveButton);const prior=cleanup;cleanup=()=>{archiveButton.remove();prior()};
      archiveButton.onclick=event=>{if(busy||stopped||!current())return;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);group.querySelectorAll('button').forEach(b=>b.disabled=true);archiveButton.disabled=true;const section=document.createElement('section'),returnButton=document.createElement('button'),content=document.createElement('div');section.className='sum-recovery';returnButton.type='button';returnButton.textContent='ゲームに戻る';returnButton.onclick=()=>start();section.append(returnButton,content);archiveButton.after(section);const previous=cleanup;cleanup=()=>{section.remove();previous()};status.textContent='退避した記録';if(event.detail===0)returnButton.focus();const id=`sort-${trialMode}-v2`,parser=sortRecoveryModules.createParser(generateTrialSortPuzzle),valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready',guard=()=>current()&&!stopped&&capture.guard.check()==='clean';openSumArchiveReview({db,id,valid,guard,container:content,describe:record=>describeSortRecord(record,trialMode),readMulti:recoveryModules.readMultiArchive,expectedMeta:JSON.stringify(connected.loaded.meta),onRestored:()=>{returnButton.textContent='復元した記録を開く'}})};
    }
    if(reset&&connected)await sortRestartGuard();else render();
  },
  slide(reset) { return slideFive(reset); },
  garden(reset) {
    if(gardenDifficulty!=='legacy')return gardenFive(reset);board.dataset.gardenSize=4;board.style.setProperty('--garden-size',4);
    category.textContent='日替わりパズル';

    const date=gardenDate??todayInTokyo(); category.textContent=gardenDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;cleanup=setupGardenUI(date);
    if(gardenDate!==null){record.hidden=false;record.textContent='チャレンジの進み具合は保存されません。ページを閉じると消えます。';}
    const solution=generateLegacyGarden(date);
    const rows=[0,1,2,3].map(r=>[0,1,2,3].reduce((n,c)=>n+((solution>>(r*4+c))&1),0));
    const cols=[0,1,2,3].map(c=>[0,1,2,3].reduce((n,r)=>n+((solution>>(r*4+c))&1),0));
    let cells=Array(16).fill(false), moves=0, won=false;
    const progress = gardenDate!==null?{clear(){},load(){return null},save(){return true}}:dailyProgress('garden', date);
    if (reset) progress.clear();
    const saved = progress.load();
    if (saved) { cells = saved.cells; moves = saved.moves; }
    board.classList.add('garden');
    const clue=(value,kind,index)=>{const el=document.createElement('span');el.className='garden-clue';el.textContent=value;el.setAttribute('aria-label',`${kind}${index+1}の目標 ${value}`);board.append(el);};
    const corner=document.createElement('span');corner.setAttribute('aria-hidden','true');board.append(corner); cols.forEach((v,i)=>clue(v,'列',i));
    const buttons=[];
    for(let r=0;r<4;r++) { clue(rows[r],'行',r); for(let c=0;c<4;c++) { const i=r*4+c; buttons.push(button('',()=>{if(won)return;cells[i]=!cells[i];moves++;if(!progress.save(cells,moves)){recoverDailyConflict();return;}markGameStarted();render();})); } }
    function render() {
      won=cells.every((on,i)=>Number(on)===((solution>>i)&1));
      cells.forEach((on,i)=>{const b=buttons[i];b.className=on?'on':'';b.textContent=on?'✿':'·';b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',`${Math.floor(i/4)+1}行${i%4+1}列 ${on?'花あり':'空き'}、行の目標 ${rows[Math.floor(i/4)]}、列の目標 ${cols[i%4]}`);});
      status.textContent=won?`クリア！ ${moves}手で咲かせたよ`:`${moves}手`;
      if(won) offerCopy(`かずの花壇 以前の問題 ${date} ${moves}手\nhttps://game.kihamda.net/play-garden.html?difficulty=legacy&version=1&date=${date}`);
    }
    render();
  },
  dodge() {
    document.body.classList.add('dodge-mode');status.setAttribute('aria-live','off');category.textContent='アクション'; controls.hidden=false;
    const mode=dodgeDifficulty;
    const labels={easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極'};
    const modes=document.createElement('div');modes.className='lights-modes dodge-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','難易度');
    for(const [value,label] of Object.entries(labels)){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(mode===value));b.addEventListener('click',event=>{if(value===mode)return;const interrupted=alive;dodgeDifficulty=value;start();if(interrupted)announcement.textContent='前のゲームを中止したよ';if(event.detail===0)document.querySelector(`.dodge-modes [data-difficulty="${value}"]`)?.focus()});modes.append(b)}status.before(modes);
    const canvas=document.createElement('canvas');canvas.width=400;canvas.height=400;canvas.setAttribute('aria-label','星をよけるゲーム画面'); board.style.display='block'; board.append(canvas); const ctx=canvas.getContext('2d');
    let x=200, items=[], ticks=0, last=0, elapsed=0, frame=0, alive=false, dir=0;
    const keys=new Set(), pointers=new Map(), heldSince=new Map(), longClicks=new Map(); const updateDirection=()=>{const held=[...pointers.values()];dir=held.length?Number(held.includes(1))-Number(held.includes(-1)):Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));};
    const startButton=document.createElement('button'); startButton.type='button'; startButton.className='button dodge-start'; startButton.textContent=mode==='kiwami'?'問題を見る':'スタート'; board.append(startButton);
    function move(e){if(!alive)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();if(e.type==='keydown')keys.add(e.key);else keys.delete(e.key);updateDirection();}}
    const stopMoving=()=>{keys.clear();pointers.clear();heldSince.clear();longClicks.clear();updateDirection();};
    const onVisibility=()=>{stopMoving();last=0;};document.addEventListener('keydown',move);document.addEventListener('keyup',move);window.addEventListener('blur',stopMoving);document.addEventListener('visibilitychange',onVisibility);
    const left=document.querySelector('#left'),right=document.querySelector('#right');
    const down=direction=>e=>{if(alive){longClicks.delete(e.currentTarget);heldSince.set(e.pointerId,performance.now());pointers.set(e.pointerId,direction);updateDirection();}};
    const up=e=>{
      const started=heldSince.get(e.pointerId);
      if(e.type==='pointerup' && started!==undefined && performance.now()-started>=150)longClicks.set(e.currentTarget,performance.now()+1000);
      if(e.type!=='pointerleave')heldSince.delete(e.pointerId);pointers.delete(e.pointerId);updateDirection();
    };
    const clearReleased=e=>heldSince.delete(e.pointerId);window.addEventListener('pointerup',clearReleased);window.addEventListener('pointercancel',clearReleased);
    for(const [el,direction] of [[left,-1],[right,1]]){
      el.addEventListener('pointerdown',down(direction));el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('pointerleave',up);
      el.addEventListener('click',e=>{
        const suppress=e.detail!==0 && longClicks.has(el) && longClicks.get(el)>=performance.now();longClicks.delete(el);
        if(!alive||suppress)return;x=Math.max(15,Math.min(385,x+direction*30));
      });
    }
    const centers=[50,125,200,275,350];
    const configurations={
      easy:{interval:2.2,waves:[[1],[3],[2],[0],[4],[1]]},
      hard:{interval:1.2,waves:[[0,1,3],[1,2,4],[0,2,3],[1,3,4],[0,1,4],[0,2,4]]},
      oni:{interval:1.2,waves:[[1,2,3],[1,2,3,4],[0,2,3],[0,1,4],[0,1,2],[0,1,2,3]],targets:[null,0,null,2,null,4]},
      kiwami:{interval:1.2,waves:[[1,2,3],[1,2,3,4],[0,2,3],[0,1,4],[0,1,2],[0,1,2,3]],targets:[null,0,null,2,null,4]}
    },config=configurations[mode],fallSpeed=380/3;
    if(config&&!config.targets){const variant=Math.floor(Math.random()*10);config.waves=config.waves.map(row=>row.map(lane=>((variant>=5?4-lane:lane)+variant%5)%5));}
    if(config?.targets){const baseWaves=config.waves,baseTargets=config.targets,variant=Math.floor(Math.random()*10),makeTransform=v=>lane=>((v>=5?4-lane:lane)+v%5)%5,transform=makeTransform(variant);config.waves=baseWaves.map(row=>row.map(transform));config.targets=baseTargets.map(lane=>lane===null?null:transform(lane));config.start=transform(2)+1;if(mode==='kiwami'){const second=makeTransform(Math.floor(Math.random()*10));config.waves.push(...baseWaves.map(row=>row.map(second)));config.targets.push(...baseTargets.map(lane=>lane===null?null:second(lane)));}}
    if(config?.targets){const lanes=document.createElement('div');lanes.className='dodge-lanes';lanes.setAttribute('aria-hidden','true');centers.forEach((pos,index)=>{const label=document.createElement('span');label.style.left=`${pos/4}%`;label.textContent=String(index+1);lanes.append(label)});board.append(lanes);}
    const recordKey=`kihamda-dodge-v2-${mode}`;
    function displayRecord(){try{const value=localStorage.getItem(recordKey);let message='';if(mode==='normal'){const seconds=Number(value);if(value!==null&&value.trim()&&Number.isFinite(seconds)&&seconds>=0)message=`ベスト ${seconds.toFixed(1)}秒`;}else if(value==='clear')message='クリア済み';record.hidden=true;record.textContent=message;startButton.replaceChildren(document.createTextNode(mode==='kiwami'?'問題を見る':'スタート'));if(message){startButton.append(document.createElement('br'));const note=document.createElement('small');note.textContent=message;startButton.append(note);}}catch(_){record.hidden=false;record.textContent='記録を読み込めないため、保存できない場合があるよ。'}}
    function saveRecord(){if(mode!=='normal'&&outcome!=='クリア！')return;try{const raw=localStorage.getItem(recordKey);if(mode==='normal'){const value=Number(raw);if(raw===null||!raw.trim()||!Number.isFinite(value)||value<elapsed)localStorage.setItem(recordKey,String(elapsed));}else if(raw!=='clear')localStorage.setItem(recordKey,'clear');displayRecord();}catch(_){record.hidden=false;record.textContent='記録を保存できなかったよ';}}
    displayRecord();
    let passed=0,outcome='',spawned=0;
    const texts={easy:'星をよけよう。6回よけたらクリア。',normal:gameCatalog.dodge.instructions,hard:'星のすき間を通ろう。6回よけたらクリア。',oni:'列は左から1〜5。偶数回は指定の列へ進もう。',kiwami:'偶数回は前の列に表示数を足す。5を超えたら5を引く。'};
    instructions.textContent=texts[mode];
    function draw(){ctx.clearRect(0,0,400,400);ctx.fillStyle='#a9dfc8';ctx.beginPath();ctx.arc(x,365,14,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f9c96e';ctx.font='26px sans-serif';for(const p of items)ctx.fillText('✦',p.x-12,p.y+8);}
    function challengeStatus(){if(!config)return `${elapsed.toFixed(1)}秒`;if(!config.targets)return `${passed} / ${config.waves.length} 回`;const cues=[];let previous=config.start,displayPrevious=config.start;for(let i=0;i<config.targets.length;i++){const target=config.targets[i];if(target===null)continue;const destination=target+1,increment=(destination-previous+5)%5;if(i>=passed&&cues.length<2)cues.push(`${i+1}回${mode==='kiwami'?`+${increment}`:` ${destination}列`}`);if(i<passed)displayPrevious=destination;previous=destination;}return `${passed}/${config.waves.length}　${mode==='kiwami'?`前${passed<2?'？':displayPrevious}列　`:''}${cues.join(' → ')}`;}
    function loop(t){
      if(!alive)return;if(document.hidden){last=0;frame=requestAnimationFrame(loop);return;}const dt=last?Math.min((t-last)/1000,.05):0;last=t;elapsed+=dt;ticks+=dt;x=Math.max(15,Math.min(385,x+dir*230*dt));
      if(!config){if(ticks>.55){ticks=0;items.push({x:15+Math.random()*370,y:-15,s:110+Math.random()*80+elapsed*2});}}
      else {while(spawned<config.waves.length && elapsed>=spawned*config.interval){for(const lane of config.waves[spawned])items.push({x:centers[lane],y:-15,s:fallSpeed,spawn:spawned*config.interval});spawned++;}}
      for(const p of items){p.y=config?(elapsed-p.spawn)*p.s-15:p.y+p.s*dt;if(Math.abs(p.x-x)<22&&Math.abs(p.y-365)<22){alive=false;outcome='星に当たったよ';}}
      if(config&&alive){const previousPassed=passed;while(passed<config.waves.length && elapsed>=3+passed*config.interval){const target=config.targets?.[passed];if(target!=null&&Math.abs(x-centers[target])>15){alive=false;outcome='指定の列に届かなかったよ';break;}passed++;}if(alive&&config.targets&&passed!==previousPassed&&passed%2===0&&passed<config.waves.length)announcement.textContent=challengeStatus();if(passed===config.waves.length && elapsed>=3+(config.waves.length-1)*config.interval+.18){alive=false;outcome='クリア！';}}
      items=items.filter(p=>p.y<420);draw();status.textContent=alive?challengeStatus():config?`${outcome} ${passed} / ${config.waves.length} 回`:`ゲームオーバー！ ${elapsed.toFixed(1)}秒`;if(alive)frame=requestAnimationFrame(loop);else{saveRecord();if(record.textContent)status.textContent+=`　${record.textContent}`;announcement.textContent=status.textContent;}
    }
    let prep=null;
    function launch(){if(alive)return;markGameStarted();prep?.close();startButton.hidden=true;alive=true;last=0;if(config?.targets)announcement.textContent=challengeStatus();frame=requestAnimationFrame(loop);if(prep)left.focus();}
    if(mode==='kiwami'){
      prep=document.createElement('dialog');prep.className='dodge-prep';prep.setAttribute('aria-labelledby','dodge-prep-title');
      const heading=document.createElement('h2');heading.id='dodge-prep-title';heading.textContent='最初の基準列を考えよう';
      const explanation=document.createElement('p');explanation.textContent='偶数回に、前の基準列へ表示数を足した列に進みます。5を超えたら5を引きます。最初の基準列は、最後の列と6回の加算から逆算できます。基準列とスタート位置は別です。';
      const values=[];let previous=config.start;for(let i=0;i<config.targets.length;i++){const target=config.targets[i];if(target===null)continue;const destination=target+1;values.push(`${i+1}回 +${(destination-previous+5)%5}`);previous=destination;}
      const clue=document.createElement('p');clue.className='dodge-prep-clue';clue.textContent=`${values.join('、')}。最後は${previous}列。`;
      const begin=document.createElement('button');begin.type='button';begin.className='button dodge-prep-begin';begin.textContent='スタート';begin.addEventListener('click',launch);
      const cancel=document.createElement('button');cancel.type='button';cancel.className='button dodge-prep-cancel';cancel.textContent='戻る';cancel.addEventListener('click',()=>prep.close());prep.append(heading,explanation,clue,begin,cancel);document.body.append(prep);
    }
    draw();status.textContent=config?.targets?challengeStatus():'スタートを押してね';startButton.addEventListener('click',()=>{if(alive)return;if(prep){prep.showModal();prep.querySelector('.dodge-prep-begin').focus();}else launch();});cleanup=()=>{alive=false;prep?.remove();modes.remove();startButton.remove();cancelAnimationFrame(frame);document.removeEventListener('keydown',move);document.removeEventListener('keyup',move);window.removeEventListener('blur',stopMoving);document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pointerup',clearReleased);window.removeEventListener('pointercancel',clearReleased); for(const el of [left,right]){el.replaceWith(el.cloneNode(true));}};
  }
};
const gridColumns={three:3,mirror:3,swap:3,lights:4,memory:4,order:4,garden:4,path:4,sum:3,slide:3,circuit:3};
board.addEventListener('keydown',event=>{
  const columns=id==='three'?Number(board.dataset.threeSize||3):id==='mirror'?Number(board.dataset.mirrorSize||3):id==='swap'?Number(board.dataset.swapSize||3):id==='order'?Number(board.dataset.orderSize||4):id==='memory'?Number(board.dataset.memorySize||4):id==='slide'?Number(board.dataset.slideSize||3):id==='path'?Number(board.dataset.pathSize||4):id==='garden'?Number(board.dataset.gardenSize||4):id==='lights'?Number(board.dataset.lightsSize||4):id==='circuit'?Number(board.dataset.circuitSize||3):Object.hasOwn(gridColumns,id) ? gridColumns[id] : 0;
  const directions={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
  const direction=Object.hasOwn(directions,event.key) ? directions[event.key] : null;
  if(!columns || !direction)return;
  const cells=Array.from(board.querySelectorAll(':scope > button'));
  const index=cells.indexOf(event.target);
  if(index<0)return;
  event.preventDefault();
  let row=Math.floor(index/columns),col=index%columns;
  while(true) {
    row+=direction[0];col+=direction[1];
    if(row<0||col<0||col>=columns||row>=Math.ceil(cells.length/columns))return;
    const target=cells[row*columns+col];
    if(target&&!target.disabled){target.focus();return;}
  }
});
function recoverDailyConflict() {
  const cells=Array.from(board.querySelectorAll(':scope > button'));
  const focused=cells.indexOf(document.activeElement);
  start(false);
  status.textContent='別のタブの新しい記録を表示したよ';
  if(focused>=0) {
    const target=board.querySelectorAll(':scope > button')[focused];
    (target&&!target.disabled ? target : restart).focus();
  }
}
let activeDailyDate=null, dailyTimer=null, isStaleDaily=false;
const restart=document.querySelector('#restart');
restart.addEventListener('click', () => { analyticsStarted=false;analyticsCleared=false; }, true);
function refreshDailyDate() {
  if(!activeDailyDate)return;
  const stale=activeDailyDate!==todayInTokyo();
  category.textContent=stale ? `${activeDailyDate} の問題` : `今日のパズル ${activeDailyDate}`;
  document.body.classList.toggle('daily-stale',stale);
  restart.textContent=stale?'今日の問題へ':'もう一度';
  if(stale&&!isStaleDaily) announcement.textContent='日付が変わったよ。今日の問題を開けるよ。';
  isStaleDaily=stale;
}
function start(reset=false){
  analyticsStarted=false;analyticsCleared=false;
  runGeneration++;cleanup();cleanup=()=>{};currentDailyStorage=null;
  if(dailyTimer!==null){window.clearInterval(dailyTimer);dailyTimer=null;}
  activeDailyDate=null;isStaleDaily=false;restart.textContent='もう一度';
  document.body.classList.remove('daily-stale','storage-unavailable');
  document.body.classList.remove('dodge-mode','grid-mode','path-mode','lights-mode','garden-mode');announcement.textContent='';record.hidden=true;record.textContent='';copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;copyFeedback.textContent='';status.setAttribute('aria-live','polite');board.replaceChildren();board.classList.remove('garden','slide','sum','path','sort','circuit','timing','recall','code','balance','swap','shift','series','mirror','number','three');board.style.display='';controls.hidden=true;
  if(!Object.hasOwn(games,id)){title.textContent='ゲームが見つかりません';instructions.textContent='ゲーム一覧から選んでね。';status.textContent='';return;}
  if(id==='swap'&&(invalidSwapLink||invalidSwapDate)){title.textContent='この問題は開けないよ';instructions.textContent='対応していない問題の版だよ。ゲーム一覧から開いてね。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='balance'&&(invalidBalanceLink||invalidBalanceDate)){title.textContent='この問題は開けないよ';instructions.textContent='対応していない問題の版だよ。ゲーム一覧から開いてね。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='sum'&&invalidSumLink){title.textContent='この問題は開けないよ';instructions.textContent='日付・難易度・問題の版を確認してね。ゲーム一覧からも開けるよ。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='path'&&invalidPathLink){title.textContent='この問題は開けないよ';instructions.textContent='日付・難易度・問題の版を確認してね。ゲーム一覧からも開けるよ。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='garden'&&(invalidGardenLink||(gardenDate!==null&&invalidSumLink&&!validDatedLegacy))){title.textContent='この問題は開けないよ';instructions.textContent='対応していない問題の版だよ。ゲーム一覧から開いてね。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='sort'&&(invalidSortLink||invalidSortDate)){title.textContent='この問題は開けないよ';instructions.textContent='日付・難易度・問題の版を確認してね。ゲーム一覧からも開けるよ。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='lights'&&(invalidLightsLink||invalidLightsDate)){title.textContent='この問題は開けないよ';instructions.textContent='対応していない問題の版だよ。ゲーム一覧から開いてね。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  if(id==='circuit'&&(invalidCircuitLink||invalidCircuitDate)){title.textContent='この問題は開けないよ';instructions.textContent='日付・難易度・問題の版を確認してね。ゲーム一覧からも開けるよ。';category.textContent='';status.textContent='';restart.hidden=true;return;}
  title.textContent=gameCatalog[id].title;instructions.textContent=gameCatalog[id].instructions;const gridHelp=document.querySelector('#grid-keyboard-help'), hasGridKeys=Object.hasOwn(gridColumns,id);if(gridHelp)gridHelp.hidden=!hasGridKeys;board.setAttribute('aria-describedby',hasGridKeys?'grid-keyboard-help':'');if(id!=='dodge')document.body.classList.add('grid-mode');if(id==='path')document.body.classList.add('path-mode');if(id==='lights')document.body.classList.add('lights-mode');if(id==='garden')document.body.classList.add('garden-mode');games[id](reset);document.title=`${title.textContent} | Kihamda Games`;
  activeDailyDate=category.textContent.match(/^今日のパズル (\d{4}-\d{2}-\d{2})$/)?.[1] || null;
  if(activeDailyDate){refreshDailyDate();dailyTimer=window.setInterval(refreshDailyDate,30000);}
}
restart.addEventListener('click',event=>{
  refreshDailyDate();
  if(id==='sort'&&sortRestartGuard&&!isStaleDaily){sortRestartGuard(event);return;}
  if(id==='lights'&&lightsRestartGuard&&!isStaleDaily){lightsRestartGuard(event);return;}
  if(id==='circuit'&&circuitRestartGuard&&!isStaleDaily){circuitRestartGuard(event);return;}
  if(id==='garden'&&gardenRestartGuard&&!isStaleDaily){gardenRestartGuard(event);return;}
  if(id==='path'&&pathRestartGuard&&!isStaleDaily){pathRestartGuard(event);return;}
  if(id==='sum'&&sumRestartGuard&&!isStaleDaily){sumRestartGuard();return;}
  if(id==='three'&&threeRestartGuard){threeRestartGuard();return;}
  if(id==='number'&&numberRestartGuard){numberRestartGuard();return;}
  if(id==='mirror'&&mirrorRestartGuard){mirrorRestartGuard();return;}
  if(id==='series'&&seriesRestartGuard){seriesRestartGuard();return;}
  if(id==='shift'&&shiftRestartGuard){shiftRestartGuard();return;}
  if(id==='swap'&&swapRestartGuard&&!isStaleDaily){swapRestartGuard();return;}
  if(id==='balance'&&balanceRestartGuard&&!isStaleDaily){balanceRestartGuard();return;}
  if(id==='code'&&codeRestartGuard){codeRestartGuard();return;}
  if(!isStaleDaily && currentDailyStorage && !currentDailyStorage.isCurrent()){recoverDailyConflict();return;}
  start(!isStaleDaily);
});
if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',refreshDailyDate);
const sortRecoveryModules=(()=>{const sources={"./idb-versioned-keys-prototype.cjs":function(require,module,exports){
// Isolated inventory: this module does not read or write browser storage.
const modes = ['easy', 'normal', 'hard', 'oni', 'kiwami'];
const descriptors = [
  ...['path', 'sum', 'garden', 'lights', 'sort'].flatMap(game =>
    modes.map(mode => ({ id: `${game}-${mode}-v2`, game, mode, version: 2 }))),
  ...[
    ['easy', 'easy', 2], ['normal', 'normal', 3], ['hard', 'linked', 2],
    ['oni', 'oni', 2], ['kiwami', 'kiwami', 2],
  ].map(([mode, storageMode, version]) => ({
    id: `circuit-${storageMode}-v${version}`, game: 'circuit', mode, version,
  })),
  ...['path', 'sum', 'garden', 'lights', 'circuit', 'sort', 'balance', 'swap']
    .map(game => ({ id: game, game, mode: 'legacy', version: 1 })),
];
const byId = new Map(descriptors.map(item => [item.id, Object.freeze(item)]));
if (byId.size !== descriptors.length) throw Error('duplicate identifier');
function identifyDailyStorage(id) {
  if (typeof id !== 'string' || !byId.has(id)) return null;
  const descriptor = byId.get(id), key = `kihamda-daily-${id}`;
  return { ...descriptor, keys: [key, `${key}-previous`] };
}
module.exports = { identifyDailyStorage };

},"./idb-versioned-guard-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
function observeVersionedStorage(store,events,id,snapshot,onChange){
 const identity=identifyDailyStorage(id);if(!identity||!Array.isArray(snapshot)||snapshot.length!==2||!snapshot.every(x=>x===null||typeof x==='string')||typeof onChange!=='function')throw Error('invalid baseline');
 const keys=identity.keys,baseline=[...snapshot];let state='clean';
 function check(){if(state!=='clean')return state;try{if(keys.some((key,i)=>store.getItem(key)!==baseline[i]))state='changed'}catch(_){state='unavailable'}return state}
 function onStorage(event){if(event.storageArea!==store||(event.key!==null&&!keys.includes(event.key)))return;const old=state;if(state==='clean'&&(event.key===null||event.newValue!==baseline[keys.indexOf(event.key)]))state='changed';if(old!==state)onChange(state)}
 events.addEventListener('storage',onStorage);check();return {check,dispose:()=>events.removeEventListener('storage',onStorage)};
}
module.exports={observeVersionedStorage};

},"./idb-versioned-capture-prototype.cjs":function(require,module,exports){
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {observeVersionedStorage}=require('./idb-versioned-guard-prototype.cjs');
// Reads only the exact selected keys; callers must guard again before any database write.
function captureVersioned(store,events,parse,id,onChange){
 const identity=identifyDailyStorage(id);if(!identity||typeof parse!=='function')return {state:'invalid'};
 let snapshot;try{snapshot=identity.keys.map(key=>store.getItem(key))}catch(_){return {state:'unavailable'}}
 const guard=observeVersionedStorage(store,events,id,snapshot,onChange),before=guard.check();
 if(before!=='clean'){guard.dispose();return {state:before}}
 let result;try{result=parse(id,snapshot)}catch(_){guard.dispose();return {state:'invalid'}}const after=guard.check();
 if(after!=='clean'||result.state!=='ready'){guard.dispose();return {state:after!=='clean'?after:result.state}}
 return {state:'ready',identity:result.identity,records:result.records,snapshot:result.snapshot,guard};
}
module.exports={captureVersioned};


},"./idb-versioned-import-prototype.cjs":function(require,module,exports){
// Isolated import parser. A caller must supply the exact game/version validator.
const {identifyDailyStorage} = require('./idb-versioned-keys-prototype.cjs');
function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}
function parseImport(id, snapshot, validate) {
  const identity = identifyDailyStorage(id);
  if (!identity || !Array.isArray(snapshot) || snapshot.length !== 2 ||
      !snapshot.every(value => value === null || typeof value === 'string') || typeof validate !== 'function')
    return {state:'invalid'};
  const items = [];
  try {
    for (const raw of snapshot) {
      if (raw === null) continue;
      const item = JSON.parse(raw);
      if (!item || Array.isArray(item) || typeof item !== 'object' || !validDate(item.date) || validate(item, identity) !== true)
        return {state:'invalid'};
      items.push(item);
    }
  } catch (_) { return {state:'invalid'}; }
  if (new Set(items.map(item => item.date)).size !== items.length) return {state:'invalid'};
  items.sort((a,b) => b.date.localeCompare(a.date));
  return {state:'ready', identity, records:items, snapshot:[...snapshot]};
}
module.exports = {parseImport};

},"./sort-history-validator-prototype.cjs":function(require,module,exports){
// Isolated replay validator for versioned daily bottle records.
function validateSortHistory(initial, actions, fixedTargets, limit) {
  if (!Array.isArray(actions) || actions.length > 10000 || (limit !== null && actions.length > limit)) return false;
  const tubes = initial.map(tube => [...tube]);
  const won = () => fixedTargets ? tubes.every((tube, i) => i === 3 ? tube.length === 0 : tube.length === 3 && tube.every(color => color === i)) : tubes.every(tube => tube.length === 0 || (tube.length === 3 && tube.every(color => color === tube[0])));
  for (const action of actions) {
    if (!Array.isArray(action) || action.length !== 2 || won()) return false;
    const [from, to] = action;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= 4 || to < 0 || to >= 4 || from === to || !tubes[from].length || tubes[to].length >= 3 || (tubes[to].length && tubes[to].at(-1) !== tubes[from].at(-1))) return false;
    tubes[to].push(tubes[from].pop());
  }
  return true;
}
if (typeof module !== 'undefined') module.exports = {validateSortHistory};

},"./sort-import-parser-prototype.cjs":function(require,module,exports){
const {parseImport}=require('./idb-versioned-import-prototype.cjs');
const {identifyDailyStorage}=require('./idb-versioned-keys-prototype.cjs');
const {validateSortHistory}=require('./sort-history-validator-prototype.cjs');
function parseSortImport(id,snapshot,generate){
  const identity=identifyDailyStorage(id);
  if(identity?.game!=='sort'||identity.version!==2||typeof generate!=='function')return {state:'invalid'};
  return parseImport(id,snapshot,(record,identity)=>{
    const puzzle=generate(identity.mode,record.date);
    return validateSortHistory(puzzle.tubes,record.actions,['oni','kiwami'].includes(identity.mode),identity.mode==='kiwami'?puzzle.limit:null);
  });
}
module.exports={parseSortImport};

}},cache={};function require(id){if(cache[id])return cache[id].exports;if(!sources[id])throw Error('missing '+id);const module={exports:{}};cache[id]=module;sources[id](require,module,module.exports);return module.exports}return {capture:require('./idb-versioned-capture-prototype.cjs').captureVersioned,validateHistory:require('./sort-history-validator-prototype.cjs').validateSortHistory,createParser:generate=>(id,snapshot)=>require('./sort-import-parser-prototype.cjs').parseSortImport(id,snapshot,generate)}})();

// Result navigation follows the result status and never changes saved progress.
const nextGames = document.createElement('section');
nextGames.className = 'next-games';
nextGames.hidden = true;
nextGames.setAttribute('aria-labelledby', 'next-games-title');
const nextTitle = document.createElement('h2');
nextTitle.id = 'next-games-title';
nextTitle.textContent = '次に遊ぶなら';
const nextLinks = document.createElement('div');
nextLinks.className = 'next-games-links';
for (const game of Object.hasOwn(relatedGames, id) ? relatedGames[id] : []) {
  const link = document.createElement('a');
  link.href = document.body.dataset.game ? `play-${game}.html` : `game.html?game=${game}`;
  link.textContent = `${gameCatalog[game].title} →`;
  link.dataset.game = game;
  nextLinks.append(link);
}
const tomorrow = document.createElement('p');
tomorrow.textContent = '日替わりパズルは明日も新しい問題で遊べるよ。';
const dailyOrder = ['swap','balance','circuit','lights','garden','sum','path','sort'];
const dailyIndex = dailyOrder.indexOf(id);
const dailyLink = document.createElement('a');
function setDailyLink(game, label) {
  const query = ['swap','balance','lights','sort'].includes(game) ? 'mode=daily' : '';
  dailyLink.href = document.body.dataset.game
    ? `play-${game}.html${query ? `?${query}` : ''}`
    : `game.html?game=${game}${query ? `&${query}` : ''}`;
  dailyLink.textContent = `${label}：${gameCatalog[game].title} →`;
  dailyLink.dataset.game = game;
}
// Saved progress is considered only after the game's own parser validates it.
let swapModelLoading;
const dailyAssetBase = document.currentScript?.src;
let dailyLevelsLoading;
async function findUntouchedDaily() {
  const candidates = dailyOrder.filter(game => game !== id);
  const date = todayInTokyo();
  try {
    for (const game of [...candidates]) {
      if (localStorage.getItem(`kihamda-daily-clear-v1-${game}-${date}`) === '1') {
        candidates.splice(candidates.indexOf(game), 1);
      } else if (game === 'swap' || game === 'balance') {
        const raw = localStorage.getItem(`kihamda-daily-result-v1-${game}-${date}`);
        let result;
        try { result = raw === null ? null : JSON.parse(raw); } catch (_) { result = null; }
        if (Number.isSafeInteger(result) && result >= 0 && (game === 'swap' || result === 1)) {
          candidates.splice(candidates.indexOf(game), 1);
        }
      }
    }
    if (!candidates.length) return 'all-cleared';
    if (!gardenLevels || !sumLevels || !pathLevels) {
      if (!dailyAssetBase) throw Error('daily data path unavailable');
      dailyLevelsLoading ||= Promise.all([gardenLevels,sumLevels,pathLevels].map(async (levels,index) => {
        if (levels) return levels;
        const game=['garden','sum','path'][index];
        const response=await fetch(new URL(`${game}-levels.json`,dailyAssetBase));
        if (!response.ok) throw Error('daily data unavailable');
        return response.json();
      })).then(([garden,sum,path])=>{gardenLevels ||= garden;sumLevels ||= sum;pathLevels ||= path;})
        .catch(error=>{dailyLevelsLoading=null;throw error});
      await dailyLevelsLoading;
    }
    const inspected = [...candidates], clearedGames = new Set(), unknownGames = new Set();
    function noteProgress(game, valid, untouched) {
      if (!valid) unknownGames.add(game);
      else if (!untouched) clearedGames.add(game);
      if (!valid || !untouched) {
        const index=candidates.indexOf(game);
        if (index!==-1) candidates.splice(index,1);
      }
    }
    const parsers = {
      circuit: candidates.includes('circuit') ? circuitRecoveryModules.createParser() : null,
      lights: candidates.includes('lights') ? lightsRecoveryModules.createParser() : null,
      garden: candidates.includes('garden') ? gardenRecoveryModules.createParser() : null,
      sum: candidates.includes('sum') ? recoveryModules.createParser({sum:generateFiveSum}) : null,
      path: candidates.includes('path') ? pathRecoveryModules.createParser({pathLevels,pathGenerator:generatePathPuzzle}) : null,
      sort: candidates.includes('sort') ? sortRecoveryModules.createParser(generateTrialSortPuzzle) : null,
    };
    function eligibleProgress(game, key, parsed, acceptCleared=false) {
      if (parsed.state !== 'ready') return false;
      if (key === 'sum' || key === 'path') {
        return parsed.records.every(record => {
          if (record.date < date) return true;
          if (record.date !== date) return false;
          if (game === 'path') return acceptCleared || record.route.at(-1) !== generateFivePath('normal',date).goal;
          const puzzle=generateFiveSum('normal',date), selected=puzzle.values.filter((_,i)=>record.cells[i]);
          return acceptCleared || selected.length!==3 || selected.reduce((sum,value)=>sum+value,0)!==puzzle.target;
        });
      }
      const mode = key.split('-')[1] === 'linked' ? 'hard' : key.split('-')[1];
      function cleared(record) {
        if (game === 'lights') return !record.cells.some(Boolean);
        if (game === 'circuit') {
          const [y,m,d] = record.date.split('-').map(Number), size = mode === 'kiwami' ? 5 : mode === 'oni' ? 4 : 3;
          const puzzle = size > 3 ? generateHighCircuitPuzzle(y,m,d,size) : (mode === 'easy' ? generateEasyCircuitPuzzle : mode === 'hard' ? generateHardCircuitPuzzle : generateNormalCircuitPuzzle)(y,m,d);
          return circuitSolved(puzzle.masks.map((mask,i) => rotateCircuit(mask,record.turns[i])),size,puzzle.start ?? 0,puzzle.end ?? 8);
        }
        if (game === 'garden') {
          const day=Math.floor(Date.parse(record.date+'T00:00:00Z')/86400000), options=gardenLevels[mode], n=options.length;
          const solution=options[((day+(['oni','kiwami'].includes(mode)?7:5)*Math.floor(day/n))%n+n)%n];
          return record.cells.every((value,i)=>(value===1)===Boolean(solution&(1<<i)));
        }
        if (game === 'sum') {
          const puzzle=generateFiveSum(mode,record.date), count=mode==='kiwami'?3:mode==='oni'?2:1;
          const groups=Array.from({length:count},(_,i)=>puzzle.values.filter((_,j)=>record.owners[j]===i));
          const sums=groups.map(group=>group.reduce((a,b)=>a+b,0));
          return groups.every(group=>group.length===3) && (mode==='hard' ? sums[0]===puzzle.target && groups[0].filter(value=>value%2===0).length===2 && groups[0].filter(value=>value%2===0).reduce((a,b)=>a+b,0)===puzzle.evenSum : mode==='oni' ? sums.every((value,i)=>value===puzzle.targets[i]) : mode==='kiwami' ? sums[1]-sums[0]===puzzle.offsets[0] && sums[2]-sums[1]===puzzle.offsets[1] : sums[0]===puzzle.target);
        }
        if (game === 'path') {
          const puzzle=generateFivePath(mode,record.date), route=validPathSteps(puzzle,record.steps);
          return route.trail.at(-1)===puzzle.goal;
        }
        if (game === 'sort') {
          const tubes=generateTrialSortPuzzle(mode,record.date).tubes.map(tube=>[...tube]);
          for (const [from,to] of record.actions) tubes[to].push(tubes[from].pop());
          return ['oni','kiwami'].includes(mode) ? tubes.every((tube,i)=>i===3 ? !tube.length : tube.length===3 && tube.every(color=>color===i)) : tubes.every(tube=>!tube.length || tube.length===3 && tube.every(color=>color===tube[0]));
        }
        return true;
      }
      return parsed.records.every(record => record.date < date || (record.date === date && (acceptCleared || !cleared(record))));
    }
    function validUnclearedSession(game, key, raw, acceptCleared=false) {
      const match = game === 'swap'
        ? key.match(/^kihamda-swap-v1-(easy|normal|hard|oni|kiwami)-daily(?:-previous)?$/)
        : key.match(/^kihamda-balance-daily-v1-(easy|normal|hard|oni|kiwami)(?:-previous)?$/);
      if (!match) return false;
      try {
        const value=JSON.parse(raw), day=value?.date, time=Date.parse(`${day}T00:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==day || day>date) return false;
        const latest = game==='swap' ? `kihamda-swap-v1-${match[1]}-daily` : `kihamda-balance-daily-v1-${match[1]}`;
        const other=localStorage.getItem(key.endsWith('-previous')?latest:`${latest}-previous`);
        if (other!==null && JSON.parse(other)?.date===day) return false;
        const readonly={getItem:name=>name===latest?raw:null,setItem(){throw Error('read only')},removeItem(){throw Error('read only')}};
        const session=game==='swap' ? swapFive.makeSession(readonly,match[1],{date:day}) : makeBalanceSession(readonly,match[1],{date:day});
        const result=session.load();
        return result.ok && !result.warning && (day<date || acceptCleared || session.view().wins===0);
      } catch (_) { return false; }
    }
    function validUnclearedBalanceLegacy(records, acceptCleared=false) {
      if (!Array.isArray(records) || records.length>2 || new Set(records.map(record=>record?.date)).size!==records.length) return false;
      return records.every(value=>{
        const day=value?.date, time=Date.parse(`${day}T00:00:00Z`);
        const index=n=>Number.isInteger(n)&&n>=0&&n<4;
        return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(time) &&
          new Date(time).toISOString().slice(0,10)===day && day<=date &&
          Array.isArray(value.pairs) && value.pairs.length<=6 &&
          value.pairs.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(index)&&pair[0]!==pair[1]) &&
          new Set(value.pairs.map(pair=>[...pair].sort().join('-'))).size===value.pairs.length &&
          Array.isArray(value.answer) && value.answer.length<=4 && value.answer.every(index) &&
          new Set(value.answer).size===value.answer.length && Number.isSafeInteger(value.count) &&
          value.count>=value.pairs.length && typeof value.finished==='boolean' && (!value.finished||value.answer.length===4) &&
          (day<date || acceptCleared || !value.finished || !value.answer.every((item,i)=>item===generateDailyBalance(day)[i]));
      });
    }
    function validUnclearedSwapLegacy(records, acceptCleared=false) {
      if (!Array.isArray(records) || records.length > 2 || new Set(records.map(record=>record?.date)).size !== records.length) return false;
      return records.every(record=>{
        const day=record?.date, time=Date.parse(`${day}T00:00:00Z`), values=record?.values;
        if (typeof day!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==day || day>date ||
            !Number.isSafeInteger(record.moves) || record.moves<0 || !Array.isArray(values) || values.length!==9 ||
            !values.every(value=>Number.isInteger(value)&&value>=1&&value<=9) || new Set(values).size!==9) return false;
        if (day<date || acceptCleared) return true;
        const sums=v=>[v[0]+v[1]+v[2],v[3]+v[4]+v[5],v[6]+v[7]+v[8],v[0]+v[3]+v[6],v[1]+v[4]+v[7],v[2]+v[5]+v[8]];
        const goalSums=sums(generateDailySwap(day).goal);
        return sums(values).some((value,i)=>value!==goalSums[i]);
      });
    }
    function validUnclearedSortLegacy(records, acceptCleared=false) {
      if (!Array.isArray(records) || records.length>2 || new Set(records.map(record=>record?.date)).size!==records.length) return false;
      try {
        return records.every(record=>{
        const day=record?.date, time=Date.parse(`${day}T00:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==day || day>date) return false;
        const tubes=generateDailySortPuzzle(...day.split('-').map(Number));
        if (!sortRecoveryModules.validateHistory(tubes,record.actions,false,null)) return false;
        for (const [from,to] of record.actions) tubes[to].push(tubes[from].pop());
        return day<date || acceptCleared || !tubes.every(tube=>!tube.length || tube.length===3 && tube.every(color=>color===tube[0]));
        });
      } catch (_) { return false; }
    }
    function validUnclearedBoardLegacy(game, records, acceptCleared=false) {
      if (!Array.isArray(records) || records.length>2 || new Set(records.map(record=>record?.date)).size!==records.length) return false;
      try {
        return records.every(record=>{
        const day=record?.date, time=Date.parse(`${day}T00:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==day || day>date || !Number.isSafeInteger(record.moves) || record.moves<0) return false;
        if (game==='garden') return Array.isArray(record.cells) && record.cells.length===16 && record.cells.every(cell=>typeof cell==='boolean') && (day<date || acceptCleared || record.cells.some((cell,i)=>Number(cell)!==((generateLegacyGarden(day)>>i)&1)));
        if (game==='lights') return Array.isArray(record.cells) && record.cells.length===16 && record.cells.every(cell=>typeof cell==='boolean') && (day<date || acceptCleared || record.cells.some(Boolean));
        if (!Array.isArray(record.turns) || record.turns.length!==9 || !record.turns.every(turn=>Number.isInteger(turn)&&turn>=0&&turn<4)) return false;
        const puzzle=generateCircuitPuzzle(...day.split('-').map(Number));
        return day<date || acceptCleared || !circuitSolved(puzzle.masks.map((mask,i)=>rotateCircuit(mask,record.turns[i])),3,puzzle.start ?? 0,puzzle.end ?? 8);
        });
      } catch (_) { return false; }
    }
    // Fixed pages load the swap model only when an existing record needs validation.
    if (candidates.includes('swap') && typeof swapFive === 'undefined' &&
        Array.from({length:localStorage.length}, (_,i)=>localStorage.key(i)).some(key=>
          /^kihamda-swap-v1-(easy|normal|hard|oni|kiwami)-daily(?:-previous)?$/.test(key))) {
      if (!dailyAssetBase) throw Error('swap model path unavailable');
      swapModelLoading ||= new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=new URL('swap-five.js',dailyAssetBase).href;
        script.onload=resolve; script.onerror=()=>reject(Error('swap model unavailable'));
        document.head.append(script);
      }).catch(error=>{swapModelLoading=null;throw error});
      await swapModelLoading;
      if (typeof swapFive === 'undefined') throw Error('swap model unavailable');
    }
    for (let i=0; i<localStorage.length; i++) {
      const key=localStorage.key(i);
      for (const game of inspected) {
        const resultPrefix=`kihamda-daily-result-v1-${game}-`;
        if (key?.startsWith(resultPrefix)) {
          const resultDate=key.slice(resultPrefix.length);
          const time=Date.parse(`${resultDate}T00:00:00Z`);
          if (/^\d{4}-\d{2}-\d{2}$/.test(resultDate) && Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===resultDate && resultDate<=date) {
            let result;
            try { result=JSON.parse(localStorage.getItem(key)); } catch (_) { result=null; }
            if (Number.isSafeInteger(result) && result>=0 && (game==='swap' || result<=1) && (resultDate<date || game==='balance' && result===0)) continue;
          }
        }
        if ((game==='swap' || game==='balance') && validUnclearedSession(game,key,localStorage.getItem(key),true)) {
          noteProgress(game,true,validUnclearedSession(game,key,localStorage.getItem(key))); continue;
        }
        if (game==='swap' && (key==='kihamda-daily-swap' || key==='kihamda-daily-swap-previous')) {
          try {
            const records=['kihamda-daily-swap','kihamda-daily-swap-previous'].map(name=>localStorage.getItem(name)).filter(raw=>raw!==null).map(raw=>JSON.parse(raw));
            if (validUnclearedSwapLegacy(records,true)) { noteProgress(game,true,validUnclearedSwapLegacy(records)); continue; }
          } catch (_) {}
        }
        if (game==='balance' && (key==='kihamda-daily-balance' || key==='kihamda-daily-balance-previous')) {
          try {
            const records=['kihamda-daily-balance','kihamda-daily-balance-previous'].map(name=>localStorage.getItem(name)).filter(raw=>raw!==null).map(raw=>JSON.parse(raw));
            if (validUnclearedBalanceLegacy(records,true)) { noteProgress(game,true,validUnclearedBalanceLegacy(records)); continue; }
          } catch (_) {}
        }
        if ((game==='sort' || game==='lights' || game==='circuit' || game==='garden') && (key===`kihamda-daily-${game}` || key===`kihamda-daily-${game}-previous`)) {
          try {
            const base=`kihamda-daily-${game}`;
            const records=[base,`${base}-previous`].map(name=>localStorage.getItem(name)).filter(raw=>raw!==null).map(raw=>JSON.parse(raw));
            const valid=game==='sort' ? validUnclearedSortLegacy(records,true) : validUnclearedBoardLegacy(game,records,true);
            const untouched=game==='sort' ? validUnclearedSortLegacy(records) : validUnclearedBoardLegacy(game,records);
            if (valid) { noteProgress(game,true,untouched); continue; }
          } catch (_) {}
        }
        if ((game==='sum' || game==='path') && (key===`kihamda-daily-${game}` || key===`kihamda-daily-${game}-previous`)) {
          const base=`kihamda-daily-${game}`;
          const parsed=parsers[game](game,[localStorage.getItem(base),localStorage.getItem(`${base}-previous`)]);
          if (eligibleProgress(game,game,parsed,true)) { noteProgress(game,true,eligibleProgress(game,game,parsed)); continue; }
        }
        const progressMatch = key?.match(/^kihamda-daily-(.+-v[23])(?:-previous)?$/);
        if (progressMatch && parsers[game] && progressMatch[1].startsWith(`${game}-`)) {
          const base = `kihamda-daily-${progressMatch[1]}`;
          const parsed = parsers[game](progressMatch[1], [localStorage.getItem(base), localStorage.getItem(`${base}-previous`)]);
          if (eligibleProgress(game,progressMatch[1],parsed,true)) { noteProgress(game,true,eligibleProgress(game,progressMatch[1],parsed)); continue; }
        }
        if (key?.startsWith(`kihamda-daily-${game}`) || key?.startsWith(`kihamda-daily-result-v1-${game}-`) ||
            (game==='swap' && /^kihamda-swap-v1-.*-daily(?:-previous)?$/.test(key)) ||
            (game==='balance' && /^kihamda-balance-(?:daily-v1-|v1-.*-\d{4}-\d{2}-\d{2})/.test(key))) {
          noteProgress(game,false,false);
        }
      }
    }
    let databases=null;
    if (typeof indexedDB.databases==='function') {
      let timer;
      try {
        databases=await Promise.race([
          indexedDB.databases(),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('database listing timeout')),3000)})
        ]);
      } catch (_) { /* Try opening the existing database instead. */ }
      finally { clearTimeout(timer); }
    }
    if (!databases || databases.some(item=>item.name==='kihamda-games-daily')) {
      const keys=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('kihamda-games-daily');
        let timedOut=false, absent=false;
        const timer=setTimeout(()=>{timedOut=true;reject(Error('database timeout'))},3000);
        request.onupgradeneeded=()=>{absent=true;request.transaction.abort()};
        request.onerror=()=>{clearTimeout(timer);if(absent)resolve([]);else reject(request.error)};
        request.onsuccess=()=>{
          const db=request.result;
          if (timedOut) {db.close();return}
          try {
            const tx=db.transaction('games','readonly'), store=tx.objectStore('games'), keys=store.getAllKeys(), entries=[];
            keys.onsuccess=()=>{
              for (const key of keys.result) {
                if (typeof key!=='string' || !inspected.some(game=>key===game || key.startsWith(`${game}-`))) continue;
                const request=store.get(key);
                request.onsuccess=()=>entries.push([key,request.result]);
              }
            };
            tx.oncomplete=()=>{clearTimeout(timer);db.close();resolve(entries)};
            tx.onabort=tx.onerror=()=>{clearTimeout(timer);db.close();reject(tx.error)};
          } catch(error) {clearTimeout(timer);db.close();reject(error)}
        };
      });
      for (const [key,records] of keys) {
        if (typeof key!=='string') continue;
        const game=inspected.find(item=>key===item || key.startsWith(`${item}-`));
        if (!game) continue;
        const parser=parsers[game];
        let valid=false, untouched=false;
        const legacy = game==='swap' && key==='swap' ? validUnclearedSwapLegacy
          : game==='balance' && key==='balance' ? validUnclearedBalanceLegacy
          : game==='sort' && key==='sort' ? validUnclearedSortLegacy
          : ['lights','circuit','garden'].includes(game) && key===game ? (items,allow)=>validUnclearedBoardLegacy(game,items,allow) : null;
        if (legacy) { valid=legacy(records,true); untouched=legacy(records); }
        else if (parser && Array.isArray(records) && records.length<=2) {
          const parsed=parser(key, [records[0]===undefined?null:JSON.stringify(records[0]), records[1]===undefined?null:JSON.stringify(records[1])]);
          valid=eligibleProgress(game,key,parsed,true); untouched=eligibleProgress(game,key,parsed);
        }
        noteProgress(game,valid,untouched);
      }
    }
    if (!candidates.length && inspected.every(game=>clearedGames.has(game) && !unknownGames.has(game))) return 'all-cleared';
    return dailyOrder.slice(dailyIndex+1).concat(dailyOrder.slice(0,dailyIndex)).find(game=>candidates.includes(game)) ?? null;
  } catch (_) { return null; }
}
const dailyLinks = document.createElement('div');
dailyLinks.className = 'next-games-links next-daily';
const dailyNotice = document.createElement('p');
dailyNotice.setAttribute('role', 'status');
dailyNotice.hidden = true;
if (dailyIndex !== -1) setDailyLink(dailyOrder[(dailyIndex+1)%dailyOrder.length], 'ほかの今日のパズル');
dailyLinks.append(dailyLink);
nextGames.append(nextTitle, nextLinks, dailyNotice, dailyLinks, tomorrow);
function trackNextGameClick(event) {
  const link = event.target.closest('a[data-game]');
  if (link && nextGames.contains(link)) trackGameEvent('next_game_click', {next_game_id:link.dataset.game});
}
nextGames.addEventListener('click', trackNextGameClick);
nextGames.addEventListener('auxclick', event => {
  if (event.button === 1) trackNextGameClick(event);
});
for (const [selector, method] of [['#copy-result','copy'], ['#share-result','web_share'], ['#share-x','x']]) {
  document.querySelector(selector).addEventListener('click', () => trackGameEvent('share_click', {method}));
}
document.querySelector('#controls').after(nextGames);
const pathGuide = document.querySelector('#path-guide');
if (pathGuide && id === 'path') pathGuide.hidden = false;
const gardenGuide = document.querySelector('#garden-guide');
if (gardenGuide && id === 'garden') gardenGuide.hidden = false;
const sumGuide = document.querySelector('#sum-guide');
if (sumGuide && id === 'sum') sumGuide.hidden = false;
const circuitGuide = document.querySelector('#circuit-guide');
if (circuitGuide && id === 'circuit') circuitGuide.hidden = false;
const sortGuide = document.querySelector('#sort-guide');
if (sortGuide && id === 'sort') sortGuide.hidden = false;
const balanceGuide = document.querySelector('#balance-guide');
if (balanceGuide && id === 'balance') balanceGuide.hidden = false;
const swapGuide = document.querySelector('#swap-guide');
if (swapGuide && id === 'swap') swapGuide.hidden = false;
const memoryGuide = document.querySelector('#memory-guide');
if (memoryGuide && id === 'memory') memoryGuide.hidden = false;
const orderGuide = document.querySelector('#order-guide');
if (orderGuide && id === 'order') orderGuide.hidden = false;
const dodgeGuide = document.querySelector('#dodge-guide');
if (dodgeGuide && id === 'dodge') dodgeGuide.hidden = false;
const timingGuide = document.querySelector('#timing-guide');
if (timingGuide && id === 'timing') timingGuide.hidden = false;
const recallGuide = document.querySelector('#recall-guide');
if (recallGuide && id === 'recall') recallGuide.hidden = false;
const codeGuide = document.querySelector('#code-guide');
if (codeGuide && id === 'code') codeGuide.hidden = false;
const slideGuide = document.querySelector('#slide-guide');
if (slideGuide && id === 'slide') slideGuide.hidden = false;
const shiftGuide = document.querySelector('#shift-guide');
if (shiftGuide && id === 'shift') shiftGuide.hidden = false;
const seriesGuide = document.querySelector('#series-guide');
if (seriesGuide && id === 'series') seriesGuide.hidden = false;
const mirrorGuide = document.querySelector('#mirror-guide');
if (mirrorGuide && id === 'mirror') mirrorGuide.hidden = false;
const numberGuide = document.querySelector('#number-guide');
if (numberGuide && id === 'number') numberGuide.hidden = false;
const threeGuide = document.querySelector('#three-guide');
if (threeGuide && id === 'three') threeGuide.hidden = false;
const lightsGuide = document.querySelector('#lights-guide');
if (lightsGuide && id === 'lights') lightsGuide.hidden = false;
let dailyLookup = 0;
function isGameClear(result) {
  return /^(クリア！|ゴール！|正解！|あなたの勝ち！|[○×]の勝ち)/.test(result)
    || (id === 'series' && /^[0-5] \/ 5問正解$/.test(result))
    || (id === 'timing' && /　完了・差の合計 /.test(result));
}
function markGameStarted() {
  if (analyticsStarted) return;
  analyticsStarted=true;
  const mode=category.textContent.startsWith('今日のパズル')?'daily':category.textContent.startsWith('チャレンジ')?'challenge':'normal';
  trackGameEvent('game_start', {mode});
}
function updateNextGames() {
  const result = status.textContent;
  const cleared = isGameClear(result);
  nextGames.hidden = !cleared || !Object.hasOwn(relatedGames, id);
  const isDaily = dailyIndex !== -1 && category.textContent.startsWith('今日のパズル');
  if (cleared && analyticsStarted && !analyticsCleared) {
    analyticsCleared=true;
    trackGameEvent('game_clear', {mode:isDaily?'daily':category.textContent.startsWith('チャレンジ')?'challenge':'normal'});
    if (isDaily) trackGameEvent('daily_clear');
  }
  const isChallenge = dailyIndex !== -1 && category.textContent.startsWith('チャレンジ');
  tomorrow.hidden = !isDaily;
  const lookup=++dailyLookup;
  dailyNotice.hidden = true;
  dailyLinks.hidden = !isDaily && !isChallenge;
  if (cleared && isChallenge) setDailyLink(id, '今日のパズルを遊ぶ');
  if (cleared && isDaily) {
    setDailyLink(dailyOrder[(dailyIndex+1)%dailyOrder.length], 'ほかの今日のパズル');
    const lookupDate=todayInTokyo();
    findUntouchedDaily().then(game=>{
      if (lookup!==dailyLookup || lookupDate!==todayInTokyo()) return;
      if (game === 'all-cleared') {
        dailyNotice.textContent = '今日のパズルはすべてクリア済み！';
        dailyNotice.hidden = false;
        dailyLinks.hidden = true;
      } else if (game) {
        setDailyLink(game, 'おすすめの今日のパズル');
      } else {
        dailyNotice.textContent = '未クリアのパズルを確認できませんでした。';
        dailyNotice.hidden = false;
      }
    });
  }
}
new MutationObserver(updateNextGames).observe(status, {childList:true, characterData:true, subtree:true});
new MutationObserver(updateNextGames).observe(category, {childList:true, characterData:true, subtree:true});
// A different tab can finish a recommended daily puzzle while this result is open.
window.addEventListener('storage', event => {
  if (!nextGames.hidden && category.textContent.startsWith('今日のパズル') &&
      (event.key === null || event.key.startsWith('kihamda-daily-') ||
       /^kihamda-(?:swap-v1-.*-daily|balance-daily-v1-)/.test(event.key))) updateNextGames();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !nextGames.hidden && category.textContent.startsWith('今日のパズル')) updateNextGames();
});
start();

function pathFiveVolatile(reset) {
  const date=pathDate??todayInTokyo(),puzzle=generateFivePath(pathDifficulty,date);
  const {start:startCell,goal,marks}=puzzle,size=puzzle.size||5,portals=puzzle.portal||[],neighbors=i=>[i-size,i+size,...(i%size?[i-1]:[]),...(i%size<size-1?[i+1]:[])].filter(x=>x>=0&&x<size*size);
  category.textContent=pathDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;instructions.textContent=pathDifficulty==='normal'?gameCatalog.path.instructions:`すべてのマスを1回ずつ通ってゴールしよう。${marks.length?'数字は1から順に通るよ。':''}${portals.length?'ワープに入ると、もう一方へ移動するよ。':''}`;
  const group=document.createElement('div');group.className='lights-modes path-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
  for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]){const b=document.createElement('button');b.type='button';b.dataset.difficulty=value;b.textContent=label;b.setAttribute('aria-pressed',String(value===pathDifficulty));b.addEventListener('click',event=>{if(value===pathDifficulty)return;pathDifficulty=value;start();if(event.detail===0)document.querySelector(`.path-modes [data-difficulty="${value}"]`)?.focus()});group.append(b)}status.before(group);
  const back=document.createElement('button');back.type='button';back.className='path-undo';back.textContent='1手もどす';board.after(back);cleanup=()=>{group.remove();back.remove()};
  const storage={load:()=>null,clear:()=>true,save:()=>true,isCurrent:()=>true};let route=[startCell],steps=[],moves=0,won=false;board.classList.add('path');board.dataset.pathSize=size;board.style.setProperty('--path-size',size);
  if(reset){storage.load();storage.clear();storage.load();storage.save({steps:[],moves:0})}
  currentDailyStorage=storage;
  const buttons=[];function persist(){return true}
  function undo(){const step=steps.pop();if(!step)return;route.splice(-step.length);moves++;won=false;if(persist())render()}
  back.addEventListener('click',undo);
  function move(i,event){const previous=steps.length?route[route.length-1-steps.at(-1).length]:null;if(i===previous){undo();return}if(won)return;if(route.includes(i)){status.textContent='通ったマスには戻れないよ。1つ前のマスを押してね。';return}if(!neighbors(route.at(-1)).includes(i)){status.textContent='上下左右の隣のマスを押してね。';return}const next=marks.filter(x=>route.includes(x)).length,mark=marks.indexOf(i);if(mark>=0&&mark!==next){status.textContent='数字は1から順番に通ろう。';return}if(i===goal&&(route.length!==size*size-1||next!==marks.length)){status.textContent='数字とほかのマスをすべて通ってからゴールしよう。';return}const step=[i];if(portals.includes(i)){const other=portals[portals.indexOf(i)^1];if(route.includes(other))return;step.push(other)}route.push(...step);steps.push(step);moves++;won=route.at(-1)===goal;if(!persist())return;markGameStarted();render();if(step.length===2){announcement.textContent=`ワープ！ ${Math.floor(step[1]/size)+1}行${step[1]%size+1}列へ`;if(event?.detail===0)buttons[step[1]].focus()}}
  for(let i=0;i<size*size;i++)buttons.push(button('',event=>move(i,event)));
  function render(){const current=route.at(-1),next=marks.filter(i=>route.includes(i)).length,previous=steps.length?route[route.length-1-steps.at(-1).length]:null;buttons.forEach((b,i)=>{const tag=marks.indexOf(i),position=route.indexOf(i),label=i===startCell?'スタート':i===goal?'ゴール':tag>=0?`数字${tag+1}`:portals.includes(i)?'ワープ':'マス';b.textContent=i===startCell?'始':i===goal?'終':tag>=0?String(tag+1):portals.includes(i)?'↔':position>=0?'・':'';b.className=`path-cell${position>=0?' on':''}${i===current?' path-current':''}${portals.includes(i)?' path-portal':''}`;b.dataset.step=position>=0?String(position+1):'';b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${label}${position>=0?` 通過${position+1}番目`:''}${i===current?' 現在地':''}`);b.setAttribute('aria-pressed',String(position>=0));b.setAttribute('aria-disabled',String(won&&i!==previous))});back.disabled=steps.length===0;status.textContent=won?`クリア！ ${moves}手`:`${route.length} / ${size*size}マス`;if(won)offerCopy(`まいにち道つなぎ ${pathLabels[pathDifficulty]} ${date} ${moves}手\nhttps://game.kihamda.net/play-path.html?difficulty=${pathDifficulty}&version=2&date=${date}`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}}
  render();
}

function gardenFiveVolatile(reset){
  const date=gardenDate||todayInTokyo(),large=['oni','kiwami'].includes(gardenDifficulty),size=large?5:4,diagonal=['hard','oni','kiwami'].includes(gardenDifficulty),extreme=gardenDifficulty==='kiwami',day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000),options=gardenLevels[gardenDifficulty],n=options.length,solution=options[((day+(large?7:5)*Math.floor(day/n))%n+n)%n],bit=i=>(solution>>>i)&1,rows=Array.from({length:size},(_,r)=>Array.from({length:size},(_,c)=>bit(r*size+c)).reduce((a,b)=>a+b,0)),cols=Array.from({length:size},(_,c)=>Array.from({length:size},(_,r)=>bit(r*size+c)).reduce((a,b)=>a+b,0)),diag=Array.from({length:size},(_,i)=>bit(i*(size+1))).reduce((a,b)=>a+b,0),anti=Array.from({length:size},(_,i)=>bit((i+1)*(size-1))).reduce((a,b)=>a+b,0),region=[0,1,size,size+1].reduce((a,i)=>a+bit(i),0);
  category.textContent=gardenDate!==null?`チャレンジ ${date}`:`今日のパズル ${date}`;instructions.textContent=extreme?'行、列、対角線の数を合わせよう。中央以外の点対称の2マスは、どちらか1つに花を置くよ。':diagonal?'行、列、対角線の花の数を合わせよう。':gameCatalog.garden.instructions;const removeModes=setupGardenUI(date);
  const tools=document.createElement('div');tools.className='garden-tools';tools.setAttribute('role','group');tools.setAttribute('aria-label','置くもの');let mode=1;for(const [value,label] of [[1,'花を置く'],[2,'空きをメモ']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(value===mode));b.addEventListener('click',()=>{mode=value;for(const [i,x] of [...tools.children].entries())x.setAttribute('aria-pressed',String(i+1===mode))});tools.append(b)}status.before(tools);let hints=null;if(diagonal){hints=document.createElement('p');hints.className='garden-extra';hints.textContent=`↘ ${diag}個・↙ ${anti}個${extreme?`　枠の4マスは${region}個。選んだマスの対称位置は橙の枠`:''}`;status.before(hints)}cleanup=()=>{removeModes();tools.remove();hints?.remove()};
  board.classList.add('garden');board.dataset.gardenSize=size;board.style.setProperty('--garden-size',size);let cells=Array(size*size).fill(0),moves=0;const valid=saved=>Array.isArray(saved.cells)&&saved.cells.length===size*size&&saved.cells.every(v=>[0,1,2].includes(v))&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;const storage={load:()=>null,clear:()=>true,save:()=>true,isCurrent:()=>true};
  const clue=(value,label)=>{const el=document.createElement('span');el.className='garden-clue';el.textContent=value;el.setAttribute('aria-label',label);board.append(el)};clue('','');cols.forEach((v,c)=>clue(v,`${c+1}列の目標 ${v}`));const buttons=[];
  for(let r=0;r<size;r++){clue(rows[r],`${r+1}行の目標 ${rows[r]}`);for(let c=0;c<size;c++){const i=r*size+c;buttons.push(button('',()=>{if(cells.every((v,j)=>(v===1)===Boolean(solution&(1<<j))))return;cells[i]=cells[i]===mode?0:mode;moves++;if(!storage.save({cells,moves})){recoverDailyConflict();return}markGameStarted();render()}))}}
  function render(){const won=cells.every((v,i)=>(v===1)===Boolean(solution&(1<<i)));buttons.forEach((b,i)=>{const r=Math.floor(i/size),c=i%size,mark=diagonal?[r===c?'↘':'',r+c===size-1?'↙':''].join(''):'';b.className=`${cells[i]===1?'on':cells[i]===2?'garden-mark':''}${extreme&&r<2&&c<2?' garden-region':''}`;b.replaceChildren();const text=document.createElement('span');text.textContent=cells[i]===1?'✿':cells[i]===2?'×':'·';b.append(text);if(mark){const tag=document.createElement('span');tag.className='garden-diagonal';tag.textContent=mark;tag.setAttribute('aria-hidden','true');b.append(tag)}b.onfocus=()=>{if(extreme&&i!==12)buttons[size*size-1-i].classList.add('garden-pair')};b.onblur=()=>{buttons.forEach(x=>x.classList.remove('garden-pair'))};b.setAttribute('aria-pressed',String(cells[i]!==0));b.setAttribute('aria-label',`${r+1}行${c+1}列 ${cells[i]===1?'花':cells[i]===2?'空きメモ':'未選択'} 行の目標${rows[r]} 列の目標${cols[c]}${mark?` ${mark}の対角線`:''}${extreme&&i!==12?` 点対称は${size-r}行${size-c}列`:''}`)});const focused=buttons.indexOf(document.activeElement);if(extreme&&focused>=0&&focused!==12)buttons[size*size-1-focused].classList.add('garden-pair');status.textContent=won?`クリア！ ${moves}手で咲かせたよ`:`${moves}手`;if(won)offerCopy(`かずの花壇 ${gardenLabels[gardenDifficulty]} ${date} ${moves}手\nhttps://game.kihamda.net/play-garden.html?difficulty=${gardenDifficulty}&version=2&date=${date}`);else{copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true}}
  render();
}

async function lightsFive(reset) {
    const daily=params.get('mode')==='daily',size=lightsDifficulty==='kiwami'?5:4;
    let cells=Array(size*size).fill(false),moves=0,progress=null,dailyDate=null;const generation=runGeneration,selected=lightsDifficulty;let db,capture,busy=false,stopped=false;const isCurrent=()=>generation===runGeneration&&dailyDate===todayInTokyo();
    const toggle=i=>{const x=i%size,y=Math.floor(i/size);for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a>=0&&a<size&&b>=0&&b<size)cells[b*size+a]=!cells[b*size+a]}};
    const group=document.createElement('div');group.className='lights-modes';group.setAttribute('role','group');group.setAttribute('aria-label','難易度');
    for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]){const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===lightsDifficulty));option.addEventListener('click',event=>{if(value===lightsDifficulty)return;lightsDifficulty=value;start();if(event.detail===0)document.querySelector(`.lights-modes [data-difficulty="${value}"]`)?.focus()});group.append(option)}
    status.before(group);
    let legacyButton=null,notice=null;
    if(daily){
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),part=type=>parts.find(item=>item.type===type).value;
      const date=`${part('year')}-${part('month')}-${part('day')}`;dailyDate=date;category.textContent=`今日のパズル ${date}`;
      let oldRecord=false;try{for(const key of ['kihamda-daily-lights','kihamda-daily-lights-previous']){const raw=localStorage.getItem(key);if(raw===null)continue;try{if(JSON.parse(raw)?.date===date)oldRecord=true}catch(_){oldRecord=true}}}catch(_){oldRecord=true}
      if(oldRecord||lightsDifficulty==='legacy'){legacyButton=document.createElement('button');legacyButton.type='button';legacyButton.className='circuit-legacy';legacyButton.textContent=lightsDifficulty==='legacy'?'ふつうに戻る':'以前の問題を開く';legacyButton.addEventListener('click',event=>{lightsDifficulty=lightsDifficulty==='legacy'?'normal':'legacy';start();if(event.detail===0)(lightsDifficulty==='legacy'?document.querySelector('.circuit-legacy'):document.querySelector('.lights-modes [data-difficulty="normal"]'))?.focus()});board.after(legacyButton)}
      if(lightsVersion===null&&lightsRequested==='normal'&&lightsDifficulty==='normal'){notice=document.createElement('details');notice.className='circuit-notice';const summary=document.createElement('summary');summary.textContent='以前のリンクについて';const text=document.createElement('p');text.textContent='以前の共有リンクでは、今の「ふつう」が開くよ。以前の問題も今日の日付で遊べるよ。';notice.append(summary,text);if(!legacyButton){const open=document.createElement('button');open.type='button';open.className='circuit-legacy';open.textContent='以前の問題を開く';open.addEventListener('click',event=>{lightsDifficulty='legacy';start();if(event.detail===0)document.querySelector('.circuit-legacy')?.focus()});notice.append(open)}board.after(notice)}

      if(lightsDifficulty==='legacy') {let seed=Number(date.replace(/\D/g,''))>>>0;const indices=[...Array(16).keys()];for(let i=indices.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[indices[i],indices[j]]=[indices[j],indices[i]]}indices.slice(0,8).forEach(toggle);if(!cells.some(Boolean))toggle(0)}
      else {const day=Math.floor(Date.UTC(Number(part('year')),Number(part('month'))-1,Number(part('day')))/86400000),options=lightsBoards[lightsDifficulty],n=options.length,index=((day+7*Math.floor(day/n))%n+n)%n,bits=options[index];cells=cells.map((_,i)=>Boolean(bits&(1<<i)))}
    }else{category.textContent='パズル';const options=lightsBoards[lightsDifficulty==='legacy'?'normal':lightsDifficulty],bits=options[Math.floor(Math.random()*options.length)];cells=cells.map((_,i)=>Boolean(bits&(1<<i)))}
    cleanup=()=>{group.remove();legacyButton?.remove();notice?.remove()};
    const stop=()=>{if(stopped||!isCurrent())return;stopped=true;status.textContent='記録が変わったよ。画面を開き直してね。';restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select').forEach(b=>b.disabled=true)};
    let expired=false;function checkDate(){if(dailyDate===todayInTokyo()||expired||generation!==runGeneration)return;expired=true;stopped=true;capture?.guard?.dispose();board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);restart.disabled=false;status.textContent='日付が変わったよ。今日の問題を開いてね。';refreshDailyDate()}const timer=window.setInterval(checkDate,1000);document.addEventListener('visibilitychange',checkDate);
    const prior=cleanup;cleanup=()=>{stopped=true;window.clearInterval(timer);document.removeEventListener('visibilitychange',checkDate);capture?.guard?.dispose();db?.close();lightsRestartGuard=null;restart.disabled=false;prior()};restart.disabled=true;status.textContent='記録を読み込んでいるよ';
    try{const parser=lightsRecoveryModules.createParser();capture=lightsRecoveryModules.capture(localStorage,window,parser,`lights-${selected}-v2`,stop);if(capture.state!=='ready')throw Error('source invalid');db=await openRecoveryDatabase(stop);if(!isCurrent()||stopped){db.close();return}progress=await openLightsProgress({db,mode:selected,date:dailyDate,capture,parser,isCurrent:()=>isCurrent()&&!stopped});if(!isCurrent()||stopped)return;if(progress.state==='source-conflict'){const container=document.createElement('section');container.className='sum-recovery';status.before(container);const previous=cleanup;cleanup=()=>{container.remove();previous()};showLightsConflict({db,id:`lights-${selected}-v2`,mode:selected,loaded:progress.loaded,capture,parser,isCurrent:()=>isCurrent()&&!stopped,stop,container});return}if(progress.state!=='ready')throw Error(progress.state)}catch(_){if(isCurrent()&&!stopped){cleanup();cleanup=()=>{};lightsTemporary=true;try{games.lights(false)}finally{lightsTemporary=false}record.hidden=false;record.textContent='記録を読み込めないため、今回の進み具合は保存されないよ。'}return}
    const saved=progress.record;if(saved){cells=saved.cells.slice();moves=saved.moves}
    const initial=(()=>{const day=Math.floor(Date.parse(dailyDate+'T00:00:00Z')/86400000),options=lightsBoards[selected],n=options.length,bits=options[((day+7*Math.floor(day/n))%n+n)%n];return Array.from({length:size*size},(_,i)=>Boolean(bits&(1<<i)))})();
    async function persist(){if(busy||stopped||!isCurrent())return false;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);try{const result=await progress.save({date:dailyDate,cells:[...cells],moves});if(result!=='saved'){stop();if(result==='too-old')status.textContent='この日の記録は保存できないよ。新しい2日分の記録を残しているよ。';return false}return isCurrent()&&!stopped}catch(_){stop();status.textContent='保存できなかったよ。画面を開き直してね。';return false}finally{busy=false;if(isCurrent()&&!stopped){restart.disabled=false;board.querySelectorAll('button').forEach(b=>b.disabled=false)}}}
    const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.className='path-archive';archiveButton.textContent='退避した記録を見る';board.after(archiveButton);const archiveCleanup=cleanup;cleanup=()=>{archiveButton.remove();archiveCleanup()};
    archiveButton.onclick=event=>{if(busy||stopped||!isCurrent())return;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.lights-modes button,.circuit-legacy').forEach(b=>b.disabled=true);archiveButton.disabled=true;const section=document.createElement('section'),returnButton=document.createElement('button'),content=document.createElement('div');section.className='sum-recovery';returnButton.type='button';returnButton.textContent='ゲームに戻る';returnButton.onclick=()=>start();section.append(returnButton,content);archiveButton.after(section);const prior=cleanup;cleanup=()=>{section.remove();prior()};status.textContent='退避した記録';if(event.detail===0)returnButton.focus();const guard=()=>isCurrent()&&!stopped&&capture.guard.check()==='clean';const valid=record=>lightsRecoveryModules.createParser()(['lights',selected,'v2'].join('-'),[JSON.stringify(record),null]).state==='ready';openSumArchiveReview({db,id:['lights',selected,'v2'].join('-'),valid,guard,container:content,describe:record=>describeLightsRecord(record,selected),readMulti:recoveryModules.readMultiArchive,expectedMeta:JSON.stringify(progress.loaded.meta),onRestored:()=>{returnButton.textContent='復元した記録を開く'}})};
    restart.disabled=false;lightsRestartGuard=async event=>{if(busy||stopped)return;copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;cells=initial.slice();moves=0;if(await persist()){render();if(event?.detail===0)restart.focus()}};
    board.dataset.lightsSize=size;board.style.setProperty('--lights-columns',size);
    const buttons=cells.map((_,i)=>button('',async event=>{if(busy||stopped||!cells.some(Boolean))return;toggle(i);moves++;if(await persist()){markGameStarted();render();if(event.detail===0)buttons[i].focus()}}));
    function render(){const won=!cells.some(Boolean);cells.forEach((on,i)=>{buttons[i].className=on?'on':'';buttons[i].textContent=on?'✦':'·';buttons[i].setAttribute('aria-disabled',String(won));buttons[i].setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${on?'点灯':'消灯'}`)});status.textContent=cells.some(Boolean)?`${moves}手`:`クリア！ ${moves}手で消せたよ`;if(progress&&!cells.some(Boolean))offerCopy(`ひかりのスイッチ ${{easy:'かんたん',normal:'ふつう',hard:'難関',oni:'鬼',kiwami:'極',legacy:'以前の問題'}[lightsDifficulty]} ${dailyDate} ${moves}手\nhttps://game.kihamda.net/play-lights.html?mode=daily&difficulty=${lightsDifficulty}&version=${lightsDifficulty==='legacy'?'1':'2'}&date=${dailyDate}`)}if(reset)await lightsRestartGuard();else render();
}
async function circuitFive(reset) {
    const generation=runGeneration,selected=circuitDifficulty;let db,capture,progress,busy=false,stopped=false;const isCurrent=()=>generation===runGeneration;
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const part=type=>Number(parts.find(item=>item.type===type).value);
    const date=`${part('year')}-${String(part('month')).padStart(2,'0')}-${String(part('day')).padStart(2,'0')}`;
    category.textContent=`今日のパズル ${date}`;
    const modeGroup=document.createElement('div');modeGroup.className='circuit-modes';modeGroup.setAttribute('role','group');modeGroup.setAttribute('aria-label','難易度');
    for(const [value,label] of [['easy','かんたん'],['normal','ふつう'],['hard','難関'],['oni','鬼'],['kiwami','極']]) {
      const option=document.createElement('button');option.type='button';option.dataset.difficulty=value;option.textContent=label;option.setAttribute('aria-pressed',String(value===circuitDifficulty));
      option.addEventListener('click',event=>{if(value===circuitDifficulty)return;circuitDifficulty=value;start();if(event.detail===0)document.querySelector(`.circuit-modes [data-difficulty="${value}"]`).focus();});
      modeGroup.append(option);
    }
    status.before(modeGroup);
    let oldRecord=false,validOldRecord=false;
    try {
      for(const key of ['kihamda-daily-circuit','kihamda-daily-circuit-previous']) {
        const raw=localStorage.getItem(key);if(raw===null)continue;
        try { const saved=JSON.parse(raw);if(saved?.date===date){oldRecord=true;validOldRecord ||= Array.isArray(saved.turns)&&saved.turns.length===9&&saved.turns.every(n=>Number.isInteger(n)&&n>=0&&n<4)&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;} }
        catch (_) { oldRecord=true; }
      }
    } catch (_) { oldRecord=true; }
    let legacyButton=null;
    if(oldRecord||circuitDifficulty==='legacy') {
      legacyButton=document.createElement('button');legacyButton.type='button';legacyButton.className='circuit-legacy';
      legacyButton.textContent=circuitDifficulty==='legacy'?'ふつうに戻る':validOldRecord?'以前の記録を開く':'以前の問題を開く';
      legacyButton.addEventListener('click',event=>{circuitDifficulty=circuitDifficulty==='legacy'?'normal':'legacy';start();if(event.detail===0){const focus=circuitDifficulty==='legacy'?document.querySelector('.circuit-legacy'):document.querySelector('.circuit-modes [data-difficulty="normal"]');focus?.focus();}});
      status.before(legacyButton);
    }
    let legacyNotice=null;
    if(circuitVersion===null && circuitRequested==='normal' && circuitDifficulty==='normal') {
      legacyNotice=document.createElement('details');legacyNotice.className='circuit-notice';
      const summary=document.createElement('summary');summary.textContent='以前のリンクについて';
      const text=document.createElement('p');text.textContent='以前の共有リンクでは、今の「ふつう」が開くよ。以前の問題も今日の日付で遊べるよ。';
      legacyNotice.append(summary,text);
      if(!legacyButton) {
        const oldLink=document.createElement('button');oldLink.type='button';oldLink.className='circuit-legacy';oldLink.textContent='以前の問題を開く';
        oldLink.addEventListener('click',event=>{circuitDifficulty='legacy';start();if(event.detail===0)document.querySelector('.circuit-legacy')?.focus();});
        legacyNotice.append(oldLink);
      }
      board.after(legacyNotice);
    }
    cleanup=()=>{modeGroup.remove();legacyButton?.remove();legacyNotice?.remove()};
    const generator=circuitDifficulty==='easy'?generateEasyCircuitPuzzle:circuitDifficulty==='hard'?generateHardCircuitPuzzle:circuitDifficulty==='legacy'?generateCircuitPuzzle:generateNormalCircuitPuzzle;
    if(['hard','oni','kiwami'].includes(circuitDifficulty))instructions.textContent='押したマスと上下左右の道が回るよ。始から終まで、すべてのマスをつなげてね。';
    if(['easy','legacy'].includes(circuitDifficulty))instructions.textContent='マスを押して道を回そう。左の始から右の終まで、すべてのマスをつなげてね。';
    const size=circuitDifficulty==='oni'?4:circuitDifficulty==='kiwami'?5:3;
    const puzzle=size===3?generator(part('year'),part('month'),part('day')):generateHighCircuitPuzzle(part('year'),part('month'),part('day'),size);
    const {masks,turns:initial,start:begin=0,end=8}=puzzle;
    board.style.setProperty('--circuit-columns',size);board.dataset.circuitSize=size;board.dataset.circuitDifficulty=circuitDifficulty;
    const valid=saved=>Array.isArray(saved.turns)&&saved.turns.length===size*size&&saved.turns.every(n=>Number.isInteger(n)&&n>=0&&n<4)&&Number.isSafeInteger(saved.moves)&&saved.moves>=0;
    const id=({easy:'circuit-easy-v2',normal:'circuit-normal-v3',hard:'circuit-linked-v2',oni:'circuit-oni-v2',kiwami:'circuit-kiwami-v2'})[selected];let turns=[...initial],moves=0;
    const current=()=>isCurrent()&&date===todayInTokyo();
    const stop=()=>{if(stopped||!isCurrent())return;stopped=true;status.textContent='記録が変わったよ。画面を開き直してね。';restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true)};
    const checkDate=()=>{if(date===todayInTokyo()||!isCurrent()||stopped)return;stopped=true;capture?.guard?.dispose();board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.sum-recovery button,.sum-recovery select,.path-archive').forEach(b=>b.disabled=true);restart.disabled=false;status.textContent='日付が変わったよ。今日の問題を開いてね。';refreshDailyDate()};
    const timer=window.setInterval(checkDate,1000);document.addEventListener('visibilitychange',checkDate);
    const oldCleanup=cleanup;cleanup=()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',checkDate);capture?.guard?.dispose();db?.close();circuitRestartGuard=null;restart.disabled=false;oldCleanup()};
    restart.disabled=true;status.textContent='記録を読み込んでいるよ';
    try{const parser=circuitRecoveryModules.createParser();capture=circuitRecoveryModules.capture(localStorage,window,parser,id,stop);if(capture.state!=='ready')throw Error(capture.state);db=await openRecoveryDatabase(stop);if(!current()||stopped){db.close();return}progress=await openCircuitProgress({db,mode:selected,date,capture,parser,isCurrent:()=>current()&&!stopped});if(!current()||stopped)return;if(progress.state==='source-conflict'){const container=document.createElement('section');container.className='sum-recovery';status.before(container);const previous=cleanup;cleanup=()=>{container.remove();previous()};showCircuitConflict({db,id,mode:selected,loaded:progress.loaded,capture,parser,isCurrent:()=>current()&&!stopped,stop,container});return}if(progress.state==='changed'){stop();return}if(progress.state!=='ready')throw Error(progress.state)}catch(_){if(current()&&!stopped){cleanup();cleanup=()=>{};circuitTemporary=true;try{games.circuit(false)}finally{circuitTemporary=false}record.hidden=false;record.textContent='記録を読み込めないため、今回の進み具合は保存されないよ。'}return}
    if(progress.record){turns=[...progress.record.turns];moves=progress.record.moves}
    async function persist(){if(busy||stopped||!current())return false;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);try{const result=await progress.save({date,turns:[...turns],moves});if(result!=='saved'){stop();if(result==='too-old')status.textContent='この日の記録は保存できないよ。新しい2日分の記録を残しているよ。';return false}return current()&&!stopped}catch(_){stop();status.textContent='保存できなかったよ。画面を開き直してね。';return false}finally{busy=false;if(current()&&!stopped){restart.disabled=false;board.querySelectorAll('button').forEach(b=>b.disabled=false)}}}
    const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.className='path-archive';archiveButton.textContent='退避した記録を見る';board.after(archiveButton);const archiveCleanup=cleanup;cleanup=()=>{archiveButton.remove();archiveCleanup()};
    archiveButton.onclick=event=>{if(busy||stopped||!current())return;busy=true;restart.disabled=true;board.querySelectorAll('button').forEach(b=>b.disabled=true);document.querySelectorAll('.circuit-modes button,.circuit-legacy').forEach(b=>b.disabled=true);archiveButton.disabled=true;const section=document.createElement('section'),returnButton=document.createElement('button'),content=document.createElement('div');section.className='sum-recovery';returnButton.type='button';returnButton.textContent='ゲームに戻る';returnButton.onclick=()=>start();section.append(returnButton,content);archiveButton.after(section);const previous=cleanup;cleanup=()=>{section.remove();previous()};status.textContent='退避した記録';if(event.detail===0)returnButton.focus();const guard=()=>current()&&!stopped&&capture.guard.check()==='clean',parser=circuitRecoveryModules.createParser(),valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';openSumArchiveReview({db,id,valid,guard,container:content,describe:record=>describeCircuitRecord(record,selected),readMulti:recoveryModules.readMultiArchive,expectedMeta:JSON.stringify(progress.loaded.meta),onRestored:()=>{returnButton.textContent='復元した記録を開く'}})};
    restart.disabled=false;circuitRestartGuard=async event=>{if(busy||stopped)return;copyResult.hidden=true;copyResult.onclick=null;copyFeedback.hidden=true;turns=[...initial];moves=0;if(await persist()){render();if(event?.detail===0)restart.focus()}};
    board.classList.add('circuit');
    const directions=[[1,'上'],[2,'右'],[4,'下'],[8,'左']];
    const affected=i=>['hard','oni','kiwami'].includes(circuitDifficulty)?[i,...[-size,size,...(i%size?[-1]:[]),...(i%size<size-1?[1]:[])].map(delta=>i+delta).filter(j=>j>=0&&j<size*size)]:circuitDifficulty==='normal'&&i%3<2?[i,i+1]:[i];
    const buttons=turns.map((_,i)=>button('',async event=>{
      if(busy||stopped||!current()||circuitSolved(masks.map((mask,j)=>rotateCircuit(mask,turns[j])),size,begin,end)) return;
      const group=affected(i);
      for(const j of group)turns[j]=(turns[j]+1)%4; moves++;
      if(await persist()){markGameStarted();render();if(event.detail===0)buttons[i].focus()}
    }));
    if(['hard','normal','oni','kiwami'].includes(circuitDifficulty)) {
      const highlight=i=>{const selected=i===null?[]:affected(i);buttons.forEach((b,j)=>b.classList.toggle('circuit-affected',selected.includes(j)));};
      let lastTouch=null;
      buttons.forEach((b,i)=>{
        b.addEventListener('focus',()=>highlight(i));b.addEventListener('blur',()=>highlight(null));
        b.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'){lastTouch=i;highlight(i);}});
        b.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')lastTouch=null;const active=document.activeElement;if(!board.contains(active)||!active.matches(':focus-visible'))highlight(i);});
        b.addEventListener('pointerleave',()=>{const active=document.activeElement;highlight(board.contains(active)&&active.matches(':focus-visible')?buttons.indexOf(active):lastTouch);});
      });
    }
    function render(){
      const current=masks.map((mask,i)=>rotateCircuit(mask,turns[i])), {reached,won}=circuitTrace(current,size,begin,end);
      buttons.forEach((b,i)=>{
        const mask=current[i], ends=directions.filter(([bit])=>mask&bit).map(([,name])=>name).join('と');
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('aria-hidden','true');
        for(const [bit,x,y] of [[1,50,0],[2,100,50],[4,50,100],[8,0,50]]) if(mask&bit){
          const line=document.createElementNS('http://www.w3.org/2000/svg','line');
          for(const [name,value] of Object.entries({x1:50,y1:50,x2:x,y2:y})) line.setAttribute(name,String(value));
          svg.append(line);
        }
        b.replaceChildren(svg); b.dataset.endpoint=i===begin?'始':i===end?'終':'';
        b.classList.toggle('circuit-connected',reached.includes(i));
        b.setAttribute('aria-disabled',String(won));
        const linked=['normal','hard','oni','kiwami'].includes(circuitDifficulty);
        const neighbors=affected(i).filter(j=>j!==i).map(j=>`${Math.floor(j/size)+1}行${j%size+1}列`);
        const operation=linked?(neighbors.length?` 押すとこのマスと${neighbors.join('、')}が回る`:' 押すとこのマスが回る'):'';
        b.setAttribute('aria-label',`${Math.floor(i/size)+1}行${i%size+1}列 ${i===begin?'始点 ':i===end?'終点 ':''}${ends}につながる道${reached.includes(i)?' 始点から接続':''}${operation}`);
      });
      status.textContent=won?`クリア！ ${moves}手でつながったよ`:`${moves}手　つながり ${reached.length} / ${size*size}`;
      if(won) offerCopy(`くるくる回路 ${circuitDifficulty==='easy'?'かんたん':circuitDifficulty==='hard'?'難関':circuitDifficulty==='legacy'?'以前の問題':circuitDifficulty==='oni'?'鬼':circuitDifficulty==='kiwami'?'極':'ふつう'} ${date} ${moves}手\nhttps://game.kihamda.net/play-circuit.html?difficulty=${circuitDifficulty}&version=${circuitDifficulty==='normal'?'3':circuitDifficulty==='legacy'?'1':'2'}&date=${date}`);
    }
    if(reset)await circuitRestartGuard();else render();
}

// Isolated versioned bottle import; legacy records remain separate.
function importSortIfAbsent({db,id,records,snapshot,guard,valid}) {
  if (!db || !/^sort-(easy|normal|hard|oni|kiwami)-v2$/.test(id) || !Array.isArray(records) || records.length>2 || !Array.isArray(snapshot) || snapshot.length!==2 || typeof guard!=='function' || typeof valid!=='function' || !records.every(valid) || new Set(records.map(record=>record.date)).size!==records.length) return Promise.resolve('invalid');
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),request=store.get(id);let outcome='changed';
    request.onsuccess=()=>{if(!guard())return;if(request.result!==undefined){outcome='exists';return}try{store.add([...records].sort((a,b)=>b.date.localeCompare(a.date)),id);store.add({snapshot},`source:${id}`);outcome='imported'}catch(_){tx.abort()}};
    tx.oncomplete=()=>resolve(outcome);tx.onabort=()=>reject(tx.error||Error('import aborted'));tx.onerror=()=>reject(tx.error);
  });
}

// Versioned bottle progress uses a transaction to protect concurrent tabs.
async function openSortProgress({db, mode, date, capture, parser, isCurrent}) {
  const id=(['easy','normal','hard','oni','kiwami'].includes(mode) ? 'sort-'+mode+'-v2' : null);
  const valid=record=>parser(id,[JSON.stringify(record),null]).state==='ready';
  const guard=()=>isCurrent()&&capture.guard.check()==='clean';
  const imported=await importSortIfAbsent({db,id,records:capture.records,snapshot:capture.snapshot,guard,valid});
  if(!['imported','exists'].includes(imported)||!guard())return {state:'changed'};
  const read=()=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);tx.oncomplete=()=>resolve({records:records.result,meta:meta.result});tx.onabort=()=>reject(tx.error||Error('read aborted'));tx.onerror=()=>reject(tx.error)});
  const loaded=await read();
  if(!guard())return {state:'changed'};
  if(!Array.isArray(loaded.records)||loaded.records.length>2||!loaded.records.every(valid)||new Set(loaded.records.map(x=>x.date)).size!==loaded.records.length||!loaded.meta)return {state:'invalid'};
  if(JSON.stringify(loaded.meta.snapshot)!==JSON.stringify(capture.snapshot))return {state:'source-conflict',loaded};
  let record=loaded.records.find(item=>item.date===date)??null;
  async function save(next){
    if(!valid(next)||next.date!==date)return 'invalid';
    const expected=JSON.stringify(record);
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction('games','readwrite'),store=tx.objectStore('games'),records=store.get(id),meta=store.get(`source:${id}`);let outcome='changed';
      meta.onsuccess=()=>{
        if(!guard())return;
        const all=records.result;
        if(!Array.isArray(all)||all.length>2||!all.every(valid)||new Set(all.map(x=>x.date)).size!==all.length){outcome='invalid';return}
        if(JSON.stringify(meta.result?.snapshot)!==JSON.stringify(capture.snapshot)){outcome='source-conflict';return}
        if(JSON.stringify(all.find(item=>item.date===date)??null)!==expected){outcome='conflict';return}
        const merged=new Map(all.map(item=>[item.date,item]));merged.set(date,next);const dates=[...merged.keys()].sort().reverse().slice(0,2);
        if(!dates.includes(date)){outcome='too-old';return}
        try{store.put(dates.map(key=>merged.get(key)),id);outcome='saved'}catch(_){tx.abort()}
      };
      tx.oncomplete=()=>resolve(outcome);tx.onabort=()=>reject(tx.error||Error('write aborted'));tx.onerror=()=>reject(tx.error);
    });
    if(result==='saved'&&guard())record=next;
    return result==='saved'&&!guard()?'changed-after-save':result;
  }
  return {state:'ready',record,save,loaded};
}
