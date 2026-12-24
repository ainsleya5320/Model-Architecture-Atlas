// What the player says to his men before a battle. Each of the things he might say goes home with some of them and not with
// others, and one of them is a promise he then has to keep. Nothing here happens unless he chooses to speak, so the balance
// of a battle where nobody does is untouched.

import { TEAM } from './sim.js';

const men = (list) => list.reduce((n, u) => n + u.alive, 0);
export const ANSWER = 2;                                  // what their own commander is worth to them, once he sees you at it
export const PROMISE = { kills: 2, kept: 4, by: 50, broken: -8 }; // the one who says he will be in front: men to kill himself, what it is worth, and how long (s) after the lines meet they give him
export const STALE = -3;                                  // the same speech as last time

/**
 * when(c): whether it is worth offering. says: what he says, a line at a time. to(u, c): what it does for the heart of one
 * company. told: how it is put to the player beforehand.
 */
export const SPEECHES = {
  front: { name: '“Follow me”', told: 'A promise. Kill two men yourself soon after the lines meet, or they will remember who said it.', when: () => true,
    says: ['I am not going to tell you to be brave.', 'I am going to be in front, where you can see me.', 'If you want me back in one piece, keep up.'], to: () => 2 },
  pride: { name: '“You have done this before”', told: 'For men who have. Recruits will look at their feet.', when: () => true,
    says: ['Look at the man on your left. You know him. You know what he has done.', 'Now look at them. They got up this morning hoping it would not be you.', 'Go and disappoint them.'], to: (u) => (u.quality >= 1.15 ? 7 : u.quality >= 1.05 ? 4 : -2) },
  odds: { name: '“Yes, there are a lot of them”', told: 'Honest, and it steadies them, when there are more of the enemy.', when: (c) => c.odds > 1.08,
    says: ['Yes, there are a lot of them. I can count too.', 'They can only come at you one at a time, and each of them will wish he had not.', 'Stand close. Let them do the running.'], to: (u, c) => (c.odds > 1.3 ? 6 : 4) },
  spoils: { name: '“What you take, you keep”', told: 'Hired men and raw ones like it best. Old soldiers have heard it.', when: (c) => !c.home,
    says: ['Behind that line is everything they own.', 'I have no use for any of it.', 'What you take today, you keep.'], to: (u) => (u.ref?.merc || u.hired ? 8 : u.quality >= 1.15 ? 1 : 3) },
  crown: { name: '“First man over the wall”', told: 'A gold crown for the first man up. Good for everyone who will be near a ladder.', when: (c) => c.storming,
    says: ['There is a crown of gold for the first man over that wall.', 'I mean to give it away before noon.', 'I do not much mind who to. Surprise me.'], to: (u) => (u.group === 'foot' ? 5 : 1) },
  ground: { name: '“This is far enough”', told: 'For men with their backs to something. It holds them where they stand.', when: (c) => c.home,
    says: ['Behind you is a gate, and behind the gate are people who cannot fight.', 'So this is as far as they come.', 'Nobody gets past you. Nobody gets past me.'], to: () => 4 },
  peace: { name: '“You all know why we are here”', told: 'Plain, and it will not embarrass anybody.', when: (c) => !c.home && !c.storming && c.odds <= 1.08,
    says: ['You all know why we are here, so I will be quick.', 'Keep your line, watch your flank, and do what the man in front does.', 'We will be eating their dinner tonight.'], to: () => 2 },
};

export class Speech {
  constructor(battle) { this.b = battle; this.id = null; this.vow = null; }
  scene() {
    const b = this.b, us = b.units.filter((u) => u.team === TEAM.ROME && !u.mates), them = b.units.filter((u) => u.team !== TEAM.ROME);
    return { odds: men(them) / Math.max(1, men(us)), home: b.rampart ? b.home === TEAM.ROME : !b.enemyDefends && !!b.town, storming: !!b.rampart && b.home !== TEAM.ROME };
  }
  /** Three things he might say today: always the promise and the appeal to pride, and what best fits the day. */
  offers() { const c = this.scene(), ids = Object.keys(SPEECHES).filter((k) => SPEECHES[k].when(c)), rest = ids.filter((k) => k !== 'front' && k !== 'pride'); return ['front', 'pride', ...rest.slice(0, 2)]; }

  /** He says it. `stale`: he said the same last time. Returns how it went down: { mean, best, worst }. */
  give(id, stale = false) {
    const b = this.b, S = SPEECHES[id]; if (!S || this.id || b.melee || b.result) return null;
    this.id = id; const c = this.scene(), voice = Math.min(2, (b.player?.worth?.voice || 0) * 0.06), all = [];
    for (const u of b.units) {
      if (u.team !== TEAM.ROME) { if (b.chief && !b.chief.dead) u.heart = (u.heart || 0) + ANSWER; continue; }
      if (u.mates) continue;
      const v = S.to(u, c) + (stale ? STALE : 0), n = v > 0 ? v + voice : v; u.heart = (u.heart || 0) + n; all.push([n, u]);
    }
    if (id === 'front') this.vow = { kills: b.player.kills, done: false };
    all.sort((p, q) => q[0] - p[0]); const mean = all.reduce((s, [n]) => s + n, 0) / Math.max(1, all.length);
    b.events.push({ type: 'speech', id, mean, stale, best: all[0], worst: all[all.length - 1] });
    return { mean, best: all[0], worst: all[all.length - 1] };
  }
  /** The promise, kept or not. */
  step() {
    const V = this.vow, b = this.b; if (!V || V.done || !b.melee || b.result) return;
    const kept = b.player.kills - V.kills >= PROMISE.kills; if (!kept && !b.player.dead && b.time - b.meleeStart < PROMISE.by) return;
    V.done = true; if (!kept && b.player.dead) return; // (he was where he said he would be; that he fell is counted elsewhere)
    for (const u of b.units) if (u.team === TEAM.ROME && !u.mates) u.heart = (u.heart || 0) + (kept ? PROMISE.kept : PROMISE.broken);
    b.events.push({ type: 'vow', kept });
  }
}
