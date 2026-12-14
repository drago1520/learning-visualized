// Validation of sim.js.
//  1. Code-to-code: against the Simulink output of Singh et al. 2018 (the validated MSRE model this file ports).
//  2. Informational: against the ORNL-TM-2997 measured step responses (U-233 fuel, 1/5/8 MW).
// Run: node msre-in-real-life/validate.mjs
import { MSRE, DT } from './sim.js';
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);

const csv = f => fs.readFileSync(path.join(here, 'data', f), 'utf8').trim().split('\n')
  .filter(l => !l.startsWith('#')).map(l => l.split(',').map(Number)).sort((a, b) => a[0] - b[0]);
function interp(tab, t) {
  if (t <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (tab[i][0] >= t) { const [t0, v0] = tab[i - 1], [t1, v1] = tab[i]; return v0 + (v1 - v0) * (t - t0) / (t1 - t0 || 1); }
  return tab[tab.length - 1][1];
}
const pad = (v, w = 7) => v.toFixed(3).padStart(w);

const cases = [[8, 2.48e-4], [5, 1.96e-4], [1, 1.39e-4]];
let ok = true;
for (const [P, ins] of cases) {
  const m = new MSRE('U233');
  m.p.P = P;
  m.p.hA_r *= P / 8;            // the reference parameter file derives the radiator coefficient from the nominal power
  m.resetToDesignPoint();
  m.safetyOn = false; m.g.heaters = false;
  m.advance(2500);              // same settling period as the reference run (its ICs are not an exact steady state)
  const P0 = m.readings().powerMW;
  const sim = csv(`simulink_msre_${P}MW_U233_insertion.csv`);
  const ornl = csv(`ORNL_msre_${P}MW_U233_insertion.csv`);
  const t0 = m.t, rate = 29e-5;
  let seS = 0, seO = 0, cnt = 0, peak = -1, tpeak = 0;
  const rows = [];
  while (m.t - t0 < 100) {
    const tt = m.t - t0;
    m.g.rhoExt = Math.min(ins, rate * tt);
    m.step();
    if (Math.round(tt / DT) % 25 === 0) {
      const dP = m.readings().powerMW - P0;
      const rs = interp(sim, tt), ro = interp(ornl, tt);
      rows.push([tt, dP, rs, ro]);
      seS += (dP - rs) ** 2; seO += (dP - ro) ** 2; cnt++;
      if (dP > peak) { peak = dP; tpeak = tt; }
    }
  }
  const rmsS = Math.sqrt(seS / cnt), rmsO = Math.sqrt(seO / cnt);
  const simPeak = sim.reduce((a, r) => r[1] > a[1] ? r : a, [0, -9]);
  const pass = rmsS < 0.05 * Math.max(1, simPeak[1]) + 0.01 && Math.abs(peak - simPeak[1]) < 0.05; // ≤5% of peak RMS, peak within 50 kW
  ok &&= pass;
  console.log(`\n== ${P} MW nominal, insertion +${(ins * 1e5).toFixed(1)} pcm ==  settled power ${P0.toFixed(3)} MW`);
  console.log(`peak ΔP: this port ${pad(peak)} MW @ ${tpeak.toFixed(1)} s | Simulink ${pad(simPeak[1])} MW @ ${simPeak[0].toFixed(1)} s`);
  console.log(`RMS vs Simulink ${rmsS.toFixed(4)} MW -> ${pass ? 'PASS' : 'FAIL'}     (RMS vs ORNL measured trace ${rmsO.toFixed(3)} MW, informational)`);
  console.log('   t(s)    port Simulink    ORNL');
  for (const r of rows.filter((_, i) => i % 40 === 0)) console.log(r.map(v => pad(v)).join(' '));
}

// --- game-layer smoke test: hot standby -> pull rods -> critical -> power -> pump trip -> scram ---
{
  const m = new MSRE('U235');
  m.resetHotStandby();
  const r0 = m.readings();
  console.log(`\n== game smoke test ==  standby P=${r0.powerMW.toExponential(2)} MW, Tout=${r0.Tout_F.toFixed(0)}°F, rho=${(m.g.rho * 1e5).toFixed(0)} pcm`);
  m.g.rodCmd = [0, 1, 1]; m.advance(130); m.g.rodCmd = [0, 0, 0];
  console.log(`shims out: rods=${m.g.rods.map(x => x.toFixed(0))} rho=${(m.g.rho * 1e5).toFixed(0)} pcm P=${m.readings().powerMW.toExponential(2)}`);
  let crit = null;
  for (let i = 0; i < 400 && !crit; i++) {
    m.g.rodCmd = [1, 0, 0]; m.advance(2); m.g.rodCmd = [0, 0, 0]; m.advance(10);
    if (m.g.rhoNet > 0) crit = { rod: m.g.rods[0], P: m.readings().powerMW };
    if (m.g.scrammed) { console.log('UNEXPECTED SCRAM', m.g.trips); ok = false; break; }
  }
  console.log(`critical at rod1 ${crit?.rod.toFixed(1)} in inserted, P=${crit?.P.toExponential(2)} MW, period ${m.g.period.toFixed(0)} s`);
  m.advance(200);
  const r1 = m.readings();
  console.log(`+200 s: P=${r1.powerMW.toExponential(2)} MW period=${r1.period.toFixed(0)} s Tout=${r1.Tout_F.toFixed(0)}°F`);
  m.g.blowers = [true, false]; m.g.doorCmd = 1; m.g.servo = true; m.g.servoMode = 'flux'; m.g.fluxSet = 1;
  m.advance(400); m.g.doorCmd = 0;
  const r2 = m.readings();
  console.log(`servo to 1 MW: P=${r2.powerMW.toFixed(3)} MW Tout=${r2.Tout_F.toFixed(0)}°F Tin=${r2.Tin_F.toFixed(0)}°F Trad=${r2.Trad_F.toFixed(0)}°F load=${r2.load.toFixed(2)} alarms=${r2.alarms}`);
  if (Math.abs(r2.powerMW - 1) > 0.15) ok = false;
  // load-following: servo off, more air -> power must rise by itself via temperature feedback
  m.g.servo = false; m.g.blowers = [true, true]; m.g.doorCmd = 1; m.advance(300); m.g.doorCmd = 0; m.advance(300);
  const r2b = m.readings();
  console.log(`hands-off load increase: P=${r2b.powerMW.toFixed(3)} MW Tout=${r2b.Tout_F.toFixed(0)}°F Tin=${r2b.Tin_F.toFixed(0)}°F load=${r2b.load.toFixed(2)} rods=${r2b.rods.map(x => x.toFixed(0))}`);
  if (r2b.powerMW < 1.5) ok = false;
  m.g.fuelPump = false; m.advance(10);
  const r3 = m.readings();
  console.log(`pump trip: scrammed=${r3.scrammed} trips=${JSON.stringify(r3.trips.map(t => t.why))} rods=${r3.rods.map(x => x.toFixed(0))} P=${r3.powerMW.toExponential(2)}`);
  if (!r3.scrammed) ok = false;
  // drain
  m.resetScram(); m.g.freezeValve = 'thawing'; m.advance(25); m.g.fillCmd = -1; m.advance(60);
  const r4 = m.readings();
  console.log(`drain: fill=${r4.fill.toFixed(2)} valve=${r4.freezeValve} P=${r4.powerMW.toExponential(2)} Tout=${r4.Tout_F.toFixed(0)}°F`);
  for (const v of Object.values(r4)) if (typeof v === 'number' && Number.isNaN(v)) { console.log('NaN in readings'); ok = false; }
}
console.log(ok ? '\nALL CHECKS PASSED' : '\nSOME CHECKS FAILED');
process.exit(ok ? 0 : 1);
