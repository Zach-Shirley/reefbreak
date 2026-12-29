// Reefbreak rules and physics, kept apart from drawing so they can be tested.
export const W = 360, H = 540;
export const COLS = 10, BW = 32, BH = 15, GAP = 2, LEFT = (W - (COLS * (BW + GAP) - GAP)) / 2, TOP = 64;
export const PADDLE_Y = 494, PADDLE_H = 12, PADDLE_W = 64, WIDE_W = 100, BALL_R = 6;
/** blocks to break before a wave is ready */
export const WAVE_FULL = 10;

export type BrickKind = 'coral' | 'glass' | 'shell' | 'stone' | 'oyster';
export interface Brick { x: number; y: number; w: number; h: number; kind: BrickKind; hp: number; max: number; col: number; row: number; flash: number; }
export interface Ball { x: number; y: number; vx: number; vy: number; stuck: boolean; }
export type PowerKind = 'wide' | 'multi' | 'slow' | 'life';
export interface Power { x: number; y: number; kind: PowerKind; }
export interface Reef { name: string; rows: string[]; }
export type Event = 'wall' | 'paddle' | 'hit' | 'break' | 'stone' | 'power' | 'catch' | 'lost' | 'life' | 'clear' | 'gameover' | 'launch' | 'ready' | 'wave';
export interface Input { target: number | null; left: boolean; right: boolean; launch: boolean; }

const KIND: Record<string, { kind: BrickKind; hp: number }> = {
  c: { kind: 'coral', hp: 1 }, g: { kind: 'glass', hp: 2 }, s: { kind: 'shell', hp: 3 }, '#': { kind: 'stone', hp: Infinity }, o: { kind: 'oyster', hp: 1 },
};
const POINTS: Record<BrickKind, number> = { coral: 10, glass: 20, shell: 30, stone: 0, oyster: 25 };

export function buildBricks(r: Reef): Brick[] {
  const out: Brick[] = [];
  r.rows.forEach((row, ri) => [...row].forEach((ch, ci) => {
    const k = KIND[ch]; if (!k) return;
    out.push({ x: LEFT + ci * (BW + GAP), y: TOP + ri * (BH + GAP), w: BW, h: BH, kind: k.kind, hp: k.hp, max: k.hp, col: ci, row: ri, flash: 0 });
  }));
  return out;
}

export class Game {
  bricks: Brick[] = [];
  balls: Ball[] = [];
  powers: Power[] = [];
  px = W / 2;
  pw = PADDLE_W;
  wideLeft = 0;
  slowLeft = 0;
  lives = 3;
  score = 0;
  combo = 0;
  level = 0;   // index into reefs, counting past the end for later tides
  speed = 290;
  wave = WAVE_FULL / 2;   // how full the wave is
  waves = 0;
  over = false;
  cleared = false;
  events: Event[] = [];
  private rnd: () => number;

  constructor(public reefs: Reef[], startLevel = 0, seed = Date.now()) {
    let s = seed >>> 0 || 1;
    this.rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    this.loadLevel(startLevel);
  }

  get tide() { return Math.floor(this.level / this.reefs.length) + 1; }
  get reef() { return this.reefs[this.level % this.reefs.length]; }
  get baseSpeed() { return 290 * (1 + (this.tide - 1) * 0.15); }
  get maxSpeed() { return 470 * (1 + (this.tide - 1) * 0.1); }
  get left() { return this.bricks.filter(b => b.kind !== 'stone').length; }

  loadLevel(i: number) {
    this.level = i;
    this.bricks = buildBricks(this.reef);
    this.powers = [];
    this.wideLeft = 0; this.slowLeft = 0; this.pw = PADDLE_W;
    this.cleared = false;
    this.speed = this.baseSpeed;
    this.serve();
  }
  serve() { this.balls = [{ x: this.px, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, stuck: true }]; this.combo = 0; }
  nextLevel() { this.loadLevel(this.level + 1); }

  private launch(b: Ball) {
    b.stuck = false;
    const ang = (this.rnd() * 0.6 - 0.3);
    b.vx = Math.sin(ang) * this.curSpeed; b.vy = -Math.cos(ang) * this.curSpeed;
    this.events.push('launch');
  }
  /** Send the wave: every loose pearl is swept toward a block it can reach, even one that was about to be lost. */
  surge() {
    const loose = this.balls.filter(b => !b.stuck);
    if (this.over || this.cleared || this.wave < WAVE_FULL || !loose.length) return false;
    this.wave = 0; this.waves++;
    const taken = new Set<Brick>();
    for (const b of loose) {
      b.y = Math.min(b.y, PADDLE_Y - BALL_R - 1);
      const to = this.reachable(b, taken);
      const dx = to ? to.x + to.w / 2 - b.x : 0, dy = to ? to.y + to.h / 2 - b.y : -1, m = Math.hypot(dx, dy) || 1;
      if (to) taken.add(to);
      b.vx = (dx / m) * this.curSpeed; b.vy = (dy / m) * this.curSpeed;
    }
    this.events.push('wave');
    return true;
  }
  /** the nearest block with nothing in the way; blocks another pearl is going for come last */
  reachable(b: Ball, taken = new Set<Brick>()): Brick | null {
    let best: Brick | null = null, bd = Infinity;
    for (const br of this.bricks) {
      if (br.kind === 'stone') continue;
      const tx = br.x + br.w / 2, ty = br.y + br.h / 2, d = Math.hypot(tx - b.x, ty - b.y);
      if (Math.abs(ty - b.y) < d * 0.3 || d + (taken.has(br) ? 1000 : 0) >= bd) continue;
      if (this.clearTo(b, br, tx, ty, d)) { best = br; bd = d + (taken.has(br) ? 1000 : 0); }
    }
    return best;
  }
  private clearTo(b: Ball, br: Brick, tx: number, ty: number, d: number) {
    const near = this.bricks.filter(o => o !== br && o.x < Math.max(b.x, tx) + BALL_R && o.x + o.w > Math.min(b.x, tx) - BALL_R && o.y < Math.max(b.y, ty) + BALL_R && o.y + o.h > Math.min(b.y, ty) - BALL_R);
    const hits = (o: Brick, x: number, y: number) => Math.hypot(x - Math.max(o.x, Math.min(x, o.x + o.w)), y - Math.max(o.y, Math.min(y, o.y + o.h))) < BALL_R;
    for (let s = 0; s < d; s += 4) {
      const x = b.x + ((tx - b.x) * s) / d, y = b.y + ((ty - b.y) * s) / d;
      if (hits(br, x, y)) return true;
      if (near.some(o => hits(o, x, y))) return false;
    }
    return true;
  }
  get curSpeed() { return this.slowLeft > 0 ? this.speed * 0.7 : this.speed; }

  update(dt: number, inp: Input) {
    if (this.over || this.cleared) return;
    // paddle
    if (inp.target !== null) this.px += (inp.target - this.px) * Math.min(1, dt * 25);
    if (inp.left) this.px -= 420 * dt;
    if (inp.right) this.px += 420 * dt;
    const want = this.wideLeft > 0 ? WIDE_W : PADDLE_W;
    this.pw += (want - this.pw) * Math.min(1, dt * 10);
    this.px = Math.max(this.pw / 2, Math.min(W - this.pw / 2, this.px));
    if (this.wideLeft > 0) this.wideLeft -= dt;
    if (this.slowLeft > 0) { this.slowLeft -= dt; if (this.slowLeft <= 0) this.rescale(); }
    for (const br of this.bricks) if (br.flash > 0) br.flash -= dt;

    for (const b of this.balls) {
      if (b.stuck) { b.x = this.px; b.y = PADDLE_Y - BALL_R - 1; if (inp.launch) this.launch(b); continue; }
      const dist = Math.hypot(b.vx, b.vy) * dt;
      const steps = Math.max(1, Math.ceil(dist / (BALL_R * 0.5)));
      for (let i = 0; i < steps; i++) if (!this.move(b, dt / steps)) break;
    }
    const before = this.balls.length;
    this.balls = this.balls.filter(b => b.y < H + 20);
    if (this.balls.length < before && this.balls.length === 0) {
      this.lives--; this.events.push('lost');
      if (this.lives <= 0) { this.over = true; this.events.push('gameover'); return; }
      this.wideLeft = 0; this.slowLeft = 0; this.powers = [];
      this.serve();
    }
    // power-ups fall
    for (const p of this.powers) p.y += 120 * dt;
    this.powers = this.powers.filter(p => {
      if (p.y + 8 >= PADDLE_Y && p.y - 8 <= PADDLE_Y + PADDLE_H && Math.abs(p.x - this.px) <= this.pw / 2 + 8) { this.apply(p.kind); return false; }
      return p.y < H + 20;
    });
    if (this.left === 0) { this.cleared = true; this.events.push('clear'); }
  }

  private rescale() {
    for (const b of this.balls) {
      if (b.stuck) continue;
      const m = Math.hypot(b.vx, b.vy) || 1; b.vx = (b.vx / m) * this.curSpeed; b.vy = (b.vy / m) * this.curSpeed;
    }
  }

  apply(k: PowerKind) {
    this.events.push('catch');
    if (k === 'wide') this.wideLeft = 15;
    else if (k === 'slow') { this.slowLeft = 10; this.rescale(); }
    else if (k === 'life') { this.lives = Math.min(6, this.lives + 1); this.events.push('life'); }
    else if (k === 'multi') {
      const src = this.balls.find(b => !b.stuck) ?? this.balls[0];
      if (!src) return;
      if (src.stuck) this.launch(src);
      const add: Ball[] = [];
      for (const a of [-0.45, 0.45]) {
        const ang = Math.atan2(src.vx, -src.vy) + a;
        add.push({ x: src.x, y: src.y, vx: Math.sin(ang) * this.curSpeed, vy: -Math.abs(Math.cos(ang)) * this.curSpeed, stuck: false });
      }
      this.balls.push(...add);
    }
  }

  /** Move one ball a small step. Returns false if the ball left play. */
  private move(b: Ball, dt: number) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); this.events.push('wall'); }
    if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx); this.events.push('wall'); }
    if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy); this.events.push('wall'); }
    if (b.y > H + 20) return false;
    // paddle: the shell bounces the pearl at an angle set by where it lands
    const top = PADDLE_Y;
    if (b.vy > 0 && b.y + BALL_R >= top && b.y - BALL_R <= top + PADDLE_H && Math.abs(b.x - this.px) <= this.pw / 2 + BALL_R) {
      const rel = Math.max(-1, Math.min(1, (b.x - this.px) / (this.pw / 2)));
      const ang = rel * (Math.PI / 3);
      const sp = this.curSpeed;
      b.vx = Math.sin(ang) * sp; b.vy = -Math.cos(ang) * sp;
      b.y = top - BALL_R;
      this.combo = 0;
      this.events.push('paddle');
      return true;
    }
    // bricks: handle at most one per step
    for (const br of this.bricks) {
      const cx = Math.max(br.x, Math.min(b.x, br.x + br.w)), cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
      const dx = b.x - cx, dy = b.y - cy;
      if (dx * dx + dy * dy > BALL_R * BALL_R) continue;
      // reflect on the axis of least overlap
      const ox = Math.min(b.x + BALL_R - br.x, br.x + br.w - (b.x - BALL_R));
      const oy = Math.min(b.y + BALL_R - br.y, br.y + br.h - (b.y - BALL_R));
      if (ox < oy) { b.vx = b.x < br.x + br.w / 2 ? -Math.abs(b.vx) : Math.abs(b.vx); b.x += b.vx > 0 ? ox : -ox; }
      else { b.vy = b.y < br.y + br.h / 2 ? -Math.abs(b.vy) : Math.abs(b.vy); b.y += b.vy > 0 ? oy : -oy; }
      this.hitBrick(br);
      break;
    }
    // never let the pearl travel almost sideways forever
    const sp = Math.hypot(b.vx, b.vy);
    if (Math.abs(b.vy) < sp * 0.28) { b.vy = Math.sign(b.vy || 1) * sp * 0.28; b.vx = Math.sign(b.vx || 1) * Math.sqrt(sp * sp - b.vy * b.vy); }
    return true;
  }

  private hitBrick(br: Brick) {
    br.flash = 0.15;
    if (br.kind === 'stone') { this.events.push('stone'); return; }
    br.hp--;
    if (br.hp > 0) { this.events.push('hit'); return; }
    this.bricks = this.bricks.filter(x => x !== br);
    this.combo++;
    if (this.wave < WAVE_FULL && ++this.wave === WAVE_FULL) this.events.push('ready');
    this.score += POINTS[br.kind] * Math.min(8, this.combo);
    this.events.push('break');
    this.speed = Math.min(this.maxSpeed, this.speed + 2.5);
    this.rescale();
    const chance = br.kind === 'oyster' ? 1 : 0.1;
    if (this.rnd() < chance) {
      const r = this.rnd();
      const kind: PowerKind = r < 0.32 ? 'wide' : r < 0.62 ? 'multi' : r < 0.9 ? 'slow' : 'life';
      this.powers.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, kind });
      this.events.push('power');
    }
  }

  drain() { const e = this.events; this.events = []; return e; }
}
