const STORAGE_KEY = "historia_board_state_pages_pkg_v15";

const FIGURES = [{"id": "venizelos", "name": "Ελευθ. Βενιζέλος", "era": "Ελλάδα/Μεσοπόλεμος", "color": "#0ea5e9"}, {"id": "bismarck", "name": "Όττο φον Μπίσμαρκ", "era": "19ος αι.", "color": "#22c55e"}, {"id": "wilson", "name": "Γούντροου Ουίλσον", "era": "Α΄ ΠΠ", "color": "#8b5cf6"}, {"id": "roosevelt", "name": "Φρ. Ντ. Ρούζβελτ", "era": "Β΄ ΠΠ", "color": "#f97316"}, {"id": "mussolini", "name": "Μπενίτο Μουσολίνι", "era": "Μεσοπόλεμος", "color": "#ec4899"}, {"id": "gorbachev", "name": "Μιχαήλ Γκορμπατσόφ", "era": "Τέλος Ψυχρού Πολέμου", "color": "#94a3b8"}];
const CHAPTER_IMG = {"A": "assets/chapter_A.jpg", "B": "assets/chapter_B.jpg", "C": "assets/chapter_C.jpg", "Δ": "assets/chapter_D.jpg", "Ε": "assets/chapter_E.jpg", "ΣΤ": "assets/chapter_ST.jpg", "Ζ": "assets/chapter_Z.jpg"};
const CHAPTER_LABEL = {"A": "Κεφάλαιο Α΄", "B": "Κεφάλαιο Β΄", "C": "Κεφάλαιο Γ΄", "Δ": "Κεφάλαιο Δ΄", "Ε": "Κεφάλαιο Ε΄", "ΣΤ": "Κεφάλαιο ΣΤ΄", "Ζ": "Κεφάλαιο Ζ΄"};
const CHAPTER_COLOR = {"A": "#0ea5e9", "B": "#22c55e", "C": "#8b5cf6", "Δ": "#c79a2b", "Ε": "#f97316", "ΣΤ": "#64748b", "Ζ": "#0f766e"};
const PREFIX_MAP = {"A": "A", "Α": "A", "B": "B", "Β": "B", "C": "C", "Γ": "C", "Δ": "Δ", "D": "Δ", "E": "Ε", "Ε": "Ε", "ΣΤ": "ΣΤ", "ST": "ΣΤ", "ΣT": "ΣΤ", "Ζ": "Ζ", "Z": "Ζ"};
const CANONICAL_CHAPTER_ORDER = ["A", "B", "C", "Δ", "Ε", "ΣΤ", "Ζ"];

const SQUARES = Array.from({length: 40}, (_, i) => {
  if (i === 0) return {i, kind:"start", label:"START"};

  const chapter =
      (i>=1 && i<=5) ? "A" :
      (i>=6 && i<=10) ? "B" :
      (i>=11 && i<=15) ? "C" :
      (i>=16 && i<=20) ? "Δ" :
      (i>=21 && i<=25) ? "Ε" :
      (i>=26 && i<=30) ? "ΣΤ" :
      (i>=31 && i<=35) ? "Ζ" :
      null;

  const kind = (i % 2 === 0) ? "event" : "question";
  if (!chapter) {
    return { i, kind, chapter: null, label: "Μικτή επανάληψη" };
  }

  const label = (kind === "question") ? `Ερώτηση (${chapter})` : `Γεγονός (${chapter})`;
  return {i, kind, chapter, label};
});

let CARDS = [];
let state = {
  players: [],
  turn: 0,
  die: null,
  rolled: false,
  usedCards: [],
  mixedCursor: 0,
  pendingCard: null,
  attempts: [], cycleUsed: [], format: "board", roundLimit: 0, timerSeconds: 0, completedTurns: 0, finished: false
};
let activeCardSession = null;
let ready = false;
let storageWarning = false;
let timerHandle = null;
let classroomView = false;
let largeText = false;
let reviewQueue = [], reviewIndex = 0;
let reportScope = "ALL";
let lastTimerNotice = "";

function byId(id) { return document.getElementById(id); }

function cleanText(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ")
    .split("\n")
    .map(line => line.trim().replace(/\s+/g, " "))
    .join("\n")
    .trim();
}

function normalizePrefix(value) {
  const key = cleanText(value);
  return PREFIX_MAP[key] || key;
}

function normalizeCard(card) {
  const normalized = {...card};
  normalized.prefix = normalizePrefix(normalized.prefix);
  normalized.page = Number(normalized.page);
  normalized.q = cleanText(normalized.q);
  normalized.a = cleanText(normalized.a);
  return normalized;
}

function getAvailableChapters() {
  const seen = new Set();
  for (const card of CARDS) {
    const prefix = normalizePrefix(card.prefix);
    if (CHAPTER_LABEL[prefix]) seen.add(prefix);
  }
  return CANONICAL_CHAPTER_ORDER.filter(ch => seen.has(ch));
}

function getChapterCounts() {
  const counts = {};
  for (const card of CARDS) {
    const prefix = normalizePrefix(card.prefix);
    counts[prefix] = (counts[prefix] || 0) + 1;
  }
  return counts;
}

function populateChapterFilter() {
  const select = byId("chapterFilter");
  const previous = select.value || "ALL";
  const counts = getChapterCounts();
  const available = getAvailableChapters();

  select.innerHTML = "";

  const allOpt = document.createElement("option");
  allOpt.value = "ALL";
  allOpt.textContent = "Όλα";
  select.appendChild(allOpt);

  for (const chapter of available) {
    const opt = document.createElement("option");
    opt.value = chapter;
    opt.textContent = `${CHAPTER_LABEL[chapter]} (${counts[chapter] || 0})`;
    select.appendChild(opt);
  }

  const multi = document.createElement("option");
  multi.value = "MULTI";
  multi.textContent = "Επιλογή πολλών κεφαλαίων";
  select.appendChild(multi);
  select.value = available.includes(previous) || ["ALL","MULTI"].includes(previous) ? previous : "ALL";
}

function storageStatus(message) {
  byId("storageStatus").textContent = message;
}
function save() {
  state.settings = {
    chapter: byId("chapterFilter").value,
    type: byId("typeFilter").value,
    mode: byId("mode").value,
    chapters: checkedChapters(), classroomView, largeText
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (storageWarning) storageStatus("Η τοπική αποθήκευση είναι ξανά διαθέσιμη.");
    storageWarning = false;
  } catch (e) {
    storageWarning = true;
    storageStatus("Η παρτίδα συνεχίζεται, αλλά δεν αποθηκεύεται στη συσκευή.");
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.players) || saved.players.length < 1 || saved.players.length > FIGURES.length) throw Error("Invalid players");
    const seen = new Set();
    const players = saved.players.map(p => {
      const f = FIGURES.find(f => f.id === p?.id);
      if (!f || seen.has(f.id) || !Number.isInteger(p.pos) || p.pos < 0 || p.pos >= SQUARES.length || !Number.isSafeInteger(p.score) || p.score < 0) throw Error("Invalid player");
      seen.add(f.id);
      return {...f, short: playerShort(f), teamName: cleanTeamName(p.teamName), pos: p.pos, score: p.score};
    });
    if (!Number.isInteger(saved.turn) || saved.turn < 0 || saved.turn >= players.length) throw Error("Invalid turn");
    const rolled = saved.rolled === true;
    const pending = saved.pendingCard;
    const pendingCard = rolled && pending && typeof pending.code === "string" ? {
      code: pending.code,
      chapter: CANONICAL_CHAPTER_ORDER.includes(pending.chapter) ? pending.chapter : null,
      squareKind: ["Ερώτηση", "Γεγονός", "Μικτή επανάληψη"].includes(pending.squareKind) ? pending.squareKind : "Κάρτα",
      reviewMode: pending.reviewMode === true,
      answerShown: pending.answerShown === true || pending.resolved === true,
      resolved: pending.resolved === true,
      deadline: Number.isSafeInteger(pending.deadline) && pending.deadline > 0 ? pending.deadline : null,
      pausedRemaining: Number.isSafeInteger(pending.pausedRemaining) && pending.pausedRemaining > 0 && pending.pausedRemaining <= 60000 ? pending.pausedRemaining : null
    } : null;
    state = {
      players, turn: saved.turn, rolled,
      die: rolled && Number.isInteger(saved.die) && saved.die >= 1 && saved.die <= 6 ? saved.die : null,
      usedCards: Array.isArray(saved.usedCards) ? [...new Set(saved.usedCards.filter(code => typeof code === "string"))] : [],
      mixedCursor: Number.isSafeInteger(saved.mixedCursor) && saved.mixedCursor >= 0 ? saved.mixedCursor % CANONICAL_CHAPTER_ORDER.length : 0,
      pendingCard,
      settings: saved.settings,
      attempts: Array.isArray(saved.attempts) ? saved.attempts.filter(a=>a && players.some(p=>p.id===a.playerId) && typeof a.code==="string" && typeof a.correct==="boolean").map(a=>({playerId:a.playerId,code:a.code,correct:a.correct})) : [],
      cycleUsed: Array.isArray(saved.cycleUsed) ? [...new Set(saved.cycleUsed.filter(code => typeof code === "string"))] : (Array.isArray(saved.usedCards) ? saved.usedCards.filter(code => typeof code === "string") : []),
      format: saved.format === "quiz" ? "quiz" : "board",
      roundLimit: [0,3,5,10].includes(saved.roundLimit) ? saved.roundLimit : 0,
      timerSeconds: [0,20,30,60].includes(saved.timerSeconds) ? saved.timerSeconds : 0,
      completedTurns: Number.isSafeInteger(saved.completedTurns) && saved.completedTurns >= 0 ? saved.completedTurns : 0,
      finished: saved.finished === true
    };
    return true;
  } catch (e) {
    storageStatus("Δεν ήταν δυνατή η ανάκτηση της παλιάς παρτίδας.");
    return false;
  }
}
function restoreSettings() {
  byId("playersCount").value = String(state.players.length);
  const settings = state.settings || {};
  classroomView = settings.classroomView === true;
  largeText = settings.largeText === true;
  syncView();
  syncTeamInputs();
  byId("gameFormat").value = state.format;
  byId("roundLimit").value = String(state.roundLimit);
  byId("timerSeconds").value = String(state.timerSeconds);
  for (const ch of CANONICAL_CHAPTER_ORDER) byId("chapter-"+ch).checked = !Array.isArray(settings.chapters) || settings.chapters.includes(ch);
  for (const [id, value] of [["chapterFilter", settings.chapter], ["typeFilter", settings.type], ["mode", settings.mode]]) {
    const select = byId(id);
    if ([...select.options].some(option => option.value === value)) select.value = value;
  }
}
function cleanTeamName(value) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g," ").trim().replace(/\s+/g," ").slice(0,40) : "";
}
function playerName(p) { return p.teamName || p.name; }
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function syncTeamInputs() {
  for(let i=0;i<FIGURES.length;i++){
    const p=state.players[i];
    byId("teamRow"+i).hidden=!p;
    byId("teamName"+i).value=p?.teamName || "";
    byId("teamName"+i).placeholder=p?.name || "Ιστορική μορφή";
  }
}
function applyTeams() {
  if(!ready || !state.players.length) return;
  const labels=state.players.map((p,i)=>cleanTeamName(byId("teamName"+i).value));
  const names=state.players.map((p,i)=>(labels[i]||p.name).normalize("NFC").toLocaleLowerCase("el"));
  if(new Set(names).size!==names.length){byId("teamStatus").textContent="Χρησιμοποιήστε διαφορετικό όνομα για κάθε ομάδα.";return;}
  state.players.forEach((p,i)=>{p.teamName=labels[i]});
  syncTeamInputs();
  save(); setTurnUI();
  byId("teamStatus").textContent="Τα ονόματα ενημερώθηκαν.";
}
function syncView() {
  document.body.classList.toggle("teacherView",classroomView);
  byId("cardDialog").classList.toggle("largeText",largeText);
  byId("teacherMode").setAttribute("aria-pressed",String(classroomView));
  byId("teacherMode").textContent=classroomView?"Κανονική προβολή":"Προβολή τάξης";
  byId("textSize").setAttribute("aria-pressed",String(largeText));
  byId("textSize").textContent=largeText?"Κανονικό κείμενο":"Μεγάλο κείμενο";
  byId("classScore").hidden=!classroomView;
}
function renderClassScore() {
  const box=byId("classScore");
  box.innerHTML="";
  if(!classroomView) return;
  state.players.forEach((p,i)=>{
    const tile=document.createElement("div");
    tile.className="scoreTile"+(!state.finished&&i===state.turn?" active":"");
    const name=document.createElement("span"); name.textContent=playerName(p)+(!state.finished&&i===state.turn?" · Σειρά":"");
    const score=document.createElement("b"); score.textContent=String(p.score)+" π.";
    tile.appendChild(name); tile.appendChild(score); box.appendChild(tile);
  });
}
function syncFullscreen() {
  const active=!!document.fullscreenElement;
  byId("fullscreen").setAttribute("aria-pressed",String(active));
  byId("fullscreen").textContent=active?"Έξοδος πλήρους οθόνης":"Πλήρης οθόνη";
}
async function toggleFullscreen() {
  try {
    if(document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else throw Error("unsupported");
    syncFullscreen();
    byId("viewStatus").textContent="";
  } catch(e) {byId("viewStatus").textContent="Η πλήρης οθόνη δεν υποστηρίζεται εδώ. Χρησιμοποιήστε την προβολή τάξης.";}
}
function playerShort(f) {
  const shortMap = {"Βενιζέλος":"Β","Μπίσμαρκ":"Μπ","Ουίλσον":"Ο","Ρούζβελτ":"Ρ","Μουσολίνι":"Μ","Γκορμπατσόφ":"Γ"};
  const last = f.name.split(" ").slice(-1)[0];
  return (shortMap[last] || last.substring(0,2)).substring(0,2);
}

function log(msg) {
  const el = byId("log");
  const div = document.createElement("div");
  div.className = "logItem";
  div.innerHTML = msg;
  el.prepend(div);
}

function buildBoard() {
  const board = byId("board");
  board.innerHTML = "";
  for (const s of SQUARES) {
    const d = document.createElement("div");
    d.className = "sq " + (s.kind || "");
    if (s.kind === "start") d.classList.add("start");
    if (s.kind !== "start" && !s.chapter) d.classList.add("mixed");
    d.id = `square-${s.i}`;
    d.setAttribute("role","listitem");
    if (s.chapter) d.style.setProperty("--chapter-color", CHAPTER_COLOR[s.chapter]);
    d.innerHTML = `
      <div class="n">#${s.i}</div>
      <div class="tag">${s.kind === "start" ? "Αφετηρία" : s.chapter ? `${s.kind === "question" ? "Ερώτηση" : "Γεγονός"} · ${CHAPTER_LABEL[s.chapter].replace("Κεφάλαιο ", "")}` : "Μικτή επανάληψη"}</div>
      <div class="tokens" id="tokens-${s.i}"></div>
    `;
    board.appendChild(d);
  }
}

function renderTokens() {
  for (let i=0;i<SQUARES.length;i++) {
    const wrap = byId(`tokens-${i}`);
    if (wrap) wrap.innerHTML = "";
    const square = byId(`square-${i}`);
    if (square) {
      square.classList.toggle("occupied", state.players.some(p => p.pos === i));
      const current=!state.finished && state.players[state.turn]?.pos === i;
      square.classList.toggle("current", current);
      if(current) square.setAttribute("aria-current","location"); else square.removeAttribute("aria-current");
    }
  }
  state.players.forEach((p) => {
    const wrap = byId(`tokens-${p.pos}`);
    if (!wrap) return;
    const t = document.createElement("div");
    t.className = "token";
    t.style.borderColor = p.color;
    t.style.borderWidth = "3px";
    t.textContent = p.short;
    t.title = `${playerName(p)} (πόντοι: ${p.score})`;
    t.setAttribute("role","img");
    t.setAttribute("aria-label",t.title);
    wrap.appendChild(t);
  });
}

function renderPlayers() {
  const box = byId("players");
  box.innerHTML = "";
  state.players.forEach((p, idx) => {
    const div = document.createElement("div");
    div.className = "player" + (!state.finished && idx === state.turn ? " active" : "");
    div.innerHTML = `
      <div class="avatar" style="border:3px solid ${p.color}">${p.short}</div>
      <div>
        <div class="name">${escapeHTML(playerName(p))}${!state.finished && idx === state.turn ? " · Σειρά" : ""}</div>
        <div class="era">${p.teamName ? p.name+" · " : ""}${p.era}</div>
      </div>
      <div class="score">
        <div><b>${p.score}</b> πόντοι</div>
        <div class="muted">θέση #${p.pos}</div>
      </div>
    `;
    box.appendChild(div);
  });
}

function checkedChapters() {
  return CANONICAL_CHAPTER_ORDER.filter(ch => byId("chapter-"+ch).checked === true);
}
function getExplicitFiltersPool() {
  const filter = byId("chapterFilter").value;
  const type = byId("typeFilter").value;
  const selected = filter === "ALL" ? CANONICAL_CHAPTER_ORDER : filter === "MULTI" ? checkedChapters() : [normalizePrefix(filter)];
  return CARDS.filter(c => selected.includes(c.prefix) && (type === "ALL" || c.type === type));
}

function getCounterPool() { return getExplicitFiltersPool(); }

function getAvailableChaptersForCurrentType() {
  const seen = new Set(getExplicitFiltersPool().map(c=>c.prefix));
  return CANONICAL_CHAPTER_ORDER.filter(ch=>seen.has(ch));
}
function freshPool(pool) {
  if (!pool.length) return [];
  const used = new Set(state.cycleUsed || []);
  const fresh = pool.filter(c=>!used.has(c.code));
  if (fresh.length) return fresh;
  const codes = new Set(pool.map(c=>c.code));
  state.cycleUsed = (state.cycleUsed || []).filter(code=>!codes.has(code));
  return pool;
}

function pickFromPool(pool) {
  const candidates = freshPool(pool);
  if (!candidates.length) return null;
  const chosen = candidates[Math.floor(Math.random()*candidates.length)];
  state.cycleUsed.push(chosen.code);
  if (!state.usedCards.includes(chosen.code)) state.usedCards.push(chosen.code);
  return chosen;
}

function pickBalancedMixedCard() {
  const pool = freshPool(getExplicitFiltersPool());
  if (!pool.length) return null;
  const chapters = CANONICAL_CHAPTER_ORDER;
  const start = state.mixedCursor || 0;
  for (let step=0; step<chapters.length; step++) {
    const idx=(start+step)%chapters.length;
    const chapterPool=pool.filter(c=>c.prefix===chapters[idx]);
    if (chapterPool.length) {
      state.mixedCursor=(idx+1)%chapters.length;
      return pickFromPool(chapterPool);
    }
  }
  return null;
}

function getPickPool(squareChapter) {
  const pool = getExplicitFiltersPool();
  if (state.format !== "quiz" && byId("mode").value === "bySquare" && byId("chapterFilter").value === "ALL" && squareChapter) {
    const matching=pool.filter(c=>c.prefix===normalizePrefix(squareChapter));
    if (matching.length) return matching;
  }
  return pool;
}
function stopTimer() {
  if (timerHandle !== null) clearInterval(timerHandle);
  timerHandle = null;
}
function announceTimer(message) {
  if(message!==lastTimerNotice){byId("timerNotice").textContent=message;lastTimerNotice=message;}
}
function updateCardTimer() {
  const el=byId("cardTimer"), pending=state.pendingCard;
  const pause=byId("pauseTimer");
  pause.hidden=!(pending?.deadline || pending?.pausedRemaining) || !!pending?.answerShown || !!pending?.resolved;
  pause.textContent=pending?.pausedRemaining?"Συνέχεια χρόνου":"Παύση χρόνου";
  el.hidden = !(pending?.deadline || pending?.pausedRemaining);
  if(pending?.pausedRemaining && !pending.answerShown && !pending.resolved){el.textContent="Παύση · "+Math.ceil(pending.pausedRemaining/1000)+" δευτ.";announceTimer(el.textContent);el.classList.toggle("expired",false);stopTimer();return;}
  if (!pending?.deadline) { stopTimer(); announceTimer(""); return; }
  if (pending.answerShown || pending.resolved) {
    el.textContent="Χρονόμετρο: ολοκληρώθηκε";
    announceTimer(el.textContent);
    stopTimer(); return;
  }
  const seconds=Math.max(0,Math.ceil((pending.deadline-Date.now())/1000));
  el.textContent=seconds ? "Χρόνος απάντησης: "+seconds+" δευτ." : "Ο χρόνος έληξε — ο συντονιστής αποφασίζει.";
  el.classList.toggle("expired",seconds===0);
  if (!seconds) { stopTimer(); pause.hidden=true; announceTimer("Ο χρόνος έληξε."); }
  else if(seconds<=5) announceTimer("Απομένουν "+seconds+" δευτερόλεπτα.");
}
function toggleTimerPause() {
  const p=state.pendingCard;
  if(!p||p.resolved||p.answerShown) return;
  if(p.pausedRemaining){
    p.deadline=Date.now()+p.pausedRemaining;
    p.pausedRemaining=null;
    stopTimer(); timerHandle=setInterval(updateCardTimer,250);
  } else if(p.deadline>Date.now()){
    p.pausedRemaining=Math.max(1,p.deadline-Date.now());
    p.deadline=null; stopTimer();
  } else return;
  save(); updateCardTimer();
}
function renderGameFormat() {
  const quiz=state.format==="quiz";
  byId("board").hidden=quiz;
  byId("boardLegend").hidden=quiz;
  byId("dieBox").hidden=quiz;
  byId("gameHeading").textContent=quiz?"Quiz ιστορίας":"Ταμπλό ιστορίας";
  byId("roll").textContent=quiz?"Επόμενη ερώτηση":"Ρίξε ζάρι";
  byId("chapterChoices").hidden=byId("chapterFilter").value!=="MULTI";
  const round=Math.floor(state.completedTurns/Math.max(1,state.players.length));
  byId("gameProgress").textContent=state.finished?"Η παρτίδα ολοκληρώθηκε":state.roundLimit?`Γύρος ${Math.min(round+1,state.roundLimit)} / ${state.roundLimit}`:`Ελεύθερη παρτίδα · γύρος ${round+1}`;
  byId("gameResults").hidden=!state.finished;
  if(state.finished){
    const ranked=state.players.slice().sort((a,b)=>b.score-a.score);
    byId("ranking").textContent=ranked.map((p,i)=>`${ranked.findIndex(x=>x.score===p.score)+1}. ${playerName(p)} — ${p.score} πόντοι`).join("\n");
  } else byId("ranking").textContent="";
}

function summarizeAttempts(attempts) {
  const total=attempts.length, correct=attempts.filter(a=>a.correct).length;
  return {total,correct,wrong:total-correct,percent:total?Math.round(correct/total*100):null};
}
function scopedAttempts(scope=reportScope) {
  return state.attempts.filter(a=>scope==="ALL"||a.playerId===scope);
}
function reportData(scope=reportScope) {
  const attempts=scopedAttempts(scope);
  const rows=(groups,key)=>groups.map(([id,label])=>({label,...summarizeAttempts(attempts.filter(a=>key(a)===id))}));
  return {summary:summarizeAttempts(attempts), players:rows(state.players.filter(p=>scope==="ALL"||p.id===scope).map(p=>[p.id,playerName(p)]),a=>a.playerId), chapters:rows(CANONICAL_CHAPTER_ORDER.map(ch=>[ch,CHAPTER_LABEL[ch]]),a=>findCardByCode(a.code)?.prefix), types:rows([...new Set(CARDS.map(c=>c.type))].map(t=>[t,t]),a=>findCardByCode(a.code)?.type)};
}
function outstandingMistakes(scope=reportScope) {
  const last=new Map();
  for(const a of scopedAttempts(scope)) last.set(a.playerId+"|"+a.code,a);
  const codes=new Set([...last.values()].filter(a=>!a.correct).map(a=>a.code));
  return [...codes].map(findCardByCode).filter(Boolean);
}
function reportTable(title,rows) {
  return '<table class="statsTable"><caption>'+escapeHTML(title)+'</caption><thead><tr><th scope="col">Κατηγορία</th><th scope="col">Σύνολο</th><th scope="col">Σωστά</th><th scope="col">Λάθη</th><th scope="col">Επιτυχία</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+escapeHTML(r.label)+'</th><td>'+r.total+'</td><td>'+r.correct+'</td><td>'+r.wrong+'</td><td>'+(r.percent===null?'—':r.percent+'%')+'</td></tr>').join('')+'</tbody></table>';
}
function renderStats() {
  const select=byId("statsPlayer");
  if(reportScope!=="ALL"&&!state.players.some(p=>p.id===reportScope)) reportScope="ALL";
  select.innerHTML="";
  for(const [id,label] of [["ALL","Όλες οι ομάδες"],...state.players.map(p=>[p.id,playerName(p)])]){
    const option=document.createElement("option");option.value=id;option.textContent=label;select.appendChild(option);
  }
  select.value=reportScope;
  const data=reportData(), s=data.summary;
  byId("statsSummary").textContent=s.total?`${s.correct} σωστές / ${s.total} απαντήσεις · ${s.percent}% επιτυχία`:"Δεν έχουν καταγραφεί απαντήσεις.";
  byId("statsTables").innerHTML=reportTable("Ανά παίκτη ή ομάδα",data.players)+reportTable("Ανά κεφάλαιο",data.chapters)+reportTable("Ανά τύπο ερώτησης",data.types);
  const candidates=data.chapters.filter(r=>r.total>=3&&r.wrong>0).sort((a,b)=>a.percent-b.percent||b.total-a.total);
  byId("statsFocus").textContent=candidates.length?`Προτεραιότητα επανάληψης: ${candidates[0].label} (${candidates[0].correct}/${candidates[0].total} σωστές). Ενδεικτική πρόταση βάσει του τρέχοντος δείγματος.`:"Για πρόταση επανάληψης ανά κεφάλαιο χρειάζονται τουλάχιστον 3 απαντήσεις και ένα λάθος στο κεφάλαιο.";
  const mistakes=outstandingMistakes();
  byId("mistakesCount").textContent=mistakes.length+" διαφορετικές κάρτες με τελευταία λανθασμένη απάντηση για τουλάχιστον μία επιλεγμένη ομάδα.";
  byId("mistakesList").innerHTML=mistakes.map(card=>'<div class="mistakeItem"><b>'+escapeHTML(CHAPTER_LABEL[card.prefix]||card.prefix)+' · '+escapeHTML(card.code)+' · '+escapeHTML(card.review_reference || '—')+'</b><br>'+escapeHTML(card.q)+'</div>').join("");
  byId("reviewMistakes").disabled=!mistakes.length || !!state.pendingCard&&!state.pendingCard.resolved;
  byId("exportStats").disabled=!s.total;
  byId("printStats").disabled=!s.total;
}
function csvCell(value) {
  let s=String(value??"");
  if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)) s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
function makeStatsCSV(scope=reportScope) {
  const data=reportData(scope);
  const rows=[["Κατηγορία","Ονομασία","Απαντήσεις","Σωστά","Λάθη","Ποσοστό επιτυχίας"]];
  for(const [kind,values] of [["Σύνολο",[{label:scope==="ALL"?"Όλες οι ομάδες":playerName(state.players.find(p=>p.id===scope)),...data.summary}]],["Ομάδα",data.players],["Κεφάλαιο",data.chapters],["Τύπος",data.types]]) {
    for(const r of values) rows.push([kind,r.label,r.total,r.correct,r.wrong,r.percent===null?"":r.percent+"%"]);
  }
  return "\uFEFF"+rows.map(row=>row.map(csvCell).join(";")).join("\r\n");
}
function exportStats() {
  if(!scopedAttempts().length) return;
  const url=URL.createObjectURL(new Blob([makeStatsCSV()],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="istoria-results.csv";
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderReview() {
  const card=reviewQueue[reviewIndex];
  if(!card){byId("reviewDialog").close();byId("reviewMistakes").focus();return;}
  byId("reviewProgress").textContent=`${reviewIndex+1} / ${reviewQueue.length} · ${CHAPTER_LABEL[card.prefix]} · ${card.review_reference || "—"}`;
  byId("reviewQuestion").textContent=card.q;
  byId("reviewAnswer").textContent=card.a;
  byId("reviewAnswerBox").classList.toggle("show",false);
  byId("revealReview").disabled=false;
  byId("revealReview").setAttribute("aria-expanded","false");
  if(byId("reviewDialog").open) byId("reviewTitle").focus();
  byId("nextReview").disabled=true;
  byId("nextReview").textContent=reviewIndex===reviewQueue.length-1?"Ολοκλήρωση":"Επόμενη κάρτα";
}
function startReview() {
  if(state.pendingCard&&!state.pendingCard.resolved || byId("cardDialog").open) return;
  reviewQueue=outstandingMistakes();reviewIndex=0;
  if(!reviewQueue.length)return;
  renderReview();byId("reviewDialog").showModal();byId("reviewTitle").focus();
}
function revealReview() {
  byId("reviewAnswerBox").classList.toggle("show",true);
  byId("revealReview").disabled=true;byId("nextReview").disabled=false;
  byId("revealReview").setAttribute("aria-expanded","true");byId("reviewAnswerBox").focus();
}
function setTurnUI() {
  const p = state.players[state.turn];
  const counterPool = getCounterPool();
  const usedSet = new Set(state.usedCards || []);
  const usedCount = counterPool.filter(card => usedSet.has(card.code)).length;
  const pendingUnresolved = !!(state.pendingCard && !state.pendingCard.resolved);

  renderGameFormat();
  byId("turnPill").textContent = state.finished ? "Τέλος παρτίδας" : p ? `Σειρά: ${playerName(p)}` : "Σειρά: —";
  byId("dieValue").textContent = state.die ?? "—";
  byId("usedCount").textContent = String(usedCount);
  byId("totalCount").textContent = String(counterPool.length || 0);

  byId("applyTeams").disabled = !ready || !state.players.length;
  renderClassScore();
  byId("newGame").disabled = !ready;
  byId("resetPos").disabled = !ready;
  byId("roll").disabled = !ready || state.finished || !p || state.rolled || !CARDS.length || !counterPool.length;
  byId("endTurn").disabled = !ready || state.finished || !p || !state.rolled || pendingUnresolved;
  byId("turnHint").textContent = !ready ? "Περιμένετε τη φόρτωση της τράπεζας καρτών." : state.finished ? "Δείτε την τελική κατάταξη." : !counterPool.length ? "Δεν υπάρχουν κάρτες για τα επιλεγμένα φίλτρα." : pendingUnresolved ? "Απαντήστε στην κάρτα και καταχωρίστε το αποτέλεσμα." : state.rolled ? "Πατήστε «Τέλος σειράς» για τον επόμενο παίκτη." : state.format === "quiz" ? "Πατήστε «Επόμενη ερώτηση»." : "Ρίξτε το ζάρι για να ξεκινήσει η σειρά.";
  renderTokens();
  renderPlayers();
  renderStats();
}

function newGame(ask = true) {
  if (!ready) return;
  if (ask && state.players.length && !confirm("Νέα παρτίδα; Η προηγούμενη πρόοδος θα διαγραφεί.")) return;
  const count = Math.max(1, Math.min(FIGURES.length, parseInt(byId("playersCount").value, 10) || 5));
  if (byId("cardDialog").open) byId("cardDialog").close();
  byId("log").textContent = "";
  const previous=state.players;
  state.players = FIGURES.slice(0, count).map((f,i) => ({...f, short: playerShort(f), teamName: previous[i]?.teamName || "", pos:0, score:0}));
  syncTeamInputs();
  state.format = byId("gameFormat").value === "quiz" ? "quiz" : "board";
  state.roundLimit = [3,5,10].includes(Number(byId("roundLimit").value)) ? Number(byId("roundLimit").value) : 0;
  state.timerSeconds = [20,30,60].includes(Number(byId("timerSeconds").value)) ? Number(byId("timerSeconds").value) : 0;
  state.turn = 0;
  state.die = null;
  state.rolled = false;
  state.usedCards = [];
  state.attempts = [];
  reportScope = "ALL";
  state.cycleUsed = [];
  state.completedTurns = 0;
  state.finished = false;
  stopTimer();
  state.mixedCursor = 0;
  state.pendingCard = null;
  activeCardSession = null;
  save();
  renderTokens();
  renderPlayers();
  setTurnUI();
  log(`<span class="muted">Νέο παιχνίδι:</span> ${count} παίκτες.`);
}

function resetPositions() {
  if (!ready || !state.players.length || !confirm("Μηδενισμός θέσεων, βαθμολογίας και στατιστικών;")) return;
  if (byId("cardDialog").open) byId("cardDialog").close();
  byId("log").textContent = "";
  state.players.forEach(p => { p.pos = 0; p.score = 0; });
  state.turn = 0;
  state.die = null;
  state.rolled = false;
  state.usedCards = [];
  state.attempts = [];
  reportScope = "ALL";
  state.cycleUsed = [];
  state.completedTurns = 0;
  state.finished = false;
  stopTimer();
  state.mixedCursor = 0;
  state.pendingCard = null;
  activeCardSession = null;
  save();
  renderTokens();
  renderPlayers();
  setTurnUI();
  log(`<span class="muted">Reset:</span> όλοι στο START (πόντοι 0).`);
}

function endTurn() {
  if (!ready || state.finished || !state.players.length || !state.rolled) return;
  if (state.pendingCard && !state.pendingCard.resolved) return;

  state.pendingCard = null;
  activeCardSession = null;
  if (byId("cardDialog").open) byId("cardDialog").close();

  stopTimer();
  state.completedTurns += 1;
  state.finished = state.roundLimit > 0 && state.completedTurns >= state.roundLimit * state.players.length;
  state.turn = (state.turn + 1) % state.players.length;
  state.rolled = false;
  state.die = null;
  save();
  setTurnUI();
  if(state.finished) byId("learningReport").focus(); else if(!byId("roll").disabled) byId("roll").focus();
}

function pickCard(squareChapter) {
  const mode = byId("mode").value;
  if (mode === "balanced" || (mode === "bySquare" && (!squareChapter || state.format === "quiz"))) return pickBalancedMixedCard();
  return pickFromPool(getPickPool(squareChapter));
}

function findCardByCode(code) {
  return CARDS.find(card => card.code === code) || null;
}

function setCardImage(prefix) {
  const img = byId("cardImg");
  if (!img) return;

  const primary = CHAPTER_IMG[prefix] || "";

  img.alt = CHAPTER_LABEL[prefix] ? `Εικόνα ${CHAPTER_LABEL[prefix]}` : "Εικόνα κεφαλαίου";
  img.onerror = null;

  if (!primary) {
    img.removeAttribute("src");
    return;
  }
  img.onerror = () => {
    img.onerror = null;
    img.removeAttribute("src");
  };

  img.src = encodeURI(primary);
}

function renderPendingCard(card) {
  const dlg = byId("cardDialog");
  const prefix = normalizePrefix(card.prefix);
  const reviewMode = !!state.pendingCard?.reviewMode;
  const answerShown = !!state.pendingCard?.answerShown || !!state.pendingCard?.resolved;
  const resolved = !!state.pendingCard?.resolved;

  activeCardSession = { code: card.code, scored: resolved };

  setCardImage(prefix);
  byId("badgeText").textContent = reviewMode
    ? `Μικτή επανάληψη · ${card.type} · ${CHAPTER_LABEL[prefix] || prefix}`
    : `${card.type} · ${CHAPTER_LABEL[prefix] || prefix}`;
  byId("badgeDot").style.background = CHAPTER_COLOR[prefix] || "#0ea5e9";
  byId("cardPage").textContent = card.review_reference || "—";

  byId("cardTitle").textContent = card.code;
  byId("cardMeta").textContent = reviewMode
    ? `Μικτή επανάληψη → ${CHAPTER_LABEL[prefix] || prefix} · ${card.review_reference || "—"} · ${card.type}`
    : `${CHAPTER_LABEL[prefix] || prefix} · ${card.review_reference || "—"} · ${state.pendingCard?.squareKind || "Κάρτα"}`;
  byId("cardQ").textContent = card.q;
  byId("cardAText").textContent = card.a;

  const aWrap = byId("cardA");
  aWrap.classList.toggle("show", answerShown);

  byId("showAnswer").setAttribute("aria-expanded",String(answerShown));
  byId("showAnswer").disabled = answerShown || resolved;
  byId("showAnswer").textContent = resolved
    ? "Η κάρτα βαθμολογήθηκε"
    : (answerShown ? "Η απάντηση εμφανίστηκε" : "Δείξε απάντηση");
  byId("markCorrect").disabled = !(answerShown && !resolved);
  byId("markWrong").disabled = !(answerShown && !resolved);
  byId("closeCard").disabled = !resolved;

  if (!dlg.open) { dlg.showModal(); byId("cardTitle").focus(); }
  else if(resolved) byId("closeCard").focus();
  stopTimer();
  updateCardTimer();
  if (state.pendingCard?.deadline > Date.now() && !answerShown && !resolved) timerHandle=setInterval(updateCardTimer,250);
}

function reopenPendingCardIfNeeded() {
  if (!state.pendingCard || !state.pendingCard.code || state.pendingCard.resolved) return;
  const card = findCardByCode(state.pendingCard.code);
  if (!card) {
    state.pendingCard = null;
    save();
    setTurnUI();
    return;
  }
  renderPendingCard(card);
}

function beginPendingCard(card, chapter, squareKind) {
  state.pendingCard = {
    code: card.code,
    chapter: chapter || null,
    squareKind,
    reviewMode: !chapter,
    answerShown: false,
    resolved: false,
    deadline: state.timerSeconds ? Date.now()+state.timerSeconds*1000 : null,
    pausedRemaining: null
  };
  save();
  renderPendingCard(card);
  setTurnUI();
}

function openCard(chapter, squareKind) {
  const card = pickCard(chapter);
  if (!card) {
    const typeLabel = byId("typeFilter").value === "ALL" ? "όλων των τύπων" : byId("typeFilter").value;
    const chapterLabel = byId("chapterFilter").value === "ALL"
      ? (chapter ? (CHAPTER_LABEL[normalizePrefix(chapter)] || normalizePrefix(chapter)) : "μικτή επανάληψη")
      : (CHAPTER_LABEL[normalizePrefix(byId("chapterFilter").value)] || normalizePrefix(byId("chapterFilter").value));
    log(`<span class="muted">Δεν βρέθηκαν κάρτες:</span> ${chapterLabel} · ${typeLabel}.`);
    state.pendingCard = null;
    save();
    setTurnUI();
    return;
  }

  beginPendingCard(card, chapter, squareKind);
}

function enableMarking() {
  if (!state.pendingCard || state.pendingCard.resolved) return;
  byId("markCorrect").disabled = false;
  byId("markWrong").disabled = false;
}

function applyResult(isCorrect) {
  const p = state.players[state.turn];
  if (!ready || !p || !state.rolled || !state.pendingCard || !state.pendingCard.answerShown || state.pendingCard.resolved) return;

  if (isCorrect) {
    p.score += 1;
    log(`<b>${escapeHTML(playerName(p))}</b>: <span style="color:var(--good); font-weight:900;">Σωστό</span> (+1).`);
  } else {
    p.score = Math.max(0, p.score - 1);
    log(`<b>${escapeHTML(playerName(p))}</b>: <span style="color:var(--bad); font-weight:900;">Λάθος</span> (-1).`);
  }

  state.attempts.push({playerId:p.id,code:state.pendingCard.code,correct:!!isCorrect});
  state.pendingCard.resolved = true;
  if (activeCardSession) activeCardSession.scored = true;

  save();
  renderPlayers();
  setTurnUI();

  const card = findCardByCode(state.pendingCard.code);
  if (card) renderPendingCard(card);
}

function closeCardView() {
  if (state.pendingCard && !state.pendingCard.resolved) {
    log(`<span class="muted">Η κάρτα παραμένει ανοιχτή:</span> πρέπει πρώτα να εμφανιστεί η απάντηση και να καταχωριστεί «Σωστό» ή «Λάθος».`);
    return;
  }
  activeCardSession = null;
  if (byId("cardDialog").open) byId("cardDialog").close();
  if(!byId("endTurn").disabled) byId("endTurn").focus();
}

function rollDie() {
  if (!ready || state.finished || !state.players.length || state.rolled || !getCounterPool().length) return;
  if (state.format === "quiz") {
    state.rolled=true; state.die=null;
    openCard(null,"Μικτή επανάληψη");
    return;
  }
  const die = Math.floor(Math.random()*6) + 1;
  state.die = die;
  state.rolled = true;

  const p = state.players[state.turn];
  const from = p.pos;
  p.pos = (p.pos + die) % SQUARES.length;

  renderTokens();

  const sq = SQUARES[p.pos];
  const sqLabel = sq.chapter ? (CHAPTER_LABEL[sq.chapter] || sq.chapter) : "Μικτή επανάληψη";
  log(`<b>${escapeHTML(playerName(p))}</b> έριξε <b>${die}</b> και πήγε από #${from} → #${p.pos} (${sqLabel}).`);

  if (sq.kind === "question") openCard(sq.chapter, sq.chapter ? "Ερώτηση" : "Μικτή επανάληψη");
  if (sq.kind === "event") openCard(sq.chapter, sq.chapter ? "Γεγονός" : "Μικτή επανάληψη");
  if (sq.kind === "start") { save(); setTurnUI(); }
}

byId("showAnswer").addEventListener("click", () => {
  if (!state.pendingCard || state.pendingCard.resolved) return;
  state.pendingCard.answerShown = true;
  state.pendingCard.pausedRemaining = null;
  updateCardTimer();
  save();
  byId("cardA").classList.add("show");
  byId("showAnswer").setAttribute("aria-expanded","true");
  byId("showAnswer").disabled = true;
  byId("showAnswer").textContent = "Η απάντηση εμφανίστηκε";
  enableMarking();
  setTurnUI();
  byId("cardA").focus();
});
byId("cardDialog").addEventListener("cancel", (event) => {
  if (state.pendingCard && !state.pendingCard.resolved) {
    event.preventDefault();
  }
});
byId("closeCard").addEventListener("click", closeCardView);
byId("markCorrect").addEventListener("click", () => applyResult(true));
byId("markWrong").addEventListener("click", () => applyResult(false));

byId("teacherMode").addEventListener("click",()=>{classroomView=!classroomView;syncView();renderClassScore();if(ready)save();});
byId("textSize").addEventListener("click",()=>{largeText=!largeText;syncView();if(ready)save();});
byId("fullscreen").addEventListener("click",toggleFullscreen);
document.addEventListener("fullscreenchange",syncFullscreen);
byId("applyTeams").addEventListener("click",applyTeams);
byId("pauseTimer").addEventListener("click",toggleTimerPause);
byId("statsPlayer").addEventListener("change",()=>{reportScope=byId("statsPlayer").value;renderStats();});
byId("exportStats").addEventListener("click",exportStats);
byId("printStats").addEventListener("click",()=>window.print());
byId("reviewMistakes").addEventListener("click",startReview);
byId("revealReview").addEventListener("click",revealReview);
byId("nextReview").addEventListener("click",()=>{if(!byId("nextReview").disabled){reviewIndex++;renderReview();}});
byId("closeReview").addEventListener("click",()=>{byId("reviewDialog").close();byId("reviewMistakes").focus();});
byId("newGame").addEventListener("click", () => newGame());
byId("resetPos").addEventListener("click", resetPositions);
byId("roll").addEventListener("click", rollDie);
byId("endTurn").addEventListener("click", endTurn);
for (const id of ["chapterFilter", "typeFilter", "mode", ...CANONICAL_CHAPTER_ORDER.map(ch=>"chapter-"+ch)]) {
  byId(id).addEventListener("change", () => {
    if (ready) save();
    setTurnUI();
  });
}

(async function init() {
  buildBoard();
  syncView();
  syncFullscreen();
  syncTeamInputs();
  load();
  try {
    const res = await fetch("./cards.json", { cache: "no-store" });
    if (!res.ok) throw Error("HTTP " + res.status);
    const raw = await res.json();
    CARDS = Array.isArray(raw) ? raw.map(normalizeCard).filter(c => c.code && c.q && c.a) : [];
    if (!CARDS.length) throw Error("Empty card bank");
  } catch (e) {
    CARDS = [];
    log(`<span class="muted">Σφάλμα:</span> δεν φόρτωσαν οι κάρτες. Βεβαιώσου ότι υπάρχει το αρχείο <b>cards.json</b>.`);
  }

  populateChapterFilter();

  ready = CARDS.length > 0;
  byId("loadStatus").textContent = ready ? "Οι κάρτες φορτώθηκαν (" + CARDS.length + ")." : "Αποτυχία φόρτωσης καρτών. Δοκιμάστε ανανέωση της σελίδας.";
  if (!ready) {
    renderTokens();
    setTurnUI();
    return;
  }
  const knownCodes = new Set(CARDS.map(card => card.code));
  state.usedCards = state.usedCards.filter(code => knownCodes.has(code));
  state.cycleUsed = state.cycleUsed.filter(code => knownCodes.has(code));
  state.attempts = state.attempts.filter(a=>knownCodes.has(a.code));
  if (!state.players.length) {
    newGame(false);
  } else {
    restoreSettings();
    storageStatus("Η αποθηκευμένη παρτίδα ανακτήθηκε.");
  }
  renderTokens();
  renderPlayers();
  setTurnUI();
  reopenPendingCardIfNeeded();
})();