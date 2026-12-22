/**
 * Evolution Arena: real-time view of one organism. The arena owns a `Simulation` and
 * steps it with the same fixed timestep as fitness evaluation; nothing here moves bodies.
 */
import { Vec2 } from 'planck';
import type { Genome } from '../core/genome';
import { Simulation, groundHeight, type SimConfig } from '../core/physics';
import { compileGenome, segmentEnds, type BuildPlan } from '../core/morphology';

export const LIMB_COLORS = ['#e8a23d', '#58c4d6', '#c98bd6', '#8fcf7a', '#ef8a6c', '#96a2ee'];
const C = {
  board: '#0f131b',
  grid: 'rgba(148,161,182,0.10)',
  gridText: 'rgba(148,161,182,0.75)',
  ground: '#1a2130',
  groundLine: '#94a1b6',
  chassis: '#2a3446',
  chassisLine: '#b4bfd1',
  brass: '#e8a23d',
  steel: '#58c4d6',
  bad: '#ef6f6c',
};

export interface ArenaToggles {
  follow: boolean;
  trails: boolean;
  joints: boolean;
  collision: boolean;
  loop: boolean;
}

const TRAIL_EVERY = 3; // steps between trail samples
const TRAIL_MAX = 1200; // samples kept per trail

export class Arena {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  sim: Simulation | null = null;
  playing = true;
  speed = 1;
  /** Pixels per metre (CSS pixels). */
  zoom = 60;
  toggles: ArenaToggles = { follow: true, trails: true, joints: false, collision: false, loop: true };
  /** Called once each time a run reaches the end of its evaluation budget or is disqualified. */
  onFinish: ((sim: Simulation) => void) | null = null;

  private genome: Genome | null = null;
  private cfg: SimConfig | null = null;
  private camX = 0;
  private acc = 0;
  private hold = 0;
  private notified = false;
  private comTrail: number[] = [];
  private tipTrails: number[][] = [];
  private tipBodies: { body: number; half: number; limb: number }[] = [];
  private w = 0;
  private h = 0;
  private userZoom = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    // Drag to pan when camera follow is off.
    let dragX: number | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.toggles.follow) return;
      dragX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (dragX === null) return;
      this.camX -= (e.clientX - dragX) / this.zoom;
      dragX = e.clientX;
    });
    const end = () => (dragX = null);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  load(genome: Genome, cfg: SimConfig): void {
    this.genome = genome;
    this.cfg = cfg;
    this.reset();
  }

  reset(): void {
    if (!this.genome || !this.cfg) return;
    this.sim = new Simulation(this.genome, this.cfg);
    this.acc = 0;
    this.hold = 0;
    this.notified = false;
    this.comTrail = [];
    const plan = this.sim.plan;
    this.tipBodies = this.genome.limbs.map((limb, li) => {
      const part = plan.parts.find((p) => p.limb === li && p.seg === limb.segments.length - 1)!;
      return { body: part.id, half: part.length / 2, limb: li };
    });
    this.tipTrails = this.tipBodies.map(() => []);
    this.camX = this.sim.com().x;
    if (!this.userZoom) this.fitZoom();
  }

  fitZoom(): void {
    this.measure();
    if (this.w > 0 && this.h > 0) this.zoom = Math.max(24, Math.min(this.w / 7.5, (this.h * 0.78) / 3.3, 150));
    this.userZoom = false;
  }

  zoomBy(factor: number): void {
    this.zoom = Math.max(14, Math.min(260, this.zoom * factor));
    this.userZoom = true;
  }

  /** Advance the simulation by real elapsed time × speed, in whole fixed steps. */
  advance(realDt: number): void {
    const sim = this.sim;
    if (!sim) return;
    if (sim.finished) {
      if (!this.notified) {
        this.notified = true;
        this.onFinish?.(sim);
      }
      if (this.playing && this.toggles.loop) {
        this.hold += realDt;
        if (this.hold > 1.6) this.reset();
      }
      return;
    }
    if (!this.playing) return;
    this.acc += realDt * this.speed;
    let budget = 48; // cap work per frame so a slow tab cannot spiral
    while (this.acc >= sim.cfg.dt && budget-- > 0) {
      this.acc -= sim.cfg.dt;
      const more = sim.step();
      if (sim.steps % TRAIL_EVERY === 0) this.sampleTrails(sim);
      if (!more) break;
    }
    if (budget <= 0) this.acc = 0;
  }

  /** Advance exactly one fixed timestep (used by the single-step control). */
  stepOnce(): void {
    if (this.sim && !this.sim.finished) {
      this.sim.step();
      this.sampleTrails(this.sim);
    }
  }

  private sampleTrails(sim: Simulation): void {
    const c = sim.com();
    this.comTrail.push(c.x, c.y);
    if (this.comTrail.length > TRAIL_MAX * 2) this.comTrail.splice(0, 2);
    this.tipBodies.forEach((t, i) => {
      const p = sim.bodies[t.body].getWorldPoint(new Vec2(t.half, 0));
      const trail = this.tipTrails[i];
      trail.push(p.x, p.y);
      if (trail.length > TRAIL_MAX * 2) trail.splice(0, 2);
    });
  }

  private measure(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w !== this.w || h !== this.h || this.canvas.width !== Math.round(w * dpr)) {
      this.w = w;
      this.h = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(): void {
    this.measure();
    const { ctx, w, h } = this;
    const sim = this.sim;
    if (w === 0 || h === 0) return;
    ctx.fillStyle = C.board;
    ctx.fillRect(0, 0, w, h);
    if (!sim) return;
    const cfg = sim.cfg;
    const z = this.zoom;
    if (this.toggles.follow) {
      const target = sim.com().x;
      this.camX += (target - this.camX) * 0.12;
    }
    const groundY = h * 0.8;
    const sx = (x: number) => (x - this.camX) * z + w * 0.45;
    const sy = (y: number) => groundY - y * z;
    const xMin = this.camX - (w * 0.45) / z;
    const xMax = this.camX + (w * 0.55) / z;

    // Metre grid and ruler.
    const every = z < 34 ? 5 : z < 70 ? 2 : 1;
    ctx.lineWidth = 1;
    ctx.font = "11px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textAlign = 'center';
    for (let x = Math.floor(xMin); x <= Math.ceil(xMax); x++) {
      const px = Math.round(sx(x)) + 0.5;
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, groundY);
      ctx.stroke();
      if (x % every === 0) {
        ctx.fillStyle = C.gridText;
        ctx.fillText(`${x} m`, px, Math.min(h - 6, groundY + 16));
      }
    }
    for (let y = 1; sy(y) > 0; y++) {
      const py = Math.round(sy(y)) + 0.5;
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // Ground.
    ctx.beginPath();
    ctx.moveTo(0, h);
    const stepX = cfg.terrain === 'rough' ? 0.05 : xMax - xMin;
    for (let x = xMin; x <= xMax + stepX; x += stepX) ctx.lineTo(sx(x), sy(groundHeight(x, cfg)));
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = C.ground;
    ctx.fill();
    ctx.beginPath();
    for (let x = xMin, first = true; x <= xMax + stepX; x += stepX, first = false) {
      const px = sx(x);
      const py = sy(groundHeight(x, cfg));
      if (first) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = C.groundLine;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Scored start line.
    const start = sim.scoreStartX;
    if (start !== null) {
      const px = sx(start);
      ctx.strokeStyle = C.brass;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, groundY - 26);
      ctx.lineTo(px, groundY + 4);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.brass;
      ctx.textAlign = 'left';
      ctx.fillText('start', px + 4, groundY - 18);
    }

    // Motion trails.
    if (this.toggles.trails) {
      const path = (trail: number[], color: string, width: number, alpha: number) => {
        if (trail.length < 4) return;
        ctx.beginPath();
        ctx.moveTo(sx(trail[0]), sy(trail[1]));
        for (let i = 2; i < trail.length; i += 2) ctx.lineTo(sx(trail[i]), sy(trail[i + 1]));
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      this.tipTrails.forEach((t, i) => path(t, LIMB_COLORS[this.tipBodies[i].limb % LIMB_COLORS.length], 1, 0.45));
      path(this.comTrail, '#e9edf4', 1.5, 0.7);
    }

    // Bodies: far-side limbs, chassis, near-side limbs.
    const parts = sim.plan.parts;
    const order = parts.map((p) => p.id).sort((a, b) => parts[a].layer - parts[b].layer);
    for (const id of order) {
      const p = parts[id];
      const body = sim.bodies[id];
      const pos = body.getPosition();
      const ang = body.getAngle();
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      if (p.kind === 'chassis') {
        ctx.save();
        ctx.translate(sx(pos.x), sy(pos.y));
        ctx.rotate(-ang);
        const hw = (p.length / 2) * z;
        const hh = (p.width / 2) * z;
        ctx.fillStyle = C.chassis;
        ctx.strokeStyle = C.chassisLine;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(-hw, -hh, hw * 2, hh * 2);
        ctx.fill();
        ctx.stroke();
        // Front marker (+x end).
        ctx.beginPath();
        ctx.moveTo(hw - 3, 0);
        ctx.lineTo(hw - Math.min(hh, 10) - 3, -Math.min(hh, 10) * 0.6);
        ctx.lineTo(hw - Math.min(hh, 10) - 3, Math.min(hh, 10) * 0.6);
        ctx.closePath();
        ctx.fillStyle = C.chassisLine;
        ctx.fill();
        ctx.restore();
      } else {
        const hx = (p.length / 2) * cos;
        const hy = (p.length / 2) * sin;
        const color = LIMB_COLORS[p.limb % LIMB_COLORS.length];
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx(pos.x - hx), sy(pos.y - hy));
        ctx.lineTo(sx(pos.x + hx), sy(pos.y + hy));
        ctx.strokeStyle = C.board;
        ctx.lineWidth = p.width * z + 2;
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.globalAlpha = p.layer < 0 ? 0.55 : 0.92;
        ctx.lineWidth = Math.max(1.5, p.width * z - 1);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineCap = 'butt';
      }
    }

    // Collision shapes and live contact points.
    if (this.toggles.collision) {
      ctx.strokeStyle = C.steel;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      for (const p of parts) {
        const body = sim.bodies[p.id];
        const pos = body.getPosition();
        const ang = body.getAngle();
        ctx.save();
        ctx.translate(sx(pos.x), sy(pos.y));
        ctx.rotate(-ang);
        const hw = (p.length / 2) * z;
        const r = (p.width / 2) * z;
        ctx.beginPath();
        if (p.kind === 'chassis') {
          ctx.rect(-hw, -r, hw * 2, r * 2);
        } else {
          ctx.rect(-hw, -r, hw * 2, r * 2);
          ctx.moveTo(-hw + r, 0);
          ctx.arc(-hw, 0, r, 0, Math.PI * 2);
          ctx.moveTo(hw + r, 0);
          ctx.arc(hw, 0, r, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash([]);
      for (let c = sim.world.getContactList(); c; c = c.getNext()) {
        if (!c.isTouching()) continue;
        const wm = c.getWorldManifold(null);
        if (!wm) continue;
        for (let i = 0; i < wm.pointCount; i++) {
          const pt = wm.points[i];
          const px = sx(pt.x);
          const py = sy(pt.y);
          ctx.strokeStyle = C.bad;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px - 5, py - 5);
          ctx.lineTo(px + 5, py + 5);
          ctx.moveTo(px - 5, py + 5);
          ctx.lineTo(px + 5, py - 5);
          ctx.stroke();
        }
      }
    }

    // Joints and actuators. Ring brightness tracks |motor torque| / torque limit.
    for (const jr of sim.joints) {
      const a = jr.joint.getAnchorA();
      const px = sx(a.x);
      const py = sy(a.y);
      const load = Math.min(1, Math.abs(jr.torque) / jr.gene.maxTorque);
      const r = Math.max(3.5, 0.035 * z);
      if (this.toggles.joints) {
        const base = jr.joint.getBodyB().getAngle() - jr.joint.getJointAngle();
        const rr = Math.max(14, 0.22 * z);
        ctx.strokeStyle = 'rgba(232,162,61,0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        // Canvas angles run clockwise (y down), so negate world angles.
        ctx.arc(px, py, rr, -(base + jr.gene.limitHi), -(base + jr.gene.limitLo));
        ctx.stroke();
        const ta = base + jr.target;
        ctx.strokeStyle = C.steel;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(ta) * (rr - 5), py - Math.sin(ta) * (rr - 5));
        ctx.lineTo(px + Math.cos(ta) * (rr + 5), py - Math.sin(ta) * (rr + 5));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = C.board;
      ctx.fill();
      ctx.strokeStyle = C.brass;
      ctx.globalAlpha = 0.35 + 0.65 * load;
      ctx.lineWidth = 1.5 + 2 * load;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Centre of mass marker.
    const com = sim.com();
    const cx = sx(com.x);
    const cy = sy(com.y);
    ctx.strokeStyle = '#e9edf4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.moveTo(cx - 7, cy);
    ctx.lineTo(cx + 7, cy);
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();
  }
}

/** Static rest-pose drawing of a mechanism, fitted to a small canvas (gallery and archive cards). */
export function drawThumbnail(canvas: HTMLCanvasElement, genome: Genome): void {
  const plan: BuildPlan = compileGenome(genome);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const b = plan.bounds;
  const pad = 6;
  const z = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - pad * 2 - 3) / (b.maxY - 0));
  const ox = w / 2 - ((b.minX + b.maxX) / 2) * z;
  const gy = h - pad;
  const sx = (x: number) => ox + x * z;
  const sy = (y: number) => gy - y * z;
  ctx.strokeStyle = 'rgba(148,161,182,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, gy + 0.5);
  ctx.lineTo(w, gy + 0.5);
  ctx.stroke();
  for (const p of [...plan.parts].sort((a, c) => a.layer - c.layer)) {
    if (p.kind === 'chassis') {
      ctx.fillStyle = C.chassis;
      ctx.strokeStyle = C.chassisLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(sx(p.x - p.length / 2), sy(p.y + p.width / 2), p.length * z, p.width * z);
      ctx.fill();
      ctx.stroke();
    } else {
      const e = segmentEnds(p);
      ctx.lineCap = 'round';
      ctx.strokeStyle = LIMB_COLORS[p.limb % LIMB_COLORS.length];
      ctx.globalAlpha = p.layer < 0 ? 0.6 : 0.95;
      ctx.lineWidth = Math.max(1.5, p.width * z);
      ctx.beginPath();
      ctx.moveTo(sx(e.ax), sy(e.ay));
      ctx.lineTo(sx(e.bx), sy(e.by));
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineCap = 'butt';
    }
  }
  ctx.fillStyle = C.board;
  ctx.strokeStyle = C.brass;
  ctx.lineWidth = 1;
  for (const j of plan.joints) {
    ctx.beginPath();
    ctx.arc(sx(j.x), sy(j.y), 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
