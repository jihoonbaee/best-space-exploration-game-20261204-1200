import { drawMinimap } from './render.js';
import { drawSurveyMap, drawEndAtlas } from './chart.js';
import { quoteRouteCost, formatClock } from './routes.js';
import { missionProgress, MISSION_TOTAL } from './mission.js';
import { refitOptions } from './refit.js';
import { SURFACE_PATH, DESCENT_COST } from './rover.js';
const $ = (id) => document.getElementById(id);
export function createHud() {
  const els = {
    hud: $('hud'),
    fuelVal: $('fuelVal'), hullVal: $('hullVal'), timeVal: $('timeVal'),
    findsVal: $('findsVal'), dataVal: $('dataVal'),
    objective: $('objective'),
    minimap: $('minimap'),
    logList: $('logList'),
    scanHud: $('scanHud'), scanFill: $('scanFill'), scanPct: $('scanPct'), scanLabel: $('scanLabel'),
    actionBar: $('actionBar'),
    card: $('card'), cardTitle: $('cardTitle'), cardType: $('cardType'),
    cardFinding: $('cardFinding'), cardBonus: $('cardBonus'),
    toast: $('toast'),
    routePanel: $('routePanel'), routeStatus: $('routeStatus'), routeSub: $('routeSub'),
    routeSafe: $('routeSafe'), routeCurrent: $('routeCurrent'),
    routeSafeName: $('routeSafeName'), routeCurrentName: $('routeCurrentName'),
    routeSafeDesc: $('routeSafeDesc'), routeCurrentDesc: $('routeCurrentDesc'),
    routeSafeCost: $('routeSafeCost'), routeCurrentCost: $('routeCurrentCost'),
    routeNote: $('routeNote'), routeLogList: $('routeLogList'),
    endMap: $('endMap'),
    mapScreen: $('mapScreen'), mapCanvas: $('mapCanvas'), mapTitle: $('mapTitle'),
    mapSafeCost: $('mapSafeCost'), mapCurrentCost: $('mapCurrentCost'),
    mapSafeName: $('mapSafeName'), mapCurrentName: $('mapCurrentName'),
    mapNote: $('mapNote'), mapLog: $('mapLog'),
    surface: $('surfaceHud'),
    surfaceFuel: $('surfaceFuel'), surfaceHull: $('surfaceHull'), surfaceTime: $('surfaceTime'),
    surfaceFinds: $('surfaceFinds'), surfaceData: $('surfaceData'),
    surfaceObjective: $('surfaceObjective'), surfaceLog: $('surfaceLog'),
    pathSafe: $('pathSafe'), pathShort: $('pathShort'), surfaceReturn: $('surfaceReturn'),
    station: $('stationPanel'), stationTitle: $('stationTitle'), stationSub: $('stationSub'),
    stationActions: $('stationActions'),
    end: $('end'), endKicker: $('endKicker'), endTitle: $('endTitle'),
    endReason: $('endReason'), endStats: $('endStats'), endRestart: $('endRestart'),
    endLog: $('endLog'),
    title: $('title'), seedLabel: $('seedLabel'), launchBtn: $('launchBtn'),
    pause: $('pause'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'),
    muteBtn: $('muteBtn'),
  };
  let toastTimer = 0;
  let cardTimer = 0;
  function update(state) {
    els.fuelVal.textContent = Math.round(state.ship.fuel);
    els.hullVal.textContent = Math.round(state.ship.hull);
    els.timeVal.textContent = formatClock(state.timeLeft);
    els.findsVal.textContent = missionProgress(state) + '/' + MISSION_TOTAL;
    els.dataVal.textContent = state.data;
    els.objective.innerHTML = objectiveText(state);
    drawMinimap(els.minimap, state);
    setLog(state);
    updateScanHud(state);
    updateRoute(state);
    updateSurface(state);
    updateActionBar(state);
    els.muteBtn.textContent = state.muted ? 'SOUND OFF' : 'SOUND ON';
  }
  function objectiveText(state) {
    if (state.mode === 'surface') {
      if (state.rover && state.rover.collected) return '<b>REEF KEY SECURED</b> — return to Relay K and fit the sail';
      if (!state.rover || !state.rover.path) return 'CHOOSE A CORRIDOR — <b>1</b> safe (+0:30) or <b>2</b> short (+0:10, hull −12)';
      return '<b>DRIVE TO THE REEF KEY</b> — W/A/S/D or arrows';
    }
    if (!state.mission.vela) return 'HOLD <b>SPACE</b> AT KESTREL — map the Vela current';
    if (state.route.stage === 'first' && !state.route.committed) {
      return 'ROUTE DECISION — <b>1</b> safe via Depot (fuel) or <b>2</b> Vela current (hull)';
    }
    if (!state.mission.reefKey && state.cluster.relayK.arrived) {
      return '<b>DIVE TO LUMEN REEF</b> — recover the Reef Key (F−6 · 0:30)';
    }
    if (state.mission.reefKey && !state.ship.sailInstalled && state.data >= 40) {
      return 'AT RELAY K — fit the <b>Current Sail</b> or repair, then set course for the Core';
    }
    if (state.mission.reefKey) return 'SET COURSE FOR THE <b>CORE BEACON</b> — activate with the Reef Key';
    return 'FOLLOW THE VELA LINE TO RELAY K';
  }
  function setLog(state) {
    const last = state.log.slice(-2);
    if (!last.length) {
      els.logList.innerHTML = '<li class="empty"><b>NO FINDS YET</b><span>Scan Kestrel to open the route.</span></li>';
      return;
    }
    els.logList.innerHTML = last.map((e) =>
      '<li><b>' + esc(e.name) + '</b><span>' + esc(e.result) + '</span></li>'
    ).join('');
  }
  function updateScanHud(state) {
    if (state.scan.active) {
      els.scanHud.classList.add('on');
      els.scanFill.style.width = Math.round(state.scan.progress * 100) + '%';
      els.scanPct.textContent = Math.round(state.scan.progress * 100) + '%';
      els.scanLabel.textContent = state.scan.slow ? 'SCAN LOCK LOST — SLOW DOWN' : 'SCAN ' + (state.scan.target ? state.scan.target.name : '');
    } else if (state.scan.hovered && !state.scan.hovered.scanned) {
      els.scanHud.classList.add('on');
      els.scanFill.style.width = '0%';
      els.scanPct.textContent = 'HOLD SPACE';
      els.scanLabel.textContent = 'IN RANGE — ' + state.scan.hovered.name;
    } else {
      els.scanHud.classList.remove('on');
    }
  }
  function updateActionBar(state) {
    let text = '';
    if (state.mode === 'flight') {
      if (state.nearSite && state.nearSite.kind === 'depot') text = '<b>E</b> DOCK AT DEPOT K-12';
      else if (state.nearSite && state.nearSite.kind === 'relay') text = '<b>E</b> DOCK AT RELAY K';
      else if (state.nearSite && state.nearSite.kind === 'cache' && !state.nearSite.collected) text = '<b>E</b> SCOOP ICE (+12 FUEL)';
      else if (state.nearSite && state.nearSite.kind === 'wreck' && !state.nearSite.salvaged) text = '<b>E</b> SALVAGE BLACK BOX (+20 DATA)';
      else if (state.nearSite && state.nearSite.kind === 'beacon') text = '<b>E</b> ACTIVATE CORE BEACON';
      else if (!state.mission.vela) text = '<b>SPACE</b> SCAN KESTREL · <b>M</b> MAP';
      else text = '<b>M</b> MAP · <b>W</b> THRUST · <b>S</b> BRAKE';
    }
    els.actionBar.innerHTML = text;
  }
  function updateRoute(state) {
    if (!state.route.visible) {
      els.routePanel.classList.remove('show');
      document.body.classList.remove('route-open');
      return;
    }
    const stage = state.route.stage;
    const safe = quoteRouteCost(stage, 'safe', state);
    const current = quoteRouteCost(stage, 'current', state);
    const lock = state.route.committed;
    els.routePanel.classList.add('show');
    els.routePanel.classList.toggle('is-core', stage === 'core');
    els.routeStatus.textContent = lock ? 'COMMITTED' : stage === 'core' ? 'CORE COURSE' : 'UNLOCKED';
    els.routeSub.textContent = stage === 'core'
      ? 'Reef Key aboard. Two ways to the Core Beacon.'
      : 'Vela current mapped. Two ways to Relay K.';
    els.routeSafeName.textContent = safe.name;
    els.routeCurrentName.textContent = current.name;
    els.routeSafeDesc.textContent = safe.desc;
    els.routeCurrentDesc.textContent = current.desc;
    els.routeSafeCost.innerHTML = costHtml(safe);
    els.routeCurrentCost.innerHTML = costHtml(current);
    els.routeSafe.classList.toggle('dimmed', lock);
    els.routeCurrent.classList.toggle('dimmed', lock);
    els.routeNote.textContent = lock
      ? 'ROUTE COMMITTED · COSTS APPLIED'
      : 'PRESS 1 OR 2 · NUMBERS ARE EXACT · M FOR THE CHART';
    document.body.classList.add('route-open');
    const rows = state.log.slice(-2);
    els.routeLogList.innerHTML = rows.length
      ? rows.map((e) => '<li><b>' + esc(e.name) + '</b><span>' + esc(e.result) + '</span></li>').join('')
      : '<li class="empty"><b>NO FINDS YET</b><span>Scan Kestrel to chart the Vela current.</span></li>';
  }
  function costHtml(cost, spaced) {
    return '<b>F−' + cost.fuel + '</b><span>' + (spaced ? ' · ' : '') + 'H−' + cost.hull + ' · ' + formatClock(cost.time) + '</span>' +
      (cost.sail ? '<em>SAIL</em>' : '');
  }
  function showRoute(state, stage) {
    state.route.visible = true;
    state.route.stage = stage;
    updateRoute(state);
  }
  function hideRoute() {
    els.routePanel.classList.remove('show');
    document.body.classList.remove('route-open');
  }
  function showCard(entry) {
    els.cardTitle.textContent = entry.name;
    els.cardType.textContent = entry.typeLabel || '';
    els.cardFinding.textContent = entry.finding || '';
    els.cardBonus.textContent = entry.bonusText || entry.result || '';
    els.card.classList.add('show');
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => els.card.classList.remove('show'), 3200);
  }
  function hideCard() {
    clearTimeout(cardTimer);
    els.card.classList.remove('show');
  }
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
  }
  function showMap(state) {
    state.mode = 'map';
    document.body.classList.add('map-open');
    els.mapScreen.classList.add('show');
    const fit = () => {
      const rect = els.mapCanvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(320, Math.round(rect.width * dpr));
      const h = Math.max(240, Math.round(rect.height * dpr));
      if (els.mapCanvas.width !== w || els.mapCanvas.height !== h) {
        els.mapCanvas.width = w;
        els.mapCanvas.height = h;
      }
    };
    fit();
    els.mapTitle.textContent = state.mission.reefKey ? 'VELA ATLAS · CORE UNLOCKED' : 'VELA ATLAS · RELAY K OPEN';
    const last = state.log.slice(-1)[0];
    els.mapLog.textContent = last
      ? 'LOG · ' + last.name + ' — ' + last.result
      : 'LOG · NO FINDS YET — SCAN KESTREL TO OPEN THE ROUTE';
    const stage = state.mission.reefKey ? 'core' : 'first';
    const safe = quoteRouteCost(stage, 'safe', state);
    const current = quoteRouteCost(stage, 'current', state);
    els.mapSafeName.textContent = safe.name;
    els.mapCurrentName.textContent = current.name;
    els.mapSafeCost.innerHTML = costHtml(safe, true);
    els.mapCurrentCost.innerHTML = costHtml(current, true);
    els.mapNote.textContent = state.mission.reefKey
      ? 'REEF KEY ABOARD · CORE BEACON UNLOCKED'
      : 'SAFE = FUEL · CURRENT = HULL · BOTH REACH RELAY K';
    drawSurveyMap(els.mapCanvas, state);
  }
  function hideMap() {
    els.mapScreen.classList.remove('show');
    document.body.classList.remove('map-open');
    if (els.mapCanvas && els.mapCanvas._raf) cancelAnimationFrame(els.mapCanvas._raf);
  }
  function updateSurface(state) {
    if (!state.rover) return;
    els.surfaceFuel.textContent = Math.round(state.ship.fuel);
    els.surfaceHull.textContent = Math.round(state.ship.hull);
    els.surfaceTime.textContent = formatClock(state.timeLeft);
    els.surfaceFinds.textContent = missionProgress(state) + '/' + MISSION_TOTAL;
    els.surfaceData.textContent = state.data;
    const last = state.log.slice(-2);
    els.surfaceLog.innerHTML = last.map((e) =>
      '<li><b>' + esc(e.name) + '</b><span>' + esc(e.result) + '</span></li>'
    ).join('');
    els.surfaceObjective.textContent = state.rover.collected
      ? 'REEF KEY SECURED · RETURN TO RELAY K'
      : state.rover.path
        ? 'DRIVE TO THE CYAN REEF KEY · W/A/S/D OR ARROWS'
        : 'CHOOSE A CORRIDOR BEFORE DRIVING';
    els.pathSafe.classList.toggle('hidden', !!state.rover.path);
    els.pathShort.classList.toggle('hidden', !!state.rover.path);
    els.surfaceReturn.classList.toggle('hidden', !state.rover.collected);
    document.body.classList.toggle('surface-returning', state.mode === 'surface' && !!state.rover.collected);
    els.pathSafe.innerHTML = '<b>1</b> SAFE CORRIDOR <span>+' + formatClock(SURFACE_PATH.safe.time) + ' · HULL 0</span>';
    els.pathShort.innerHTML = '<b>2</b> SHORT CUT <span>+' + formatClock(SURFACE_PATH.short.time) + ' · HULL −12</span>';
  }
  function showSurface(state) {
    document.body.classList.add('mode-surface');
    els.surface.classList.add('show');
    updateSurface(state);
  }
  function hideSurface() {
    document.body.classList.remove('mode-surface');
    document.body.classList.remove('surface-returning');
    els.surface.classList.remove('show');
  }
  function showStation(state) {
    els.station.classList.add('show');
    els.stationTitle.textContent = 'RELAY K';
    els.stationSub.textContent = 'REFIT CRADLE · DIVE · CORE COURSE';
    const actions = [];
    if (!state.mission.reefKey) {
      actions.push(
        '<button class="station-action" data-act="dive">DIVE TO LUMEN REEF' +
        '<span>F−' + DESCENT_COST.fuel + ' · ' + formatClock(DESCENT_COST.time) + ' · RECOVER REEF KEY</span></button>'
      );
    } else {
      actions.push(
        '<button class="station-action core" data-act="core">SET COURSE: CORE BEACON' +
        '<span>' + (state.ship.sailInstalled ? 'SAIL ACTIVE · F4/H8 CURRENT' : 'CURRENT F8/H16 · SAFE F16') + '</span></button>'
      );
    }
    for (const opt of refitOptions(state)) {
      const disabled = !opt.available || opt.owned;
      actions.push(
        '<button class="station-action' + (opt.available && !opt.owned ? '' : ' dimmed') + '" data-act="refit:' + opt.id + '"' +
        (disabled ? ' disabled' : '') + '>' + opt.name +
        '<span>' + (opt.owned ? 'FITTED' : opt.cost.data + ' DATA · ' + formatClock(opt.cost.time) + ' · ' + opt.desc) + '</span></button>'
      );
    }
    actions.push('<button class="station-action ghost" data-act="undock">UNDOCK<span>RETURN TO FLIGHT</span></button>');
    els.stationActions.innerHTML = actions.join('');
  }
  function hideStation() {
    els.station.classList.remove('show');
  }
  function showEnd(state, win, reason) {
    state.mode = 'end';
    document.body.classList.add('end-open');
    els.end.classList.add('show');
    els.end.classList.toggle('lost', !win);
    els.endKicker.textContent = win ? 'EXPEDITION COMPLETE' : 'EXPEDITION LOST';
    els.endTitle.textContent = win ? 'ATLAS COMPLETE' : (reason || 'SIGNAL LOST');
    els.endReason.textContent = win
      ? 'The Core Beacon wakes with the Reef Key. Your Vela atlas transmits to every survey hull in the cluster.'
      : 'The expedition closes without the atlas. The chart keeps the leg you reached.';
    const finalLog = state.log.slice(-1)[0];
    if (els.endLog) {
      els.endLog.textContent = finalLog
        ? 'LOG · ' + finalLog.name + ' — ' + finalLog.result
        : 'LOG · SIGNAL LOST';
    }
    const stats = [
      ['FUEL', Math.round(state.ship.fuel)],
      ['HULL', Math.round(state.ship.hull)],
      ['TIME', formatClock(state.timeLeft)],
      ['FINDS', missionProgress(state) + '/' + MISSION_TOTAL],
    ];
    els.endStats.innerHTML = stats.map(([k, v]) =>
      '<div class="end-stat"><span>' + k + '</span><b>' + v + '</b></div>'
    ).join('');
    if (els.endMap) drawEndAtlas(els.endMap, state);
    els.endRestart.textContent = 'NEW EXPEDITION';
  }
  function hideEnd() {
    document.body.classList.remove('end-open');
    els.end.classList.remove('show');
  }
  function showTitle() { els.title.classList.add('show'); }
  function hideTitle() { els.title.classList.remove('show'); }
  function setSeed(seed) { els.seedLabel.textContent = 'SEED ' + seed; }
  function showPause(state) {
    els.pause.classList.add('show');
    $('pauseStats').textContent =
      'FUEL ' + Math.round(state.ship.fuel) + ' · HULL ' + Math.round(state.ship.hull) +
      ' · TIME ' + formatClock(state.timeLeft) + ' · FINDS ' + missionProgress(state) + '/' + MISSION_TOTAL;
  }
  function hidePause() { els.pause.classList.remove('show'); }
  return {
    els, update, setLog, showCard, hideCard, toast,
    showRoute, hideRoute, showMap, hideMap,
    showSurface, hideSurface, showStation, hideStation,
    showEnd, hideEnd, showTitle, hideTitle, setSeed, showPause, hidePause,
  };
}
function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
