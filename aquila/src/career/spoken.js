// What the reader says for a paragraph. Names, sums and dates that change from one life to the next are read in words that suit them all, so
// one recording does for every life. The recordings were made from what `spoken` gives, and are found again by `keyOf` of the same thing.
const RULES = [
  [/<[^>]*>/g, ''], [/\s+/g, ' '],
  [/\d+ battles? won, \d+ towns? taken, \d+ of the enemy dead by the clerks’ count\./, 'The clerks have been counting the battles, and the towns, and the dead.'],
  [/^Acquitted, by \d+ votes? that/, 'Acquitted, by a handful of votes that'], [/^Convicted, by \d+ votes?\./, 'Convicted.'],
  [/The command runs for \d+ seasons?\./, 'The command is for a fixed term.'], [/(He|She) would want \d+ silver a season\./, '$1 would want to be paid.'],
  [/there is \d+ more in the box every season/, 'there is more in the box every season'], [/It is where \S+(?: \S+)? began, at about/, 'It is where your father began, at about'],
  [/^So it is \S+ month:/, 'So it is your month:'], [/The figure is \d+\./, 'It is a large figure.'],
  [/He had conquered the world by your age\. You are \d+\. /, 'He had conquered the world by your age. '], [/You are \d+, and all of Rome has gone quiet/, 'All of Rome has gone quiet'],
  [/every debt you have\. \d+ in silver\./, 'every debt you have. It is a great deal of silver.'], [/\b\d+ in silver\b/, 'a great deal of silver'],
  [/^\S+(?: the \S+)? is \d+, and there are three letters/, 'Your daughter is of an age to marry, and there are three letters'],
  [/There are \d+, and none of them are in the back\./, 'You have rather lost count, and none of them are in the back.'],
  [/^A (son|daughter)\. [^.]+\. /, 'A $1. '],
  [/^.+ (?:is|are) not at the muster\. You have the baggage sent on after (?:him|them)\./, 'Not everyone is at the muster. You have the baggage sent on after them.'],
  [/^\d+ units? (?:has|have) slipped away/, 'Some of your units have slipped away'], [/one of them is (?:Batiatus|Nauta of Ostia|[A-Z]\S+ of [A-Z]\S+)\./, 'one of them is a man you know.'],
  [/messengers from [^:]+: the gates are open/, 'messengers from the towns: the gates are open'],
  [/on your own doorstep: .+? Corvinus will speak/, 'on your own doorstep, from beginning to end. Corvinus will speak'],
  [/a painted river, .+? in chains, walking/, 'a painted river, and the captives in their chains. In front goes their leader, walking'],
  [/this morning where .+? generally stands\./, 'this morning where one of your people generally stands.'],
  [/“(?:Perhaps \d+|Nearer \d+ than twenty) of them,”/, '“A good number of them,”'],
  [/^“\S+ has learned to say your name\./, '“Your child has learned to say your name.'], [/^\S+(?: the \S+)? is seven, and has asked/, 'Your eldest is seven, and has asked'],
  [/^\S+(?: the \S+)? comes home blue with cold/, 'The child comes home blue with cold'], [/^Within a year \S+(?: the \S+)? can prove/, 'Within a year the child can prove'],
  [/^\S+ is the elder, and it ought/, 'One of them is the elder, and it ought'], [/^\S+ would do as you did\. \S+ asks why/, 'One of them would do as you did. The other asks why'],
  [/^\S+ came out with the last convoy/, 'Your son came out with the last convoy'], [/^\S+ is sixteen\./, 'Your son is sixteen.'], [/^\S+ has been seen at the races/, 'Your son has been seen at the races'],
  [/^\S+(?: the \S+)? has a son\. You are taken/, 'Your daughter has a son. You are taken'], [/^\S+(?: the \S+)? comes in, in black/, 'Your child comes in, in black'],
  [/^.+? is carried down to the Forum sitting/, 'Your father is carried down to the Forum sitting'], [/^.+? taught him to ride\./, 'The old man taught him to ride.'],
  [/say it aloud: .+? is lost, and the men/, 'say it aloud: the province is lost, and the men'], [/^They bring .+? back on a shield\./, 'They bring your friend back on a shield.'],
  [/^.+? asks to speak to you, and then stands/, 'One of your people asks to speak to you, and then stands'], [/from your own purse: \d+ silver/, 'from your own purse'],
];
export const spoken = (text) => { let t = String(text || ''); for (const [a, b] of RULES) t = t.replace(a, b); return t.trim(); };
/** A short name for what is said: 53 bits of it, in letters and figures. */
export const keyOf = (text) => {
  const s = spoken(text); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
};
