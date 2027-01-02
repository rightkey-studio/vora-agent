// Built from player.ts by build.mjs; do not edit. Contains the rendering engine of live2d-studio (MIT, Copyright (c) 2026 LobeHub; see LICENSE).

// ../../live2d-studio/src/core/idle.ts
function sampleCurve(samples, phase) {
  const t = (phase - Math.floor(phase)) * samples.length;
  const i = Math.floor(t);
  return samples[i] + (samples[(i + 1) % samples.length] - samples[i]) * (t - i);
}
function sampleIdle(clip, seconds, v, auto) {
  for (const [key, curve] of Object.entries(clip.curves)) {
    if (key === "blink") continue;
    v["_idle_" + key] = auto ? sampleCurve(curve, seconds / clip.duration) : key.startsWith("breath") ? v.ParamBreath ?? 0 : 0;
  }
  if (auto) v.ParamBreath = v._idle_breath;
  for (const [name, ramps] of Object.entries(clip.drivers ?? {})) {
    let weight = 1;
    for (const [parameter, from, to] of ramps) {
      const t = ((v[parameter] ?? from) - from) / (to - from || 1);
      weight *= Math.max(0, Math.min(1, t));
    }
    v["_idle_" + name] = weight;
  }
}
function idleWeight(name, v) {
  switch (name) {
    case "lidL":
      return v.ParamEyeLOpen ?? 1;
    case "lidR":
      return v.ParamEyeROpen ?? 1;
    // Lift the lashes late, after the lids have covered the iris.
    case "squintL":
      return (1 - (v.ParamEyeLOpen ?? 1)) ** 6 * (v.ParamEyeLSmile ?? 0);
    case "squintR":
      return (1 - (v.ParamEyeROpen ?? 1)) ** 6 * (v.ParamEyeRSmile ?? 0);
    case "smile":
      return Math.max(0, ((v.ParamMouthForm ?? 0.25) - 0.25) / 0.75);
    default:
      return v["_idle_" + name] ?? (name.startsWith("breath") ? v.ParamBreath : 0);
  }
}
function idlePositions(part, layer, v, into) {
  const rest = part.mesh.vertices;
  const out = into?.length === rest.length ? into : new Float32Array(rest.length);
  out.set(rest);
  for (const [name, triples] of Object.entries(layer.offsets)) {
    const weight = idleWeight(name, v);
    if (!weight) continue;
    for (let i = 0; i < triples.length; i += 3) {
      const k = triples[i] * 2;
      out[k] += triples[i + 1] * weight / 100;
      out[k + 1] += triples[i + 2] * weight / 100;
    }
  }
  return out;
}
function idlePoint(p, positions, x, y, out) {
  const { cols, rows, vertices } = p.mesh;
  const b = p.bounds;
  const u = Math.min(cols, Math.max(0, (x - b.x) / b.w * cols));
  const v = Math.min(rows, Math.max(0, (y - b.y) / b.h * rows));
  const col = Math.min(cols - 1, Math.floor(u)), row = Math.min(rows - 1, Math.floor(v));
  const s = u - col, t = v - row, stride = cols + 1;
  const a = 2 * (row * stride + col);
  const d = (k) => positions[k] - vertices[k];
  for (let j = 0; j < 2; j++) {
    const k = a + j;
    out[j] = (j ? y : x) + (s + t <= 1 ? (1 - s - t) * d(k) + s * d(k + 2) + t * d(k + 2 * stride) : (s + t - 1) * d(k + 2 * stride + 2) + (1 - t) * d(k + 2) + (1 - s) * d(k + 2 * stride));
  }
  return out;
}

// ../../live2d-studio/src/core/params.ts
var PARAMS = [
  { id: "ParamAngleX", name: "Face X (left/right)", group: "head", min: -35, max: 35, default: 0, step: 0.1, unit: "\xB0" },
  { id: "ParamAngleY", name: "Face Y (up/down)", group: "head", min: -30, max: 30, default: 0, step: 0.1, unit: "\xB0" },
  { id: "ParamAngleZ", name: "Face Z (tilt)", group: "head", min: -30, max: 30, default: 0, step: 0.1, unit: "\xB0" },
  { id: "ParamEyeLOpen", name: "Eye L open", group: "eyes", min: 0, max: 1, default: 1, step: 0.01 },
  { id: "ParamEyeROpen", name: "Eye R open", group: "eyes", min: 0, max: 1, default: 1, step: 0.01 },
  { id: "ParamEyeBallX", name: "Gaze X", group: "eyes", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamEyeBallY", name: "Gaze Y", group: "eyes", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamEyeLSmile", name: "Eye L smile", group: "eyes", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamEyeRSmile", name: "Eye R smile", group: "eyes", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamEyeStarry", name: "Starry eyes", group: "eyes", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamBrowY", name: "Brow", group: "brows", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamBrowAngle", name: "Brow angle", group: "brows", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamMouthOpenY", name: "Mouth open", group: "mouth", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamMouthClose", name: "Lips closed", group: "mouth", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamMouthForm", name: "Mouth form (smile)", group: "mouth", min: -1, max: 1, default: 0.25, step: 0.01 },
  { id: "ParamMouthFunnel", name: "Mouth funnel (O)", group: "mouth", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamBodyAngleX", name: "Body X (centre of mass)", group: "body", min: -10, max: 10, default: 0, step: 0.1, unit: "\xB0" },
  { id: "ParamBodyAngleZ", name: "Body Z (twist)", group: "body", min: -10, max: 10, default: 0, step: 0.1, unit: "\xB0" },
  { id: "ParamArmL", name: "Arm L", group: "body", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamArmR", name: "Arm R", group: "body", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamSkirtSway", name: "Skirt / ribbon sway strength", group: "physics", min: 0, max: 2, default: 0.5, step: 0.01 },
  { id: "ParamCatEarGlow", name: "Cat ear LED glow", group: "body", min: 0, max: 1.5, default: 0.9, step: 0.01 },
  { id: "ParamCatEarBounce", name: "Cat ear bounce", group: "body", min: -1.5, max: 1.5, default: 0, step: 0.01 },
  { id: "ParamBreath", name: "Breath", group: "body", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamPhysicsGain", name: "Physics strength", group: "physics", min: 0, max: 2, default: 1, step: 0.01 },
  { id: "ParamBustSway", name: "Bust sway strength", group: "physics", min: 0, max: 2, default: 0.15, step: 0.01 },
  { id: "ParamTwintailSway", name: "Twintail sway strength", group: "physics", min: 0, max: 2, default: 0.6, step: 0.01 },
  { id: "ParamWind", name: "Wind", group: "physics", min: 0, max: 1, default: 0, step: 0.01 },
  { id: "ParamHairFront", name: "Front hair sway (manual)", group: "physics", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamHairBack", name: "Back hair sway (manual)", group: "physics", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamHairTailL", name: "Twintail L sway (manual)", group: "physics", min: -1, max: 1, default: 0, step: 0.01 },
  { id: "ParamHairTailR", name: "Twintail R sway (manual)", group: "physics", min: -1, max: 1, default: 0, step: 0.01 }
];
var PARAM_BY_ID = Object.fromEntries(PARAMS.map((p) => [p.id, p]));
function defaultValues() {
  return Object.fromEntries(PARAMS.map((p) => [p.id, p.default]));
}
function clampParam(id, v) {
  const p = PARAM_BY_ID[id];
  if (!p) return v;
  return Math.max(p.min, Math.min(p.max, v));
}

// ../../live2d-studio/src/core/physics.ts
var DEFAULT_SETTINGS = { eyeJelly: 1.15, clothSway: 1.15, hairSpring: 1, damping: 0.72, accBounce: 1.1, breathRate: 1, blinkInterval: 3.4 };
var isCloth = (id) => id === "skirt" || id === "ribbon";
var isAcc = (id) => id === "cat_ear" || id === "ahoge";
var isHair = (id) => id.startsWith("hair_") || id.startsWith("tail_");
var PhysicsSimulator = class {
  state = /* @__PURE__ */ new Map();
  prevRoot = 0;
  prevRootVel = 0;
  prevY = 0;
  prevYVel = 0;
  smoothAccX = 0;
  smoothAccY = 0;
  t = 0;
  primed = false;
  reset() {
    this.state.clear();
    this.smoothAccX = 0;
    this.smoothAccY = 0;
    this.primed = false;
  }
  step(dt, defs, v, enabled = true, settings = DEFAULT_SETTINGS) {
    const out = {};
    if (!enabled) {
      for (const d of defs) out[d.id] = 0;
      this.reset();
      return out;
    }
    dt = Math.min(dt, 0.05);
    const rootX = (v.ParamAngleX ?? 0) / 30 + (v.ParamBodyAngleX ?? 0) / 10 + (v.ParamAngleZ ?? 0) / 40;
    const rootY = (v.ParamAngleY ?? 0) / 30 + (v._jump ?? 0) * 3 - (v.ParamBreath ?? 0) * 0.3;
    if (!this.primed) {
      this.prevRoot = rootX;
      this.prevY = rootY;
      this.prevRootVel = 0;
      this.prevYVel = 0;
      this.smoothAccX = 0;
      this.smoothAccY = 0;
      this.primed = true;
    }
    const velX = dt > 0 ? Math.max(-8, Math.min(8, (rootX - this.prevRoot) / dt)) : 0;
    const velY = dt > 0 ? Math.max(-8, Math.min(8, (rootY - this.prevY) / dt)) : 0;
    const rawAccX = dt > 0 ? Math.max(-16, Math.min(16, (velX - this.prevRootVel) / dt)) : 0;
    const rawAccY = dt > 0 ? Math.max(-16, Math.min(16, (velY - this.prevYVel) / dt)) : 0;
    const alpha = 1 - Math.exp(-dt * 16);
    this.smoothAccX += (rawAccX - this.smoothAccX) * alpha;
    this.smoothAccY += (rawAccY - this.smoothAccY) * alpha;
    const accX = this.smoothAccX;
    const accY = this.smoothAccY;
    this.prevRoot = rootX;
    this.prevY = rootY;
    this.prevRootVel = velX;
    this.prevYVel = velY;
    const wind = v.ParamWind ?? 0;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this.t += h;
      for (const d of defs) {
        let st = this.state.get(d.id);
        if (!st) {
          st = { theta: 0, omega: 0 };
          this.state.set(d.id, st);
        }
        const isBust = d.id === "bust";
        const acc = isBust ? accY : accX;
        const phase = d.id.length * 1.7;
        const windForce = isBust ? 0 : wind * (d.stiffness * 6 + Math.sin(this.t * 3.1 + phase) * d.stiffness * 2);
        const idleForce = d.stiffness * d.idle * Math.sin(this.t * (isBust ? 3.3 : 1.1) + phase);
        const stiff = d.stiffness * (isHair(d.id) ? settings.hairSpring : 1);
        const damp = d.damping * (settings.damping / DEFAULT_SETTINGS.damping);
        const parentTheta = d.parent ? this.state.get(d.parent)?.theta ?? 0 : 0;
        const parentOmega = d.parent ? this.state.get(d.parent)?.omega ?? 0 : 0;
        const force = -stiff * (st.theta - parentTheta) - damp * (st.omega - parentOmega * 0.4) - d.inertia * acc + windForce + idleForce;
        st.omega += force * h;
        st.theta += st.omega * h;
        const lim = isBust ? 2 : d.id.startsWith("hair_") ? 7 : d.id.startsWith("tail_") ? 11 : 14;
        if (st.theta > lim) {
          st.theta = lim;
          st.omega *= 0.35;
        } else if (st.theta < -lim) {
          st.theta = -lim;
          st.omega *= 0.35;
        }
      }
    }
    for (const d of defs) {
      const gain = d.id === "bust" ? (v.ParamBustSway ?? 0) / 0.15 : v[d.gainParam] ?? 1;
      const base = d.gainParam === "ParamTwintailSway" ? (v.ParamPhysicsGain ?? 1) * (gain / 0.15) : gain;
      const extra = isCloth(d.id) ? settings.clothSway / DEFAULT_SETTINGS.clothSway : isAcc(d.id) ? settings.accBounce / DEFAULT_SETTINGS.accBounce : 1;
      const rel = (this.state.get(d.id)?.theta ?? 0) - (d.parent ? this.state.get(d.parent)?.theta ?? 0 : 0);
      out[d.id] = rel * base * extra;
    }
    return out;
  }
};

// ../../live2d-studio/src/core/controller.ts
var E = (o) => ({
  ParamEyeLOpen: 1,
  ParamEyeROpen: 1,
  ParamEyeLSmile: 0,
  ParamEyeRSmile: 0,
  ParamEyeStarry: 0,
  ParamCatEarGlow: 0.9,
  ParamBrowY: 0,
  ParamBrowAngle: 0,
  ParamMouthOpenY: 0,
  ParamMouthForm: 0.25,
  ParamMouthFunnel: 0,
  ParamEyeBallY: 0,
  ...o
});
var EXPRESSIONS = {
  normal: E({}),
  smile: E({ ParamMouthForm: 1 }),
  narrow: E({ ParamEyeLOpen: 0.44, ParamEyeROpen: 0.44 }),
  squint: E({ ParamEyeLOpen: 0, ParamEyeROpen: 0, ParamEyeLSmile: 1, ParamEyeRSmile: 1 }),
  grin: E({ ParamEyeLOpen: 0, ParamEyeROpen: 0, ParamEyeLSmile: 1, ParamEyeRSmile: 1, ParamMouthForm: 1 }),
  happy: E({ ParamCatEarGlow: 1.38, ParamEyeLSmile: 0.9, ParamEyeRSmile: 0.9, ParamEyeStarry: 0.35, ParamBrowY: 0.45, ParamMouthForm: 1 }),
  smug: E({ ParamCatEarGlow: 1.2, ParamEyeLOpen: 0.78, ParamEyeROpen: 0.78, ParamEyeLSmile: 0.2, ParamEyeRSmile: 0.2, ParamBrowY: 0.3, ParamBrowAngle: -0.4, ParamMouthForm: 1 }),
  tsun: E({ ParamCatEarGlow: 1.05, ParamEyeLOpen: 0.82, ParamEyeROpen: 0.82, ParamBrowY: -0.35, ParamBrowAngle: 0.8, ParamMouthForm: -0.3 }),
  shy: E({ ParamCatEarGlow: 0.72, ParamEyeLOpen: 0.85, ParamEyeROpen: 0.85, ParamBrowY: 0.2, ParamMouthForm: 0.4, ParamEyeBallY: -0.3 }),
  wink: E({ ParamCatEarGlow: 1.28, ParamEyeRSmile: 1, ParamEyeStarry: 0.25, ParamBrowY: 0.2, ParamMouthForm: 1 }),
  surprised: E({ ParamCatEarGlow: 1.5, ParamEyeStarry: 1, ParamBrowY: 0.9, ParamMouthOpenY: 0.75, ParamMouthFunnel: 0.15 }),
  sleep: E({ ParamCatEarGlow: 0.32, ParamEyeLOpen: 0.05, ParamEyeROpen: 0.05, ParamMouthForm: 0.1 })
};
var SPEECH_PHRASE = [
  { t: 0, open: 0, form: 0.25, funnel: 0 },
  { t: 0.22, open: 0.62, form: 0.45, funnel: 0.08 },
  { t: 0.42, open: 0.22, form: 0.65, funnel: 0 },
  { t: 0.66, open: 0.72, form: -0.15, funnel: 0.55 },
  { t: 0.9, open: 0.3, form: 0.5, funnel: 0.05 },
  { t: 1.18, open: 0.58, form: 0.35, funnel: 0.15 },
  { t: 1.42, open: 0.06, form: 0.25, funnel: 0, close: 1 },
  // brief breath pause
  { t: 1.66, open: 0.04, form: 0.28, funnel: 0, close: 1 },
  { t: 1.92, open: 0.68, form: 0.55, funnel: 0.05 },
  { t: 2.18, open: 0.32, form: -0.25, funnel: 0.65 },
  { t: 2.46, open: 0.76, form: 0.4, funnel: 0.12 },
  { t: 2.74, open: 0.35, form: 0.6, funnel: 0 },
  { t: 3.04, open: 0.48, form: 0.3, funnel: 0.2 },
  { t: 3.35, open: 0, form: 0.25, funnel: 0 }
];
var MOTION_DURATION = {
  nod: 1.35,
  tilt: 1.6,
  talk: 3.4,
  lookAround: 4.2,
  think: 2.8,
  toast: 2.4,
  breeze: 3.5,
  jump: 0.7
};
function paintedMotion(id, idle) {
  const pose = idle?.poseMotions?.[id];
  if (!pose || !Number.isFinite(pose.target)) return;
  if ("settle" in pose) return Number.isFinite(pose.settle) && pose.settle > 0 ? pose : void 0;
  return [pose.enter, pose.hold, pose.exit].every(Number.isFinite) && pose.enter > 0 && pose.hold >= 0 && pose.exit > 0 ? pose : void 0;
}
var Controller = class {
  /** slider (manual) values */
  base = defaultValues();
  toggles = { follow: true, blink: true, breath: true, physics: true, glow: true };
  settings = { ...DEFAULT_SETTINGS };
  gaze = { x: 0, y: 0, vx: 0, vy: 0 };
  /** normalised pointer target, -1..1 (y down); null = idle */
  pointer = null;
  follow = { x: 0, y: 0 };
  time = 0;
  idleTime = 0;
  blinkAt = 2.2;
  blinkT = -1;
  tween = null;
  motions = [];
  poseStages = [0, 0, 0, 0];
  blinkDuration = 0.3;
  rng = Math.random;
  /** effective values from the last update */
  values = defaultValues();
  setBase(id, value) {
    this.base[id] = clampParam(id, value);
    if (id === "ParamBreath") this.toggles.breath = false;
  }
  reset() {
    this.idleTime = 0;
    this.poseStages.fill(0);
    this.values._pose = 0;
    this.base = defaultValues();
    this.tween = null;
    this.motions = [];
  }
  setExpression(id) {
    const to = EXPRESSIONS[id];
    const from = {};
    for (const k of Object.keys(to)) from[k] = this.base[k];
    this.tween = { id, to, from, t: 0 };
  }
  triggerMotion(id) {
    this.motions = this.motions.filter((m) => m.id !== id);
    this.motions.push({ id, t: 0 });
  }
  activeMotions() {
    return this.motions.map((m) => m.id);
  }
  /** 0 = closed … 1 = open */
  blinkOpen() {
    if (this.blinkT < 0) return 1;
    const t = this.blinkT / this.blinkDuration;
    if (t < 0.3) return 1 - t / 0.3;
    if (t < 0.4) return 0;
    return (t - 0.4) / 0.6;
  }
  update(dt, idle) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (this.tween) {
      this.tween.t += dt;
      const duration = idle?.expressionDuration?.[this.tween.id] ?? 0.3;
      const k2 = Math.min(1, this.tween.t / (Number.isFinite(duration) && duration > 0 ? duration : 0.3));
      const e = k2 * k2 * (3 - 2 * k2);
      for (const key of Object.keys(this.tween.to)) {
        this.base[key] = this.tween.from[key] + (this.tween.to[key] - this.tween.from[key]) * e;
      }
      if (k2 >= 1) this.tween = null;
    }
    if (idle) this.idleTime += dt * this.settings.breathRate;
    if (this.toggles.blink && !idle?.curves.blink) {
      if (this.blinkT >= 0) {
        this.blinkT += dt;
        if (this.blinkT >= this.blinkDuration) {
          this.blinkT = -1;
          this.blinkAt = this.rng() < 0.16 ? this.time + 0.14 : this.time + this.settings.blinkInterval * (0.6 + this.rng() * 0.8);
        }
      } else if (this.time >= this.blinkAt) {
        this.blinkT = 0;
      }
    } else {
      this.blinkT = -1;
    }
    const blink = this.toggles.blink && idle?.curves.blink ? 1 - sampleCurve(idle.curves.blink, this.idleTime / idle.duration) : this.blinkOpen();
    const tx = this.toggles.follow && this.pointer ? this.pointer.x : 0;
    const ty = this.toggles.follow && this.pointer ? this.pointer.y : 0;
    const k = 1 - Math.exp(-dt * 7);
    this.follow.x += (tx - this.follow.x) * k;
    this.follow.y += (ty - this.follow.y) * k;
    const v = { ...this.base };
    v.ParamAngleX += this.follow.x * 35;
    v.ParamAngleY += -this.follow.y * 26;
    v.ParamAngleZ += this.follow.x * 5;
    const jelly = this.settings.eyeJelly;
    const gtx = this.follow.x * 0.8;
    const gty = -this.follow.y * 0.7;
    if (jelly <= 0.01) {
      this.gaze = { x: gtx, y: gty, vx: 0, vy: 0 };
    } else {
      const w = 11;
      const zeta = Math.max(0.18, 1 - 0.4 * jelly);
      const n = Math.max(1, Math.ceil(dt / 4e-3));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.gaze.vx += (w * w * (gtx - this.gaze.x) - 2 * zeta * w * this.gaze.vx) * h;
        this.gaze.vy += (w * w * (gty - this.gaze.y) - 2 * zeta * w * this.gaze.vy) * h;
        this.gaze.x += this.gaze.vx * h;
        this.gaze.y += this.gaze.vy * h;
      }
    }
    v._jellyX = -this.gaze.vx * 6e-3 * jelly;
    v._jellyY = -this.gaze.vy * 6e-3 * jelly;
    v.ParamEyeBallX += this.gaze.x;
    v.ParamArmL += Math.sin(this.time * 1.15) * 0.14 - this.follow.x * 0.14 + this.follow.y * 0.08;
    v.ParamArmR += Math.sin(this.time * 1.15 + 0.6) * 0.14 + this.follow.x * 0.14 + this.follow.y * 0.08;
    v.ParamEyeBallY += this.gaze.y;
    v.ParamBodyAngleX += this.follow.x * 6.5;
    v.ParamEyeLOpen *= blink;
    v.ParamEyeROpen *= blink;
    if (this.toggles.breath) v.ParamBreath = 0.5 + 0.5 * Math.sin(this.time / 3.6 * this.settings.breathRate * Math.PI * 2);
    v.ParamAngleX += Math.sin(this.time * 0.7) * 1.2;
    v.ParamAngleZ += Math.sin(this.time * 0.5 + 1) * 0.8;
    if (this.toggles.glow) v.ParamCatEarGlow += 0.09 * Math.sin(this.time * 2.55) + 0.03 * Math.sin(this.time * 5.2);
    v._jump = 0;
    const restingPitch = v.ParamAngleY;
    const restingRoll = v.ParamAngleZ;
    let latest;
    for (const m of this.motions) if (paintedMotion(m.id, idle)) latest = m;
    const poseChannels = () => {
      v._pose = this.poseStages[3];
      v._poseLead = this.poseStages[2];
      v._idle_drag = this.poseStages[1] - this.poseStages[3];
    };
    poseChannels();
    this.motions = this.motions.filter((m) => {
      m.t += dt;
      const pose = paintedMotion(m.id, idle);
      if (pose) {
        if (m !== latest) return false;
        if ("settle" in pose) {
          const z = 7.75366 * dt / pose.settle;
          const decay = Math.exp(-z);
          for (let i = 3; i >= 0; i--) {
            let error = 0, factor = decay;
            for (let k2 = 0; k2 <= i; k2++) {
              error += factor * (this.poseStages[i - k2] - pose.target);
              factor *= z / (k2 + 1);
            }
            this.poseStages[i] = pose.target + error;
          }
          const done = this.poseStages.every((x) => Math.abs(x - pose.target) < 1e-4);
          if (done) this.poseStages.fill(pose.target);
          poseChannels();
          return !done;
        }
        const from = m.from ??= this.values._pose ?? 0;
        const enter = pose.enter * Math.max(1, Math.abs(pose.target - from));
        const release = m.t - enter - pose.hold;
        if (release >= pose.exit) return false;
        const t = release > 0 ? release / pose.exit : Math.min(1, m.t / enter);
        const mix = t * t * (3 - 2 * t);
        v._pose = release > 0 ? pose.target * (1 - mix) : from + (pose.target - from) * mix;
        return true;
      }
      if (m.id === "lowerCup") return false;
      const dur = MOTION_DURATION[m.id];
      const p = m.t / dur;
      if (p >= 1) return false;
      switch (m.id) {
        case "nod": {
          const ease = Math.sin(p * Math.PI);
          v.ParamAngleY += -13 * Math.sin(p * Math.PI * 2) * (p < 0.5 ? 1 : 0.45) * ease;
          break;
        }
        case "tilt": {
          const s = Math.sin(p * Math.PI);
          const smooth = s * s * (3 - 2 * s);
          v.ParamAngleZ += 12 * smooth;
          v.ParamAngleX += 6 * smooth;
          v.ParamBrowY += 0.25 * smooth;
          break;
        }
        case "talk": {
          let a = SPEECH_PHRASE[0];
          let b = SPEECH_PHRASE[SPEECH_PHRASE.length - 1];
          for (let i = 0; i < SPEECH_PHRASE.length - 1; i++) {
            if (m.t >= SPEECH_PHRASE[i].t && m.t <= SPEECH_PHRASE[i + 1].t) {
              a = SPEECH_PHRASE[i];
              b = SPEECH_PHRASE[i + 1];
              break;
            }
          }
          const span = Math.max(1e-3, b.t - a.t);
          const u = Math.max(0, Math.min(1, (m.t - a.t) / span));
          const k2 = u * u * (3 - 2 * u);
          const open = a.open + (b.open - a.open) * k2;
          const form = a.form + (b.form - a.form) * k2;
          const funnel = a.funnel + (b.funnel - a.funnel) * k2;
          const close = (a.close ?? 0) + ((b.close ?? 0) - (a.close ?? 0)) * k2;
          const env = Math.min(1, Math.sin(p * Math.PI) * 4);
          v.ParamMouthClose = Math.max(v.ParamMouthClose, close * env);
          v.ParamMouthOpenY = Math.max(v.ParamMouthOpenY, open * env);
          v.ParamMouthForm = v.ParamMouthForm + (form - v.ParamMouthForm) * env;
          v.ParamMouthFunnel = Math.max(v.ParamMouthFunnel, funnel * env);
          v.ParamAngleY += -2.8 * Math.sin(m.t * 2.4) * env;
          v.ParamAngleZ += 2.2 * Math.sin(m.t * 1.45) * env;
          v.ParamBrowY += 0.14 * open * env;
          break;
        }
        case "lookAround": {
          const env = Math.min(1, Math.sin(p * Math.PI) * 5);
          const yaw = -22 * Math.sin(p * Math.PI * 2) * env;
          const pitch = (p > 0.55 ? Math.sin((p - 0.55) / 0.45 * Math.PI) * 14 : -4 * Math.sin(p * Math.PI * 2)) * env;
          v.ParamAngleX += yaw;
          v.ParamAngleY += pitch;
          v.ParamAngleZ += yaw * 0.14;
          v.ParamEyeBallX += Math.max(-0.75, Math.min(0.75, yaw / 28));
          v.ParamEyeBallY += Math.max(-0.5, Math.min(0.6, pitch / 24));
          v.ParamBodyAngleX += yaw * 0.12;
          break;
        }
        case "think": {
          const s = Math.sin(p * Math.PI);
          const hold = Math.min(1, s * 2.2);
          v.ParamAngleX += -18 * hold;
          v.ParamAngleY += 10 * hold;
          v.ParamAngleZ += -7 * hold;
          v.ParamEyeBallX += 0.55 * hold;
          v.ParamEyeBallY += 0.45 * hold;
          v.ParamEyeLOpen *= 1 - 0.16 * hold;
          v.ParamEyeROpen *= 1 - 0.16 * hold;
          v.ParamBrowAngle += -0.25 * hold;
          break;
        }
        case "toast": {
          const s = Math.sin(p * Math.PI);
          const hold = Math.min(1, s * 2.1);
          v.ParamArmL += 0.85 * hold;
          v.ParamAngleZ += 5 * hold;
          v.ParamAngleY += -4 * Math.sin(p * Math.PI * 2) * hold;
          v.ParamEyeLSmile = Math.max(v.ParamEyeLSmile, 0.55 * hold);
          v.ParamEyeRSmile = Math.max(v.ParamEyeRSmile, 0.55 * hold);
          v.ParamMouthForm = Math.max(v.ParamMouthForm, 0.85 * hold);
          break;
        }
        case "breeze":
          v.ParamWind = Math.min(1, v.ParamWind + Math.sin(p * Math.PI) * 0.9);
          break;
        case "jump":
          v._jump += Math.sin(p * Math.PI) * (1 - p * 0.3);
          break;
      }
      return true;
    });
    v._gesturePitch = v.ParamAngleY - restingPitch;
    v._gestureRoll = v.ParamAngleZ - restingRoll;
    for (const p of PARAMS) v[p.id] = clampParam(p.id, v[p.id]);
    if (idle) sampleIdle(idle, this.idleTime, v, this.toggles.breath);
    this.values = v;
    return v;
  }
};

// ../../live2d-studio/src/core/keyforms.ts
var KEYFORM_DEFORMER_ID = "keyform";
function parseKeyforms(raw) {
  const d = raw;
  if (!d || d.format !== "lobehub-live2d-studio/keyforms@1") throw new Error("keyforms: unknown format");
  const { cols, rows } = d.lattice ?? {};
  if (!(cols >= 1 && rows >= 1)) throw new Error("keyforms: bad lattice");
  const n = (cols + 1) * (rows + 1) * 2;
  const asc = (a) => Array.isArray(a) && a.length >= 2 && a.includes(0) && a.every((k, i) => i === 0 || k > a[i - 1]);
  if (!asc(d.xKeys) || !asc(d.yKeys)) throw new Error("keyforms: keys must be ascending and include 0");
  for (const [id, p] of Object.entries(d.parts ?? {})) {
    const a = p.aperture;
    if (a && (![a.top, a.seam, a.bottom].every(Number.isFinite) || !(a.top < a.seam && a.seam < a.bottom)))
      throw new Error(`keyforms: invalid lip landmarks for ${id}`);
    for (const [k, v] of Object.entries(p.keys)) {
      if (!Array.isArray(v.dxy) || v.dxy.length !== n) throw new Error(`keyforms: ${id} ${k} needs ${n} numbers`);
    }
  }
  return d;
}
function attachKeyforms(rig, data) {
  rig.keyforms = data;
  if (!rig.deformers.some((d) => d.id === KEYFORM_DEFORMER_ID)) rig.deformers.unshift({ id: KEYFORM_DEFORMER_ID, type: "keyform" });
  for (const part of rig.parts) {
    if (!data.parts[part.id] || part.deformers.includes(KEYFORM_DEFORMER_ID)) continue;
    const at = part.deformers.indexOf("headTurn");
    if (at < 0) continue;
    part.deformers.splice(at, 0, KEYFORM_DEFORMER_ID);
  }
  return rig;
}
function bracket(keys, v) {
  const c = Math.max(keys[0], Math.min(keys[keys.length - 1], v));
  for (let i = 0; i < keys.length - 1; i++) {
    if (c <= keys[i + 1]) return [i, i + 1, (c - keys[i]) / (keys[i + 1] - keys[i])];
  }
  return [keys.length - 2, keys.length - 1, 1];
}
var KeyformFrame = class {
  lat = /* @__PURE__ */ new Map();
  data;
  constructor(data, v) {
    this.data = data;
    const { xKeys, yKeys, lattice } = data;
    const [x0, x1, tx] = bracket(xKeys, v[data.params.x] ?? 0);
    const [y0, y1, ty] = bracket(yKeys, v[data.params.y] ?? 0);
    const corners = [
      [xKeys[x0], yKeys[y0], (1 - tx) * (1 - ty)],
      [xKeys[x1], yKeys[y0], tx * (1 - ty)],
      [xKeys[x0], yKeys[y1], (1 - tx) * ty],
      [xKeys[x1], yKeys[y1], tx * ty]
    ];
    const n = (lattice.cols + 1) * (lattice.rows + 1) * 2;
    for (const [id, p] of Object.entries(data.parts)) {
      const out = new Float32Array(n);
      for (const [kx, ky, w] of corners) {
        if (w < 1e-6) continue;
        const k = keyOf(p, kx, ky);
        if (!k) continue;
        for (let i = 0; i < n; i++) out[i] += k[i] * w;
      }
      this.lat.set(id, out);
    }
  }
  has(partId) {
    return this.lat.has(partId);
  }
  /** displace a rest-space point of a keyed part; returns false when the part has no keyforms */
  apply(partId, x, y, out) {
    const L = this.lat.get(partId);
    if (!L) return false;
    const { bounds: b } = this.data.parts[partId];
    const { cols, rows } = this.data.lattice;
    const u = Math.max(0, Math.min(cols, (x - b.x) / Math.max(1, b.w) * cols));
    const w = Math.max(0, Math.min(rows, (y - b.y) / Math.max(1, b.h) * rows));
    const c0 = Math.min(cols - 1, Math.floor(u));
    const r0 = Math.min(rows - 1, Math.floor(w));
    const fu = u - c0;
    const fw = w - r0;
    const g = cols + 1;
    const i00 = (r0 * g + c0) * 2;
    const i10 = i00 + 2;
    const i01 = i00 + g * 2;
    const i11 = i01 + 2;
    const a = (1 - fu) * (1 - fw);
    const bb = fu * (1 - fw);
    const c = (1 - fu) * fw;
    const d = fu * fw;
    out[0] = x + L[i00] * a + L[i10] * bb + L[i01] * c + L[i11] * d;
    out[1] = y + L[i00 + 1] * a + L[i10 + 1] * bb + L[i01 + 1] * c + L[i11 + 1] * d;
    return true;
  }
};
function keyOf(p, kx, ky) {
  if (kx === 0 && ky === 0) return null;
  return p.keys[`${kx},${ky}`]?.dxy ?? null;
}
function swapAlpha(data, partId, v) {
  if (!data?.swaps) return 1;
  let a = 1;
  for (const s of data.swaps) {
    if (s.part !== partId) continue;
    const [from, to] = s.show;
    const t = ((v[s.param] ?? 0) - from) / (to - from || 1);
    const k = Math.max(0, Math.min(1, t));
    a *= k * k * (3 - 2 * k);
  }
  return a;
}

// ../../live2d-studio/src/core/image.ts
function createImage(width, height) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

// ../../live2d-studio/src/core/segmentation.ts
var PART_IDS = [
  "back_hair",
  "twintail_l",
  "twintail_r",
  "body",
  "face",
  "eye_l",
  "eye_r",
  "mouth",
  "front_hair"
];
var PART_Z = {
  back_hair: 1,
  twintail_l: 2,
  twintail_r: 2,
  body: 3,
  face: 7,
  eye_l: 9,
  eye_r: 9,
  mouth: 9,
  front_hair: 11
};
var PART_NAMES = {
  back_hair: "Back hair",
  twintail_l: "Twintail L",
  twintail_r: "Twintail R",
  body: "Body",
  face: "Face",
  eye_l: "Eye L",
  eye_r: "Eye R",
  mouth: "Mouth",
  front_hair: "Front hair"
};

// ../../live2d-studio/src/core/variants.ts
var c01 = (n) => n < 0 ? 0 : n > 1 ? 1 : n;
function faceRole(id) {
  const m = /^eye_([lr])(?:_(.+))?$/i.exec(id);
  if (m) {
    const side = m[1].toUpperCase();
    const what = (m[2] ?? "").toLowerCase();
    if (what === "closed") return { kind: "eyeClosed", side };
    if (what === "smile") return { kind: "eyeSmile", side };
    if (what === "starry") return { kind: "eyeStarry", side };
    if (what === "crease") return { kind: "eyeCrease", side };
    return { kind: "eyeBase", side };
  }
  switch (id.toLowerCase()) {
    case "mouth":
    case "mouth_closed":
      return { kind: "mouthBase" };
    case "mouth_shut":
      return { kind: "mouthShut" };
    // closed lips over a base mouth painted slightly parted
    case "mouth_open":
    case "mouth_lip_open":
    case "mouth_cavity":
    case "mouth_tongue":
      return { kind: "mouthOpen" };
    case "mouth_teeth":
      return { kind: "mouthTeeth" };
    case "mouth_a":
      return { kind: "mouthA" };
    case "mouth_i":
      return { kind: "mouthI" };
    case "mouth_o":
    case "mouth_pout":
      return { kind: "mouthPout" };
    case "mouth_smile":
      return { kind: "mouthSmile" };
  }
  return null;
}
function lipRounding(v) {
  const pucker = ((v.ParamMouthPucker ?? 0) - 0.3) * 2.2;
  const funnel = ((v.ParamMouthFunnel ?? 0) - 0.42) * 2.1;
  return c01(Math.max(pucker, funnel));
}
function paintedLipRounding(v) {
  return lipRounding(v) * smoothRamp(v.ParamMouthOpenY ?? 0, 0.15, 0.4);
}
function visibility(v, has, continuousLips = false) {
  const lc = has ? new Set([...has].map((i) => i.toLowerCase())) : null;
  const h = (id) => !lc || lc.has(id);
  const anyOf = (...ids) => !lc || ids.some((i) => lc.has(i));
  const side = (s) => {
    const p = s.toLowerCase();
    const open2 = v[`ParamEye${s}Open`] ?? 1;
    const smileRaw = c01(v[`ParamEye${s}Smile`] ?? 0);
    const hasSmile = h(`eye_${p}_smile`);
    const hasClosed = h(`eye_${p}_closed`);
    const smile = hasSmile ? smileRaw : 0;
    const ze = Math.max(open2 < 0.32 ? (0.32 - open2) / 0.32 : 0, hasSmile ? 0 : c01((smileRaw - 0.55) / 0.3));
    return { closed: hasClosed ? c01(ze) : 0, smile };
  };
  const L = side("L");
  const R = side("R");
  const open = c01(v.ParamMouthOpenY ?? 0);
  const form = v.ParamMouthForm ?? 0.25;
  const funnel = c01(v.ParamMouthFunnel ?? 0);
  const pucker = c01(v.ParamMouthPucker ?? 0);
  const la = lipRounding(v);
  const da = c01((open - 0.06) * 6.5);
  const hasOpen = anyOf("mouth_open", "mouth_lip_open");
  const hasPout = anyOf("mouth_o", "mouth_pout");
  const pout = hasPout ? da * la : 0;
  const hasA = !!lc && lc.has("mouth_a");
  const hasI = !!lc && lc.has("mouth_i");
  const rawOpen = hasOpen ? da * (1 - (hasPout ? la * 0.96 : 0)) : 0;
  const aAmt = hasA ? c01((open - 0.6) / 0.15) * (1 - la) : 0;
  const iAmt = hasI ? c01((form - 0.5) * 3) * c01((open - 0.1) * 8) * (1 - c01((open - 0.65) * 6)) * (1 - la) : 0;
  const openAmt = rawOpen * (1 - aAmt) * (1 - iAmt);
  const sm = !lc || lc.has("mouth_smile") ? c01((form - 0.45) * 2.2) * (1 - Math.max(openAmt, pout, aAmt, iAmt)) : 0;
  const closedFade = hasOpen || hasPout || hasA ? c01(1 - (open - 0.04) * 7) : 1;
  const reveal = smoothRamp(open, 0.05, 0.23);
  const mouthBase = continuousLips ? 1 - smoothRamp(open, 0.23, 0.27) : closedFade * (1 - sm);
  const rounding = continuousLips && hasPout ? paintedLipRounding(v) : 0;
  return {
    closed: { L: L.closed, R: R.closed },
    smile: { L: L.smile, R: R.smile },
    starry: c01(v.ParamEyeStarry ?? 0),
    mouthOpen: continuousLips ? reveal * (1 - smoothRamp(rounding, 0.85, 0.95)) : openAmt,
    mouthA: aAmt,
    mouthI: iAmt,
    mouthPout: continuousLips ? reveal * smoothRamp(rounding, 0.55, 0.85) : pout,
    mouthSmile: sm,
    mouthBase,
    // The parted lips have met by then, so only the painted seam changes.
    mouthShut: mouthBase * smoothRamp(v.ParamMouthClose ?? 0, 0.45, 0.95),
    teeth: Math.max(0.18, 1 - pucker * 0.65 - funnel * 0.35),
    has
  };
}
var smoothRamp = (x, a, b) => {
  const t = c01((x - a) / (b - a || 1));
  return t * t * (3 - 2 * t);
};
function partAlpha(id, v, vis = visibility(v)) {
  const lc = id.toLowerCase();
  if (/^idle_(upper|lower)_[lr]$/.test(lc)) {
    const closed = 1 - ((lc.endsWith("_l") ? v.ParamEyeLOpen : v.ParamEyeROpen) ?? 1);
    return lc.startsWith("idle_upper") ? smoothRamp(closed, 0.01, 0.32) : smoothRamp(closed, 0.64, 0.96);
  }
  if (lc === "portrait_a") return smoothRamp(v.ParamMouthOpenY ?? 0, 0.08, 0.21);
  if (lc === "portrait_o") return smoothRamp(v.ParamMouthOpenY ?? 0, 0.21, 0.3) * smoothRamp(Math.max(v.ParamMouthFunnel ?? 0, v.ParamMouthPucker ?? 0), 0.32, 0.55);
  if (lc === "portrait_lid_l" || lc === "portrait_lid_r") {
    const left = lc.endsWith("_l");
    const open = (left ? v.ParamEyeLOpen : v.ParamEyeROpen) ?? 1;
    const wink = left ? 0 : (v.ParamEyeRSmile ?? 0) - (v.ParamEyeLSmile ?? 0);
    return Math.max(1 - smoothRamp(open, 0.29, 0.53), smoothRamp(wink, 0.42, 0.7));
  }
  const ax = v.ParamAngleX ?? 0;
  const ay = v.ParamAngleY ?? 0;
  if (lc === "nose_side_l") return smoothRamp(-ax, 9, 24) * 0.85;
  if (lc === "nose_side_r") return smoothRamp(ax, 9, 24) * 0.85;
  if (lc === "glasses_temple_r") return smoothRamp(-ax, 6, 18);
  if (lc === "glasses_temple_l") return smoothRamp(ax, 6, 18);
  if (lc === "face_shade_up") return ay >= 0 ? 0.06 + 0.58 * smoothRamp(ay, 0, 22) : 0.06 * (1 - smoothRamp(-ay, 0, 14));
  if (lc === "face_shade_l") return ax >= 0 ? 0.06 + 0.72 * smoothRamp(ax, 2, 26) : 0.06 * (1 - smoothRamp(-ax, 0, 12));
  if (lc === "face_shade_r") return ax <= 0 ? 0.06 + 0.72 * smoothRamp(-ax, 2, 26) : 0.06 * (1 - smoothRamp(ax, 0, 12));
  const r = faceRole(id);
  if (!r) return 1;
  switch (r.kind) {
    case "eyeClosed":
      return vis.closed[r.side] * (1 - vis.smile[r.side]);
    case "eyeSmile":
      return vis.smile[r.side];
    // sparkles only show on an open eye: a smiling or closed eye must not get a ghost of them on top
    case "eyeStarry":
      return vis.starry * Math.max(0, 1 - vis.closed[r.side] * 1.2) * (1 - vis.smile[r.side]);
    case "eyeCrease":
      return Math.max(0.28, 1 - vis.closed[r.side] * 0.7) * (1 - vis.smile[r.side]);
    case "eyeBase":
      return Math.max(0, 1 - Math.max(vis.closed[r.side] * 1.15, vis.smile[r.side]));
    case "mouthBase":
      return vis.mouthBase;
    case "mouthShut":
      return vis.mouthShut;
    case "mouthOpen":
      return vis.mouthOpen;
    case "mouthA":
      return vis.mouthA;
    case "mouthI":
      return vis.mouthI;
    case "mouthTeeth":
      return vis.mouthOpen * vis.teeth;
    case "mouthPout":
      return vis.mouthPout;
    case "mouthSmile":
      return vis.mouthSmile;
  }
}

// ../../live2d-studio/src/core/rig.ts
function depthOf(id) {
  const k = id.toLowerCase();
  if (k === "back_hair" || k.startsWith("back_hair_")) return 0.1;
  if (k.startsWith("twintail")) return 0.75;
  if (k.startsWith("cat_ear")) return -0.15;
  if (k.startsWith("ear_")) return 0.3;
  if (k === "face" || k === "face_base") return 0.5;
  if (k === "nose") return 0.7;
  if (k.startsWith("eye_")) return 0.95;
  if (k.startsWith("brow_")) return 1;
  if (k.startsWith("mouth")) return 0.9;
  if (k === "ahoge") return 1;
  if (k.startsWith("hair_side")) return 1.1;
  if (k === "front_hair" || k === "hair_bangs") return 1.2;
  return 0;
}
var HEAD_RE = /^(back_hair|twintail_[lr]|hair_|front_hair|ahoge|cat_ear|ear_|face|nose|glasses|eye_|brow_|mouth)/i;
function isHeadPart(id) {
  return HEAD_RE.test(id);
}
var SWAY = [
  { re: /^(front_hair(_[clr])?|hair_bangs)$/i, physics: "hair_front", name: "Front hair", gain: "ParamPhysicsGain", stiffness: 68, damping: 11.5, inertia: 5.5, idle: 0.2, weightPower: 1.5, manual: "ParamHairFront" },
  { re: /^back_hair$/i, physics: "hair_back", name: "Back hair", gain: "ParamPhysicsGain", stiffness: 46, damping: 9.2, inertia: 7.5, idle: 0.3, weightPower: 1.25, manual: "ParamHairBack" },
  { re: /^(twintail_l|hair_side_l)$/i, physics: "tail_l", name: "Twintail / side L", gain: "ParamTwintailSway", stiffness: 44, damping: 8.8, inertia: 8.5, idle: 0.35, weightPower: 1.15, manual: "ParamHairTailL" },
  { re: /^(twintail_r|hair_side_r)$/i, physics: "tail_r", name: "Twintail / side R", gain: "ParamTwintailSway", stiffness: 44, damping: 8.8, inertia: 8.5, idle: 0.35, weightPower: 1.15, manual: "ParamHairTailR" },
  { re: /^back_hair_low$/i, physics: "hair_back_low", name: "Back hair (tips)", gain: "ParamPhysicsGain", stiffness: 32, damping: 6.5, inertia: 10, idle: 0.45, weightPower: 1, manual: "" },
  { re: /^twintail_l_low$/i, physics: "tail_l_low", name: "Twintail L (tip)", gain: "ParamTwintailSway", stiffness: 26, damping: 5.5, inertia: 12, idle: 0.6, weightPower: 1, manual: "" },
  { re: /^twintail_r_low$/i, physics: "tail_r_low", name: "Twintail R (tip)", gain: "ParamTwintailSway", stiffness: 26, damping: 5.5, inertia: 12, idle: 0.6, weightPower: 1, manual: "" },
  { re: /^ahoge$/i, physics: "ahoge", name: "Ahoge", gain: "ParamPhysicsGain", stiffness: 110, damping: 10, inertia: 11, idle: 0.45, weightPower: 1, manual: "" },
  { re: /^skirt/i, physics: "skirt", name: "Skirt", gain: "ParamSkirtSway", stiffness: 60, damping: 7.5, inertia: 6, idle: 0.2, weightPower: 1, manual: "" },
  { re: /^(hip_pouch_ribbon_[lr]|ribbon_[lr]|ribbon_bow|strap_[lr])$/i, physics: "ribbon", name: "Ribbon / pouch", gain: "ParamSkirtSway", stiffness: 55, damping: 6.5, inertia: 8, idle: 0.35, weightPower: 1.2, manual: "" },
  { re: /^lanyard$/i, physics: "lanyard", name: "Lanyard / badge", gain: "ParamPhysicsGain", stiffness: 68, damping: 9.5, inertia: 4.5, idle: 0.12, weightPower: 1.25, manual: "" }
];
function buildMesh(part, detailed = false, spacing) {
  const { width: w, height: h, data } = part.image;
  const mouth = faceRole(part.id)?.kind.startsWith("mouth");
  const nose = part.id === "nose";
  const cols = spacing ? Math.min(250, Math.ceil(w / Math.max(1, spacing))) : detailed ? Math.min(250, Math.ceil(w / 5)) : mouth ? Math.max(10, Math.min(40, Math.round(w / 8))) : Math.max(nose ? 10 : 3, Math.min(28, Math.round(w / 22)));
  const rows = spacing ? Math.min(250, Math.ceil(h / Math.max(1, spacing))) : detailed ? Math.min(250, Math.ceil(h / 5)) : mouth ? Math.max(6, Math.min(40, Math.round(h / 5))) : Math.max(nose ? 10 : 3, Math.min(28, Math.round(h / 22)));
  const vertices = [];
  const uvs = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const u = c / cols * w;
      const v = r / rows * h;
      uvs.push(u, v);
      vertices.push(part.x + u, part.y + v);
    }
  }
  const triangles = [];
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(c / cols * w);
      const x1 = Math.min(w, Math.ceil((c + 1) / cols * w));
      const y0 = Math.floor(r / rows * h);
      const y1 = Math.min(h, Math.ceil((r + 1) / rows * h));
      let visible = false;
      for (let y = y0; y < y1 && !visible; y++) {
        for (let x = x0; x < x1; x++) {
          if (data[(y * w + x) * 4 + 3] > 8) {
            visible = true;
            break;
          }
        }
      }
      if (!visible) continue;
      const a = r * stride + c;
      const b = a + 1;
      const d = a + stride;
      const e = d + 1;
      triangles.push(a, b, d, b, e, d);
    }
  }
  return { cols, rows, vertices, uvs, triangles };
}
function buildPhysics(ids) {
  const defs = /* @__PURE__ */ new Map();
  for (const id of ids) {
    for (const r of SWAY) {
      if (r.re.test(id) && !defs.has(r.physics)) {
        const parent = r.physics.endsWith("_low") ? r.physics.replace(/_low$/, "") : void 0;
        defs.set(r.physics, { id: r.physics, name: r.name, gainParam: r.gain, stiffness: r.stiffness, damping: r.damping, inertia: r.inertia, idle: r.idle, ...parent ? { parent } : {} });
      }
    }
  }
  const all = [...ids];
  if (all.some((i) => /^arm_[lr]$/i.test(i))) defs.set("arm", { id: "arm", name: "Arms", gainParam: "ParamPhysicsGain", stiffness: 50, damping: 3.5, inertia: 10, idle: 0.3 });
  if (all.some((i) => /^cat_ear_/i.test(i))) defs.set("cat_ear", { id: "cat_ear", name: "Cat ears", gainParam: "ParamPhysicsGain", stiffness: 80, damping: 3.5, inertia: 14, idle: 0.4 });
  if (all.some((i) => /^(body|jacket_torso)$/i.test(i))) defs.set("bust", { id: "bust", name: "Bust", gainParam: "ParamBustSway", stiffness: 90, damping: 4, inertia: 1, idle: 0.02 });
  return [...defs.values()].sort((a, b) => Number(!!a.parent) - Number(!!b.parent));
}
function clippedByEyeball(id, parts) {
  const m = /^eye_([lr])_(iris|highlight\w*|starry)$/i.exec(id);
  if (!m) return false;
  const side = m[1].toLowerCase();
  const sclera = parts.find((q) => new RegExp(`^eye_${side}_sclera$`, "i").test(q.id));
  const me = parts.find((q) => q.id === id);
  if (!sclera || !me) return false;
  if (/starry/i.test(m[2]) && (me.image.width > sclera.image.width * 1.3 || me.image.height > sclera.image.height * 1.6)) return false;
  return true;
}
function buildRig(parts, layout, canvas) {
  const sorted = [...parts].sort((a, b) => a.z - b.z);
  const ids = sorted.map((p) => p.id);
  const idSet = new Set(ids.map((i) => i.toLowerCase()));
  const deformers = [
    { id: "headTurn", type: "headTurn", paramX: "ParamAngleX", paramY: "ParamAngleY", paramZ: "ParamAngleZ" },
    { id: "breath", type: "breath", param: "ParamBreath" },
    { id: "bodyRotate", type: "bodyRotate", paramX: "ParamBodyAngleX", paramZ: "ParamBodyAngleZ" }
  ];
  const own = {};
  const add = (partId, d) => {
    deformers.push(d);
    (own[partId] ??= []).push(d.id);
  };
  const hasBrows = ids.some((i) => /^brow_/i.test(i));
  const hasSeparateNeck = idSet.has("neck");
  const eyeUnion = { L: null, R: null };
  for (const p of sorted) {
    const r = faceRole(p.id);
    if (!r || r.kind !== "eyeBase" && r.kind !== "eyeStarry" && r.kind !== "eyeCrease") continue;
    const u = eyeUnion[r.side] ?? { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    u.x0 = Math.min(u.x0, p.x);
    u.y0 = Math.min(u.y0, p.y);
    u.x1 = Math.max(u.x1, p.x + p.image.width);
    u.y1 = Math.max(u.y1, p.y + p.image.height);
    eyeUnion[r.side] = u;
  }
  for (const p of sorted) {
    const id = p.id;
    const k = id.toLowerCase();
    const role = faceRole(id);
    if (hasSeparateNeck ? /^neck$/i.test(id) : /^(body|body_inner)$/i.test(id)) add(id, { id: `neck_${id}`, type: "neck" });
    if (role && (role.kind === "eyeBase" || role.kind === "eyeStarry" || role.kind === "eyeCrease")) {
      const u = eyeUnion[role.side];
      const aperture = parts.find((q) => q.id.toLowerCase() === `eye_${role.side.toLowerCase()}_sclera`);
      const eyeW = aperture ? Math.min(aperture.image.width, 1.7 * aperture.image.height) : u.x1 - u.x0;
      const pivot = aperture ? { x: aperture.x + aperture.image.width / 2, y: aperture.y + aperture.image.height * (layout.lidMeet ?? 0.5) } : { x: (u.x0 + u.x1) / 2, y: u.y0 + (u.y1 - u.y0) * 0.45 };
      const whole = /^eye_[lr]$/i.test(id);
      const gazeGain = whole || /iris|highlight|starry/.test(k) ? 1 : 0;
      add(id, {
        id: `eye_${id}`,
        type: "eyeOpen",
        param: `ParamEye${role.side}Open`,
        smile: `ParamEye${role.side}Smile`,
        gazeX: "ParamEyeBallX",
        gazeY: "ParamEyeBallY",
        brow: hasBrows ? "" : "ParamBrowY",
        masked: clippedByEyeball(id, parts),
        jelly: /highlight/i.test(id),
        part: id,
        pivot,
        eyeW,
        gazeGain
      });
    } else if (role && role.kind === "mouthBase") {
      add(id, { id: `m_${id}`, type: "mouthOpen", param: "ParamMouthOpenY", part: "mouth" });
    } else if (role && (role.kind === "mouthOpen" || role.kind === "mouthA" || role.kind === "mouthI" || role.kind === "mouthTeeth" || role.kind === "mouthPout" || role.kind === "mouthSmile")) {
      const kind = role.kind === "mouthPout" ? "o" : role.kind === "mouthSmile" || role.kind === "mouthI" ? "smile" : "open";
      add(id, { id: `mv_${id}`, type: "mouthVariant", param: "ParamMouthOpenY", kind });
    } else if (/^brow_/i.test(id)) {
      const cxp = p.x + p.image.width / 2;
      add(id, { id: `brow_${id}`, type: "brow", y: "ParamBrowY", angle: "ParamBrowAngle", sign: cxp < layout.axisX ? 1 : -1 });
    } else if (/^cat_ear_[lr]$/i.test(id)) {
      add(id, { id: `ear_${id}`, type: "catEar", physics: "cat_ear", sign: p.x + p.image.width / 2 > layout.axisX ? 1 : -1 });
    } else if (/^arm_[lr]$/i.test(id)) {
      add(id, { id: `arm_${id}`, type: "armSwing", ...p.heldProp ? { heldProp: true } : {}, param: `ParamArm${id.slice(-1).toUpperCase()}`, sign: p.x + p.image.width / 2 > layout.axisX ? -1 : 1, physics: "arm" });
    }
    for (const r of SWAY) {
      if (r.re.test(id)) add(id, { id: `sway_${id}`, type: "hairSway", physics: r.physics, manual: r.manual, part: id, weightPower: r.weightPower });
    }
    const low = /^(.+)_low$/i.exec(id);
    if (low && idSet.has(low[1].toLowerCase())) (own[id] ??= []).push(`sway_${ids.find((i) => i.toLowerCase() === low[1].toLowerCase())}`);
    if (/^(body|jacket_torso)$/i.test(id) && !(k === "body" && idSet.has("jacket_torso"))) add(id, { id: `bust_${id}`, type: "bust", physics: "bust", part: id });
  }
  const idleChannels = /* @__PURE__ */ new Set();
  const rigParts = sorted.map((p) => {
    const head = p.head ?? isHeadPart(p.id);
    const chain = [...own[p.id] ?? []];
    if (head) chain.push("headTurn");
    chain.push("breath", "bodyRotate");
    const idle = layout.idle?.layers[p.id];
    const channels = Object.keys(idle?.offsets ?? {});
    for (const channel of channels) idleChannels.add(channel);
    const bw = p.image.width;
    const bh = p.image.height;
    const role = faceRole(p.id);
    const centred = !!role || /^brow_/i.test(p.id);
    const anchor = p.pivot ?? (centred ? { x: p.x + bw / 2, y: p.y + bh / 2 } : { x: p.x + bw / 2, y: p.y + bh * 0.04 });
    return {
      id: p.id,
      name: PART_NAMES[p.id] ?? p.name ?? p.id,
      texture: `parts/${p.id}.png`,
      bounds: { x: p.x, y: p.y, w: bw, h: bh },
      z: p.z,
      depth: p.depth ?? depthOf(p.id),
      ...p.blend ? { blend: p.blend } : {},
      anchor,
      mesh: buildMesh(p, layout.breathOnly?.interactive && p.head, idle?.spacing),
      deformers: idle ? channels.map((key) => "idle:" + key) : layout.breathOnly ? ["breath"] : chain,
      head,
      ...p.nameZh ? { nameZh: p.nameZh } : {},
      ...p.group ? { group: p.group } : {}
    };
  });
  for (const channel of idleChannels) deformers.push({ id: "idle:" + channel, type: "idle", channel });
  return {
    format: "lobehub-live2d-studio/rig@1",
    generator: "lobehub-live2d-studio",
    canvas,
    layout,
    parameters: PARAMS,
    parts: rigParts,
    deformers,
    physics: buildPhysics(ids)
  };
}

// ../../live2d-studio/src/core/zip.ts
var PART_ALIASES = {
  back_hair: ["back_hair", "backhair", "hair_back", "rear_hair", "back-hair", "\u540E\u53D1", "\u5F8C\u9AEA"],
  twintail_l: ["twintail_l", "twintail_left", "tail_l", "twin_l", "ponytail_l", "twintaill", "\u53CC\u9A6C\u5C3El", "\u30C4\u30A4\u30F3\u30C6l"],
  twintail_r: ["twintail_r", "twintail_right", "tail_r", "twin_r", "ponytail_r", "twintailr", "\u53CC\u9A6C\u5C3Er", "\u30C4\u30A4\u30F3\u30C6r"],
  body: ["body", "torso", "clothes", "body_skirt", "\u8EAB\u4F53", "\u4F53"],
  face: ["face", "head", "face_base", "skin", "\u8138", "\u9854"],
  eye_l: ["eye_l", "eyel", "left_eye", "eye_left", "eyes_l", "\u5DE6\u773C", "\u5DE6\u76EE"],
  eye_r: ["eye_r", "eyer", "right_eye", "eye_right", "eyes_r", "\u53F3\u773C", "\u53F3\u76EE"],
  mouth: ["mouth", "lips", "mouse", "\u5634", "\u53E3"],
  front_hair: ["front_hair", "fronthair", "hair_front", "bangs", "fringe", "\u524D\u53D1", "\u524D\u9AEA"]
};
function resolvePartId(fileName) {
  const stem = fileName.split("/").pop().replace(/\.[a-z0-9]+$/i, "").toLowerCase().replace(/[\s.]+/g, "_");
  for (const id of PART_IDS) {
    if (PART_ALIASES[id].includes(stem)) return id;
  }
  const stripped = stem.replace(/^\d+[_-]?/, "");
  for (const id of PART_IDS) {
    if (PART_ALIASES[id].includes(stripped)) return id;
  }
  return null;
}
function trimTransparent(img) {
  let x0 = img.width;
  let y0 = img.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const out = createImage(w, h);
  for (let y = 0; y < h; y++) {
    const si = ((y + y0) * img.width + x0) * 4;
    out.data.set(img.data.subarray(si, si + w * 4), y * w * 4);
  }
  return { image: out, dx: x0, dy: y0 };
}
function assembleLayered(entries, manifest) {
  const warnings = [];
  const parts = [];
  const seen = /* @__PURE__ */ new Set();
  if (manifest) {
    for (const m of manifest.parts) {
      const e = entries.find((en) => en.name.split("/").pop() === m.file.split("/").pop());
      if (!e) {
        warnings.push(`manifest part ${m.id}: file ${m.file} not found`);
        continue;
      }
      parts.push({ id: m.id, name: PART_NAMES[m.id] ?? m.name ?? m.id, image: e.image, x: m.x, y: m.y, z: m.z ?? PART_Z[m.id] ?? 10, ...m.blend === "multiply" ? { blend: m.blend } : {}, ...m.depth !== void 0 ? { depth: m.depth } : {}, ...m.head !== void 0 ? { head: m.head } : {}, ...m.heldProp === true ? { heldProp: true } : {}, ...m.pivot ? { pivot: { x: m.pivot[0], y: m.pivot[1] } } : {}, ...m.nameZh ? { nameZh: m.nameZh } : {}, ...m.group ? { group: m.group } : {} });
      seen.add(m.id);
    }
    return { parts, canvas: manifest.canvas, layout: manifest.layout, warnings };
  }
  const sizes = new Set(entries.map((e) => `${e.image.width}x${e.image.height}`));
  if (sizes.size > 1) {
    throw new Error("Layered PNGs without manifest.json must all share the same canvas size");
  }
  const first = entries[0];
  if (!first) throw new Error("No PNG files found");
  for (const e of entries) {
    const id = resolvePartId(e.name);
    if (!id) {
      warnings.push(`ignored ${e.name} (unknown part name)`);
      continue;
    }
    if (seen.has(id)) {
      warnings.push(`ignored ${e.name} (duplicate ${id})`);
      continue;
    }
    const t = trimTransparent(e.image);
    if (!t) {
      warnings.push(`ignored ${e.name} (empty)`);
      continue;
    }
    seen.add(id);
    parts.push({ id, name: PART_NAMES[id], image: t.image, x: t.dx, y: t.dy, z: PART_Z[id] });
  }
  if (!parts.length) throw new Error("No recognisable part names (expected face.png, front_hair.png, eye_l.png \u2026)");
  return { parts, canvas: { width: first.image.width, height: first.image.height }, warnings };
}

// ../../live2d-studio/src/core/effects.ts
var NONE = { led: 0, sparkle: 0 };
function partEffects(id, v) {
  const k = id.toLowerCase();
  if (k.startsWith("cat_ear")) return { led: Math.max(0, ((v.ParamCatEarGlow ?? 0.9) - 0.45) * 0.95), sparkle: 0 };
  if (/highlight|starry/.test(k)) {
    const smile = ((v.ParamEyeLSmile ?? 0) + (v.ParamEyeRSmile ?? 0)) * 0.35;
    return { led: 0, sparkle: 0.7 + smile + (v.ParamEyeStarry ?? 0) * 0.45 };
  }
  return NONE;
}

// ../../live2d-studio/src/core/deform.ts
var DEG = Math.PI / 180;
function makeCtx(rig, v, phys = {}, opts = {}) {
  const L = rig.layout;
  if (L.turnScale) v = { ...v, ParamAngleX: (v.ParamAngleX ?? 0) * L.turnScale[0], ParamAngleY: (v.ParamAngleY ?? 0) * L.turnScale[1] };
  return {
    rig,
    v,
    phys,
    deformerById: new Map(rig.deformers.map((d) => [d.id, d])),
    S: L.face.w,
    axis: L.axisX,
    neckY: L.neckY,
    bottomY: L.bounds.y + L.bounds.h,
    hipY: L.bounds.y + L.bounds.h * 0.85,
    jumpPx: (v._jump ?? 0) * L.face.w * 0.12,
    stencil: !!opts.stencil,
    depth3d: opts.depth3d ?? true,
    kf: rig.keyforms ? new KeyformFrame(rig.keyforms, v) : null,
    separateNeck: rig.parts.some((p) => p.id === "neck")
  };
}
function rot(x, y, px, py, deg, out) {
  const a = deg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const dx = x - px;
  const dy = y - py;
  out[0] = px + dx * c - dy * s;
  out[1] = py + dx * s + dy * c;
}
function openingAt(ctx, a, x) {
  if (a.corner === void 0) return a;
  const m = ctx.rig.layout.mouth;
  const arch = 1 - Math.min(1, ((x - m.x - m.w / 2) / (m.w / 2)) ** 2);
  const at = (y) => a.corner + (y - a.corner) * arch;
  return { seam: at(a.seam), top: at(a.top), bottom: at(a.bottom) };
}
function restGap(ctx, a) {
  const base = ctx.rig.keyforms?.parts.mouth?.aperture;
  return base ? Math.min(1, (base.bottom - base.top) / (a.bottom - a.top)) : 0;
}
var clamp01 = (n) => n < 0 ? 0 : n > 1 ? 1 : n;
function applyDeformer(ctx, d, part, x, y, out, vz = null) {
  const { v, S, axis } = ctx;
  const b = part.bounds;
  out[0] = x;
  out[1] = y;
  switch (d.type) {
    case "eyeOpen": {
      const smile = d.smile ? clamp01(v[d.smile] ?? 0) : 0;
      const o = Math.max(0.04, clamp01(v[d.param] ?? 1) * (1 - 0.35 * smile));
      const pivotY = d.pivot ? d.pivot.y : b.y + b.h * 0.45;
      const keepIris = d.masked && ctx.stencil && ctx.kf?.has(part.id);
      out[1] = keepIris ? y : pivotY + (y - pivotY) * o;
      const g = d.gazeGain ?? 1;
      const ew = d.eyeW ?? b.w;
      const reach = d.masked && ctx.stencil ? 0.2 : 0.09;
      const gaze = v[d.gazeX] ?? 0;
      const scaleX = ctx.rig.layout.gazeScaleX?.[gaze < 0 ? 0 : 1] ?? 1;
      out[0] = x + gaze * reach * ew * g * scaleX;
      out[1] += (v[d.gazeY] ?? 0) * -reach * (d.eyeW ? d.eyeW * 0.5 : b.h) * g;
      if (d.jelly) {
        out[0] += (v._jellyX ?? 0) * ew;
        out[1] += (v._jellyY ?? 0) * ew;
      }
      if (d.brow) out[1] -= (v[d.brow] ?? 0) * 0.06 * b.h;
      return;
    }
    case "brow": {
      const dy = (v[d.y] ?? 0) * -0.9 * b.h;
      const ang = (v[d.angle] ?? 0) * 12 * d.sign;
      rot(x, y + dy, b.x + b.w / 2, b.y + b.h / 2 + dy, ang, out);
      return;
    }
    case "neck": {
      const L = ctx.rig.layout;
      const isSeparate = part.id.toLowerCase() === "neck";
      const top = L.neckY - L.face.h * (isSeparate ? 0.14 : 0.05);
      const bottom = L.neckY + L.face.h * (isSeparate ? 0.3 : 0.12);
      const k = Math.max(0, Math.min(1, (bottom - y) / Math.max(1, bottom - top)));
      const w = k * k * (3 - 2 * k);
      if (w <= 0) return;
      const az = (v.ParamAngleZ ?? 0) * (L.tiltScale ?? 1);
      const yaw = Math.max(-35, Math.min(35, v.ParamAngleX ?? 0)) * DEG;
      const pitch = Math.max(-25, Math.min(25, v.ParamAngleY ?? 0)) * DEG;
      const Rx = Math.max(1, L.face.w * 0.56);
      let colW = 1;
      if (!isSeparate) {
        const cxN = Math.abs(x - axis) / Math.max(1, L.face.w * 0.34);
        colW = cxN >= 1 ? 0 : (1 - cxN * cxN) * (1 - cxN * cxN);
      }
      const neckDx = Rx * (isSeparate ? 0.22 : 0.24) * Math.sin(yaw) * w * colW;
      const neckDy = -Rx * (isSeparate ? 0.34 : 0.45) * Math.sin(pitch) * w * colW;
      rot(x + neckDx, y + neckDy, axis, bottom, az * (isSeparate ? 0.42 : 0.45) * w, out);
      return;
    }
    case "catEar": {
      const bounce = v.ParamCatEarBounce ?? 0;
      const smile = ((v.ParamEyeLSmile ?? 0) + (v.ParamEyeRSmile ?? 0)) * 0.5;
      const rad = ((ctx.phys[d.physics] ?? 0) * 0.014 + smile * 0.12 + bounce * 0.17) * d.sign;
      const px = b.x + b.w / 2;
      const py = b.y + b.h * 0.95;
      rot(x, py + (y - py) * (1 + bounce * 0.055), px, py, rad / DEG, out);
      return;
    }
    case "armSwing": {
      const rad = d.sign * ((v[d.param] ?? 0) * 0.25 + ((v.ParamBreath ?? 0) - 0.5) * 0.048) + 0.25 * (v.ParamBodyAngleZ ?? 0) * DEG + (ctx.phys[d.physics] ?? 0) * 0.012 * d.sign;
      let gain = 1;
      if (d.heldProp) {
        const rx = Math.max(1, Math.min(0.5 * S, 0.3 * b.w));
        const ry = Math.max(1, Math.min(0.76 * S, 0.21 * b.h));
        const r = Math.hypot((x - part.anchor.x) / rx, (y - part.anchor.y) / ry);
        const t = clamp01((r - 1) / 0.55);
        gain = 0.32 * t * t * (3 - 2 * t);
      }
      rot(x, y, part.anchor.x, part.anchor.y, gain * rad / DEG, out);
      return;
    }
    case "mouthOpen": {
      const painted = ctx.rig.keyforms?.parts[part.id]?.aperture;
      if (painted) {
        const gap = openingAt(ctx, painted, x);
        const next = ctx.rig.keyforms?.parts.mouth_open?.aperture;
        const a = next && openingAt(ctx, next, x);
        const shut = clamp01(v.ParamMouthClose ?? 0) * 0.95;
        const grow = next ? clamp01(v[d.param] ?? 0) * (1 - restGap(ctx, next)) : 0;
        const inner = Math.max(gap.top, Math.min(gap.bottom, y));
        const t = (inner - gap.top) / Math.max(1e-3, gap.bottom - gap.top);
        const apart = a ? ((a.top - a.seam) * (1 - t) + (a.bottom - a.seam) * t) * grow * (1 - shut) : 0;
        out[1] = y + (gap.seam - inner) * shut + apart;
        return;
      }
      if (ctx.rig.keyforms?.parts.mouth_open?.aperture) return;
      const m = clamp01(v[d.param] ?? 0);
      const pivotY = b.y + b.h * 0.3;
      out[1] = pivotY + (y - pivotY) * (1 + m * 1.5);
      out[0] = b.x + b.w / 2 + (x - (b.x + b.w / 2)) * (1 - m * 0.08);
      return;
    }
    case "mouthVariant": {
      const m = clamp01(v[d.param] ?? 0);
      const a = ctx.rig.keyforms?.parts[part.id]?.aperture;
      if (a) {
        const local = openingAt(ctx, a, x);
        const inner = Math.max(local.top, Math.min(local.bottom, y));
        const rest = restGap(ctx, a) * (1 - clamp01(v.ParamMouthClose ?? 0));
        out[1] = y + (local.seam - inner) * (1 - Math.max(0.05, rest + (1 - rest) * m));
        const lips = ctx.rig.keyforms?.parts;
        if (lips?.mouth_open?.aperture && lips.mouth_o?.aperture) {
          const round = paintedLipRounding(v);
          const dx = x - (b.x + b.w / 2);
          const scale = d.kind === "o" ? 1 + 0.55 * (1 - round) : 1 - 0.5 * round;
          out[0] = x + dx * (scale - 1);
          if (d.kind === "open") out[1] += (dx / b.w) ** 2 * 1.7 * round * m * (a.bottom - a.top);
        }
        return;
      }
      const pivotY = b.y + b.h * 0.15;
      const sy = d.kind === "open" ? 0.7 + 0.4 * m : d.kind === "o" ? 0.9 + 0.15 * m : 1;
      out[1] = pivotY + (y - pivotY) * sy;
      return;
    }
    case "hairSway": {
      const ang = (ctx.phys[d.physics] ?? 0) + (v[d.manual] ?? 0) * 12;
      const t = Math.max(0, Math.min(1, (y - part.anchor.y) / Math.max(1, b.h)));
      const w = Math.pow(t, d.weightPower);
      rot(x, y, part.anchor.x, part.anchor.y, ang * w, out);
      return;
    }
    case "bust": {
      const chestY = b.y + b.h * 0.2;
      const k = (y - chestY) / (b.h * 0.18);
      const w = Math.exp(-k * k);
      out[1] = y + (ctx.phys[d.physics] ?? 0) * S * 0.03 * w;
      return;
    }
    case "keyform": {
      ctx.kf?.apply(part.id, x, y, out);
      return;
    }
    case "headTurn": {
      const L = ctx.rig.layout;
      const faceCX = L.face.x + L.face.w * 0.5;
      const headCY = L.face.y + L.face.h * 0.48;
      const Rx = Math.max(1, L.face.w * 0.56);
      const Ry = Math.max(1, L.face.h * 0.56);
      const keyed = !!ctx.kf?.has(part.id);
      const yaw = keyed ? 0 : Math.max(-40, Math.min(40, v[d.paramX] ?? 0)) * DEG;
      const pitch = keyed ? 0 : Math.max(-30, Math.min(30, v[d.paramY] ?? 0)) * DEG;
      const az = (v[d.paramZ] ?? 0) * (L.tiltScale ?? 1);
      const dep = part.depth;
      const dx = x - faceCX;
      const dy = y - headCY;
      const ux = Math.max(-1.6, Math.min(1.6, dx / Rx));
      const uy = Math.max(-1.6, Math.min(1.6, dy / Ry));
      const cylX = Math.exp(-0.55 * ux * ux);
      const cylY = Math.exp(-0.45 * uy * uy);
      const isRear = dep <= 0.15;
      const isEar = dep > 0.15 && dep <= 0.35;
      const zYaw = isRear ? -Rx * (0.48 + 0.12 * cylX) : isEar ? -Rx * 0.22 : Rx * (0.76 * cylX - 0.08 + (dep - 0.5) * 0.5);
      const zPitch = isRear ? -Rx * 0.38 * (0.55 + 0.45 * cylY) : Rx * (0.38 + 0.22 * cylY + (dep - 0.5) * 0.42);
      const psi = yaw * 1.05;
      const sy = Math.sin(psi);
      const cy = Math.cos(psi);
      const sp = Math.sin(pitch);
      const baseCos = 1 - 0.26 * (1 - cy);
      const perspShift = Math.max(-0.18, Math.min(0.18, -(dx * sy) / (Rx * 4)));
      const x1 = (dx * baseCos * (1 + perspShift) + zYaw * sy) * (1 + uy * sp * 0.03);
      const pitchCompressY = Math.cos(pitch * 0.52);
      const y2 = dy * pitchCompressY - zPitch * sp;
      const nx = faceCX + x1;
      const ny = headCY + y2;
      rot(nx, ny, axis, ctx.neckY, az * (isRear ? 0.72 : 1), out);
      return;
    }
    case "breath": {
      const br = clamp01(v[d.param] ?? 0);
      const portrait = ctx.rig.layout.breathOnly;
      if (portrait) {
        const t = clamp01((y - ctx.neckY) / Math.max(1, portrait.waistY - ctx.neckY));
        const lift = 1 - t * t * (3 - 2 * t);
        const chest = 16 * t * t * (1 - t) * (1 - t);
        const reach = clamp01(1 - Math.abs(x - axis) / Math.max(1, ctx.S * 1.6));
        if (portrait.interactive) {
          const scale = ctx.S;
          const roll = (v._gestureRoll ?? 0) * DEG * 0.28;
          const cup = clamp01((axis - x) / scale - 0.35);
          const wind = (v.ParamWind ?? 0) * clamp01((ctx.neckY - y) / scale);
          out[0] += lift * ((ctx.neckY - y) * roll + wind * scale * 0.032);
          out[1] += lift * ((x - axis) * roll - (v._gesturePitch ?? 0) * scale * 3e-3 - cup * (v.ParamArmL ?? 0) * scale * 0.064 - ctx.jumpPx * 0.35);
          if (part.head && !part.id.startsWith("portrait_lid_")) {
            posePortraitFace(ctx, x, y, out, part.id === "portrait_a" || part.id === "portrait_o");
          }
        }
        const amount = portrait.rise * br;
        out[1] -= amount * (lift + 0.66 * chest * reach);
        out[0] += amount * chest * reach * (x - axis) / Math.max(1, ctx.S);
        return;
      }
      if (part.head ?? isHeadPart(part.id)) {
        out[1] = y - (ctx.bottomY - ctx.neckY) * 0.014 * br;
      } else {
        out[1] = ctx.bottomY + (y - ctx.bottomY) * (1 + 0.014 * br);
        out[0] = axis + (x - axis) * (1 + 6e-3 * br);
      }
      return;
    }
    case "bodyRotate": {
      const bx = Math.max(-12, Math.min(12, v[d.paramX] ?? 0));
      const bz = v[d.paramZ] ?? 0;
      rot(x, y, axis, ctx.hipY, bz * 0.4, out);
      if (Math.abs(bx) > 1e-4) {
        const phi = bx * 2.1 * DEG;
        const sb = Math.sin(phi);
        const cb = Math.cos(phi);
        const Rb = Math.max(1, S * 1.12);
        const isHead = part.head ?? isHeadPart(part.id);
        if (isHead || part.id.toLowerCase() === "neck") {
          out[0] += Rb * (ctx.separateNeck ? 0.4 : 0.18) * sb;
        } else {
          const hSpan = Math.max(1, ctx.hipY - ctx.neckY);
          const tUpper = clamp01((ctx.hipY - out[1]) / (hSpan * 0.65));
          const wUpper = 0.22 + 0.78 * tUpper * tUpper * (3 - 2 * tUpper);
          const dxb = out[0] - axis;
          const uxb = Math.max(-1.6, Math.min(1.6, dxb / Rb));
          const loose = part.id === "lanyard" ? clamp01((y - b.y) / S) : 1;
          const extraZ = part.depth > 0 ? part.depth * Rb * 0.24 * loose : 0;
          const zb = Rb * 0.52 * Math.exp(-0.55 * uxb * uxb) + extraZ;
          const rx = dxb * cb + zb * sb;
          const rz = -dxb * sb + zb * cb;
          const pBody = Math.max(0.9, Math.min(1.1, (Rb * 8.5 - zb) / (Rb * 8.5 - rz)));
          const targetX = axis + rx * pBody;
          out[0] += (targetX - out[0]) * wUpper;
          out[1] += -dxb * sb * 0.045 * wUpper;
        }
      }
      out[1] -= ctx.jumpPx;
      return;
    }
  }
}
var tmp = [0, 0];
function transformPoint(ctx, part, x, y, out = [0, 0], vz = null) {
  const idle = ctx.rig.layout.idle?.layers[part.id];
  if (idle) return idlePoint(part, idlePositions(part, idle, ctx.v), x, y, out);
  let cx = x;
  let cy = y;
  for (const id of part.deformers) {
    const d = ctx.deformerById.get(id);
    if (!d) continue;
    applyDeformer(ctx, d, part, cx, cy, tmp, vz);
    cx = tmp[0];
    cy = tmp[1];
  }
  const separate = part.id === "neck";
  if (separate || part.id === "face" && ctx.rig.layout.collarY) {
    const torso = ctx.rig.parts.find((p) => p.id === "body");
    const collar = separate ? torso?.bounds.y : ctx.rig.layout.collarY;
    const top = separate ? part.bounds.y : ctx.neckY;
    if (torso && collar && collar > top && y > top) {
      const t = clamp01((y - top) / (collar - top));
      const w = t * t * (3 - 2 * t);
      transformPoint(ctx, torso, x, y, out, vz);
      cx += (out[0] - cx) * w;
      cy += (out[1] - cy) * w;
    }
  }
  out[0] = cx;
  out[1] = cy;
  return out;
}
function deformPart(ctx, part, into) {
  const idle = ctx.rig.layout.idle?.layers[part.id];
  if (idle) return idlePositions(part, idle, ctx.v, into);
  const src = part.mesh.vertices;
  const depths = ctx.depth3d ? part.mesh.depths : void 0;
  const out = into && into.length === src.length ? into : new Float32Array(src.length);
  const p = [0, 0];
  for (let i = 0; i < src.length; i += 2) {
    const vz = depths ? depths[i >> 1] : null;
    transformPoint(ctx, part, src[i], src[i + 1], p, vz);
    out[i] = p[0];
    out[i + 1] = p[1];
  }
  return out;
}
function posePortraitFace({ rig: { layout }, v }, x, y, out, painted) {
  const m = layout.mouth;
  const u = (x - m.x) / m.w - 0.5;
  const dy = y - m.y - m.h * 0.5 + u * m.w * 0.25;
  const fade = Math.max(0, 1 - u * u - (dy / m.h) ** 2) ** 2;
  if (fade) {
    const smile = (v.ParamMouthForm ?? 0.25) - 0.25;
    const open = v.ParamMouthOpenY ?? 0;
    out[0] += fade * m.w * u * (0.24 * smile - 0.36 * (v.ParamMouthFunnel ?? 0));
    out[1] += fade * m.h * ((painted ? (open - 0.66) * 0.29 : 0.16 * open) * Math.tanh((dy + 3) / 6) - smile * u * u * 1.35);
  }
  for (const left of [true, false]) {
    const b = left ? layout.eyeL : layout.eyeR;
    const dx = (x - b.x) / b.w - 0.5;
    const h = (y - b.y + dx * b.w * 0.4) / b.h - 0.5;
    const weight = Math.max(0, 1 - (dx / 0.65) ** 2 - (h / 0.73) ** 2) ** 2;
    const brow = Math.max(0, 1 - dx * dx * 2 - ((h + 0.94) / 0.59) ** 2) ** 2;
    out[1] -= brow * b.h * (0.14 * (v.ParamBrowY ?? 0) + dx * (left ? -1 : 1) * 0.25 * (v.ParamBrowAngle ?? 0));
    if (!weight) continue;
    const smile = (left ? v.ParamEyeLSmile : v.ParamEyeRSmile) ?? 0;
    const open = (left ? v.ParamEyeLOpen : v.ParamEyeROpen) ?? 1;
    const wink = left ? 0 : clamp01((smile - (v.ParamEyeLSmile ?? 0)) * 1.2);
    const closure = Math.max(wink, 1 - open, smile * 0.24);
    out[0] += weight * b.w * 0.075 * (v.ParamEyeBallX ?? 0);
    out[1] -= weight * b.h * (0.07 * (v.ParamEyeBallY ?? 0) + h * closure * 0.68 + smile * 0.045);
  }
}

// ../../live2d-studio/src/render/passes.ts
var SIDE_REF = { l: 1, r: 2 };
var BANG_RE = /^(front_hair(_[clr])?|hair_bangs)$/i;
var OVERLAY_LASH_ALPHA = 0.28;
var OVERLAY_BROW_ALPHA = 0.68;
function planPasses(parts) {
  const plan = { scleraRef: /* @__PURE__ */ new Map(), clipTo: /* @__PURE__ */ new Map(), face: null, bangs: [], overlay: /* @__PURE__ */ new Map() };
  for (const p of parts) {
    const m = /^eye_([lr])_sclera$/i.exec(p.id);
    if (m) plan.scleraRef.set(p.id, SIDE_REF[m[1].toLowerCase()]);
  }
  for (const p of parts) {
    const m = /^eye_([lr])_(iris|highlight\w*|starry)$/i.exec(p.id);
    if (!m) continue;
    const side = m[1].toLowerCase();
    const sclera = parts.find((q) => new RegExp(`^eye_${side}_sclera$`, "i").test(q.id));
    if (!sclera) continue;
    if (/starry/i.test(m[2]) && (p.bounds.w > sclera.bounds.w * 1.3 || p.bounds.h > sclera.bounds.h * 1.6)) continue;
    plan.clipTo.set(p.id, SIDE_REF[side]);
  }
  const neck = parts.find((p) => /^neck$/i.test(p.id));
  const chinShadow = parts.find((p) => /^chin_shadow$/i.test(p.id));
  if (neck && chinShadow && chinShadow.z > neck.z) {
    plan.scleraRef.set(neck.id, 4);
    plan.clipTo.set(chinShadow.id, 4);
  }
  const face = parts.find((p) => /^(face|face_base)$/i.test(p.id));
  const hasDedicatedShadow = parts.some((p) => /^hair_shadow$/i.test(p.id));
  const bangs = parts.filter((p) => BANG_RE.test(p.id));
  if (face && !hasDedicatedShadow && bangs.length && bangs.every((b) => b.z > face.z)) {
    plan.face = face.id;
    plan.bangs = bangs.map((b) => b.id);
  }
  const faceShades = face ? parts.filter((p) => /^face_shade_/i.test(p.id) && p.z > face.z) : [];
  if (face && faceShades.length) {
    if (plan.face !== face.id) plan.scleraRef.set(face.id, 3);
    for (const s of faceShades) plan.clipTo.set(s.id, 3);
  }
  const topHairZ = Math.max(-Infinity, ...parts.filter((p) => /^(front_hair(_[clr])?|hair_bangs|hair_side_[lr])$/i.test(p.id)).map((p) => p.z));
  for (const p of parts) {
    const isLash = /^eye_[lr]_(lashes_upper|lashes)$/i.test(p.id);
    const isBrow = /^brow_[lr]$/i.test(p.id);
    if ((isLash || isBrow) && p.z < topHairZ) plan.overlay.set(p.id, isBrow ? OVERLAY_BROW_ALPHA : OVERLAY_LASH_ALPHA);
  }
  return plan;
}
function shadowOffset(v, faceW) {
  const ax = (v.ParamAngleX ?? 0) / 30;
  const ay = (v.ParamAngleY ?? 0) / 30;
  return [ax * faceW * 0.025, faceW * 0.03 + ay * faceW * 0.02];
}

// ../../live2d-studio/src/render/types.ts
function fitViewFor(rig, cssW, cssH) {
  if (!rig) return { scale: 1, tx: 0, ty: 0 };
  const b = rig.layout.bounds;
  const pad = 0.86;
  const scale = Math.min(cssW * pad / b.w, cssH * pad / b.h);
  return { scale, tx: cssW / 2 - (b.x + b.w / 2) * scale, ty: cssH / 2 - (b.y + b.h / 2) * scale };
}

// ../../live2d-studio/src/render/gl.ts
var VS = `#version 300 es
in vec2 aPos; in vec2 aUv;
uniform vec2 uRes; uniform vec3 uView; uniform vec2 uOff;
out vec2 vUv;
void main(){
  vec2 p = (aPos + uOff) * uView.x + uView.yz;
  vec2 c = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
  vUv = aUv;
}`;
var FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uAlpha; uniform float uLed; uniform float uSpark; uniform float uCut; uniform float uShadow; uniform vec3 uShadowTint;
out vec4 o;
void main(){
  vec4 c = texture(uTex, vUv);
  if (c.a < uCut) discard; // stencil writers only mark pixels that are really there
  if (uShadow > 0.5) { float sa = c.a * uAlpha; o = vec4(uShadowTint * sa, sa); return; } // bangs cast-shadow tint
  if (uLed > 0.001) { // emissive cyan / lime LED glow (cat ears)
    float cyan = smoothstep(0.34, 0.85, c.b) * smoothstep(0.24, 0.75, c.g);
    float lime = smoothstep(0.42, 0.85, c.g) * (1.0 - smoothstep(0.35, 0.75, c.r * 0.5));
    c.rgb += vec3(0.08, 0.30, 0.45) * cyan * uLed * 0.7;
    c.rgb += vec3(0.20, 0.46, 0.09) * lime * uLed * 0.7;
    c.rgb = min(c.rgb, vec3(1.0));
  }
  if (uSpark > 0.001) c.rgb = min(vec3(1.0), c.rgb * (1.0 + uSpark * 0.32)); // eye sparkle boost
  o = c * uAlpha;
}`;
var FS_LINE = `#version 300 es
precision mediump float;
uniform vec4 uColor; out vec4 o;
void main(){ o = uColor; }`;
var VS_MORPH = `#version 300 es
in vec2 aPos; in vec2 aUvF; in vec2 aUvH; in vec2 aUvV;
uniform vec2 uRes; uniform vec3 uView;
out vec2 vUvF; out vec2 vUvH; out vec2 vUvV;
void main(){
  vec2 p = aPos * uView.x + uView.yz;
  vec2 c = p / uRes * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
  vUvF = aUvF; vUvH = aUvH; vUvV = aUvV;
}`;
var FS_MORPH = `#version 300 es
precision mediump float;
in vec2 vUvF; in vec2 vUvH; in vec2 vUvV;
uniform sampler2D uTexF; uniform sampler2D uTexH; uniform sampler2D uTexV;
uniform vec3 uWeights; uniform float uAlpha;
out vec4 o;
void main(){
  vec4 cF = texture(uTexF, vUvF);
  vec4 cH = texture(uTexH, vUvH);
  vec4 cV = texture(uTexV, vUvV);
  o = (cF * uWeights.x + cH * uWeights.y + cV * uWeights.z) * uAlpha;
}`;
var VS_MIX = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
  vUv = p * 0.5 + 0.5;
}`;
var FS_MIX = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTexA; uniform sampler2D uTexB; uniform float uMix;
out vec4 o;
void main(){
  vec4 a = texture(uTexA, vUv);
  vec4 b = texture(uTexB, vUv);
  o = mix(a, b, uMix);
}`;
var GLRenderer = class {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true, stencil: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL2 not available");
    this.gl = gl;
    this.prog = this.program(VS, FS);
    this.lineProg = this.program(VS, FS_LINE);
    this.morphProg = this.program(VS_MORPH, FS_MORPH);
    this.mixProg = this.program(VS_MIX, FS_MIX);
    this.mixVao = gl.createVertexArray();
  }
  canvas;
  kind = "webgl2";
  triangleCount = 0;
  gl;
  prog;
  lineProg;
  morphProg;
  mixProg;
  mixVao;
  fboHead = null;
  fboMorph = null;
  rig = null;
  plan = null;
  gpu = /* @__PURE__ */ new Map();
  normalTex = null;
  morph = null;
  ensureFbo(cur, w, h, withStencil) {
    const gl = this.gl;
    if (cur && cur.w === w && cur.h === h) return cur;
    if (cur) {
      gl.deleteFramebuffer(cur.fbo);
      gl.deleteTexture(cur.tex);
      if (cur.stencil) gl.deleteRenderbuffer(cur.stencil);
    }
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let stencil = null;
    if (withStencil) {
      stencil = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, stencil);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.STENCIL_INDEX8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.STENCIL_ATTACHMENT, gl.RENDERBUFFER, stencil);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, stencil, w, h };
  }
  program(vs, fs) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link error");
    return p;
  }
  attrib(prog, name, buf) {
    const gl = this.gl;
    const loc = gl.getAttribLocation(prog, name);
    if (loc < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }
  texture(src) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  dataTexture(src) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  setRig(rig, textures, normalMap, headMorph) {
    const gl = this.gl;
    if (this.normalTex) {
      gl.deleteTexture(this.normalTex);
      this.normalTex = null;
    }
    if (normalMap) this.normalTex = this.dataTexture(normalMap);
    if (this.morph) {
      gl.deleteBuffer(this.morph.pos);
      gl.deleteBuffer(this.morph.uvF);
      gl.deleteBuffer(this.morph.uvH);
      gl.deleteBuffer(this.morph.uvV);
      gl.deleteBuffer(this.morph.idx);
      gl.deleteVertexArray(this.morph.vao);
      gl.deleteTexture(this.morph.tex.front);
      gl.deleteTexture(this.morph.tex.left);
      gl.deleteTexture(this.morph.tex.right);
      gl.deleteTexture(this.morph.tex.up);
      gl.deleteTexture(this.morph.tex.down);
      this.morph = null;
    }
    if (headMorph) {
      this.morph = this.buildMorphGL(headMorph);
    }
    for (const g of this.gpu.values()) {
      gl.deleteBuffer(g.pos);
      gl.deleteBuffer(g.uv);
      gl.deleteBuffer(g.idx);
      gl.deleteBuffer(g.edges);
      gl.deleteTexture(g.tex);
    }
    this.gpu.clear();
    this.rig = rig;
    this.plan = planPasses(rig.parts);
    for (const part of rig.parts) {
      const tex = textures.get(part.id);
      if (!tex) continue;
      const m = part.mesh;
      const pos = gl.createBuffer();
      const uv = gl.createBuffer();
      const idx = gl.createBuffer();
      const edges = gl.createBuffer();
      const data = new Float32Array(m.vertices);
      gl.bindBuffer(gl.ARRAY_BUFFER, pos);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      const uvs = new Float32Array(m.uvs.length);
      for (let i = 0; i < uvs.length; i += 2) {
        uvs[i] = m.uvs[i] / tex.width;
        uvs[i + 1] = m.uvs[i + 1] / tex.height;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, uv);
      gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.triangles), gl.STATIC_DRAW);
      const e = [];
      for (let i = 0; i < m.triangles.length; i += 3) {
        const [a, b, c] = [m.triangles[i], m.triangles[i + 1], m.triangles[i + 2]];
        e.push(a, b, b, c, c, a);
      }
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      this.attrib(this.prog, "aPos", pos);
      this.attrib(this.prog, "aUv", uv);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
      const lineVao = gl.createVertexArray();
      gl.bindVertexArray(lineVao);
      this.attrib(this.lineProg, "aPos", pos);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, edges);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(e), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      this.gpu.set(part.id, { pos, uv, idx, edges, nIdx: m.triangles.length, nEdges: e.length, tex: this.texture(tex), vao, lineVao, data });
    }
  }
  buildMorphGL(hm) {
    const gl = this.gl;
    const { data, textures } = hm;
    const { cols, rows, rect, flows } = data;
    const gx = cols + 1;
    const gy = rows + 1;
    const nVerts = gx * gy;
    const posData = new Float32Array(nVerts * 2);
    const uvFData = new Float32Array(nVerts * 2);
    const makeUv = (flow) => {
      const arr = new Float32Array(nVerts * 2);
      for (let r = 0; r < gy; r++) {
        for (let c = 0; c < gx; c++) {
          const i = (r * gx + c) * 2;
          arr[i] = Math.max(0, Math.min(1, c / cols + flow[i] / rect.w));
          arr[i + 1] = Math.max(0, Math.min(1, r / rows + flow[i + 1] / rect.h));
        }
      }
      return arr;
    };
    for (let r = 0; r < gy; r++) {
      for (let c = 0; c < gx; c++) {
        const i = (r * gx + c) * 2;
        posData[i] = rect.x + c / cols * rect.w;
        posData[i + 1] = rect.y + r / rows * rect.h;
        uvFData[i] = c / cols;
        uvFData[i + 1] = r / rows;
      }
    }
    const uvLeft = makeUv(flows.left);
    const uvRight = makeUv(flows.right);
    const uvUp = makeUv(flows.up);
    const uvDown = makeUv(flows.down);
    const indices = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * gx + c;
        const b = a + 1;
        const d = (r + 1) * gx + c;
        const e = d + 1;
        indices.push(a, b, d, b, e, d);
      }
    }
    const pos = gl.createBuffer();
    const uvF = gl.createBuffer();
    const uvH = gl.createBuffer();
    const uvV = gl.createBuffer();
    const idx = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, posData, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, uvF);
    gl.bufferData(gl.ARRAY_BUFFER, uvFData, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, uvH);
    gl.bufferData(gl.ARRAY_BUFFER, uvRight, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, uvV);
    gl.bufferData(gl.ARRAY_BUFFER, uvUp, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this.attrib(this.morphProg, "aPos", pos);
    this.attrib(this.morphProg, "aUvF", uvF);
    this.attrib(this.morphProg, "aUvH", uvH);
    this.attrib(this.morphProg, "aUvV", uvV);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bindVertexArray(null);
    return {
      data,
      pos,
      uvF,
      uvH,
      uvV,
      idx,
      nIdx: indices.length,
      vao,
      posData,
      uvLeft,
      uvRight,
      uvUp,
      uvDown,
      lastH: null,
      lastV: null,
      tex: {
        front: this.texture(textures.front),
        left: this.texture(textures.left),
        right: this.texture(textures.right),
        up: this.texture(textures.up),
        down: this.texture(textures.down)
      }
    };
  }
  fitView(w, h) {
    return fitViewFor(this.rig, w, h);
  }
  render(values, phys, opt) {
    const gl = this.gl;
    const rig = this.rig;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!rig) return;
    const dpr = window.devicePixelRatio || 1;
    const k = opt.view.scale * dpr;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const fctx = makeCtx(rig, values, phys, { stencil: true, depth3d: opt.shading ?? true });
    this.triangleCount = 0;
    const setView = (p) => {
      gl.useProgram(p);
      gl.uniform2f(gl.getUniformLocation(p, "uRes"), this.canvas.width, this.canvas.height);
      gl.uniform3f(gl.getUniformLocation(p, "uView"), k, opt.view.tx * dpr, opt.view.ty * dpr);
    };
    setView(this.prog);
    gl.uniform1i(gl.getUniformLocation(this.prog, "uTex"), 0);
    const u = (n) => gl.getUniformLocation(this.prog, n);
    const uAlpha = u("uAlpha"), uLed = u("uLed"), uSpark = u("uSpark"), uCut = u("uCut"), uShadow = u("uShadow"), uShadowTint = u("uShadowTint"), uOff = u("uOff");
    const vis = visibility(values, new Set(rig.parts.map((p) => p.id)), !!rig.keyforms?.parts.mouth_open?.aperture);
    const plan = this.plan;
    const byId = new Map(rig.parts.map((p) => [p.id, p]));
    gl.clearStencil(0);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.uniform2f(uOff, 0, 0);
    gl.uniform3fv(uShadowTint, rig.layout.shadowTint ?? [0.24, 0.19, 0.42]);
    const drawPart = (part, alpha, mode, ref = 0, offset = [0, 0]) => {
      const g = this.gpu.get(part.id);
      deformPart(fctx, part, g.data);
      gl.bindBuffer(gl.ARRAY_BUFFER, g.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.data);
      gl.bindVertexArray(g.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, g.tex);
      if (mode === "write") {
        gl.enable(gl.STENCIL_TEST);
        gl.stencilFunc(gl.ALWAYS, ref, 255);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      } else if (mode === "clip" || mode === "shadow") {
        gl.enable(gl.STENCIL_TEST);
        gl.stencilFunc(gl.EQUAL, ref, 255);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      } else gl.disable(gl.STENCIL_TEST);
      const fx = mode === "shadow" ? { led: 0, sparkle: 0 } : partEffects(part.id, values);
      gl.uniform1f(uLed, fx.led);
      gl.uniform1f(uSpark, fx.sparkle);
      gl.uniform1f(uCut, mode === "write" ? 0.08 : 0);
      gl.uniform1f(uShadow, mode === "shadow" ? 1 : 0);
      gl.uniform2f(uOff, offset[0], offset[1]);
      gl.uniform1f(uAlpha, alpha);
      const skinShadow = mode === "clip" && part.blend === "multiply";
      if (skinShadow) gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawElements(gl.TRIANGLES, g.nIdx, gl.UNSIGNED_SHORT, 0);
      if (skinShadow) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(uOff, 0, 0);
      gl.uniform1f(uShadow, 0);
      gl.uniform1f(uCut, 0);
      gl.disable(gl.STENCIL_TEST);
      this.triangleCount += g.nIdx / 3;
    };
    let morphAlpha = 0;
    let morphWx = 0;
    let morphWy = 0;
    if (this.morph && !opt.solo) {
      const md = this.morph.data;
      morphWx = Math.max(-1, Math.min(1, (values.ParamAngleX ?? 0) / md.maxYaw));
      morphWy = Math.max(-1, Math.min(1, (values.ParamAngleY ?? 0) / md.maxPitch));
      const turnAmt = Math.hypot(morphWx, morphWy);
      const t = Math.max(0, Math.min(1, (turnAmt - 0.14) / 0.16));
      morphAlpha = t * t * (3 - 2 * t);
    }
    const alphaOf = (part) => partAlpha(part.id, values, vis) * swapAlpha(rig.keyforms, part.id, values) * (opt.opacity?.get(part.id) ?? 1);
    const skip = (part, alpha) => alpha < 3e-3 || !!(opt.solo && opt.solo !== part.id) || opt.hidden.has(part.id) || !this.gpu.has(part.id);
    const isHead = (part) => !!(part.head ?? isHeadPart(part.id));
    const drawPartsPass = (filter) => {
      setView(this.prog);
      gl.uniform1i(gl.getUniformLocation(this.prog, "uTex"), 0);
      gl.uniform2f(uOff, 0, 0);
      for (const part of rig.parts) {
        if (!this.gpu.has(part.id) || !filter(part)) continue;
        const alpha = alphaOf(part);
        if (alpha < 3e-3 || opt.solo && opt.solo !== part.id) continue;
        if (!opt.hidden.has(part.id)) {
          const sRef = plan.scleraRef.get(part.id);
          const cRef = plan.clipTo.get(part.id);
          if (part.id === plan.face) {
            drawPart(part, alpha, "write", 3);
            const faceW = rig.layout.face.w;
            const off = shadowOffset(fctx.v, faceW);
            for (const bid of plan.bangs) {
              const bp = byId.get(bid);
              const ba = alphaOf(bp);
              if (!skip(bp, ba)) drawPart(bp, ba * 0.3, "shadow", 3, off);
            }
          } else if (sRef !== void 0) drawPart(part, alpha, "write", sRef);
          else if (cRef !== void 0 && fctx.stencil) drawPart(part, alpha, "clip", cRef);
          else drawPart(part, alpha, "plain");
        }
      }
      for (const [id, a] of plan.overlay) {
        const part = byId.get(id);
        if (!filter(part)) continue;
        const alpha = alphaOf(part) * a;
        if (!skip(part, alpha)) drawPart(part, alpha, "plain");
      }
    };
    const drawMorphHead = (alpha) => {
      const m = this.morph;
      const { cols, rows, rect, flows } = m.data;
      const gx = cols + 1;
      const gy = rows + 1;
      const hKey = morphWx < 0 ? "left" : "right";
      const vKey = morphWy > 0 ? "up" : "down";
      const th = Math.abs(morphWx);
      const tv = Math.abs(morphWy);
      const flowH = flows[hKey];
      const flowV = flows[vKey];
      const deg = Math.PI / 180;
      const az = (values.ParamAngleZ ?? 0) * (rig.layout.tiltScale ?? 1);
      const collar = rig.layout.collarY ?? fctx.neckY + 75;
      const br = Math.max(0, Math.min(1, values.ParamBreath ?? 0));
      const brDy = -(fctx.bottomY - fctx.neckY) * 0.014 * br;
      const bx = (values.ParamBodyAngleX ?? 0) * 6e-3 * fctx.S;
      const bzRad = (values.ParamBodyAngleZ ?? 0) * 0.4 * deg;
      const cosB = Math.cos(bzRad);
      const sinB = Math.sin(bzRad);
      for (let r = 0; r < gy; r++) {
        for (let c = 0; c < gx; c++) {
          const i = (r * gx + c) * 2;
          let x = rect.x + c / cols * rect.w + th * flowH[i] + tv * flowV[i];
          let y = rect.y + r / rows * rect.h + th * flowH[i + 1] + tv * flowV[i + 1];
          if (Math.abs(az) > 1e-3) {
            const nk = y <= fctx.neckY ? 1 : y >= collar ? 0 : 1 - (y - fctx.neckY) / (collar - fctx.neckY);
            const nw = nk * nk * (3 - 2 * nk);
            const aRad = az * nw * deg;
            const ca = Math.cos(aRad);
            const sa = Math.sin(aRad);
            const dx = x - fctx.axis;
            const dy = y - fctx.neckY;
            x = fctx.axis + dx * ca - dy * sa;
            y = fctx.neckY + dx * sa + dy * ca;
          }
          y += brDy;
          const bdx = x - fctx.axis;
          const bdy = y - fctx.hipY;
          x = fctx.axis + bdx * cosB - bdy * sinB + bx;
          y = fctx.hipY + bdx * sinB + bdy * cosB - fctx.jumpPx;
          m.posData[i] = x;
          m.posData[i + 1] = y;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, m.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.posData);
      if (m.lastH !== hKey) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.uvH);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, hKey === "left" ? m.uvLeft : m.uvRight);
        m.lastH = hKey;
      }
      if (m.lastV !== vKey) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.uvV);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vKey === "up" ? m.uvUp : m.uvDown);
        m.lastV = vKey;
      }
      const ss = (t) => {
        const s = Math.max(0, Math.min(1, (t - 0.22) / 0.56));
        return s * s * (3 - 2 * s);
      };
      const sH = ss(th);
      const sV = ss(tv);
      const tot = sH + sV;
      const wF = tot <= 1 ? 1 - tot : 0;
      const wH = tot <= 1 ? sH : sH / tot;
      const wV = tot <= 1 ? sV : sV / tot;
      setView(this.morphProg);
      gl.disable(gl.STENCIL_TEST);
      gl.bindVertexArray(m.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, m.tex.front);
      gl.uniform1i(gl.getUniformLocation(this.morphProg, "uTexF"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, m.tex[hKey]);
      gl.uniform1i(gl.getUniformLocation(this.morphProg, "uTexH"), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, m.tex[vKey]);
      gl.uniform1i(gl.getUniformLocation(this.morphProg, "uTexV"), 2);
      gl.uniform3f(gl.getUniformLocation(this.morphProg, "uWeights"), wF, wH, wV);
      gl.uniform1f(gl.getUniformLocation(this.morphProg, "uAlpha"), alpha);
      gl.drawElements(gl.TRIANGLES, m.nIdx, gl.UNSIGNED_SHORT, 0);
      this.triangleCount += m.nIdx / 3;
    };
    if (!this.morph || morphAlpha <= 3e-3) {
      drawPartsPass(() => true);
    } else if (morphAlpha >= 0.997) {
      drawPartsPass((p) => !isHead(p));
      drawMorphHead(1);
    } else {
      drawPartsPass((p) => !isHead(p));
      const cw = Math.max(1, this.canvas.width);
      const ch = Math.max(1, this.canvas.height);
      this.fboHead = this.ensureFbo(this.fboHead, cw, ch, true);
      this.fboMorph = this.ensureFbo(this.fboMorph, cw, ch, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboHead.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clearStencil(0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      drawPartsPass((p) => isHead(p));
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboMorph.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      drawMorphHead(1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.STENCIL_TEST);
      gl.useProgram(this.mixProg);
      gl.bindVertexArray(this.mixVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboHead.tex);
      gl.uniform1i(gl.getUniformLocation(this.mixProg, "uTexA"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.fboMorph.tex);
      gl.uniform1i(gl.getUniformLocation(this.mixProg, "uTexB"), 1);
      gl.uniform1f(gl.getUniformLocation(this.mixProg, "uMix"), morphAlpha);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (opt.mesh) {
      setView(this.lineProg);
      const color = gl.getUniformLocation(this.lineProg, "uColor");
      for (const part of rig.parts) {
        const g = this.gpu.get(part.id);
        if (!g || opt.hidden.has(part.id) || alphaOf(part) < 3e-3 || opt.solo && opt.solo !== part.id) continue;
        if (part.id.startsWith("eye") || part.id === "mouth") gl.uniform4f(color, 0.2, 0.9, 0.65, 0.8);
        else gl.uniform4f(color, 1, 0.35, 0.65, 0.6);
        gl.bindVertexArray(g.lineVao);
        gl.drawElements(gl.LINES, g.nEdges, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.bindVertexArray(null);
  }
};

// packages/theme/live2d/player.ts
async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}
function drawn(picture, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, width, height);
  return canvas;
}
function pixels(picture) {
  const { width, height } = picture;
  return { width, height, data: drawn(picture, width, height).getContext("2d").getImageData(0, 0, width, height).data };
}
async function createPlayer(canvas, { url, view, detail, dress }) {
  const manifest = await (await load(url)).json();
  const file = (name) => new URL(name, new URL(url, location.href)).href;
  const head = await (await load(file(manifest.headKeyforms))).json();
  dress?.(manifest, head);
  const keyforms = parseKeyforms(head);
  const layers = await Promise.all(manifest.parts.map(async ({ id, file: name }) => ({ id, name, picture: await createImageBitmap(await (await load(file(name))).blob()) })));
  const { parts, canvas: size, layout } = assembleLayered(layers.map(({ name, picture }) => ({ name, image: pixels(picture) })), manifest);
  const rig = buildRig(parts, layout, size), idle = layout.idle;
  attachKeyforms(rig, keyforms);
  const textures = new Map(layers.map(({ id, picture }) => {
    const { width, height } = picture, texture = drawn(picture, Math.max(1, Math.round(width * detail)), Math.max(1, Math.round(height * detail)));
    picture.close();
    const { mesh } = rig.parts.find((part) => part.id === id);
    mesh.uvs = mesh.uvs.map((value, index) => index % 2 ? value * texture.height / height : value * texture.width / width);
    return [id, texture];
  }));
  const renderer = new GLRenderer(canvas);
  renderer.setRig(rig, textures);
  const controller = new Controller(), physics = new PhysicsSimulator(), hidden = /* @__PURE__ */ new Set();
  let time = 0;
  const draw = (dt, gaze) => {
    const steps = Math.max(1, Math.ceil(dt / 0.05));
    for (let step = 1; step < steps; step++) controller.update(dt / steps, idle);
    const values = controller.update(dt / steps, idle);
    time += dt;
    if (gaze) {
      values._idle_gazeX += gaze[0];
      values._idle_gazeY += gaze[1];
    }
    const sway = physics.step(Math.min(dt, 0.05), rig.physics, values, true, controller.settings);
    const ratio = devicePixelRatio || 1, width = canvas.width / ratio, height = canvas.height / ratio, scale = height / view.height;
    renderer.render(values, sway, { view: { scale, tx: width / 2 - view.x * scale, ty: height / 2 - view.y * scale }, mesh: false, shading: true, hidden });
  };
  return {
    draw,
    duration: idle.duration,
    time: () => time,
    restart: () => {
      controller.reset();
      time = 0;
    },
    /** Matches the canvas to its box. Nothing changes while the box is not on screen. */
    fit: () => {
      const ratio = devicePixelRatio || 1, width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height || canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      draw(0);
    },
    face: (id) => controller.setExpression(id),
    move: (id) => controller.triggerMotion(id),
    destroy: () => canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext()
  };
}
export {
  createPlayer
};
