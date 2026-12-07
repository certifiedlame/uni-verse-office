// The Uni_Verse crew: everyone at their own desk, with their own little routines.
//
// - Seats come from the seating plan. People without a desk just turn up every now and then.
// - Everybody walks a small waypoint graph (doorways in the party wall, aisles between the pods).
// - Schedules read the in-game clock (so the TIME slider moves people in and out of the office).
// - Mostly they work; now and then they wander off for a coffee or a chat (speech bubbles).
// - Daan daps you up. Kiara keeps the kitchen spotless. Owen can be challenged to Smash (strike a pose).
//
// Looks are placeholders: tweak the `look` of anyone below (see avatar.js for the options).
import * as THREE from 'three';
import { buildAvatar } from './avatar.js';
import { buildDog } from './dog.js';

const PI = Math.PI;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.random() * a.length | 0];
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function weekKey(d) { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return dayKey(t); }
const hours = (d) => d.getHours() + d.getMinutes() / 60;

// ------------------------------------------------------------ walkable graph
const NODES = {
  // workfloor (296)
  wf0: [-5.25, -0.95], wl_a: [-5.25, -4.45], wa: [-2.6, -4.45], wl_b: [-5.25, -9.5], wb: [-2.6, -9.5],
  wc1: [-2.6, -12.6], wc2: [-2.6, -16.8], wc3: [-2.7, -18.9], wc4: [-2.7, -20.4],
  // doorways in the party wall
  dl: [0, -4.45], dk: [0, -10.1], dd: [0, -16.8],
  // the 297 hall: lounge, kitchen, dining
  h_in: [3.6, -1.2], h_sofa: [2.95, -3.0], h_ld: [0.9, -4.45], h_a: [1.45, -8.6], dk_h: [0.75, -10.1], h_b: [1.45, -10.1],
  h_c: [1.45, -14.6], h_kt: [5.3, -9.0], h_cof: [5.3, -11.0], h_ks: [5.3, -14.0], h_d: [0.8, -15.3], dd_h: [0.75, -16.8], h_e: [1.15, -18.7],
  // meeting room
  m_door: [1.65, -19.5], m_a: [1.5, -20.2], m_b: [6.1, -20.2],
  // out the front door, between the bollards, across to the tree (the smokers' spot)
  o_door: [3.6, 0.6], o_kerb: [4.4, 4.3], o_st: [3.6, 7.7],
  // in front of the green couch on the back wall
  wc5: [-2.6, -20.8], couch: [-4.2, -20.8],
};
const EDGES = [
  ['wf0', 'wl_a'], ['wl_a', 'wa'], ['wa', 'dl'], ['wl_a', 'wl_b'], ['wl_b', 'wb'], ['wb', 'dk'], ['wb', 'wc1'], ['wc1', 'wc2'], ['wc2', 'dd'], ['wc2', 'wc3'], ['wc3', 'wc4'],
  ['dl', 'h_ld'], ['dk', 'dk_h'], ['dd', 'dd_h'],
  ['h_in', 'h_ld'], ['h_in', 'h_sofa'], ['h_sofa', 'h_ld'], ['h_ld', 'h_a'], ['h_a', 'h_b'], ['h_a', 'h_kt'], ['h_b', 'dk_h'], ['h_b', 'h_c'],
  ['h_in', 'o_door'], ['o_door', 'o_kerb'], ['o_kerb', 'o_st'], ['wc4', 'wc5'], ['wc5', 'couch'],
  ['h_kt', 'h_cof'], ['h_cof', 'h_ks'], ['h_c', 'h_d'], ['h_d', 'dd_h'], ['h_d', 'h_e'], ['h_e', 'm_door'], ['m_door', 'm_a'], ['m_a', 'm_b'],
];
const ADJ = {};
for (const [a, b] of EDGES) { (ADJ[a] ||= []).push(b); (ADJ[b] ||= []).push(a); }

// ------------------------------------------------------------ seats (x, z, facing yaw, approach via the lane behind the chair)
const L = -5.4375, R = -4.0125;
function podSeat(x, z, yaw, aisleX) {
  const lane = z + Math.cos(yaw) * 0.35;   // a step behind the chair
  return { x, z, yaw, sit: true, sitH: 0.06, via: [[aisleX, lane], [x, lane]] };
}
const back = (x, z) => podSeat(x, z, PI, -2.6), front = (x, z) => podSeat(x, z, 0, -2.6);
const backF = (x, z) => podSeat(x, z, PI, -5.25), frontF = (x, z) => podSeat(x, z, 0, -5.25);
const SEATS = {
  enzo: back(L, -20.18), daan: back(R, -20.18), bente: front(L, -18.02), samira: front(R, -18.02),
  yana: back(L, -17.38), owen: back(R, -17.38), erifili: front(L, -15.22), geri: front(R, -15.22),
  sem: back(L, -13.68), kris: back(R, -13.68), joe: front(R, -11.52),          // (front-left of pod 3 is Dom's own seat)
  perre: { x: -1.35, z: -21.6, yaw: PI, sit: true, sitH: 0.06, via: [[-2.6, -21.6]] },
  jip: { x: -1.35, z: -19.35, yaw: 0, sit: true, sitH: 0.06, via: [[-2.7, -19.3]] },
  sjoerd: { x: -1.35, z: -12.85, yaw: -PI / 2, sit: true, sitH: 0.06, via: [[-2.6, -12.85]] },
  luka: backF(-3.4625, -7.33), tom: backF(-1.3875, -7.33), rob: frontF(-3.4625, -5.17), rein: frontF(-1.3875, -5.17),
  denise: backF(-3.8125, -3.73), quirine: backF(-1.6375, -3.73), aurelion: frontF(-3.8125, -1.57), joep: frontF(-1.6375, -1.57),
};
const DOOR = { x: 3.6, z: -0.6, yaw: 0 };
const COFFEE = { x: 5.25, z: -11.0, yaw: -PI / 2 };
const SOFA_OWEN = { x: 3.78, z: -6.5, yaw: PI / 2, sit: true, sitH: 0.17, via: [[2.95, -6.0]] };
export const SOFA_DOM = { x: 3.78, z: -5.55, yaw: PI / 2, sitH: 0.17, standX: 2.95, standZ: -5.6 };
const YOGA = { x: 1.15, z: -6.25, yaw: -PI / 2 };
const CLEAN = [
  { x: 4.85, z: -10.8, yaw: PI / 2 }, { x: 4.85, z: -12.8, yaw: PI / 2 }, { x: 3.75, z: -13.95, yaw: PI },
  { x: 5.8, z: -9.3, yaw: -PI / 2 }, { x: 5.8, z: -12.4, yaw: -PI / 2 }, { x: 5.8, z: -11.0, yaw: -PI / 2 },
];
const WANDER = [
  { x: -1.15, z: -18.2, yaw: -PI / 2 },   // checking out the jukebox
  { x: 4.85, z: -11.6, yaw: PI / 2 },     // leaning on the island
  { x: 5.2, z: -8.6, yaw: -PI / 2 },      // raiding the fridge
  { x: 1.2, z: -12.2, yaw: -PI / 2 },     // at the island stools
  { x: 2.2, z: -2.2, yaw: 0 },            // lounge
  { x: 1.35, z: -15.0, yaw: 0 },          // dining table
];
// the green couch under the ticker (Owen's guitar spot, Tom's morning journaling)
const COUCH_A = { x: -4.65, z: -21.45, yaw: PI, sit: true, sitH: 0.17, via: [[-4.65, -20.8]] };
const COUCH_B = { x: -3.75, z: -21.45, yaw: PI, sit: true, sitH: 0.17, via: [[-3.75, -20.8]] };
// smokers around the tree out front (Dominic's own spot is a bit further east)
const SMOKE_SPOTS = [{ x: 2.55, z: 8.7, yaw: -PI / 2 }, { x: 3.7, z: 8.55, yaw: PI / 2 }, { x: 3.1, z: 8.05, yaw: 0 }];
const JUKE = { x: -1.15, z: -18.2, yaw: -PI / 2 };
const DOM_DESK = { x: -4.9, z: -11.05, yaw: PI / 2 };   // standing next to Dominic's chair
const PLANTS = [[6.2, -2.3], [0.75, -7.75], [6.25, -7.2], [1.9, -0.9], [-2.85, -21.6], [-5.42, -10.35], [-0.55, -1.15]];
const MEET_A = { x: 1.6, z: -20.25, yaw: -PI / 2 }, MEET_B = { x: 6.0, z: -20.25, yaw: PI / 2 };

// ------------------------------------------------------------ what people say
const CHAT = ['Coffee?', 'Did it render?', 'Lunch at 12:30?', 'Right?', 'Nice work!', 'Wait, show me that', 'Send me the file?',
  'Is it Friday yet?', 'Drinks later?', 'Same, honestly.', 'Haha no way', 'Who broke the build?', 'Looks sick!', 'One more tweak...', 'True.', 'Really?', 'Nice nice nice'];
const DEBATE = ['Hot take:', 'No no, hear me out', "That's not true!", 'Okay but aesthetically?', 'Agree to disagree.', 'Source??', 'Wrong. Next.', 'Fair point...', 'Hmm. Debatable.', 'Literally no.', 'Name ONE example.'];
const CALL = ['Yes... yes...', 'Love that.', "Let's circle back.", "You're on mute!", 'Super, super nice.', "We'll send the deck.", 'Can you see my screen?', 'Totally, totally.'];
const DAP = ['Ayyy!', 'Dommm!', 'My guy!'];
const CLEANING = ['Who left this mug?', 'Lunch at 12:30!', 'Mind the wet floor!', 'Soup of the day: surprise', 'Squeaky clean.'];
const YOGA_LINES = ['Breathe in...', '...and out.', 'Hold it...', 'Namaste.'];
const SMASH_LINES = ['I dont remember this one', 'As IF dude', 'This is actually my worst guy', 'oh fuck this'];   // (Owen, verbatim)
const GENERIC = ["Hey, what's up?"];   // anyone without their own script

// ------------------------------------------------------------ personas (from the character sheet, v001)
// talk: what they say when Dominic talks to them   mutter: little bubbles at the desk   acts: [weight, name, ...args], picked now and then
const WYR = ['Would you rather fight one horse-sized duck or a hundred duck-sized horses?', 'Would you rather lose your phone or your wallet?',
  'Would you rather only eat soup or only eat bread forever?', 'Would you rather be famous or rich?', 'Would you rather give up music or movies?'];
const TECH_Q = ['Why do my normals flip when I mirror?', 'Is it bad if my UVs overlap a tiny bit?', 'How do you bake with a cage again?',
  'What does "non-manifold" actually mean?', 'Why is my render all fireflies?', 'Should I apply the scale before rigging?'];
const TECH_A = ['Uhh... good question.', 'Apply your transforms.', 'Did you try turning it off and on?', 'Check your normals.', 'Send me the file.'];
const JOE_RANT = ['FUCKING HELL.', 'Have you seen what those Nazis in America are up to?', 'Fucking governments going to shit, mate.',
  'What the fuck happened to my bookmarks? I fucking needed those.', "I don't get what InDesign's doing, mate.", '*boots-and-cats-and-boots*'];
const PERSONA = {
  daan: { talk: ["Ayyy! What's up, my guy?", 'Looking sharp today, Dom.', 'Honestly? Love what you did with that last one.'],
    acts: [[0.45, 'call']] },
  perre: { talk: ['Dom! Settle something for me.', 'Bold opinion incoming:', 'Okay but have you SEEN the new campaign?'],
    acts: [[0.45, 'debate'], [0.25, 'wander']] },
  bente: { talk: ['Hi Dom!', "Don't tell Perre, but he's kind of right.", 'Cute fit. Who are you trying to impress?'] },
  samira: { talk: ['Shut up.', 'Boiled uncle.', 'Look at my nails. LOOK at them.', 'What do you WANT, Dom?'],
    mutter: ['Shut up.', 'Boiled uncle.'],
    acts: [[0.3, 'yap', ['enzo', 'owen', 'bente', 'jip'], ['Shut up.', 'No WAY.', 'Boiled uncle.', 'Listen. LISTEN.', 'Be serious.']],
      [0.15, 'rounds', WYR, ['Easy. The first one.', 'Neither??', 'Why would you ask me that.', 'Hmm... the second.']]] },
  jip: { talk: ['Heyyy Dom!', 'Oh I love this song.', 'Do you also hear that? Okay, just me.'],
    mutter: ['la la laaa ♪', '♪ hm hm hmmm ♪', '♪ oooh baby ♪', 'dum di dum ♪'], mutterRate: 0.05 },
  yana: { talk: ["What's the tea?", 'You never tell me any fun stories.', 'Hi Dom.'],
    acts: [[0.2, 'yap', ['samira', 'enzo', 'owen'], ["What's the tea?", 'Where did you get that?', 'Obsessed.', 'Tell me everything.']]] },
  rein: { talk: ['Hey Dom.', 'Eggs and avocado. Again. No regrets.', "If you see Frietje, she's probably right behind me."], acts: [[0.12, 'lunchprep']] },
  tom: { talk: ['Nani?!', 'Sumimasen.', 'Why did the scarecrow win an award? He was outstanding in his field.', "I'm reading a book on anti-gravity. Can't put it down."],
    mutter: ['Nani?!', 'Sumimasen...'] },
  rob: { talk: ['Hey.', 'Mm. Yeah.', '...'] },
  sjoerd: { talk: ["I'm 42, you know.", 'Good to be back. Feels good to be back.', "I'm leaving. Well. In a bit.", 'Come look at this. No wait. Hold on.'],
    mutter: ['Ooh!', 'Nooo...', 'Yes! YES!', 'Wait what?', 'Hmm.'], mutterRate: 0.04,
    acts: [[0.2, 'summon', ['geri', 'owen', 'rein', 'joep', 'sem'], ['Come look at this!', 'So basically... right... and then...', 'At 42 you learn things.', 'Hmm, it worked an hour ago.']]] },
  erifili: { talk: ['...hi.', 'Oh. Hi Dom.', 'Going for a smoke in a bit.'], acts: [[0.2, 'smoke', []], [0.12, 'techq']] },
  sem: { talk: ['Yo Dom! Went bouldering yesterday, V5 baby.', 'Have you seen the new Vision Pro thing?', 'Sick, sick.'] },
  geri: { talk: ['Banger.', "That's banging, mate.", 'A friend of mine is doing a thing, you should come.', "I'm organising a club night at Raum.", 'Hey man, had the craziest party last night. It was INSANE.'],
    mutter: ['Banger.', "That's banging, mate."], acts: [[0.22, 'smoke', ['erifili', 'luka']], [0.15, 'juke']] },
  joep: { talk: ['Gains, Dom. Gains.', 'Want some? Chocolate flavour.'], acts: [[0.25, 'shake']] },
  aurelion: { talk: ['Ah, Dominic. Ça va?', 'Feet up, mind clear.', 'The concept is... the vibe.'] },
  quirine: { talk: ['Hi!', "I'll put it in the planning.", 'Can I get your hours?'] },
  denise: { talk: ['Hey Dom!', 'Did you fill in your hours?'] },
  liselot: { talk: ['Good morning, beautiful soul.', 'Breathe in... and out.', 'Want to try a handstand?'] },
  enzo: { talk: ['dOM!', 'Geriman!', 'Oweeen!', 'Lunch count, you in?'],
    acts: [[0.15, 'yap', ['owen'], ['Oweeen!', 'Bro.', 'Haha no.', 'Okay okay okay.']]] },
  owen: { talk: ['Yo Dom! Made a new tool with Claude, wanna see?', 'Wanna get destroyed at Smash?', "What's up, man?"],
    acts: [[0.18, 'guitar'], [0.12, 'visitdom'], [0.1, 'yap', ['enzo'], ['So I made this tool with Claude...', 'Dude.', 'Haha yes.', "That's sick."]]] },
  kiara: { talk: ['Hiii! Wait, what was I saying? Oh! Lunch is at 12:50. Also, did you water the plants? I did. I think.', 'Okay so, soup, but ALSO, have you seen my keys?'],
    acts: [[0.25, 'water']] },
  kris: { talk: ["Hey buddy! How's it going?", 'Hold on, I got a guy on the line. He sells... printers?'],
    mutter: ['Uh huh. Uh huh.', 'Tell me more about the warranty.', 'Ha!'], acts: [[0.3, 'phone']] },
  joe: { talk: ['FUCKING HELL.', 'Have you seen what those Nazis in America are up to?', 'Fucking governments going to shit, mate.'],
    mutter: JOE_RANT, mutterRate: 0.035, acts: [[0.15, 'rant'], [0.1, 'phonebye']] },
  luka: { talk: ['Cig?', 'You look tired, man. Are you okay? You look really tired.', 'Gym later?'], acts: [[0.22, 'smoke', ['geri', 'erifili']]] },
};
// ------------------------------------------------------------ what Dominic can ask (the dialogue menu)
// [label, reply lines | (n) => reply lines, id?]   an id is handled by main.js (e.g. Geri's ciggie)
const DAD = ['Why did the scarecrow win an award? He was outstanding in his field.', "I'm reading a book on anti-gravity. Can't put it down.",
  "What do you call a fake noodle? An impasta.", 'I used to hate facial hair. Then it grew on me.'];
const ASKS = {
  daan: [['How was the meeting?', ['Great, my guy. Love the energy.', 'Honestly? Proud of this team.']]],
  perre: [["What's the debate today?", ['Typography. Jip is wrong.', 'Bente is also wrong. I am right.']]],
  bente: [['Is Perre right?', ["Don't tell him. But... kind of."]]],
  samira: [['Show me your nails.', ['LOOK at them.', "Fresh. Don't touch."]], ['Would you rather...?', () => [pick(WYR), 'Answer. Now. Shut up.']]],
  jip: [['What are you singing?', ['Oh, was I singing?', '♪ la la laaa ♪']]],
  yana: [["What's the tea?", ['You tell ME.', 'You never tell me any fun stories.']]],
  rein: [["What's for lunch?", ['Eggs. And avocado.', 'Same as yesterday. Same as tomorrow.']], ["Where's Frietje?", ['Right behind me, probably.']]],
  tom: [['Tell me a joke.', () => [pick(DAD)]], ['How was journaling?', ['Very zen. Sumimasen.']]],
  rob: [["How's it going, Rob?", ['Good.', '...']]],
  sjoerd: [['How old are you again?', ["42. Since you ask.", 'Feels good to be back, though.']], ['What are you working on?', ['Come look! No wait. Hold on.', '...it worked an hour ago.']]],
  erifili: [['Smoke later?', ['...yes.', 'After this render.']], ['How are you?', ['...fine.', 'Why are my normals flipped?']]],
  sem: [["How's bouldering?", ['V5, baby. Sick, sick.', 'Forearms are cooked.']]],
  geri: [['Got a ciggie?', null, 'ciggie'], ["What're you listening to?", ['Something Sjoerd sent me.', "Banger, mate. That's banging."]],
    ['Any parties coming up?', ["I'm organising a club night at Raum.", 'You should come, man. Bring Luka.']]],
  joep: [['Is that protein?', ['Chocolate flavour. Want some?', 'Gains, Dom. Gains.']]],
  aurelion: [["What's the concept?", ['The concept is... the vibe.', 'Ça va, Dominic?']]],
  quirine: [['Need my hours?', ['Yes please!', "I'll put it in the planning."]]],
  denise: [['Need my hours?', ['Always, Dom.', 'Before Friday, okay?']]],
  liselot: [['Teach me a handstand?', ['Breathe in... and up.', 'Next class, beautiful soul.']]],
  enzo: [['Am I on the lunch count?', (n, now) => (hours(now) < 10.25 ? ["Count's at half ten, dOM!"] : ["You're on the list, dOM!"])], ['Spar?', ['Hands up, hands up!', '*fake jab* Haha!']]],
  owen: [["What're you working on?", ['Made a new tool with Claude.', "It's hard to explain. It's sick though."]], ['Smash later?', ['Couch. Whenever. You will lose.']]],
  kiara: [["What's for lunch?", ['Soup! At 12:50. Or curry?', 'Wait, have you seen my keys?']]],
  kris: [["Who's on the phone?", ['A guy. Sells printers.', 'Forty minutes in. Great guy.']]],
  joe: [['You alright, Joe?', ['FUCKING HELL.', 'No. Have you seen the news, mate?']]],
  luka: [['Cig?', ['Always. Ask Geri, I am out.', 'You look tired, man.']], ['Gym later?', ['Every other day, bro.']]],
};
const LUKA_BUTT = ['Honestly? That idea is mid.', 'You both look tired.', "I'd never wear that.", 'That song is bad, actually.', 'Who asked? Me. I asked.'];

// ------------------------------------------------------------ the crew
// m: 1 = he, 0 = she, null = not specified (Luka)
const S = (skin) => skin;
const CREW = [
  { id: 'daan', name: 'Daan', m: 1, role: 'boss', look: { skin: S('#e6b48e'), hair: '#3a2618', hairStyle: 'slick', jacket: 0x17171a, shirt: 0x26262a, pants: 0x141416, shoes: 0x2a1a12 },
    lines: ["Ayyy! What's up, my guy?"] },
  { id: 'perre', name: 'Perre', m: 1, role: 'perre', look: { skin: S('#d9a47e'), hair: '#6e665e', hairStyle: 'slick', jacket: 0xb8875a, shirt: 0x111111, pants: 0xe6dcc6, shoes: 0xf4f4f4, glasses: 'shades', wide: true } },
  { id: 'bente', name: 'Bente', m: 0, look: { skin: S('#f0c4a4'), hair: '#e0c48e', hairStyle: 'long', shirt: 0xf08a3a, stripes: 0xf6d860, pants: 0x7a9ac8, shoes: 0xf6f6f6, slim: true } },
  { id: 'samira', name: 'Samira', m: 0, look: { skin: S('#e2a888'), hair: '#2a1a12', hairStyle: 'ponytail', jacket: 0x1e1e24, shirt: 0xf4f4f4, pants: 0x1a1a1e, pantsSheen: true, shoes: 0xf4f4f4, chain: 0xe8c050, earrings: 0xe8c050, slim: true } },
  { id: 'jip', name: 'Jip', m: 0, look: { skin: S('#eebc98'), hair: '#6b3f26', hairStyle: 'bob', shirt: 0xf6ece0, collar: 0xffffff, skirt: 0xc49a72, pants: S('#eebc98'), shoes: 0x7a2a2a, earrings: 0xe8d8a0, slim: true } },
  { id: 'yana', name: 'Yana', m: 0, role: 'yana', look: { skin: S('#f0c8a8'), hair: '#18121a', hairStyle: 'bun', shirt: 0x151515, accent: 0x9dff3a, pants: 0x6b6f72, wide: true, shoes: 0x111111, soles: 0x2a2a2a, earrings: 0xd8dce0, slim: true } },
  { id: 'rein', name: 'Rein', m: 1, look: { skin: S('#eab896'), hair: '#d8bf86', beard: '#c0a070', shirt: 0x2f6f8a, sweater: 0x8a4a9a, pants: 0x30333a, tall: true, buff: true } },
  { id: 'tom', name: 'Tom', m: 1, look: { skin: S('#c98a5e'), hair: '#2a1a12', hat: { type: 'cap', color: 0x1a1a1e }, beard: '#3a2418', jacket: 0x2a3a6a, shirt: 0xf2f0ea, pants: 0x1c1c20, wide: true, shoes: 0xe8e4da } },
  { id: 'rob', name: 'Rob', m: 1, look: { skin: S('#e8b090'), hair: '#a07850', beard: '#a07862', shirt: 0x4a6a9a, stripes: 0x8aa8d0, pants: 0x3a4a68, shoes: 0xf2f2f2 } },
  { id: 'sjoerd', name: 'Sjoerd', m: 1, look: { skin: S('#f0c09c'), hair: '#5a3e28', glasses: true, chin: true, shirt: 0x6a7a8a, pants: 0x3a4a62, shoes: 0x2a2a2a, tall: true, slim: true } },
  { id: 'erifili', name: 'Erifili', m: 0, look: { skin: S('#f2d6c2'), hair: '#120c0c', hairStyle: 'braids', shirt: 0x141414, collar: 0xf8f8f8, skirt: 0x141414, pants: 0x1a1a1a, shoes: 0x0c0c0c, soles: 0x2a2a2a, slim: true } },
  { id: 'sem', name: 'Sem', m: 1, role: 'drifter', look: { skin: S('#c99a72'), hair: '#1e140e', hat: { type: 'beanie', color: 0xd46a2a }, glasses: true, beard: '#2a1a12', shirt: 0x5a7a4a, pants: 0xb8a07a, shoes: 0xe86a2a, soles: 0x2a2a2a } },
  { id: 'geri', name: 'Geri', m: 1, look: { skin: S('#e6bfa2'), hair: '#1e1410', hairStyle: 'long', beard: '#2a1c14', shirt: 0x141416, pants: 0x121214, shoes: 0x0e0e0e, scarf: [0xff3a7a, 0x2ad0ff, 0xffd23a] } },
  { id: 'joep', name: 'Joep', m: 1, look: { skin: S('#e2b49a'), hair: '#2a1d16', hairStyle: 'buzz', beard: '#6a5446', shirt: 0xeeeee8, pants: 0x2a2d35, tall: true, buff: true } },
  { id: 'aurelion', name: 'Aurelion', m: 1, look: { skin: S('#c89070'), hair: '#1a1210', hairStyle: 'slick', beard: '#2a1a14', jacket: 0x2a2a30, shirt: 0xe8e0d0, pants: 0xb8a890, shoes: 0x5a3a24 } },
  { id: 'quirine', name: 'Quirine', m: 0, look: { skin: S('#f3c9a8'), hair: '#d8b070', hairStyle: 'ponytail', shirt: 0xf2c84a, pants: 0x6a8ac0, shoes: 0xf4f4f4, slim: true } },
  { id: 'denise', name: 'Denise', m: 0, look: { skin: S('#d29a72'), hair: '#5a3a22', hairStyle: 'long', shirt: 0xe2507a, pants: 0xf0ece4, shoes: 0xc89a6a, earrings: 0xe8c050, slim: true } },
  { id: 'liselot', name: 'Liselot', m: 0, role: 'yoga', look: { skin: S('#efc3a0'), hair: '#d8b070', hairStyle: 'bun', shirt: 0xe86aa0, pants: 0x2a9a9a, shoes: 0xf0f0f0, slim: true } },
  { id: 'enzo', name: 'Enzo', m: 1, look: { skin: S('#dcaa88'), hair: '#1e1a22', hairStyle: 'short', glasses: true, beard: '#2a1a16', shirt: 0x8a8c90, pants: 0xc8b89a, shoes: 0xf6f6f6 } },
  { id: 'owen', name: 'Owen', m: 1, role: 'owen', look: { skin: S('#ecb994'), hair: '#5a3e2a', hairStyle: 'curly', jacket: 0x8a2222, shirt: 0x161616, pants: 0x1a1a1e, wide: true, shoes: 0x161616, soles: 0xf2f2f2, chain: 0xc8ccd0 } },
  { id: 'kiara', name: 'Kiara', m: 0, role: 'chef', look: { skin: S('#c48a62'), hair: '#2a1a12', hairStyle: 'buzz', hat: { type: 'chef', color: 0xf8f8f8 }, shirt: 0xf4f4f0, apron: 0x2a2a2a, pants: 0x2a2a2a, shoes: 0x1a1a1a, earrings: 0xe8c050 } },
  { id: 'kris', name: 'Kris', m: 1, look: { skin: S('#f1c6a2'), hair: '#f1c6a2', hairStyle: 'bald', jacket: 0x161618, shirt: 0x222226, pants: 0x1e1e22, shoes: 0x121212, buff: true } },
  { id: 'joe', name: 'Joe', m: 1, look: { skin: S('#e8bea0'), hair: '#e4e0d8', beard: '#e4e0d8', hat: { type: 'beanie', color: 0xd02a22 }, shirt: 0x8ab8d8, pants: 0x8ab8d8, shoes: 0xe8e8e8 } },
  { id: 'luka', name: 'Luka', m: null, look: { skin: S('#e4b08a'), hair: '#3a2a20', hairStyle: 'curly', jacket: 0x4a5a3a, shirt: 0xe8e0d0, pants: 0x2a2a2e, wide: true, shoes: 0xd8d0c0, chain: 0xc8ccd0 } },
];

// ------------------------------------------------------------ the LED ticker: random things people in the office say
const TICKER = [[null, CHAT], [null, CHAT], ['perre', DEBATE], ['daan', CALL], ['daan', DAP], ['daan', ["Ayyy! What's up, my guy?"]],
  ['kiara', CLEANING], ['liselot', YOGA_LINES], ['owen', SMASH_LINES],
  ...Object.entries(PERSONA).map(([id, p]) => [id, p.talk])];
export function tickerLine() {
  const [id, lines] = pick(TICKER), def = id ? CREW.find((d) => d.id === id) : pick(CREW);
  return `${def.name.toUpperCase()}: ${pick(lines)}`;
}

// ------------------------------------------------------------ schedules (in-game clock + calendar), from the character sheet
// ALL_IN: debug switch, everybody in all the time (ignores the schedules below)
export const ALL_IN = false;
const wd = (d) => d.getDay();                                  // 0 = Sunday
const weekday = (d) => wd(d) >= 1 && wd(d) <= 5;
const jit = (d, key, amt) => (hash(dayKey(d) + key) - 0.5) * amt;   // a little daily wobble on arrival/leaving times
const someDays = (d, key, n) => [1, 2, 3, 4, 5].map((x) => [hash(weekKey(d) + key + x), x]).sort((a, b) => a[0] - b[0]).slice(0, n).some((p) => p[1] === wd(d));
// Liselot's morning yoga: Wednesday or Thursday (decided per week), 7:45 - 9:30
export const yogaDay = (d) => (hash(weekKey(d) + 'lis') < 0.5 ? 3 : 4);
export const yogaNow = (d) => wd(d) === yogaDay(d) && hours(d) >= 7.75 && hours(d) < 9.5;
const YOGIS = ['joep', 'enzo', 'rob', 'bente', 'daan', 'yana'];   // the regulars in her class (when they're in that day)
function yanaDay(d) {   // two days a week between Tuesday and Friday, mostly Wednesday and Thursday
  const r = hash(weekKey(d) + 'yana');
  const pairs = [[3, 4, 0.45], [2, 3, 0.15], [4, 5, 0.15], [2, 4, 0.1], [3, 5, 0.1], [2, 5, 0.05]];
  let acc = 0, days = pairs[0];
  for (const p of pairs) { acc += p[2]; if (r < acc) { days = p; break; } }
  return wd(d) === days[0] || wd(d) === days[1];
}
// days: which days they come in; a / b: arrive / leave (hours); gaps: [from, to] they're out (meetings, gym, walks)
const HOURS = {
  daan: { a: 9, b: 17.33, gaps: (d) => [[13.75 + hash(dayKey(d) + 'd1') * 0.5, 17 + hash(dayKey(d) + 'd2') * 0.1]] },   // meeting at 2, pops back at 5 for 20 min
  perre: { days: (d) => someDays(d, 'perre', 2), a: 12, b: 16 },
  bente: { days: (d) => [1, 2, 4].includes(wd(d)), a: 9.5, b: 17.5 },                     // not on Wednesday or Friday
  samira: { a: 9.5, b: 17.5 }, jip: { a: 9.5, b: 17.5 }, quirine: { a: 9.25, b: 17.5 }, denise: { a: 9.5, b: 17.5 },
  yana: { days: yanaDay, a: 9.75, b: 16.75 },
  rein: { a: 9.0, b: 17.5, gaps: () => [[13.5, 13.85]] },                                 // the after-lunch walk with Joep and Frietje
  tom: { a: 9.0, b: 17.5 },
  rob: { days: (d) => someDays(d, 'rob', 3), a: 9.5, b: 17.5 },
  sjoerd: { a: 10, b: 18.25 },
  erifili: { days: (d) => wd(d) === 4 || wd(d) === 5, a: 9.5, b: 17.5 },                  // Thursday and Friday
  sem: { days: (d) => someDays(d, 'sem', 3), a: (d) => 10 + hash(dayKey(d) + 'sem') * 4, len: 3.5 },
  geri: { a: 10, b: 18.25 },
  joep: { a: 8.5, b: 16, gaps: () => [[13.5, 13.85]] },
  aurelion: { days: (d) => someDays(d, 'aur', 2), a: 10, b: 17 },
  liselot: { days: (d) => wd(d) === yogaDay(d), a: 7.75, b: 9.5, exact: true },             // ONLY there for the yoga class
  enzo: { a: 9, b: 18 },
  owen: { a: 9.25, b: 17.92 },
  kiara: { a: 11.83, b: 14, exact: true },                                                 // in at 11:50, lunch at 12:50, gone around 2
  kris: { a: 10, b: 19 },
  joe: { a: 11, b: 19.5 },
  luka: { days: (d) => someDays(d, 'luka', 4), a: 9.5, b: 18, gaps: (d) => (hash(dayKey(d) + 'gym') < 0.5 ? [[15 + hash(dayKey(d) + 'g2'), 16.5 + hash(dayKey(d) + 'g2')]] : []) },   // the gym, every other day or so
};
function scheduleFor(def) {
  const id = def.id, o = HOURS[id];
  if (ALL_IN || !o) return () => true;
  return (d) => {
    if (!weekday(d) || (o.days && !o.days(d))) return false;
    const h = hours(d);
    let a = typeof o.a === 'function' ? o.a(d) : o.a, b = o.len ? a + o.len : o.b;
    if (!o.exact) { a += jit(d, id + 'a', 0.35); b += jit(d, id + 'b', 0.45); }
    if (YOGIS.includes(id) && wd(d) === yogaDay(d)) a = Math.min(a, 7.75);              // yoga regulars come in early for the class
    if (h < a || h >= b) return false;
    for (const [g0, g1] of o.gaps ? o.gaps(d) : []) if (h >= g0 && h < g1) return false;
    return true;
  };
}

// ------------------------------------------------------------
export function createCrew({ scene, world, WORKERS, hooks = {} }) {
  const colliders = world.colliders;
  // --- straight-line check against the collision boxes (ignores boxes the endpoints sit in, e.g. a sofa seat)
  function segClear(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    for (const c of colliders) {
      const minX = c.minX + 0.06, maxX = c.maxX - 0.06, minZ = c.minZ + 0.06, maxZ = c.maxZ - 0.06;
      if (minX >= maxX || minZ >= maxZ) continue;
      const inA = ax > minX && ax < maxX && az > minZ && az < maxZ, inB = bx > minX && bx < maxX && bz > minZ && bz < maxZ;
      if (inA || inB) continue;
      let t0 = 0, t1 = 1;
      const slab = (p, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) return p > lo && p < hi;
        let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); return t0 < t1;
      };
      if (slab(ax, dx, minX, maxX) && slab(az, dz, minZ, maxZ)) return false;
    }
    return true;
  }
  function nearestNode(x, z) {
    const list = Object.keys(NODES).map((k) => [k, Math.hypot(NODES[k][0] - x, NODES[k][1] - z)]).sort((a, b) => a[1] - b[1]);
    for (const [k] of list) if (segClear(x, z, NODES[k][0], NODES[k][1])) return k;
    return list[0][0];
  }
  // --- grid pathfinding: 0.2 m cells, every collision box grown by a body radius, so nobody walks through desks or walls
  const G = { x0: -7.6, z0: -26.2, cs: 0.2 };
  G.w = Math.ceil((9.4 - G.x0) / G.cs); G.h = Math.ceil((11.2 - G.z0) / G.cs);
  const blocked = new Uint8Array(G.w * G.h);
  const PAD = 0.2;
  for (const c of colliders) {   // a cell is blocked when its centre lies inside the grown box
    const i0 = Math.max(0, Math.ceil((c.minX - PAD - G.x0) / G.cs - 0.5)), i1 = Math.min(G.w - 1, Math.floor((c.maxX + PAD - G.x0) / G.cs - 0.5));
    const j0 = Math.max(0, Math.ceil((c.minZ - PAD - G.z0) / G.cs - 0.5)), j1 = Math.min(G.h - 1, Math.floor((c.maxZ + PAD - G.z0) / G.cs - 0.5));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) blocked[j * G.w + k] = 1;
  }
  const cellOf = (x, z) => [Math.max(0, Math.min(G.w - 1, Math.floor((x - G.x0) / G.cs))), Math.max(0, Math.min(G.h - 1, Math.floor((z - G.z0) / G.cs)))];
  const centre = (i, j) => [G.x0 + (i + 0.5) * G.cs, G.z0 + (j + 0.5) * G.cs];
  const isBlocked = (x, z) => { const [i, j] = cellOf(x, z); return blocked[j * G.w + i] === 1; };
  function nearestFree(i, j) {
    if (!blocked[j * G.w + i]) return [i, j];
    for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const a = i + di, b = j + dj;
      if (a >= 0 && b >= 0 && a < G.w && b < G.h && !blocked[b * G.w + a]) return [a, b];
    }
    return [i, j];
  }
  // clear straight line? (the bits right next to either end may sit in a chair or a desk edge: those are ignored)
  function los(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.08);
    for (let k = 1; k < n; k++) {
      const t = k / n, d0 = t * L, d1 = L - d0;
      if (d0 < 0.3 || d1 < 0.3) continue;
      if (isBlocked(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }
  function astar(s0, g0) {
    const N = G.w * G.h, gS = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const heap = [], push = (f, v) => { heap.push([f, v]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const S = s0[1] * G.w + s0[0], T = g0[1] * G.w + g0[0];
    const hfun = (v) => { const dx = Math.abs(v % G.w - g0[0]), dz = Math.abs(((v / G.w) | 0) - g0[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    gS[S] = 0; push(hfun(S), S);
    while (heap.length) {
      const [, u] = pop(); if (done[u]) continue; done[u] = 1; if (u === T) break;
      const ui = u % G.w, uj = (u / G.w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ui + di, b = uj + dj; if (a < 0 || b < 0 || a >= G.w || b >= G.h) continue;
        const v = b * G.w + a; if (blocked[v] || done[v]) continue;
        if (di && dj && (blocked[uj * G.w + a] || blocked[b * G.w + ui])) continue;   // no squeezing diagonally past corners
        const ng = gS[u] + (di && dj ? 1.414 : 1);
        if (ng < gS[v]) { gS[v] = ng; from[v] = u; push(ng + hfun(v), v); }
      }
    }
    if (from[T] === -1 && S !== T) return null;
    const cells = []; for (let v = T; v !== -1; v = from[v]) cells.unshift(centre(v % G.w, (v / G.w) | 0));
    return cells;
  }
  // points between a and b (b itself not included)
  function route(ax, az, bx, bz) {
    if (los(ax, az, bx, bz)) return [];
    const cells = astar(nearestFree(...cellOf(ax, az)), nearestFree(...cellOf(bx, bz)));
    if (!cells) return [];
    const pts = [[ax, az], ...cells, [bx, bz]], out = [];
    let k = 0;
    while (k < pts.length - 1) {         // pull the string: skip every corner we can see past
      let j = pts.length - 1;
      while (j > k + 1 && !los(pts[k][0], pts[k][1], pts[j][0], pts[j][1])) j--;
      if (j < pts.length - 1) out.push(pts[j]);
      k = j;
    }
    return out;
  }

  // --- speech bubbles (pixel-styled DOM labels that follow the head)
  const bubbleLayer = document.getElementById('bubbles');
  function makeBubble() { const el = document.createElement('div'); el.className = 'bubble'; el.style.display = 'none'; bubbleLayer.appendChild(el); return el; }

  // --- build everyone
  const npcs = [];
  const byId = {};
  for (const def of CREW) {
    const av = buildAvatar({ ...def.look, shadow: false });
    const s = def.m === 1 ? 1.0 : def.m === 0 ? 0.95 : 0.97;
    av.root.scale.setScalar(s * (0.98 + hash(def.id) * 0.05));
    av.root.visible = false; scene.add(av.root);
    const home = def.role === 'chef' ? { ...CLEAN[0] } : def.role === 'yoga' ? YOGA : SEATS[def.id] ?? COFFEE;
    const n = { def, id: def.id, name: def.name, av, x: DOOR.x, z: DOOR.z, yaw: 0, speed: 0, here: false, leaving: false, plan: [], step: null, t: 0,
      at: null, home, sched: scheduleFor(def), work: { x: home.x, z: home.z, active: false }, bubble: makeBubble(), sayT: 0, armsO: null, armsOT: 0, held: 0, faceT: 0, busy: false };
    WORKERS.push(n.work);
    // Yana works on her own laptop (her office PC stays off)
    if (def.role === 'yana') {
      const lap = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), new THREE.MeshLambertMaterial({ color: 0xbfc3c8 }));
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.23, 0.015), new THREE.MeshLambertMaterial({ color: 0xbfc3c8 }));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19), new THREE.MeshBasicMaterial({ color: 0x9dd8ff }));
      lid.position.set(0, 0.11, -0.12); lid.rotation.x = -0.25; scr.position.set(0, 0.11, -0.108); scr.rotation.x = -0.25;
      lap.add(base, lid, scr); lap.visible = false; scene.add(lap);
      n.laptop = lap; n.laptopScr = scr.material;
    }
    npcs.push(n); byId[def.id] = n;
  }

  // --- plan helpers
  const facing = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
  function goTo(n, spot, o = {}) {
    const pts = [];
    let sx = n.x, sz = n.z;
    if (n.at && n.at.via) for (const p of [...n.at.via].reverse()) { pts.push(p); [sx, sz] = p; }
    const entry = spot.via ? spot.via[0] : [spot.x, spot.z];
    pts.push(...route(sx, sz, entry[0], entry[1]), entry);
    if (spot.via) pts.push(...spot.via.slice(1), [spot.x, spot.z]);
    return { go: pts, spot, arms: o.arms, speed: o.speed };
  }
  const stay = (spot, dur, o = {}) => ({ wait: dur, at: spot, pose: spot?.sit ? 'sit' : 'stand', ...o });
  function say(n, text, dur = 2.8) {
    n.bubble.textContent = text; n.sayT = dur;
    if (n.id === 'joe' && /fuck/i.test(text) && byId.kris?.here && Math.random() < 0.6) byId.kris.laughT = rnd(0.8, 1.6);
  }
  function interrupt(n, step) {
    if (n.step) { if (n.step.wait !== undefined) n.step.wait = Math.max(0.5, n.step.wait - n.t); n.plan.unshift(n.step); }
    n.plan.unshift(step); n.step = null;
  }
  const seated = (n) => n.step && n.step.wait !== undefined && n.step.at === n.home && n.home.sit;
  const present = () => npcs.filter((m) => m.here && !m.leaving);

  // --- decide what to do next (called when someone runs out of plan)
  function think(n, now) {
    const role = n.def.role;
    const atHome = n.at === n.home;
    if (role === 'chef') {
      const h = hours(now), today = dayKey(now);
      if (h >= 12.83 && n.served !== today) { n.served = today; n.plan.push(stay(n.at || CLEAN[0], 3, { arms: 'dap', start: () => say(n, 'LUNCH IS SERVED!', 4) })); return; }
      if (h < 12.83) { const spot = pick(CLEAN.filter((c) => c !== n.at)); n.plan.push(goTo(n, spot), stay(spot, rnd(7, 14), { arms: 'wipe', start: () => say(n, pick(['Chop chop!', 'Smells good, right?', 'Almost ready!', 'Who ate the croutons?'])) })); return; }
      if (Math.random() < 0.22 && act(n, 'water', [])) return;
      const spot = pick(CLEAN.filter((c) => c !== n.at));
      if (Math.random() < 0.18) { n.plan.push(goTo(n, COFFEE), stay(COFFEE, rnd(5, 9), { arms: 'none', start: () => say(n, pick(['Coffee, anyone?', 'Break time.', 'Mmm.'])) })); return; }
      n.plan.push(goTo(n, spot), stay(spot, rnd(7, 15), { arms: 'wipe', tick: (dt) => { if (Math.random() < dt * 0.06) say(n, pick(CLEANING)); } }));
      return;
    }
    if (role === 'yoga') {
      const h = hours(now);
      if (!atHome) { n.plan.push(goTo(n, YOGA)); return; }
      n.plan.push(stay(YOGA, rnd(6, 10), { arms: Math.random() < 0.6 ? 'yoga' : 'none', start: () => say(n, pick(YOGA_LINES)) }));
      return;
    }
    if (YOGIS.includes(n.id) && yogaNow(now) && byId.liselot.here) {        // Liselot's class around the lunch table
      const spot = n.yogaSpot && n.at === n.yogaSpot ? n.yogaSpot : yogaSpot(n);
      if (spot) { n.plan.push(goTo(n, spot), stay(spot, rnd(6, 10), { arms: Math.random() < 0.6 ? 'yoga' : 'none', until: () => !yogaNow(lastNow) })); return; }
    } else n.yogaSpot = null;
    if (!atHome) { n.plan.push(goTo(n, n.home), stay(n.home, rnd(20, 60), { arms: 'type', work: role !== 'yana' })); return; }
    const r = Math.random();
    {                                            // mostly at the desk, doing their thing from the character sheet now and then
      const h = hours(now), today = dayKey(now);
      if (n.id === 'tom' && h < 9.5 && n.journal !== today) { n.journal = today; if (act(n, 'journal', [])) return; }        // journaling 9:00 - 9:30
      if (n.id === 'enzo' && h >= 10.25 && h < 11.25 && n.lunchCount !== today) { n.lunchCount = today; if (act(n, 'lunchcount', [])) return; }   // ~10:30
      if (n.id === 'kris' && h >= 12.3 && h < 12.8 && byId.kiara.here && n.prep !== today) { n.prep = today; if (act(n, 'krisprep', [])) return; }
      if (Math.random() < 0.06) { n.plan.push(goTo(n, COFFEE), stay(COFFEE, rnd(5, 9), { start: () => say(n, pick(['Coffee!', 'Need. Coffee.', 'Another one...', 'Is there oat milk?'])) })); return; }
      const pr = PERSONA[n.id];
      if (pr?.acts) {
        let q = Math.random();
        for (const [w, name, ...args] of pr.acts) { if (q < w) { if (act(n, name, args)) return; break; } q -= w; }
      }
      if (r < 0.12) {
        const t = present().filter((m) => m !== n && seated(m) && !m.busy && m.home.via && Math.hypot(m.x - n.x, m.z - n.z) < 4.5);
        if (t.length) { chatWith(n, pick(t), CHAT, rnd(6, 11)); return; }
      }
      n.plan.push(stay(n.home, rnd(25, 70), { arms: 'type', work: role !== 'yana', tick: mutterTick(n) }));
      return;
    }
  }
  // ------------------------------------------------------------ persona activities
  const free = (n, m) => m !== n && m.here && !m.leaving && seated(m) && !m.busy && m.home.via;
  const shuffled = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  function mutterTick(n) {
    const pr = PERSONA[n.id];
    if (!pr?.mutter) return undefined;
    return (dt) => { if (n.sayT <= 0 && Math.random() < dt * (pr.mutterRate || 0.022)) say(n, pick(pr.mutter)); };
  }
  function callWalk(n) {                    // on a call, pacing the meeting room
    const legs = 2 + (Math.random() * 4 | 0);
    n.plan.push(goTo(n, MEET_A, { arms: 'phone' }));
    for (let i = 0; i < legs; i++) {
      const tgt = i % 2 ? MEET_A : MEET_B;
      n.plan.push({ go: [[tgt.x, tgt.z]], spot: tgt, arms: 'phone', speed: 0.9, start: () => { if (Math.random() < 0.7) say(n, pick(CALL)); } });
      n.plan.push(stay(tgt, rnd(1.5, 4), { arms: 'phone', start: () => say(n, pick(CALL)) }));
    }
  }
  function smokeBreak(n) {
    const spot = SMOKE_SPOTS.find((q) => !q.by || !q.by.here || q.by.at !== q && q.by.step?.spot !== q);
    if (!spot) return false;
    spot.by = n;
    let wisp = 0, exhaled = -1;
    n.plan.push(goTo(n, spot));
    n.plan.push(stay(spot, rnd(25, 40), {
      arms: 'smoke',
      tick: (dt, t) => {
        const cyc = Math.floor(t / 4.5), ph = t % 4.5;
        n.av.smokeUp = ph > 0.5 && ph < 1.9;
        if ((wisp -= dt) <= 0) { wisp = 0.3; hooks.onPuff?.(n.av, false, n.yaw); }
        if (ph > 2.3 && exhaled !== cyc) { exhaled = cyc; hooks.onPuff?.(n.av, true, n.yaw); }
        if (n.sayT <= 0 && Math.random() < dt * 0.03) say(n, pick(['Ahh.', 'Cold out, huh.', 'One more and then back.', 'Nice.']));
      },
      end: () => { n.av.smokeUp = false; spot.by = null; },
    }));
    return true;
  }
  function act(n, name, args) {
    const p = present();
    switch (name) {
      case 'call': callWalk(n); return true;
      case 'debate': {
        const t = p.filter((m) => ['jip', 'bente', 'samira'].includes(m.id) && free(n, m));
        if (!t.length) return false; chatWith(n, pick(t), DEBATE, rnd(12, 20)); return true;
      }
      case 'wander': { const w = pick(WANDER); n.plan.push(goTo(n, w, { speed: 1.5 }), stay(w, rnd(4, 9))); return true; }
      case 'yap': {
        const [ids, lines] = args, t = p.filter((m) => ids.includes(m.id) && free(n, m));
        if (!t.length) return false; chatWith(n, pick(t), lines, rnd(10, 18)); return true;
      }
      case 'rounds': case 'lunchcount': {   // a little tour past a few desks: would-you-rather questions, or Enzo counting heads for lunch
        const t = shuffled(p.filter((m) => free(n, m))).slice(0, 3 + (name === 'lunchcount' ? 1 : 0));
        if (!t.length) return false;
        const lines = name === 'rounds' ? { a: args[0], b: args[1] }
          : { a: ['Lunch count! You in?', 'Lunch today?', 'Counting heads for lunch!'], b: ['In!', 'Yes please.', 'What is it?', 'Always.', 'Not today.'] };
        for (const m of t) chatWith(n, m, lines, rnd(4.5, 6));
        return true;
      }
      case 'summon': {                       // Sjoerd calls someone over to see his screen... then mostly talks to himself
        const [ids, lines] = args, t = p.filter((m) => ids.includes(m.id) && free(n, m));
        if (!t.length) return false;
        const m = pick(t), dur = rnd(10, 16);
        say(n, 'Hey! Come look at this!');
        m.plan = []; m.step = null;
        chatWith(m, n, { a: ['Oh?', 'Hm.', 'Okay...', 'Right.', 'Cool, cool.'], b: lines }, dur);
        n.plan.push(stay(n.home, dur + 2, { arms: 'type', work: true }));
        return true;
      }
      case 'techq': {                        // Erifili, out of nowhere, very technical
        const t = p.filter((m) => ['owen', 'geri', 'rein', 'sjoerd', 'joep', 'sem'].includes(m.id) && free(n, m));
        if (!t.length) return false; chatWith(n, pick(t), { a: TECH_Q, b: TECH_A }, rnd(6, 9)); return true;
      }
      case 'smoke': {                        // out to the tree; Luka always asks if someone wants to join
        const buddies = p.filter((m) => (args[0] || []).includes(m.id) && free(n, m));
        if (!smokeBreak(n)) return false;
        if (buddies.length && Math.random() < 0.6) {
          const b = pick(buddies);
          say(n, 'Cig?'); b.plan = []; b.step = null;
          b.plan.push(stay(b.home, 1.2, { arms: 'type', start: () => say(b, pick(['Yes.', 'Always.', 'Go on then.'])) }));
          smokeBreak(b);
        }
        return true;
      }
      case 'juke':                           // Geri changes the music on the iPad... then puts his own earpods in
        n.plan.push(goTo(n, JUKE), stay(JUKE, rnd(4, 6), { arms: 'dap', start: () => say(n, 'Banger.') }),
          goTo(n, n.home), stay(n.home, rnd(25, 50), { arms: 'type', work: true, start: () => say(n, '*pops his earpods in*') }));
        return true;
      case 'shake':
        n.plan.push(stay(n.home, rnd(4, 7), { arms: 'shake', start: () => say(n, pick(['Gains.', 'Shake shake shake.', 'Protein time.'])) }));
        return true;
      case 'guitar':                         // Owen on the green couch behind Enzo, playing the SG
        if (owen.busy) return false;
        n.plan.push(goTo(n, COUCH_B), stay(COUCH_B, rnd(25, 45), { arms: 'guitar', tick: (dt) => { if (n.sayT <= 0 && Math.random() < dt * 0.1) say(n, pick(['♪ dun dun DUN ♪', '♪ ~ ♪', '♪ wah wah ♪', 'Three chords and a dream.'])); } }));
        return true;
      case 'visitdom':                       // Owen swings by to see what Dom is up to
        n.plan.push(goTo(n, DOM_DESK), stay(DOM_DESK, 5, { arms: 'talk', start: () => {
          const near = lastP && Math.hypot(lastP.x - DOM_DESK.x, lastP.z - DOM_DESK.z) < 3;
          say(n, near ? "Yo Dom, what're you working on?" : "Huh. Dom's not at his desk.", 3);
        } }));
        return true;
      case 'journal':                        // Tom, journaling on his iPad on the couch
        n.plan.push(goTo(n, COUCH_A), stay(COUCH_A, rnd(20, 35), { arms: 'phone', start: () => say(n, '*journaling*') }));
        return true;
      case 'lunchprep':                      // Rein's eggs-and-avocado lunch (Frietje follows him like a shadow)
        n.plan.push({ fn: () => { if (dog.here && dog.state !== 'flee') { dog.state = 'follow'; dog.repath = 0; } } },
          goTo(n, COFFEE), stay(COFFEE, rnd(10, 16), { arms: 'wipe', start: () => say(n, 'Eggs. Avocado. Perfection.') }));
        return true;
      case 'water': {                        // Kiara waters the plants
        const [px, pz] = pick(PLANTS);
        let spot = null;
        for (let i = 0; i < 8 && !spot; i++) {
          const a = i / 8 * PI * 2, x = px + Math.cos(a) * 0.7, z = pz + Math.sin(a) * 0.7;
          if (freeSpot(x, z)) spot = { x, z, yaw: Math.atan2(-(px - x), -(pz - z)) };
        }
        if (!spot) return false;
        n.plan.push(goTo(n, spot), stay(spot, rnd(3, 5), { arms: 'dap', start: () => say(n, pick(['Drink up, little guy!', 'There you go!', 'Who is a thirsty plant?'])) }));
        return true;
      }
      case 'krisprep': {
        const spot = { x: COFFEE.x, z: COFFEE.z - 0.7, yaw: COFFEE.yaw };
        n.plan.push(goTo(n, spot), stay(spot, rnd(14, 20), { arms: 'wipe', start: () => say(n, 'Prepping my own lunch. Old habits!') }));
        return true;
      }
      case 'phone':
        n.plan.push(stay(n.home, rnd(15, 30), { arms: 'phone', tick: (dt) => { if (n.sayT <= 0 && Math.random() < dt * 0.12) say(n, pick([...CALL, ...PERSONA.kris.mutter])); } }));
        return true;
      case 'rant': {                         // Joe starts a conversation, doesn't let anyone talk, walks off
        const t = p.filter((m) => free(n, m) && Math.hypot(m.x - n.x, m.z - n.z) < 9);
        if (!t.length) return false; chatWith(n, pick(t), { a: JOE_RANT, b: null }, rnd(5, 8)); return true;
      }
      case 'phonebye':
        n.plan.push(stay(n.home, 3.5, { arms: 'phone', start: () => say(n, 'Mhm. Yea. Ok. Bye.') }));
        return true;
    }
    return false;
  }
  const yogaSpots = [];
  function yogaSpot(n) {        // mats in a ring around Liselot
    if (!yogaSpots.length) for (let k = 0; k < 12; k++) {
      const a = k / 12 * PI * 2, x = YOGA.x + Math.cos(a) * 1.2, z = YOGA.z + Math.sin(a) * 1.2;
      if (freeSpot(x, z) && !isBlocked(x, z)) yogaSpots.push({ x, z, yaw: Math.atan2(-(YOGA.x - x), -(YOGA.z - z)) });
    }
    const taken = new Set(npcs.filter((m) => m !== n && m.yogaSpot).map((m) => m.yogaSpot));
    n.yogaSpot = yogaSpots.find((q) => !taken.has(q)) || null;
    return n.yogaSpot;
  }
  function chatWith(n, m, lines, dur) {
    const v = m.home.via, lane = v[v.length - 1];
    const side = Math.sign(v[0][0] - lane[0]) || 1;
    const spot = { x: lane[0] + side * 0.5, z: lane[1], yaw: Math.atan2(-(m.x - lane[0] - side * 0.5), -(m.z - lane[1])), via: v.length > 1 ? [v[0]] : undefined };
    m.busy = true;
    let turn = 0, next = 0.4;
    n.plan.push(goTo(n, spot));
    n.plan.push(stay(spot, dur, {
      arms: 'talk',
      start: () => { m.held = dur + 1; },
      tick: (dt, t) => {
        if (t >= next) {
          next = t + rnd(1.8, 2.8);
          const who = turn++ % 2 ? m : n, ls = Array.isArray(lines) ? lines : who === n ? lines.a : lines.b;
          if (ls) say(who, pick(ls), 2.4); else if (who === n) say(n, pick(lines.a), 2.4);
        }
        m.armsO = 'talk'; m.armsOT = 0.3;
        const lk = byId.luka;     // Luka joins in with the most intrusive thing, very confidently
        if (lk && lk !== n && lk !== m && lk.here && lk.sayT <= 0 && Math.hypot(lk.x - n.x, lk.z - n.z) < 4 && Math.random() < dt * 0.05) say(lk, pick(LUKA_BUTT));
      },
      end: () => { m.busy = false; m.held = 0; },
    }));
  }

  // --- Frietje, Rein's windhond. Very anxious: she always slinks away from you - unless she's in her bed.
  const BED = { x: -0.8, z: -8.6 }, BED_VIA = [-1.5, -8.6];
  const dogAv = buildDog({ coat: 0xe2dfd6, white: 0xf6f4ee, patch: 0x9a948a });   // white with grey ticking (see her portrait)
  dogAv.root.visible = false; scene.add(dogAv.root);
  const dog = { av: dogAv, x: BED.x, z: BED.z, yaw: 0.8, yawT: 0.8, speed: 0, here: false, state: 'bed', path: [], goSpeed: 1, t: 0, calm: 0, rethink: 0, inBed: false, repath: 0 };
  const inRooms = (x, z) => (x > -6.0 && x < -0.35 && z > -21.8 && z < -0.75) || (x > 0.35 && x < 6.5 && z > -19.3 && z < -0.75);
  const freeSpot = (x, z) => inRooms(x, z) && !colliders.some((c) => x > c.minX - 0.18 && x < c.maxX + 0.18 && z > c.minZ - 0.18 && z < c.maxZ + 0.18);
  function dogTo(x, z, speed, state) { dog.path = [...route(dog.x, dog.z, x, z), [x, z]]; dog.goSpeed = speed; dog.state = state; dog.inBed = false; }
  function dogToBed() { dog.path = [...route(dog.x, dog.z, BED_VIA[0], BED_VIA[1]), BED_VIA, [BED.x, BED.z]]; dog.goSpeed = 1.15; dog.state = 'tobed'; dog.inBed = false; }
  function dogWander() {
    for (let i = 0; i < 20; i++) {
      const x = BED.x + rnd(-4.5, 2), z = BED.z + rnd(-4, 4);
      if (freeSpot(x, z)) { dogTo(x, z, 1.0, 'wander'); return; }
    }
    dogToBed();
  }
  function dogFlee(P) {        // dash to the spot furthest from Dominic that she can reach in a straight line
    let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      for (const r of [1.6, 2.6, 3.6]) {
        const x = dog.x + Math.cos(a) * r, z = dog.z + Math.sin(a) * r;
        if (!freeSpot(x, z) || !segClear(dog.x, dog.z, x, z)) continue;
        // never run past him: penalise paths that come close to Dominic
        const vx = x - dog.x, vz = z - dog.z, u = Math.max(0, Math.min(1, ((P.x - dog.x) * vx + (P.z - dog.z) * vz) / (vx * vx + vz * vz)));
        const pass = Math.hypot(dog.x + vx * u - P.x, dog.z + vz * u - P.z);
        const s = Math.hypot(x - P.x, z - P.z) * 1.5 - r * 0.15 - (pass < 1.0 ? 8 : 0) + Math.random() * 0.3;
        if (s > bs) { bs = s; best = [x, z]; }
      }
    }
    if (best) { dog.path = [best]; dog.goSpeed = 4.6; dog.state = 'flee'; dog.inBed = false; dog.calm = 0; }
  }
  function dogArrive(instant) {
    dog.here = true; dogAv.root.visible = true; dog.path = [];
    if (instant) { dog.x = BED.x; dog.z = BED.z; dog.state = 'bed'; dog.inBed = true; dog.t = rnd(5, 60); dog.yaw = dog.yawT = 0.8; }
    else { dog.x = DOOR.x + 0.45; dog.z = DOOR.z; dog.state = 'follow'; dog.inBed = false; }
  }
  function dogUpdate(dt, P, playing) {
    const rein = byId.rein;
    if (!dog.here) return;
    if (!rein.here) { dog.here = false; dogAv.root.visible = false; return; }
    const dx = P.x - dog.x, dz = P.z - dog.z, dD = Math.hypot(dx, dz);
    dog.rethink -= dt; dog.repath -= dt;
    if (dD > 3.8) dog.calm += dt;
    // too close? off she goes (her bed is the one place she feels safe)
    if (playing && !dog.inBed && dD < 2.3 && dog.rethink <= 0) { dog.rethink = 0.45; if (dog.state !== 'flee' || dD < 1.6) dogFlee(P); }
    // follow Rein in (and out)
    if ((dog.state === 'follow' || rein.leaving) && dog.state !== 'flee' && dog.repath <= 0) {
      dog.repath = 0.6;
      if (rein.leaving) dog.state = 'follow';
      if (!rein.leaving && seated(rein)) dogToBed();
      else {
        const [fx, fz] = facing(rein.yaw), tx = rein.x - fx * 0.7, tz = rein.z - fz * 0.7;
        if (Math.hypot(tx - dog.x, tz - dog.z) > 0.5) { dog.path = [...route(dog.x, dog.z, tx, tz), [tx, tz]]; dog.goSpeed = rein.speed > 0.1 ? rein.speed * 1.1 : 1.2; }
      }
    }
    // walk
    dog.speed = 0;
    if (dog.path.length) {
      const p = dog.path[0], ex = p[0] - dog.x, ez = p[1] - dog.z, d = Math.hypot(ex, ez);
      if (d < 0.05) dog.path.shift();
      else { const st = Math.min(d, dog.goSpeed * dt); dog.x += ex / d * st; dog.z += ez / d * st; dog.speed = dog.goSpeed; dog.yawT = Math.atan2(-ex, -ez); }
      if (!dog.path.length) {   // arrived
        if (dog.state === 'tobed') { dog.state = 'bed'; dog.inBed = true; dog.t = rnd(30, 90); dog.yawT = 0.8; }
        else if (dog.state === 'flee') { dog.state = 'wary'; }
        else if (dog.state === 'wander') { dog.state = 'sniff'; dog.t = rnd(3, 7); }
      }
    } else {
      dog.t -= dt;
      if (dog.state === 'bed' && dog.t <= 0 && seated(rein) && Math.random() < 0.5) dogWander();
      else if (dog.state === 'bed' && dog.t <= 0) dog.t = rnd(20, 60);
      else if (dog.state === 'sniff' && dog.t <= 0) { if (Math.random() < 0.5) dogToBed(); else dogWander(); }
      else if (dog.state === 'wary') {   // keep an eye on him; once he's gone for a bit, back to bed
        dog.yawT = Math.atan2(dx, dz);   // half turned away, peeking back
        if (dog.calm > 2.5) { if (rein.leaving) dog.state = 'follow'; else if (Math.hypot(P.x - BED.x, P.z - BED.z) > 3) dogToBed(); else if (dog.calm > 6) { dog.calm = 0; dogWander(); } }
      }
    }
    // look and feel
    let d = dog.yawT - dog.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); dog.yaw += d * Math.min(1, dt * (dog.speed > 2 ? 14 : 8));
    if (dog.inBed) { dog.x += (BED.x - dog.x) * Math.min(1, dt * 6); dog.z += (BED.z - dog.z) * Math.min(1, dt * 6); }
    let look = 0;
    if (dog.inBed && dD < 3.2) { const want = Math.atan2(-dx, -dz); look = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(want - dog.yaw), Math.cos(want - dog.yaw)))); }
    dogAv.lying = dog.inBed; dogAv.look = look;
    dogAv.anxious = dog.inBed ? 0 : Math.max(0, Math.min(1, (5.5 - dD) / 3));
    dogAv.root.position.set(dog.x, 0, dog.z); dogAv.root.rotation.y = dog.yaw;
    dogAv.animate(dt, dog.speed);
  }

  // --- the Owen x Smash Bros. challenge
  const smash = { phase: 'idle', t: 0, next: 0, cool: 0 };
  const owen = byId.owen;
  function smashToSofa() {
    owen.plan = []; owen.step = null; owen.busy = true; smash.phase = 'walk'; smash.t = 0;
    owen.plan.push(stay(owen.at || owen.home, 1.1, { arms: 'none', start: () => say(owen, "...oh, it's ON.") }));
    owen.plan.push(goTo(owen, SOFA_OWEN, { speed: 1.7 }));
    owen.plan.push({ fn: () => { smash.phase = 'waiting'; smash.t = 0; say(owen, 'Grab a controller, Dom!', 3.5); } });
    owen.plan.push(stay(SOFA_OWEN, 1e9, { arms: 'game', until: () => smash.phase === 'ending' && smash.t > 2.6 }));
    owen.plan.push({ fn: () => { smash.phase = 'idle'; smash.cool = 15; owen.busy = false; } });
  }
  function endSmash(line) { smash.phase = 'ending'; smash.t = 0; say(owen, line, 3); hooks.onSmashEnd?.(); }

  // --- arrive / leave
  function arrive(n, instant) {
    if (n.id === 'rein') dogArrive(instant);
    n.here = true; n.leaving = false; n.av.root.visible = true; n.plan = []; n.step = null; n.at = null;
    if (instant) {
      const h = n.home;
      n.x = h.x; n.z = h.z; n.yaw = h.yaw; n.at = h;
      n.plan.push(stay(h, rnd(3, 40), { arms: n.def.role === 'chef' ? 'wipe' : n.def.role === 'yoga' ? 'yoga' : 'type', work: !!h.sit && n.def.role !== 'yana' }));
    } else { n.x = DOOR.x; n.z = DOOR.z; n.yaw = 0; }
  }
  function leave(n) {
    n.leaving = true;
    if (n === owen && smash.phase !== 'idle') { if (smash.phase === 'playing') hooks.onSmashEnd?.(); smash.phase = 'idle'; owen.busy = false; }
    n.plan = [goTo(n, { x: DOOR.x, z: DOOR.z, yaw: PI }), { fn: () => { n.here = false; n.av.root.visible = false; n.work.active = false; n.bubble.style.display = 'none'; } }];
    n.step = null;
  }

  // --- per-frame step runner
  function runStep(n, dt, now) {
    if (!n.step) {
      n.step = n.plan.shift() || null; n.t = 0;
      if (!n.step) {
        if (n.here && !n.leaving) think(n, now);
        else if (n.here && n.leaving) leave(n);   // something interrupted the walk out (a chat, a dap, Dom): head for the door again
        return;
      }
      if (n.step.fn) { n.step.fn(); n.step = null; return; }
      if (n.step.go) n.step.i = n.step.i ?? 0;
      if (n.step.start && !n.step._s) { n.step._s = true; n.step.start(); }
    }
    const s = n.step; n.t += dt;
    if (s.go) {
      n.at = null; n.work.active = false;
      n.av.pose = 'stand'; n.av.arms = s.arms ?? 'none';
      const p = s.go[s.i];
      if (!p) { if (s.spot) { n.yawT = s.spot.yaw; n.at = s.spot; } n.step = null; n.speed = 0; return; }
      const dx = p[0] - n.x, dz = p[1] - n.z, d = Math.hypot(dx, dz);
      const v = s.speed ?? 1.3;
      if (d < 0.06) { s.i++; return; }
      const stepLen = Math.min(d, v * dt);
      n.x += dx / d * stepLen; n.z += dz / d * stepLen; n.speed = v;
      n.yawT = Math.atan2(-dx, -dz);
    } else if (s.wait !== undefined) {
      const sp = s.at;
      if (sp) { n.at = sp; n.x += (sp.x - n.x) * Math.min(1, dt * 10); n.z += (sp.z - n.z) * Math.min(1, dt * 10); if (sp.yaw !== undefined) n.yawT = sp.yaw; }
      n.speed = 0;
      n.av.pose = s.pose ?? 'stand'; n.av.sitH = sp?.sitH ?? 0.06; n.av.arms = s.arms ?? 'none';
      n.work.active = !!s.work; if (s.work) { n.work.x = n.x; n.work.z = n.z; }
      if (s.tick) s.tick(dt, n.t);
      if (n.held > 0) n.held -= dt;
      else if (n.t >= s.wait || (s.until && s.until())) { s.end?.(); n.step = null; }
    }
  }

  // ------------------------------------------------------------ public api
  let first = true, dapCool = 0, lastP = null, lastNow = new Date();
  const tmp = new THREE.Vector3();
  const api = {
    npcs, byId, smash, dog,
    // debug: make someone do one of their sheet activities right now (window.__uv.crew.act('owen', 'guitar'))
    act(id, name) { const n = byId[id], a = (PERSONA[id]?.acts || []).find((q) => q[1] === name); n.plan = []; n.step = null; return act(n, name, a ? a.slice(2) : []); },
    update(dt, now, P, playing, inside = true) {
      lastP = P; lastNow = now;
      // who should be in right now?
      for (const n of npcs) {
        const want = n.sched(now);
        if (want && !n.here) arrive(n, first);
        else if (want && n.leaving) { n.leaving = false; n.plan = []; n.step = null; }
        else if (!want && n.here && !n.leaving) leave(n);
      }
      first = false;
      for (const n of npcs) {
        if (!n.here) continue;
        runStep(n, dt, now);
        if (!n.here) continue;   // just walked out of the door this frame: stay hidden
        if (n.armsOT > 0) { n.armsOT -= dt; n.av.arms = n.armsO; }
        // turn to face Dom for a moment after talking to him (if standing)
        if (n.faceT > 0) { n.faceT -= dt; if (n.av.pose !== 'sit') n.yawT = Math.atan2(-(P.x - n.x), -(P.z - n.z)); }
        if (n.yawT !== undefined) { let d = n.yawT - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * Math.min(1, dt * 10); }
        n.av.root.position.set(n.x, 0, n.z); n.av.root.rotation.y = n.yaw;
        n.av.root.visible = !(inside && n.z > -0.2);           // out on the street: hidden while you're indoors (the street is blacked out)
        n.av.animate(dt, n.speed);
        if (n.dapT > 0) n.dapT -= dt;
        if (n.laughT > 0) { n.laughT -= dt; if (n.laughT <= 0) say(n, pick(['HAHAHA!', 'Hahaha, Joe!', 'Oh boy, here we go.', 'Ha! Classic.'])); }
        if (n.laptop) {
          const on = n.av.pose === 'sit' && n.at === n.home;
          n.laptop.visible = on;
          if (on) { const [fx, fz] = facing(n.yaw); n.laptop.position.set(n.x + fx * 0.62, 0.755, n.z + fz * 0.62); n.laptop.rotation.y = n.yaw; n.laptopScr.color.setHSL(0.55 + 0.1 * Math.sin(now.getTime() / 3000), 0.7, 0.72); }
        }
        if (n.sayT > 0) n.sayT -= dt;
      }
      dogUpdate(dt, P, playing);
      // Daan daps up everyone he runs into
      const dn = byId.daan;
      if (dn.here && dn.speed > 0.1) for (const m of npcs) {
        if (m === dn || !m.here || m.dapT > 0 || Math.hypot(m.x - dn.x, m.z - dn.z) > 1.1) continue;
        m.dapT = 40; say(dn, pick(DAP), 2); dn.armsO = 'dap'; dn.armsOT = 1;
        say(m, pick(['Ayy Daan!', 'Daan!', 'Yo!']), 2); m.armsO = 'dap'; m.armsOT = 1;
      }
      // the SG on the couch is in Owen's hands while he plays
      if (world.couchGuitar) world.couchGuitar.visible = !(owen.here && owen.av.arms === 'guitar');
      // Daan daps you up whenever he sees you
      dapCool -= dt;
      const daan = byId.daan;
      if (playing && daan.here && !daan.leaving && dapCool <= 0 && Math.hypot(P.x - daan.x, P.z - daan.z) < 1.8) {
        dapCool = 45;
        const sit = daan.av.pose === 'sit';
        interrupt(daan, stay(daan.at && sit ? daan.at : null, 1.5, { pose: sit ? 'sit' : 'stand', arms: 'dap', start: () => { say(daan, pick(DAP), 2); daan.faceT = 1.5; hooks.onDap?.(daan); } }));
      }
      // Smash session
      smash.t += dt; smash.cool -= dt;
      if (smash.phase === 'waiting' && smash.t > 40) endSmash('Scared? Thought so.');
      if (smash.phase === 'playing') {
      }
      if (world.smashTV) {
        const tv = world.smashTV, on = smash.phase === 'waiting' || smash.phase === 'playing';
        if (on && !tv.userData.anim) { tv.material.map = tv.material.map.clone(); tv.material.map.needsUpdate = true; tv.userData.anim = true; }
        if (tv.userData.anim) {
          const m = tv.material.map;
          if (on && smash.phase === 'playing') {
            if (Math.random() < dt * 8) m.offset.set((Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.03);
            tv.material.color.setScalar(Math.random() < dt * 3 ? 1.6 : 1);
          } else { m.offset.set(0, 0); tv.material.color.setScalar(on ? 0.9 + 0.1 * Math.sin(smash.t * 3) : 1); }
        }
      }
    },
    // Dominic strikes a menacing pose. If he's right in front of Owen, Owen takes the challenge.
    menace(P) {
      if (!owen.here || owen.leaving || smash.phase !== 'idle' || smash.cool > 0 || !seated(owen) || owen.busy) return false;
      if (Math.hypot(P.x - owen.x, P.z - owen.z) > 2.3) return false;
      smashToSofa(); return true;
    },
    // pressing A by the sofa while Owen waits: sit down and play
    trySit(P) {
      if (smash.phase !== 'waiting' || Math.hypot(P.x - SOFA_DOM.x, P.z - SOFA_DOM.z) > 1.7) return null;
      smash.phase = 'playing'; smash.t = 0; smash.next = 2;
        return SOFA_DOM;
    },
    domStood(line = 'Rage quit?? Wow.') { if (smash.phase === 'playing') endSmash(line); },
    owenSay(line) { say(owen, line, 2.6); if (line === 'oh fuck this') { owen.armsO = 'facepalm'; owen.armsOT = 1.3; } },
    // Dominic is talking to someone: they stop what they're doing, turn to him and stay until the chat is over
    endTalk() { for (const n of npcs) n.talking = false; },
    get smashOn() { return smash.phase === 'playing'; },
    // the crew member Dom is facing (for the A button)
    nearest(P) {
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
      let best = null, bd = 1e9;
      for (const n of npcs) {
        if (!n.here) continue;
        const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz);
        if (d > 1.35) continue;
        const f = d < 0.3 ? 1 : (dx * fx + dz * fz) / d;
        if (f < 0.3) continue;
        if (d - f * 0.4 < bd) { bd = d - f * 0.4; best = n; }
      }
      return best;
    },
    talk(n) {
      n.talking = true;
      if (!(n.step && n.step.hold)) {
        const sit = n.av.pose === 'sit';
        interrupt(n, { hold: true, wait: 1.8, at: sit ? n.at : null, pose: sit ? 'sit' : 'stand', arms: 'talk',
          tick: () => { if (n.talking) { n.t = 0; n.faceT = 0.3; } } });
      }
      const P_ = PERSONA[n.id], lines = P_ ? [pick(P_.talk)] : n.def.lines || [pick(GENERIC)];
      if (n.id === 'enzo') { n.armsO = 'dap'; n.armsOT = 1.8; hooks.onDap?.(n); }   // the too-long mid high five
      return lines.map((l) => `${n.name.toUpperCase()}: ${l}`);
    },
    // the dialogue menu: what Dominic can ask this person
    asks(n) {
      return (ASKS[n.id] || []).map(([label, reply, id]) => ({ label, id,
        reply: () => (typeof reply === 'function' ? reply(n, lastNow) : reply || []).map((l) => `${n.name.toUpperCase()}: ${l}`) }));
    },
    // keep Dominic from walking through people
    // seated people never block (their chairs do); standing people bump you, but keep pushing and you slip past them
    pushOut(P, dt = 1 / 60) {
      if (dog.here && !dog.inBed) { const dx = P.x - dog.x, dz = P.z - dog.z, d = Math.hypot(dx, dz); if (d < 0.36 && d > 1e-4) { P.x = dog.x + dx / d * 0.36; P.z = dog.z + dz / d * 0.36; } }
      for (const n of npcs) {
        if (!n.here || n.av.pose === 'sit') continue;
        const dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz), r = 0.38;
        if (d >= r || d < 1e-4) { n.pushT = 0; if (d >= r + 0.15) n.ghost = false; continue; }
        if (n.ghost) continue;                               // squeezing past: let Dominic through until he's clear
        n.pushT = (n.pushT || 0) + dt;
        if (n.pushT > 0.25) { n.ghost = true; if (n.sayT <= 0 && Math.random() < 0.5) say(n, pick(['Oops, sorry!', 'After you!', 'Whoa, excuse me!'])); continue; }
        P.x = n.x + dx / d * r; P.z = n.z + dz / d * r;
      }
    },
    // position the speech bubbles over heads
    drawBubbles(camera, rect, show) {
      for (const n of npcs) {
        const el = n.bubble;
        const vis = show && n.here && n.sayT > 0 && n.av.root.visible;
        if (!vis) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
        tmp.set(n.x, n.av.pose === 'sit' ? 1.75 : 1.95, n.z).project(camera);
        if (tmp.z > 1 || tmp.x < -1.1 || tmp.x > 1.1 || tmp.y < -1.1 || tmp.y > 1.1) { el.style.display = 'none'; continue; }
        el.style.display = 'block';
        el.style.left = Math.round(rect.left + (tmp.x * 0.5 + 0.5) * rect.width) + 'px';
        el.style.top = Math.round(rect.top + (-tmp.y * 0.5 + 0.5) * rect.height) + 'px';
        el.style.opacity = Math.min(1, n.sayT * 3);
      }
    },
  };
  return api;
}
