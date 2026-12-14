import { MSRE, DT } from './sim.js';
import { createRoom, formatClock } from './room.js';
import { Game, MISSIONS, fmtP } from './game.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

// ---------------- plant ----------------
const sim = new MSRE('U235');
sim.resetHotStandby({ rodsIn: true, filled: false });

// ---------------- actions (shared by 3D console buttons, DOM buttons and keyboard) ----------------
const hold = { rod: [0, 0, 0], doors: 0, damper: 0, setpt: 0 };
let fillCmd = 0;
const ACTION_NAMES = {
  'rod1-out': 'Rod 1 withdraw', 'rod1-in': 'Rod 1 insert', 'rod2-out': 'Rod 2 withdraw', 'rod2-in': 'Rod 2 insert', 'rod3-out': 'Rod 3 withdraw', 'rod3-in': 'Rod 3 insert',
  scram: 'MANUAL SCRAM', reset: 'Scram reset', servo: 'Servo', servomode: 'Servo mode', blower1: 'Main blower 1', blower3: 'Main blower 3',
  'doors-up': 'Radiator doors raise', 'doors-down': 'Radiator doors lower', 'damper-close': 'Bypass damper close', 'damper-open': 'Bypass damper open',
  'setpt-up': 'Set point +', 'setpt-down': 'Set point −', fuelpump: 'Fuel pump', coolpump: 'Coolant pump', heaters: 'Loop heaters', thaw: 'Thaw FV-103', fill: 'Fill loop', drain: 'Drain loop',
};
const TIPS = {
  'rod1-out': 'Hold: withdraw rod 1 at 0.5 in/s (adds reactivity)', 'rod1-in': 'Hold: insert rod 1', 'rod2-out': 'Hold: withdraw shim rod 2', 'rod2-in': 'Hold: insert shim rod 2', 'rod3-out': 'Hold: withdraw shim rod 3', 'rod3-in': 'Hold: insert shim rod 3',
  scram: 'Drop all three rods (1.3 s) and the radiator doors', reset: 'Reset the scram latch once rods are seated', servo: 'Automatic rod controller on rod 1 on/off', servomode: 'Servo mode: FLUX (hold power) or OUTLET TEMP (hold 1225°F)',
  blower1: 'Main blower 1 (250 hp) on/off', blower3: 'Main blower 3 on/off', 'doors-up': 'Hold: raise radiator doors (more load)', 'doors-down': 'Hold: lower radiator doors', 'damper-close': 'Hold: close bypass damper (more air through radiator)', 'damper-open': 'Hold: open bypass damper',
  'setpt-up': 'Servo set point up', 'setpt-down': 'Servo set point down', fuelpump: 'Fuel salt pump on/off (needs a full loop)', coolpump: 'Coolant salt pump on/off', heaters: 'Electric heaters hold the loop at 1200°F', thaw: 'Thaw freeze valve FV-103 (20 s)', fill: 'Pressurise drain tank with helium: fill the loop', drain: 'Drain the loop to Fuel Drain Tank 1',
};

function logAction(id) { if (game.state === 'running' || game.state === 'free') game.log(`Operator: ${ACTION_NAMES[id] || id}`); }

function press(id) {
  const g = sim.g;
  const m = id.match(/^rod(\d)-(out|in)$/);
  if (m) { if (!g.scrammed) { hold.rod[+m[1] - 1] = m[2] === 'out' ? 1 : -1; if (g.servo && g.servoRod === +m[1] - 1) { g.servo = false; toast('Servo released: manual rod motion'); } } logAction(id); return; }
  switch (id) {
    case 'scram': if (!g.scrammed) { g.scrammed = true; g.scramT = 0; g.scramX0 = g.rods.slice(); g.loadScram = true; g.servo = false; g.trips.push({ t: sim.t, why: 'MANUAL SCRAM' }); } logAction(id); break;
    case 'reset': if (sim.resetScram()) { toast('Scram relay reset'); logAction(id); } else toast(g.scrammed ? 'Rods not yet seated' : 'Nothing to reset'); break;
    case 'servo': g.servo = !g.servo; if (g.servo) { g.servoRod = 0; } logAction(id); break;
    case 'servomode': g.servoMode = g.servoMode === 'flux' ? 'temp' : 'flux'; logAction(id); break;
    case 'blower1': g.blowers[0] = !g.blowers[0]; logAction(id); break;
    case 'blower3': g.blowers[1] = !g.blowers[1]; logAction(id); break;
    case 'doors-up': hold.doors = 1; g.loadScram = false; logAction(id); break;
    case 'doors-down': hold.doors = -1; logAction(id); break;
    case 'damper-close': hold.damper = 1; logAction(id); break;
    case 'damper-open': hold.damper = -1; logAction(id); break;
    case 'setpt-up': hold.setpt = 1; break;
    case 'setpt-down': hold.setpt = -1; break;
    case 'fuelpump': if (!g.fuelPump && g.fill < 0.999) { toast('Fuel loop not full — cannot start the fuel pump'); break; } g.fuelPump = !g.fuelPump; logAction(id); break;
    case 'coolpump': g.coolPump = !g.coolPump; logAction(id); break;
    case 'heaters': g.heaters = !g.heaters; logAction(id); break;
    case 'thaw': if (g.freezeValve === 'frozen') { g.freezeValve = 'thawing'; g.drainTime = 0; logAction(id); } else { g.freezeValve = 'frozen'; fillCmd = 0; g.fillCmd = 0; toast('FV-103 cooling air on: freezing'); } break;
    case 'fill': if (g.freezeValve !== 'open') { toast('FV-103 is frozen — thaw it first'); break; } fillCmd = fillCmd > 0 ? 0 : 1; g.fillCmd = fillCmd; logAction(id); break;
    case 'drain': if (g.freezeValve !== 'open') { toast('FV-103 is frozen — thaw it first'); break; } if (g.fuelFlow > 0.1) { toast('Stop the fuel pump before draining'); break; } fillCmd = fillCmd < 0 ? 0 : -1; g.fillCmd = fillCmd; logAction(id); break;
  }
  renderControls();
}
function release(id) {
  const m = id.match(/^rod(\d)-/); if (m) { hold.rod[+m[1] - 1] = 0; return; }
  if (id.startsWith('doors')) hold.doors = 0; if (id.startsWith('damper')) hold.damper = 0; if (id.startsWith('setpt')) hold.setpt = 0;
}
function applyHolds(dt) {
  const g = sim.g;
  for (let i = 0; i < 3; i++) if (!(g.servo && g.servoRod === i)) g.rodCmd[i] = hold.rod[i];
  g.doorCmd = hold.doors;
  if (hold.damper) g.damper = Math.min(1, Math.max(0, g.damper + hold.damper * dt / 30));
  if (hold.setpt) {
    if (g.servoMode === 'temp') g.toutSetF = Math.round(Math.min(1280, Math.max(1100, g.toutSetF + hold.setpt * dt * 5)));
    else g.fluxSet = Math.min(10, Math.max(1e-6, g.fluxSet * Math.pow(10, hold.setpt * dt * 0.5)));
  }
  if (g.fill >= 0.999 && fillCmd > 0) { fillCmd = 0; g.fillCmd = 0; }
  if (g.fill <= 0.001 && fillCmd < 0) { fillCmd = 0; g.fillCmd = 0; }
}

// ---------------- room ----------------
const room = createRoom($('#stage'), {
  onPress: press, onRelease: release,
  onHover: (id, ev) => { const tip = $('#tip'); if (!id) { tip.hidden = true; return; } tip.hidden = false; tip.textContent = TIPS[id] || id; tip.style.left = `${ev.clientX + 14}px`; tip.style.top = `${ev.clientY + 14}px`; },
});

// ---------------- game ----------------
const ui = { render: renderGame, toast, logChanged: renderLog };
const game = new Game(sim, ui);

// ---------------- DOM controls ----------------
function bindHoldButton(el) {
  const id = el.dataset.act;
  const down = e => { e.preventDefault(); el.classList.add('down'); press(id); };
  const up = () => { if (el.classList.contains('down')) { el.classList.remove('down'); release(id); } };
  el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointerleave', up); el.addEventListener('pointercancel', up);
  el.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); el.classList.add('down'); press(id); } });
  el.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { el.classList.remove('down'); release(id); } });
}
$$('[data-act]').forEach(el => el.dataset.hold !== undefined ? bindHoldButton(el) : el.addEventListener('click', () => press(el.dataset.act)));
$$('[data-view]').forEach(el => el.addEventListener('click', () => { room.focus(el.dataset.view); $$('[data-view]').forEach(b => b.classList.toggle('on', b === el)); }));
$$('[data-speed]').forEach(el => el.addEventListener('click', () => { speed = +el.dataset.speed; $$('[data-speed]').forEach(b => b.classList.toggle('on', b === el)); }));
$('#ack').addEventListener('click', () => { ackAlarms = true; });
$('#toggle-controls').addEventListener('click', () => { $('#controls').classList.toggle('collapsed'); });
$('#toggle-log').addEventListener('click', () => { $('#log').classList.toggle('open'); });
$('#fuel').addEventListener('change', e => { if (game.state === 'free' || game.state === 'idle') { sim.setFuel(e.target.value, false); sim.calibrateCritical(); game.log(`Fuel loading changed to ${sim.p.name}`); } });

// keyboard: 1/Q rod1 out/in, 2/W rod2, 3/E rod3, space scram, D/F doors, R reset
const KEYS = { '1': 'rod1-out', q: 'rod1-in', '2': 'rod2-out', w: 'rod2-in', '3': 'rod3-out', e: 'rod3-in', d: 'doors-up', f: 'doors-down', c: 'damper-close', v: 'damper-open' };
const held = new Set();
window.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); if (!e.repeat) press('scram'); return; }
  if (k === 'r' && !e.repeat) { press('reset'); return; }
  if (KEYS[k] && !held.has(k)) { held.add(k); press(KEYS[k]); }
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (KEYS[k]) { held.delete(k); release(KEYS[k]); } });

function renderControls() {
  const g = sim.g, r = sim.readings();
  const on = (sel, v) => { const el = $(sel); if (el) el.classList.toggle('on', !!v); };
  on('[data-act=servo]', g.servo); on('[data-act=blower1]', g.blowers[0]); on('[data-act=blower3]', g.blowers[1]);
  on('[data-act=fuelpump]', g.fuelPump); on('[data-act=coolpump]', g.coolPump); on('[data-act=heaters]', g.heaters);
  on('[data-act=thaw]', g.freezeValve !== 'frozen'); on('[data-act=fill]', fillCmd > 0); on('[data-act=drain]', fillCmd < 0);
  $('[data-act=servomode]').textContent = g.servoMode === 'temp' ? 'MODE: OUTLET TEMP' : 'MODE: FLUX';
  $('[data-act=thaw]').textContent = g.freezeValve === 'frozen' ? 'THAW FV-103' : g.freezeValve === 'thawing' ? 'FV-103 THAWING…' : 'FREEZE FV-103';
  $('#setpt').textContent = g.servoMode === 'temp' ? `${g.toutSetF} °F` : fmtP(g.fluxSet);
  $('[data-act=scram]').classList.toggle('tripped', g.scrammed);
}

// ---------------- HUD readouts ----------------
function renderReadouts(r) {
  $('#r-power').textContent = fmtP(r.powerMW);
  $('#r-heat').textContent = `${r.heatBalanceMW.toFixed(2)} MW`;
  const per = r.period;
  $('#r-period').textContent = !Number.isFinite(per) || Math.abs(per) > 999 ? '∞' : `${per > 0 ? '+' : '−'}${Math.abs(per).toFixed(per < 10 ? 1 : 0)} s`;
  $('#r-period').className = per > 0 && per < 10 ? 'bad' : per > 0 && per < 30 ? 'warn' : '';
  $('#r-rho').textContent = `${(r.rho * 1e5).toFixed(0)} pcm`;
  $('#r-tout').textContent = `${r.Tout_F.toFixed(0)} °F`; $('#r-tout').className = r.Tout_F > 1260 ? 'bad' : '';
  $('#r-tin').textContent = `${r.Tin_F.toFixed(0)} °F`;
  $('#r-trad').textContent = `${r.Trad_F.toFixed(0)} °F`; $('#r-trad').className = r.Trad_F < 950 ? 'warn' : '';
  $('#r-rods').textContent = r.rods.map(x => (60 - x).toFixed(1)).join(' · ');
  $('#r-load').textContent = `${(r.load * 100).toFixed(0)} %`;
  $('#r-clock').textContent = formatClock(r.t);
  const al = $('#alarms'); const list = r.alarms.filter(a => !['FREEZE VALVE OPEN'].includes(a));
  al.innerHTML = list.map(a => `<span class="${/SCRAM|FROZEN|FREEZING/.test(a) ? 'red' : ''}">${a}</span>`).join('');
  al.hidden = list.length === 0;
}

// ---------------- game UI ----------------
function renderGame(g) {
  const card = $('#card'); const m = g.mission;
  $('#missions').innerHTML = MISSIONS.map((mm, i) => `<button class="${i === g.index ? 'on' : ''} ${g.completed.has(mm.id) ? 'done' : ''}" data-m="${i}" title="${mm.title}">${i + 1}</button>`).join('') + `<button class="${g.state === 'free' ? 'on' : ''}" data-m="free" title="Free play">∞</button>`;
  $$('#missions button').forEach(b => b.addEventListener('click', () => { const v = b.dataset.m; room.resetCharts(); hold.rod = [0, 0, 0]; fillCmd = 0; if (v === 'free') { sim.resetHotStandby({ rodsIn: true, filled: true }); game.freePlay(); } else game.start(+v); }));
  if (g.state === 'idle') {
    card.innerHTML = `<div class="step">Eight shifts at the MSRE · 1965–1969</div><h2>You are the operator.</h2>
      <p class="prose">Oak Ridge National Laboratory ran the Molten-Salt Reactor Experiment around the clock for four years from this room. The plant behind these panels is a port of the ORNL dynamics model (validated against the 1969 reactor tests), so what the recorders do when you pull a rod is what the real ones did.</p>
      <p class="prose">Drag to look around, scroll to zoom. Press the buttons on the console or use the control panel on the right. Keyboard: <kbd>1</kbd>/<kbd>Q</kbd> rod 1 out/in, <kbd>2</kbd>/<kbd>W</kbd>, <kbd>3</kbd>/<kbd>E</kbd>, <kbd>D</kbd>/<kbd>F</kbd> doors, <kbd>Space</kbd> scram.</p>
      <div class="nav"><button class="primary" id="start">Start Shift 1</button><button id="free">Free play</button></div>`;
    $('#start').addEventListener('click', () => { room.resetCharts(); game.start(0); });
    $('#free').addEventListener('click', () => { sim.resetHotStandby({ rodsIn: true, filled: true }); room.resetCharts(); game.freePlay(); });
    return;
  }
  if (g.state === 'free') {
    card.innerHTML = `<div class="step">Free play</div><h2>The plant is yours.</h2><p class="prose">Hot standby: loop full, pumps running, rods in, 1200°F. Try a pump coast-down at power, a radiator door drop, or switch fuel to U-233 and feel the shorter periods. Fuel loading: <select id="fuel2"><option value="U235">U-235</option><option value="U233">U-233</option></select></p><div class="nav"><button id="restart">Reset to hot standby</button></div>`;
    $('#fuel2').value = sim.p.fuelKey; $('#fuel2').addEventListener('change', e => { sim.setFuel(e.target.value, false); sim.calibrateCritical(); game.log(`Fuel loading changed to ${sim.p.name}`); });
    $('#restart').addEventListener('click', () => { sim.resetHotStandby({ rodsIn: true, filled: true }); room.resetCharts(); game.log('Reset to hot standby'); });
    return;
  }
  const objectives = m.objectives.map((o, i) => `<li class="${i < g.objective ? 'done' : i === g.objective ? 'now' : ''}">${o.text}</li>`).join('');
  if (g.state === 'briefing') {
    card.innerHTML = `<div class="step">${m.chapter} · ${m.date}</div><h2>${m.title}</h2>${m.briefing.map(p => `<p class="prose">${p}</p>`).join('')}<ol class="obj">${objectives}</ol>
      <div class="nav"><button class="primary" id="begin">Take the console</button><span class="muted">Fuel: ${sim.p.name}</span></div>`;
    $('#begin').addEventListener('click', () => game.begin());
  } else if (g.state === 'running') {
    card.innerHTML = `<div class="step">${m.chapter} · ${m.date}</div><h2>${m.title}</h2><ol class="obj">${objectives}</ol>
      <div class="nav"><button id="hint">Hint</button><button id="brief">Briefing</button><span class="muted">Shift time ${formatClock(g.t)}</span></div><p class="prose hint" id="hinttext" hidden>${m.hint}</p>`;
    $('#hint').addEventListener('click', () => { const h = $('#hinttext'); h.hidden = !h.hidden; });
    $('#brief').addEventListener('click', () => { g.state = 'briefing'; renderGame(g); });
  } else if (g.state === 'failed') {
    card.innerHTML = `<div class="step">${m.chapter} · shift failed</div><h2>${g.failReason}</h2><ol class="obj">${objectives}</ol><p class="prose">${m.hint}</p>
      <div class="nav"><button class="primary" id="retry">Run the shift again</button><button id="skip">Skip to next shift</button></div>`;
    $('#retry').addEventListener('click', () => { room.resetCharts(); hold.rod = [0, 0, 0]; fillCmd = 0; game.retry(); });
    $('#skip').addEventListener('click', () => { room.resetCharts(); hold.rod = [0, 0, 0]; fillCmd = 0; game.next(); });
  } else if (g.state === 'complete') {
    card.innerHTML = `<div class="step">${m.chapter} · shift complete · score ${g.score}</div><h2>${m.title}</h2><p class="prose">${m.debrief}</p>
      <div class="nav"><button class="primary" id="next">${g.index + 1 < MISSIONS.length ? `Next: ${MISSIONS[g.index + 1].title}` : 'Free play'}</button><button id="stay">Stay at the console</button></div>`;
    $('#next').addEventListener('click', () => { room.resetCharts(); hold.rod = [0, 0, 0]; fillCmd = 0; game.next(); });
    $('#stay').addEventListener('click', () => { g.state = 'free'; renderGame(g); });
  }
}
function renderLog(g) {
  const el = $('#logbody');
  el.innerHTML = g.entries.slice(-60).map(e => `<div><span class="t">${formatClock(e.t)}</span><span class="p">${fmtP(e.P)}</span>${e.msg}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4200); }

// ---------------- main loop ----------------
let speed = 1, last = performance.now(), acc = 0, ackAlarms = false, hudTimer = 0;
$$('[data-speed]').find(b => +b.dataset.speed === 1)?.classList.add('on');
renderGame(game); renderControls();
// URL parameters for sharing and testing: ?view=console  ?shift=3 (start that shift)  ?free=1  ?warm=600 (pre-run seconds)  ?speed=4
{
  const q = new URLSearchParams(location.search);
  if (q.has('shift')) { game.start(Math.max(0, Math.min(MISSIONS.length - 1, +q.get('shift') - 1))); game.begin(); }
  else if (q.has('free')) { sim.resetHotStandby({ rodsIn: true, filled: true }); game.freePlay(); }
  if (q.has('warm')) { const secs = Math.min(3600, +q.get('warm') || 0); for (let i = 0; i < secs / DT; i++) { sim.step(); if (i % 100 === 0) room.update(sim.readings(), 1, sim.t, {}); } }
  if (q.has('speed')) { speed = +q.get('speed'); $$('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === speed)); }
  if (q.has('view')) room.focus(q.get('view'), true);
}
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  const simDt = real * speed;
  if (speed > 0) {
    applyHolds(simDt);
    acc += simDt;
    const steps = Math.min(Math.floor(acc / DT), 2500); acc -= steps * DT;
    for (let i = 0; i < steps; i++) sim.step();
    game.update(simDt);
  }
  const r = sim.readings();
  room.update(r, simDt, sim.t, { ack: ackAlarms, fillCmd, toutSetF: sim.g.toutSetF, fluxSet: sim.g.fluxSet });
  ackAlarms = false;
  hudTimer += real;
  if (hudTimer > 0.1) { hudTimer = 0; renderReadouts(r); renderControls(); if (game.state === 'running') { const el = $('.nav .muted'); if (el) el.textContent = `Shift time ${formatClock(game.t)}`; } }
}
requestAnimationFrame(frame);
window.msre = { sim, game, press, release }; // for the browser console and for tests
