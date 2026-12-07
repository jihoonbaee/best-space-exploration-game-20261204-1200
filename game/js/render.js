const TAU = Math.PI * 2;
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const renderer = {
    canvas, ctx,
    width: 0, height: 0, dpr: 1,
    stars: null,
    cam: { x: 0, y: 0, zoom: 1, shake: 0, shakeX: 0, shakeY: 0, biasX: 0, biasY: 0 },
    particles: [],
    bursts: [],
    time: 0,
  };
  renderer.resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    renderer.width = w;
    renderer.height = h;
    renderer.dpr = dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderer.stars = buildStarfield(w, h);
  };
  return renderer;
}
function buildStarfield(w, h) {
  const depths = [];
  const layerCount = 6;
  const counts = [1500, 1080, 780, 520, 340, 210];
  const ranges = [[0.1, 0.35], [0.28, 0.62], [0.5, 0.92], [0.75, 1.2], [1.0, 1.5], [1.25, 1.85]];
  for (let i = 0; i < layerCount; i++) {
    const stars = [];
    for (let s = 0; s < counts[i]; s++) {
      stars.push({
        x: Math.random() * (w + 400),
        y: Math.random() * (h + 400),
        r: (0.32 + Math.random() * 1.5) * (i + 1) * 0.44,
        a: 0.2 + Math.random() * 0.78,
        tw: Math.random() * TAU,
        hue: Math.random() < 0.16 ? (Math.random() < 0.5 ? '#a8d8ff' : '#ffd9a8') : '#eaf6ff',
      });
    }
    depths.push({ stars, range: ranges[i], par: 0.09 + i * 0.11 });
  }
  return depths;
}
export function updateCamera(renderer, ship, dt, speed) {
  const cam = renderer.cam;
  cam.shake = Math.max(0, cam.shake - dt * 2.6);
  const mag = cam.shake * 18;
  cam.shakeX = (Math.random() - 0.5) * mag;
  cam.shakeY = (Math.random() - 0.5) * mag;
  if (cam.lock) return;
  const lookahead = 0.22;
  const targetX = ship.x + ship.vx * lookahead;
  const targetY = ship.y + ship.vy * lookahead;
  const k = 1 - Math.pow(0.001, dt);
  cam.x += (targetX - cam.x) * k;
  cam.y += (targetY - cam.y) * k;
  if (cam.biasX === undefined) cam.biasX = 0;
  if (cam.biasY === undefined) cam.biasY = 0;
}
export function shakeCamera(renderer, amount) {
  renderer.cam.shake = Math.min(1.4, renderer.cam.shake + amount);
}
function worldToScreen(renderer, x, y) {
  const cam = renderer.cam;
  return {
    x: x - cam.x + renderer.width / 2 + cam.shakeX + (cam.biasX || 0),
    y: y - cam.y + renderer.height / 2 + cam.shakeY + (cam.biasY || 0),
  };
}
export { worldToScreen };
export function spawnThrustParticle(renderer, ship, dt) {
  const back = ship.angle + Math.PI;
  const spread = (Math.random() - 0.5) * 0.6;
  const speed = 200 + Math.random() * 250;
  const ox = Math.cos(back) * 58;
  const oy = Math.sin(back) * 58;
  renderer.particles.push({
    x: ship.x + ox, y: ship.y + oy,
    vx: ship.vx * 0.22 + Math.cos(back + spread) * speed,
    vy: ship.vy * 0.22 + Math.sin(back + spread) * speed,
    life: 1,
    decay: 0.85 + Math.random() * 0.75,
    r: 5 + Math.random() * 7,
    hot: Math.random() < 0.72,
  });
}
export function spawnScanPulse(renderer, target) {
  renderer.bursts.push({
    x: target.x, y: target.y, r: target.radius, life: 1, decay: 1.3, kind: 'ring',
    color: '#5fe6ff',
  });
}
export function spawnDiscoveryBurst(renderer, target) {
  renderer.bursts.push({
    x: target.x, y: target.y, r: target.radius, life: 1, decay: 0.9, kind: 'burst',
    color: '#ffe39a',
  });
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * TAU;
    const sp = 60 + Math.random() * 180;
    renderer.particles.push({
      x: target.x, y: target.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 1, decay: 1.1 + Math.random(), r: 1.4 + Math.random() * 2.2, hot: true, gold: true,
    });
  }
}
function updateParticles(renderer, dt) {
  const ps = renderer.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.4 * dt;
    p.vy *= 1 - 1.4 * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) ps.splice(i, 1);
  }
  const bs = renderer.bursts;
  for (let i = bs.length - 1; i >= 0; i--) {
    bs[i].life -= bs[i].decay * dt;
    if (bs[i].life <= 0) bs.splice(i, 1);
  }
}
export function drawScene(renderer, state) {
  const { ctx } = renderer;
  const dt = state.dt;
  renderer.time += dt;
  updateParticles(renderer, dt);
  if (state.mode === 'surface') {
    drawSurfaceScene(renderer, state);
    return;
  }
  drawBackground(renderer, state);
  drawNebulae(renderer, state);
  drawStarfield(renderer, state);
  drawBackgroundPlanets(renderer, state);
  ctx.save();
  drawHazards(renderer, state);
  drawCurrent(renderer, state);
  drawRouteArrows(renderer, state);
  drawSites(renderer, state);
  drawBeacon(renderer, state);
  if (state.mission && state.mission.core) drawAtlasPulse(renderer, state);
  drawPlanets(renderer, state);
  drawBursts(renderer, state);
  drawParticles(renderer, state);
  drawShip(renderer, state);
  drawScanRing(renderer, state);
  ctx.restore();
  drawVignette(renderer, state);
}
function drawBackground(renderer, state) {
  const { ctx } = renderer;
  const g = ctx.createRadialGradient(
    renderer.width * 0.5, renderer.height * 0.42, 40,
    renderer.width * 0.5, renderer.height * 0.5, renderer.width * 0.8
  );
  g.addColorStop(0, '#12233d');
  g.addColorStop(0.55, '#0a1424');
  g.addColorStop(1, '#04070f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, renderer.width, renderer.height);
}
function drawNebulae(renderer, state) {
  const { ctx } = renderer;
  const cam = renderer.cam;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const neb of state.cluster.sky.nebulae) {
    const par = 0.12;
    const sx = neb.x - cam.x * par + renderer.width / 2;
    const sy = neb.y - cam.y * par + renderer.height / 2;
    const radius = neb.r;
    if (sx < -radius * 1.4 || sx > renderer.width + radius * 1.4 || sy < -radius * 1.4 || sy > renderer.height + radius * 1.4) continue;
    const outer = ctx.createRadialGradient(sx, sy, radius * 0.15, sx, sy, radius * 1.25);
    outer.addColorStop(0, hexA(neb.color, neb.alpha * 0.9));
    outer.addColorStop(0.5, hexA(neb.color, neb.alpha * 0.38));
    outer.addColorStop(1, hexA(neb.inner, 0));
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 1.25, 0, TAU);
    ctx.fill();
    const inner = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 0.6);
    inner.addColorStop(0, hexA(neb.color, Math.min(1, neb.alpha * 1.6)));
    inner.addColorStop(1, hexA(neb.inner, 0));
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 0.6, 0, TAU);
    ctx.fill();
    const ox = sx + Math.cos(neb.phase) * radius * 0.42;
    const oy = sy + Math.sin(neb.phase) * radius * 0.42;
    const lobe = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius * 0.7);
    lobe.addColorStop(0, hexA(neb.color, neb.alpha * 0.75));
    lobe.addColorStop(1, hexA(neb.inner, 0));
    ctx.fillStyle = lobe;
    ctx.beginPath();
    ctx.arc(ox, oy, radius * 0.7, 0, TAU);
    ctx.fill();
  }
  const washes = state.cluster.sky && state.cluster.sky.nebulaWashes;
  if (washes) {
    const W = renderer.width;
    const H = renderer.height;
    const t = renderer.time;
    for (const w of washes) {
      const sx = W * w.ax + Math.cos(t * 0.02 + w.phase) * W * 0.05;
      const sy = H * w.ay + Math.sin(t * 0.017 + w.phase) * H * 0.05;
      const radius = Math.min(W, H) * w.r;
      const g = ctx.createRadialGradient(sx, sy, radius * 0.1, sx, sy, radius);
      g.addColorStop(0, hexA(w.color, w.alpha));
      g.addColorStop(0.55, hexA(w.color, w.alpha * 0.4));
      g.addColorStop(1, hexA(w.inner, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}
function drawStarfield(renderer, state) {
  const { ctx } = renderer;
  const cam = renderer.cam;
  const t = renderer.time;
  ctx.save();
  for (const layer of renderer.stars) {
    for (const s of layer.stars) {
      const par = layer.par;
      let sx = (s.x - cam.x * par) % (renderer.width + 400);
      let sy = (s.y - cam.y * par) % (renderer.height + 400);
      if (sx < 0) sx += renderer.width + 400;
      if (sy < 0) sy += renderer.height + 400;
      const tw = 0.7 + 0.3 * Math.sin(t * 1.6 + s.tw);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = s.hue;
      ctx.beginPath();
      ctx.arc(sx - 200, sy - 200, s.r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawBackgroundPlanets(renderer, state) {
  const { ctx } = renderer;
  const cam = renderer.cam;
  const t = renderer.time;
  const planets = state.cluster.sky && state.cluster.sky.backgroundPlanets;
  if (!planets) return;
  ctx.save();
  for (const bp of planets) {
    const par = 0.16;
    const sx = renderer.width * bp.ax - cam.x * par * 0.12;
    const sy = renderer.height * bp.ay - cam.y * par * 0.12;
    const r = bp.r;
    if (sx < -r * 2 || sx > renderer.width + r * 2 || sy < -r * 2 || sy > renderer.height + r * 2) continue;
    ctx.globalAlpha = bp.alpha;
    drawPlanetBody(ctx, sx, sy, r, bp.type, bp.seed, t);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
function drawHazards(renderer, state) {
  const { ctx } = renderer;
  for (const h of state.cluster.hazards) {
    const p = worldToScreen(renderer, h.x, h.y);
    const r = h.radius;
    if (p.x < -r || p.x > renderer.width + r || p.y < -r || p.y > renderer.height + r) continue;
    if (h.kind === 'ionshoal' && h.revealed) drawIonShoal(renderer, h, p);
  }
}
function drawIonShoal(renderer, h, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(p.x, p.y, h.radius * 0.1, p.x, p.y, h.radius);
  g.addColorStop(0, 'rgba(255,140,90,0.20)');
  g.addColorStop(0.55, 'rgba(255,90,70,0.14)');
  g.addColorStop(1, 'rgba(180,30,40,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, h.radius, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const wob = Math.sin(t * 1.7 + i * 2.1) * h.radius * 0.05;
    ctx.strokeStyle = `rgba(255,120,90,${0.34 - i * 0.09})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, h.radius * (0.68 + i * 0.16) + wob, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const a0 = t * 0.5 + i * 1.07;
    const a1 = a0 + 0.7 + Math.sin(t + i) * 0.2;
    const r0 = h.radius * (0.25 + ((i * 0.13) % 0.6));
    const r1 = h.radius * (0.5 + ((i * 0.21) % 0.45));
    ctx.strokeStyle = `rgba(255,190,140,${0.4 + 0.3 * Math.sin(t * 5 + i)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a0) * r0, p.y + Math.sin(a0) * r0);
    const mx = p.x + Math.cos((a0 + a1) / 2) * (r0 + r1) * 0.55;
    const my = p.y + Math.sin((a0 + a1) / 2) * (r0 + r1) * 0.55;
    ctx.lineTo(mx + Math.sin(t * 8 + i) * 9, my + Math.cos(t * 7 + i) * 9);
    ctx.lineTo(p.x + Math.cos(a1) * r1, p.y + Math.sin(a1) * r1);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(255,170,130,0.95)';
  ctx.font = 'bold 12px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ION SHOALS', p.x, p.y - h.radius - 10);
  ctx.fillStyle = 'rgba(255,140,120,0.9)';
  ctx.font = '9px "SF Mono", Consolas, monospace';
  ctx.fillText('HULL HAZARD', p.x, p.y - h.radius + 3);
  ctx.restore();
}
function drawSites(renderer, state) {
  const { ctx } = renderer;
  for (const s of state.cluster.sites) {
    if (s.hidden) continue;
    if (s.kind === 'radiation' || s.kind === 'asteroid') continue;
    const p = worldToScreen(renderer, s.x, s.y);
    if (p.x < -80 || p.x > renderer.width + 80 || p.y < -80 || p.y > renderer.height + 80) continue;
    if (s.kind === 'depot') drawDepot(renderer, s, p);
    else if (s.kind === 'wreck') drawWreck(renderer, s, p);
    else if (s.kind === 'signal') drawSignal(renderer, s, p);
    else if (s.kind === 'relay') drawRelay(renderer, s, p);
    else if (s.kind === 'cache') drawCache(renderer, s, p);
    else if (s.kind === 'wormhole') drawWormhole(renderer, s, p);
  }
}
function drawCurrent(renderer, state) {
  const c = state.cluster.current;
  if (!c || !c.revealed) return;
  const { ctx } = renderer;
  const t = renderer.time;
  const a = worldToScreen(renderer, c.ax, c.ay);
  const b = worldToScreen(renderer, c.bx, c.by);
  if (Math.max(a.x, b.x) < -200 || Math.min(a.x, b.x) > renderer.width + 200) return;
  const ang = Math.atan2(c.by - c.ay, c.bx - c.ax);
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  grad.addColorStop(0, 'rgba(90,220,255,0.16)');
  grad.addColorStop(0.5, 'rgba(120,180,255,0.08)');
  grad.addColorStop(1, 'rgba(150,140,255,0.14)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = c.width * 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([26, 20]);
  ctx.lineDashOffset = -(t * 90) % 46;
  ctx.strokeStyle = 'rgba(180,245,255,0.55)';
  ctx.lineWidth = 2.2;
  for (const off of [-0.55, 0, 0.55]) {
    ctx.beginPath();
    ctx.moveTo(a.x + nx * c.width * off, a.y + ny * c.width * off);
    ctx.lineTo(b.x + nx * c.width * off, b.y + ny * c.width * off);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const lit = Math.max(c.mouthLit, 0.5 + 0.5 * Math.sin(t * 2.4));
  for (let i = 0; i < 2; i++) {
    ctx.strokeStyle = `rgba(160,240,255,${0.35 + 0.35 * lit - i * 0.15})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(a.x, a.y, 16 + i * 10 + lit * 4, 0, TAU);
    ctx.stroke();
  }
  const mg = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, 46);
  mg.addColorStop(0, `rgba(190,250,255,${0.55 * lit})`);
  mg.addColorStop(1, 'rgba(90,180,255,0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(a.x, a.y, 46, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(200,245,255,0.95)';
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VELA CURRENT', a.x, a.y - 40);
  ctx.restore();
}
function drawRouteArrows(renderer, state) {
  if (!state.mission || !state.mission.vela) return;
  const { ctx } = renderer;
  const cluster = state.cluster;
  const coreStage = !!state.mission.reefKey;
  const from = coreStage ? cluster.relayK : cluster.kestrel;
  const safeTo = coreStage ? cluster.beacon : cluster.relayK;
  const viaDepot = !coreStage ? cluster.depot : null;
  const chosen = state.route && state.route.committed ? state.route.choice : null;
  const A = worldToScreen(renderer, from.x, from.y);
  const Braw = worldToScreen(renderer, safeTo.x, safeTo.y);
  const D = viaDepot ? worldToScreen(renderer, viaDepot.x, viaDepot.y) : null;
  const clampToScreen = (p, margin = 42) => {
    let x = p.x; let y = p.y;
    if (x < margin) x = margin;
    if (x > renderer.width - margin) x = renderer.width - margin;
    if (y < margin) y = margin;
    if (y > renderer.height - margin) y = renderer.height - margin;
    return { x, y, clamped: x !== p.x || y !== p.y };
  };
  const Bc = clampToScreen(Braw);
  const B = Bc;
  ctx.save();
  ctx.strokeStyle = chosen === 'safe' ? 'rgba(255,214,148,0.98)' : 'rgba(255,198,115,0.72)';
  ctx.lineWidth = chosen === 'safe' ? 7 : 5;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(A.x, A.y);
  if (D) {
    ctx.quadraticCurveTo(D.x + 30, D.y - 20, D.x, D.y);
    ctx.quadraticCurveTo((D.x + B.x) / 2 - 40, (D.y + B.y) / 2 + 40, B.x, B.y);
  } else {
    ctx.quadraticCurveTo((A.x + B.x) / 2, Math.min(A.y, B.y) - 150, B.x, B.y);
  }
  ctx.stroke();
  const C0 = worldToScreen(renderer, cluster.current.ax, cluster.current.ay);
  const C1raw = worldToScreen(renderer, cluster.current.bx, cluster.current.by);
  const C1 = clampToScreen(C1raw);
  const ang = Math.atan2(C1.y - C0.y, C1.x - C0.x);
  ctx.strokeStyle = chosen === 'current' ? 'rgba(200,180,255,1)' : 'rgba(169,154,255,0.9)';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = chosen === 'current' ? 7 : 5;
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const x = C0.x + (C1.x - C0.x) * t;
    const y = C0.y + (C1.y - C0.y) * t;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * 13, y + Math.sin(ang) * 13);
    ctx.lineTo(x + Math.cos(ang + 2.5) * 13, y + Math.sin(ang + 2.5) * 13);
    ctx.lineTo(x + Math.cos(ang - 2.5) * 13, y + Math.sin(ang - 2.5) * 13);
    ctx.closePath();
    ctx.fill();
  }
  ctx.textAlign = 'center';
  if (D) {
    ctx.strokeStyle = 'rgba(255,214,148,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(D.x, D.y, 24, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,226,186,0.98)';
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText('DEPOT K-12', D.x, D.y - 38);
    ctx.font = 'bold 22px "SF Mono", Consolas, monospace';
    ctx.fillText('SAFE F−28 · H0 · 2:30', (A.x + D.x) / 2, (A.y + D.y) / 2 - 22);
  }
  const midC = { x: (C0.x + C1.x) / 2, y: (C0.y + C1.y) / 2 };
  ctx.fillStyle = 'rgba(218,204,255,0.98)';
  ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText('VELA CURRENT', midC.x, midC.y + 48);
  ctx.font = 'bold 22px "SF Mono", Consolas, monospace';
  ctx.fillStyle = 'rgba(255,155,140,0.98)';
  ctx.fillText(coreStage && state.ship.sailInstalled ? 'F−4 · H−8 · 0:45' : 'F−8 · H−16 · 0:45', midC.x, midC.y + 76);
  ctx.fillStyle = 'rgba(255,232,190,0.98)';
  ctx.beginPath();
  ctx.arc(B.x, B.y, 12, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,148,0.95)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(B.x, B.y, 22, 0, TAU);
  ctx.stroke();
  if (Bc.clamped) {
    ctx.fillStyle = 'rgba(255,232,190,0.98)';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = B.x > renderer.width - 120 ? 'right' : 'left';
    ctx.fillText(coreStage ? 'CORE →' : 'RELAY K →', B.x + (B.x > renderer.width - 120 ? -30 : 30), B.y - 22);
  }
  ctx.restore();
}
function drawRelay(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = s.arrived ? '#ffe39a' : '#c48bff';
  ctx.fillStyle = 'rgba(28,30,46,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, 18); ctx.lineTo(-2, -14); ctx.lineTo(4, -22); ctx.lineTo(8, -8); ctx.lineTo(5, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, 6); ctx.lineTo(18, -2); ctx.lineTo(20, 4); ctx.lineTo(9, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const pulse = 0.6 + 0.4 * Math.sin(t * 3 + s.x);
  const g = ctx.createRadialGradient(2, -22, 0, 2, -22, 22);
  g.addColorStop(0, `rgba(255,227,154,${0.85 * pulse})`);
  g.addColorStop(1, 'rgba(196,139,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(2, -22, 22, 0, TAU);
  ctx.fill();
  ctx.fillStyle = s.arrived ? '#ffe39a' : 'rgba(230,205,255,0.95)';
  ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RELAY K', 0, 44);
  if (s.arrived) {
    ctx.fillStyle = 'rgba(255,227,154,0.95)';
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.fillText('◆ ARRIVED', 0, 62);
  }
  ctx.restore();
}
function drawDepot(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const pulse = 0.6 + 0.4 * Math.sin(t * 2 + s.x);
  ctx.strokeStyle = `rgba(255,194,102,${0.3 + pulse * 0.3})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 30, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#1c2433';
  ctx.strokeStyle = '#ffc266';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const x = p.x + Math.cos(a) * 12;
    const y = p.y + Math.sin(a) * 12;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd694';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,226,186,0.95)';
  ctx.font = 'bold 22px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(s.name, p.x, p.y + 52);
  ctx.restore();
}
function drawCache(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.6 + s.x);
  ctx.strokeStyle = `rgba(150,240,255,${0.35 + pulse * 0.3})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 23, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(210,250,255,0.9)';
  for (let i = 0; i < 3; i++) {
    const a = t * 0.3 + (i / 3) * TAU;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 13, 4, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = s.collected ? 'rgba(140,180,195,0.75)' : 'rgba(200,248,255,0.95)';
  ctx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(s.collected ? 'ICE WELL · EMPTY' : 'ICE WELL', p.x, p.y + 48);
  ctx.restore();
}
function drawWreck(renderer, s, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(0.5 + Math.sin(t * 0.3 + s.x) * 0.08);
  ctx.fillStyle = '#5a5f6b';
  ctx.strokeStyle = '#8a94a8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-18, -6); ctx.lineTo(4, -11); ctx.lineTo(20, -3);
  ctx.lineTo(12, 8); ctx.lineTo(-8, 10); ctx.lineTo(-20, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140,150,170,0.45)';
  ctx.beginPath();
  ctx.moveTo(-4, -10); ctx.lineTo(-2, 9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(214,175,255,0.95)';
  ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.rotate(-(0.5 + Math.sin(t * 0.3 + s.x) * 0.08));
  ctx.fillText('LONG WINTER', 0, 30);
  ctx.restore();
}
function drawBeacon(renderer, state) {
  const beacon = state.cluster.beacon;
  const p = worldToScreen(renderer, beacon.x, beacon.y);
  if (p.x < -200 || p.x > renderer.width + 200 || p.y < -200 || p.y > renderer.height + 200) return;
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 160);
  g.addColorStop(0, 'rgba(255,225,160,0.5)');
  g.addColorStop(0.3, 'rgba(255,190,90,0.12)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 160, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const ph = ((t * 0.35 + i / 4) % 1);
    ctx.strokeStyle = `rgba(255,214,148,${0.62 * (1 - ph)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34 + ph * 150, 0, TAU);
    ctx.stroke();
  }
  const R = beacon.online ? 118 : 96;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(t * 0.08);
  for (let ring = 0; ring < 3; ring++) {
    const rr = R * (0.62 + ring * 0.2);
    ctx.strokeStyle = ring === 1 ? 'rgba(255,240,200,0.95)' : 'rgba(255,205,120,0.72)';
    ctx.lineWidth = 7 - ring * 1.5;
    ctx.setLineDash(ring === 1 ? [46, 16] : []);
    ctx.beginPath();
    ctx.arc(0, 0, rr, t * (0.2 + ring * 0.1), t * (0.2 + ring * 0.1) + Math.PI * 1.55);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  if (beacon.online) {
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.55);
    core.addColorStop(0, 'rgba(255,255,245,1)');
    core.addColorStop(0.4, 'rgba(255,225,150,0.8)');
    core.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.55, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,232,190,0.95)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const x = Math.cos(a) * R * 0.36;
    const y = Math.sin(a) * R * 0.36;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  if (state.mode !== 'end') {
    ctx.fillStyle = 'rgba(255,232,190,0.98)';
    ctx.font = 'bold 26px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(beacon.online ? 'CORE ONLINE' : 'CORE BEACON', p.x, p.y + R + 52);
    ctx.font = '17px "SF Mono", Consolas, monospace';
    ctx.fillStyle = 'rgba(255,214,148,0.8)';
    ctx.fillText(beacon.online ? 'ATLAS TRANSMITTED' : 'REEF KEY REQUIRED', p.x, p.y + R + 78);
  }
  ctx.restore();
  state.cluster._beaconScreen = p;
}
function drawAtlasPulse(renderer, state) {
  const { ctx } = renderer;
  const beacon = state.cluster.beacon;
  const p = worldToScreen(renderer, beacon.x, beacon.y);
  const t = renderer.time;
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.7);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const wash = ctx.createRadialGradient(p.x, p.y, 20, p.x, p.y, 560);
  wash.addColorStop(0, `rgba(255,236,190,${0.30 + 0.08 * pulse})`);
  wash.addColorStop(0.3, 'rgba(255,196,110,0.17)');
  wash.addColorStop(0.66, 'rgba(82,219,210,0.10)');
  wash.addColorStop(1, 'rgba(20,60,90,0)');
  ctx.fillStyle = wash;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 560, 0, TAU);
  ctx.fill();
  const teal = ctx.createRadialGradient(p.x - 360, p.y + 150, 20, p.x - 360, p.y + 150, 420);
  teal.addColorStop(0, 'rgba(70,200,210,0.16)');
  teal.addColorStop(1, 'rgba(30,80,110,0)');
  ctx.fillStyle = teal;
  ctx.beginPath();
  ctx.arc(p.x - 360, p.y + 150, 420, 0, TAU);
  ctx.fill();
  const violet = ctx.createRadialGradient(p.x + 230, p.y - 260, 20, p.x + 230, p.y - 260, 360);
  violet.addColorStop(0, 'rgba(150,130,255,0.14)');
  violet.addColorStop(1, 'rgba(40,30,90,0)');
  ctx.fillStyle = violet;
  ctx.beginPath();
  ctx.arc(p.x + 230, p.y - 260, 360, 0, TAU);
  ctx.fill();
  const targets = [state.cluster.kestrel, state.cluster.depot, state.cluster.relayK,
    state.cluster.reef, state.cluster.iceWell, state.cluster.wreck];
  for (let i = 0; i < targets.length; i++) {
    const q = worldToScreen(renderer, targets[i].x, targets[i].y);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const reach = Math.min(len, 620);
    ctx.strokeStyle = `rgba(255,214,148,${0.16 + 0.10 * Math.sin(t * 2 + i)})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([2, 10]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + (dx / len) * reach, p.y + (dy / len) * reach);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 6; i++) {
    const ph = ((t * 0.16 + i / 6) % 1);
    const r = 90 + ph * 470;
    ctx.strokeStyle = `rgba(255,226,170,${0.30 * (1 - ph)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + t * 0.05;
    const inner = 120;
    const outer = 250 + 40 * Math.sin(t * 1.3 + i);
    ctx.strokeStyle = `rgba(255,232,190,${0.10 + 0.09 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * inner, p.y + Math.sin(a) * inner);
    ctx.lineTo(p.x + Math.cos(a) * outer, p.y + Math.sin(a) * outer);
    ctx.stroke();
  }
  const flare = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 170);
  flare.addColorStop(0, 'rgba(255,255,246,0.9)');
  flare.addColorStop(0.18, 'rgba(255,240,190,0.55)');
  flare.addColorStop(0.5, 'rgba(255,190,90,0.18)');
  flare.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 170, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (state.mode !== 'end') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,244,210,0.95)';
    ctx.font = 'bold 22px "SF Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('VELA ATLAS · ' + (state.mission.core ? '3/3' : '2/3'), p.x, p.y + 168);
    ctx.restore();
  }
}
function drawPlanets(renderer, state) {
  const { ctx } = renderer;
  for (const planet of state.cluster.planets) {
    const p = worldToScreen(renderer, planet.x, planet.y);
    const r = planet.radius;
    if (p.x < -r - 80 || p.x > renderer.width + r + 80 || p.y < -r - 80 || p.y > renderer.height + r + 80) continue;
    drawPlanet(renderer, planet, p);
  }
}
export function drawPlanetBody(ctx, cx, cy, radius, type, seed, time, options = {}) {
  const palettes = {
    rocky: ['#8a7f74', '#b3a28f', '#3f3833'],
    ocean: ['#2d6fa8', '#63c6e0', '#3f8f6a'],
    gas: ['#c98f4e', '#e7c98e', '#8a5a3a'],
    ice: ['#bfe3f2', '#7fb4cc', '#e8f7ff'],
    volcanic: ['#3a2320', '#ff6a3d', '#7a2f22'],
    ringed: ['#b98a5e', '#f0d6a8', '#6b4a33'],
    reef: ['#7c432c', '#d98452', '#321610'],
  };
  const [c0, c1, c2] = palettes[type] || palettes.rocky;
  const seedR = (seed % 1000) / 1000;
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.85, cx, cy, radius * 1.35);
  halo.addColorStop(0, hexA(c1, type === 'volcanic' ? 0.5 : 0.4));
  halo.addColorStop(0.5, hexA(c0, 0.14));
  halo.addColorStop(1, hexA(c0, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.35, 0, TAU);
  ctx.fill();
  const body = ctx.createRadialGradient(cx - radius * 0.4, cy - radius * 0.4, radius * 0.1, cx, cy, radius);
  body.addColorStop(0, lighten(c1, 0.32));
  body.addColorStop(0.55, lighten(c0, 0.12));
  body.addColorStop(1, lighten(c2, 0.05));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.clip();
  if (type === 'gas' || type === 'ringed') {
    for (let i = -5; i <= 5; i++) {
      const yy = cy + (i / 6) * radius * 0.95;
      const band = radius * (0.16 + 0.05 * Math.sin(i * 1.7 + seedR * 6));
      ctx.fillStyle = i % 2 === 0 ? hexA(c1, 0.22 + 0.06 * seedR) : hexA(c2, 0.28);
      ctx.fillRect(cx - radius, yy - band / 2, radius * 2, band);
    }
    const sx = cx + (seedR - 0.5) * radius * 0.9;
    const sy = cy + (Math.sin(seedR * 20) * radius * 0.4);
    ctx.fillStyle = hexA(type === 'ringed' ? '#8a5a3a' : '#8a4a2a', 0.5);
    ctx.beginPath();
    ctx.ellipse(sx, sy, radius * 0.24, radius * 0.12, 0, 0, TAU);
    ctx.fill();
  } else if (type === 'ocean') {
    ctx.fillStyle = hexA('#1d4f78', 0.5);
    for (let i = 0; i < 5; i++) {
      const ox = (Math.sin(seedR * 10 + i * 2.1) * radius * 0.6);
      const oy = (Math.cos(seedR * 8 + i * 1.7) * radius * 0.6);
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, radius * 0.32, radius * 0.2, i, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = hexA('#5fae7a', 0.55);
    for (let i = 0; i < 3; i++) {
      const ox = (Math.sin(seedR * 6 + i * 3.3) * radius * 0.55);
      const oy = (Math.cos(seedR * 9 + i * 2.3) * radius * 0.55);
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, radius * 0.18, radius * 0.1, i * 1.2, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = hexA('#f4fbff', 0.4);
    ctx.beginPath();
    ctx.ellipse(cx, cy - radius * 0.7, radius * 0.5, radius * 0.16, 0, 0, TAU);
    ctx.fill();
  } else if (type === 'volcanic') {
    ctx.fillStyle = 'rgba(255,90,40,0.5)';
    for (let i = 0; i < 9; i++) {
      const a = seedR * 6 + i * 1.9;
      const d = ((i * 0.13 + seedR) % 1) * radius * 0.85;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.05, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,140,60,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const a = seedR * 9 + i * 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * radius * 0.2, cy + Math.sin(a) * radius * 0.2);
      ctx.lineTo(cx + Math.cos(a + 0.5) * radius * 0.7, cy + Math.sin(a + 0.5) * radius * 0.7);
      ctx.lineTo(cx + Math.cos(a + 0.2) * radius * 0.95, cy + Math.sin(a + 0.2) * radius * 0.95);
      ctx.stroke();
    }
  } else if (type === 'ice') {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const a = seedR * 12 + i * 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * radius * 0.15, cy + Math.sin(a) * radius * 0.15);
      ctx.lineTo(cx + Math.cos(a + 0.4) * radius * 0.9, cy + Math.sin(a + 0.4) * radius * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - radius * 0.62, radius * 0.48, radius * 0.2, 0, 0, TAU);
    ctx.fill();
  } else if (type === 'reef') {
    ctx.strokeStyle = 'rgba(80,235,220,0.55)';
    ctx.lineWidth = Math.max(1.4, radius * 0.012);
    for (let i = 0; i < 9; i++) {
      const a = seedR * 13 + i * 1.55;
      const r0 = radius * (0.12 + (i % 4) * 0.16);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a + 0.22) * radius * 0.55, cy + Math.sin(a + 0.22) * radius * 0.55);
      ctx.lineTo(cx + Math.cos(a - 0.18) * radius * 0.84, cy + Math.sin(a - 0.18) * radius * 0.84);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,205,150,0.18)';
    for (let i = 0; i < 6; i++) {
      const a = seedR * 8 + i * 2.1;
      const d = ((i * 0.16 + seedR) % 1) * radius * 0.8;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, radius * 0.06, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(40,34,30,0.4)';
    for (let i = 0; i < 11; i++) {
      const a = seedR * 14 + i * 1.7;
      const d = ((i * 0.11 + seedR) % 1) * radius * 0.85;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      ctx.beginPath();
      ctx.arc(x, y, radius * (0.05 + (i % 3) * 0.02), 0, TAU);
      ctx.fill();
    }
  }
  const shade = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  shade.addColorStop(0, 'rgba(255,255,255,0.10)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,8,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();
  ctx.strokeStyle = hexA(c1, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.5, 0, TAU);
  ctx.stroke();
}
function drawPlanet(renderer, planet, p) {
  const { ctx } = renderer;
  const t = renderer.time;
  ctx.save();
  if (planet.type === 'ringed') {
    drawRing(renderer, p.x, p.y, planet.radius, planet.ringTilt, 0.5);
  }
  drawPlanetBody(ctx, p.x, p.y, planet.radius, planet.type, planet.seed, t);
  if (planet.type === 'ringed') {
    drawRingFront(renderer, p.x, p.y, planet.radius, planet.ringTilt, 0.5);
  }
  if (planet.scanned) {
    ctx.strokeStyle = 'rgba(95,230,255,0.42)';
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.radius + 12, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(120,242,255,0.95)';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓ ' + planet.name + ' MAPPED', p.x, p.y - planet.radius - 20);
  } else if (planet.revealed) {
    ctx.fillStyle = 'rgba(200,232,240,0.78)';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(planet.name, p.x, p.y - planet.radius - 20);
  }
  ctx.restore();
}
function drawRing(renderer, cx, cy, radius, tilt, scale) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(1, 0.3);
  for (let i = 0; i < 4; i++) {
    const rr = radius * (1.35 + i * 0.12);
    ctx.strokeStyle = `rgba(230,210,170,${0.28 - i * 0.05})`;
    ctx.lineWidth = radius * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, rr, Math.PI, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
function drawRingFront(renderer, cx, cy, radius, tilt, scale) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.scale(1, 0.3);
  for (let i = 0; i < 4; i++) {
    const rr = radius * (1.35 + i * 0.12);
    ctx.strokeStyle = `rgba(230,210,170,${0.34 - i * 0.06})`;
    ctx.lineWidth = radius * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}
function drawBursts(renderer, state) {
  const { ctx } = renderer;
  for (const b of renderer.bursts) {
    const p = worldToScreen(renderer, b.x, b.y);
    if (b.kind === 'ring') {
      const ph = 1 - b.life;
      ctx.strokeStyle = hexA(b.color, 0.6 * b.life);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, b.r + ph * 120, 0, TAU);
      ctx.stroke();
    } else {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, b.r * 2.4);
      g.addColorStop(0, hexA(b.color, 0.6 * b.life));
      g.addColorStop(1, hexA(b.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, b.r * 2.4, 0, TAU);
      ctx.fill();
    }
  }
}
function drawParticles(renderer, state) {
  const { ctx } = renderer;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const p of renderer.particles) {
    const s = worldToScreen(renderer, p.x, p.y);
    const alpha = Math.max(0, p.life) * (p.hot ? 0.95 : 0.62);
    const rad = p.r * (0.5 + p.life * 0.8);
    const col = p.gold ? [255, 220, 140] : p.hot ? [150, 240, 255] : [90, 155, 215];
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad * 2.6);
    g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${alpha})`);
    g.addColorStop(0.45, `rgba(${col[0]},${col[1]},${col[2]},${alpha * 0.5})`);
    g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad * 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, rad * 0.55, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
function drawShip(renderer, state) {
  const { ctx } = renderer;
  const ship = state.ship;
  const p = worldToScreen(renderer, ship.x, ship.y);
  const t = renderer.time;
  const S = 4.2;
  if (ship.trail.length > 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1];
      const b = ship.trail[i];
      const sa = worldToScreen(renderer, a.x, a.y);
      const sb = worldToScreen(renderer, b.x, b.y);
      const life = Math.max(0, b.life);
      const near = i / ship.trail.length;
      ctx.strokeStyle = `rgba(120,235,255,${0.34 * life * near})`;
      ctx.lineWidth = (1.5 + near * 2.2) * life;
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (ship.scannerRange > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(95,230,255,0.12)';
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 150 + ship.scannerRange, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  const back = ship.angle + Math.PI;
  const glowAmt = Math.max(ship.engineGlow, ship.flame * 0.8);
  if (glowAmt > 0.02) {
    const gx = p.x + Math.cos(back) * 46;
    const gy = p.y + Math.sin(back) * 46;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 110);
    g.addColorStop(0, `rgba(190,250,255,${0.8 * glowAmt})`);
    g.addColorStop(0.3, `rgba(90,205,255,${0.46 * glowAmt})`);
    g.addColorStop(1, 'rgba(40,100,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy, 110, 0, TAU);
    ctx.fill();
    const core = ctx.createRadialGradient(gx, gy, 0, gx, gy, 28);
    core.addColorStop(0, `rgba(255,255,255,${0.9 * glowAmt})`);
    core.addColorStop(0.5, `rgba(150,240,255,${0.55 * glowAmt})`);
    core.addColorStop(1, 'rgba(90,205,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(gx, gy, 28, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  ctx.scale(S, S);
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(4, -6);
  ctx.lineTo(-6, -13);
  ctx.lineTo(-9, -13);
  ctx.lineTo(-5, -4);
  ctx.lineTo(-11, -3);
  ctx.lineTo(-13, 3);
  ctx.lineTo(-5, 4);
  ctx.lineTo(-9, 13);
  ctx.lineTo(-6, 13);
  ctx.lineTo(4, 6);
  ctx.closePath();
  ctx.fillStyle = '#eaf6ff';
  ctx.fill();
  ctx.strokeStyle = '#5fe6ff';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#2b6f8a';
  ctx.beginPath();
  ctx.ellipse(6, 0, 4, 2.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#aef3ff';
  ctx.beginPath();
  ctx.arc(7.5, 0, 1.4, 0, TAU);
  ctx.fill();
  if (ship.sailInstalled) {
    const flick = 0.7 + 0.3 * Math.sin(t * 5);
    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(-4, side * 5, -12, side * 22);
      grad.addColorStop(0, `rgba(210,250,255,${0.85 * flick})`);
      grad.addColorStop(0.55, `rgba(95,230,255,${0.55 * flick})`);
      grad.addColorStop(1, 'rgba(130,110,255,0.05)');
      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(180,245,255,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-3, side * 4.2);
      ctx.lineTo(-12, side * 21);
      ctx.lineTo(-19, side * 22);
      ctx.lineTo(-14, side * 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  if (ship.flame > 0.02) {
    const flick = Math.sin(t * 42) * 1.6 + Math.sin(t * 91) * 0.9;
    const len = 10 + ship.flame * 13 + flick;
    const g = ctx.createLinearGradient(-12, 0, -12 - len, 0);
    g.addColorStop(0, `rgba(215,250,255,${0.98 * ship.flame})`);
    g.addColorStop(0.35, `rgba(110,215,255,${0.78 * ship.flame})`);
    g.addColorStop(1, 'rgba(60,140,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11, -3.9);
    ctx.lineTo(-11 - len, 0);
    ctx.lineTo(-11, 3.9);
    ctx.closePath();
    ctx.fill();
    const coreLen = len * 0.52;
    const cg = ctx.createLinearGradient(-12, 0, -12 - coreLen, 0);
    cg.addColorStop(0, `rgba(255,255,255,${0.95 * ship.flame})`);
    cg.addColorStop(1, 'rgba(180,240,255,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-11, -1.7);
    ctx.lineTo(-11 - coreLen, 0);
    ctx.lineTo(-11, 1.7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const sinceHit = state.now - ship.lastDamageAt;
  if (sinceHit < 0.5) {
    ctx.strokeStyle = `rgba(255,123,138,${0.5 * (1 - sinceHit / 0.5)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 44, 0, TAU);
    ctx.stroke();
  }
}
function drawScanRing(renderer, state) {
  const scan = state.scan;
  if (!scan.target && !scan.hovered) return;
  const target = scan.target || scan.hovered;
  const p = worldToScreen(renderer, target.x, target.y);
  const { ctx } = renderer;
  const baseR = target.radius + 14;
  const pulse = scan.pulse;
  ctx.save();
  if (scan.hovered === target && !scan.active) {
    ctx.strokeStyle = 'rgba(95,230,255,0.32)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (scan.active) {
    const progress = scan.progress;
    ctx.strokeStyle = 'rgba(95,230,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#5fe6ff';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#5fe6ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    ctx.stroke();
    ctx.shadowBlur = 0;
    const sweep = -Math.PI / 2 + TAU * progress;
    const sx = p.x + Math.cos(sweep) * baseR;
    const sy = p.y + Math.sin(sweep) * baseR;
    ctx.fillStyle = '#d7fbff';
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, TAU);
    ctx.fill();
  }
  if (pulse > 0) {
    ctx.strokeStyle = `rgba(95,230,255,${0.18 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, baseR + (1 - pulse) * 60, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
function drawSurfaceScene(renderer, state) {
  const { ctx } = renderer;
  const W = renderer.width;
  const H = renderer.height;
  const t = renderer.time;
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, '#2a160f');
  sky.addColorStop(0.42, '#6b2f1c');
  sky.addColorStop(0.72, '#d77a45');
  sky.addColorStop(1, '#f0b06c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const sunX = W * 0.72;
  const sunY = H * 0.28;
  const sun = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 260);
  sun.addColorStop(0, 'rgba(255,245,210,0.95)');
  sun.addColorStop(0.15, 'rgba(255,220,150,0.5)');
  sun.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 260, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,225,190,0.10)';
  for (let i = 0; i < 5; i++) {
    const y = H * (0.16 + i * 0.055);
    ctx.beginPath();
    ctx.ellipse(W * (0.2 + i * 0.16), y, W * 0.22, H * 0.012, 0.02, 0, TAU);
    ctx.fill();
  }
  const mesas = [
    { x: -40, w: 340, h: 120, col: '#4a2115' },
    { x: 240, w: 420, h: 170, col: '#5b2919' },
    { x: 610, w: 360, h: 140, col: '#4a2115' },
    { x: 880, w: 520, h: 190, col: '#5b2919' },
  ];
  for (const m of mesas) {
    ctx.fillStyle = m.col;
    ctx.beginPath();
    ctx.moveTo(m.x, H * 0.6);
    ctx.lineTo(m.x + m.w * 0.15, H * 0.6 - m.h);
    ctx.lineTo(m.x + m.w * 0.8, H * 0.6 - m.h);
    ctx.lineTo(m.x + m.w, H * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#7a3a22';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  ctx.lineTo(W * 0.18, H * 0.56);
  ctx.lineTo(W * 0.4, H * 0.61);
  ctx.lineTo(W * 0.66, H * 0.55);
  ctx.lineTo(W, H * 0.6);
  ctx.lineTo(W, H * 0.7);
  ctx.lineTo(0, H * 0.7);
  ctx.closePath();
  ctx.fill();
  const ground = ctx.createLinearGradient(0, H * 0.62, 0, H);
  ground.addColorStop(0, '#a95730');
  ground.addColorStop(0.45, '#8a4226');
  ground.addColorStop(1, '#4d2214');
  ctx.fillStyle = ground;
  ctx.fillRect(0, H * 0.62, W, H * 0.38);
  ctx.strokeStyle = 'rgba(255,190,130,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = H * (0.66 + i * 0.05);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.3, y + 18, W * 0.65, y - 14, W, y + 8);
    ctx.stroke();
  }
  if (state.rover && state.rover.path) {
    ctx.save();
    ctx.strokeStyle = state.rover.path === 'safe' ? 'rgba(255,220,150,0.28)' : 'rgba(240,120,98,0.26)';
    ctx.lineWidth = 70;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(360, 640);
    if (state.rover.path === 'safe') {
      ctx.bezierCurveTo(560, 540, 780, 720, 1050, 590);
    } else {
      ctx.bezierCurveTo(600, 700, 820, 520, 1050, 590);
    }
    ctx.stroke();
    ctx.restore();
  }
  drawReefBranches(renderer, W * 0.78, H * 0.66, t);
  drawLander(renderer, 235, 560, t);
  const key = state.rover ? state.rover.key : { x: 1050, y: 590 };
  const collected = state.rover && state.rover.collected;
  const kp = 0.5 + 0.5 * Math.sin(t * 4);
  ctx.save();
  const kg = ctx.createRadialGradient(key.x, key.y, 0, key.x, key.y, 72);
  kg.addColorStop(0, collected ? 'rgba(120,160,170,0.25)' : `rgba(120,255,240,${0.55 + kp * 0.3})`);
  kg.addColorStop(1, 'rgba(80,230,220,0)');
  ctx.fillStyle = kg;
  ctx.beginPath(); ctx.arc(key.x, key.y, 72, 0, TAU); ctx.fill();
  ctx.strokeStyle = collected ? 'rgba(140,180,190,0.5)' : 'rgba(160,255,245,0.95)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.arc(key.x, key.y, 22 + i * 12 + kp * 4, 0, TAU);
    ctx.stroke();
  }
  ctx.fillStyle = collected ? 'rgba(190,220,225,0.7)' : '#d9fffb';
  ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(collected ? 'KEY SECURED' : 'REEF KEY', key.x, key.y - 46);
  ctx.restore();
  if (state.rover) {
    const r = state.rover;
    ctx.strokeStyle = 'rgba(60,28,16,0.55)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(400, 648);
    ctx.quadraticCurveTo((400 + r.x) / 2, 660, r.x, r.y + 9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,200,150,0.14)';
    ctx.lineWidth = 3;
    ctx.stroke();
    drawRover(renderer, r, t);
  }
  ctx.fillStyle = 'rgba(255,220,180,0.28)';
  for (let i = 0; i < 34; i++) {
    const x = ((i * 197 + t * 9 * (1 + (i % 3))) % (W + 60)) - 30;
    const y = H * 0.63 + ((i * 53) % (H * 0.34));
    ctx.beginPath(); ctx.arc(x, y, 1.2 + (i % 3) * 0.6, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(244,240,220,0.9)';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LUMEN REEF · SURFACE 01', 44, 48);
  ctx.font = '15px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = 'rgba(244,240,220,0.66)';
  ctx.fillText('TERRACOTTA SHELF · BIOLOGICAL KEY', 44, 74);
  drawSurfaceVignette(renderer);
}
function drawReefBranches(renderer, x0, y0, t) {
  const { ctx } = renderer;
  const drawBranch = (x, y, ang, len, depth, width) => {
    if (depth <= 0 || len < 10) return;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    ctx.strokeStyle = depth > 3 ? 'rgba(48,210,205,0.9)' : 'rgba(96,245,228,0.8)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x2) / 2 + Math.sin(t + depth) * 5, (y + y2) / 2, x2, y2);
    ctx.stroke();
    drawBranch(x2, y2, ang - 0.38 - depth * 0.04, len * 0.7, depth - 1, width * 0.68);
    drawBranch(x2, y2, ang + 0.34 + depth * 0.03, len * 0.66, depth - 1, width * 0.68);
  };
  drawBranch(x0, y0 + 70, -1.45, 78, 5, 14);
  drawBranch(x0 + 70, y0 + 96, -1.15, 62, 4, 11);
  drawBranch(x0 - 55, y0 + 110, -1.8, 52, 4, 10);
  const glow = ctx.createRadialGradient(x0, y0 + 70, 0, x0, y0 + 70, 220);
  glow.addColorStop(0, 'rgba(70,235,220,0.16)');
  glow.addColorStop(1, 'rgba(70,235,220,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x0, y0 + 70, 220, 0, TAU); ctx.fill();
}
function drawLander(renderer, x, y, t) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(40,16,8,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 46, 78, 16, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#d9d2c4';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-44, 10); ctx.lineTo(-66, 44);
  ctx.moveTo(46, 10); ctx.lineTo(70, 44);
  ctx.moveTo(-10, 22); ctx.lineTo(-18, 44);
  ctx.moveTo(12, 22); ctx.lineTo(20, 44);
  ctx.stroke();
  ctx.fillStyle = '#e8e4d8';
  ctx.strokeStyle = '#8f9aa6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-54, -18);
  ctx.lineTo(54, -18);
  ctx.lineTo(40, 14);
  ctx.lineTo(-44, 14);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  const g = ctx.createLinearGradient(0, -18, 0, 0);
  g.addColorStop(0, '#8ff4ff');
  g.addColorStop(1, '#2e7f9d');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(12, -7, 20, 8, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#d9d2c4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-26, -18); ctx.lineTo(-34, -46);
  ctx.stroke();
  ctx.fillStyle = '#ffcf7a';
  ctx.beginPath(); ctx.arc(-34, -48, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(244,240,220,0.8)';
  ctx.font = 'bold 14px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KESTREL-9', 0, 66);
  ctx.restore();
}
function drawRover(renderer, r, t) {
  const { ctx } = renderer;
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.angle * 0.25);
  ctx.scale(1.15, 1.15);
  ctx.fillStyle = 'rgba(40,16,8,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 20, 38, 9, 0, 0, TAU); ctx.fill();
  for (const wy of [10, 16]) {
    for (const wx of [-26, 0, 26]) {
      ctx.fillStyle = '#221a16';
      ctx.beginPath(); ctx.arc(wx, wy, 8.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5d6570';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(wx, wy, 4.5, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(120,255,240,0.35)';
      ctx.beginPath(); ctx.arc(wx, wy, 1.4, 0, TAU); ctx.fill();
    }
  }
  ctx.fillStyle = '#e7d8bf';
  ctx.strokeStyle = '#8c5a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-32, 2);
  ctx.lineTo(26, -3);
  ctx.lineTo(37, 5);
  ctx.lineTo(22, 13);
  ctx.lineTo(-30, 13);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#d9d2c4';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(4, -2); ctx.lineTo(6, -30);
  ctx.stroke();
  const g = ctx.createRadialGradient(7, -32, 0, 7, -32, 13);
  g.addColorStop(0, 'rgba(160,255,245,0.9)');
  g.addColorStop(1, 'rgba(90,230,220,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(7, -32, 13, 0, TAU); ctx.fill();
  ctx.fillStyle = '#9ff3ff';
  ctx.beginPath(); ctx.arc(7, -32, 3.4, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(120,255,240,0.35)';
  ctx.fillRect(-18, 0, 11, 8);
  ctx.restore();
}
function drawSurfaceVignette(renderer) {
  const { ctx } = renderer;
  const W = renderer.width;
  const H = renderer.height;
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(20,6,2,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function drawVignette(renderer, state) {
  const { ctx } = renderer;
  const g = ctx.createRadialGradient(
    renderer.width / 2, renderer.height / 2, renderer.height * 0.35,
    renderer.width / 2, renderer.height / 2, renderer.height * 0.85
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, renderer.width, renderer.height);
  const ship = state.ship;
  const sinceHit = state.now - ship.lastDamageAt;
  if (sinceHit < 0.4) {
    ctx.fillStyle = `rgba(200,40,60,${0.22 * (1 - sinceHit / 0.4)})`;
    ctx.fillRect(0, 0, renderer.width, renderer.height);
  }
}
export function drawMinimap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0a1626');
  bg.addColorStop(1, '#050b15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const { cluster, ship } = state;
  const bounds = cluster.bounds;
  const pad = 12;
  const s = Math.min((W - pad * 2) / bounds.w, (H - pad * 2) / bounds.h);
  const ox = pad + ((W - pad * 2) - bounds.w * s) / 2;
  const oy = pad + ((H - pad * 2) - bounds.h * s) / 2;
  const tx = (x) => ox + x * s;
  const ty = (y) => oy + y * s;
  ctx.strokeStyle = 'rgba(95,230,255,0.10)';
  ctx.lineWidth = 0.5;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(ox + (bounds.w / 5) * i * s, oy);
    ctx.lineTo(ox + (bounds.w / 5) * i * s, oy + bounds.h * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox, oy + (bounds.h / 5) * i * s);
    ctx.lineTo(ox + bounds.w * s, oy + (bounds.h / 5) * i * s);
    ctx.stroke();
  }
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = state.mission.vela ? 'rgba(255,205,120,0.65)' : 'rgba(255,205,120,0.18)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(tx(cluster.kestrel.x), ty(cluster.kestrel.y));
  ctx.lineTo(tx(cluster.depot.x), ty(cluster.depot.y));
  ctx.lineTo(tx(cluster.relayK.x), ty(cluster.relayK.y));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = cluster.current.revealed ? 'rgba(169,154,255,0.9)' : 'rgba(169,154,255,0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tx(cluster.current.ax), ty(cluster.current.ay));
  ctx.lineTo(tx(cluster.current.bx), ty(cluster.current.by));
  ctx.stroke();
  for (const site of [cluster.kestrel, cluster.depot, cluster.relayK, cluster.reef, cluster.iceWell, cluster.wreck, cluster.beacon]) {
    if (!site) continue;
    if (site.hidden) continue;
    const x = tx(site.x);
    const y = ty(site.y);
    if (site.kind === 'planet') {
      ctx.fillStyle = site.id === 'kestrel' ? '#f0cf9a' : '#d98452';
      ctx.beginPath();
      ctx.arc(x, y, site.radius * s * 2.2 + 1.6, 0, TAU);
      ctx.fill();
    } else if (site.kind === 'depot') {
      ctx.fillStyle = '#ffc266';
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-2.5, -2.5, 5, 5); ctx.restore();
    } else if (site.kind === 'relay') {
      ctx.strokeStyle = '#ffe39a';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, TAU); ctx.stroke();
    } else if (site.kind === 'cache') {
      ctx.fillStyle = '#9ff3ff';
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
    } else if (site.kind === 'wreck') {
      ctx.fillStyle = '#c48bff';
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
    } else if (site.kind === 'beacon') {
      ctx.strokeStyle = site.online ? '#ffffff' : '#ffd694';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.stroke();
    }
  }
  const shx = tx(ship.x);
  const shy = ty(ship.y);
  ctx.fillStyle = '#eafaff';
  ctx.beginPath(); ctx.arc(shx, shy, 2.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(95,230,255,0.95)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(shx, shy);
  ctx.lineTo(shx + Math.cos(ship.angle) * 11, shy + Math.sin(ship.angle) * 11);
  ctx.stroke();
}
function hexA(hex, a) {
  const v = hex.replace('#', '');
  const r = parseInt(v.substring(0, 2), 16);
  const g = parseInt(v.substring(2, 4), 16);
  const b = parseInt(v.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function lighten(hex, amt) {
  const v = hex.replace('#', '');
  let r = parseInt(v.substring(0, 2), 16);
  let g = parseInt(v.substring(2, 4), 16);
  let b = parseInt(v.substring(4, 6), 16);
  r = Math.min(255, Math.round(r + (255 - r) * amt));
  g = Math.min(255, Math.round(g + (255 - g) * amt));
  b = Math.min(255, Math.round(b + (255 - b) * amt));
  return `rgb(${r},${g},${b})`;
}
