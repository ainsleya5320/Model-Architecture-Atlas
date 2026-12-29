// The moves themselves (see build-moves.mjs, which has the means of making them). Before him is +z, his left +x; seconds and metres.
export default async function moves(M) {
  const { game, raw, reader, piece, strike, record, act, move, lean, jolt, keep, aim, flat, lift, regard, lower, mix, put, wp, wq, setW, course, ease, clamp, V, axis, Q, SHIELD, SWORD, UP, guardAt, out, LEGS, rig, STAND } = M;
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), up = (q) => axis(X, q), bell = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));

  // ---------- thrusts: a karate class punching from the front stance, left foot forward ----------
  const thrust = async (name, id, from, hit, o = {}, p = {}) => { const src = await piece(id, from - 0.25, hit + 0.75, hit, p), at = hit - from + 0.25; strike(name, 'thrust', src, [[0, 0.06], [0.15, 0.25], [0.24, at], [0.34, at + 0.06], [1, src.duration]], { point: V(0.03, -0.08, 1), level: 0.62, ...o }); };
  await thrust('thrustStab', '144_20', 4.53, 4.8, { more: (t, go) => { move({ hip: V(0, -0.02, 0.07 * go) }); } });
  await thrust('thrustBelly', '144_20', 10.53, 10.73, { point: V(0.02, 0.1, 1), shield: { by: V(0.05, 0.06, 0.02), tilt: up(-0.12) }, more: (t, go) => { move({ hip: V(0, -0.02, 0.06 * go) }); } });
  await thrust('thrustLow', '144_20', 8.97, 9.2, { point: V(0.02, 0.02, 1), shield: { by: V(0.04, 0.12, 0.03), tilt: up(-0.2) }, k: 0.25 });
  await thrust('thrustHigh', '144_20', 1.9, 2.17, { point: V(0.05, -0.16, 1), shield: { by: V(0.02, -0.09, 0.02), tilt: up(0.12) }, more: (t, go) => { move({ hip: V(0, 0.01, 0.1 * go) }); lean(V(0.1 * go, 0, 0)); } });
  { // the shield first, into the other's face, and the point behind it
    const src = await piece('144_20', 5.1 - 0.25, 5.37 + 0.75, 5.37), push = (t) => bell(t, 0.02, 0.13, 0.2, 0.5);
    strike('thrustShove', 'thrust', src, [[0, 0.06], [0.15, 0.25], [0.24, 0.52], [0.34, 0.58], [1, src.duration]], { point: V(0.03, -0.02, 1), level: 0.62, more: (t) => { move({ hip: V(0, -0.03 * push(t), 0.12 * push(t)) }); lean(V(0.12 * push(t), -0.25 * push(t), 0)); } });
    const list = out.thrustShove.list; list.forEach((p, i) => { const t = i / 30, k = push(t); put(p); keep(SHIELD, { k: 0.3, by: V(-0.03 * k, 0.05 * k, 0.24 * k), tilt: up(-0.16 * k) }); list[i] = M.take(); });
  }

  // ---------- cuts ----------
  strike('slashChop', 'slash', raw.TreeChopping_Loop, [[0, -0.1], [0.3, 0.01], [0.42, 0.17], [0.52, 0.27], [1.53, 0.62]], { sink: 0.07, back: 0.55, ends: [0.16, 0.85], more: (t, go) => { move({ hip: V(0, 0, 0.13 * go), l: V(0, 0, 0.1 * go) }); lean(V(0.16 * go, 0.25 * go, 0)); } });
  strike('slashRise', 'slash', raw.Sword_Regular_A, [[0, 0], [0.3, 0.165], [0.42, 0.232], [0.55, 0.265], [1.53, 0.29]], { pin: 0.8, back: 0.5, ends: [0.18, 0.75], shield: { by: V(0.03, 0.02, 0) } });
  strike('slashShort', 'slash', game.slash, [[0, 0], [1.53, 1.53]], { legs: 0.4, ends: [0.05, 0.6], k: 0.3 });

  strike('backhandShort', 'backhand', game.backhand, [[0, 0], [game.backhand.duration, game.backhand.duration]], { legs: 0.35, ends: [0.17, 0.4], k: 0.3, more: (t, go) => { move({ hip: V(0, -0.03 * go, 0.08 * go) }); lean(V(0.14 * go, 0, 0)); } });

  // ---------- blows from above ----------
  { const src = await piece('02_07', 0.2, 2.2, 1.35); strike('overheadChop', 'overhead', src, [[0, 0.3], [0.2, 0.78], [0.27, 1.13], [0.37, 1.28], [1.07, 1.95]], { legs: 0.25, sink: 0.05, point: V(-0.05, -0.3, 1), ends: [0.14, 0.5], more: (t, go) => { move({ hip: V(0, -0.07 * go, 0.17 * go), l: V(0, 0, 0.14 * go) }); lean(V(0.22 * go, 0.3 * go, 0)); } }); }
  strike('overheadHew', 'overhead', raw.Zombie_Scratch, [[0, 0.24], [0.14, 0.46], [0.2, 0.52], [0.27, 0.6], [0.37, 0.7], [1.07, 1.35]], { pin: 0.7, legs: 0.7, ends: [0.14, 0.5], eyes: 0.95, point: V(0.15, -0.35, 1), more: (t, go) => lean(V(-0.42 * ease((t - 0.24) / 0.12) * (1 - ease((t - 0.6) / 0.4)), 0, 0)) });
  strike('overheadLeap', 'overhead', raw.Sword_Regular_C, [[0, 0.3], [0.13, 0.52], [0.2, 0.6], [0.27, 0.665], [0.4, 0.76], [1.07, 1.35]], { pin: 0.9, ends: [0.14, 0.45], eyes: 0.95 });

  // ---------- covering himself: the other's blade is on the shield as it begins ----------
  const knock = (t) => jolt(t, 0.05, 0.12), stay = (t, till = 0.42) => 1 - ease((t - till) / 0.38);
  act('blockUp', 0.83, (t) => { const h = stay(t), j = knock(t); move({ hip: V(0, -0.1 * h - 0.05 * j, -0.03 * h - 0.03 * j) }); lean(V(-0.12 * h - 0.08 * j, 0, 0)); }, (t) => { const h = stay(t), j = knock(t); return { shield: { k: 0.2, by: V(-0.1 * h, 0.3 * h - 0.07 * j, 0.03 * h - 0.06 * j), tilt: axis(X, -0.55 * h - 0.12 * j) }, sword: { k: 0.4, by: V(-0.03 * h, -0.02, -0.08 * h) }, down: -0.05 }; });
  act('blockLow', 0.83, (t) => { const h = stay(t), j = knock(t); move({ hip: V(0, -0.2 * h - 0.03 * j, -0.05 * h) }); lean(V(0.26 * h + 0.08 * j, 0, 0)); }, (t) => { const h = stay(t), j = knock(t); return { shield: { k: 0.15, by: V(-0.04 * h, -0.06 * h, 0.1 * h - 0.08 * j), tilt: axis(X, 0.2 * h + 0.1 * j) }, sword: { k: 0.4, by: V(-0.05 * h, 0.04 * h, -0.12 * h) } }; });
  act('blockTuck', 0.83, (t) => { const h = stay(t), j = knock(t); move({ hip: V(0, -0.09 * h, 0.09 * h - 0.08 * j), l: V(0, 0, 0.05 * h), r: V(0, 0, -0.1 * h) }); lean(V(0.3 * h - 0.05 * j, -0.3 * h, 0)); }, (t) => { const h = stay(t), j = knock(t); return { shield: { k: 0.1, by: V(-0.06 * h, 0.1 * h, -0.03 * h - 0.07 * j), tilt: axis(X, -0.1 * h) }, sword: { k: 0.5, by: V(-0.02, 0, -0.06 * h) }, down: 0.14 }; });
  act('blockGive', 0.83, (t) => { const h = stay(t), j = knock(t), s = ease(t / 0.24) * (1 - ease((t - 0.5) / 0.33)), arc = Math.sin(Math.PI * clamp(t / 0.24)) * 0.05 + Math.sin(Math.PI * clamp((t - 0.5) / 0.33)) * 0.03; move({ hip: V(0, -0.05 * h, -0.14 * s - 0.04 * j), r: V(0, arc, -0.24 * s) }); lean(V(-0.2 * h - 0.1 * j, 0.1 * h, 0)); }, (t) => { const h = stay(t), j = knock(t); return { shield: { k: 0.35, by: V(-0.05 * h, 0.12 * h, -0.05 * h - 0.09 * j), tilt: axis(X, -0.18 * h - 0.15 * j) }, sword: { k: 0.6, by: V(-0.08 * h, 0.03 * h, -0.05 * h) } }; });
  act('blockOut', 0.83, (t) => { const h = stay(t, 0.34), j = knock(t); move({ hip: V(0.03 * h, -0.07 * h, 0), turn: 0.12 * h }); lean(V(0.08 * h, 0.35 * h + 0.12 * j, -0.06 * h)); }, (t) => { const h = stay(t, 0.34), j = knock(t); return { shield: { k: 0.5, by: V(0.16 * h, 0.08 * h, 0.04 * h - 0.05 * j), tilt: axis(Y, 0.5 * h + 0.15 * j) }, sword: { k: 0.3, by: V(0.02 * h, 0, -0.04 * h) } }; });
  act('blockIn', 0.83, (t) => { const h = stay(t, 0.36), j = knock(t); move({ hip: V(-0.05 * h, -0.08 * h, -0.02 * h), turn: -0.1 * h }); lean(V(0.1 * h, -0.4 * h - 0.1 * j, 0.08 * h)); }, (t) => { const h = stay(t, 0.36), j = knock(t); return { shield: { k: 0.4, by: V(-0.2 * h, 0.1 * h, -0.02 * h - 0.06 * j), tilt: axis(Y, -0.45 * h - 0.12 * j) }, sword: { k: 0.3, by: V(-0.03 * h, 0, -0.08 * h) } }; });

  // ---------- hurt ----------
  const back = (t, up_ = 0.07, down = 0.26) => jolt(t, up_, down); const T = 0.7;
  act('hitLeft', T, (t) => { const j = back(t); move({ hip: V(-0.08 * j, -0.05 * j, -0.05 * j), turn: -0.2 * j, r: V(-0.1 * ease(t / 0.12) * (1 - ease((t - 0.4) / 0.3)), 0.05 * Math.sin(Math.PI * clamp(t / 0.12)), 0) }); lean(V(0.1 * j, -0.55 * j, 0.34 * j)); }, (t) => { const j = back(t); return { shield: { k: 0.75, by: V(-0.04 * j, -0.12 * j, -0.05 * j), tilt: axis(Z, 0.4 * j) }, sword: { k: 0.6, by: V(-0.05 * j, 0.1 * j, 0) }, eyes: 0.6 * (1 - j), side: 0 }; });
  act('hitRight', T, (t) => { const j = back(t); move({ hip: V(0.06 * j, -0.06 * j, -0.07 * j), turn: 0.18 * j }); lean(V(0.16 * j, 0.6 * j, -0.36 * j)); }, (t) => { const j = back(t); return { shield: { k: 0.6, by: V(0.08 * j, -0.05 * j, 0.03 * j), tilt: axis(Y, 0.25 * j) }, sword: { k: 1, by: V(0.05 * j, -0.12 * j, -0.12 * j) }, eyes: 0.6 * (1 - j) }; });
  act('hitGut', T, (t) => { const j = back(t, 0.09, 0.32); move({ hip: V(0, -0.12 * j, -0.17 * j) }); lean(V(0.85 * j, -0.1 * j, 0), [0.45, 0.35, 0.2]); }, (t) => { const j = back(t, 0.09, 0.32); return { shield: { k: 0.3, by: V(-0.04 * j, 0.02 * j, -0.04 * j), tilt: axis(X, 0.2 * j) }, sword: { k: 0.5, by: V(0.05 * j, 0.03 * j, 0.1 * j) }, eyes: 0.5 * (1 - j) }; });
  act('hitLeg', T + 0.1, (t) => { const j = back(t, 0.12, 0.36); move({ hip: V(-0.07 * j, -0.27 * j, -0.04 * j), turn: -0.12 * j }); lean(V(0.34 * j, 0.1 * j, 0.24 * j)); }, (t) => { const j = back(t, 0.12, 0.36); return { shield: { k: 0.3, by: V(0.08 * j, 0.02 * j, 0.05 * j), tilt: axis(X, 0.15 * j) }, sword: { k: 0.4, by: V(-0.16 * j, -0.03 * j, 0.02 * j) }, eyes: 0.6 * (1 - 0.6 * j) }; });
  act('hitBack', T, (t) => { const j = back(t, 0.06, 0.24), s = ease(t / 0.16) * (1 - ease((t - 0.42) / 0.28)); move({ hip: V(0, -0.02 * j, -0.12 * j), r: V(0, 0.05 * Math.sin(Math.PI * clamp(t / 0.16)), -0.2 * s) }); lean(V(-0.42 * j, 0.2 * j, 0)); }, (t) => { const j = back(t, 0.06, 0.24); return { shield: { k: 0.8, by: V(0.1 * j, 0.05 * j, 0), tilt: axis(X, -0.3 * j) }, sword: { k: 1, by: V(-0.1 * j, 0.06 * j, -0.08 * j) }, eyes: 0.4 * (1 - j) }; });
  act('hitFace', T, (t) => { const j = back(t, 0.05, 0.2); move({ hip: V(0, -0.03 * j, -0.08 * j) }); lean(V(-0.26 * j, -0.35 * j, 0.12 * j), [0.2, 0.3, 0.5]); if (j > 0.01) setW('neck_01', axis(V(-0.8, -0.55, 0.2).normalize(), 0.55 * j).multiply(wq('neck_01'))); }, (t) => { const j = back(t, 0.05, 0.2); return { shield: { k: 0.4, by: V(0, 0.14 * j, -0.04 * j), tilt: axis(X, -0.2 * j) }, sword: { k: 0.6, by: V(-0.05 * j, 0.05 * j, 0) }, eyes: 0.5 * (1 - Math.min(1, 1.6 * j)) }; });

  // ---------- off his balance ----------
  const step = (t, a, b, h = 0.07) => ({ k: ease((t - a) / (b - a)), h: h * Math.sin(Math.PI * clamp((t - a) / (b - a))) });
  act('staggerBack', 1.07, (t) => { // two long steps back, his shield flung up
    const r = step(t, 0.03, 0.24), l = step(t, 0.24, 0.46), home = ease((t - 0.68) / 0.36), j = jolt(t, 0.12, 0.42);
    move({ hip: V(0, -0.1 * j, -0.3 * ease(t / 0.44) * (1 - home)), r: V(-0.03, r.h + 0.03 * Math.sin(Math.PI * home), -0.36 * r.k * (1 - home)), l: V(0.02, l.h + 0.03 * Math.sin(Math.PI * home), -0.3 * l.k * (1 - home)) }); lean(V(-0.5 * j + 0.2 * bell(t, 0.35, 0.55, 0.65, 1), 0.2 * j, 0));
  }, (t) => { const j = jolt(t, 0.12, 0.42); return { shield: { k: 0.7, by: V(0.14 * j, 0.22 * j, 0.02 * j), tilt: axis(X, -0.55 * j) }, sword: { k: 0.7, by: V(-0.14 * j, 0.16 * j, 0), w: 1 }, eyes: 0.6 * (1 - j) }; });
  act('staggerSide', 1.07, (t) => { // wrenched round by his own shield
    const j = jolt(t, 0.13, 0.4), s = step(t, 0.05, 0.27), home = ease((t - 0.62) / 0.4);
    move({ hip: V(0.2 * ease(t / 0.3) * (1 - home), -0.12 * j, -0.12 * ease(t / 0.3) * (1 - home)), turn: 0.45 * j, l: V(0.32 * s.k * (1 - home), s.h + 0.03 * Math.sin(Math.PI * home), -0.18 * s.k * (1 - home)) }); lean(V(0.1 * j, 0.55 * j, -0.38 * j));
  }, (t) => { const j = jolt(t, 0.13, 0.4); return { shield: { k: 0.8, by: V(0.18 * j, -0.05 * j, -0.05 * j), tilt: axis(Z, -0.35 * j) }, sword: { k: 0.9, by: V(-0.05 * j, 0.12 * j, 0.1 * j) }, eyes: 0.7 * (1 - 0.8 * j) }; });
  act('staggerKnee', 1.07, (t) => { // down on one knee behind it, and up again
    const d = bell(t, 0, 0.26, 0.5, 1), s = ease(t / 0.22) * (1 - ease((t - 0.66) / 0.4)); move({ hip: V(0, -0.42 * d, -0.1 * d), r: V(0, 0.04 * d, -0.2 * s) }); lean(V(0.3 * d + 0.1 * jolt(t - 0.22, 0.05, 0.12), -0.1 * d, 0));
  }, (t) => { const d = bell(t, 0, 0.26, 0.5, 1); return { shield: { k: 0.2, by: V(-0.06 * d, 0.14 * d, -0.02 * d), tilt: axis(X, -0.25 * d) }, sword: { k: 0.5, by: V(-0.12 * d, -0.02 * d, -0.04 * d) }, aim: [V(-0.16, 0.95, 0.12), 0.9 * d], down: -0.1 * d }; });

  // ---------- on his guard: boxers between rounds of blows, who never keep still ----------
  const shift = async (name, id, from, secs, { mirror = false, slow = 1, calm = 0.75, sink = 0.02, blade = [0, 0, 0] } = {}) => { // (blade: how he holds it otherwise than the next man)
    const lap = 0.7, src = await piece(id, from, from + secs + lap, 'fists', { mirror }), body = reader(src), n = secs / slow;
    record(name, n, (t) => {
      const s = t * slow, w = ease((s - (secs - lap)) / lap), g = guardAt(0); let p = body(s + lap * 0); if (s > secs - lap) p = mix(p, body(s - secs + 0), w); // (its end runs into its beginning)
      p = mix(p, g, 1 - calm, (b) => (LEGS.test(b) ? 1 : 0.6)); put(p); lower(sink); regard(0.85); const sway = Math.sin((t / n) * Math.PI * 2);
      keep(SHIELD, { k: 0.3, by: V(0, 0.015 * sway, 0) }); keep(SWORD, { k: 0.45, by: V(0, 0.02 * Math.sin((t / n) * Math.PI * 4 + 1), 0) }); aim(V(-0.1 + blade[0], 0.9 + blade[1], 0.42 + blade[2] + 0.08 * Math.sin((t / n) * Math.PI * 4)), 0.9);
    }, { loop: true, shift: true });
  };
  await shift('shift1', '13_17', 33.6, 2.8, { slow: 0.75, blade: [-0.03, 0, -0.04] });
  await shift('shift2', '14_01', 42.9, 2.8, { slow: 0.7, blade: [-0.1, 0, -0.2] });
  await shift('shift3', '15_13', 23.3, 3.2, { mirror: true, slow: 0.8, blade: [-0.05, 0, -0.02] });
  await shift('shift4', '13_17', 24, 2.9, { slow: 0.68, calm: 0.7 });

  // ---------- falls: students getting up off a mat, run backwards and faster; and one whose mat was pulled from under him ----------
  const gone = async (n0, id, from, to, T, time, { face = 0, blow = 'gut', reverse = true, soft = 0.4, ...o } = {}) => { for (const mirror of [false, true]) { const name = n0 + (mirror ? 'L' : ''); // (each of them the other way about too)
    const src = await piece(id, from, to, null, { reverse, face, settle: 0, mirror, ...o }), body = reader(src), when = course(time.map(([a, b]) => [a, b * src.duration]));
    put(body(9)); const high = clamp(wp('pelvis').y, 0.08, 0.13) - wp('pelvis').y, stood = body(0).x.y;
    record(name, T, (t) => {
      const j = back(t, 0.08, 0.3), g = (() => { put(guardAt(t)); if (blow === 'gut') { move({ hip: V(0, -0.1 * j, -0.14 * j) }); lean(V(0.7 * j, 0, 0)); } else if (blow === 'back') { move({ hip: V(0, -0.02 * j, -0.12 * j) }); lean(V(-0.4 * j, 0.25 * j, 0)); } else { move({ hip: V(-0.05 * j, -0.06 * j, 0), turn: -0.2 * j }); lean(V(0.1 * j, -0.5 * j, 0.3 * j)); } keep(SHIELD, { k: 0.5 }); keep(SWORD, { k: 0.8 }); return M.take(); })();
      put(mix(g, body(when(t)), ease((t - 0.06) / soft))); const low = ease((stood - 0.1 - wp('pelvis').y) / 0.55); lift(high * low); flat(ease((low - 0.35) / 0.6));
    }, { fall: true });
    put(out[name].list.at(-1)); console.log(name.padEnd(14), 'lies with his hips at', wp('pelvis').y.toFixed(2), 'head', wp('Head').y.toFixed(2), 'hands', wp('hand_l').y.toFixed(2), wp('hand_r').y.toFixed(2), 'feet', wp('foot_l').y.toFixed(2), wp('foot_r').y.toFixed(2));
  } };
  put(M.reader(game.death)(9)); console.log('death'.padEnd(14), 'lies with his hips at', wp('pelvis').y.toFixed(2), 'head', wp('Head').y.toFixed(2), 'hands', wp('hand_l').y.toFixed(2), wp('hand_r').y.toFixed(2));
  await gone('deathSit', '140_08', 5.6, 0.3, 2.3, [[0, 0], [0.35, 0.12], [0.95, 0.55], [1.7, 0.85], [2.3, 1]], { blow: 'back' });
  await gone('deathSide', '139_18', 4.9, 0.4, 2.2, [[0, 0], [0.3, 0.12], [0.9, 0.5], [1.6, 0.85], [2.2, 1]], { blow: 'gut' });
  await gone('deathFold', '140_01', 5.6, 0.4, 2.2, [[0, 0], [0.3, 0.12], [0.9, 0.5], [1.6, 0.85], [2.2, 1]], { blow: 'gut' });
  await gone('deathRoll', '140_04', 7.2, 0.6, 2.4, [[0, 0], [0.3, 0.12], [1, 0.5], [1.7, 0.85], [2.4, 1]], { blow: 'side' });
  await gone('deathSwept', '90_18', 0.55, 2.3, 1.5, [[0, 0], [0.2, 0.05], [1.5, 1]], { blow: 'back', reverse: false, soft: 0.2 });
}
