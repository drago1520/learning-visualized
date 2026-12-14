/*
 * "Eight shifts at the MSRE" — a playable story built on real MSRE events (ORNL, 1965–1969).
 * The characters' lines are invented; the dates, numbers, procedures and incidents are from the
 * ORNL reports and interviews listed in README.md.
 */
import { C, F } from './sim.js';

const fmtP = mw => mw >= 1 ? `${mw.toFixed(2)} MW` : mw >= 1e-3 ? `${(mw * 1e3).toFixed(1)} kW` : `${(mw * 1e6).toFixed(mw * 1e6 >= 10 ? 0 : 1)} W`;
export { fmtP };

// helper: objective satisfied continuously for `hold` seconds of mission time
const held = (fn, hold) => {
  let since = null;
  return (r, g, m) => { if (fn(r, g, m)) { if (since === null) since = m.t; return m.t - since >= hold; } since = null; return false; };
};

export const MISSIONS = [
  {
    id: 'fill', title: 'Fill the loop', date: 'Late May 1965 · Building 7503, main control room', chapter: 'Shift 1',
    briefing: [
      'You are the new operator on the evening shift. The fuel salt — lithium, beryllium, zirconium and uranium fluorides, 11,260 pounds of it — sits molten in Fuel Drain Tank 1 at 1200°F, kept liquid by electric heaters. The fuel loop above it is empty.',
      'Between the tank and the loop there is no valve in the ordinary sense: there is a flattened pipe with a cooling-air jacket, holding a plug of frozen salt. Thaw the plug (freeze valve FV-103) and the tank can be pressurised with helium to push salt up into the loop.',
      'Shift supervisor, from behind you: "Heaters are all at temperature. Thaw 103, fill the loop, then get the fuel pump turning. Coolant pump is already running — check it."',
    ],
    setup(sim) { sim.setFuel('U235', false); sim.resetHotStandby({ rodsIn: true, filled: false }); sim.g.coolPump = true; sim.g.coolFlow = 1; },
    objectives: [
      { text: 'Thaw freeze valve FV-103 (takes about 20 s here; hours in reality)', check: r => r.freezeValve === 'open' || r.freezeValve === 'thawing' },
      { text: 'Freeze valve open — start filling the fuel loop', check: r => r.freezeValve === 'open' && r.fill > 0.02 },
      { text: 'Loop full (fill 100%)', check: r => r.fill >= 0.999 },
      { text: 'Start the fuel pump and wait for full flow (1180 rpm)', check: r => r.fuelFlow > 0.98 },
      { text: 'Confirm coolant pump at full flow', check: r => r.coolFlow > 0.98 && r.fuelFlow > 0.98 },
    ],
    fails: [{ text: 'Salt froze in the loop — heaters off with no power', check: r => r.alarms.includes('FUEL SALT FREEZING') }],
    hint: 'Use the SALT group on the console: THAW FV-103, then FILL. The fuel pump cannot start until the loop is full. Nothing here is time-critical; you can run at 4× or 16×.',
    debrief: 'The loop is full and both pumps are circulating. On the real plant a fill took hours and the freeze valve was then re-frozen so the loop could not drain by itself. Rods are all the way in. Tomorrow: criticality.',
  },
  {
    id: 'critical', title: 'June 1, 1965 — Approach to critical', date: 'June 1, 1965 · the room is full of people', chapter: 'Shift 2',
    briefing: [
      'Capsules of enriched uranium have been added through the sampler-enricher for days. Tonight the physicists think there is enough. The three rods are fully inserted — together they hold the core about 6.7% Δk/k subcritical.',
      'The procedure: withdraw shim rods 2 and 3 all the way first, then bring rod 1 out in short jogs, waiting after each one. Watch the count-rate recorder: as you approach critical, each jog produces a bigger rise that takes longer to level off. When the count rate keeps climbing with the rod still, you are critical.',
      'The period meter is your friend. Keep the period longer than 30 seconds. A positive period shorter than 1 second trips the safety system and drops all three rods — and the whole room would see it.',
    ],
    setup(sim) { sim.setFuel('U235', false); sim.resetHotStandby({ rodsIn: true, filled: true }); },
    objectives: [
      { text: 'Withdraw shim rods 2 and 3 to the upper limit', check: r => r.rods[1] < 0.5 && r.rods[2] < 0.5 },
      { text: 'Jog rod 1 out until the reactor is critical (reactivity ≥ 0)', check: (r, g) => g.rhoNet >= 0 && r.rods[1] < 0.5 && r.rods[2] < 0.5 },
      { text: 'Raise power to at least 10 W on a period longer than 30 s', check: r => r.powerMW >= 1e-5 && (r.period > 30 || r.period < 0) },
      { text: 'Level off between 10 W and 1 kW and hold it for 60 s (period longer than 200 s)', check: held(r => r.powerMW >= 1e-5 && r.powerMW <= 1e-3 && (Math.abs(r.period) > 200), 60) },
    ],
    fails: [{ text: 'Safety-system scram in front of everybody', check: r => r.scrammed }],
    hint: 'Hold OUT on a rod to withdraw it at 0.5 in/s (0.04% Δk/k per second — fast!). Tap it for one or two seconds, release, and watch the period meter settle. The critical position of rod 1 is near 30 inches withdrawn. The reactivity readout is net of the ~220 pcm the circulating fuel loses to the external loop; zero means critical. To level off, jog rod 1 back IN a little until the period meter reads ∞.',
    debrief: 'At 6:00 pm on June 1, 1965 the MSRE went critical for the first time. Power was a few watts — just enough to count. Zero-power physics experiments ran all summer: rod calibrations, the temperature coefficient, the reactivity lost to circulation.',
  },
  {
    id: 'megawatt', title: 'First megawatt', date: 'January 1966 · after the off-gas line was unplugged', chapter: 'Shift 3',
    briefing: [
      'Winter. The approach to power was delayed for months by oil vapour polymerising in the off-gas filters. Now the system is clean and the plan is one megawatt.',
      'Power in the MSRE is set by the load, not by the rods. Heat leaves through the radiator: coolant salt flows through tubes while blowers push air over them, and two big doors slide up to expose the tubes. Mode OPERATE-START covers 0 to 1 MW: blower 1 on, doors rising to the lower intermediate limit.',
      'Supervisor: "Flux servo on rod 1, set point one megawatt. Start blower 1, raise the doors. Watch the outlet temperature — I want it under 1250°F — and read the linear channel on the RR-8100."',
    ],
    setup(sim) {
      sim.setFuel('U235', false); sim.resetHotStandby({ rodsIn: false, filled: true });
      sim.g.rods = [27, 0, 0]; sim.s.n = 1e-5 / sim.p.P; sim.lnN = Math.log(sim.s.n);
      for (let i = 0; i < 6; i++) sim.s.C[i] = sim.p.beta[i] / sim.p.Lam * sim.s.n / (sim.p.lam[i] + (1 - Math.exp(-sim.p.lam[i] * sim.p.tau_l)) / sim.p.tau_c);
      sim.h.C.forEach((h, i) => h.fill(sim.s.C[i]));
      sim.calibrateCritical();
    },
    objectives: [
      { text: 'Start main blower 1', check: r => r.blowers[0] },
      { text: 'Raise the radiator doors (load above 15%)', check: r => r.load > 0.15 },
      { text: 'Reach 1 MW (rods by hand, or flux servo with set point 1 MW)', check: r => r.powerMW >= 0.95 },
      { text: 'Hold 0.9–1.1 MW for 90 s with outlet temperature under 1250°F', check: held(r => r.powerMW >= 0.9 && r.powerMW <= 1.1 && r.Tout_F < 1250, 90) },
    ],
    fails: [{ text: 'Scram', check: r => r.scrammed }, { text: 'Coolant salt froze in the radiator (too much air for too little power)', check: r => r.alarms.includes('RADIATOR FROZEN') }],
    hint: 'LOAD group: BLOWER 1, then hold DOORS RAISE. ROD group: SERVO ON with mode FLUX and the set point at 1 MW, or jog rod 1 yourself. If outlet temperature climbs, open the doors more: more load, cooler salt. If radiator salt temperature falls below 950°F, lower the doors.',
    debrief: 'The MSRE first reached 1 MW on January 24, 1966. The linear power recorder you watched, RR-8100, is the one in which Alvin Weinberg later wrote "6000 FULL-POWER HOURS!" on the chart paper.',
  },
  {
    id: 'fullpower', title: 'Full power', date: 'May 23, 1966', chapter: 'Shift 4',
    briefing: [
      'Mode OPERATE-RUN. Above 1 MW the servo switches from flux to outlet temperature: it holds the reactor outlet at the set point while you change the load. More air through the radiator means cooler salt returning to the core, the salt contracts, reactivity rises, power follows. The rods barely move.',
      'The load programme: doors fully up, then close the bypass damper so all the air goes through the radiator, then start blower 3. Full power is 8 MW by heat balance — the radiator was undersized, so the plant never reached its 10 MW design rating.',
      'Supervisor: "Take her up. Servo in temperature mode, 1225 on the outlet. I want 7.4 megawatts on the heat balance and I want to see the outlet stay flat."',
    ],
    setup(sim) {
      sim.setFuel('U235', false); sim.resetHotStandby({ rodsIn: false, filled: true });
      sim.g.rods = [27, 0, 0]; sim.g.blowers = [true, false]; sim.g.doors = 0.5; sim.g.damper = 0;
      sim.g.servo = true; sim.g.servoMode = 'flux'; sim.g.fluxSet = 1; sim.g.heaters = true;
      sim.s.n = 1 / sim.p.P; sim.lnN = Math.log(sim.s.n);
      for (let i = 0; i < 6; i++) sim.s.C[i] = sim.p.beta[i] / sim.p.Lam * sim.s.n / (sim.p.lam[i] + (1 - Math.exp(-sim.p.lam[i] * sim.p.tau_l)) / sim.p.tau_c);
      sim.h.C.forEach((h, i) => h.fill(sim.s.C[i]));
      sim.calibrateCritical();
    },
    objectives: [
      { text: 'Servo to OUTLET TEMPERATURE mode, set point 1225°F', check: r => r.servo && r.servoMode === 'temp' },
      { text: 'Doors fully up', check: r => r.doors > 0.98 },
      { text: 'Bypass damper closed, blower 3 running', check: r => r.damper > 0.95 && r.blowers[1] },
      { text: 'Heat balance ≥ 7.4 MW', check: r => r.heatBalanceMW >= 7.4 },
      { text: 'Hold ≥ 7.4 MW for 120 s with outlet between 1200 and 1250°F', check: held(r => r.heatBalanceMW >= 7.4 && r.Tout_F > 1200 && r.Tout_F < 1250, 120) },
    ],
    fails: [{ text: 'Scram', check: r => r.scrammed }, { text: 'Radiator froze', check: r => r.alarms.includes('RADIATOR FROZEN') }],
    hint: 'Change the load slowly and watch the temperature recorder on panel 10. The servo moves rod 1 at most 0.5 in/s, so a sudden load jump can drag the outlet temperature down before it catches up. The electric heaters can be switched off at power.',
    debrief: 'May 23, 1966: full power. Then, after two months at high power, a blower failed and the reactor was down for three months. From the end of 1966 the MSRE was critical about 80% of the time for 15 months — unprecedented for an experimental reactor.',
  },
  {
    id: 'handsoff', title: 'Hands off', date: 'July 1966 · 8 MW, 03:10', chapter: 'Shift 5',
    briefing: [
      'Night shift. The reactor has been at full power for weeks. Your supervisor has a bet with the physicist on duty: "The salt runs this reactor, not the operator." Servo off. Rods locked.',
      '"When something happens tonight — and it will, I have seen the blower bearings — you keep your hands off those rod switches. Watch the outlet temperature and the power. The negative temperature coefficient will do the rest. Then you fix the load."',
      'Physics: fuel −8.7 × 10⁻⁵ Δk/k per °C, graphite −6.7 × 10⁻⁵. Lose the load and the salt returning to the core warms up, expands, pushes uranium out of the core, and power falls by itself until it matches the heat removed. No rods.',
    ],
    setup(sim) {
      sim.setFuel('U235', false); sim.resetHotStandby({ rodsIn: false, filled: true });
      sim.g.rods = [27, 0, 0]; sim.g.blowers = [true, true]; sim.g.doors = 1; sim.g.damper = 1; sim.g.heaters = false; sim.g.servo = false;
      sim.s.n = 1; sim.lnN = 0;
      const p = sim.p, s = sim.s;
      s.Tcg = p.T0_g1; s.Tcf1 = p.T0_f1; s.Tcf2 = p.T0_f2;
      for (let i = 0; i < 4; i++) { s.Thf[i] = p.T0_f2 + (i + 1) * (p.Tf_in - p.T0_f2) / 4; s.Thc[i] = p.Ts_in + (i + 1) * (p.T0_s4 - p.Ts_in) / 4; }
      s.Trp = p.Ts_in; s.Tair = 110;
      sim.h.Tcf2.fill(s.Tcf2); sim.h.Thf4.fill(s.Thf[3]); sim.h.Thc4.fill(s.Thc[3]); sim.h.Trp.fill(s.Trp);
      for (let i = 0; i < 6; i++) s.C[i] = p.beta[i] / p.Lam / (p.lam[i] + (1 - Math.exp(-p.lam[i] * p.tau_l)) / p.tau_c);
      sim.h.C.forEach((h, i) => h.fill(s.C[i]));
      sim.calibrateCritical();
      sim.safetyOn = true;
    },
    events: [
      { at: 40, note: 'MAIN BLOWER 3 — motor overload trip. Cast aluminium hub on the door frame cracked.', fn: sim => { sim.g.blowers[1] = false; } },
      { at: 260, note: 'Maintenance: "Blower 3 hub replaced. You can restart it."', fn: () => {} },
    ],
    objectives: [
      { text: 'Wait at 8 MW — something is about to happen (do not touch the rods)', check: (r, g, m) => m.t > 45 },
      { text: 'Blower 3 has tripped. Keep your hands off the rods and watch power follow the load down', check: (r, g, m) => m.t > 120 && r.powerMW < 6.5 },
      { text: 'Power has settled on its own. When maintenance clears it, restart blower 3', check: (r, g, m) => m.t > 260 && r.blowers[1] },
      { text: 'Power back above 7.4 MW with outlet within 1190–1260°F — still without moving a rod', check: held(r => r.powerMW > 7.4 && r.Tout_F > 1190 && r.Tout_F < 1260, 60) },
    ],
    fails: [
      { text: 'You moved a rod. You lost the bet.', check: (r, g, m) => Math.abs(r.rods[0] - m.rods0[0]) > 0.3 || Math.abs(r.rods[1] - m.rods0[1]) > 0.3 || Math.abs(r.rods[2] - m.rods0[2]) > 0.3 || r.servo },
      { text: 'Scram', check: r => r.scrammed },
    ],
    hint: 'Do nothing with the rods. After the blower trips, the outlet temperature rises a little and power sags to about 5 MW within a minute or two. When the message says maintenance is done, press BLOWER 3 and watch the power return with the rods untouched.',
    debrief: 'This is the MSRE result that mattered most to the molten-salt people: the reactor was load-following at every power level, more stable the higher the power (ORNL-TM-2997). The real blower failure of July 1966 took three months to fix — the game only made you wait a few minutes.',
  },
  {
    id: 'pumptrip', title: 'Fuel pump trip', date: 'March 1967 · 5 MW', chapter: 'Shift 6',
    briefing: [
      'The fuel pump is the only thing moving the fuel. If it stops, two things happen at once. The delayed-neutron precursors that were being swept out of the core stay in it — a sudden reactivity gain of about 0.2% Δk/k. And the heat has nowhere to go.',
      'The safety system knows this: with the fuel pump off, any flux above 12 kW is a scram. A rod scram also drops the radiator doors (load scram) so the coolant salt does not freeze in the radiator.',
      'Supervisor: "If the pump trips, you let the safety system work, then you confirm the scram with the manual button. Keep the heaters on, get the doors down, and when the pump is back you can recover the reactor to low power. Do not drain unless you have to."',
    ],
    setup(sim) {
      sim.setFuel('U235', false); sim.resetHotStandby({ rodsIn: false, filled: true });
      sim.g.rods = [27, 0, 0]; sim.g.blowers = [true, false]; sim.g.doors = 1; sim.g.damper = 1; sim.g.heaters = true; sim.g.servo = true; sim.g.servoMode = 'temp'; sim.g.toutSetF = 1225;
      sim.s.n = 5 / sim.p.P; sim.lnN = Math.log(sim.s.n);
      for (let i = 0; i < 6; i++) sim.s.C[i] = sim.p.beta[i] / sim.p.Lam * sim.s.n / (sim.p.lam[i] + (1 - Math.exp(-sim.p.lam[i] * sim.p.tau_l)) / sim.p.tau_c);
      sim.h.C.forEach((h, i) => h.fill(sim.s.C[i]));
      sim.calibrateCritical();
    },
    events: [
      { at: 35, note: 'FUEL PUMP — motor breaker opened. Pump coasting down.', fn: sim => { sim.g.fuelPump = false; } },
      { at: 200, note: 'Electrical: "Breaker reset. Fuel pump available."', fn: () => {} },
    ],
    objectives: [
      { text: 'Steady at 5 MW — wait', check: (r, g, m) => m.t > 36 },
      { text: 'Fuel pump has tripped: a safety scram must follow (automatic, or press SCRAM yourself within 5 s)', check: (r, g, m) => r.scrammed && m.t < 60 },
      { text: 'Keep the salt molten: heaters ON, radiator doors down, blowers OFF', check: r => r.heaters && r.doors < 0.05 && !r.blowers[0] && !r.blowers[1] },
      { text: 'When the pump is available again, restart it and reach full flow', check: (r, g, m) => m.t > 200 && r.fuelFlow > 0.98 },
      { text: 'Reset the scram and recover to critical at 1 kW – 100 kW, period longer than 100 s', check: held(r => !r.scrammed && r.powerMW > 1e-3 && r.powerMW < 0.1 && Math.abs(r.period) > 100, 30) },
    ],
    fails: [
      { text: 'Salt froze somewhere in the loop', check: r => r.alarms.includes('RADIATOR FROZEN') || r.alarms.includes('FUEL SALT FREEZING') },
      { text: 'Second scram during recovery', check: (r, g, m) => r.trips.length > 1 },
    ],
    hint: 'After the scram: LOAD group — BLOWER 1 off, doors are already dropping (load scram). SALT group — heaters on. Wait for the pump message, press FUEL PUMP. Then RESET SCRAM and pull rods 2 and 3 fully out, then jog rod 1 out as in Shift 2. Note the reactivity readout jump when the flow stopped.',
    debrief: 'Pump coast-down tests were a standard MSRE experiment: the reactivity gain when circulation stopped was measured at 0.21% Δk/k with U-235 fuel. The pump and its bearings worked for 19,405 hours in all.',
  },
  {
    id: 'u233', title: 'U-233, with the Chairman watching', date: 'October 8, 1968 · 11:30', chapter: 'Shift 7',
    briefing: [
      'The U-235 was stripped out of the salt as UF₆ in the on-site fluorination plant. Uranium-233 — bred from thorium, never before used to fuel a reactor — has been loaded. Glenn Seaborg, chairman of the Atomic Energy Commission and co-discoverer of U-233, has come to Oak Ridge to take it critical himself.',
      'He is sitting in your chair. You stand behind him and tell him which switch to touch. The physics has changed: U-233 has a delayed-neutron fraction of 0.26% instead of 0.65%. The same inch of rod is worth two and a half times as much in dollars, so periods get short much faster.',
      'Press photographers are behind the glass. The supervisor whispers: "Nothing shorter than a 20-second period. Nothing."',
    ],
    setup(sim) { sim.setFuel('U233', false); sim.resetHotStandby({ rodsIn: true, filled: true }); },
    objectives: [
      { text: 'Shim rods 2 and 3 out', check: r => r.rods[1] < 0.5 && r.rods[2] < 0.5 },
      { text: 'Rod 1 out in small jogs until critical', check: (r, g) => g.rhoNet >= 0 },
      { text: 'Power above 10 W, every period longer than 20 s', check: r => r.powerMW >= 1e-5 },
      { text: 'Level between 10 W and 10 kW for 60 s so the photographers get their picture', check: held(r => r.powerMW >= 1e-5 && r.powerMW <= 1e-2 && Math.abs(r.period) > 150, 60) },
    ],
    fails: [{ text: 'Period shorter than 20 s with the Chairman at the console', check: r => r.period > 0 && r.period < 20 && r.powerMW > 1e-7 }, { text: 'Scram', check: r => r.scrammed }],
    hint: 'Tap OUT on rod 1 for half a second at a time. Watch the period meter after every tap; wait until it drifts back toward ∞ before the next. With U-233, critical comes a little later in rod travel because the excess reactivity is set the same way — but every tap does more.',
    debrief: 'On October 8, 1968 the MSRE became the first reactor to operate on U-233. Seaborg was at the controls. Operation on U-233 continued to December 1969 — 3,910 critical hours, and later plutonium was added to the salt as well.',
  },
  {
    id: 'lastshift', title: 'Last shift', date: 'December 12, 1969', chapter: 'Shift 8',
    briefing: [
      'Washington has pulled the money toward fast breeders. The order is to shut the MSRE down for good by the end of the year. Alvin Weinberg argued and lost.',
      'The last run ends on your shift. Bring the load down, drive the rods in, stop the fuel pump once the power is below 12 kW, thaw FV-103 and drain the fuel to the drain tanks. The heaters stay on: the salt will be kept molten for a year of standby, and then frozen in the tanks.',
      'Supervisor, quietly: "Do it by the book. Log every step. Then we send everybody home for Christmas."',
    ],
    setup(sim) {
      sim.setFuel('U233', false); sim.resetHotStandby({ rodsIn: false, filled: true });
      sim.g.rods = [27, 0, 0]; sim.g.blowers = [true, true]; sim.g.doors = 1; sim.g.damper = 1; sim.g.heaters = false; sim.g.servo = true; sim.g.servoMode = 'temp'; sim.g.toutSetF = 1225;
      sim.s.n = 1; sim.lnN = 0;
      const p = sim.p, s = sim.s;
      s.Tcg = p.T0_g1; s.Tcf1 = p.T0_f1; s.Tcf2 = p.T0_f2;
      for (let i = 0; i < 4; i++) { s.Thf[i] = p.T0_f2 + (i + 1) * (p.Tf_in - p.T0_f2) / 4; s.Thc[i] = p.Ts_in + (i + 1) * (p.T0_s4 - p.Ts_in) / 4; }
      s.Trp = p.Ts_in; s.Tair = 110;
      sim.h.Tcf2.fill(s.Tcf2); sim.h.Thf4.fill(s.Thf[3]); sim.h.Thc4.fill(s.Thc[3]); sim.h.Trp.fill(s.Trp);
      for (let i = 0; i < 6; i++) s.C[i] = p.beta[i] / p.Lam / (p.lam[i] + (1 - Math.exp(-p.lam[i] * p.tau_l)) / p.tau_c);
      sim.h.C.forEach((h, i) => h.fill(s.C[i]));
      sim.calibrateCritical();
    },
    objectives: [
      { text: 'Reduce load: blowers off, doors down (no scram, please)', check: r => !r.blowers[0] && !r.blowers[1] && r.doors < 0.05 },
      { text: 'Heaters on, servo off, all three rods fully inserted', check: r => r.heaters && !r.servo && r.rods.every(x => x > 59.5) },
      { text: 'Power below 12 kW, then stop the fuel pump', check: r => r.powerMW < 0.012 && r.fuelFlow < 0.1 },
      { text: 'Thaw FV-103 and drain the fuel salt to the drain tank', check: r => r.fill <= 0.001 },
    ],
    fails: [{ text: 'Scram on the last shift — not by the book', check: r => r.scrammed }, { text: 'Salt froze in the loop', check: r => r.alarms.includes('RADIATOR FROZEN') || r.alarms.includes('FUEL SALT FREEZING') }],
    hint: 'Take the load off before the rods go in, otherwise the cooling salt adds reactivity while you insert. Insert rods with IN (hold). The fuel pump may only be stopped below 12 kW, or the safety system will scram. Then SALT: THAW FV-103, DRAIN.',
    debrief: 'December 12, 1969: final shutdown after 13,172 equivalent full-power hours. The salt stayed in the drain tanks. In 1994 the MSRE was named a Nuclear Historic Landmark; the uranium was finally removed from the salt in 2008. You have run every shift in the book. Free play is open — any fuel, any transient.',
  },
];

export class Game {
  constructor(sim, ui) {
    this.sim = sim; this.ui = ui;
    this.index = -1; this.mission = null; this.state = 'idle';
    this.t = 0; this.objective = 0; this.score = 0; this.totalScore = 0; this.entries = [];
    this.firedEvents = new Set(); this.rods0 = [0, 0, 0]; this.failReason = null;
    this.completed = new Set(JSON.parse(localStorage.getItem('msre-completed') || '[]'));
  }
  start(i) {
    const m = MISSIONS[i]; if (!m) return;
    this.index = i; this.mission = m; this.state = 'briefing'; this.t = 0; this.objective = 0; this.firedEvents.clear(); this.failReason = null; this.score = 0;
    m.setup(this.sim);
    this.rods0 = this.sim.g.rods.slice();
    this.lastTripCount = 0;
    this.entries = [];
    this.log(`${m.chapter}: ${m.title}. Shift begins. Fuel: ${this.sim.p.name}.`);
    this.ui.render(this);
  }
  begin() { if (this.state === 'briefing') { this.state = 'running'; this.ui.render(this); } }
  freePlay() {
    this.index = -1; this.mission = null; this.state = 'free'; this.t = 0; this.entries = [];
    this.log('Free play. The plant is yours.');
    this.ui.render(this);
  }
  retry() { this.start(this.index); }
  next() { if (this.index + 1 < MISSIONS.length) this.start(this.index + 1); else this.freePlay(); }
  log(msg) {
    const r = this.sim.readings();
    this.entries.push({ t: this.sim.t, msg, P: r.powerMW });
    if (this.entries.length > 200) this.entries.shift();
    this.ui.logChanged?.(this);
  }
  update(dt) {
    const m = this.mission, sim = this.sim;
    const r = sim.readings();
    if (r.trips.length > (this.lastTripCount || 0)) { this.log(`SAFETY SCRAM — ${r.trips[r.trips.length - 1].why}`); this.lastTripCount = r.trips.length; }
    if (this.state !== 'running' || !m) return;
    this.t += dt;
    for (const [k, ev] of (m.events || []).entries()) {
      if (!this.firedEvents.has(k) && this.t >= ev.at) { this.firedEvents.add(k); ev.fn(sim, this); this.log(ev.note); this.ui.toast?.(ev.note); }
    }
    for (const f of m.fails) {
      if (f.check(r, sim.g, this)) { this.state = 'failed'; this.failReason = f.text; this.log(`SHIFT FAILED — ${f.text}`); this.ui.render(this); return; }
    }
    const o = m.objectives[this.objective];
    if (o && o.check(r, sim.g, this)) {
      this.objective++; this.score += 100;
      this.log(`✓ ${o.text}`);
      if (this.objective >= m.objectives.length) {
        const bonus = Math.max(0, 100 - [...sim.g.alarms].length * 10);
        this.score += bonus; this.totalScore += this.score;
        this.completed.add(m.id); localStorage.setItem('msre-completed', JSON.stringify([...this.completed]));
        this.state = 'complete';
        this.log(`SHIFT COMPLETE — score ${this.score}`);
      }
      this.ui.render(this);
    }
  }
}
