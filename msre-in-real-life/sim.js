/*
 * MSRE plant model — a JavaScript port of the validated MSRE dynamics model.
 *
 * Lineage:
 *   ORNL-TM-1070 / Ball & Kerlin 1965 (original lumped-parameter dynamics)
 *   -> Singh, Wheeler, Upadhyaya et al. 2018, "Nonlinear dynamic model of
 *      Molten-Salt Reactor Experiment – Validation and operational analysis",
 *      Annals of Nuclear Energy 113 (Simulink; validated against ORNL-TM-2997 data)
 *   -> msrDynamics (Luke Labrie-Cleary, MIT, github.com/openmsr/msrDynamics),
 *      examples/msre/parameters_U235.py / parameters_U233.py (every coefficient
 *      is cited there to the ORNL report page it came from)
 *   -> this file (same nodes, same equations, same coefficients, fixed-step RK4
 *      with ring-buffer history for the pure transport delays).
 *
 * The validated part (point kinetics with circulating-fuel precursor loss, 2 fuel
 * lumps + 1 graphite lump core, 4+2+4 lump shell-and-tube heat exchanger,
 * salt-to-air radiator, four transport delays) is kept as published.
 *
 * Game-layer additions, clearly separated below, are NOT part of the validated
 * model: control rods (ORNL-TM-728 §5.3.5.3 worths and speeds), pump coastdown,
 * radiator doors / blowers as a load multiplier, electric heaters, fill/drain,
 * a neutron source, and the safety-system trip points (ORNL-TM-733 rev.3).
 *
 * Units: s, MW, °C, kg. Reactivity is absolute Δk/k (0.001 = 100 pcm).
 */

export const FUELS = {
  U235: { // ORNL-TM-1070 p.15, ORNL-TM-1647 p.3
    name: 'U-235 (1965-68)',
    Lam: 2.400e-4,
    lam: [1.240e-2, 3.05e-2, 1.11e-1, 3.01e-1, 1.140, 3.014],
    beta: [0.000223, 0.001457, 0.001307, 0.002628, 0.000766, 0.00023],
    a_f: -8.71e-5, // fuel-salt temperature coefficient, Δk/k per °C
    a_g: -6.66e-5, // graphite temperature coefficient, Δk/k per °C
  },
  U233: {
    name: 'U-233 (1968-69)',
    Lam: 4.0e-4,
    lam: [1.260e-2, 3.370e-2, 1.390e-1, 3.250e-1, 1.130, 2.500],
    beta: [0.00023, 0.00079, 0.00067, 0.00073, 0.00013, 0.00009],
    a_f: -11.034e-5,
    a_g: -5.814e-5,
  },
};

export const DT = 0.01;            // s, same mesh as the reference model
const IN_M3 = 1.63871e-5;          // cubic inch -> m^3
export const F = c => c * 9 / 5 + 32;
export const C = f => (f - 32) * 5 / 9;

export function buildParams(fuelKey = 'U235') {
  const fuel = FUELS[fuelKey];
  const p = { fuelKey, ...fuel };
  p.beta_t = fuel.beta.reduce((a, b) => a + b, 0);

  // ---- neutronics / flow (ORNL-TM-0728) ----
  p.P = 8;                 // MW nominal
  p.tau_l = 16.73;         // s, fuel transit time outside the core
  p.tau_c = 8.46;          // s, fuel transit time in the core
  p.W_f = 162.3879934566580; // kg/s fuel salt
  p.W_s = 100.5793369810108; // kg/s coolant salt
  p.rho_f = 2146.47;       // kg/m^3
  p.rho_s = 1922;          // kg/m^3
  p.scp_f = 1.9665e-3;     // MJ/kg-°C
  p.scp_s = 2.39e-3;

  // ---- core ----
  p.m_f = p.W_f * p.tau_c;
  p.mn_f = p.m_f / 2;
  p.mcp_f = p.mn_f * p.scp_f;
  p.m_g = 1.95386 * 1860;
  p.scp_g = 1.773e-3;
  p.mcp_g = p.m_g * p.scp_g;
  p.hA_fg = 0.02 * 9 / 5;  // MW/°C
  p.k_g = 0.07; p.k_f = 0.93; p.k_f1 = 0.465; p.k_f2 = 0.465; p.k_1 = 0.5;

  // ---- primary heat exchanger ----
  const d_he = 16, h_he = 72, od = 0.5, id = od - 2 * 0.042, n_tube = 159, a_tube = 254 * 144;
  const l_tube = a_tube / n_tube / (Math.PI * od);
  const v_tube = n_tube * Math.PI * (od / 2) ** 2 * l_tube;
  const v_cool = n_tube * Math.PI * (id / 2) ** 2 * l_tube;
  const v_he = (d_he / 2) ** 2 * Math.PI * h_he;
  p.m_p = (v_he - v_tube) * IN_M3 * p.rho_f;  p.mn_p = p.m_p / 4;  p.mcp_pn = p.mn_p * p.scp_f;
  p.m_tn = (v_tube - v_cool) * IN_M3 * 8774.5 / 2; p.mcp_tn = p.m_tn * 5.778e-4;
  p.m_s = v_cool * IN_M3 * p.rho_s; p.mn_s = p.m_s / 4; p.mcp_sn = p.mn_s * p.scp_s;
  p.hA_pn = 0.648 / 4; p.hA_sn = 0.306 / 4;

  // ---- radiator ----
  const od_r = 0.01905, id_r = od_r - 2 * 0.0018288, n_rt = 120, l_rt = 9.144;
  p.m_rp = Math.PI * (id_r / 2) ** 2 * l_rt * n_rt * p.rho_s; p.mcp_rpn = p.m_rp * p.scp_s;
  const sp = 0.0381;
  const v_rs = (10 * od_r + 9 * sp) * (12 * od_r + 11 * sp) * l_rt;
  p.rho_air = 1.1237; p.m_rs = v_rs * p.rho_air; p.scp_rs = 1.0085e-3; p.mcp_rsn = p.m_rs * p.scp_rs;
  p.W_rs = 94.389 * p.rho_air;            // kg/s air at full load
  p.A_rad = 65.03;

  // ---- design-point temperatures (ORNL-TM-1647 p.2) ----
  p.Tf_in = 632.22; p.T0_f2 = 657.27; p.T0_f1 = (p.Tf_in + p.T0_f2) / 2;
  p.T0_g1 = p.T0_f1 + p.k_g * p.P / p.hA_fg;
  p.Ts_in = 546.11; p.T0_s4 = 579.39; p.Trs_in = 37.78; p.T0_rs = 148.9;
  p.h_r = p.P / p.A_rad / ((p.Ts_in + p.T0_s4) / 2 - (p.T0_rs + p.Trs_in) / 2);
  p.hA_r = p.h_r * p.A_rad;

  // ---- transport delays (TDAMSRE p.6) ----
  p.tau_hx_c = 8.67; p.tau_c_hx = 3.77; p.tau_hx_r = 4.71; p.tau_r_hx = 8.24;

  // reactivity lost to circulation at full flow (for reference / calibration)
  p.rho_0 = p.beta_t - fuel.beta.reduce((s, b, i) =>
    s + b / (1 + (1 - Math.exp(-fuel.lam[i] * p.tau_l)) / (fuel.lam[i] * p.tau_c)), 0);

  // ---------------- game layer constants (not from the validated model) -------------
  p.ROD_TRAVEL = 60;        // in  (ORNL-TM-729 §2.7: max travel 60 in.)
  p.ROD_SPEED = 0.5;        // in/s (ORNL-TM-728 §5.3.5.3)
  p.ROD_WORTH = 0.028;      // Δk/k, one rod fully in, others out (ORNL-TM-728)
  p.ROD_TOTAL = 0.067;      // Δk/k, all three in (ORNL-TM-728) -> shadowing factor
  p.SCRAM_TIME = 1.3;       // s, rods on seat (ORNL-TM-733 rev3 §2.7)
  p.RHO_EXCESS = 0.0165;    // Δk/k, clean, stationary salt, isothermal 1200°F, rods out (game constant)
  p.T_REF = 648.9;          // °C = 1200°F, feedback reference
  p.SOURCE = 2.2e-6;        // n-fraction/s neutron source (gives ~0.1 W shutdown level)
  p.HEATER_SET = 648.9;     // °C electric heaters hold the loop at 1200°F
  p.HEATER_K = 1 / 240;     // 1/s, heater coupling
  p.TRIP_FLUX_MW = 12;      // ORNL-TM-733 rev3 §2.11
  p.TRIP_FLUX_PUMP_OFF_MW = 0.012; // §2.12
  p.TRIP_PERIOD_S = 1.0;    // §2.13 (1 s positive period)
  p.TRIP_TOUT_C = C(1300);  // §2.14
  p.FUEL_MP_C = 434;        // fuel salt liquidus (813°F)
  p.COOL_MP_C = 459;        // FLiBe coolant liquidus
  return p;
}

// Integral rod worth, x = inches INSERTED (0 = fully withdrawn). S-shaped, ORNL-4233 Fig. style.
/** Linear-channel range switch: full scale 10 kW, 100 kW, 1 MW, 10 MW. */
export function linearRange(P) {
  const fs = [1e-2, 1e-1, 1, 10];
  let rangeIdx = fs.findIndex(f => P <= f * 0.95); if (rangeIdx < 0) rangeIdx = 3;
  return { rangeIdx, rangeFS: fs[rangeIdx], linearPct: Math.min(100, P / fs[rangeIdx] * 100), rangeLabel: ['10 kW', '100 kW', '1 MW', '10 MW'][rangeIdx] };
}

export function rodWorth(p, x) {
  const u = Math.min(1, Math.max(0, x / p.ROD_TRAVEL));
  return p.ROD_WORTH * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
}

class History {
  constructor(n, v0) { this.buf = new Float64Array(n).fill(v0); this.i = 0; this.n = n; }
  push(v) { this.buf[this.i] = v; this.i = (this.i + 1) % this.n; }
  at(stepsBack) { let j = this.i - 1 - stepsBack; j %= this.n; if (j < 0) j += this.n; return this.buf[j]; }
  fill(v) { this.buf.fill(v); }
}

export class MSRE {
  constructor(fuelKey = 'U235') {
    this.setFuel(fuelKey, false);
    this.t = 0;
    this.safetyOn = true;
    this.resetToDesignPoint(); // model's published 8 MW steady state
  }

  setFuel(fuelKey, reinit = true) {
    this.p = buildParams(fuelKey);
    if (reinit) this.resetToDesignPoint();
  }

  /** Published 8 MW steady state (validation starting point). */
  resetToDesignPoint() {
    const p = this.p;
    const s = this.s = {
      n: 1, C: new Float64Array(6), rho_fb: 0,
      Tcg: p.T0_g1, Tcf1: p.T0_f1, Tcf2: p.T0_f2,
      Thf: [0, 0, 0, 0], Tht: [0, 0], Thc: [0, 0, 0, 0],
      Trp: p.Ts_in, Tair: p.T0_rs,
    };
    for (let i = 0; i < 4; i++) {
      s.Thf[i] = p.T0_f2 + (i + 1) * (p.Tf_in - p.T0_f2) / 4;
      s.Thc[i] = p.Ts_in + (i + 1) * (p.T0_s4 - p.Ts_in) / 4;
    }
    s.Tht[0] = (s.Thf[0] * p.hA_pn + s.Thc[2] * p.hA_sn) / (p.hA_pn + p.hA_sn);
    s.Tht[1] = (s.Thf[2] * p.hA_pn + s.Thc[0] * p.hA_sn) / (p.hA_pn + p.hA_sn);
    for (let i = 0; i < 6; i++) {
      const l = p.lam[i];
      s.C[i] = p.beta[i] / p.Lam * (1 / (l - (Math.exp(-l * p.tau_l) - 1) / p.tau_c));
    }
    this.initHistory();
    // game-layer state
    this.g = {
      rods: [20, 0, 0],           // inches inserted
      rodCmd: [0, 0, 0],          // -1 insert, +1 withdraw, 0 hold
      scrammed: false, scramT: 0, scramX0: [0, 0, 0], loadScram: false,
      servo: false, servoMode: 'flux', servoRod: 0,
      fluxSet: 8, toutSetF: 1225,
      fuelPump: true, fuelFlow: 1, coolPump: true, coolFlow: 1,
      doors: 1, doorCmd: 0,       // 0 closed .. 1 open
      damper: 1,                  // bypass damper 0 open(bypass) .. 1 closed (all air through radiator)
      blowers: [true, true],
      heaters: true,
      fill: 1, fillCmd: 0,        // 1 = fuel loop full, 0 = in drain tanks
      freezeValve: 'frozen',      // 'frozen' | 'thawing' | 'open'
      drainTime: 0,
      rhoExt: 0,                  // test/perturbation reactivity
      rhoRods: 0, rho: 0, period: Infinity,
      trips: [], alarms: new Set(),
      counts: 0,
    };
    this.calibrateCritical();
    this.lnN = Math.log(this.s.n);
    this.periodFilt = 0;
  }

  initHistory() {
    const p = this.p, s = this.s;
    const N = Math.ceil(17 / DT) + 2;
    this.h = {
      Tcf2: new History(N, s.Tcf2), Thf4: new History(N, s.Thf[3]),
      Thc4: new History(N, s.Thc[3]), Trp: new History(N, s.Trp),
      C: Array.from({ length: 6 }, (_, i) => new History(N, s.C[i])),
    };
    this.steps = {
      c_hx: Math.round(p.tau_c_hx / DT), hx_c: Math.round(p.tau_hx_c / DT),
      hx_r: Math.round(p.tau_hx_r / DT), r_hx: Math.round(p.tau_r_hx / DT),
      l: Math.round(p.tau_l / DT),
    };
  }

  /** Choose RHO_EXCESS so the current state is exactly critical with the current rods. */
  calibrateCritical() {
    const p = this.p, s = this.s, g = this.g;
    const fb = this.feedback(s);
    const rods = this.rodReactivity(g.rods);
    // steady circulating state needs rho = rho_0 (precursor loss)
    p.RHO_EXCESS = p.rho_0 - fb - rods;
  }

  /** Zero-power, isothermal 1200°F, pumps running, rods in, salt in loop. Game start state. */
  resetHotStandby({ rodsIn = true, filled = true } = {}) {
    this.resetToDesignPoint();
    const p = this.p, s = this.s, g = this.g;
    p.RHO_EXCESS = buildParams(p.fuelKey).RHO_EXCESS;
    const T = p.HEATER_SET;
    s.n = 1e-8; s.Tcg = T; s.Tcf1 = T; s.Tcf2 = T; s.Trp = T; s.Tair = T;
    s.Thf.fill(T); s.Tht.fill(T); s.Thc.fill(T);
    for (let i = 0; i < 6; i++) s.C[i] = p.beta[i] / p.Lam * s.n / p.lam[i] * 0.3;
    this.h.Tcf2.fill(T); this.h.Thf4.fill(T); this.h.Thc4.fill(T); this.h.Trp.fill(T);
    this.h.C.forEach((h, i) => h.fill(s.C[i]));
    g.rods = rodsIn ? [60, 60, 60] : [0, 0, 0];
    g.doors = 0; g.damper = 0; g.blowers = [false, false]; g.heaters = true;
    g.fill = filled ? 1 : 0; g.freezeValve = 'frozen';
    g.fuelPump = filled; g.fuelFlow = filled ? 1 : 0; g.coolPump = true; g.coolFlow = 1;
    g.scrammed = false; g.servo = false; g.trips = []; g.alarms.clear();
    this.t = 0; this.lnN = Math.log(s.n); this.periodFilt = 0;
  }

  feedback(s) {
    const p = this.p;
    return p.a_f * ((s.Tcf1 + s.Tcf2) / 2 - p.T_REF) + p.a_g * (s.Tcg - p.T_REF);
  }

  rodReactivity(rods) {
    const p = this.p;
    const sum = rods.reduce((a, x) => a + rodWorth(p, x), 0);
    const shadow = 1 - (1 - p.ROD_TOTAL / (3 * p.ROD_WORTH)) * (sum / (3 * p.ROD_WORTH));
    return -sum * shadow;
  }

  /** Total load fraction seen by the radiator: doors x damper x blowers. */
  loadFraction() {
    const g = this.g;
    const nb = (g.blowers[0] ? 1 : 0) + (g.blowers[1] ? 1 : 0);
    const blow = nb === 0 ? 0 : nb === 1 ? 0.62 : 1;      // two 250 hp blowers, 1 MW reached with doors at lower limit
    const damper = 0.35 + 0.65 * g.damper;                 // bypass fully open still leaves ~35% through the radiator
    return Math.max(0, Math.min(1, g.doors)) * damper * blow;
  }

  /** RHS of the ODE system. y is a flat Float64Array view. */
  deriv(y, dy, load) {
    const p = this.p, g = this.g, st = this.steps, h = this.h;
    const [n, C1, C2, C3, C4, C5, C6, Tcg, Tcf1, Tcf2, Thf1, Thf2, Thf3, Thf4, Tht1, Tht2, Thc1, Thc2, Thc3, Thc4, Trp, Tair] = y;
    const Cs = [C1, C2, C3, C4, C5, C6];
    const ff = g.fuelFlow, cf = g.coolFlow;
    const filled = g.fill >= 0.999;

    // --- reactivity ---
    const fb = p.a_f * ((Tcf1 + Tcf2) / 2 - p.T_REF) + p.a_g * (Tcg - p.T_REF);
    const rods = this.rodReactivity(g.rods);
    let rho = p.RHO_EXCESS + rods + fb + g.rhoExt;
    if (!filled) rho = -0.5 * (1 - g.fill) + Math.min(rho, 0) - 0.05; // partially filled core: deeply subcritical
    g.rho = rho; g.rhoRods = rods; g.rho_fb = fb;
    // Net reactivity as an operator would read it: the circulating fuel carries precursors out of the
    // core, which costs rho_0 (~0.2% dk/k at full flow); the reactor is critical when rho == rho_0*flow.
    g.rhoCirc = -p.rho_0 * ff; g.rhoNet = rho + g.rhoCirc;

    // --- point kinetics with circulating precursors ---
    let prec = 0;
    for (let i = 0; i < 6; i++) prec += p.lam[i] * Cs[i];
    const src = p.SOURCE * (filled ? 1 : 0.02);
    const alpha = (rho - p.beta_t) / p.Lam;             // prompt-neutron rate constant, 1/s
    if (alpha > -150) {
      dy[0] = alpha * n + prec + src;
    } else {
      // Deeply subcritical (scram, drained core): the prompt-neutron equation is far too stiff for a
      // fixed 10 ms step, and its true relaxation time is a few ms. Use the quasi-static prompt
      // population n* = (Σλ_i C_i + S)·Λ/(β−ρ) and relax to it in 10 ms. Same physics, stable.
      const nqs = (prec + src) / (-alpha);
      dy[0] = (nqs - n) * 100;
    }
    for (let i = 0; i < 6; i++) {
      const l = p.lam[i];
      const out = ff * Cs[i] / p.tau_c;
      const inn = ff * h.C[i].at(st.l) * Math.exp(-l * p.tau_l) / p.tau_c;
      dy[1 + i] = p.beta[i] / p.Lam * n - l * Cs[i] - out + inn;
    }

    // --- core thermal ---
    const Pn = p.P * n;
    const Thf4_d = h.Thf4.at(st.hx_c);
    dy[7] = p.hA_fg * (Tcf1 - Tcg) / p.mcp_g + p.k_g * Pn / p.mcp_g;
    const convF = p.k_1 * p.hA_fg * (Tcg - Tcf1) / p.mcp_f;
    dy[8] = ff * p.W_f / p.mn_f * (Thf4_d - Tcf1) + convF + p.k_f1 * Pn / p.mcp_f;
    dy[9] = ff * p.W_f / p.mn_f * (Tcf1 - Tcf2) + convF + p.k_f2 * Pn / p.mcp_f;

    // --- heat exchanger (fuel side) ---
    const Tcf2_d = h.Tcf2.at(st.c_hx);
    const cP1 = p.hA_pn * (Tht1 - Thf1) / p.mcp_pn, cP3 = p.hA_pn * (Tht2 - Thf3) / p.mcp_pn;
    const af = ff * p.W_f / p.mn_p;
    dy[10] = af * (Tcf2_d - Thf1) + cP1;
    dy[11] = af * (Thf1 - Thf2) + cP1;
    dy[12] = af * (Thf2 - Thf3) + cP3;
    dy[13] = af * (Thf3 - Thf4) + cP3;
    // tubes
    dy[14] = (2 * p.hA_pn * (Thf1 - Tht1) + 2 * p.hA_sn * (Thc3 - Tht1)) / p.mcp_tn;
    dy[15] = (2 * p.hA_pn * (Thf3 - Tht2) + 2 * p.hA_sn * (Thc1 - Tht2)) / p.mcp_tn;
    // coolant side
    const Trp_d = h.Trp.at(st.r_hx);
    const cS1 = p.hA_sn * (Tht2 - Thc1) / p.mcp_sn, cS3 = p.hA_sn * (Tht1 - Thc3) / p.mcp_sn;
    const as = cf * p.W_s / p.mn_s;
    dy[16] = as * (Trp_d - Thc1) + cS1;
    dy[17] = as * (Thc1 - Thc2) + cS1;
    dy[18] = as * (Thc2 - Thc3) + cS3;
    dy[19] = as * (Thc3 - Thc4) + cS3;

    // --- radiator ---
    const Thc4_d = h.Thc4.at(st.hx_r);
    const hA_r = p.hA_r * Math.pow(Math.max(load, 0.001), 0.6);
    dy[20] = cf * p.W_s / p.m_rp * (Thc4_d - Trp) + hA_r * (Tair - Trp) / p.mcp_rpn;
    dy[21] = load * p.W_rs / p.m_rs * (p.Trs_in - Tair) + hA_r * (Trp - Tair) / p.mcp_rsn;

    // --- game layer: electric heaters on the external loop and radiator ---
    if (g.heaters) {
      const k = p.HEATER_K;
      for (let i = 10; i <= 13; i++) dy[i] += k * (p.HEATER_SET - y[i]);
      for (let i = 16; i <= 19; i++) dy[i] += k * (p.HEATER_SET - y[i]);
      dy[20] += k * (p.HEATER_SET - Trp);
      if (!filled) { dy[7] += k * (p.HEATER_SET - Tcg); dy[8] += k * (p.HEATER_SET - Tcf1); dy[9] += k * (p.HEATER_SET - Tcf2); }
    }
  }

  pack() {
    const s = this.s;
    return Float64Array.from([s.n, ...s.C, s.Tcg, s.Tcf1, s.Tcf2, ...s.Thf, ...s.Tht, ...s.Thc, s.Trp, s.Tair]);
  }
  unpack(y) {
    const s = this.s;
    s.n = Math.max(y[0], 1e-14);
    for (let i = 0; i < 6; i++) s.C[i] = y[1 + i];
    s.Tcg = y[7]; s.Tcf1 = y[8]; s.Tcf2 = y[9];
    for (let i = 0; i < 4; i++) s.Thf[i] = y[10 + i];
    s.Tht[0] = y[14]; s.Tht[1] = y[15];
    for (let i = 0; i < 4; i++) s.Thc[i] = y[16 + i];
    s.Trp = y[20]; s.Tair = y[21];
  }

  /** Advance the plant by `seconds` of simulated time. */
  advance(seconds) {
    const steps = Math.max(1, Math.round(seconds / DT));
    for (let i = 0; i < steps; i++) this.step();
  }

  step() {
    const p = this.p, g = this.g, s = this.s, dt = DT;
    this.actuators(dt);
    const load = this.loadFraction();
    if (!this._rk) this._rk = { k1: new Float64Array(22), k2: new Float64Array(22), k3: new Float64Array(22), k4: new Float64Array(22), tmp: new Float64Array(22) };
    const { k1, k2, k3, k4, tmp } = this._rk;
    const y = this.pack();
    this.deriv(y, k1, load);
    for (let i = 0; i < 22; i++) tmp[i] = y[i] + 0.5 * dt * k1[i];
    this.deriv(tmp, k2, load);
    for (let i = 0; i < 22; i++) tmp[i] = y[i] + 0.5 * dt * k2[i];
    this.deriv(tmp, k3, load);
    for (let i = 0; i < 22; i++) tmp[i] = y[i] + dt * k3[i];
    this.deriv(tmp, k4, load);
    for (let i = 0; i < 22; i++) y[i] += dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    this.unpack(y);
    this.h.Tcf2.push(s.Tcf2); this.h.Thf4.push(s.Thf[3]); this.h.Thc4.push(s.Thc[3]); this.h.Trp.push(s.Trp);
    for (let i = 0; i < 6; i++) this.h.C[i].push(s.C[i]);
    this.t += dt;

    // period meter: filtered d(ln n)/dt, ~0.3 s instrument time constant
    const ln = Math.log(s.n);
    const inv = (ln - this.lnN) / dt; this.lnN = ln;
    this.periodFilt += (inv - this.periodFilt) * (dt / 0.3);
    g.period = Math.abs(this.periodFilt) < 1e-4 ? Infinity : 1 / this.periodFilt;

    if (this.safetyOn) this.safety();
  }

  /** Rod drives, scram, servo, doors, pumps, fill/drain — all first-order actuator models. */
  actuators(dt) {
    const p = this.p, g = this.g, s = this.s;
    // servo controller on one rod (Flux mode below 1 MW, Outlet-Temperature mode in Run)
    if (g.servo && !g.scrammed) {
      // the real controller limited the rate of power rise; here: hold back when the period gets short
      let err;
      if (g.servoMode === 'flux') err = Math.log10(Math.max(g.fluxSet, 1e-9) / Math.max(p.P * s.n, 1e-9)) / 0.3; // decades
      else err = (C(g.toutSetF) - s.Tcf2) / 10;                                                                   // per 10 °C
      let cmd = Math.max(-1, Math.min(1, err * 2));
      const per = g.period;
      if (per > 0 && per < 30) cmd = Math.min(cmd, 0);
      if (per > 0 && per < 12) cmd = -1;
      g.rodCmd[g.servoRod] = Math.abs(cmd) < 0.08 ? 0 : cmd;
    }
    if (g.scrammed) {
      g.scramT += dt;
      // free fall at ~12 ft/s^2 (ORNL-TM-733), on the seat within 1.3 s
      const drop = 72 * g.scramT * g.scramT; // inches
      for (let i = 0; i < 3; i++) g.rods[i] = g.scramT >= p.SCRAM_TIME ? p.ROD_TRAVEL : Math.min(p.ROD_TRAVEL, g.scramX0[i] + drop);
      g.rodCmd = [0, 0, 0];
    } else {
      for (let i = 0; i < 3; i++) {
        const c = g.rodCmd[i];
        if (!c) continue;
        g.rods[i] = Math.min(p.ROD_TRAVEL, Math.max(0, g.rods[i] - c * p.ROD_SPEED * dt));
      }
    }
    // radiator doors: motor raise ~ 1/60 per s, gravity drop (load scram) ~ 1/4 per s
    if (g.doorCmd) g.doors = Math.min(1, Math.max(0, g.doors + g.doorCmd * dt / 60));
    if (g.loadScram) { g.doors = Math.max(0, g.doors - dt / 4); if (g.doors === 0) g.loadScram = false; }
    // pumps: coastdown tau 2.5 s, start-up 8 s
    const fuelTarget = g.fuelPump && g.fill > 0.999 ? 1 : 0;
    g.fuelFlow += (fuelTarget - g.fuelFlow) * dt / (fuelTarget ? 8 : 2.5);
    if (!fuelTarget && g.fuelFlow < 0.002) g.fuelFlow = 0;
    const coolTarget = g.coolPump ? 1 : 0;
    g.coolFlow += (coolTarget - g.coolFlow) * dt / (coolTarget ? 8 : 2.5);
    if (!coolTarget && g.coolFlow < 0.002) g.coolFlow = 0;
    // freeze valve & fill/drain (game-time: thaw 20 s, drain 45 s, fill 90 s)
    if (g.freezeValve === 'thawing') { g.drainTime += dt; if (g.drainTime > 20) { g.freezeValve = 'open'; g.drainTime = 0; } }
    if (g.freezeValve === 'open' && g.fillCmd) {
      g.fill = Math.min(1, Math.max(0, g.fill + g.fillCmd * dt / (g.fillCmd > 0 ? 90 : 45)));
      if (g.fill <= 0) { g.fuelPump = false; }
    }
  }

  safety() {
    const p = this.p, g = this.g, s = this.s;
    const P = p.P * s.n;
    const trip = (why) => {
      if (!g.scrammed) { g.scrammed = true; g.scramT = 0; g.scramX0 = g.rods.slice(); g.loadScram = true; g.servo = false; g.trips.push({ t: this.t, why }); }
    };
    if (P > p.TRIP_FLUX_MW) trip('FLUX > 12 MW');
    if (g.fuelFlow < 0.5 && P > p.TRIP_FLUX_PUMP_OFF_MW) trip('FLUX > 12 kW, FUEL PUMP OFF');
    if (g.period > 0 && g.period < p.TRIP_PERIOD_S && P > 1e-6) trip('PERIOD < 1 s');
    if (s.Tcf2 > p.TRIP_TOUT_C) trip('OUTLET TEMP > 1300°F');
    const a = g.alarms;
    const set = (k, on) => on ? a.add(k) : a.delete(k);
    set('SHORT PERIOD', g.period > 0 && g.period < 10 && P > 1e-6);
    set('HIGH OUTLET TEMP', s.Tcf2 > C(1260));
    set('LOW RADIATOR SALT TEMP', s.Trp < C(950));
    set('RADIATOR FROZEN', s.Trp < p.COOL_MP_C);
    set('FUEL SALT FREEZING', Math.min(s.Tcf1, ...s.Thf) < p.FUEL_MP_C + 15);
    set('FUEL PUMP OFF', g.fuelFlow < 0.9 && g.fill > 0.5);
    set('COOLANT PUMP OFF', g.coolFlow < 0.9);
    set('ROD SCRAM', g.scrammed);
    set('FREEZE VALVE OPEN', g.freezeValve === 'open');
  }

  /** Reset the scram latch once rods are seated and conditions are clear. */
  resetScram() {
    const g = this.g;
    if (g.scrammed && g.scramT >= this.p.SCRAM_TIME) { g.scrammed = false; g.scramT = 0; return true; }
    return false;
  }

  /** Readings in the units the real instruments showed. */
  readings() {
    const p = this.p, s = this.s, g = this.g;
    const P = p.P * s.n;
    const heatBal = g.coolFlow * p.W_s * p.scp_s * (s.Thc[3] - s.Thc[0]); // MW from coolant ΔT
    return {
      t: this.t,
      powerMW: P,
      heatBalanceMW: heatBal,
      logPower: Math.log10(Math.max(P, 1e-9)),
      period: g.period,
      rho: g.rhoNet, rhoStatic: g.rho, rhoRods: g.rhoRods, rhoFb: g.rho_fb, rhoCirc: g.rhoCirc,
      rods: g.rods.slice(),
      Tin_F: F(s.Thf[3]), Tout_F: F(s.Tcf2), Tg_F: F(s.Tcg),
      Tcool_in_F: F(s.Thc[0]), Tcool_out_F: F(s.Thc[3]), Trad_F: F(s.Trp), Tair_F: F(s.Tair),
      fuelFlow: g.fuelFlow, coolFlow: g.coolFlow,
      doors: g.doors, damper: g.damper, blowers: g.blowers.slice(), load: this.loadFraction(),
      fill: g.fill, freezeValve: g.freezeValve, heaters: g.heaters,
      scrammed: g.scrammed, trips: g.trips, alarms: [...g.alarms],
      servo: g.servo, servoMode: g.servoMode,
      countRate: P * 1.25e9 + 5, // fission-chamber counts/s (arbitrary gain; ~5 cps background)
      beta_t: p.beta_t, fuelName: p.name, fuelKey: p.fuelKey, toutSetF: g.toutSetF, fluxSet: g.fluxSet, fillCmd: g.fillCmd,
      ...linearRange(P),
    };
  }
}
