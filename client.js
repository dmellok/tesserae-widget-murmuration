// Murmuration — a starling murmuration over a low horizon, for Tesserae.
//
// The scene is deterministic: the seed option fixes its identity (the flock's
// habits, where the trees stand, where the sun sits), and every bird's place
// is a closed-form function of wall-clock time. Nothing is simulated and
// nothing is stored: the flock is a twisting, folding sheet of birds wheeling
// around a moving spine, so position = f(seed, bird, time) and a still needs
// no warm-up. Every refresh the same flock has poured a little further.
//
// Live movement: when Tesserae shows the dashboard in a browser that stays
// open (live mode, ?live=1) the same flock flies. The clock simply runs
// continuously and faster, and each frame redraws the birds from the same
// state function the still uses. Anywhere else the widget is a still.

// Flock-minutes that pass per real second while live. A still flock evolves in
// real time (a fold takes several minutes to roll through), which suits a
// panel that repaints every few minutes and is far too slow to watch.
const LIVE_RATE = 0.6;
// One running clock for every flock on the page, kept across re-renders so a
// data refresh (the host re-renders the widget) never makes the birds jump.
let liveClock = null;
function liveMinutes(startMin) {
  if (!liveClock) liveClock = { m0: startMin, t0: performance.now() };
  return liveClock.m0 + ((performance.now() - liveClock.t0) / 1000) * LIVE_RATE;
}

export default function (shadow, ctx) {
  const o = (ctx.cell && ctx.cell.options) || {};
  const data = ctx.data || {};

  // ---------- time (server clock if present, else browser) ----------
  const nowMin = typeof data.now_min === "number" ? data.now_min : Date.now() / 60000;
  const hour = typeof data.hour === "number" ? data.hour : new Date().getHours();

  const SPEEDS = { calm: 0.45, gentle: 1, lively: 1.9 };
  const speed = SPEEDS[o.motion] || SPEEDS.gentle;
  // ctx.live is the host's flag; the window flag covers hosts that have live
  // mode but do not pass it to widgets yet.
  const reducedMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const live =
    !reducedMotion &&
    typeof requestAnimationFrame === "function" &&
    (ctx.live === true || (typeof window !== "undefined" && !!window.__TESSERAE_LIVE));
  // Flock time: the unit every period below is written in. At the gentle pace
  // one unit is 2.5 seconds of live flight, or 1.5 minutes on a still panel.
  const tauOf = (minutes) => ((minutes * speed) / LIVE_RATE) * 0.4;

  // ---------- palettes ----------
  // Each scheme is a whole picture: sky stops (top to horizon), the flat sky
  // used when gradients are off, sun/moon disc, far hills, land silhouette and
  // the birds. `mono` schemes never use gradients or translucency.
  const PALETTES = {
    dusk: {
      sky: ["#8a86b4", "#c990a6", "#f0a57e", "#fbcf98", "#fdeac6"], flat: "#f6c08e",
      sun: "#fff6d8", glow: ["#fff0bf", 0.6], cloud: ["#8d5578", 0.3],
      far: "#8a5570", land: "#1b1320", bird: "#160f1b",
    },
    ember: {
      sky: ["#b9553f", "#e07a4a", "#f4a956", "#fbd98b"], flat: "#f0a052",
      sun: "#fff3c9", glow: ["#ffe9a8", 0.55], cloud: ["#8c2f2c", 0.28],
      far: "#7c2f29", land: "#1c0c0a", bird: "#1a0a09",
    },
    dawn: {
      sky: ["#b7c5de", "#e3d2dc", "#f8dccb", "#fdf0e0"], flat: "#f3dfd4",
      sun: "#ffffff", glow: ["#ffffff", 0.7], cloud: ["#c79fb0", 0.3],
      far: "#a9a3bd", land: "#37334a", bird: "#2a2638",
    },
    mist: {
      sky: ["#a9b6b3", "#c3ccc7", "#dce1db", "#eef0ea"], flat: "#d6dcd6",
      sun: "#f9f9f2", glow: ["#ffffff", 0.5], cloud: ["#8c9c99", 0.25],
      far: "#93a29f", land: "#343f3d", bird: "#232b2a",
    },
    bluehour: {
      sky: ["#44578f", "#7387b6", "#b5aac6", "#f1c4a3"], flat: "#8496c0",
      sun: "#fdf3dc", glow: ["#ffe6c4", 0.45], cloud: ["#3a4677", 0.3],
      far: "#3d4877", land: "#0d1124", bird: "#090c1a",
    },
    night: {
      sky: ["#060a16", "#0e1830", "#1a294c", "#2d4169"], flat: "#101a33",
      sun: "#f3eed9", glow: ["#cfd9ee", 0.3], cloud: ["#3a4c74", 0.3],
      far: "#0b1326", land: "#020409", bird: "#ece8d8", stars: "#d5dcea", moon: true,
    },
    sepia: {
      sky: ["#c9ae81", "#dbc69c", "#eadbb7", "#f4ead1"], flat: "#e6d5b0",
      sun: "#fcf7e6", glow: ["#fffbe9", 0.55], cloud: ["#9c8259", 0.28],
      far: "#a48f68", land: "#2c2214", bird: "#281e12",
    },
    ink: {
      sky: ["#f4f1e8"], flat: "#f4f1e8", mono: true,
      sun: "#f4f1e8", sunStroke: "#161616",
      far: null, farLine: "#161616", land: "#161616", bird: "#161616",
    },
    gray: {
      sky: ["#9c9c9c", "#c2c2c2", "#e2e2e2", "#f6f6f6"], flat: "#e2e2e2",
      sun: "#ffffff", glow: ["#ffffff", 0.6], cloud: ["#7d7d7d", 0.28],
      far: "#8c8c8c", land: "#1a1a1a", bird: "#141414",
    },
    bwry: {
      sky: ["#ffffff"], flat: "#ffffff", mono: true,
      sun: "#d40000",
      far: "#ffd400", land: "#000000", bird: "#000000",
    },
  };
  const pal = PALETTES[o.palette] || PALETTES.dusk;
  const soft = o.gradients !== false && !pal.mono; // gradients + translucency allowed

  // ---------- seeded PRNG ----------
  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }
  function mulberry(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const seed = fnv(String(o.seed || "starlings"));
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- the flock ----------
  // A group is a sheet of birds strung along a spine. The spine is a curve
  // C(u, t), u in [-0.5, 0.5], made of a breathing straight run plus a few
  // travelling waves, so it snakes, bunches and folds back over itself. Across
  // the spine the sheet has a width that swells and tapers, and a twist: face
  // on it is a wide pale veil, edge on a narrow dark fold. Birds wheel around
  // the sheet on racetrack loops, so neighbours fly together.
  function makeGroup(rnd, scale) {
    const nu = (lo, hi) => (TAU / (lo + rnd() * (hi - lo))) * (rnd() < 0.5 ? -1 : 1);
    const osc = (a, lo, hi) => ({ a: a * (0.75 + 0.5 * rnd()), f: 0, nu: nu(lo, hi), p: rnd() * TAU });
    const wave = (a, f0, f1, lo, hi) => ({
      a: a * (0.75 + 0.5 * rnd()), f: TAU * (f0 + rnd() * (f1 - f0)), nu: nu(lo, hi), p: rnd() * TAU,
    });
    return {
      scale,
      cx: [osc(0.2, 30, 50), osc(0.08, 12, 20)],
      cy: [osc(0.17, 25, 45), osc(0.08, 11, 19)],
      len: [osc(0.2, 14, 26), osc(0.08, 7, 11)],
      ang: [osc(0.45, 20, 36), osc(0.25, 9, 15)],
      wx: [wave(0.2, 0.5, 1.0, 9, 15), wave(0.1, 1.1, 1.9, 6, 11)],
      wy: [wave(0.22, 0.5, 1.0, 10, 17), wave(0.11, 1.0, 1.8, 6, 11), wave(0.04, 2.0, 3.0, 4, 7)],
      twist: [wave(1.15, 0.5, 1.1, 9, 16), wave(0.55, 1.2, 2.0, 6, 10)],
      twist0: (rnd() - 0.5) * 0.8,
      psi: [wave(0.5, 0.4, 0.9, 11, 19)],
      width: [wave(0.42, 0.5, 1.1, 8, 14), osc(0.16, 12, 21)],
      bunch: [wave(0.07, 1.0, 1.6, 7, 12)],
      curl: [wave(0.75, 0.4, 1.0, 8, 15)],
      streak: [wave(0.16, 1.6, 2.6, 5, 9)],
      omega: nu(18, 26),
      body: osc(1, 17, 29),
    };
  }
  const sum = (list, u, t) => {
    let s = 0;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      s += w.a * Math.sin(w.f * u - w.nu * t + w.p);
    }
    return s;
  };
  // keeps the spine inside the sky without a hard wall
  const edge = (x, a, m) => {
    const ax = Math.abs(x);
    if (ax <= a) return x;
    return Math.sign(x) * (a + (m - a) * Math.tanh((ax - a) / (m - a)));
  };
  const rein = (x, m) => x / Math.sqrt(1 + (x * x) / (m * m));

  const COUNTS = { small: 900, medium: 2200, large: 4200, vast: 7000 };
  const N = COUNTS[o.flock] || COUNTS.medium;

  const gr = mulberry(seed ^ 0xf10c);
  const groups = [makeGroup(gr, 1), makeGroup(gr, 0.52)];
  // the smaller cloud circles the main one, merging with it and peeling away
  const orbit = {
    x: [{ a: 0.42, f: 0, nu: TAU / (38 + gr() * 24), p: gr() * TAU }],
    y: [{ a: 0.26, f: 0, nu: TAU / (29 + gr() * 20), p: gr() * TAU }],
  };
  const sideShare = 0.16 + gr() * 0.12;

  const B_G = new Uint8Array(N); // group
  const B_R = new Float32Array(N); // racetrack radius
  const B_V = new Float32Array(N); // reach across the sheet: most hug the core
  const B_A = new Float32Array(N); // racetrack phase
  const B_O = new Float32Array(N); // racetrack rate
  const B_T = new Float32Array(N); // how far out from the spine: on the sheet, or inside the roll
  const B_JX = new Float32Array(N); // personal offset (units of sheet width)
  const B_JY = new Float32Array(N);
  const B_S = new Float32Array(N); // size
  const B_L = new Uint8Array(N); // depth layer 0 far .. 2 near
  const B_F = new Float32Array(N); // flap phase
  const B_FR = new Float32Array(N); // flap rate
  const br = mulberry(seed ^ 0xb12d);
  const gauss = () => (br() + br() + br() + br() - 2) * 0.87; // roughly unit normal
  for (let i = 0; i < N; i++) {
    const g = br() < sideShare ? 1 : 0;
    B_G[i] = g;
    // most birds fill the loop; a few stragglers trail outside it
    let R = Math.pow(br(), 1.1);
    const stray = br();
    if (stray < 0.07) R = 1 + br() * br() * 0.6;
    B_R[i] = R;
    B_V[i] = 0.35 + 0.85 * Math.pow(br(), 1.3);
    B_A[i] = br() * TAU;
    B_O[i] = groups[g].omega * (0.86 + br() * 0.28);
    // half the birds ride the rolled sheet itself, the rest fill the roll
    B_T[i] = br() < 0.42 ? 1 + gauss() * 0.11 : Math.pow(br(), 0.85);
    const loose = stray < 0.07 ? 0.2 : 0.055;
    B_JX[i] = gauss() * loose;
    B_JY[i] = gauss() * loose;
    const layer = Math.min(2, Math.floor(br() * 3));
    B_L[i] = layer;
    B_S[i] = (0.72 + br() * 0.5) * (0.84 + layer * 0.14);
    B_F[i] = br() * TAU;
    B_FR[i] = 30 + br() * 16;
  }

  // per-frame spine tables, one per group: [Cx, Cy, Ex, Ey, twist, curl]
  const K = 80, U0 = -0.82, U1 = 0.82;
  const tables = [new Float32Array(K * 6), new Float32Array(K * 6)];
  const P0x = new Float32Array(N), P0y = new Float32Array(N);
  const P1x = new Float32Array(N), P1y = new Float32Array(N);

  // geometry of the cell, set by layout()
  let W = 0, H = 0, horizonY = 0, U = 0;
  let midX = 0, midY = 0, extX = 0, extY = 0, wide = 0, tilt = 0, stretch = 1, roam = 1;

  // Where every bird is at flock-time t. The still frame and every live frame
  // both come from here, so a live flock is the still one set in motion.
  function flockState(t, X, Y) {
    let mcx = 0, mcy = 0;
    for (let gi = 0; gi < 2; gi++) {
      const g = groups[gi], tab = tables[gi], sc = g.scale;
      // the cloud roams the sky; in a wide cell it travels most of the width
      const c0 = g.cx[0], c1 = g.cx[1];
      let cx = roam * c0.a * Math.sin(-c0.nu * t + c0.p) + c1.a * Math.sin(-c1.nu * t + c1.p);
      let cy = sum(g.cy, 0, t) - 0.04;
      if (gi === 0) { mcx = cx; mcy = cy; }
      else { cx = mcx + sum(orbit.x, 0, t); cy = mcy + sum(orbit.y, 0, t); }
      const L = sc * stretch * (0.62 + sum(g.len, 0, t));
      // the massed body: a swell that drifts a little either side of the middle
      const u0 = 0.15 * Math.sin(-g.body.nu * t + g.body.p);
      const a = tilt + sum(g.ang, 0, t);
      const lx = L * Math.cos(a), ly = L * Math.sin(a) * 0.8;
      const breathe = 1 + g.width[1].a * Math.sin(-g.width[1].nu * t + g.width[1].p);
      for (let k = 0; k < K; k++) {
        const u = U0 + ((U1 - U0) * k) / (K - 1);
        const x = edge(cx + lx * u + sc * sum(g.wx, u, t), 0.7, 1);
        const y = rein(cy + ly * u + sc * sum(g.wy, u, t), 0.56);
        const psi = a * 0.5 + sum(g.psi, u, t);
        const th = g.twist0 + sum(g.twist, u, t);
        const w0 = g.width[0];
        const bulge = 0.5 + 0.5 * Math.sin(w0.f * u - w0.nu * t + w0.p);
        const body = Math.exp(-((u - u0) * (u - u0)) / 0.06);
        const w = wide * Math.pow(sc, 0.8) * breathe * (0.17 + 0.24 * bulge * bulge + 0.62 * body);
        const j = k * 6;
        tab[j] = midX + extX * x;
        tab[j + 1] = midY + extY * y;
        tab[j + 2] = -Math.sin(psi) * w;
        tab[j + 3] = Math.cos(psi) * w;
        tab[j + 4] = th;
        tab[j + 5] = 1.4 + sum(g.curl, u, t) + 0.7 * body;
      }
    }
    const kScale = (K - 1) / (U1 - U0);
    for (let i = 0; i < N; i++) {
      const g = groups[B_G[i]], tab = tables[B_G[i]];
      const al = B_A[i] + B_O[i] * t, R = B_R[i];
      let u = 0.5 * R * Math.cos(al);
      let v = R * Math.sin(al) * B_V[i];
      const bw = g.bunch[0], sw = g.streak[0];
      u += bw.a * Math.sin(bw.f * u - bw.nu * t + bw.p);
      // filaments: lanes of birds that slide across the sheet
      v += sw.a * Math.sin(sw.f * u + 2.4 * v - sw.nu * t + sw.p);
      const q = clamp((u - U0) * kScale, 0, K - 1.001);
      const k = q | 0, fr = q - k, j = k * 6;
      const cx = tab[j] + (tab[j + 6] - tab[j]) * fr;
      const cy = tab[j + 1] + (tab[j + 7] - tab[j + 1]) * fr;
      const ex = tab[j + 2] + (tab[j + 8] - tab[j + 2]) * fr;
      const ey = tab[j + 3] + (tab[j + 9] - tab[j + 3]) * fr;
      const th = tab[j + 4] + (tab[j + 10] - tab[j + 4]) * fr;
      const curl = tab[j + 5] + (tab[j + 11] - tab[j + 5]) * fr;
      // the sheet is rolled: seen across, its turned-over edge piles up dark
      const across = Math.sin(v * curl + th) * B_T[i] + B_JY[i];
      const along = B_JX[i];
      X[i] = cx + ex * across + ey * along;
      Y[i] = cy + ey * across - ex * along;
    }
  }

  // ---------- markup ----------
  shadow.innerHTML =
    `<style>.w{position:relative;box-sizing:border-box;width:100%;height:100%;` +
    `overflow:hidden;background:${pal.flat};line-height:0;}` +
    `.w canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;}</style>` +
    `<div class="w"><canvas class="bg"></canvas><canvas class="fl"></canvas><canvas class="fg"></canvas></div>`;
  const host = shadow.querySelector(".w");
  const cBg = host.querySelector(".bg"), cFl = host.querySelector(".fl"), cFg = host.querySelector(".fg");
  const gBg = cBg.getContext("2d"), gFl = cFl.getContext("2d"), gFg = cFg.getContext("2d");
  let dpr = 1, span = 4;

  const HORIZONS = { treeline: 0.925, reeds: 0.91, wires: 0.915, none: 0.93 };
  const style = HORIZONS[o.horizon] !== undefined ? o.horizon : "treeline";

  // the land's own gentle roll; everything that stands on it follows this
  const gp = (() => { const r = mulberry(seed ^ 0x6a0d); return [r() * TAU, r() * TAU, r() * TAU]; })();
  const groundY = (x) => {
    const q = x / U;
    return horizonY + U * (0.013 * Math.sin(q * 0.9 + gp[0]) + 0.006 * Math.sin(q * 2.3 + gp[1]) + 0.002 * Math.sin(q * 6.1 + gp[2]));
  };

  // ---------- sky ----------
  function drawSky(g) {
    g.clearRect(0, 0, W, H);
    if (soft && pal.sky.length > 1) {
      const grad = g.createLinearGradient(0, 0, 0, horizonY);
      pal.sky.forEach((c, i) => grad.addColorStop(i / (pal.sky.length - 1), c));
      g.fillStyle = grad;
    } else {
      g.fillStyle = pal.flat;
    }
    g.fillRect(0, 0, W, H);

    const sr = mulberry(seed ^ 0x5c1e);
    if (pal.stars) {
      g.fillStyle = pal.stars;
      const n = Math.round(clamp((W * horizonY) / 9000, 12, 240));
      for (let i = 0; i < n; i++) {
        const x = sr() * W, y = sr() * sr() * horizonY * 0.95, r = U * (0.0012 + sr() * 0.0016);
        g.globalAlpha = soft ? 0.35 + sr() * 0.6 : 1;
        g.beginPath();
        g.arc(x, y, Math.max(0.6, r), 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    // sun or moon: low over the horizon, a little higher towards midday
    const dr = mulberry(seed ^ 0x50a1);
    const sx = W * (0.16 + dr() * 0.68);
    const lift = 0.5 + 0.5 * Math.cos(((hour - 12) / 12) * Math.PI);
    // with flat fills the sun is a larger disc going down behind the far ridge
    const setting = !soft && !pal.moon;
    const sunR = U * (pal.moon ? 0.034 : setting ? 0.062 : 0.046);
    const sy = horizonY - U * (pal.moon ? 0.2 + 0.16 * (1 - lift) : setting ? 0.03 + 0.02 * lift : 0.035 + 0.15 * lift);
    const showSun = o.sun !== false;
    if (showSun && soft && pal.glow) {
      const rg = g.createRadialGradient(sx, sy, sunR * 0.6, sx, sy, U * 0.62);
      const hex = (a) => pal.glow[0] + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, "0");
      rg.addColorStop(0, hex(pal.glow[1]));
      rg.addColorStop(0.25, hex(pal.glow[1] * 0.45));
      rg.addColorStop(0.6, hex(pal.glow[1] * 0.12));
      rg.addColorStop(1, hex(0));
      g.fillStyle = rg;
      g.fillRect(0, 0, W, horizonY + U * 0.05);
    }

    // long thin cloud bars low in the sky
    if (soft && pal.cloud) {
      const cr = mulberry(seed ^ 0xc10d);
      const n = 5 + Math.floor(cr() * 4);
      for (let i = 0; i < n; i++) {
        const cw = W * (0.18 + cr() * 0.5), ch = U * (0.004 + cr() * 0.012);
        const cx = cr() * W, cy = horizonY * (0.5 + cr() * 0.44);
        const lg = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
        const a = pal.cloud[1] * (0.5 + cr() * 0.5);
        const hx = (al) => pal.cloud[0] + Math.round(al * 255).toString(16).padStart(2, "0");
        lg.addColorStop(0, hx(0));
        lg.addColorStop(0.3 + cr() * 0.2, hx(a));
        lg.addColorStop(1, hx(0));
        g.fillStyle = lg;
        g.beginPath();
        g.ellipse(cx, cy, cw / 2, ch, 0, 0, TAU);
        g.fill();
      }
    }

    if (showSun) {
      g.fillStyle = pal.sun;
      g.beginPath();
      g.arc(sx, sy, sunR, 0, TAU);
      g.fill();
      if (pal.sunStroke) {
        g.strokeStyle = pal.sunStroke;
        g.lineWidth = Math.max(1.2, U * 0.004);
        g.stroke();
      }
    }

    // far hills; without greys (ink) the ridge is an outline with a little hatching
    if (pal.far || pal.farLine) {
      const hr = mulberry(seed ^ 0xfa12);
      const p1 = hr() * TAU, p2 = hr() * TAU, p3 = hr() * TAU;
      const ridge = (x) => {
        const q = x / U;
        return horizonY - U * (0.034 + 0.03 * (0.5 + 0.5 * Math.sin(q * 1.3 + p1)) +
          0.012 * Math.sin(q * 3.7 + p2) + 0.004 * Math.sin(q * 9.1 + p3));
      };
      const step = Math.max(2, W / 240);
      g.fillStyle = pal.far || pal.flat;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + step; x += step) g.lineTo(x, ridge(x));
      g.lineTo(W, H);
      g.closePath();
      g.fill();
      if (pal.farLine) {
        g.strokeStyle = pal.farLine;
        g.lineWidth = Math.max(1, U * 0.0022);
        g.lineCap = "round";
        g.beginPath();
        for (let x = -step; x <= W + step; x += step) g.lineTo(x, ridge(x));
        // hatching in drifts down the slope
        const gap = Math.max(4, U * 0.011);
        for (let x = 0; x < W; x += gap) {
          const q = x / U, drift = vnoise(q * 2.3 + p1);
          if (drift < 0.42) continue;
          const y0 = ridge(x) + U * (0.007 + 0.006 * hr());
          const len = U * (0.008 + 0.03 * (drift - 0.42) * (0.5 + hr()));
          g.moveTo(x, y0);
          g.lineTo(x - len * 0.55, y0 + len);
        }
        g.stroke();
      }
    }
  }

  // ---------- land ----------
  // smooth seeded 1-D value noise, 0..1
  function vnoise(x) {
    const i = Math.floor(x), fx = x - i, e = fx * fx * (3 - 2 * fx);
    const hsh = (n) => (Math.imul((n ^ seed) | 0, 0x9e3779b1) >>> 8) / 16777216;
    return hsh(i) + (hsh(i + 1) - hsh(i)) * e;
  }
  function bareTree(g, rnd, x, y, h) {
    g.lineCap = "round";
    const grow = (bx, by, ang, len, wd, depth) => {
      const bend = (rnd() - 0.5) * 0.25;
      const ex = bx + Math.sin(ang + bend) * len, ey = by - Math.cos(ang + bend) * len;
      g.lineWidth = Math.max(0.7, wd);
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(bx + Math.sin(ang) * len * 0.5, by - Math.cos(ang) * len * 0.5, ex, ey);
      g.stroke();
      if (depth <= 0 || len < Math.max(2.5, h * 0.035)) return;
      // the leader carries on upward; one or two limbs break away to the side
      grow(ex, ey, ang * 0.7 + (rnd() - 0.5) * 0.5, len * (0.72 + rnd() * 0.14), wd * 0.72, depth - 1);
      const limbs = rnd() < 0.4 ? 2 : 1;
      let side = rnd() < 0.5 ? -1 : 1;
      for (let c = 0; c < limbs; c++) {
        grow(ex, ey, ang * 0.6 + side * (0.5 + rnd() * 0.45), len * (0.55 + rnd() * 0.2), wd * 0.55, depth - 1);
        side = -side;
      }
    };
    grow(x, y, (rnd() - 0.5) * 0.12, h * 0.3, h * 0.04, 7);
  }

  function pylon(g, x, y, h) {
    const lw = Math.max(0.9, h * 0.014);
    g.lineWidth = lw;
    g.lineCap = "butt";
    const half = (t) => h * (0.115 - 0.095 * Math.min(1, t / 0.62)); // leg spread at height t
    const tips = [];
    g.beginPath();
    // legs
    g.moveTo(x - half(0), y); g.lineTo(x - half(0.62), y - h * 0.62); g.lineTo(x - h * 0.012, y - h);
    g.moveTo(x + half(0), y); g.lineTo(x + half(0.62), y - h * 0.62); g.lineTo(x + h * 0.012, y - h);
    // bracing
    const lev = [0, 0.16, 0.31, 0.44, 0.54, 0.62, 0.72, 0.82, 0.92];
    for (let i = 0; i < lev.length - 1; i++) {
      const a = lev[i], b = lev[i + 1];
      const wa = a <= 0.62 ? half(a) : h * 0.02, wb = b <= 0.62 ? half(b) : h * 0.02;
      g.moveTo(x - wa, y - h * a); g.lineTo(x + wb, y - h * b);
      g.moveTo(x + wa, y - h * a); g.lineTo(x - wb, y - h * b);
      g.moveTo(x - wb, y - h * b); g.lineTo(x + wb, y - h * b);
    }
    // cross-arms
    for (const [t, reach] of [[0.64, 0.25], [0.78, 0.3], [0.92, 0.2]]) {
      const ay = y - h * t;
      g.moveTo(x - h * reach, ay); g.lineTo(x + h * reach, ay);
      g.moveTo(x - h * reach, ay); g.lineTo(x - h * 0.02, ay - h * 0.05);
      g.moveTo(x + h * reach, ay); g.lineTo(x + h * 0.02, ay - h * 0.05);
      tips.push([x - h * reach, ay + h * 0.03], [x + h * reach, ay + h * 0.03]);
      g.moveTo(x - h * reach, ay); g.lineTo(x - h * reach, ay + h * 0.03);
      g.moveTo(x + h * reach, ay); g.lineTo(x + h * reach, ay + h * 0.03);
    }
    g.stroke();
    return tips;
  }

  function drawLand(g) {
    g.clearRect(0, 0, W, H);
    g.fillStyle = pal.land;
    g.strokeStyle = pal.land;
    const lr = mulberry(seed ^ 0x1a4d);
    const p = [lr() * TAU, lr() * TAU, lr() * TAU, lr() * TAU, lr() * TAU];
    const step = Math.max(1.5, U * 0.003);

    // hedgerow: ragged scrub in stretches, with gaps of open ground between
    const hedge = (x) => {
      if (style !== "treeline") return 0;
      const q = x / U;
      const there = clamp((vnoise(q * 1.7 + p[1]) - 0.16) * 3.2, 0, 1);
      const body = 0.3 + 0.7 * vnoise(q * 6 + p[2]);
      const rag = 0.6 * vnoise(q * 31 + p[3]) + 0.4 * vnoise(q * 83 + p[0]);
      return U * there * (0.014 + 0.068 * body * body * (0.45 + 0.55 * rag));
    };
    const top = (x) => {
      let y = groundY(x) - hedge(x);
      if (style === "wires") {
        const q = x / U;
        y -= U * (0.004 + 0.007 * vnoise(q * 9 + p[2]) + 0.004 * vnoise(q * 37 + p[3]));
      }
      return y;
    };
    const fine = Math.max(1, U * 0.0015);
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W + fine; x += fine) g.lineTo(x, top(x));
    g.lineTo(W, H);
    g.closePath();
    g.fill();

    // grass tufts all along the ground, twigs standing out of the scrub
    const tr = mulberry(seed ^ 0x7f19);
    g.lineCap = "round";
    g.lineWidth = Math.max(0.8, U * 0.0013);
    g.beginPath();
    for (let x = 0; x < W; x += U * (0.0025 + tr() * 0.008)) {
      const hh = hedge(x), y = top(x) + 1;
      if (hh > U * 0.012) {
        const len = U * (0.004 + tr() * 0.013), lean = (tr() - 0.5) * len * 0.9;
        g.moveTo(x, y);
        g.lineTo(x + lean, y - len);
        if (tr() < 0.4) { g.moveTo(x + lean * 0.5, y - len * 0.5); g.lineTo(x + lean * 0.5 + len * 0.3 * (tr() - 0.5) * 2, y - len * 0.9); }
      } else {
        const blades = 2 + Math.floor(tr() * 3), len = U * (0.003 + tr() * 0.006);
        for (let b = 0; b < blades; b++) {
          const lean = (b - (blades - 1) / 2) * len * 0.45 + (tr() - 0.5) * len * 0.3;
          g.moveTo(x, y);
          g.lineTo(x + lean, y - len * (0.7 + tr() * 0.5));
        }
      }
    }
    g.stroke();

    if (style === "treeline" || style === "none") {
      // a run of fence, with a field gate at one end
      const fr = mulberry(seed ^ 0xfe2c);
      const x0 = W * (0.05 + fr() * 0.6), run = Math.min(W * 0.4, U * (0.5 + fr() * 0.7));
      const ph = U * 0.034, gapP = U * 0.06;
      g.lineCap = "butt";
      g.lineWidth = Math.max(1, U * 0.0032);
      g.beginPath();
      const posts = [];
      for (let x = x0; x <= x0 + run; x += gapP * (0.85 + fr() * 0.3)) {
        const y = groundY(x) + 1, tip = (fr() - 0.5) * ph * 0.14;
        posts.push([x + tip, y - ph * (0.92 + fr() * 0.16)]);
        g.moveTo(x, y);
        g.lineTo(posts[posts.length - 1][0], posts[posts.length - 1][1]);
      }
      g.stroke();
      g.lineWidth = Math.max(0.7, U * 0.0011);
      g.beginPath();
      for (const drop of [0.12, 0.5]) {
        posts.forEach((q, i) => (i ? g.lineTo(q[0], q[1] + ph * drop) : g.moveTo(q[0], q[1] + ph * drop)));
      }
      g.stroke();
      const gx = fr() < 0.5 ? x0 - U * 0.095 : posts[posts.length - 1][0] + U * 0.012;
      const gw = U * 0.08, gy = groundY(gx + gw / 2) + 1, gh = ph * 0.95;
      g.lineWidth = Math.max(0.9, U * 0.0022);
      g.beginPath();
      g.rect(gx, gy - gh, gw, gh * 0.86);
      for (const b of [0.29, 0.57]) { g.moveTo(gx, gy - gh + gh * 0.86 * b); g.lineTo(gx + gw, gy - gh + gh * 0.86 * b); }
      g.moveTo(gx, gy - gh * 0.14); g.lineTo(gx + gw, gy - gh);
      g.stroke();
      g.lineWidth = Math.max(1, U * 0.0036);
      g.beginPath();
      g.moveTo(gx, gy); g.lineTo(gx, gy - gh * 1.12);
      g.moveTo(gx + gw, gy); g.lineTo(gx + gw, gy - gh * 1.12);
      g.stroke();
    }

    if (style === "treeline") {
      // bare trees in loose company: a pair or three together, one alone,
      // none of them the same size
      const stands = clamp(Math.round(W / (U * 0.85)) + (lr() < 0.5 ? 1 : 0), 1, 4);
      const spots = [];
      for (let i = 0; i < stands; i++) {
        let cx = 0;
        for (let tries = 0; tries < 12; tries++) {
          cx = W * (0.05 + lr() * 0.9);
          if (spots.every((sx) => Math.abs(sx - cx) > U * 0.34)) break;
        }
        spots.push(cx);
        const many = lr() < 0.55 ? 1 + Math.floor(lr() * 2.4) : 0;
        const lead = U * (0.2 + lr() * 0.14);
        bareTree(g, lr, cx, groundY(cx) + 2, lead);
        let off = 0;
        for (let k = 0; k < many; k++) {
          off += U * (0.05 + lr() * 0.09);
          const tx = cx + (k % 2 ? -off : off);
          bareTree(g, lr, tx, groundY(tx) + 2, lead * (0.38 + lr() * 0.4));
        }
      }
    } else if (style === "wires") {
      // a line of pylons striding off towards one side
      const flip = lr() < 0.5;
      const n = clamp(Math.round(W / (U * 0.75)) + 2, 3, 6);
      const posts = [];
      let x = -0.08 + lr() * 0.1;
      for (let i = 0; i < n + 1; i++) {
        const near = 1 - i / n; // 1 nearest .. 0 farthest
        const h = U * (0.1 + 0.26 * near * near);
        posts.push([flip ? 1 - x : x, h]);
        x += (0.16 + 0.34 * near) * (2.6 / n) * 0.9;
      }
      const all = posts.map(([fx, h]) => pylon(g, W * fx, groundY(W * fx) + 2, h));
      g.lineWidth = Math.max(0.8, U * 0.0016);
      g.beginPath();
      for (let i = 0; i < all.length - 1; i++) {
        for (let k = 0; k < all[i].length; k++) {
          const a = all[i][k], b = all[i + 1][k];
          const sag = Math.abs(b[0] - a[0]) * 0.07;
          g.moveTo(a[0], a[1]);
          g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag * 2, b[0], b[1]);
        }
      }
      // the nearest span runs off the edge
      for (let k = 0; k < all[0].length; k++) {
        const a = all[0][k], off = flip ? W * 1.25 : -W * 0.25;
        g.moveTo(a[0], a[1]);
        g.quadraticCurveTo((a[0] + off) / 2, a[1] + Math.abs(off - a[0]) * 0.12, off, a[1] - U * 0.05);
      }
      g.stroke();
    } else if (style === "reeds") {
      // reedbed across the foreground: stems, blades and seed heads
      g.lineCap = "round";
      const n = Math.round(clamp(W / (U * 0.011), 24, 420));
      const b1 = lr() * TAU, b2 = lr() * TAU;
      for (let i = 0; i < n; i++) {
        const x = (i + lr()) / n * W;
        const q = x / U;
        // the bed rises and thins in drifts
        const drift = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(q * 1.7 + b1) * Math.cos(q * 0.6 + b2), 1.4);
        const h = U * (0.05 + 0.2 * drift * (0.45 + 0.55 * lr()));
        const lean = (lr() - 0.5) * h * 0.5 + h * 0.12;
        const y0 = H + 2, x1 = x + lean, y1 = H - (H - horizonY) - h;
        const kind = lr();
        if (kind < 0.42) {
          // blade
          const bw = U * (0.004 + lr() * 0.004);
          g.beginPath();
          g.moveTo(x - bw, y0);
          g.quadraticCurveTo(x - bw + lean * 0.2, (y0 + y1) / 2, x1, y1);
          g.quadraticCurveTo(x + bw + lean * 0.3, (y0 + y1) / 2, x + bw, y0);
          g.closePath();
          g.fill();
        } else {
          g.lineWidth = Math.max(0.8, U * 0.0028);
          g.beginPath();
          g.moveTo(x, y0);
          g.quadraticCurveTo(x + lean * 0.25, (y0 + y1) / 2, x1, y1);
          g.stroke();
          if (kind > 0.62) {
            // seed head: a soft plume leaning with the stem
            const dx = lean * 0.75, dy = -(y0 - y1) * 0.5;
            const m = Math.hypot(dx, dy) || 1, hl = U * (0.022 + lr() * 0.02);
            g.lineWidth = Math.max(1.4, U * (0.007 + lr() * 0.004));
            g.beginPath();
            g.moveTo(x1 - (dx / m) * hl * 0.2, y1 - (dy / m) * hl * 0.2);
            g.lineTo(x1 + (dx / m) * hl, y1 + (dy / m) * hl);
            g.stroke();
          }
        }
      }
    }
  }

  // ---------- birds ----------
  // Large birds are chevrons flying nose first with wings mid-beat; as they
  // shrink they become dashes and then specks, and the flock reads as density.
  function drawFlock(t) {
    flockState(t, P0x, P0y);
    flockState(t + 0.03, P1x, P1y);
    const g = gFl;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.strokeStyle = pal.bird;
    g.lineCap = "round";
    g.lineJoin = "round";
    const chevron = span >= 4.2;
    for (let layer = 0; layer < 3; layer++) {
      g.globalAlpha = soft ? 0.72 + layer * 0.14 : 1;
      const lw = span * (chevron ? 0.2 : 0.5) * (0.84 + layer * 0.14);
      g.lineWidth = Math.max(pal.mono ? 1.25 : 1, lw);
      g.beginPath();
      for (let i = 0; i < N; i++) {
        if (B_L[i] !== layer) continue;
        const x = P0x[i], y = P0y[i];
        if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        let hx = P1x[i] - x, hy = P1y[i] - y;
        const m = Math.hypot(hx, hy);
        if (m > 1e-4) { hx /= m; hy /= m; } else { hx = 1; hy = 0; }
        const s = span * B_S[i];
        if (chevron) {
          const beat = Math.sin(B_F[i] + B_FR[i] * t);
          const half = s * (0.5 - 0.1 * beat * beat), sweep = s * (0.2 + 0.2 * beat);
          const bx = x + hx * s * 0.16, by = y + hy * s * 0.16;
          g.moveTo(x - hy * half - hx * sweep, y + hx * half - hy * sweep);
          g.lineTo(bx, by);
          g.lineTo(x + hy * half - hx * sweep, y - hx * half - hy * sweep);
        } else {
          const half = s * 0.42;
          g.moveTo(x - hy * half, y + hx * half);
          g.lineTo(x + hy * half, y - hx * half);
        }
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // ---------- layout ----------
  let lastT = tauOf(live ? liveMinutes(nowMin) : nowMin);
  function layout() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return false;
    W = w; H = h;
    dpr = clamp((typeof devicePixelRatio === "number" && devicePixelRatio) || 1, 1, 2);
    for (const c of [cBg, cFl, cFg]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    gBg.setTransform(dpr, 0, 0, dpr, 0, 0);
    gFg.setTransform(dpr, 0, 0, dpr, 0, 0);
    U = Math.min(W * 0.9, H);
    horizonY = H * HORIZONS[style];
    midX = W / 2;
    midY = horizonY * 0.52;
    extX = W * 0.46;
    extY = horizonY * 0.46;
    wide = Math.min(extX, extY * 1.15) * 0.54;
    // very wide cells let the flock run long; tall cells let it stand on end
    stretch = clamp(extX / (extY * 1.7), 1, 1.2);
    roam = clamp(1 + 2 * (extX / extY - 1.3), 1, 3.4);
    tilt = clamp((extY / extX - 1) * 2, 0, 1) * 1.15;
    span = clamp(0.24 * Math.sqrt((W * horizonY) / N), 1.3, 15);
    drawSky(gBg);
    drawLand(gFg);
    drawFlock(lastT);
    return true;
  }
  layout();
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      if (!host.isConnected) { ro.disconnect(); return; }
      if (host.clientWidth !== W || host.clientHeight !== H) layout();
    });
    ro.observe(host);
  }

  if (!live) return;

  // ---------- live movement ----------
  // Only the bird layer is redrawn; sky and land stay as painted. The loop
  // ends by itself when the host re-renders the widget (this markup is
  // replaced and a new render starts its own loop on the shared clock).
  let lastDraw = 0;
  function frame(now) {
    if (!host.isConnected) return;
    if (W && now - lastDraw >= 30) {
      lastDraw = now;
      lastT = tauOf(liveMinutes(nowMin));
      drawFlock(lastT);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
