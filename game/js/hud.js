// HUD and overlay DOM: fuel/hull bars, survey-data counter, discovery tally, minimap,
// discovery log panel, discovery card, codex, depot shop, pause/help/end screens.
// A thin view layer: it reads game state and writes DOM; it never changes simulation values.

import { DISCOVERY_TARGET } from './discoveries.js';
import { UPGRADE_LABELS } from './ship.js';
import { drawMinimap } from './render.js';

const $ = (id) => document.getElementById(id);

export function createHud() {
  const els = {
    fuelFill: $('fuelFill'), fuelVal: $('fuelVal'),
    hullFill: $('hullFill'), hullVal: $('hullVal'),
    dataVal: $('dataVal'), discVal: $('discVal'), clockVal: $('clockVal'),
    objective: $('objective'), toast: $('toast'),
    minimap: $('minimap'), logList: $('logList'), logCount: $('logCount'),
    scanHud: $('scanHud'), scanFill: $('scanFill'), scanPct: $('scanPct'), scanLabel: $('scanLabel'),
    card: $('card'), cardTitle: $('cardTitle'), cardType: $('cardType'),
    cardFinding: $('cardFinding'), cardYield: $('cardYield'),
    cardBonusRow: $('cardBonusRow'), cardBonus: $('cardBonus'),
    codex: $('codex'), codexList: $('codexList'), codexCount: $('codexCount'),
    codexSub: $('codexSub'), upgradeList: $('upgradeList'), runNotes: $('runNotes'),
    depot: $('depot'), depotName: $('depotName'), shopList: $('shopList'),
    depotData: $('depotData'), depotFuel: $('depotFuel'), depotFuelMax: $('depotFuelMax'),
    depotHull: $('depotHull'), depotHullMax: $('depotHullMax'),
    pause: $('pause'), pauseStats: $('pauseStats'),
    end: $('end'), endKicker: $('endKicker'), endTitle: $('endTitle'), endReason: $('endReason'),
    endStats: $('endStats'), endSeed: $('endSeed'),
    help: $('help'), mapTitle: $('mapTitle'), mapSub: $('mapSub'),
    title: $('title'), seedLabel: $('seedLabel'), hint: $('hint'),
    muteBtn: $('muteBtn'),
    routeBanner: $('routeBanner'), routeKicker: $('routeKicker'),
    routeMain: $('routeMain'), routeSub: $('routeSub'),
  };

  let toastTimer = 0;
  let cardTimer = 0;

  function setBar(fill, value, max, warnLow, critLow) {
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    fill.style.width = pct + '%';
    fill.classList.toggle('warn', warnLow !== undefined && value <= warnLow && value > (critLow ?? -1));
    fill.classList.toggle('crit', critLow !== undefined && value <= critLow);
  }

  function update(state) {
    const ship = state.ship;
    setBar(els.fuelFill, ship.fuel, ship.maxFuel, ship.maxFuel * 0.22, ship.maxFuel * 0.09);
    els.fuelVal.textContent = Math.round(ship.fuel);
    setBar(els.hullFill, ship.hull, ship.maxHull, ship.maxHull * 0.4, ship.maxHull * 0.18);
    els.hullVal.textContent = Math.round(ship.hull);
    els.dataVal.textContent = state.data;
    const found = state.log.length;
    els.discVal.textContent = 'FINDS ' + found + '/' + DISCOVERY_TARGET;
    els.clockVal.textContent = 'WINDOW ' + formatTime(state.timeLeft);

    if (state.log.length >= DISCOVERY_TARGET) {
      els.objective.innerHTML = 'Catalogue complete. <b>Dock at the Core Beacon</b> to finish the survey.';
    } else {
      els.objective.innerHTML = 'Catalogue <b>' + (DISCOVERY_TARGET - found) + ' more</b> discovery' +
        (DISCOVERY_TARGET - found === 1 ? '' : 'ies') + ', then reach the Core Beacon';
    }

    drawMinimap(els.minimap, state);

    // scan HUD
    if (state.scan.active) {
      els.scanHud.classList.add('on');
      els.scanFill.style.width = Math.round(state.scan.progress * 100) + '%';
      els.scanPct.textContent = Math.round(state.scan.progress * 100) + '%';
      els.scanLabel.textContent = 'SCANNING ' + (state.scan.target ? state.scan.target.name.toUpperCase() : '');
    } else if (state.scan.hovered) {
      els.scanHud.classList.add('on');
      els.scanFill.style.width = '0%';
      els.scanPct.textContent = 'HOLD SPACE / CLICK TO SCAN';
      els.scanLabel.textContent = 'IN RANGE — ' + state.scan.hovered.name.toUpperCase();
    } else {
      els.scanHud.classList.remove('on');
    }

    els.muteBtn.textContent = state.muted ? 'SOUND OFF' : 'SOUND ON';
    updateRouteBanner(state);
  }

  // The route banner makes the scan's consequence legible during flight: the same event that
  // reveals the Vela current also puts the depot-vs-ruin decision, its fuel costs and the next
  // target on screen, then updates when the current is ridden and the ruin is surveyed.
  function updateRouteBanner(state) {
    const cur = state.cluster.current;
    const relay = state.cluster.relayK;
    if (!cur || !cur.revealed || !relay) {
      els.routeBanner.classList.remove('show', 'taken', 'ember');
      return;
    }
    const fuel = Math.round(state.ship.fuel);
    const maxFuel = Math.round(state.ship.maxFuel);
    const hull = Math.round(state.ship.hull);
    const maxHull = Math.round(state.ship.maxHull);
    const ride = state.emberRide || { hullLost: 0, fuelGained: 0 };
    const onEmber = state.branchChoice === 'ember';
    els.routeBanner.classList.add('show');
    els.routeBanner.classList.toggle('ember', onEmber);

    if (!relay.arrived) {
      els.routeBanner.classList.remove('taken');
      if (onEmber) {
        els.routeKicker.textContent = 'EMBER CURRENT — TRADING HULL FOR FUEL';
        els.routeMain.innerHTML = '<span class="rose">HULL -' + Math.round(ride.hullLost) + '</span>' +
          '<span class="split">↔</span><span class="amber">FUEL +' + Math.round(ride.fuelGained) + '</span>';
        els.routeSub.innerHTML = 'RELAY K AHEAD · FUEL <b>' + fuel + '/' + maxFuel + '</b> · HULL <b>' + hull + '/' + maxHull + '</b>';
      } else if (state.branchChoice === 'vela') {
        els.routeKicker.textContent = 'VELA CURRENT — FREE RIDE';
        els.routeMain.innerHTML = '<span class="cyan">NO FUEL BURNED</span>' +
          '<span class="split">→</span><span class="amber">RELAY K</span>';
        els.routeSub.innerHTML = 'The safe branch leaves the tank alone · FUEL <b>' + fuel + '/' + maxFuel + '</b>';
      } else {
        els.routeKicker.textContent = 'ROUTE OPEN — CHOOSE A CURRENT';
        els.routeMain.innerHTML = '<span class="cyan">VELA · FREE</span>' +
          '<span class="split">or</span><span class="rose">EMBER · HULL → FUEL</span>';
        els.routeSub.innerHTML = '<span class="cyan">SAFE → RELAY K</span>  ·  ' +
          '<span class="rose">HULL -20 → FUEL +18</span>  ·  FUEL <b>' + fuel + '/' + maxFuel + '</b> · HULL <b>' + hull + '/' + maxHull + '</b>';
      }
    } else if (!relay.scanned) {
      els.routeBanner.classList.add('taken');
      if (onEmber) {
        els.routeKicker.textContent = 'RELAY K REACHED VIA EMBER';
        els.routeMain.innerHTML = '<span class="rose">HULL -' + Math.round(ride.hullLost) + '</span>' +
          '<span class="split">↔</span><span class="amber">FUEL +' + Math.round(ride.fuelGained) + '</span>';
        els.routeSub.innerHTML = 'The toll was real · FUEL <b>' + fuel + '/' + maxFuel + '</b> · HULL <b>' + hull + '/' + maxHull + '</b> · SCAN THE RUIN';
      } else {
        els.routeKicker.textContent = 'RELAY K REACHED — CURRENT WAS FREE';
        els.routeMain.innerHTML = 'SCAN THE RUIN TO OPEN A SHORTCUT';
        els.routeSub.innerHTML = 'The Vela current carried you past <b>DEPOT K-12</b> · fuel spent 0';
      }
    } else {
      els.routeBanner.classList.add('taken');
      els.routeKicker.textContent = 'SHORTCUT OPENED — RELAY K SURVEYED';
      els.routeMain.innerHTML = '<span class="cyan">KESTREL GATE</span>' +
        '<span class="split">→</span><span class="amber">CORE APPROACH</span>';
      els.routeSub.innerHTML = 'A wormhole lane toward the Core Beacon is now on the chart';
    }
  }

  function setLog(log) {
    els.logCount.textContent = log.length;
    if (log.length === 0) {
      els.logList.innerHTML = '<li class="empty">No finds yet. Hold SPACE near a planet.</li>';
      return;
    }
    const recent = log.slice(-3).reverse();
    els.logList.innerHTML = recent.map((e) => (
      '<li><span class="lt">' + escapeHtml(e.typeLabel || '') + ' · +' + e.yield + ' DATA</span>' +
      '<span class="ln">' + escapeHtml(e.name) + '</span></li>'
    )).join('');
  }

  function showCard(entry, onDone) {
    els.cardTitle.textContent = entry.name;
    els.cardType.textContent = entry.typeLabel || (entry.kind || '').toUpperCase();
    els.cardFinding.textContent = entry.finding || '';
    els.cardYield.textContent = '+' + entry.yield + ' SURVEY DATA';
    if (entry.bonusText) {
      els.cardBonusRow.classList.add('on');
      els.cardBonus.textContent = entry.bonusText;
    } else {
      els.cardBonusRow.classList.remove('on');
    }
    els.card.classList.add('show');
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => {
      els.card.classList.remove('show');
      if (onDone) onDone();
    }, 3400);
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

  function showCodex(state, codexEntries, onClose) {
    els.codexCount.textContent = state.log.length + ' / ' + DISCOVERY_TARGET;
    els.codexSub.textContent = 'Seeded cluster ' + state.cluster.seed + ' · survey data ' + state.data + ' · hull ' + Math.round(state.ship.hull) + '%';
    els.codexList.innerHTML = codexEntries.map((e) => {
      if (e.locked) {
        return '<div class="codex-entry locked"><div class="ce-name">' + e.index + '. UNCATALOGUED</div>' +
          '<div class="ce-meta">NO SURVEY DATA</div></div>';
      }
      return '<div class="codex-entry"><div class="ce-name">' + e.index + '. ' + escapeHtml(e.name) + '</div>' +
        '<div class="ce-meta">' + escapeHtml(e.type) + '</div>' +
        '<div class="ce-yield">+' + e.yield + ' DATA</div></div>';
    }).join('');

    const ups = [
      ['tank', state.ship.maxFuel > 120 ? 'x' + Math.round((state.ship.maxFuel - 120) / 45) : '—'],
      ['scanner', state.ship.scannerRange > 0 ? '+' + state.ship.scannerRange + ' RANGE' : '—'],
      ['plating', state.ship.hullPlating > 0 ? 'TIER ' + state.ship.hullPlating : '—'],
      ['thrust', state.ship.thrustAccel > 118 ? '+' + Math.round(state.ship.thrustAccel - 118) + ' THRUST' : '—'],
    ];
    els.upgradeList.innerHTML = ups.map(([key, val]) =>
      '<div class="upg-row' + (val !== '—' ? ' on' : '') + '"><span>' + UPGRADE_LABELS[key] + '</span><b>' + val + '</b></div>'
    ).join('');

    els.runNotes.innerHTML = state.notes.map((n) => '<li>' + escapeHtml(n) + '</li>').join('') ||
      '<li>Launch a scan to begin the record.</li>';

    els.codex.classList.add('show');
  }

  function showDepot(state, depot, items, onBuy, onClose) {
    els.depotName.textContent = depot.name;
    els.depotData.textContent = state.data;
    els.depotFuel.textContent = Math.round(state.ship.fuel);
    els.depotFuelMax.textContent = Math.round(state.ship.maxFuel);
    els.depotHull.textContent = Math.round(state.ship.hull);
    els.depotHullMax.textContent = Math.round(state.ship.maxHull);

    els.shopList.innerHTML = items.map((it, i) => {
      const maxed = it.maxed;
      return '<div class="shop-item' + (maxed ? ' maxed' : '') + '" data-idx="' + i + '">' +
        '<span class="shop-key">' + (i + 1) + '</span>' +
        '<div class="shop-info"><div class="shop-name">' + escapeHtml(it.name) + '</div>' +
        '<div class="shop-desc">' + escapeHtml(it.desc) + '</div></div>' +
        '<span class="shop-cost">' + (maxed ? 'MAXED' : it.cost + ' DATA') + '</span></div>';
    }).join('');

    els.shopList.querySelectorAll('.shop-item').forEach((node) => {
      node.addEventListener('click', () => {
        const idx = Number(node.dataset.idx);
        onBuy(idx);
      });
    });

    els.depot.classList.add('show');
  }

  function refreshDepot(state, items) {
    els.depotData.textContent = state.data;
    els.depotFuel.textContent = Math.round(state.ship.fuel);
    els.depotHull.textContent = Math.round(state.ship.hull);
    const nodes = els.shopList.querySelectorAll('.shop-item');
    nodes.forEach((node, i) => {
      const it = items[i];
      if (!it) return;
      node.classList.toggle('maxed', it.maxed);
      node.querySelector('.shop-cost').textContent = it.maxed ? 'MAXED' : it.cost + ' DATA';
    });
  }

  function showPause(state) {
    els.pauseStats.textContent =
      'Survey data ' + state.data + ' · finds ' + state.log.length + '/' + DISCOVERY_TARGET +
      '\nFuel ' + Math.round(state.ship.fuel) + '/' + Math.round(state.ship.maxFuel) +
      ' · hull ' + Math.round(state.ship.hull) + '/' + Math.round(state.ship.maxHull) +
      '\nBeacon ' + Math.round(Math.hypot(state.cluster.beacon.x - state.ship.x, state.cluster.beacon.y - state.ship.y)) + ' AU-distant';
    els.pause.classList.add('show');
  }

  function showEnd(state, win) {
    els.endKicker.textContent = win ? 'SURVEY COMPLETE' : 'SURVEY LOST';
    els.endTitle.textContent = win ? 'CLUSTER CHARTED' : 'HULL BREACH';
    els.endReason.textContent = win
      ? 'The Kestrel-9 docks at the Core Beacon with a full catalogue. Your charts will redraw the cluster for a generation.'
      : 'The survey ship breaks apart far from port. Your partial charts drift home with the beacon telemetry.';
    const stats = [
      ['DISCOVERIES', state.log.length],
      ['SURVEY DATA', state.data],
      ['TIME', formatTime(state.elapsed)],
      ['SYSTEMS', Math.max(1, state.visitedSystems)],
      ['FUEL LEFT', Math.round(state.ship.fuel)],
      ['HULL', Math.round(state.ship.hull)],
    ];
    els.endStats.innerHTML = stats.map(([k, v]) => '<div class="end-stat"><span>' + k + '</span><b>' + v + '</b></div>').join('');
    els.endSeed.textContent = 'SEED ' + state.cluster.seed;
    els.end.classList.add('show');
  }

  function showMap(state) {
    els.mapSub.textContent = 'finds ' + state.log.length + ' · data ' + state.data + ' · beacon ' +
      Math.round(Math.hypot(state.cluster.beacon.x - state.ship.x, state.cluster.beacon.y - state.ship.y)) + ' away';
    els.mapTitle.classList.add('show');
  }

  function hideMap() {
    els.mapTitle.classList.remove('show');
  }

  return {
    els, update, setLog, showCard, hideCard, toast, updateRouteBanner,
    showCodex, showDepot, refreshDepot, showPause, showEnd, showMap, hideMap,
  };
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
