import { describe, expect, it } from 'vitest';
import { BALL_R, Game, H, PADDLE_Y, W, WAVE_FULL, buildBricks, type Input } from '../src/engine';
import { REEFS } from '../src/reefs';

const idle: Input = { target: null, left: false, right: false, launch: false };
const one = [{ name: 't', rows: ['.....c....'] }];
const stoneOnly = [{ name: 's', rows: ['#.........', '..........', '.........c'] }];

describe('reefs', () => {
  it('every reef is 10 wide with breakable bricks', () => {
    for (const r of REEFS) {
      for (const row of r.rows) expect(row.length, r.name).toBe(10);
      expect(buildBricks(r).some(b => b.kind !== 'stone'), r.name).toBe(true);
    }
  });
});

describe('physics', () => {
  it('the pearl waits on the shell until launched', () => {
    const g = new Game(one, 0, 1);
    g.update(0.1, { ...idle, target: 100 });
    expect(g.balls[0].stuck).toBe(true);
    expect(Math.abs(g.balls[0].x - g.px)).toBeLessThan(0.01);
    g.update(0.016, { ...idle, launch: true });
    expect(g.balls[0].stuck).toBe(false);
    expect(g.balls[0].vy).toBeLessThan(0);
  });
  it('bounces off the side and top walls and stays in the field', () => {
    const g = new Game(stoneOnly, 0, 1);
    g.balls = [{ x: 20, y: 200, vx: -300, vy: -300, stuck: false }];
    for (let i = 0; i < 60; i++) g.update(1 / 60, idle);
    const b = g.balls[0];
    expect(b.vx).toBeGreaterThan(0);
    expect(b.x).toBeGreaterThanOrEqual(BALL_R);
    expect(b.y).toBeGreaterThanOrEqual(BALL_R);
  });
  it('the paddle angle depends on where the pearl lands', () => {
    const g = new Game(stoneOnly, 0, 1);
    g.balls = [{ x: g.px + 25, y: PADDLE_Y - 20, vx: 0, vy: 300, stuck: false }];
    for (let i = 0; i < 10; i++) g.update(1 / 60, idle);
    expect(g.balls[0].vy).toBeLessThan(0);
    expect(g.balls[0].vx).toBeGreaterThan(50);
  });
  it('breaking bricks scores, multi-hit bricks need several hits, stone never breaks', () => {
    const g = new Game([{ name: 't', rows: ['c.g.#.....'] }], 0, 1);
    const [c, gl, st] = g.bricks;
    expect(gl.hp).toBe(2);
    const shoot = (x: number) => { g.balls = [{ x, y: c.y + 60, vx: 0, vy: -300, stuck: false }]; for (let i = 0; i < 20; i++) g.update(1 / 60, idle); };
    shoot(c.x + c.w / 2);
    expect(g.bricks.includes(c)).toBe(false);
    expect(g.score).toBe(10);
    shoot(gl.x + gl.w / 2);
    expect(gl.hp).toBe(1);
    shoot(st.x + st.w / 2); shoot(st.x + st.w / 2);
    expect(g.bricks.includes(st)).toBe(true);
  });
  it('losing every pearl costs a life, and the last life ends the game', () => {
    const g = new Game(one, 0, 1);
    g.balls = [{ x: 10, y: H - 2, vx: 0, vy: 400, stuck: false }];
    g.update(0.2, idle);
    expect(g.lives).toBe(2);
    expect(g.balls[0].stuck).toBe(true);
    g.lives = 1; g.balls = [{ x: 10, y: H - 2, vx: 0, vy: 400, stuck: false }];
    g.update(0.2, idle);
    expect(g.over).toBe(true);
  });
  it('gifts: wide shell, extra pearls, slow tide and an extra life', () => {
    const g = new Game(one, 0, 1);
    g.update(0.016, { ...idle, launch: true });
    g.apply('multi'); expect(g.balls.length).toBe(3);
    g.apply('life'); expect(g.lives).toBe(4);
    const sp = Math.hypot(g.balls[0].vx, g.balls[0].vy);
    g.apply('slow'); expect(Math.hypot(g.balls[0].vx, g.balls[0].vy)).toBeLessThan(sp);
    g.apply('wide'); for (let i = 0; i < 60; i++) g.update(1 / 60, idle);
    expect(g.pw).toBeGreaterThan(90);
  });
  it('clearing every breakable brick clears the reef', () => {
    const g = new Game(one, 0, 1);
    g.bricks = g.bricks.filter(b => b.kind === 'stone');
    g.update(0.016, idle);
    expect(g.cleared).toBe(true);
    g.nextLevel();
    expect(g.level).toBe(1); expect(g.tide).toBe(2);
  });
});

describe('every reef can be cleared', () => {
  for (let i = 0; i < REEFS.length; i++) {
    it(`${REEFS[i].name}: a paddle that follows the pearl clears it`, () => {
      const g = new Game(REEFS, i, 1234 + i);
      g.lives = 99;
      let t = 0, off = 0;
      while (!g.cleared && t < 900) {
        // aim off-centre by a drifting amount so the bounce angle keeps changing
        if (Math.floor(t * 2) !== Math.floor((t - 1 / 60) * 2)) off = (Math.sin(t * 1.7) + Math.sin(t * 0.37)) * 14;
        const low = g.balls.reduce((a, b) => (b.y > a.y ? b : a), g.balls[0]);
        g.update(1 / 60, { target: Math.max(0, Math.min(W, low.x + off)), left: false, right: false, launch: true });
        g.drain();
        t += 1 / 60;
      }
      expect(g.cleared, `${REEFS[i].name} after ${t.toFixed(0)}s, ${g.left} left`).toBe(true);
    });
  }
});

describe('the wave', () => {
  const loose = (g: Game, x: number, y: number) => { g.balls = [{ x, y, vx: 100, vy: 260, stuck: false }]; };
  it('fills one step for each block broken and is ready once', () => {
    const g = new Game(REEFS, 0, 1); g.wave = WAVE_FULL - 1;
    g.update(0.016, { ...idle, launch: true }); let ready = 0;
    for (let i = 0; i < 4000 && g.score < 60; i++) { g.update(1 / 60, { ...idle, target: g.balls[0].x }); ready += g.drain().filter(e => e === 'ready').length; }
    expect(g.wave).toBe(WAVE_FULL); expect(ready).toBe(1);
  });
  it('does nothing until it is full, or while the pearl waits on the shell', () => {
    const g = new Game(one, 0, 1); g.wave = WAVE_FULL; expect(g.surge()).toBe(false);
    loose(g, 100, 300); g.wave = WAVE_FULL - 1; expect(g.surge()).toBe(false); expect(g.balls[0].vy).toBe(260);
  });
  it('saves a pearl below the shell and sends it to the block', () => {
    const g = new Game(one, 0, 1); loose(g, 40, PADDLE_Y + 25); g.px = 300; g.wave = WAVE_FULL;
    expect(g.surge()).toBe(true); expect(g.wave).toBe(0);
    for (let i = 0; i < 200 && !g.cleared; i++) g.update(1 / 60, idle);
    expect(g.cleared).toBe(true); expect(g.lives).toBe(3);
  });
  it('keeps the combo, and splits pearls between blocks', () => {
    const g = new Game([{ name: 't', rows: ['c........c'] }], 0, 1); g.combo = 4; g.wave = WAVE_FULL;
    g.balls = [{ x: 180, y: 400, vx: 0, vy: 260, stuck: false }, { x: 182, y: 400, vx: 0, vy: 260, stuck: false }];
    g.surge(); expect(g.combo).toBe(4); expect(Math.sign(g.balls[0].vx)).toBe(-Math.sign(g.balls[1].vx));
  });
  it('never picks a block behind stone', () => {
    const g = new Game([{ name: 't', rows: ['....c.....', '...###....', '.........c'] }], 0, 1);
    expect(g.reachable({ x: g.bricks[0].x + 16, y: 400, vx: 0, vy: 0, stuck: false })!.col).toBe(9);
  });
  it('the last block of every reef can be reached from somewhere near the shell', () => {
    for (const r of REEFS) for (const b of buildBricks(r).filter(q => q.kind !== 'stone')) {
      const g = new Game([r], 0, 1); g.bricks = g.bricks.filter(q => q.kind === 'stone' || (q.col === b.col && q.row === b.row));
      let ok = false; for (let x = 10; x < W && !ok; x += 10) for (const y of [470, 300, 40]) if (g.reachable({ x, y, vx: 0, vy: 0, stuck: false })) { ok = true; break; }
      expect(ok, `${r.name} ${b.col},${b.row}`).toBe(true);
    }
  });
});
