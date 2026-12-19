// The rhythm game: song clock, judging, score, fever, arrow HUD and results.
// It knows nothing about the 3D scene; app.js reacts through the callbacks.
import { BEAT, LANES, buildChart } from './chart.js';

const JUDGMENTS = [
  { name: 'Perfect', window: 0.05, points: 300 },
  { name: 'Great', window: 0.095, points: 200 },
  { name: 'Good', window: 0.14, points: 100 },
];
const HIT_WINDOW = JUDGMENTS[JUDGMENTS.length - 1].window;
const FEVER_STREAK = 16;
const FEVER_SECONDS = 8;
const SCROLL_SECONDS = 1.5; // Time an arrow takes to climb to the hit zone.

const LANE_COLORS = ['#ff4fa3', '#19d3ff', '#35e06f', '#ffd21f'];
const LANE_TURNS = [-Math.PI / 2, Math.PI, 0, Math.PI / 2]; // From an arrow pointing up.
const KEYS = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };

const BEST_KEY = 'dina-passinho-best';
const BOARD_KEY = 'dina-passinho-leaderboard';

// ---------- Saved scores ----------

// Kept in memory too, so private browsing still works for the visit.
const memory = {};
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? memory[key] ?? fallback;
  } catch {
    return memory[key] ?? fallback;
  }
}
function save(key, value) {
  memory[key] = value;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Storage is blocked or full. */ }
}

function recordScore(score) {
  const oldBest = Number(load(BEST_KEY, 0)) || 0;
  const best = Math.max(oldBest, score);
  save(BEST_KEY, best);
  const saved = load(BOARD_KEY, []);
  const board = (Array.isArray(saved) ? saved : []).filter((entry) => Number.isFinite(entry?.score));
  const entry = { score, date: Date.now() };
  if (score > 0) board.push(entry);
  board.sort((a, b) => b.score - a.score);
  board.length = Math.min(board.length, 5);
  save(BOARD_KEY, board);
  return { best, isNewBest: score > oldBest, board, entry };
}

// ---------- Game ----------

export function createGame({ audio, onStart, onMiss, onEnd }) {
  const $ = (id) => document.getElementById(id);
  const overlay = $('start');
  const hud = $('hud');
  const pads = $('pads');
  const statusEl = $('status');
  const scoreEl = $('score');
  const doubleEl = $('double');
  const meterEl = $('fever-meter');
  const judgmentEl = $('judgment');
  const comboEl = $('combo');
  const bannerEl = $('fever-banner');
  const resultsEl = $('results');
  const canvas = $('arrows');
  const ctx = canvas.getContext('2d');

  let state = 'loading'; // loading, ready, playing, paused, results
  let notes = [];
  let firstLive = 0; // Notes before this one are all judged.
  let score, combo, maxCombo, counts, streak, feverUntil;
  const flashes = [0, 0, 0, 0]; // When each lane was last hit, in song time.
  const pressed = [0, 0, 0, 0]; // When each lane was last pressed, in song time.

  // ---------- Song clock ----------

  // audio.currentTime moves in coarse steps on some phones, so follow it with
  // the steady page clock and correct gently.
  let anchorSong = 0;
  let anchorPage = 0;
  function syncClock() {
    const page = performance.now();
    const guess = anchorSong + (page - anchorPage) / 1000;
    const real = audio.currentTime;
    const stalled = audio.paused || audio.readyState < 3;
    anchorSong = stalled || Math.abs(real - guess) > 0.08 ? real : guess + (real - guess) * 0.05;
    anchorPage = page;
    return anchorSong;
  }
  const songTimeAt = (page) => anchorSong + (page - anchorPage) / 1000;

  // ---------- Flow ----------

  function showOverlay(text) {
    overlay.textContent = text;
    overlay.hidden = false;
  }

  function playSong() {
    const attempt = audio.play();
    attempt?.catch((error) => {
      if (state !== 'playing') return;
      console.error(error);
      state = 'paused';
      showOverlay('TAP TO RESUME');
    });
  }

  function start() {
    notes = buildChart().map((note) => ({ ...note, judged: false }));
    firstLive = 0;
    score = combo = maxCombo = streak = 0;
    feverUntil = -1;
    counts = { Perfect: 0, Great: 0, Good: 0, Miss: 0 };
    flashes.fill(-9);
    pressed.fill(-9);
    judgmentEl.textContent = '';
    overlay.hidden = true;
    resultsEl.hidden = true;
    hud.hidden = false;
    document.activeElement?.blur();
    refreshScore();
    refreshFever();
    resize();

    audio.currentTime = 0;
    anchorSong = 0;
    anchorPage = performance.now();
    state = 'playing';
    playSong();
    onStart();
  }

  function resume() {
    overlay.hidden = true;
    state = 'playing';
    playSong();
  }

  function finish() {
    if (state !== 'playing') return;
    state = 'results';
    for (const note of notes) if (!note.judged) judgeMiss(note, true);
    feverUntil = -1;
    refreshFever();
    hud.hidden = true;
    showResults();
    onEnd();
  }

  overlay.addEventListener('click', () => {
    if (state === 'ready') {
      // Misses are judged outside any tap, and iOS may only let a sound play
      // there if its element was first loaded or played during one.
      lostSound.load();
      start();
    } else if (state === 'paused') resume();
  });
  $('again').addEventListener('click', start);
  audio.addEventListener('ended', finish);
  // Phone calls, headphones unplugged, or a hidden tab: wait for the player.
  audio.addEventListener('pause', () => {
    if (state !== 'playing' || audio.ended) return;
    state = 'paused';
    showOverlay('TAP TO RESUME');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') audio.pause();
  });

  // ---------- Fever sting ----------

  const sting = new Audio('assets/fever-time.mp3');
  sting.preload = 'auto';
  // The speaker button mutes the song; keep the sting in step, even mid-play.
  sting.muted = audio.muted;
  audio.addEventListener('volumechange', () => { sting.muted = audio.muted; });

  function playSting() {
    // Stay silent when muted, and never restart one that is still playing.
    if (audio.muted || (!sting.paused && !sting.ended)) return;
    sting.play()?.catch((error) => console.warn('Fever sting did not play:', error));
  }

  // ---------- Fever lost ----------

  // The crowd reacts when a miss cuts Fever Time short.
  const lostSound = new Audio('assets/fever-lost.mp3');
  lostSound.preload = 'auto';
  lostSound.muted = audio.muted;
  audio.addEventListener('volumechange', () => { lostSound.muted = audio.muted; });

  function playLostSound() {
    if (audio.muted || (!lostSound.paused && !lostSound.ended)) return;
    lostSound.play()?.catch((error) => console.warn('Fever lost sound did not play:', error));
  }

  // ---------- Judging ----------

  const inFever = () => feverUntil >= 0;

  function showJudgment(name) {
    judgmentEl.textContent = name;
    judgmentEl.dataset.kind = name;
    judgmentEl.animate(
      [
        { transform: 'scale(1.35)', opacity: 1 },
        { transform: 'scale(1)', opacity: 1, offset: 0.25 },
        { transform: 'scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'scale(0.95)', opacity: 0 },
      ],
      { duration: 650, fill: 'forwards' }
    );
  }

  function refreshScore() {
    scoreEl.textContent = score.toLocaleString('en-US');
    comboEl.textContent = combo > 1 ? `${combo} combo` : '';
  }

  function refreshFever() {
    const on = inFever();
    hud.classList.toggle('fever', on);
    bannerEl.hidden = !on;
    doubleEl.hidden = !on;
    if (!on) meterEl.style.transform = `scaleX(${streak / FEVER_STREAK})`;
  }

  function judgeHit(note, offset, time) {
    const judgment = JUDGMENTS.find(({ window }) => offset <= window);
    note.judged = true;
    flashes[note.lane] = time;
    counts[judgment.name]++;
    score += judgment.points * (inFever() ? 2 : 1);
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    if (!inFever() && ++streak >= FEVER_STREAK) {
      streak = 0;
      feverUntil = time + FEVER_SECONDS;
      playSting();
    }
    refreshFever();
    refreshScore();
    showJudgment(judgment.name);
  }

  function judgeMiss(note, silent = false) {
    // A slow frame can judge a miss that landed after Fever had already run out.
    const lostFever = inFever() && note.time + HIT_WINDOW < feverUntil;
    note.judged = true;
    counts.Miss++;
    combo = streak = 0;
    feverUntil = -1;
    if (silent) return;
    if (lostFever) playLostSound();
    refreshFever();
    refreshScore();
    showJudgment('Miss');
    onMiss();
  }

  function press(lane, page) {
    if (state !== 'playing') return;
    // The event's own timestamp is fairer than "now" when a frame runs long.
    const now = performance.now();
    const time = songTimeAt(page > now - 200 && page <= now ? page : now);
    pressed[lane] = time;
    for (let i = firstLive; i < notes.length; i++) {
      const note = notes[i];
      if (note.time > time + HIT_WINDOW) break;
      if (note.judged || note.lane !== lane) continue;
      const offset = Math.abs(note.time - time);
      if (offset > HIT_WINDOW) continue; // update() is about to call it a Miss.
      judgeHit(note, offset, time);
      return;
    }
  }

  window.addEventListener('keydown', (event) => {
    const lane = KEYS[event.key];
    if (lane === undefined || (state !== 'playing' && state !== 'paused')) return;
    event.preventDefault();
    if (!event.repeat) press(lane, event.timeStamp);
  });
  for (const pad of pads.children) {
    const lane = LANES.indexOf(pad.dataset.lane);
    pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      pad.classList.add('down');
      press(lane, event.timeStamp);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      pad.addEventListener(type, () => pad.classList.remove('down'));
    }
    // Stops double-tap zoom, text selection and the magnifier on iOS.
    pad.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  }

  // ---------- Arrow HUD ----------

  let width = 0;
  let height = 0;
  let laneWidth = 0;
  let hitY = 0;
  let bottomY = 0;
  let arrowSprites = [];
  let receptorSprites = [];

  function arrowSprite(size, ratio, lane, isReceptor) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = Math.ceil(size * ratio);
    const c = sprite.getContext('2d');
    c.scale(sprite.width / 100, sprite.width / 100);
    c.translate(50, 50);
    c.rotate(LANE_TURNS[lane]);
    c.beginPath();
    for (const [x, y] of [[0, -42], [40, 0], [26, 14], [11, 0], [11, 40], [-11, 40], [-11, 0], [-26, 14], [-40, 0]]) c.lineTo(x, y);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 13;
    c.strokeStyle = isReceptor ? 'rgba(246,241,255,0.9)' : '#fff';
    c.stroke();
    c.lineWidth = 5;
    c.strokeStyle = '#0b0716';
    c.stroke();
    c.fillStyle = isReceptor ? '#3a2f57' : LANE_COLORS[lane];
    c.fill();
    return sprite;
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    laneWidth = Math.min((width - 24) / 4, height < 480 ? 62 : 88);
    const size = laneWidth * 0.86;
    hitY = $('topbar').getBoundingClientRect().bottom + 10 + size / 2;
    // Pads only reach across the lanes in portrait.
    const padsTop = pads.getBoundingClientRect().top;
    bottomY = padsTop > 0 && height >= 480 ? padsTop : height;
    arrowSprites = LANES.map((_, lane) => arrowSprite(size, ratio, lane, false));
    receptorSprites = LANES.map((_, lane) => arrowSprite(size, ratio, lane, true));
  }
  window.addEventListener('resize', () => { if (!hud.hidden) resize(); });

  function draw(time) {
    const size = laneWidth * 0.86;
    const left = (width - laneWidth * 4) / 2;
    const speed = (bottomY - hitY) / SCROLL_SECONDS;
    ctx.clearRect(0, 0, width, height);

    const track = ctx.createLinearGradient(0, hitY - size, 0, bottomY);
    track.addColorStop(0, inFever() ? 'rgba(90,35,0,0.5)' : 'rgba(11,7,22,0.55)');
    track.addColorStop(1, 'rgba(11,7,22,0.08)');
    ctx.fillStyle = track;
    ctx.fillRect(left, hitY - size * 0.62, laneWidth * 4, bottomY - hitY + size * 0.62);

    const stamp = (sprite, lane, y, scale = 1) => {
      const s = size * scale;
      ctx.drawImage(sprite, left + laneWidth * (lane + 0.5) - s / 2, y - s / 2, s, s);
    };
    const beatPulse = Math.pow(1 - ((time / BEAT) % 1), 3);
    for (let lane = 0; lane < 4; lane++) {
      const isDown = time - pressed[lane] < 0.09;
      stamp(receptorSprites[lane], lane, hitY, isDown ? 0.88 : 1 + beatPulse * 0.05);
      const glow = 1 - (time - flashes[lane]) / 0.22;
      if (glow > 0) {
        ctx.globalAlpha = glow;
        stamp(arrowSprites[lane], lane, hitY, 1.45 - glow * 0.3);
        ctx.globalAlpha = 1;
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, bottomY);
    ctx.clip();
    for (let i = firstLive; i < notes.length; i++) {
      const note = notes[i];
      const y = hitY + (note.time - time) * speed;
      if (y > bottomY + size) break;
      if (!note.judged) stamp(arrowSprites[note.lane], note.lane, y);
    }
    ctx.restore();
  }

  // ---------- Results ----------

  function showResults() {
    const { best, isNewBest, board, entry } = recordScore(score);
    const format = (value) => value.toLocaleString('en-US');
    $('final-score').textContent = format(score);
    $('new-best').hidden = !isNewBest;
    $('max-combo').textContent = maxCombo;
    $('best-score').textContent = format(best);
    for (const name of Object.keys(counts)) $(`count-${name.toLowerCase()}`).textContent = counts[name];
    $('board').replaceChildren(...board.map((row) => {
      const item = document.createElement('li');
      const points = document.createElement('span');
      const date = document.createElement('span');
      points.textContent = format(row.score);
      date.textContent = new Date(row.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      item.append(points, date);
      if (row === entry) item.className = 'mine';
      return item;
    }));
    $('board-empty').hidden = board.length > 0;
    resultsEl.hidden = false;
    resultsEl.scrollTop = 0;
    $('results-title').focus({ preventScroll: true });
  }

  return {
    // The dancer is on the court: let the player in.
    ready() {
      state = 'ready';
      statusEl.textContent = '';
      showOverlay('TAP TO START');
    },
    // Call once per frame. `time` is the song position, or null outside a run.
    update() {
      if (state !== 'playing' && state !== 'paused') return { active: false, paused: false, time: null, fever: false };
      const time = syncClock();
      if (state === 'playing') {
        while (firstLive < notes.length && (notes[firstLive].judged || notes[firstLive].time < time - HIT_WINDOW)) {
          if (!notes[firstLive].judged) judgeMiss(notes[firstLive]);
          firstLive++;
        }
        if (inFever()) {
          if (time >= feverUntil) {
            feverUntil = -1;
            refreshFever();
          } else {
            meterEl.style.transform = `scaleX(${(feverUntil - time) / FEVER_SECONDS})`;
          }
        }
      }
      draw(time);
      return { active: true, paused: state === 'paused', time, fever: inFever() };
    },
  };
}
