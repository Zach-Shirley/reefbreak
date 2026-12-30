import './style.css';
import { Game, W, WAVE_FULL } from './engine';
import { REEFS } from './reefs';
import { Renderer } from './render';
import { getPrefs, setMusic, setSfx, sfx, unlock } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const store = {
  get best() { return Number(localStorage.getItem('reefbreak.best') || 0); },
  set best(v: number) { localStorage.setItem('reefbreak.best', String(v)); },
  get reached() { return Number(localStorage.getItem('reefbreak.reached') || 0); },
  set reached(v: number) { localStorage.setItem('reefbreak.reached', String(v)); },
};

const canvas = $<HTMLCanvasElement>('scene');
const view = new Renderer(canvas);
let game = new Game(REEFS, 0, 1);
let running = false, paused = false, over = false;
let startLevel = 0, startedBest = 0, clearTimer = 0;

function resize() { view.resize(window.innerWidth, window.innerHeight, 54); }
window.addEventListener('resize', resize);
resize();

function start(level: number) {
  startLevel = level;
  game = new Game(REEFS, level, (Math.random() * 1e9) | 0);
  running = true; paused = false; over = false; clearTimer = 0;
  startedBest = store.best;
  hideAll();
  $('hud').hidden = false;
  banner(`Reef ${level + 1}: ${game.reef.name}`);
  hud();
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

let lastLives = -1;
function hud() {
  $('score').textContent = String(game.score);
  if (game.lives !== lastLives) {
    $('lives').innerHTML = Array.from({ length: Math.max(3, game.lives) }, (_, i) => `<i class="pearl ${i < game.lives ? '' : 'out'}"></i>`).join('');
    lastLives = game.lives;
  }
  const n = (game.level % REEFS.length) + 1;
  const narrow = window.innerWidth < 600;
  $('reef-name').textContent = game.tide > 1 ? `Tide ${game.tide} · Reef ${n}` : narrow ? `Reef ${n}` : `Reef ${n}: ${game.reef.name}`;
  $('best').textContent = `Best ${Math.max(store.best, game.score)}`;
}

// tips while you play, each until you've done it once
const coarse = window.matchMedia('(pointer: coarse)').matches;
const learned = new Set((localStorage.getItem('reefbreak.learned') || '').split(','));
function learn(what: string) { if (!learned.has(what)) { learned.add(what); localStorage.setItem('reefbreak.learned', [...learned].filter(Boolean).join()); } }
let waveSince = 0;   // when this wave became ready: its tip goes away after five seconds, so it never sits over the pearl for long
function hint() {
  if (game.wave < WAVE_FULL) waveSince = 0; else if (!waveSince) waveSince = performance.now();
  let text = '';
  if (running && !paused && clearTimer <= 0) {
    if (!learned.has('launch') && game.balls[0]?.stuck) text = coarse ? 'Drag to move the shell. Tap to launch the pearl' : 'Move with the mouse or ← →. Click or press Space to launch';
    else if (!learned.has('wave') && waveSince && performance.now() - waveSince < 5000 && !game.balls[0]?.stuck) text = `${coarse ? 'Tap' : 'Click or press Space'} to send a wave: it sweeps the pearl to a block`;
  }
  if ($('hint').textContent !== text) $('hint').textContent = text;
  $('hint').hidden = !text;
}

function gameOver() {
  over = true; running = false;
  const isBest = game.score > startedBest && game.score > 0;
  store.best = Math.max(store.best, game.score);
  $('end-title').textContent = isBest ? 'New best!' : 'Out of pearls';
  const n = (game.level % REEFS.length) + 1;
  $('end-text').innerHTML = `Score <b>${game.score}</b> · reached ${game.tide > 1 ? `tide ${game.tide}, ` : ''}reef ${n} (${game.reef.name})<br>Best ${store.best}`;
  setTimeout(() => show('end'), 900);
}

// ---------- overlays ----------
const OVERLAYS = ['menu', 'reefs', 'how', 'paused', 'end'];
const anyOpen = () => OVERLAYS.some(o => !$(o).hidden);
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end' || id === 'paused') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  ($(id).querySelector('.panel') as HTMLElement).scrollTop = 0;
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }

function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  running = false; paused = false;
  $('hud').hidden = true;
  $('records').textContent = store.best ? `Best ${store.best} · reached reef ${Math.min(REEFS.length, store.reached + 1)}` : '';
  syncToggles();
  show('menu');
}
function openReefs() {
  running = false; $('hud').hidden = true;
  const grid = $('level-grid'); grid.innerHTML = '';
  const reached = store.reached;
  REEFS.forEach((r, i) => {
    const b = document.createElement('button');
    b.className = 'level'; b.type = 'button';
    b.disabled = i > reached;
    b.innerHTML = `<b>${i + 1}</b><span>${r.name}</span>${b.disabled ? '<span class="lock">🔒 Reach it first</span>' : '<em>Start here</em>'}`;
    if (b.disabled) b.setAttribute('aria-label', `${r.name}, locked`);
    b.addEventListener('click', () => { unlock(); sfx('click'); start(i); });
    grid.appendChild(b);
  });
  show('reefs');
}
function pause(on: boolean) {
  if (over || (!running && on)) return;
  paused = on;
  if (on) show('paused'); else { hideAll(); last = performance.now(); }
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play', () => start(0));
click('reefs-btn', openReefs);
click('reefs-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', () => { localStorage.setItem('reefbreak.seenHow', '1'); openMenu(); });
click('resume', () => pause(false));
click('restart', () => start(game.level % REEFS.length));
click('quit', openMenu);
click('pause', () => pause(true));
click('end-primary', () => start(startLevel));
click('end-secondary', openMenu);
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// ---------- input ----------
const held = { left: false, right: false };
let launch = false;
let target: number | null = null;
window.addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'p') {
    if (!$('how').hidden) { localStorage.setItem('reefbreak.seenHow', '1'); return openMenu(); }
    if (!$('reefs').hidden) return openMenu();
    if (running || paused) pause(!paused);
    return;
  }
  if (anyOpen()) {
    if (k === 'enter' && document.activeElement === document.body) {
      if (!$('end').hidden) { e.preventDefault(); $('end-primary').click(); }
      else if (!$('paused').hidden) { e.preventDefault(); pause(false); }
    }
    return;
  }
  if (k === 'arrowleft' || k === 'a') { held.left = true; target = null; e.preventDefault(); }
  else if (k === 'arrowright' || k === 'd') { held.right = true; target = null; e.preventDefault(); }
  else if (k === ' ' || k === 'arrowup' || k === 'w') { launch = true; e.preventDefault(); }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') held.left = false;
  if (k === 'arrowright' || k === 'd') held.right = false;
});
window.addEventListener('blur', () => { held.left = held.right = false; if (running && !paused) pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running && !paused) pause(true); });

// Pointer: the shell follows your finger or mouse; a tap or click launches.
// Mouse: the shell sits under the cursor. Touch: drag anywhere and the shell moves with your thumb.
let drag: { id: number; x: number; px: number; moved: number } | null = null;
canvas.addEventListener('pointermove', e => {
  if (!running || paused) return;
  if (e.pointerType === 'mouse') target = Math.max(0, Math.min(W, view.toField(e.clientX)));
  else if (drag && e.pointerId === drag.id) { drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x)); target = Math.max(0, Math.min(W, drag.px + (e.clientX - drag.x) / view.scale)); }
});
canvas.addEventListener('pointerdown', e => {
  unlock();
  if (!running || paused) return;
  if (e.pointerType === 'mouse') { target = Math.max(0, Math.min(W, view.toField(e.clientX))); launch = true; }
  else drag = { id: e.pointerId, x: e.clientX, px: game.px, moved: 0 };
});
// on touch, only a tap (not a drag) launches, so steering never fires the pearl by accident
const endDrag = (e: PointerEvent) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (e.type === 'pointerup' && drag.moved < 12 && running && !paused) launch = true;
  drag = null;
};
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  const t = now / 1000;
  if (running && !paused && !over) {
    if (clearTimer > 0) {
      clearTimer -= dt;
      if (clearTimer <= 0) {
        game.nextLevel();
        store.reached = Math.max(store.reached, Math.min(REEFS.length - 1, game.level));
        const n = (game.level % REEFS.length) + 1;
        banner(game.level % REEFS.length === 0 ? `The tide rises! Tide ${game.tide}` : `Reef ${n}: ${game.reef.name}`);
      }
    } else {
      const stuck = game.balls.some(b => b.stuck);
      game.update(dt, { target, left: held.left, right: held.right, launch });
      if (launch && !stuck && game.surge()) learn('wave');
      launch = false;
      for (const ev of game.drain()) {
        if (ev === 'launch') learn('launch');
        if (ev === 'wave') { sfx('wave'); view.waveT = 0; }
        else if (ev === 'ready') sfx('ready');
        else if (ev === 'break') sfx('break', game.combo);
        else if (ev === 'lost') { sfx('lost'); view.shake = 0.35; if (!game.over) banner(`${game.lives} pearl${game.lives === 1 ? '' : 's'} left`); }
        else if (ev === 'gameover') { sfx('gameover'); gameOver(); }
        else if (ev === 'clear') {
          sfx('clear');
          const bonus = game.lives * 100;
          game.score += bonus;
          banner(`Reef cleared! +${bonus}`);
          clearTimer = 1.8;
        } else if (ev === 'catch' || ev === 'life' || ev === 'paddle' || ev === 'wall' || ev === 'hit' || ev === 'stone' || ev === 'power' || ev === 'launch') sfx(ev);
      }
      if (game.score > store.best) store.best = game.score;
    }
    hud();
  }
  hint();
  // bursts for bricks that just disappeared
  if (prevKey !== game || prevLevel !== game.level) { prevKey = game; prevLevel = game.level; prevBricks = game.bricks.slice(); }
  for (const b of prevBricks) if (!game.bricks.includes(b)) view.brickBurst(b);
  prevBricks = game.bricks.slice();
  view.draw(game, t, dt);
  requestAnimationFrame(frame);
}
let prevBricks = game.bricks.slice();
let prevKey: Game = game, prevLevel = 0;
requestAnimationFrame(frame);
openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__reef = {
  get game() { return game; },
  get running() { return running; },
  start,
};
