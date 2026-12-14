# The MSRE control room, as a playable 3D model

This page lets you operate Oak Ridge National Laboratory's Molten-Salt Reactor Experiment (1965 to 1969) from a three.js model of its main control room. The plant behind the panels is my JavaScript port of the published and validated MSRE dynamics model, so when you pull a rod the recorders move the way the real ones did.

Open `msre-control-room.html` through the repository's `bun dev` server. Eight "shifts" tell the reactor's story as missions, from the first fill of the loop to the last shutdown, and free play opens when they are done or from the ∞ button at any time.

## What is in this folder

`sim.js` holds the plant model: point kinetics with precursors that circulate out of the core and back, a core of two fuel lumps and one graphite lump, a shell-and-tube heat exchanger of four fuel, two tube and four coolant lumps, a salt-to-air radiator, and the four transport delays between them. The same file carries the game layer on top of that model: control rods, scram, pumps, radiator doors and blowers, electric heaters, fill and drain through the freeze valve, and the safety-system trip points.

`validate.mjs` is the check I run with `node msre-in-real-life/validate.mjs`. It compares the port with the Simulink output of Singh et al. as a code-to-code test, shows the ORNL-TM-2997 measured step responses alongside for reference, and then plays through the game layer from hot standby to a pump trip and a drain. The reference curves live in `data/`: the `simulink_*` files come from the Singh et al. model by way of msrDynamics (MIT licence) and the `ORNL_*` files are digitised traces from ORNL-TM-2997, which is public domain.

`room.js` builds the room: twelve two-foot graphic panels on an arc centred on the operator's console, the console with its pushbuttons, the visitors' gallery behind the glass, and the instruments, which are drawn on canvases that become panel textures. `instruments.js` draws those instruments in the style of the period, with Honeywell strip-chart recorders, square-case meters, synchro rod-position dials, annunciator windows and the mimic pipework. `game.js` contains the eight shifts with their briefings, objectives, scripted events, failure conditions and debriefs, and `main.js` wires everything together: the three kinds of controls (3D buttons, the panel on the right, the keyboard), the readouts, time acceleration and the URL parameters.

The URL parameters are `?free=1`, `?shift=5`, `?view=console|nuclear|rods|load|temps|salt|safety|gallery`, `?warm=300` to pre-run that many seconds, and `?speed=4`.

## Where the physics comes from and how I checked it

The model descends from ORNL-TM-1070 and the 1965 Ball and Kerlin lumped-parameter dynamics of the MSRE. Singh, Wheeler, Upadhyaya and colleagues rebuilt it in Simulink in 2018 (Annals of Nuclear Energy 113) and validated it against the reactor's own dynamics tests. Luke Labrie-Cleary ported it to Python as msrDynamics and cited every coefficient to the page of the ORNL report it came from. `sim.js` keeps the same nodes, equations and coefficients and integrates them with fixed-step RK4, using ring buffers for the pure transport delays.

Running `validate.mjs` gives an RMS difference from the Simulink reference between 0.004 and 0.067 MW on the 1, 5 and 8 MW step responses, with the peaks within 10 kW. The published models themselves predict a larger first-second peak than ORNL's noisy chart-recorder traces show, and the port reproduces the models rather than the noise.

The game layer uses these documented numbers: three rods of 60 inches travel moving at 0.5 in/s, worth 2.8 % Δk/k each and 6.7 % all together, seated within 1.3 s on a scram (ORNL-TM-728 §5.3.5 and ORNL-TM-733 rev. 3); trip points at a period of 1 s, a flux of 12 MW, a flux of 12 kW with the fuel pump stopped, and an outlet temperature of 1300 °F (ORNL-TM-733 rev. 3 §2.11 to 2.14); the load programme that raises the doors, then closes the bypass damper, then starts blower 3, with the Start-to-Run transition at 1 MW and servo modes for flux and outlet temperature (ORNL-TM-729 Pt. IIA §2.8); and the room layout of twelve panels in an arc centred on a console that carries the rod, door and scram controls (ORNL-TM-729 Pt. IIA §1.3). The dates in the story are the documented ones: criticality on June 1 1965, 1 MW in January 1966, full power on May 23 1966, the blower failure in mid-1966, U-233 operation from October 8 1968 with Glenn Seaborg at the console, and the final shutdown on December 12 1969.

Several constants are mine rather than ORNL's: the excess reactivity with all rods withdrawn, the neutron source level, the heater coupling, the durations of thaw, fill and drain, and the load factors I assign to the doors, damper and blowers. The characters' lines in the shifts are invented.

## Sources

- ORNL-TM-728, *MSRE Design and Operations Report, Part I: Description of Reactor Design* (1965)
- ORNL-TM-729 Pt. IIA, *MSRE Design and Operations Report, Part IIA: Nuclear and Process Instrumentation* (1968)
- ORNL-TM-733 rev. 3, *MSRE Design and Operations Report, Part VI: Operating Safety Limits*
- ORNL-TM-2997, R. C. Steffy, *Experimental Dynamic Analysis of the MSRE with 233U Fuel* (1970)
- ORNL-4123, *MSRE Control Elements*, and ORNL-4233, *Zero-Power Physics Experiments on the MSRE*
- V. Singh et al., "Nonlinear dynamic model of Molten-Salt Reactor Experiment – Validation and operational analysis", Annals of Nuclear Energy 113 (2018)
- github.com/openmsr/msrDynamics (MIT), for the parameters and the reference data
- ORNL photographs of Alvin Weinberg at recorder RR-8100 (1967) and of Glenn Seaborg at the console (1968), public domain
- the oral history of Paul Haubenreich at energyfromthorium.com/msrp

This is an independent educational model and carries the repository's MIT licence.
