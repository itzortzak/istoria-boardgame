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
    return {value:'', disabled:false, textContent:'', open:false, options:[], checked:true, hidden:false, style:{setProperty(){}}, classList:{add(){},toggle(){}},
      addEventListener(){}, setAttribute(){}, focus(){}, prepend(){}, appendChild(e){this.options.push(e)}, removeAttribute(){}, showModal(){this.open=true}, close(){this.open=false},
      set innerHTML(v){this.options=[]}, get innerHTML(){return ''}};
  }
  for(const id of ids) elements.set(id,element());
  const get=id=>elements.get(id)||null;
  for(const [id, values, initial] of [['mode',['bySquare','randomAll','balanced'],'bySquare'],['chapterFilter',['ALL'],'ALL'],['typeFilter',['ALL','Ορισμός'],'ALL'],['playersCount',['1','2','3','4','5','6'],'5']]) {
    get(id).options=values.map(value=>({value})); get(id).value=initial;
  }
  let raw = saved===undefined ? null : JSON.stringify(saved);
  const localStorage={getItem(){if(blocked)throw Error('blocked');return raw},setItem(k,v){if(blocked)throw Error('blocked');assert.equal(k,key);raw=v}};
  const math=Object.create(Math); math.random=()=>0;
  const context=vm.createContext({document:{getElementById:get,createElement:element,body:element(),documentElement:element(),addEventListener(){}},localStorage,setInterval:()=>1,clearInterval:()=>{},Math:math,confirm:()=>approve,fetch:async()=>({ok:fetchOK,status:503,json:async()=>cards})});
  await vm.runInContext(source,context);
  return {run:code=>vm.runInContext(code,context),get,stored:()=>JSON.parse(raw)};
}
test('bank schema and external script',()=>{
  assert.equal(cards.length,950);
  assert.equal(new Set(cards.map(c=>c.code)).size,cards.length);
  assert.equal(new Set(ids).size,ids.length);
  assert.match(html,/<script src="app\.js(?:\?v=3\.2\.0)?"><\/script>/);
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

test('quiz has equal round limits and survives reload',async()=>{
  let g=await boot();
  g.run('byId("gameFormat").value="quiz"; byId("roundLimit").value="3"; byId("playersCount").value="2"; newGame(false)');
  assert.equal(g.get('board').hidden,true);
  for(let i=0;i<6;i++){
    g.run('rollDie(); state.pendingCard.answerShown=true; applyResult(true); endTurn()');
    if(i===2)g=await boot({saved:g.stored()});
  }
  assert.equal(g.run('state.completedTurns'),6);
  assert.equal(g.run('state.finished'),true);
  assert.equal(g.run('state.players.every(p=>p.score===3&&p.pos===0)'),true);
  assert.equal(g.get('gameResults').hidden,false);
  assert.equal(g.get('roll').disabled,true);
  assert.equal(g.get('ranking').textContent.split('\n').every(l=>l.startsWith('1.')),true);
  g=await boot({saved:g.stored()});
  assert.equal(g.get('gameResults').hidden,false);
});
test('balanced multi-chapter selection and no repeated cards',async()=>{
  const g=await boot();
  g.run('byId("chapterFilter").value="MULTI"; for(const ch of CANONICAL_CHAPTER_ORDER) byId("chapter-"+ch).checked=["A","Ζ"].includes(ch); byId("mode").value="balanced";');
  const picks=JSON.parse(g.run('JSON.stringify(Array.from({length:10},()=>pickCard(null)))'));
  assert.deepEqual(picks.map(c=>c.prefix),Array.from({length:10},(_,i)=>i%2?"Ζ":"A"));
  assert.equal(new Set(picks.map(c=>c.code)).size,10);
  g.run('for(const ch of CANONICAL_CHAPTER_ORDER) byId("chapter-"+ch).checked=false; setTurnUI()');
  assert.equal(g.get('roll').disabled,true);
});
test('timer is advisory and survives reload',async()=>{
  let g=await boot();
  g.run('byId("timerSeconds").value="20"; newGame(false); rollDie()');
  assert.equal(g.get('cardTimer').hidden,false);
  const deadline=g.run('state.pendingCard.deadline');
  g=await boot({saved:g.stored()});
  assert.equal(g.run('state.pendingCard.deadline'),deadline);
  g.run('state.pendingCard.deadline=Date.now()-1; updateCardTimer()');
  assert.match(g.get('cardTimer').textContent,/έληξε/);
  assert.equal(g.run('state.pendingCard.resolved'),false);
  g.run('state.pendingCard.answerShown=true; applyResult(true)');
  assert.equal(g.run('state.players[0].score'),1);
});

test('team names are safe, unique and persistent',async()=>{
  let g=await boot();
  g.run('byId("teamName0").value="<img onerror=alert(1)>"; applyTeams()');
  assert.equal(g.run('playerName(state.players[0])'),'<img onerror=alert(1)>');
  assert.equal(g.run('escapeHTML(playerName(state.players[0]))'),'&lt;img onerror=alert(1)&gt;');
  g.run('byId("teamName1").value=byId("teamName0").value; applyTeams()');
  assert.match(g.get('teamStatus').textContent,/διαφορετικό/);
  assert.equal(g.run('playerName(state.players[1])'),'Όττο φον Μπίσμαρκ');
  g=await boot({saved:g.stored()});
  assert.equal(g.get('teamName0').value,'<img onerror=alert(1)>');
  assert.match(g.get('turnPill').textContent,/<img onerror=alert\(1\)>/);
});
test('classroom preferences and paused timer restore safely',async()=>{
  let g=await boot();
  g.run('classroomView=true; largeText=true; syncView(); byId("timerSeconds").value="30"; newGame(false); rollDie(); toggleTimerPause()');
  assert.equal(g.get('classScore').hidden,false);
  assert.equal(g.run('state.pendingCard.deadline'),null);
  const remaining=g.run('state.pendingCard.pausedRemaining');
  assert.ok(remaining>0&&remaining<=30000);
  g=await boot({saved:g.stored()});
  assert.equal(g.run('classroomView&&largeText'),true);
  assert.equal(g.run('state.pendingCard.pausedRemaining'),remaining);
  assert.match(g.get('cardTimer').textContent,/Παύση/);
  g.run('toggleTimerPause()');
  assert.equal(g.run('state.pendingCard.pausedRemaining'),null);
  assert.ok(g.run('state.pendingCard.deadline>Date.now()'));
});

test('scored attempts persist, aggregate and do not duplicate',async()=>{
  let g=await boot();
  g.run('rollDie(); state.pendingCard.answerShown=true; applyResult(false); applyResult(false)');
  assert.equal(g.run('state.attempts.length'),1);
  assert.equal(g.run('reportData().summary.percent'),0);
  assert.equal(g.run('outstandingMistakes().length'),1);
  const code=g.run('state.pendingCard.code');
  g=await boot({saved:g.stored()});
  assert.equal(g.run('state.attempts.length'),1);
  g.run('endTurn(); rollDie(); state.pendingCard.answerShown=true; applyResult(true)');
  assert.equal(g.run('reportData().summary.percent'),50);
  assert.equal(g.run('reportData(state.players[0].id).summary.percent'),0);
  assert.equal(g.run('reportData(state.players[1].id).summary.percent'),100);
  assert.equal(g.run('reportData().chapters.reduce((n,r)=>n+r.total,0)'),2);
  assert.equal(g.run('reportData().types.reduce((n,r)=>n+r.total,0)'),2);
  g.run('closeCardView(); startReview(); revealReview()');
  assert.equal(g.get('reviewDialog').open,true);
  assert.equal(g.run('state.attempts.length'),2);
  assert.equal(g.run('state.players[0].score'),0);
  g.run('state.attempts.push({playerId:state.players[0].id,code:'+JSON.stringify(code)+',correct:true})');
  assert.equal(g.run('outstandingMistakes().length'),0);
  g.run('newGame(false)');
  assert.equal(g.run('state.attempts.length'),0);
  assert.equal(g.run('reportData().summary.percent'),null);
});
test('CSV escapes formula-like team names and quotes',async()=>{
  const g=await boot();
  g.run('byId("teamName0").value="=1+1"; applyTeams(); rollDie(); state.pendingCard.answerShown=true; applyResult(true)');
  const csv=g.run('makeStatsCSV()');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=1+1"'));
  assert.equal(g.run('csvCell(\'α"β\')'),'"α""β"');
  assert.ok(csv.includes('"100%"'));
});

test('timer announces expiry without changing score',async()=>{
  const g=await boot();
  g.run('byId("timerSeconds").value="20"; newGame(false); rollDie(); state.pendingCard.deadline=Date.now()-1; updateCardTimer()');
  assert.match(g.get('timerNotice').textContent,/έληξε/);
  assert.equal(g.run('state.pendingCard.resolved'),false);
  assert.equal(g.run('state.players[0].score'),0);
});
