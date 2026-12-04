import { describe, expect, it } from 'vitest';
import { BALL_R, Game, H, PADDLE_Y, W, buildBricks, type Input } from '../src/engine';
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
