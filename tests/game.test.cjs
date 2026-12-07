const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app.js', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const cards = JSON.parse(fs.readFileSync('cards.json', 'utf8'));
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const key = 'historia_board_state_pages_pkg_v15';

async function boot({saved, blocked=false, fetchOK=true, approve=true}={}) {
  const elements = new Map();
  function element() {
    return {value:'', disabled:false, textContent:'', open:false, options:[], style:{setProperty(){}}, classList:{add(){},toggle(){}},
      addEventListener(){}, prepend(){}, appendChild(e){this.options.push(e)}, removeAttribute(){}, showModal(){this.open=true}, close(){this.open=false},
      set innerHTML(v){this.options=[]}, get innerHTML(){return ''}};
  }
  for(const id of ids) elements.set(id,element());
  const get=id=>elements.get(id)||null;
  for(const [id, values, initial] of [['mode',['bySquare','randomAll'],'bySquare'],['chapterFilter',['ALL'],'ALL'],['typeFilter',['ALL','Ορισμός'],'ALL'],['playersCount',['1','2','3','4','5','6'],'5']]) {
    get(id).options=values.map(value=>({value})); get(id).value=initial;
  }
  let raw = saved===undefined ? null : JSON.stringify(saved);
  const localStorage={getItem(){if(blocked)throw Error('blocked');return raw},setItem(k,v){if(blocked)throw Error('blocked');assert.equal(k,key);raw=v}};
  const math=Object.create(Math); math.random=()=>0;
  const context=vm.createContext({document:{getElementById:get,createElement:element},localStorage,Math:math,confirm:()=>approve,fetch:async()=>({ok:fetchOK,status:503,json:async()=>cards})});
  await vm.runInContext(source,context);
  return {run:code=>vm.runInContext(code,context),get,stored:()=>JSON.parse(raw)};
}
test('bank schema and external script',()=>{
  assert.equal(cards.length,950);
  assert.equal(new Set(cards.map(c=>c.code)).size,cards.length);
  assert.equal(new Set(ids).size,ids.length);
  assert.match(html,/<script src="app.js"><\/script>/);
  for(const c of cards) {assert.ok(c.code&&c.q.trim()&&c.a.trim());assert.ok(Number.isInteger(c.page)&&c.page>0)}
});
test('turn, answer reveal, scoring and reload',async()=>{
  let g=await boot();
  assert.equal(g.run('state.players.length'),5);
  g.run('rollDie()');
  assert.equal(g.run('state.players[0].pos'),1);
  assert.ok(g.run('state.pendingCard.code'));
  g.run('rollDie(); endTurn(); applyResult(true)');
  assert.equal(g.run('state.players[0].score'),0);
  assert.equal(g.run('state.turn'),0);
  assert.equal(g.run('state.players[0].pos'),1);
  g.run('state.pendingCard.answerShown=true; save(); applyResult(true); applyResult(true)');
  assert.equal(g.run('state.players[0].score'),1);
  const saved=g.stored();
  g=await boot({saved});
  assert.equal(g.run('state.players[0].score'),1);
  g.run('endTurn()');
  assert.equal(g.run('state.turn'),1);
  assert.equal(g.run('state.rolled'),false);
});
test('restore pending question and settings',async()=>{
  let g=await boot();
  g.run('byId("chapterFilter").value="Ζ"; byId("typeFilter").value="Ορισμός"; byId("mode").value="randomAll"; rollDie()');
  const code=g.run('state.pendingCard.code');
  g=await boot({saved:g.stored()});
  assert.equal(g.run('state.pendingCard.code'),code);
  assert.equal(g.get('cardDialog').open,true);
  assert.equal(g.get('chapterFilter').value,'Ζ');
  assert.equal(g.get('typeFilter').value,'Ορισμός');
  assert.equal(g.get('mode').value,'randomAll');
});
test('blocked storage does not prevent play',async()=>{
  const g=await boot({blocked:true});
  g.run('rollDie(); state.pendingCard.answerShown=true; applyResult(true); endTurn()');
  assert.equal(g.run('state.turn'),1);
  assert.match(g.get('storageStatus').textContent,/δεν αποθηκεύεται/);
});
test('invalid saved data and failed fetch',async()=>{
  const g=await boot({saved:{players:[{id:'fake'}]}});
  assert.equal(g.run('state.players.length'),5);
  const failed=await boot({saved:g.stored(),fetchOK:false});
  assert.equal(failed.get('roll').disabled,true);
  assert.equal(failed.get('newGame').disabled,true);
  assert.deepEqual(failed.stored(),g.stored());
});
test('cancel reset protects ongoing game',async()=>{
  const g=await boot({approve:false});
  g.run('rollDie(); resetPositions(); newGame()');
  assert.equal(g.run('state.players[0].pos'),1);
  assert.ok(g.run('state.pendingCard.code'));
});

test('board status guidance follows the active turn',async()=>{
  const g=await boot();
  assert.match(g.get('turnHint').textContent,/Ρίξτε/);
  g.run('rollDie()');
  assert.match(g.get('turnHint').textContent,/Απαντήστε/);
  g.run('state.pendingCard.answerShown=true; applyResult(true)');
  assert.match(g.get('turnHint').textContent,/Τέλος σειράς/);
  g.run('endTurn()');
  assert.match(g.get('turnHint').textContent,/Ρίξτε/);
});
