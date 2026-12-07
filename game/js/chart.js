const TAU = Math.PI * 2;
function hexA(hex, a) {
  const v = hex.replace('#', '');
  const r = parseInt(v.substring(0, 2), 16);
  const g = parseInt(v.substring(2, 4), 16);
  const b = parseInt(v.substring(4, 6), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
function fit(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const LW = 1000;
  const scale = W / LW;
  const LH = H / scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { ctx, W: LW, H: LH };
}
function starDots(ctx, seed, W, H) {
  let a = (seed >>> 0) || 7;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 210; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 0.4 + rnd() * 1.3;
    ctx.fillStyle = 'rgba(220,240,255,' + (0.12 + rnd() * 0.5) + ')';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
}
export function drawSurveyMap(canvas, state) {
  const { ctx, W, H } = fit(canvas);
  const cluster = state.cluster;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createRadialGradient(W * 0.46, H * 0.45, 80, W * 0.5, H * 0.5, W * 0.78);
  bg.addColorStop(0, '#173253');
  bg.addColorStop(0.5, '#0e2138');
  bg.addColorStop(1, '#071120');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  starDots(ctx, (cluster.seedHash ^ 0x51af3d) >>> 0, W, H);
  const pad = 54;
  const bounds = { x: 1330, y: 330, w: 4250, h: 3180 };
  const sx = (W - pad * 2) / bounds.w;
  const sy = (H - pad * 2) / bounds.h;
  const tx = (x) => pad + (x - bounds.x) * sx;
  const ty = (y) => pad + (y - bounds.y) * sy;
  const P = (site) => ({ x: tx(site.x), y: ty(site.y) });
  const K = P(cluster.kestrel);
  const D = P(cluster.depot);
  const R = P(cluster.relayK);
  const F = P(cluster.reef);
  const ICE = P(cluster.iceWell);
  const WK = P(cluster.wreck);
  const C = P(cluster.beacon);
  const mouth = { x: tx(cluster.current.ax), y: ty(cluster.current.ay) };
  const far = { x: tx(cluster.current.bx), y: ty(cluster.current.by) };
  const stageCore = !!state.mission.reefKey;
  const revealed = !!state.mission.vela;
  const wash = (p, r, col, a) => {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, hexA(col, a));
    g.addColorStop(0.55, hexA(col, a * 0.4));
    g.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
  };
  wash(K, 230, '#52dbd2', 0.42);
  wash(F, 260, '#d98452', 0.46);
  wash(C, 225, '#f5bf63', 0.42);
  wash(ICE, 140, '#9ff3ff', 0.20);
  wash(WK, 150, '#a99aff', 0.20);
  ctx.save();
  ctx.strokeStyle = hexA('#a99aff', revealed ? 0.30 : 0.12);
  ctx.lineWidth = 78;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mouth.x, mouth.y);
  ctx.lineTo(far.x, far.y);
  ctx.stroke();
  ctx.strokeStyle = hexA('#c8baff', revealed ? 0.30 : 0.1);
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(mouth.x, mouth.y);
  ctx.lineTo(far.x, far.y);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(120,205,235,0.20)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const x = pad + ((W - pad * 2) / 8) * i;
    const y = pad + ((H - pad * 2) / 6) * i;
    ctx.beginPath();
    ctx.moveTo(x, pad);
    ctx.lineTo(x, H - pad);
    ctx.stroke();
    if (i < 6) {
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(W - pad, y);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(120,240,255,0.42)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  ctx.strokeStyle = 'rgba(140,240,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 8; i++) {
    const x = pad + ((W - pad * 2) / 8) * i;
    ctx.beginPath(); ctx.moveTo(x, pad); ctx.lineTo(x, pad + 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, H - pad); ctx.lineTo(x, H - pad - 9); ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    const y = pad + ((H - pad * 2) / 6) * i;
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(pad + 9, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - pad, y); ctx.lineTo(W - pad - 9, y); ctx.stroke();
  }
  for (const [center, rr] of [[K, 150], [C, 130]]) {
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = 'rgba(150,230,255,0.13)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 9]);
      ctx.beginPath();
      ctx.arc(center.x, center.y, rr + i * 38, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.save();
  ctx.fillStyle = 'rgba(160,225,240,0.30)';
  ctx.font = 'bold 19px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CYAN ORBIT', pad + 14, pad + 30);
  ctx.fillStyle = 'rgba(255,190,140,0.32)';
  ctx.textAlign = 'right';
  ctx.fillText('TERRACOTTA SHELF', W - pad - 14, H - pad - 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(200,185,255,0.34)';
  ctx.save();
  ctx.translate((mouth.x + far.x) / 2, (mouth.y + far.y) / 2);
  ctx.rotate(Math.atan2(far.y - mouth.y, far.x - mouth.x));
  ctx.textAlign = 'center';
  ctx.fillText('VELA CORRIDOR', 0, -92);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,225,170,0.32)';
  ctx.textAlign = 'right';
  ctx.fillText('CORE WELL', W - pad - 14, pad + 30);
  ctx.restore();
  ctx.restore();
  const drawPath = (pts, color, width, dash, glow) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = glow;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  };
  const safePts = stageCore
    ? [R, { x: (R.x + C.x) / 2, y: R.y - 34 }, C]
    : [K, D, R];
  drawPath(safePts, revealed ? 'rgba(255,206,120,0.95)' : 'rgba(255,206,120,0.24)', 5.5, [12, 9], revealed ? 10 : 0);
  const cStart = stageCore ? R : mouth;
  const cEnd = stageCore ? C : far;
  const ang = Math.atan2(cEnd.y - cStart.y, cEnd.x - cStart.x);
  ctx.save();
  ctx.fillStyle = revealed ? 'rgba(196,180,255,0.98)' : 'rgba(169,154,255,0.25)';
  ctx.shadowColor = revealed ? 'rgba(169,154,255,0.9)' : 'transparent';
  ctx.shadowBlur = revealed ? 8 : 0;
  for (let i = 1; i < 11; i++) {
    const t = i / 11;
    const x = cStart.x + (cEnd.x - cStart.x) * t;
    const y = cStart.y + (cEnd.y - cStart.y) * t;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * 15, y + Math.sin(ang) * 15);
    ctx.lineTo(x + Math.cos(ang + 2.5) * 15, y + Math.sin(ang + 2.5) * 15);
    ctx.lineTo(x + Math.cos(ang - 2.5) * 15, y + Math.sin(ang - 2.5) * 15);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (cluster.ionShoal && cluster.ionShoal.revealed) {
    const S = P(cluster.ionShoal);
    const sg = ctx.createRadialGradient(S.x, S.y, 0, S.x, S.y, 46);
    sg.addColorStop(0, 'rgba(240,120,98,0.5)');
    sg.addColorStop(1, 'rgba(240,120,98,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(S.x, S.y, 46, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,120,98,0.95)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(S.x, S.y, 24, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,158,138,1)';
    ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ION SHOALS', S.x, S.y + 46);
  }
  const label = (text, x, y, size, color, align = 'center') => {
    ctx.font = 'bold ' + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  const drawKestrel = () => {
    const g = ctx.createRadialGradient(K.x - 8, K.y - 8, 3, K.x, K.y, 30);
    g.addColorStop(0, '#ffe6bd');
    g.addColorStop(0.55, '#d3a06a');
    g.addColorStop(1, '#5e3b26');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(K.x, K.y, 28, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,232,190,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(K.x, K.y, 46, 13, -0.24, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,232,190,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(K.x, K.y, 54, 18, -0.24, 0, TAU);
    ctx.stroke();
    label('KESTREL', K.x, K.y - 100, 31, '#ffe9c9');
    label('VELA SCAN', K.x, K.y + 62, 19, '#85f5ee');
  };
  const drawReef = () => {
    const g = ctx.createRadialGradient(F.x - 6, F.y - 6, 2, F.x, F.y, 26);
    g.addColorStop(0, '#e29a66');
    g.addColorStop(0.6, '#a9542f');
    g.addColorStop(1, '#4a1f12');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(F.x, F.y, 25, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,255,240,0.9)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      const a = 0.4 + i * 1.5;
      ctx.beginPath();
      ctx.moveTo(F.x + Math.cos(a) * 6, F.y + Math.sin(a) * 6);
      ctx.lineTo(F.x + Math.cos(a + 0.3) * 22, F.y + Math.sin(a + 0.3) * 22);
      ctx.stroke();
    }
    label('LUMEN REEF', F.x, F.y + 50, 25, '#ffc79c');
    label('SURFACE', F.x, F.y + 74, 17, '#78fff0');
  };
  const drawCore = () => {
    const locked = !state.mission.reefKey;
    const col = locked ? 'rgba(160,170,175,0.75)' : '#ffd694';
    const g = ctx.createRadialGradient(C.x, C.y, 0, C.x, C.y, 52);
    g.addColorStop(0, locked ? 'rgba(150,160,170,0.22)' : 'rgba(255,214,148,0.55)');
    g.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C.x, C.y, 52, 0, TAU);
    ctx.fill();
    for (let ring = 0; ring < 2; ring++) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 5 - ring * 2;
      ctx.setLineDash(ring === 1 ? [14, 8] : []);
      ctx.beginPath();
      ctx.arc(C.x, C.y, 26 - ring * 9, 0.4 + ring, 5.1 + ring);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    label('CORE BEACON', C.x, C.y - 42, 25, locked ? 'rgba(210,220,225,0.8)' : '#ffe6b5');
    label(locked ? 'LOCKED · REEF KEY' : 'CORE UNLOCKED', C.x, C.y + 48, 17,
      locked ? 'rgba(240,120,98,0.95)' : '#9ff3ff');
  };
  const drawDepot = () => {
    ctx.save();
    ctx.translate(D.x, D.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffc266';
    ctx.fillRect(-11, -11, 22, 22);
    ctx.strokeStyle = '#081522';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    label('DEPOT K-12', D.x + 80, D.y - 56, 20, '#ffd694', 'left');
  };
  const drawRelay = () => {
    const hot = !state.mission.reefKey;
    ctx.save();
    if (hot) {
      const pulse = 34 + 5 * Math.sin((state.now || 0) * 3);
      ctx.strokeStyle = 'rgba(255,226,170,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(R.x, R.y, pulse, 0, TAU);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffe39a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(R.x, R.y, 22, 0.3, 2.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(R.x, R.y, 22, 3.5, 6.0);
    ctx.stroke();
    ctx.fillStyle = '#ffe39a';
    ctx.beginPath();
    ctx.arc(R.x, R.y, 5, 0, TAU);
    ctx.fill();
    ctx.restore();
    label('RELAY K', R.x, R.y - 38, 32, '#fff0c4');
    label('TARGET', R.x, R.y + 71, 19, '#ffcc73');
  };
  const drawIce = () => {
    ctx.fillStyle = '#9ff3ff';
    ctx.beginPath();
    ctx.moveTo(ICE.x, ICE.y - 10);
    ctx.lineTo(ICE.x + 9, ICE.y);
    ctx.lineTo(ICE.x, ICE.y + 10);
    ctx.lineTo(ICE.x - 9, ICE.y);
    ctx.closePath();
    ctx.fill();
    label('ICE WELL', ICE.x, ICE.y - 18, 17, '#bff7ff');
  };
  const drawWreck = () => {
    ctx.save();
    ctx.translate(WK.x, WK.y);
    ctx.rotate(0.5);
    ctx.fillStyle = '#c48bff';
    ctx.fillRect(-13, -5, 26, 10);
    ctx.fillStyle = '#7a4fb0';
    ctx.fillRect(-4, -12, 8, 24);
    ctx.restore();
    label('WRECK LONG WINTER', WK.x, WK.y - 20, 17, '#dcc4ff');
  };
  drawKestrel();
  drawReef();
  drawCore();
  drawDepot();
  drawRelay();
  drawIce();
  drawWreck();
  const safeTag = stageCore ? 'SAFE F−16 · H0 · 1:00' : 'SAFE F−28 · H0 · 2:30';
  label(safeTag, D.x + 80, D.y + 24, 19, '#ffd694', 'left');
  label(stageCore ? 'SAIL F−4 · H−8 · 0:45' : 'VELA F−8 · H−16 · 0:45',
    (mouth.x + far.x) / 2, (mouth.y + far.y) / 2 + 112, 19, '#d8ccff');
  if (state.route && state.route.trail && state.route.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(82,219,210,0.85)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(tx(state.route.trail[0].x), ty(state.route.trail[0].y));
    for (const p of state.route.trail) ctx.lineTo(tx(p.x), ty(p.y));
    ctx.stroke();
    ctx.restore();
  }
  const shx = tx(state.ship.x);
  const shy = ty(state.ship.y);
  const pulse = 0.5 + 0.5 * Math.sin((state.now || 0) * 2.4);
  const sg = ctx.createRadialGradient(shx, shy, 0, shx, shy, 42);
  sg.addColorStop(0, 'rgba(82,219,210,0.65)');
  sg.addColorStop(1, 'rgba(82,219,210,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(shx, shy, 42, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(shx, shy);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#52dbd2';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,255,250,' + (0.45 + pulse * 0.4) + ')';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(shx, shy, 26 + pulse * 6, 0, TAU);
  ctx.stroke();
  ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
  const shipLabel = 'KESTREL-9';
  const shipLabelW = ctx.measureText(shipLabel).width;
  const shipLabelX = Math.min(Math.max(shx, pad + 10 + shipLabelW / 2), W - pad - 10 - shipLabelW / 2);
  label(shipLabel, shipLabelX, shy - 60, 18, '#bffcf7');
  ctx.textAlign = 'left';
  ctx.font = 'bold 18px "Segoe UI", Arial, sans-serif';
  const lx = pad + 6;
  const ly = H - pad - 16;
  ctx.fillStyle = '#ffd694';
  ctx.fillRect(lx, ly - 9, 26, 4);
  ctx.fillText('SAFE', lx + 34, ly);
  ctx.fillStyle = '#c4b4ff';
  ctx.fillText('›››', lx + 112, ly);
  ctx.fillText('VELA', lx + 156, ly);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(lx + 224, ly - 6, 6, 0, TAU);
  ctx.fill();
  ctx.fillText('SHIP', lx + 238, ly);
  ctx.restore();
}
export function drawEndAtlas(canvas, state) {
  const { ctx, W, H } = fit(canvas);
  const cluster = state.cluster;
  ctx.clearRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0a1a2c');
  bg.addColorStop(1, '#040a12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  starDots(ctx, (cluster.seedHash ^ 0x2f17) >>> 0, W, H);
  const bounds = { x: 900, y: 250, w: 4600, h: 3300 };
  const pad = 34;
  const s = Math.min((W - pad * 2) / bounds.w, (H - pad * 2 - 20) / bounds.h);
  const ox = pad + ((W - pad * 2) - bounds.w * s) / 2;
  const oy = pad + ((H - pad * 2 - 20) - bounds.h * s) / 2;
  const tx = (x) => ox + (x - bounds.x) * s;
  const ty = (y) => oy + (y - bounds.y) * s;
  const pts = [
    { p: cluster.kestrel, col: '#ffe6bd', name: 'K' },
    { p: cluster.relayK, col: '#ffe39a', name: 'R' },
    { p: cluster.reef, col: '#ffc79c', name: 'F' },
    { p: cluster.beacon, col: '#fff0c4', name: 'C' },
  ];
  ctx.strokeStyle = 'rgba(82,219,210,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tx(pts[0].p.x), ty(pts[0].p.y));
  ctx.lineTo(tx(pts[1].p.x), ty(pts[1].p.y));
  ctx.lineTo(tx(pts[2].p.x), ty(pts[2].p.y));
  ctx.lineTo(tx(pts[3].p.x), ty(pts[3].p.y));
  ctx.stroke();
  for (const item of pts) {
    const x = tx(item.p.x);
    const y = ty(item.p.y);
    ctx.fillStyle = item.col;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#04101c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f4f0dc';
    ctx.font = 'bold 17px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.p.name, x, y - 16);
  }
  const bx = tx(cluster.beacon.x);
  const by = ty(cluster.beacon.y);
  const g = ctx.createRadialGradient(bx, by, 0, bx, by, 34);
  g.addColorStop(0, 'rgba(255,245,210,0.9)');
  g.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(bx, by, 34, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(244,240,220,0.9)';
  ctx.font = 'bold 15px "SF Mono", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('3/3 · ATLAS TRANSMITTED', 16, H - 12);
}
