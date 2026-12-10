'use strict';
/* =====================================================================
   EASY-TO-EDIT SETTINGS
   ===================================================================== */
// Campaign ladder: one row per level. dogs = correct picks needed, seconds = time for the whole level.
// Dan, 2026-12-05: levels 1-3 are the warm-up; from 4 on more dogs and about 6% less time per dog each level;
// from 22 on 40 dogs and a quarter second less per level. Level 50 is meant to be near impossible.
// If someone ever finishes it, add more rows (and copy them into build/dogornot-scores-worker.js).
const LEVELS = [
  { dogs: 10, seconds: 15 }, { dogs: 10, seconds: 12.5 }, { dogs: 10, seconds: 10 }, { dogs: 12, seconds: 11.25 }, { dogs: 13, seconds: 11.5 },     // 1-5
  { dogs: 15, seconds: 12.25 }, { dogs: 16, seconds: 12.25 }, { dogs: 18, seconds: 13 }, { dogs: 20, seconds: 13.75 }, { dogs: 21, seconds: 13.5 }, // 6-10
  { dogs: 23, seconds: 14 }, { dogs: 24, seconds: 13.75 }, { dogs: 26, seconds: 14.25 }, { dogs: 28, seconds: 14.5 }, { dogs: 29, seconds: 14.25 }, // 11-15
  { dogs: 31, seconds: 14.5 }, { dogs: 32, seconds: 14.25 }, { dogs: 34, seconds: 14.5 }, { dogs: 36, seconds: 14.75 }, { dogs: 37, seconds: 14.5 }, // 16-20
  { dogs: 39, seconds: 14.75 }, { dogs: 40, seconds: 14.5 }, { dogs: 40, seconds: 14.25 }, { dogs: 40, seconds: 14 }, { dogs: 40, seconds: 13.75 }, // 21-25
  { dogs: 40, seconds: 13.5 }, { dogs: 40, seconds: 13.25 }, { dogs: 40, seconds: 13 }, { dogs: 40, seconds: 12.75 }, { dogs: 40, seconds: 12.5 },   // 26-30
  { dogs: 40, seconds: 12.25 }, { dogs: 40, seconds: 12 }, { dogs: 40, seconds: 11.75 }, { dogs: 40, seconds: 11.5 }, { dogs: 40, seconds: 11.25 }, // 31-35
  { dogs: 40, seconds: 11 }, { dogs: 40, seconds: 10.75 }, { dogs: 40, seconds: 10.5 }, { dogs: 40, seconds: 10.25 }, { dogs: 40, seconds: 10 },     // 36-40
  { dogs: 40, seconds: 9.75 }, { dogs: 40, seconds: 9.5 }, { dogs: 40, seconds: 9.25 }, { dogs: 40, seconds: 9 }, { dogs: 40, seconds: 8.75 },       // 41-45
  { dogs: 40, seconds: 8.5 }, { dogs: 40, seconds: 8.25 }, { dogs: 40, seconds: 8 }, { dogs: 40, seconds: 7.75 }, { dogs: 40, seconds: 7.5 },         // 46-50
];
const COUNTDOWN = ['3', '2', '1'];   // shown after Go before the first pair (Dan, 2026-12-05)
const COUNTDOWN_STEP = 600;           // milliseconds per number
const CAMPAIGN_LIVES = 3;     // hearts for the whole campaign (all levels together)
// Sounds (folder "sounds"). Several names = one is picked at random. No ending = .ogg (from the Android app);
// the .mp3 files are free sounds from Mixkit and Freesound.
const SOUNDS = {
  happy:  ['dog_happy_1', 'dog_happy_2', 'dog_happy_3', 'dog_happy_4', 'dog_happy_5',        // right pick
           'bark_twice.mp3', 'bark_deep.mp3', 'bark_retriever.mp3'],
  wrong:  ['dog_wrong', 'whine_chihuahua.mp3', 'whine_little.mp3', 'whine_dog.mp3'],        // wrong pick
  sad:    ['dog_sad_1', 'dog_sad_2', 'dog_sad_3', 'dog_sad_4', 'dog_sad_5',                  // game lost
           'howl_single.mp3', 'howl_long.mp3'],
  win:    ['level_win'],                                                                    // level passed
  record: ['crowd_cheer.mp3', 'fanfare_medieval.mp3'],                                      // made a leaderboard
};
// longest each kind may play, in seconds, so long clips do not pile up in a fast round
const SOUND_LIMIT = { happy: 0.7, wrong: 1, sad: 3, record: 5 };
// per file: [seconds of quiet to skip at the start, volume]
const SOUND_TUNE = {
  'bark_retriever.mp3': [0, 0.7], 'whine_little.mp3': [0, 0.6], 'whine_dog.mp3': [0.3, 0.65],
  'howl_single.mp3': [0.25, 0.7], 'howl_long.mp3': [0, 0.75], 'crowd_cheer.mp3': [0.5, 1],
};
// Sprint speeds, easiest first. Each speed has its own leaderboard.
const SPEEDS = [
  { secs: 2,    name: 'Easy' },
  { secs: 1.5,  name: 'Medium' },
  { secs: 1,    name: 'Normal' },
  { secs: 0.75, name: 'Fast' },
  { secs: 0.5,  name: 'Insane' },
];
const SPRINT_SECONDS = 1;     // Sprint: speed picked for a new player
const BOARD_SIZE = 10;        // names kept on each leaderboard
// worldwide leaderboard (code: build/dogornot-scores-worker.js, which also lists LEVELS and SPEEDS)
const SCORES_URL = 'https://dogornot-scores.housemandan.workers.dev';
const MIRROR_CHANCE = 0.5;    // how often each picture is shown flipped left-to-right
const MAX_SAME_SIDE = 4;      // the dog is never in the same spot more than this many times in a row
const LOAD_AHEAD = 5;         // pairs that must come first (the rest load behind them)
const LOAD_AT_ONCE = 6;       // pictures downloading at the same time in the background
const RIGHT_PAUSE = 0;        // milliseconds to wait after a right pick before the next pair
const WRONG_PAUSE = 0;        // same, after a wrong pick or running out of time
const GIVE_UP_LOADING = 25;   // seconds before a stuck pair is skipped
const CHEERS = ['Good boy!', 'Nailed it!', 'Woof yes!', 'Sharp eyes!', 'Top dog!'];
const OOPS = ['Fooled you!', 'Ruh-roh!', 'Not quite, bro!', 'So close!'];

/* ===================================================================== */
const $ = id => document.getElementById(id);
const pick = list => list[Math.random() * list.length | 0];
const secsText = n => `${n} second${n === 1 ? '' : 's'}`;
const shuffle = list => {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  return list;
};

const STORE = 'dogornot-game';
// run = the campaign in progress (kept if you close the page); runs = campaign leaderboard
const save = { animals: 'dogs', speed: SPRINT_SECONDS, sound: 'on', name: '', sprint: {}, run: null, runs: [], mine: {}, tops: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { /* start fresh */ }
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch (e) { /* private mode */ } };

let PAIRS = [];
let run = null;   // the round being played
let runId = 0;

/* ---------- sounds ---------- */
let audio = null;
function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audio) audio = new Ctx();
  if (audio.state === 'suspended') audio.resume();
}
const clips = {};   // file name -> decoded sound
function loadSounds() {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return;
  const decoder = new Offline(1, 1, 44100);
  Object.values(SOUNDS).flat().forEach(name => fetch(`sounds/${name.includes('.') ? name : name + '.ogg'}`)
    .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(data => new Promise((ok, no) => decoder.decodeAudioData(data, ok, no)))
    .then(buffer => { clips[name] = buffer; })
    .catch(() => { /* the back-up noise is used instead */ }));
}
let cheering = null;   // the celebration now playing, stopped when the results screen is left
function play(kind) {
  if (save.sound !== 'on' || !audio) return;
  const ready = SOUNDS[kind].filter(name => clips[name]);
  if (!ready.length) return kind === 'wrong' || kind === 'sad' ? sadNoise() : bark();
  const name = pick(ready), [skip, volume] = SOUND_TUNE[name] || [0, 1], limit = SOUND_LIMIT[kind];
  const source = audio.createBufferSource(), gain = audio.createGain(), now = audio.currentTime;
  source.buffer = clips[name];
  gain.gain.setValueAtTime(volume, now);
  source.connect(gain).connect(audio.destination);
  source.start(now, skip);
  if (limit && source.buffer.duration - skip > limit) {   // short fade, then stop
    const fade = kind === 'record' ? 0.8 : 0.15;
    gain.gain.setValueAtTime(volume, now + limit - fade);
    gain.gain.linearRampToValueAtTime(0.0001, now + limit);
    source.stop(now + limit);
  }
  if (kind === 'record') cheering = source;
}
function tone(at, length, points, volume, filterType, filterHz, wobble) {
  const t = audio.currentTime + at;
  const osc = audio.createOscillator(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  osc.type = 'sawtooth';
  points.forEach(([when, hz], i) => i ? osc.frequency.exponentialRampToValueAtTime(hz, t + when) : osc.frequency.setValueAtTime(hz, t));
  filter.type = filterType; filter.frequency.value = filterHz; filter.Q.value = 1.2;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
  gain.gain.setValueAtTime(volume, t + length * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  if (wobble) {
    const lfo = audio.createOscillator(), depth = audio.createGain();
    lfo.frequency.value = 6; depth.gain.value = wobble;
    lfo.connect(depth).connect(osc.frequency); lfo.start(t); lfo.stop(t + length);
  }
  osc.connect(filter).connect(gain).connect(audio.destination);
  osc.start(t); osc.stop(t + length + 0.05);
}
function noise(at, length, volume, hz) {
  const t = audio.currentTime + at, n = Math.floor(audio.sampleRate * length);
  const buffer = audio.createBuffer(1, n, audio.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain();
  src.buffer = buffer; filter.type = 'bandpass'; filter.frequency.value = hz; gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(audio.destination); src.start(t);
}
function bark() {
  if (save.sound !== 'on' || !audio) return;
  [0, 0.17].forEach((at, i) => {   // "arf arf!"
    const high = i ? 1.18 : 1;
    tone(at, 0.13, [[0, 320 * high], [0.035, 620 * high], [0.13, 240 * high]], 0.5, 'bandpass', 950);
    noise(at, 0.06, 0.25, 1400);
  });
}
function sadNoise() {
  if (save.sound !== 'on' || !audio) return;
  [[0, 233, 0.24], [0.26, 220, 0.24], [0.52, 208, 0.24]].forEach(([at, hz, len]) =>
    tone(at, len, [[0, hz * 0.96], [0.06, hz]], 0.28, 'lowpass', 900));
  tone(0.78, 0.75, [[0, 196], [0.3, 190], [0.75, 130]], 0.3, 'lowpass', 800, 7);   // "waaah"
}

/* ---------- picture loading: only fully loaded pictures are ever shown ---------- */
const cache = new Map();
function load(photo) {
  let img = cache.get(photo.src);
  if (!img) {
    img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.alt = '';
    img.draggable = false;
    img.ready = new Promise(done => {
      img.onload = () => (img.decode ? img.decode() : Promise.resolve()).then(() => done(true), () => done(true));
      img.onerror = () => { cache.delete(photo.src); done(false); };
    });
    img.src = photo.src;
    cache.set(photo.src, img);
  }
  return img;
}
const loadPair = p => Promise.all([load(p.animal).ready, load(p.thing).ready]).then(r => r[0] && r[1]);
// unpack the next two pairs again just before they are needed, so they appear instantly
const loadAhead = () => run.deck.slice(run.at, run.at + LOAD_AHEAD).forEach((p, i) => loadPair(p).then(ok => {
  if (ok && i < 3) [p.animal, p.thing].forEach(photo => { const img = load(photo); if (img.decode) img.decode().catch(() => {}); });
}));

// downloads every picture in the background, the coming round's pictures first
let waiting = [], loading = 0;
function preload(deck) {
  const rest = PAIRS.filter(p => !deck.includes(p));
  waiting = [...deck, ...rest].flatMap(p => [p.animal, p.thing]).filter(photo => !cache.has(photo.src));
  pump();
}
function pump() {
  while (loading < LOAD_AT_ONCE && waiting.length) {
    const photo = waiting.shift();
    if (cache.has(photo.src)) continue;
    loading++;
    // count the download as finished when it arrives: unpacking can stall while the page is in the background
    const img = load(photo), next = () => { loading--; pump(); };
    img.addEventListener('load', next, { once: true });
    img.addEventListener('error', next, { once: true });
  }
}

/* ---------- dealing a round: no photo appears twice ---------- */
const photoKey = photo => photo.src.split('?')[0];
function deal() {
  const pool = shuffle(PAIRS.filter(p => save.animals === 'all' || p.kind === 'dog'));
  const used = new Set(), deck = [];
  for (const p of pool) {
    const a = photoKey(p.animal), b = photoKey(p.thing);
    if (used.has(a) || used.has(b)) continue;
    used.add(a); used.add(b); deck.push(p);
  }
  // with "All animals", make sure a non-dog pair turns up early
  if (save.animals === 'all') {
    const i = deck.findIndex(p => p.kind === 'other');
    if (i > -1) { const [other] = deck.splice(i, 1); deck.splice(Math.random() * 5 | 0, 0, other); }
  }
  return deck;
}

/* ---------- wording: "dog" in Dogs only, "animal" in All animals ---------- */
const noun = () => save.animals === 'all' ? 'animal' : 'dog';
const nouns = n => `${n} ${noun()}${n === 1 ? '' : 's'}`;

/* ---------- screens ---------- */
function show(id) {
  if (id !== 'result' && cheering) { cheering.stop(); cheering = null; }
  document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; });
  window.scrollTo(0, 0);
}
function menu() {
  run = null; runId++;
  const speed = speedOf(save.speed), top = (save.sprint[speed.secs] || [])[0];
  $('sprintInfo').textContent = `${speed.name}: ${speed.secs} s per pick, 1 life` + (top ? ` · record: ${top.score}` : '');
  $('speeds').replaceChildren(...SPEEDS.map(s => {
    const b = document.createElement('button');
    b.append(s.name, Object.assign(document.createElement('small'), { textContent: `${s.secs} s` }));
    b.className = s.secs === speed.secs ? 'on' : '';
    b.onclick = () => { save.speed = s.secs; persist(); menu(); };
    return b;
  }));
  if (save.run && save.run.lives < 1) endRun();
  const saved = save.run;
  $('campaignInfo').textContent = saved
    ? `Continue: level ${saved.level} of ${LEVELS.length} · ${hearts(saved.lives)}`
    : `${LEVELS.length} levels · ${CAMPAIGN_LIVES} lives ${hearts(CAMPAIGN_LIVES)}`;
  $('restart').hidden = !saved;
  const others = PAIRS.filter(p => p.kind === 'other').length;
  $('animalNote').textContent = save.animals === 'all' ? `Only ${others} non-dog pair so far. More coming!` : '';
  for (const key of ['animals', 'sound']) $(key).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === save[key]));
  $('mute').textContent = save.sound === 'on' ? '🔊' : '🔇';
  offerEarlier();
  show('menu');
}

/* ---------- worldwide scores ---------- */
function call(path, options) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 8000);
  return fetch(SCORES_URL + path, { ...options, signal: stop.signal })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .finally(() => clearTimeout(timer));
}
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
// sends a finished score; sending the same one again only changes its name
function post(score) {
  const id = newId();
  save.mine[score.board] = id; persist();
  return send({ data: { id, ...score }, done: Promise.resolve() });
}
function send(sent) {
  sent.data.name = playerName();
  const body = JSON.stringify(sent.data);
  // one after the other, so an old name never lands after a new one
  sent.done = sent.done.then(() => call('/score', { method: 'POST', body, keepalive: true })).catch(() => null);
  return sent;
}

/* ---------- scores from before the worldwide board: offered once, the best one per board ---------- */
// save.queue = agreed to but not yet received, so it is tried again next visit
function earlierBests() {
  const found = SPEEDS.map(s => ({ board: `sprint:${s.secs}`, label: `${s.name} ${s.secs} s`,
    entry: (save.sprint[s.secs] || []).find(e => !e.w) }));
  found.push({ board: 'campaign', label: 'Campaign', entry: save.runs.find(e => !e.w) });
  return found.filter(f => f.entry);
}
function offerEarlier() {
  const found = save.earlier ? [] : earlierBests();
  $('earlier').hidden = !found.length && !earlierNote;
  $('earlierAsk').hidden = !found.length;
  $('earlierNote').textContent = earlierNote;
  if (!found.length || $('earlierList').childElementCount) return;   // keep names being typed
  $('earlierList').replaceChildren(...found.map(f => {
    const row = document.createElement('label');
    const what = f.board === 'campaign' ? `${f.entry.level} level${f.entry.level > 1 ? 's' : ''}` : `${f.entry.score} in a row`;
    const input = Object.assign(document.createElement('input'), { maxLength: 14, value: f.entry.name, autocomplete: 'off' });
    input.dataset.board = f.board;
    input.setAttribute('aria-label', `Name for ${f.label}`);
    row.append(Object.assign(document.createElement('span'), { textContent: `${f.label}: ${what}` }), input);
    return row;
  }));
}
let earlierNote = '', sending = false;
function answerEarlier(yes) {
  if (yes) {
    save.queue = earlierBests().map(({ board, entry }) => {
      const input = $('earlierList').querySelector(`input[data-board="${board}"]`);
      const name = (input ? input.value : entry.name).trim() || 'Player';
      const score = board === 'campaign' ? { score: entry.level, lives: entry.lives, time: entry.time } : { score: entry.score };
      return { id: newId(), board, name, ...score, old: true };
    });
  }
  save.earlier = yes ? 'yes' : 'no';
  persist();
  earlierNote = yes ? '🌍 Adding your scores…' : '';
  offerEarlier();
  sendQueue();
}
async function sendQueue() {
  if (sending || !(save.queue || []).length) return;
  sending = true;
  let failed = false;
  for (const data of [...save.queue]) {
    try {
      await call('/score', { method: 'POST', body: JSON.stringify(data) });
      if (!save.mine[data.board]) save.mine[data.board] = data.id;
    } catch (e) {
      if (e.message !== '400') { failed = true; break; }   // 400 = refused for good, so drop it
    }
    save.queue = save.queue.filter(q => q.id !== data.id);
    persist();
  }
  sending = false;
  if (earlierNote) {
    earlierNote = failed ? 'Could not reach the worldwide board. Your scores will be sent next time.' : '🌍 Your scores are on the All time board.';
    if (!$('menu').hidden) offerEarlier();
  }
}

/* ---------- leaderboards (this device, and worldwide) ---------- */
const speedOf = secs => SPEEDS.find(s => s.secs === secs) || SPEEDS.find(s => s.secs === SPRINT_SECONDS);
const playerName = () => save.name.trim() || 'Player';
// Sprint: longest streaks first. A tie keeps the earlier score on top.
function addSprint(secs, score) {
  const list = save.sprint[secs] || (save.sprint[secs] = []);
  const entry = { name: playerName(), score, w: 1 };   // w: already handled for the worldwide board
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  list.splice(BOARD_SIZE);
  persist();
  return list.includes(entry) ? entry : null;
}
// Campaign: one row per run. Most levels cleared first, then most lives left, then the quicker time.
const better = (a, b) => b.level - a.level || b.lives - a.lives || a.time - b.time;
const hearts = n => '❤️'.repeat(Math.max(0, n)) + '🤍'.repeat(Math.max(0, CAMPAIGN_LIVES - n));
// closes the campaign in progress and puts it on the board; returns its row if it made the top list
let endedPost = null;   // the worldwide copy of the run that just ended
function endRun() {
  const r = save.run;
  save.run = null;
  let entry = null;
  endedPost = null;
  if (r && r.level > 1) {
    const row = { name: playerName(), level: r.level - 1, lives: Math.max(0, r.lives), time: r.time, w: 1 };
    save.runs.push(row);
    save.runs.sort(better);
    save.runs.splice(BOARD_SIZE);
    if (save.runs.includes(row)) entry = row;
    endedPost = post({ board: 'campaign', score: row.level, lives: row.lives, time: row.time });
  }
  persist();
  return entry;
}
function table(rows, mine, empty) {
  if (!rows.length) return Object.assign(document.createElement('p'), { className: 'note', textContent: empty });
  const list = document.createElement('ol');
  list.className = 'board';
  rows.forEach(r => {
    const li = document.createElement('li');
    if (r.entry === mine) li.className = 'mine';
    const line = Object.assign(document.createElement('div'), { className: 'line' });
    line.append(Object.assign(document.createElement('span'), { textContent: r.entry.name }),
                Object.assign(document.createElement('b'), { textContent: r.value }));
    li.append(line);
    list.append(li);
  });
  return list;
}
const sprintTable = (secs, mine) => table((save.sprint[secs] || []).map(entry => ({ entry, value: `${entry.score} in a row` })), mine, 'No scores yet at this speed.');
const campaignValue = (level, lives, time) => `Lv ${level} · ${lives}❤️ · ${Math.round(time)}s`;   // short, so names fit on phones
const campaignTable = mine => table(save.runs.map(entry => ({ entry, value: campaignValue(entry.level, entry.lives, entry.time) })),
  mine, 'Clear a level, then finish your run to get on the board.');

/* ---------- celebrations ---------- */
function confetti(count, symbols) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = Object.assign(document.createElement('div'), { className: 'confetti' });
  for (let i = 0; i < count; i++) {
    const bit = Object.assign(document.createElement('i'), { textContent: pick(symbols) });
    bit.style.left = Math.random() * 100 + '%';
    bit.style.fontSize = 16 + Math.random() * 22 + 'px';
    bit.style.animationDelay = Math.random() * 0.6 + 's';
    bit.style.animationDuration = 1.4 + Math.random() * 1.2 + 's';
    box.append(bit);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3500);
}

let resultWhere = 'world';   // which board the end-of-game screen shows
let boardTab = 'sprint', boardWhere = 'world', boardRange = 'all', boardSecs = SPRINT_SECONDS, boardAsk = 0;
function leaders() {
  const speed = speedOf(boardSecs), world = boardWhere === 'world', sprint = boardTab === 'sprint', ask = ++boardAsk;
  for (const [key, value] of [['boardWhere', boardWhere], ['boardTabs', boardTab], ['boardRange', boardRange]])
    $(key).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === value));
  $('boardRange').hidden = !world;
  $('boardSpeeds').hidden = !sprint;
  $('boardSpeeds').replaceChildren(...SPEEDS.map(s => {
    const b = document.createElement('button');
    b.append(s.name, Object.assign(document.createElement('small'), { textContent: `${s.secs} s` }));
    b.className = s.secs === speed.secs ? 'on' : '';
    b.onclick = () => { boardSecs = s.secs; leaders(); };
    return b;
  }));
  $('boardNote').textContent = world ? 'Scores from players everywhere.' : 'Scores saved on this device only.';
  show('leaders');
  if (!world) return $('boardList').replaceChildren(sprint ? sprintTable(speed.secs) : campaignTable());
  const say = text => $('boardList').replaceChildren(table([], null, text));
  say('Loading…');
  const board = sprint ? `sprint:${speed.secs}` : 'campaign';
  call(`/top?board=${board}&range=${boardRange}&mine=${save.mine[board] || ''}`).then(({ rows }) => {
    if (ask !== boardAsk) return;   // another board was picked meanwhile
    const list = rows.map(r => ({ entry: r, value: sprint ? `${r.score} in a row` : campaignValue(r.score, r.lives, r.time) }));
    $('boardList').replaceChildren(table(list, rows.find(r => r.mine), 'No scores yet. Be the first!'));
  }).catch(() => { if (ask === boardAsk) say('Could not reach the worldwide board. Check your internet, or tap This device.'); });
}

/* ---------- playing ---------- */
function prepare(mode) {
  const id = ++runId;
  if (mode === 'campaign' && !save.run) { save.run = { level: 1, lives: CAMPAIGN_LIVES, time: 0 }; persist(); }
  const levelNo = mode === 'campaign' ? Math.min(save.run.level, LEVELS.length) : 0;
  const level = levelNo ? LEVELS[levelNo - 1] : null;
  run = { mode, level, levelNo, deck: deal(), at: 0, score: 0, skipped: 0,
          secs: speedOf(save.speed).secs, limit: level ? level.seconds : speedOf(save.speed).secs, left: 0, phase: 'ready' };
  run.left = run.limit;
  $('readyTitle').textContent = level ? `Level ${run.levelNo}` : 'Sprint';
  $('readyText').textContent = level
    ? `${hearts(save.run.lives)} A miss or running out of time costs a heart.`
    : `${speedOf(run.secs).name}: ${secsText(run.secs)} per pick, one life. How far can you get?`;
  // campaign: show the goal of the coming level in big type
  $('goal').replaceChildren(...(level ? [`${save.animals === 'all' ? '🐾' : '🐶'} ${nouns(level.dogs)}`, `⏱️ ${secsText(level.seconds)}`]
    .map(t => Object.assign(document.createElement('b'), { textContent: t })) : []));
  refreshTop(mode === 'sprint' ? `sprint:${run.secs}` : 'campaign');
  const first = run.deck.slice(0, LOAD_AHEAD);
  preload(run.deck);
  let done = 0, ok = 0;
  const label = () => { $('readyLoad').textContent = done < first.length ? `Fetching pictures… ${done} of ${first.length}` : ok ? 'Ready!' : 'Pictures did not load. Check your internet, then press Go to retry.'; };
  $('start').disabled = true; label();
  // Go unlocks when the first two pairs are in; the rest keep loading behind it
  first.forEach((p, i) => loadPair(p).then(good => {
    if (id !== runId) return;
    done++; if (good) ok++; label();
    if (ok >= 2 || done === first.length) $('start').disabled = false;
  }));
  show('ready');
}

function begin() {
  unlockAudio();
  show('game');
  // 3, 2, 1 over empty tiles, so the finger can leave the Go button before the first pair shows
  const id = runId, tiles = [$('t0'), $('t1')], cd = $('countdown');
  tiles.forEach(t => { t.replaceChildren(); t.className = 'tile'; });
  run.phase = 'countdown';
  $('message').textContent = '';
  $('prompt').textContent = `Pick the ${noun()}`;
  hud(); layout();
  let step = 0;
  const tick = () => {
    if (id !== runId) { cd.hidden = true; return; }
    if (step >= COUNTDOWN.length) { cd.hidden = true; return nextPair(); }
    cd.textContent = COUNTDOWN[step++];
    cd.hidden = false;
    cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop');   // restart the pop animation
    setTimeout(tick, COUNTDOWN_STEP);
  };
  tick();
}

function hud() {
  // one span per line when the phone is sideways, joined with dots when it is upright
  const parts = run.mode === 'sprint'
    ? [`Streak: ${run.score}`]
    : [`L${run.levelNo} · ${run.score}/${run.level.dogs}`, `${Math.max(0, run.left).toFixed(1)} s`];
  $('status').replaceChildren(...parts.map(text => Object.assign(document.createElement('span'), { textContent: text })));
  $('hearts').textContent = run.mode === 'campaign' && save.run ? hearts(save.run.lives) : '';
  const part = Math.max(0, run.left / run.limit);
  $('bar').style.transform = `scaleX(${part})`;
  $('bar').classList.toggle('low', part < 0.3);
}

async function nextPair() {
  const id = runId;
  run.phase = 'loading';
  if (run.mode === 'sprint') run.left = run.limit;
  hud();
  const pair = run.deck[run.at];
  if (!pair) {   // no unused pictures left
    return finish(run.mode === 'sprint' ? 'cleared' : 'outofpictures');
  }
  const tiles = [$('t0'), $('t1')];
  tiles.forEach(t => { t.replaceChildren(); t.className = 'tile'; });
  $('message').textContent = '';
  $('prompt').textContent = `Pick the ${noun()}`;
  loadAhead();
  const slow = setTimeout(() => { if (id === runId) $('message').textContent = 'Fetching pictures…'; }, 250);
  let timer;
  const good = await Promise.race([loadPair(pair), new Promise(r => { timer = setTimeout(() => r(false), GIVE_UP_LOADING * 1000); })]);
  clearTimeout(slow); clearTimeout(timer);
  if (id !== runId) return;
  if (!good) {   // skip a picture that will not load
    run.at++;
    if (++run.skipped >= 3) return finish('offline');
    return nextPair();
  }
  run.skipped = 0;
  run.pair = pair;
  run.sides = shuffle(['animal', 'thing']);
  const spot = run.sides.indexOf('animal');
  if (spot === run.spot && run.same >= MAX_SAME_SIDE) run.sides.reverse();
  const now = run.sides.indexOf('animal');
  run.same = now === run.spot ? run.same + 1 : 1;
  run.spot = now;
  // each picture may be mirrored, so pairs are harder to memorize ("noFlip": true in the data turns this off)
  // pairs framed to look the same way ("dir" or "mirrorTogether") are mirrored together or not at all
  const together = pair.dir !== undefined || pair.mirrorTogether;
  const both = together && !pair.animal.noFlip && !pair.thing.noFlip && Math.random() < MIRROR_CHANCE;
  run.flips = run.sides.map(side => together ? both : !pair[side].noFlip && Math.random() < MIRROR_CHANCE);
  tiles.forEach((t, i) => {
    const photo = pair[run.sides[i]], img = load(photo);
    img.className = photo.nose ? 'aim' : '';
    img.style.transform = run.flips[i] ? 'scaleX(-1)' : '';
    if (photo.nose) {   // a blurred copy behind fills any corner the turned picture leaves empty
      const back = Object.assign(new Image(), { className: 'back', alt: '', referrerPolicy: 'no-referrer', src: photo.src });
      back.style.transform = `scale(${run.flips[i] ? -1.5 : 1.5}, 1.5)`;
      t.append(back);
    }
    t.append(img);
  });
  $('message').textContent = '';
  layout();
  run.phase = 'choose';
  run.last = performance.now();
}

// the clock only runs while both pictures are on screen and you have not picked yet
setInterval(() => {
  if (!run || run.phase !== 'choose') return;
  const now = performance.now();
  if (!document.hidden) run.left -= Math.min(now - run.last, 250) / 1000;
  run.last = now;
  hud();
  if (run.left <= 0) answer(-1);
}, 50);

/* ---------- is this finished game worth a celebration? ---------- */
// The worldwide top 10 is fetched as each game starts (and kept), so nothing has to wait when it ends.
const refreshTop = board => call(`/top?board=${board}&range=all`)
  .then(({ rows }) => { save.tops[board] = rows; persist(); })
  .catch(() => { /* the last copy is used */ });
// strictly better than another score (a tie does not count)
const ahead = (a, b) => (b.score - a.score || (b.lives || 0) - (a.lives || 0) || (a.time || 0) - (b.time || 0)) < 0;
// the celebration line for the game ending now, or '' for none; decided once per game
function verdict() {
  if (run.verdict !== undefined) return run.verdict;
  const sprint = run.mode === 'sprint';
  const mine = sprint ? { score: run.score }
    : { score: save.run.level - 1, lives: Math.max(0, save.run.lives), time: save.run.time };
  const device = sprint ? save.sprint[run.secs] || []
    : save.runs.map(r => ({ score: r.level, lives: r.lives, time: r.time }));
  const world = save.tops[sprint ? `sprint:${run.secs}` : 'campaign'];
  let text = '';
  if (mine.score < 1) text = '';
  else if (world && world.length >= BOARD_SIZE) {          // full worldwide board: only its top 10 counts
    const place = world.findIndex(r => ahead(mine, r)) + 1;
    if (place) text = place === 1 ? '🥇 New worldwide record!' : `⭐ Worldwide top ${BOARD_SIZE}! Number ${place}.`;
  } else if (world) {                                      // still filling up: beat your own best here
    if (!device.length || ahead(mine, device[0])) text = '🥇 Your new best!';
  } else if (device.length < BOARD_SIZE || ahead(mine, device[device.length - 1])) {
    text = `⭐ Top ${BOARD_SIZE} on this device!`;           // the worldwide board was never reached
  }
  return (run.verdict = text);
}

function answer(choice) {   // 0 or 1 = picture tapped, -1 = time ran out
  if (!run || run.phase !== 'choose') return;
  // count the time since the last clock tick, so a late tap cannot beat the clock
  if (choice > -1) { run.left -= Math.min(performance.now() - run.last, 250) / 1000; if (run.left <= 0) choice = -1; }
  run.phase = 'feedback';
  const id = runId, right = choice > -1 && run.sides[choice] === 'animal';
  const timedOut = choice === -1;
  [$('t0'), $('t1')].forEach((t, i) => {
    const photo = run.pair[run.sides[i]], isAnimal = run.sides[i] === 'animal';
    if (isAnimal) t.classList.add('good');
    else if (i === choice) t.classList.add('bad');
    if (!right && isAnimal) t.append(Object.assign(document.createElement('span'), { className: 'mark', textContent: `${run.pair.find.toUpperCase()}!` }));
    // credit captions appear after the pick, so they cannot give the answer away
    if (photo.cap) t.append(Object.assign(document.createElement('span'), { textContent: photo.cap }));
  });
  let wait;
  if (right) {
    run.score++; play('happy');
    $('message').textContent = pick(CHEERS);
    wait = RIGHT_PAUSE;
  } else {
    const words = timedOut ? 'Too slow!' : pick(OOPS);
    if (run.mode === 'campaign') {   // costs a heart; the clock is left alone
      save.run.lives--; persist();
      $('message').textContent = `${words} −1 ❤️`;
    } else $('message').textContent = words;
    // no sad noise when this miss ends a game that earned a celebration
    const over = run.mode === 'sprint' || save.run.lives < 1;
    if (!(over && verdict())) play('wrong');
    wait = WRONG_PAUSE;
  }
  run.at++;
  hud();
  setTimeout(() => {
    if (id !== runId) return;
    if (run.mode === 'sprint') return right ? nextPair() : finish(timedOut ? 'timeout' : 'wrong');
    if (save.run.lives < 1) return finish('gameover');
    if (run.score >= run.level.dogs) return finish('passed');
    if (timedOut) return finish('timeout');
    nextPair();
  }, wait);
}

function finish(why) {
  run.phase = 'over';
  let face, title, text, button, action, entry = null, redraw = null;
  let sent = null;  // the worldwide copy of the new score
  let win = '';     // the celebration line, if this game earned one
  const mode = run.mode;
  if (mode === 'sprint') {
    const secs = run.secs;
    if (run.score) {
      win = verdict();
      entry = addSprint(secs, run.score);
      sent = post({ board: `sprint:${secs}`, score: run.score });
    }
    redraw = () => sprintTable(secs, entry);
    face = why === 'cleared' ? '🏆' : '🐶';
    title = why === 'cleared' ? 'You beat them all!' : why === 'timeout' ? 'Time’s up!' : why === 'offline' ? 'Pictures are not loading' : 'Game over';
    text = `You got ${run.score} in a row at ${secs} s.`;
    button = 'Play again'; action = () => prepare('sprint');
    if (why === 'cleared') play('win'); else if (why !== 'offline' && !win) play('sad');
  } else if (why === 'passed') {
    save.run.time += run.level.seconds - Math.max(0, run.left);
    save.run.level = run.levelNo + 1; persist();
    const spare = `${nouns(run.score)} with ${Math.max(0, run.left).toFixed(1)} seconds to spare.`;
    play('win');
    confetti(24, ['🦴', '🐾', '🎉']);
    if (run.levelNo >= LEVELS.length) {
      const lives = save.run.lives;
      win = verdict();
      entry = endRun(); sent = endedPost; redraw = () => campaignTable(entry);
      face = '🏆'; title = 'Campaign complete!'; text = `All ${LEVELS.length} levels, ${hearts(lives)} left.`;
      button = 'Play again';
    } else {
      const next = LEVELS[run.levelNo];
      face = '🎉'; title = `Level ${run.levelNo} passed!`;
      text = `${spare} ${hearts(save.run.lives)} Next, level ${save.run.level}: ${nouns(next.dogs)} in ${secsText(next.seconds)}.`;
      button = `Level ${save.run.level}`;
    }
    action = () => prepare('campaign');
  } else if (why === 'gameover') {
    const cleared = run.levelNo - 1;
    win = verdict();
    entry = endRun(); sent = endedPost; redraw = () => campaignTable(entry);
    face = '🐕'; title = 'Game over'; text = `Out of hearts on level ${run.levelNo}. Levels cleared: ${cleared}.`;
    button = 'New campaign'; action = () => prepare('campaign');
    if (!win) play('sad');
  } else {
    face = '🐕';
    title = why === 'offline' ? 'Pictures are not loading' : why === 'outofpictures' ? 'Out of pictures!' : 'Time’s up!';
    text = `You found ${run.score} of ${nouns(run.level.dogs)}. ${hearts(save.run.lives)}`;
    button = `Retry level ${run.levelNo}`; action = () => prepare('campaign');
  }
  if (why === 'offline') text += ' Check your internet and try again.';
  // end-of-game board: worldwide top 10 by default, with a switch to this device's scores (Dan, 2026-12-07)
  const boardKey = mode === 'sprint' ? `sprint:${run.secs}` : 'campaign';
  const resultTicket = runId;
  const showBoard = () => {
    if (!redraw) return $('resultBoard').replaceChildren();
    const bar = Object.assign(document.createElement('div'), { className: 'seg' });
    [['world', 'Worldwide'], ['device', 'This device']].forEach(([v, label]) => {
      const b = Object.assign(document.createElement('button'), { textContent: label });
      b.className = v === resultWhere ? 'on' : '';
      b.onclick = () => { resultWhere = v; showBoard(); };
      bar.append(b);
    });
    const body = document.createElement('div');
    // say which board this is: every sprint speed has its own
    const which = Object.assign(document.createElement('p'), { className: 'note',
      textContent: mode === 'sprint' ? `Sprint · ${speedOf(run.secs).name} (${run.secs} s)` : 'Campaign' });
    $('resultBoard').replaceChildren(bar, which, body);
    if (resultWhere === 'device') return body.replaceChildren(redraw());
    body.replaceChildren(table([], null, 'Loading…'));
    Promise.resolve(sent && sent.done).catch(() => {})   // wait for our own score to arrive first
      .then(() => call(`/top?board=${boardKey}&range=all&mine=${save.mine[boardKey] || ''}`))
      .then(({ rows }) => {
        if (resultTicket !== runId || resultWhere !== 'world') return;
        const list = rows.map(r => ({ entry: r, value: mode === 'sprint' ? `${r.score} in a row` : campaignValue(r.score, r.lives, r.time) }));
        body.replaceChildren(table(list, rows.find(r => r.mine), 'No scores yet. Be the first!'));
      })
      .catch(() => { if (resultTicket === runId && resultWhere === 'world') body.replaceChildren(table([], null, 'Could not reach the worldwide board. Tap This device.')); });
  };
  showBoard();
  // celebrate (after the level-passed sound, if there was one)
  $('rank').textContent = win;
  if (win) {
    const id = runId;
    setTimeout(() => {
      if (id !== runId || $('result').hidden) return;
      play('record');
      confetti(70, ['⭐', '🎉', '🦴', '🐾', '🏅']);
    }, why === 'cleared' || why === 'passed' ? 900 : 200);
  }
  // the worldwide places, filled in when the score arrives
  const ticket = runId;
  const showWorld = () => {
    $('world').textContent = sent ? '🌍 Sending your score…' : '';
    if (!sent) return;
    const done = sent.done;
    done.then(r => {
      if (ticket !== runId || done !== sent.done) return;
      $('world').textContent = r
        ? `🌍 Worldwide: #${r.all} all time${r.week ? ` · #${r.week} past 7 days` : ''}`
        : 'Could not reach the worldwide board. Your score is saved on this device.';
    });
  };
  showWorld();
  // the score is saved already; typing a name just relabels it
  $('nameRow').hidden = !entry && !sent;
  $('name').value = save.name;
  let typing;
  $('name').oninput = () => {
    save.name = $('name').value.slice(0, 14);
    if (entry) entry.name = playerName();
    persist();
    if (resultWhere === 'device') showBoard();
    clearTimeout(typing);   // send the new name once typing pauses
    if (sent) typing = setTimeout(() => { send(sent); showWorld(); if (resultWhere === 'world') showBoard(); }, 800);
  };
  $('resultFace').textContent = face; $('resultTitle').textContent = title; $('resultText').textContent = text;
  $('again').textContent = button;
  $('again').onclick = action;
  $('again').disabled = true;   // stops a fast double tap from skipping this screen
  setTimeout(() => { $('again').disabled = false; }, 600);
  show('result');
}

/* ---------- full screen on a sideways phone (iPhones do not allow it) ---------- */
function goFullScreen() {
  if (!SIDEWAYS.matches || !matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
  const request = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  request?.catch(() => {});   // refused: carry on with the browser bar showing
}
function leaveFullScreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/* ---------- layout: side by side or stacked, whichever makes bigger pictures ---------- */
// must match the sideways-phone rule in style.css
const SIDEWAYS = matchMedia('(orientation: landscape) and (max-height: 600px)');
const MIDDLE_MIN = 100;       // narrowest middle column, in screen points
function fit(img, crop, flipped) {
  const F = img.parentNode.clientWidth;
  const k = F * crop[2] / Math.min(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  const place = (v, size) => Math.min(0, Math.max(F - size, v));
  img.style.width = w + 'px'; img.style.height = h + 'px';
  const left = place(F / 2 - crop[0] * w, w);
  // a mirrored picture is shifted the opposite way, so the same crop stays in view
  img.style.left = (flipped ? F - w - left : left) + 'px';
  img.style.top = place(F / 2 - crop[1] * h, h) + 'px';
}
// Turned pictures: "nose" and "back" (points on the photo) end up "len" tile-widths apart, pointing "dir" degrees,
// so a dog's head and a bike seat come out the same size and direction. Same maths as seats.html.
function geo(img, photo, dir) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const at = p => [(photo.flip ? 1 - p[0] : p[0]) * W, p[1] * H];
  const n = at(photo.nose), b = at(photo.back), dx = n[0] - b[0], dy = n[1] - b[1];
  const turn = dir * Math.PI / 180 - Math.atan2(dy, dx);
  return { W, H, turn, long: Math.hypot(dx, dy), x: (n[0] + b[0]) / 2, y: (n[1] + b[1]) / 2,
           spread: Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn)) };
}
function aim(img, photo, pair, mirrored) {
  const F = img.parentNode.clientWidth, g = geo(img, photo, pair.dir);
  // both pictures get the same zoom: a little extra (12% at most) to hide empty corners
  const need = Math.max(...[pair.animal, pair.thing].map(p => {
    const q = geo(load(p), p, pair.dir);
    return q.long * q.spread / Math.min(q.W, q.H);
  }));
  const len = Math.max(pair.len, Math.min(pair.len * 1.12, need));
  const k = len * F / g.long, half = F * g.spread / 2 / k;
  const keep = (v, size) => 2 * half > size ? (v + size / 2) / 2 : Math.min(size - half, Math.max(half, v));
  img.style.width = g.W * k + 'px'; img.style.height = g.H * k + 'px';
  img.style.transform = (mirrored ? `translate(${F}px,0) scale(-1,1) ` : '')
    + `translate(${F / 2}px,${F / 2}px) rotate(${g.turn}rad) translate(${-keep(g.x, g.W) * k}px,${-keep(g.y, g.H) * k}px)`
    + (photo.flip ? ` translate(${g.W * k}px,0) scale(-1,1)` : '');
}
function layout() {
  if ($('game').hidden) return;
  const sideways = SIDEWAYS.matches;   // then the middle column needs room between the pictures
  const board = $('board'), W = board.clientWidth, H = board.clientHeight, gap = sideways ? MIDDLE_MIN + 12 : 10;
  const side = Math.min((W - gap) / 2, H), stacked = sideways ? 0 : Math.min(W, (H - gap) / 2);
  const size = Math.floor(Math.min(560, Math.max(side, stacked, 80)));
  board.classList.toggle('column', stacked > side);
  $('game').style.setProperty('--mid', Math.min(220, W - 2 * size - 12) + 'px');
  [$('t0'), $('t1')].forEach((t, i) => {
    t.style.width = t.style.height = size + 'px';
    const img = t.querySelector('img:not(.back)');
    if (!img || !img.naturalWidth || !run || !run.pair) return;
    const photo = run.pair[run.sides[i]];
    if (photo.nose) aim(img, photo, run.pair, run.flips[i]);
    else fit(img, photo.crop, run.flips[i]);
  });
}
new ResizeObserver(layout).observe($('board'));

/* ---------- credits ---------- */
function buildCredits() {
  const seen = new Set(), items = [];
  const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noopener noreferrer' });
  for (const p of PAIRS) for (const photo of [p.animal, p.thing]) {
    if (photo.original || seen.has(photoKey(photo))) continue;
    seen.add(photoKey(photo));
    const li = document.createElement('li');
    if (!photo.source) {   // supplied by Dan, no web page to link
      li.append(`${photo.title}. ${photo.license}.`);
      items.push({ needsCredit: 1, li });
      continue;
    }
    if (photo.title) li.append(`“${photo.title}” by ${photo.by}. `);
    else if (photo.by) li.append(`Photo by ${photo.by}. `);
    else li.append(`Photo from ${photo.site}. `);
    li.append(link(photo.source, `Source: ${photo.site}`), ' · ', link(photo.licenseUrl, photo.license), photo.nose ? ' · cropped, rotated, may be mirrored' : photo.license.startsWith('CC BY') && !photo.noFlip ? ' · cropped, may be mirrored' : ' · cropped');
    items.push({ needsCredit: photo.license.startsWith('CC BY') ? 0 : 1, li });
  }
  items.sort((a, b) => a.needsCredit - b.needsCredit);
  if (PAIRS.some(p => p.animal.original)) items.push({ needsCredit: 2, li: Object.assign(document.createElement('li'), { textContent: 'Pictures from the original Dog or Not app, used with permission.' }) });
  $('creditList').replaceChildren(...items.map(i => i.li));
}

/* ---------- buttons and keys ---------- */
$('play').onclick = () => { unlockAudio(); play('happy'); menu(); };
$('restart').onclick = () => { if (confirm('Start the campaign over from level 1?')) { endRun(); menu(); } };
$('goSprint').onclick = () => { unlockAudio(); prepare('sprint'); };
$('goCampaign').onclick = () => { unlockAudio(); prepare('campaign'); };
$('start').onclick = () => { goFullScreen(); if(run.deck.slice(0, LOAD_AHEAD).every(p => !cache.has(p.animal.src) || !cache.has(p.thing.src))) prepare(run.mode); else begin(); };
$('readyBack').onclick = $('quit').onclick = $('home').onclick = $('creditsBack').onclick = $('leadersBack').onclick = () => { leaveFullScreen(); menu(); };
$('goLeaders').onclick = () => { boardSecs = save.speed; leaders(); };
$('boardWhere').onclick = e => { if (e.target.dataset.v) { boardWhere = e.target.dataset.v; leaders(); } };
$('boardRange').onclick = e => { if (e.target.dataset.v) { boardRange = e.target.dataset.v; leaders(); } };
$('boardTabs').onclick = e => { if (e.target.dataset.v) { boardTab = e.target.dataset.v; leaders(); } };
$('goCredits').onclick = () => show('credits');
$('earlierYes').onclick = () => answerEarlier(true);
$('earlierNo').onclick = () => answerEarlier(false);
$('t0').onclick = () => answer(0);
$('t1').onclick = () => answer(1);
$('animals').onclick = e => { if (e.target.dataset.v) { save.animals = e.target.dataset.v; persist(); menu(); } };
$('sound').onclick = e => { if (e.target.dataset.v) { save.sound = e.target.dataset.v; persist(); menu(); unlockAudio(); play('happy'); } };
$('mute').onclick = () => { save.sound = save.sound === 'on' ? 'off' : 'on'; persist(); $('mute').textContent = save.sound === 'on' ? '🔊' : '🔇'; };
addEventListener('keydown', e => {
  if (e.repeat || e.target.tagName === 'INPUT') return;
  const choice = { ArrowLeft: 0, ArrowUp: 0, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (choice !== undefined && !$('game').hidden) { e.preventDefault(); answer(choice); }
});

/* ---------- start ---------- */
loadSounds();
sendQueue();
$('play').disabled = true;
fetch('game-pairs.json', { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(data => {
    PAIRS = data;
    buildCredits();
    $('play').disabled = false;
    preload(deal());   // start downloading right away
  })
  .catch(() => { document.querySelector('.sub').textContent = 'The game could not load. Open it through the preview, not by double-clicking the file.'; });
