// Tips for a player's first battles. Each comes up beside the action the first time it would be of use, stays a few
// seconds, and is not shown again in this browser (Settings can bring them back or turn them off).
import { settings, change } from '../settings.js';
import { TEAM } from '../battle/sim.js';

const foes = (b, p, r) => { let n = 0; b.near(p.x, p.z, r, (a) => { if (a.team !== p.team && !a.routing && !a.dead) n++; }); return n; };
const storming = (b, p) => b.rampart && p.team !== b.home;
const TIPS = [
  { id: 'camp', when: (b, p, t) => b.rampart?.camp && p.team !== b.home && t > 4 && !b.melee, text: 'A camp’s gate has no doors, and there is a gap further along where they had not finished: both are marked on the plan in the corner. The ditch slows anyone who goes through it, you included.' },
  { id: 'parthian', when: (b, p, t) => t > 6 && !b.rampart && b.units.some((u) => u.team !== p.team && u.harry && !u.routed && u.alive > 4), text: 'Their light horse will not stand and fight: chasing them on foot only tires your men. Bowmen, javelins or horse of your own will see them off, and shields up will see you through.' },
  { id: 'works', when: (b, p, t) => storming(b, p) && !b.rampart.camp && t > 3 && !b.melee && b.units.some((u) => u.team === TEAM.ROME && !u.bow && !u.routed && u.order === 'hold'), text: '<kbd>3</kbd> Advance or <kbd>4</kbd> Charge sends your foot to push up the ram and raise the ladders. On Hold they leave them where they are.' },
  { id: 'shoulder', when: (b, p) => storming(b, p) && b.rampart.engines.some((E) => !E.done && !E.burning && Math.hypot(E.x - p.x, b.town.front + b.town.side * E.d - p.z) < 9), text: 'You can push it yourself: on foot, press <kbd>E</kbd> beside it. Men come to help you whatever their orders. (If you are mounted, <kbd>E</kbd> gets you down first.)' },
  { id: 'roof', when: (b, p, t) => storming(b, p) && t > 12 && b.manned && !p.mounted && !p.in && !(p.climb > 0) && b.rampart.d0 - b.depth(p.z) < 13, text: 'Stones and arrows come straight down here. Hold the right button and your shield goes over your head.' },
  { id: 'orders', when: (b, p, t) => t > 9 && !b.melee, text: '<kbd>1</kbd> to <kbd>5</kbd> give orders to your men, and <kbd>Tab</kbd> picks which of them listen.' },
  { id: 'slope', when: (b, p, t) => t > 5 && !b.melee && b.ground && b.units.some((u) => u.team === TEAM.ROME && !u.mounted && Math.abs(u.lift || 0) > 1), text: 'The ground matters. Men fight better downhill, tire running up it, and lose their footing in water. The plan in the corner shows the height: paler is higher.' },
  { id: 'view', when: (b, p, t) => t > 22 && !b.rampart && foes(b, p, 9) === 0, text: '<kbd>V</kbd> lifts you above the field and slows time. Click a unit, then right-click where it should go.' },
  { id: 'called', when: (b) => b.duel.phase === 'called', text: 'He is calling you out. <kbd>G</kbd> takes him up on it: the two of you alone, with both armies watching. Leave him standing there and your men will think less of you.' },
  { id: 'defy', when: (b, p, t) => t > 13 && b.duel.open(), text: '<kbd>G</kbd> calls their commander out to fight you man to man before the lines meet. Kill him and his army loses heart; fall, and yours does.' },
  { id: 'lance', when: (b, p, t) => p.lance && p.mounted && t > 4 && foes(b, p, 60) > 0, text: 'You have a spear in hand. Get the horse going, hold the <b>left button</b> to bring it down under your arm, and ride straight at somebody. <kbd>X</kbd> changes it for the sword.' },
  { id: 'bow', when: (b, p, t) => b.archer?.left > 0 && !p.bow && t > 7 && !b.duel.on && foes(b, p, 75) > 2 && foes(b, p, 14) === 0, text: '<kbd>C</kbd> takes up your bow, on foot or in the saddle. Hold the left button to draw, let the ring close, and let go. The right button eases it off.' },
  { id: 'firearrow', when: (b, p) => p.bow && b.rampart && b.archer.pitch > 0 && !b.archer.lit, text: '<kbd>F</kbd> puts a burning arrow on the string. They go for siege engines, and for the leaves of a gate.' },
  { id: 'tooclose', when: (b, p) => p.bow && foes(b, p, 4) > 0, text: 'He is too close for the bow. The <b>right button</b> brings your shield up, and <kbd>C</kbd> puts the bow away.' },
  { id: 'closein', when: (b, p, t, seen) => p.lance && seen.lance && p.speed < 3 && foes(b, p, 2.2) > 1, text: 'They are inside your spear, where it is not much use. <kbd>X</kbd> draws your sword, or ride clear and come again.' },
  { id: 'pilum', when: (b, p) => p.ammo > 0 && p.state === 'idle' && foes(b, p, 24) > 2 && foes(b, p, 7) === 0, text: 'Hold <kbd>F</kbd> to aim a javelin, look at your man, and let go when the ring closes.' },
  { id: 'open', when: (b, p, t) => t > 8 && b.units.some((u) => u.team === TEAM.ROME && u.pelt > 3 && !u.open && b.canOpen(u) && u.order !== 'charge' && u.order !== 'wall' && !b.pressed(u, 40)), text: 'Your foot are being shot at. <kbd>6</kbd> opens their ranks, so that most of it falls between them. They close up by themselves when the enemy comes near.' },
  { id: 'kept', when: (b, p, t) => t > 14 && b.units.some((u) => u.team === TEAM.ROME && u.bow && !u.kept && u.mark && !u.routed), text: 'Your bowmen and slingers carry only so much to shoot. <kbd>T</kbd> tells men to hold their fire, and again to let fly.' },
  { id: 'chief', when: (b, p) => b.chief && !b.chief.dead && Math.hypot(b.chief.x - p.x, b.chief.z - p.z) < 45, text: 'The man with the crest and the name commands them. Kill him and his whole army loses heart.' },
  { id: 'fight', when: (b, p) => !p.mounted && foes(b, p, 5) > 0, text: 'Hold the left button to draw back, let go to strike. Flick the mouse as you press to choose the cut. The right button raises your shield.' },
  { id: 'spears', when: (b, p, t) => t > 6 && !b.melee && b.units.some((u) => u.team === TEAM.ROME && u.spears && !u.routed && u.alive > 10) && b.units.some((u) => u.team !== TEAM.ROME && u.mounted && u.alive > 0), text: 'Your spearmen stop horse dead, if they are holding or advancing and face it. Keep them where the enemy cavalry will come.' },
  { id: 'flank', when: (b, p, t) => t > 4 && !b.melee && !b.rampart && b.general?.plan === 'stand' && b.units.filter((u) => u.team === TEAM.ROME && !u.routed && u.alive > 5).length > 2, text: 'They are waiting for you, and a plain charge is what they want. Hold them in front, and send a unit and your horse round the side (<kbd>V</kbd>).' },
  { id: 'surge', when: (b, p, t, seen) => p.mounted && p.speed < 3 && seen.fight && foes(b, p, 4) > 0, text: '<kbd>Space</kbd> puts your horse at the man in front and knocks him aside. Strike while he staggers.' },
  { id: 'barge', when: (b, p, t, seen) => !p.mounted && seen.fight && foes(b, p, 3.5) > 0, text: '<kbd>Space</kbd> slams your shield into the man in front. Strike while he staggers.' },
  { id: 'lull', when: (b) => b.breather.pairs.some((P) => P.t > 1 && P.t < 6 && P.ours.some((u) => !u.routed)), text: 'They have drawn apart to get their breath. <kbd>4</kbd> sends your men in first, which pays if they have more wind left than the enemy. Leave them, and they rest.' },
  { id: 'rally', when: (b, p) => b.rallyCooldown <= 0 && b.units.some((u) => u.team === TEAM.ROME && u.wavering && !u.routed && u.alive > 4 && Math.hypot(u.cx - p.x, u.cz - p.z) < 25), text: 'The men near you are wavering. <kbd>R</kbd> rallies them.' },
  { id: 'brace', when: (b, p) => !p.mounted && b.time - p.bumped < 3 && p.state !== 'guard' && b.time > 3, text: 'A horse has knocked you down. Face the next one with your shield up (<b>right mouse button</b>) and you will keep your feet, and it will stop in front of you.' },
  { id: 'loose', when: (b, p) => !p.mounted && p.horse && !p.horse.dead && Math.hypot(p.horse.x - p.x, p.horse.z - p.z) > 12 && foes(b, p, 10) === 0 && !b.rampart, text: '<kbd>Q</kbd> whistles for your horse, and <kbd>E</kbd> mounts it when it comes.' },
];
const SHOW = 8, REST = 5;

export class Tips {
  constructor() { this.el = document.getElementById('tip'); this.left = 0; this.rest = 0; this.wait = 0; }
  reset() { this.left = 0; this.rest = 3; this.el.classList.remove('on'); }
  /** `busy`: something else has the player's attention (the commander's view, the end of the battle). */
  update(battle, dt, busy) {
    const p = battle.player;
    if (this.left > 0) { this.left -= dt; if (this.left <= 0 || busy || p.dead || !settings.tips) { this.left = 0; this.rest = REST; this.el.classList.remove('on'); } return; }
    if (busy || p.dead || !settings.tips || battle.result || (this.rest -= dt) > 0 || (this.wait -= dt) > 0) return;
    this.wait = 0.4;
    const seen = Object.fromEntries(settings.tipsSeen.split(' ').map((k) => [k, 1])), tip = TIPS.find((t) => !seen[t.id] && t.when(battle, p, battle.time, seen));
    if (!tip) return;
    this.el.innerHTML = tip.text; this.el.classList.add('on'); this.left = SHOW;
    change({ tipsSeen: `${settings.tipsSeen} ${tip.id}`.trim() });
  }
}
