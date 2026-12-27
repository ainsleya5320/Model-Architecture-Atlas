/** Where the fire is in a camp and in the garden at home, and who sits where round it, in turns: himself, the one he is talking to, the others. */
export const HEARTH = { at: [0, 3.0], home: [0, -15.9], r: 1.62, seats: [0.785, 0.35, 0.64, 0.495, 0.17] };
/** The seat of the nth of them: [x, y, z], and which way he faces. */
export const seatAt = (n, home) => { const a = HEARTH.seats[n] * Math.PI * 2, [x, z] = home ? HEARTH.home : HEARTH.at; return { at: [x + Math.sin(a) * HEARTH.r, home ? -0.06 : 0, z + Math.cos(a) * HEARTH.r], turn: a + Math.PI }; };
