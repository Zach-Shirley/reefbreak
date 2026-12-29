// Draws the sunlit reef, coral blocks, the clam-shell paddle and the pearl.
import { BALL_R, H, PADDLE_H, PADDLE_Y, W, WAVE_FULL, type Brick, type Game, type PowerKind } from './engine';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number; }
interface Bubble { x: number; y: number; r: number; v: number; }

const CORAL = ['#ff7a8a', '#ff9a6a', '#ff6fae', '#ffb26b'];

export class Renderer {
  ctx: CanvasRenderingContext2D;
  w = 0; h = 0; dpr = 1;
  scale = 1; ox = 0; oy = 0;
  parts: Particle[] = [];
  bubbles: Bubble[] = [];
  trail: { x: number; y: number }[][] = [];
  shake = 0;
  waveT = 9;      // seconds since the last wave was sent

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 26; i++) this.bubbles.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 3, v: 10 + Math.random() * 25 });
  }

  resize(w: number, h: number, top: number) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    this.scale = Math.min((w - 12) / W, (h - top - 10) / H);
    this.ox = (w - W * this.scale) / 2;
    this.oy = top + (h - top - H * this.scale) / 2;
  }
  /** Screen x in CSS pixels to field x. */
  toField(x: number) { return (x - this.ox) / this.scale; }

  burst(x: number, y: number, color: string, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 140;
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0, max: 0.4 + Math.random() * 0.5, c: color, r: 1.5 + Math.random() * 2.5 });
    }
  }
  brickBurst(b: Brick) { this.burst(b.x + b.w / 2, b.y + b.h / 2, b.kind === 'glass' ? '#9ff3e8' : b.kind === 'shell' ? '#fff1d6' : b.kind === 'oyster' ? '#d8b4ff' : CORAL[(b.col + b.row) % 4], 14); }

  draw(g: Game, t: number, dt: number) {
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // deep water around the field
    const bg = c.createLinearGradient(0, 0, 0, this.h);
    bg.addColorStop(0, '#0b5d7a'); bg.addColorStop(1, '#06243f');
    c.fillStyle = bg; c.fillRect(0, 0, this.w, this.h);
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake -= dt; sx = (Math.random() - 0.5) * 10 * this.shake; sy = (Math.random() - 0.5) * 10 * this.shake; }
    c.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, this.dpr * (this.ox + sx), this.dpr * (this.oy + sy));
    // field water
    c.save();
    c.beginPath(); c.roundRect(0, 0, W, H, 14); c.clip();
    const wg = c.createLinearGradient(0, 0, 0, H);
    wg.addColorStop(0, '#5fe0e6'); wg.addColorStop(0.35, '#1fa9c9'); wg.addColorStop(1, '#0a4f86');
    c.fillStyle = wg; c.fillRect(0, 0, W, H);
    // light rays
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = ((i * 83 + t * 12) % (W + 160)) - 80;
      const rg = c.createLinearGradient(x, 0, x + 60, H * 0.8);
      rg.addColorStop(0, 'rgba(255,255,220,0.13)'); rg.addColorStop(1, 'rgba(255,255,220,0)');
      c.fillStyle = rg; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 30, 0); c.lineTo(x + 110, H * 0.8); c.lineTo(x + 60, H * 0.8); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    // sand and seaweed
    const sand = c.createLinearGradient(0, H - 26, 0, H);
    sand.addColorStop(0, '#e9cf8f'); sand.addColorStop(1, '#c9a35f');
    c.fillStyle = sand; c.beginPath(); c.moveTo(0, H - 18);
    for (let x = 0; x <= W; x += 20) c.lineTo(x, H - 18 - Math.sin(x * 0.05) * 5);
    c.lineTo(W, H); c.lineTo(0, H); c.fill();
    for (const [x0, hgt, col] of [[14, 120, '#1f8a5a'], [30, 80, '#27a06a'], [W - 18, 130, '#1f8a5a'], [W - 36, 70, '#2bb377']] as [number, number, string][]) {
      c.strokeStyle = col; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x0, H - 14);
      for (let k = 1; k <= 8; k++) c.lineTo(x0 + Math.sin(t * 1.4 + k * 0.7 + x0) * k * 1.4, H - 14 - (hgt * k) / 8);
      c.stroke();
    }
    // bubbles
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1;
    for (const b of this.bubbles) {
      b.y -= b.v * dt; b.x += Math.sin(t * 2 + b.r * 9) * 0.2;
      if (b.y < -5) { b.y = H + 5; b.x = Math.random() * W; }
      c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.stroke();
    }
    for (const b of g.bricks) this.brick(b, t);
    for (const p of g.powers) this.power(p.x, p.y, p.kind, t);
    this.waveT += dt;
    if (this.waveT < 0.7) this.waveFront(this.waveT / 0.7, t);
    this.paddle(g);
    this.meter(g, t);
    // pearls and their trails
    while (this.trail.length < g.balls.length) this.trail.push([]);
    this.trail.length = g.balls.length;
    g.balls.forEach((b, i) => {
      const tr = this.trail[i]; tr.push({ x: b.x, y: b.y }); if (tr.length > 8 || b.stuck) tr.shift();
      tr.forEach((p, k) => { c.fillStyle = `rgba(255,255,255,${(k / tr.length) * 0.25})`; c.beginPath(); c.arc(p.x, p.y, BALL_R * (k / tr.length), 0, 7); c.fill(); });
      const pg = c.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, BALL_R);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.6, '#f3ecff'); pg.addColorStop(1, '#c9b8e8');
      c.fillStyle = pg; c.beginPath(); c.arc(b.x, b.y, BALL_R, 0, 7); c.fill();
      if (b.stuck) {
        c.strokeStyle = 'rgba(255,255,255,0.5)'; c.setLineDash([3, 4]); c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(b.x, b.y - 10); c.lineTo(b.x, b.y - 46 - Math.sin(t * 5) * 4); c.stroke(); c.setLineDash([]);
      }
    });
    for (const p of this.parts) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt;
      c.globalAlpha = Math.max(0, 1 - p.life / p.max); c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    this.parts = this.parts.filter(p => p.life < p.max);
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(0, 0, W, H, 14); c.stroke();
  }

  private brick(b: Brick, t: number) {
    const c = this.ctx;
    const r = 5;
    c.save();
    if (b.flash > 0) c.filter = 'brightness(1.6)';
    if (b.kind === 'coral') {
      const col = CORAL[(b.col + b.row) % 4];
      c.fillStyle = col; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(b.x + 6 + i * 7, b.y + 5 + (i % 2) * 5, 1.6, 0, 7); c.fill(); }
    } else if (b.kind === 'glass') {
      const gg = c.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      gg.addColorStop(0, 'rgba(170,255,240,0.95)'); gg.addColorStop(1, 'rgba(60,190,200,0.85)');
      c.fillStyle = gg; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(b.x + 4, b.y + 3, 10, 2);
    } else if (b.kind === 'shell') {
      c.fillStyle = '#f6e3c4'; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.fill();
      c.strokeStyle = '#d7b98a'; c.lineWidth = 1;
      for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(b.x + b.w / 2, b.y + b.h); c.lineTo(b.x + (b.w * i) / 5, b.y + 2); c.stroke(); }
    } else if (b.kind === 'stone') {
      c.fillStyle = '#5c6b7a'; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.fill();
      c.fillStyle = '#738394'; c.beginPath(); c.roundRect(b.x + 2, b.y + 2, b.w - 4, b.h / 2 - 1, 3); c.fill();
      c.fillStyle = '#3f4b57'; c.beginPath(); c.arc(b.x + 9, b.y + 10, 1.6, 0, 7); c.fill(); c.beginPath(); c.arc(b.x + 22, b.y + 9, 1.3, 0, 7); c.fill();
    } else {
      c.fillStyle = '#9b6fd6'; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, r); c.fill();
      c.fillStyle = '#c9a8ff'; c.beginPath(); c.ellipse(b.x + b.w / 2, b.y + b.h / 2, 9, 5, 0, 0, 7); c.fill();
      const tw = 0.6 + 0.4 * Math.sin(t * 4 + b.col);
      c.fillStyle = `rgba(255,255,255,${tw})`; c.beginPath(); c.arc(b.x + b.w / 2, b.y + b.h / 2, 3, 0, 7); c.fill();
    }
    // cracks show remaining hits
    if (b.max > 1 && b.max < Infinity && b.hp < b.max) {
      c.strokeStyle = 'rgba(40,40,60,0.55)'; c.lineWidth = 1;
      const n = b.max - b.hp;
      for (let i = 0; i < n; i++) { const x = b.x + 8 + i * 12; c.beginPath(); c.moveTo(x, b.y + 2); c.lineTo(x + 4, b.y + 7); c.lineTo(x + 1, b.y + 13); c.stroke(); }
    }
    c.restore();
  }

  /** a crest of foam sweeping up the reef */
  private waveFront(k: number, t: number) {
    const c = this.ctx, y = H - (H + 60) * k, line = (d: number) => { c.beginPath(); for (let x = -10; x <= W + 10; x += 12) c.lineTo(x, y + d + Math.sin(x * 0.045 + t * 9) * 9); };
    c.save(); c.globalAlpha = Math.min(1, (1 - k) * 2.5);
    const wg = c.createLinearGradient(0, y - 10, 0, y + 110); wg.addColorStop(0, 'rgba(255,255,255,0.6)'); wg.addColorStop(1, 'rgba(180,255,250,0)');
    c.fillStyle = wg; line(0); c.lineTo(W + 10, y + 120); c.lineTo(-10, y + 120); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 5; line(0); c.stroke();
    c.restore();
  }
  /** the wave filling up, under the shell; it glows when ready */
  private meter(g: Game, t: number) {
    const c = this.ctx, w = 58, x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, g.px)) - w / 2, y = PADDLE_Y + 23, k = g.wave / WAVE_FULL, full = k >= 1;
    c.save();
    if (full) { c.shadowColor = '#ffffff'; c.shadowBlur = 8 + Math.sin(t * 7) * 5; }
    c.fillStyle = 'rgba(4,40,70,0.75)'; c.beginPath(); c.roundRect(x, y, w, 9, 4.5); c.fill(); c.shadowBlur = 0;
    if (k > 0) { c.fillStyle = full ? '#ffffff' : '#7ff0ff'; c.beginPath(); c.roundRect(x + 1.5, y + 1.5, Math.max(6, (w - 3) * k), 6, 3); c.fill(); }
    if (full) { c.strokeStyle = '#0a6f9c'; c.lineWidth = 1.8; c.beginPath(); for (let i = 0; i <= 44; i += 2) c.lineTo(x + 7 + i, y + 4.5 + Math.sin(i * 0.57 + t * 8) * 1.7); c.stroke(); }
    c.restore();
  }

  private paddle(g: Game) {
    const c = this.ctx, x = g.px, w = g.pw, y = PADDLE_Y;
    const sg = c.createLinearGradient(0, y, 0, y + PADDLE_H + 6);
    sg.addColorStop(0, '#ffd9e6'); sg.addColorStop(1, '#f39ab8');
    c.fillStyle = sg;
    c.beginPath(); c.moveTo(x - w / 2, y + 4); c.quadraticCurveTo(x, y - 6, x + w / 2, y + 4);
    c.quadraticCurveTo(x + w / 2, y + PADDLE_H + 4, x, y + PADDLE_H + 4); c.quadraticCurveTo(x - w / 2, y + PADDLE_H + 4, x - w / 2, y + 4); c.fill();
    c.strokeStyle = 'rgba(190,80,120,0.5)'; c.lineWidth = 1;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(x, y + PADDLE_H + 3); c.lineTo(x + (i * w) / 8, y + 1 + Math.abs(i) * 0.6); c.stroke(); }
  }

  private power(x: number, y: number, k: PowerKind, t: number) {
    const c = this.ctx;
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(x, y, 11, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1; c.stroke();
    if (k === 'wide') {
      c.fillStyle = '#ff9a3a'; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5 + t; const r = i % 2 ? 3.5 : 8; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.fill();
    } else if (k === 'multi') {
      c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
      for (const [dx, dy, r] of [[-3, 2, 4], [4, 1, 3], [0, -4, 3]]) { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.stroke(); }
    } else if (k === 'slow') {
      c.fillStyle = '#d58cff'; c.beginPath(); c.arc(x, y - 1, 6, Math.PI, 0); c.fill();
      c.strokeStyle = '#d58cff'; c.lineWidth = 1.3;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 2.5, y - 1); c.lineTo(x + i * 2.5 + Math.sin(t * 6 + i) * 1.5, y + 7); c.stroke(); }
    } else {
      c.fillStyle = '#4caf50'; c.beginPath(); c.ellipse(x, y, 7, 5.5, 0, 0, 7); c.fill();
      c.fillStyle = '#8bd36e'; c.beginPath(); c.arc(x + 8, y - 1, 2.6, 0, 7); c.fill();
      c.strokeStyle = '#2e7d32'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 3, 0, 7); c.stroke();
    }
  }
}
