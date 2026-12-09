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
  aurelion: { x: 0.95, z: -2.05, yaw: PI / 2, sit: true, sitH: 0.06, via: [[1.65, -2.05]] },   // the meeting booth by the entrance
  luka: backF(-3.4625, -7.33), tom: backF(-1.3875, -7.33), rob: frontF(-3.4625, -5.17), rein: frontF(-1.3875, -5.17),
  denise: backF(-3.8125, -3.73), quirine: backF(-1.6375, -3.73), joep: frontF(-1.6375, -1.57),
};
const DOOR = { x: 3.6, z: -0.6, yaw: 0 };
const COFFEE = { x: 5.25, z: -11.0, yaw: -PI / 2 };
const OVEN = { x: 5.5, z: -15.4, yaw: -PI / 2 };   // in front of the ovens (Bente's breakfast)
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
  perre: { talk: ['Hey Dom! How are you doing?', 'Did you eat yet?', 'New podcast episode is out!'],
    acts: [[0.25, 'wander']] },
  bente: { talk: ['Hi Dom!', "Don't tell Perre, but I listen to every podcast episode.", 'Cute fit. Who are you trying to impress?'] },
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
  owen: { talk: ['What.', "Oh. It's you.", 'Did you need something, or are you just standing there?', "Made a new tool on the Computa. You wouldn't get it.", "I can't with this shit man", 'oh god', 'it is what it is sometimes',
    'Wow. Okay. Interesting.', "I'm busy. Being right."],
    acts: [[0.18, 'guitar'], [0.12, 'visitdom'], [0.1, 'yap', ['enzo'], ['Enzo. No.', 'Haha. No.', 'Inspire me..', 'Okay, that was actually funny.', 'Why are you like this?']]] },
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
  bente: [["Do you listen to Perre's podcast?", ["Don't tell him. But... every episode."]]],
  samira: [['Show me your nails.', ['LOOK at them.', "Fresh. Don't touch."]], ['Would you rather...?', ['Ooh. Okay. Sit down.'], null, () => samiraWYR()]],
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
  owen: [["What're you working on?", ['A drawing. Then a sculpt. Then the Computa.', "You wouldn't get it. That's okay."]],
    ['Do you like AI?', ['I fucking hate this shit, Computa is fine tho']], ['What are you drawing?', ["Nothing. Don't look.", '...okay, look.', 'it is what it is sometimes']], ['Can I see the sculpt?', ['oh god. It is not done.', "I can't with this shit man. The nose is wrong."]], ['Am I your favourite?', ['Favourite what?', '...next question.']],
    ['Can you help me with something?', ['Can I? Yes. Will I?', 'Aaaaalright man alright.... show me.']]],
  kiara: [["What's for lunch?", ['Soup! At 12:50. Or curry?', 'Wait, have you seen my keys?']]],
  kris: [["Who's on the phone?", ['A guy. Sells printers.', 'Forty minutes in. Great guy.']]],
  joe: [['You alright, Joe?', ['FUCKING HELL.', 'No. Have you seen the news, mate?']]],
  luka: [['Cig?', ['Always. Ask Geri, I am out.', 'You look tired, man.']], ['Gym later?', ['Every other day, bro.']]],
};
// ------------------------------------------------------------ character sheet v002: more lines and habits
const more = (id, k, items) => { PERSONA[id][k] = [...(PERSONA[id][k] || []), ...items]; };
more('bente', 'talk', ['Is my breakfast still in the oven? ...oh no.', 'Kut. Sorry. Work stuff.']);
more('bente', 'mutter', ['Kut!', 'Verdorie...', 'Jemig.', 'Godsamme...']);
PERSONA.bente.mutterRate = 0.025;
more('samira', 'talk', ["It's past three. I'm done. Brain's off."]);
more('jip', 'talk', ['Drinks after work? Pleeease?']);
more('yana', 'talk', ['Coffee at the corner later?']);
more('rein', 'talk', ['Heeeeeeey Dom!', "Frietje's walk is after lunch. You coming?"]);
more('rein', 'mutter', ['Heeeeeeey Geri!', 'Heeeeeeey Joep!', 'Heeeeeeey Frietje!', 'Heeeeeeey Tom!']);
more('tom', 'talk', ['My daughters asked me what I do all day. I said "Computa". They said "so nothing".', '*unintelligible fake Japanese*']);
more('tom', 'mutter', ['*unintelligible fake Japanese*']);
more('sjoerd', 'talk', ['What day is it today?']);
more('sem', 'talk', ["Is Owen in? I came in to talk to Owen.", "Been learning the flute. It's... a process."]);
more('sem', 'mutter', ['♪ fweee ♪', '♪ fwoo... fweep ♪']);
more('geri', 'talk', ['*pats you on the back* Dom! My man.']);
more('geri', 'mutter', ['*taps along to the beat*', '*drums on the desk*']);
more('joep', 'talk', ['Going to a rave this weekend. Twelve hours. Easy.', 'Meal prep. Chicken, rice, broccoli. Every day.']);
more('aurelion', 'talk', ['Feet up, mind clear.']);
more('enzo', 'talk', ['Sup?']);
more('owen', 'talk', ['Inspire me..', "Let's make it look good instead.", 'Aaaaalright man alright....', 'We are soooo back.']);
more('kiara', 'talk', ["Wait I had a thing to tell you. It's gone. Oh! Lunch is at 12:50!"]);
more('luka', 'talk', ['Beer later, Dom?']);
PERSONA.bente.acts = [[0.05, 'couchwork']];
PERSONA.jip.acts = [[0.12, 'yap', ['samira', 'bente', 'enzo'], ['Okay so listen.', 'No because...', 'Haha stop!', 'That is SO true.']]];
PERSONA.yana.acts = [...PERSONA.yana.acts, [0.06, 'coffee'], [0.04, 'approach', 'yana']];
PERSONA.perre.acts = [[0.15, 'wander'], [0.08, 'elsewhere']];
PERSONA.sem.acts = [[0.35, 'owenchat'], [0.15, 'flute'], [0.1, 'smoke', []]];
PERSONA.joep.acts = [[0.18, 'shake'], [0.12, 'mealprep'], [0.1, 'yap', ['geri', 'luka', 'owen'], ['Rave this weekend. You in?', 'Twelve hours, no breaks.', 'The lineup is insane.']]];
PERSONA.aurelion.acts = [[0.35, 'feetup']];
PERSONA.enzo.acts = [[0.15, 'yap', ['owen'], ['Oweeen!', 'Bro.', 'Haha no.', 'Okay okay okay.']], [0.14, 'checkin'], [0.08, 'approach', 'enzo'], [0.05, 'booth']];
PERSONA.owen.acts = [[0.26, 'draw'], [0.2, 'sculpt'], ...PERSONA.owen.acts.filter((a) => a[1] !== 'visitdom'), [0.08, 'approach', 'owen']];
PERSONA.luka.acts = [...PERSONA.luka.acts, [0.07, 'approach', 'luka']];
PERSONA.sjoerd.acts = [...PERSONA.sjoerd.acts, [0.06, 'approach', 'sjoerd']];
PERSONA.erifili.acts = [...PERSONA.erifili.acts, [0.05, 'approach', 'erifili']];
PERSONA.geri.acts = [...PERSONA.geri.acts, [0.06, 'approach', 'geri']];
PERSONA.joe.acts = [...PERSONA.joe.acts, [0.05, 'approach', 'joe']];
PERSONA.samira.acts = [[0.35, 'pester'], ...PERSONA.samira.acts, [0.05, 'approach', 'samira']];
const SAM_PESTER = ['Bente. Bente. BENTE.', 'Are you busy? You look busy. Anyway—', 'Look at my nails. LOOK at them.', 'Would you rather— no, listen.',
  'Okay so he texted me back.', 'Shut up, this is important.', 'Can I show you one video? One.', 'What are you doing? Boring. Listen.', 'Boiled uncle.',
  'Do you have a snack? You have a snack.', 'I need your opinion. Now.', 'Okay last thing. For real.'];
const BENTE_BUSY = ['Samira, I am working.', 'Mm-hm.', 'Kut. I lost my layer.', 'Five minutes. Give me five minutes.', '...okay, what.', 'Samira. Deadline.', 'Haha. No. Go away.', '*keeps typing*', 'Is this about the plumber?'];
const JIP_BUSY = ['Samira, I have headphones IN.', 'One sec, one sec—', 'Haha stop, I am rendering!', '♪ not listening ♪', 'Okay WHAT. Quickly.', 'That is SO true. Now go.', '*pulls one headphone off*'];
PERSONA.samira.talk.push('Bente is ignoring me. Rude.', 'Jip has headphones in. I can see her.');
PERSONA.bente.acts = [...PERSONA.bente.acts, [0.08, 'yap', ['jip', 'samira'], ['Did you see what Samira sent?', 'Okay, five minute break.', 'Haha, no.', 'Lunch together?', 'Coffee?']]];
PERSONA.tom.acts = [...(PERSONA.tom.acts || []).filter((a) => a[1] !== 'journal'), [0.05, 'approach', 'tom']];
PERSONA.rein.acts = [...PERSONA.rein.acts, [0.05, 'approach', 'rein']];

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const addAsk = (id, ...q) => { ASKS[id] = [...(ASKS[id] || []), ...q]; };
addAsk('bente', ["Is that your breakfast burning?", ['OH NO. Kut.', 'Every. Single. Time.']]);
addAsk('jip', ['Drinks later?', (n, now) => ([4, 5].includes(now.getDay()) ? ['YES. Finally someone asks!', "Samira's in. Bente's in."] : ["On a weekday? ...okay, Thursday.", "I'll hold you to it."])]);
addAsk('yana', ['Coffee at the corner?', ['Yes! Getting Owen and Enzo too.', 'You never tell me any fun stories though.']]);
addAsk('tom', ['How are your daughters?', ['One of them asked me if Computa is "just Google, but rude".', "Couldn't argue. Nani?!"]]);
addAsk('sjoerd', ['What day is it?', (n, now) => (now.getDay() === 5 ? ['Thursday, right? ...', "FRIDAY? It's FRIDAY? Again?"] : [`${DAYS[now.getDay()]}. Huh. Feels like a Friday.`, "I'm 42, you know. Days blur."])]);
addAsk('sem', ['How is the flute going?', ['♪ fweeee... fwep ♪', '...getting there. Is Owen in?']], ['Owen fan club meeting?', ["He's a legend, man. Don't tell him."]]);
addAsk('joep', ['Going out this weekend?', ['Rave. Twelve hours.', 'Then meal prep on Sunday. Balance.']]);
addAsk('aurelion', ['Comfy in there?', ['The booth is my atelier, Dominic.', 'Feet up. Ideas come.']]);
addAsk('enzo', ['Sup?', (n, now) => [now.getDay() === 2 ? 'Joining boxing tonight?' : now.getDay() === 5 ? 'What you up to this weekend?' : 'What you up to this evening?', 'Annoying Oweeen, probably.']]);
addAsk('owen', ['Inspire me.', ["Let's make it look good instead.", 'Aaaaalright man alright....']]);
addAsk('kiara', ['How do you stay so busy?', ['Busy? Me? I watered the plants. Twice. Wait. Did I?', 'Ooh is that a new jacket? Anyway, lunch at 12:50!']]);
addAsk('luka', ['Beer later?', ['Yes. Obviously. Six?', 'You look like you need one, honestly.']]);
addAsk('liselot', ['Show me the handstand?', ['Ground yourself... and...', '*effortless handstand* Namaste.']]);

// --- people who walk up to Dom and start talking. (n, now) => { lines, choices: [[label, reply, id?]] } | null (not now)
const APPROACH = {
  luka: (n, now) => ([4, 5].includes(now.getDay()) && hours(now) > 15.5 && Math.random() < 0.5
    ? { lines: ['Dom. Beer later?'], choices: [['Always.', ["Nice. Six o'clock. Don't bail."]], ["Can't tonight.", ['Mid. Very mid.', 'You look tired anyway.']]] }
    : { lines: ['Cig?'], choices: [['Yeah, go on.', ['Nice. Tree out front.'], 'cig'], ["Nah, I'm good.", ['You look tired, man. Are you okay?', 'You look really tired.']]] }),
  enzo: (n, now) => {
    const d = now.getDay(), h = hours(now);
    if (h >= 10.25 && h < 11.25) return { lines: ['dOM! Lunch count. You in?'], choices: [["I'm in!", ['Counted. Kiara will be happy.']], ['Skipping today.', ['Booo. Your loss, buddy.']]] };
    if (Math.random() < 0.18) return { lines: ['dOM!', '...gonna miss you buddy.'], choices: [['Miss you too, man.', ['*the too-long mid high five*', '...okay okay okay. Back to work.']], ["Stop, you'll make me cry.", ['Haha. Okay. Okay.']]] };
    const q = d === 2 ? 'Joining boxing tonight?' : d === 5 ? 'What you up to this weekend?' : 'What you up to this evening?';
    return { lines: ['Sup?', q], choices: [['Not much, you?', ['Annoying Oweeen, probably.', 'Or sleep. Big plans.']], ['*fake jab*', ['Haha! Hands up, hands up!', 'Getting faster, Dom.']]] };
  },
  owen: () => ({ lines: ['Dom. What are you doing?'], choices: [['Working.', ['Are you though?']], ['Nothing much.', ['Clearly.']], ['Inspire me.', ["Let's make it look good instead."]]] }),
  jip: (n, now) => ([4, 5].includes(now.getDay()) && hours(now) >= 16
    ? { lines: [`Drinks after work? It's ${DAYS[now.getDay()]}!`], choices: [["I'm in.", ['Yesss! Samira and Bente are coming too.']], ['Not today.', ['Boooo. Next week then!']]] } : null),
  yana: () => ({ lines: ['Coffee at the shop around the corner?'], choices: [['Yes please.', ['Okay! Getting Owen and Enzo too.']], ['Just had one.', ['Ugh. Fine.', 'You never tell me any fun stories.']]] }),
  sjoerd: (n, now) => (Math.random() < 0.5
    ? { lines: ['Dom! Come look at this!'], choices: [['Sure, what is it?', ['So basically... right... and then...', 'Hmm. It worked an hour ago. I am 42, you know.']], ['Later, busy.', ["Ah. Right. I'm leaving anyway.", 'Well. In a bit.']]] }
    : { lines: ['Dom, what day is it today?'], choices: [[DAYS[now.getDay()] + '.', now.getDay() === 5 ? ["FRIDAY? It's Friday? AGAIN?", 'Feels good to be back though.'] : ['Huh. Feels like a Friday.']], ['No idea.', ['Me neither. I am 42, you know.']]] }),
  erifili: () => ({ lines: ['...Dom?', pick(TECH_Q)], choices: [['Apply your transforms.', ['...oh. Thank you.']], ['Ask Owen.', ['...okay.']]] }),
  geri: () => ({ lines: ['*pats you on the back*', 'Dom! Had the craziest party last night.'], choices: [['Where was it?', ['A friend of mine is doing this thing.', 'It was INSANE, man. Banger after banger.']], ['Respect.', ["That's banging, mate."]]] }),
  joe: () => ({ lines: [pick(JOE_RANT), pick(JOE_RANT), '*walks off before you can answer*'], choices: [] }),
  samira: () => samiraWYR(),
  tom: () => ({ lines: ['Dom! My daughter asked me why the sky is blue.', 'I said "sumimasen" and left the room.'], choices: [['Haha, classic.', ['*unintelligible fake Japanese*']], ['Tell me another one.', [pick(DAD)]]] }),
  rein: () => ({ lines: ['Heeeeeeey Dom!'], choices: [['Heeeeeeey Rein!', ['Frietje says hi too.']], ["What's for lunch?", ['Eggs. And avocado. Obviously.']]] }),
};
// ------------------------------------------------------------ v003: more to say, more reasons to walk up to Dom
more('daan', 'talk', ['My guy! How are we feeling?', "Big things coming, Dom. Big things.", 'Did you eat? Eat something.']);
more('perre', 'talk', ['Ciao ciao, meeting. Back later. Maybe.']);
more('bente', 'talk', ['Is something burning? ...oh no.', 'Breakfast attempt number four this week.', 'Couch afternoon. Best afternoon.']);
more('samira', 'talk', ['Would you rather... no, YOU ask ME one.', 'Be serious for ONE second.', 'My nails cost more than your shoes.']);
more('jip', 'talk', ['Drinks Friday? Say yes.', '♪ hmm hm hmmm ♪ ...sorry, what?', "Perre's podcast is actually so good."]);
more('yana', 'talk', ['Coffee? The good one, around the corner.', 'Where did you get that jacket?', 'Spill. Now.']);
more('rein', 'talk', ['Frietje had a big morning. She napped.', 'Eggs. Avocado. Repeat.']);
more('tom', 'talk', ["What do you call a fake noodle? An impasta.", 'Journaled this morning. Very zen.', 'My daughters think I am cringe. They are correct.']);
more('rob', 'talk', ['Good.', 'Yeah. Good.', '*nods*']);
more('sjoerd', 'talk', ['Is it Friday? It feels like a Friday.', 'Come look. No. Wait. Okay now. No.']);
more('erifili', 'talk', ['...render is at 4%.', '...smoke in a bit?', '...my normals are flipped again.']);
more('sem', 'talk', ['V5. Barely. Forearms are gone.', 'Flute update: neighbours hate me.']);
more('geri', 'talk', ['Raum. Saturday. Be there.', 'Sjoerd sent me a banger. Listen.']);
more('joep', 'talk', ['Leg day. Do not talk to me about stairs.', 'Twelve hour rave, then meal prep. Balance.']);
more('aurelion', 'talk', ['Mm. Bon. Très bien.', 'The booth is my atelier.', 'Feet up is a lifestyle, Dominic.']);
more('quirine', 'talk', ['Your hours, Dom. Before Friday!', "It's in the planning. Everything is in the planning."]);
more('denise', 'talk', ['Hours, hours, hours!', 'Lovely jacket, Dom. Now: hours.']);
more('liselot', 'talk', ['Your shoulders are up by your ears, beautiful soul.', 'Next class: handstands. For everyone.']);
more('enzo', 'talk', ['Boxing tonight?', 'Hands up, Dom. Hands UP.', 'Okay okay okay.']);
more('owen', 'talk', ['Okay this tool is actually insane. Not that you would care.']);
more('kiara', 'talk', ['Did I water the plants? I watered the plants. Did I?', 'Soup or curry? Both? Both.']);
more('kris', 'talk', ['Forty minutes on the phone. Great guy. No idea who he is.', 'Bought a printer. Do we need a printer?']);
more('joe', 'talk', ['What the FUCK happened to my bookmarks?', 'InDesign, mate. InDesign.']);
more('luka', 'talk', ['That idea is mid. Respectfully.', 'Beer at six?']);

addAsk('daan', ["How's business?", ['Booming, my guy. Booming.', 'Honestly? Proud of this team.']]);
addAsk('perre', ['Where are you off to?', ['Meeting. Then a meeting. Then... a meeting.']]);
addAsk('samira', ['Your turn. Ask me one.', ["Okay. Don't think. Just answer."], null, () => samiraWYR(1)]);
addAsk('rob', ['Anything new?', ['No.', '...good, though.']]);
addAsk('erifili', ['Need help with that?', () => [pick(TECH_Q), '...nevermind. Found it.']]);
addAsk('geri', ['Who sent you that song?', ['Sjoerd. Man has taste.', 'Banger after banger.']]);
addAsk('quirine', ["What's in the planning?", ['Everything. And you. Friday.']]);
addAsk('denise', ['Can I do my hours Monday?', ['No.', '...okay, Monday. Early.']]);
addAsk('joe', ['Bookmarks okay?', ['FUCKING GONE, mate.', "Every single one. Twelve years."]]);
addAsk('rein', ['Can I walk Frietje?', ['She decides who walks her.', '...she says maybe.']]);
addAsk('tom', ['Teach me some Japanese.', ['Sumimasen. Nani. Arigato.', "That's all of it. You're fluent."]]);
addAsk('liselot', ['Fix my posture?', ['*pushes your shoulders down*', 'There. Breathe, beautiful soul.']]);

// alternate walk-ups; the original APPROACH ones keep their time-specific moments (Enzo's lunch count, Jip's drinks)
const AP2 = {
  daan: [() => ({ lines: ['Ayyy Dom! My guy!', 'Honestly? Proud of this team.'], choices: [['*dap him up*', ['*the cleanest dap of your life*', 'Love the energy. Keep it up.']], ['Proud of you too, Daan.', ["Stop. You'll make me emotional.", 'Okay. Back to it, legend.']]] }),
    () => ({ lines: ['Dom! Quick one.', 'How are we feeling about the deadline?'], choices: [['Feeling good.', ["That's what I like to hear, my guy."]], ['Honestly? Tight.', ["We'll make it. We always do.", "...I'll order pizza."]]] })],
  perre: [() => ({ lines: ['Hey Dom! Have you seen the new campaign?'], choices: [['Loved it.', ['Me too! The team did so well.', 'Tell them, okay? It means a lot.']], ['Not yet.', ['Go look when you have a minute. They worked so hard on it.']]] })],
  bente: [() => ({ lines: ['Dom! Have you seen my breakfast?', 'I put it in the oven. And then... I forgot.'], choices: [['Smelled something burning.', ['NO. Not again.', 'Kut.']], ['Check the oven?', ['Brilliant. Genius.', '...why did I not think of that.']]] }),
    () => ({ lines: ["Don't tell Perre, but I listen to his podcast.", 'Every. Single. Episode.'], choices: [['Your secret is safe.', ['Thank you. He would be SO happy. He can never know.']], ["I'm telling him.", ["You wouldn't.", '...you would.']]] })],
  jip: [() => ({ lines: ['♪ la la laaa ♪', 'Oh! Dom! Was I singing again?'], choices: [['Loudly.', ['Oops.', '♪ sorry sorry ♪']], ['Keep going.', ['♪ oooh baby ♪', 'Thank you, my one fan.']]] })],
  kris: [() => ({ lines: ['Hey buddy!', "Hold on— no, he's still on the line.", 'Forty minutes. Great guy. Sells printers.'], choices: [['Buy one.', ['Already did. Two, actually.']], ['Hang up!', ["Can't. We're friends now."]]] })],
  quirine: [() => ({ lines: ['Hi Dom! Quick question.', 'Did you fill in your hours?'], choices: [['Yes!', ["Amazing. I'll put it in the planning."]], ['...hours?', ['Dom.', 'Before Friday. Please.']]] })],
  denise: [() => ({ lines: ['Hey Dom!', 'Hours. Friday. You know the drill.'], choices: [['On it.', ['My favourite words.']], ['What day is it?', ['You sound like Sjoerd.', 'Every day is hours day.']]] })],
  rob: [() => ({ lines: ['Hey.'], choices: [['Hey Rob.', ['...', 'Good.']], ["How's it going?", ['Good.', '...you?']]] })],
  aurelion: [() => ({ lines: ['Dominic! Viens.', 'I have a concept.'], choices: [["What's the concept?", ['It is... the vibe.', 'Feet up. Mind clear. Voilà.']], ['Ça va?', ['Ça va, ça va.', 'The booth is calling me.']]] })],
  joep: [() => ({ lines: ['Dom. Rave this weekend.', 'Twelve hours. You in?'], choices: [['Twelve HOURS?', ['Easy. Meal prep after.']], ["I'm in.", ["LET'S GO. Bring water."]], ['I need sleep.', ['Sleep is for Sunday.']]] }),
    () => ({ lines: ['Want some?', 'Chocolate flavour. Protein.'], choices: [['Go on then.', ['*hands you the shaker*', 'Gains, Dom. Gains.']], ["I'm good.", ['More for me.']]] })],
  sem: [() => ({ lines: ['Yo Dom! Is Owen in?'], choices: [["He's at his desk.", ['Sick. Gotta show him something.']], ['No idea.', ['Hm. I came in to talk to Owen.', 'Wanna hear the flute instead? ♪ fweep ♪']]] })],
  owen: [() => ({ lines: ['Dom. Look at this sculpt.', 'Be honest.'], choices: [["It's amazing.", ['You are lying.', 'it is what it is sometimes']], ['The nose is weird.', ["I can't with this shit man.", '...you are right though.']]] }),
    () => ({ lines: ['oh god.', 'Dom. Is this drawing bad?'], choices: [['No, it is great!', ['Hm. Okay.', "Let's make it look good instead."]], ['A bit.', ['Wow.', '...yeah. It is.']]] }),
    () => ({ lines: ['Yo. Come look at my tool.', "Made it on the Computa. It's sick."], choices: [['Show me!', ['Okay so it... does a lot.', 'Aaaaalright man alright.... you had to be there.']], ['Is it actually useful?', ['Wow.', 'Rude. Correct, but rude.']]] }),
    () => ({ lines: ['Dom.', 'Did you make that thing on your screen?'], choices: [['Yeah!', ['Yeah. It shows.']], ['Your mum did.', ['...okay, that was good.', "Don't let it go to your head."]]] }),
    () => ({ lines: ['Dom, settle this.', 'Am I the funniest person here?'], choices: [['Obviously.', ['Correct. You may go.']], ['Samira is.', ['Samira is MEAN. That is different.', 'Shut up. ...she taught me that.']]] }),
    () => ({ lines: ['We are soooo back.'], choices: [['Back from what?', ['Inspire me..', '...exactly. You have nothing.']], ['Were we gone?', ['You were. Spiritually.']]] })],
  geri: [() => ({ lines: ["Dom! I'm organising a club night at Raum.", 'You should come, man.'], choices: [["I'm there.", ["Banger. That's banging, mate."]], ["What's the lineup?", ['A friend of mine is doing a thing.', 'Trust me. Banger after banger.']]] })],
  erifili: [() => ({ lines: ['...smoke?'], choices: [['Yeah.', ['...okay.', '*nods at the door*'], 'cig'], ['After this.', ['...okay.']]] })],
  tom: [() => ({ lines: ['Dom! Why did the scarecrow win an award?'], choices: [['Why?', ['He was outstanding in his field.', '...nani? Not even a smile?']], ['Outstanding in his field.', ['You KNEW. Sumimasen.']]] })],
  samira: [() => ({ lines: ['Dom. Look at my nails.', 'LOOK at them.'], choices: [['Gorgeous.', ['I know. Shut up.']], ['They look sharp.', ['They ARE sharp. Be careful.']]] })],
  rein: [() => ({ lines: ["Frietje's walk is after lunch.", 'You coming?'], choices: [['Sure!', ['She will be thrilled. Probably.']], ['Next time.', ['Frietje will remember this.']]] })],
  yana: [() => ({ lines: ["Dom. What's the tea?"], choices: [['No tea today.', ['You never tell me any fun stories.']], ['*spill the tea*', ['NO. Way.', 'Obsessed. Tell me everything.']]] })],
  luka: [() => ({ lines: ['Gym later?'], choices: [['Every other day.', ["That's my guy."]], ['Skipping.', ['Mid.', 'You look tired anyway.']]] })],
  sjoerd: [() => ({ lines: ["Dom! I'm leaving.", '...well. In a bit.'], choices: [['See you tomorrow.', ['Yes. Well. One more thing first.']], ['Sure you are.', ["I'm 42, I know when I'm leaving.", '...in an hour.']]] })],
  kiara: [() => ({ lines: ['Dom! Lunch readii!', 'Come come come, before Joep eats everything.'], choices: [['Coming!', ['Yay! Wait, where did I put the ladle?']], ['In a sec.', ['It gets cold, Dom! COLD!']]] })],
};
// ------------------------------------------------------------ Joe and Kris: more to say
more('joe', 'talk', ['Mate. Mate. MATE.', 'Who moved my chair? WHO moved my chair?', 'The printer is fucked again, mate.', 'Every update makes it worse. Every single one.', 'Right. Tea. I need tea.']);
more('joe', 'mutter', ['Who moved my chair?', 'Every. Single. Update.', 'Oh for FUCK sake.']);
addAsk('joe', ['What are you working on?', ['InDesign, mate. Fucking InDesign.', 'Everything moves when I touch it.']],
  ["How's your day?", ['Started fine.', 'Then I opened my email.', 'FUCKING HELL.']],
  ['Want a coffee?', ['Yes. Black. Like my mood, mate.']],
  ['Calm down, Joe.', ['I AM calm.', '*is not calm*']]);
more('kris', 'talk', ['Hey buddy! Hold on. ...no, not you, Dom.', 'Got a guy for that. I got a guy for everything.', 'Joe! Haha! Classic Joe.', "He's still on the line. Forty-five minutes now.", 'Leg day, buddy. Every day is leg day.']);
addAsk('kris', ['Got a guy for that?', ['I got a guy for everything, buddy.', 'Printers. Boats. Feelings.']],
  ['Is Joe okay?', ['Joe? Haha! Joe is GREAT.', "That's just how he loves things."]],
  ['Hang up the phone.', ['Hang up? On Gary?', "Gary's family now, buddy."]],
  ['Work out together?', ['Buddy. Look at me. Look at you.', "...yes. Six AM. Don't be late."]]);
AP2.joe = [() => ({ lines: ['Dom. Mate.', 'Who keeps changing the font defaults?'], choices: [['Perre?', ['PERRE.', 'Of course it is. FUCKING HELL.']], ['Not me.', ['Hm. Suspicious answer, mate.']]] }),
  () => ({ lines: ['Mate, does your computer do this?', '*shows you a spinning wheel*'], choices: [['Have you restarted?', ['Restarted? RESTARTED?', '...no. Hang on.']], ['Every day.', ['See? SEE? It is not just me.']]] }),
  () => ({ lines: ['Dom. Got a minute?'], choices: [['Sure.', ['Good. So, the governments—', '*rants for eleven minutes*', '...anyway. Cheers, mate.']], ['Not really.', ["That's fine. That's fine. I'll tell Kris."]]] })];
AP2.kris.push(() => ({ lines: ['Hey buddy!', 'You need a printer? I know a guy.'], choices: [['We have a printer.', ['Do you though? Do you REALLY?']], ['Sure, why not.', ["Great. Gary's gonna call you. Don't pick up after nine."]]] }),
  () => ({ lines: ['Buddy! Did you hear what Joe just said?'], choices: [['No, what?', ['Something about InDesign and governments.', 'HAHA. Classic Joe.']], ['I heard.', ['HAHAHA. Every time, man.']]] }));

// ------------------------------------------------------------ Enzo the poet: quotes the classics, and makes poems up on the spot
const POETRY = [['Hope is the thing with feathers.', 'Emily Dickinson'], ["Shall I compare thee to a summer's day?", 'Shakespeare'],
  ['Two roads diverged in a wood, and I, I took the one less traveled by.', 'Robert Frost'], ['I wandered lonely as a cloud.', 'Wordsworth'],
  ['A thing of beauty is a joy for ever.', 'Keats'], ['Quoth the Raven, "Nevermore."', 'Edgar Allan Poe'], ['Tyger Tyger, burning bright, in the forests of the night.', 'William Blake'],
  ['I celebrate myself, and sing myself.', 'Walt Whitman'], ["'Tis better to have loved and lost than never to have loved at all.", 'Tennyson'],
  ['Look on my works, ye Mighty, and despair!', 'Shelley'], ['The woods are lovely, dark and deep, but I have promises to keep.', 'Robert Frost'],
  ['Because I could not stop for Death, he kindly stopped for me.', 'Emily Dickinson'], ['Water, water, every where, nor any drop to drink.', 'Coleridge'],
  ['All that we see or seem is but a dream within a dream.', 'Edgar Allan Poe'], ['I am the master of my fate, I am the captain of my soul.', 'W. E. Henley'],
  ['Gather ye rosebuds while ye may.', 'Robert Herrick'], ['Nothing gold can stay.', 'Robert Frost'], ["I'm nobody! Who are you?", 'Emily Dickinson']];
const POEM_AFTER = ['Beautiful. I cry every time.', 'Okay okay okay. Deep.', 'Let that sit with you, dOM.', 'Chills. Actual chills.'];
const quoteLines = () => { const [q, by] = pick(POETRY); return ['"' + q + '"', '...' + by + '.', pick(POEM_AFTER)]; };
const COUPLETS = [
  (S) => [`${S}, you walk in like the morning sun,`, 'and suddenly the work is never done.'],
  (S) => [`Oh ${S}, as grey as Monday rain,`, 'you jam the printer, then you jam again.'],
  (S) => [`${S} sat down, the chair began to sigh,`, 'the coffee wept, the plants all wondered why.'],
  (S) => ['Lunch is at twelve fifty, Kiara sings,', `and ${S} arrives with soup and other things.`],
  (S) => ['The ticker scrolls, the jukebox hums along,', `${S} is here, and nothing can go wrong.`],
  (S) => ['I counted heads for lunch, I counted ten,', `then ${S} walked in, so I counted again.`],
  (S) => ['Hands up, hands up, the boxer in me cries,', `but ${S} dodges nothing. ${S} just sighs.`],
  (S) => [`${S}, my friend, we laughed, we cried, we rendered,`, 'and every file was late when it was sendered.'],
  (S) => ['Roses are red, the render is slow,', `${S} says "almost", but we all know.`],
  (S) => [`${S} smokes by the tree, the leaves fall down,`, 'the saddest, coolest person in this town.'],
  (S) => ['Owen said "inspire me", so I tried,', `now ${S} is here, and Owen cried. Inside.`],
  (S) => [`The fridge is cold, the oat milk's gone,`, `but ${S}, like Monday, carries on.`],
  (S) => [`Oh ${S}, your laptop fan is loud,`, 'like thunder in a tiny cloud.'],
];
const POEM_OPEN = ['Okay okay okay. Poem. Right now.', 'Wait. I feel a poem coming.', 'Freestyle. No notes. Here we go.', 'Ahem. This one is new.'];
const POEM_END = ['*bows*', 'Okay okay okay. Thank you.', 'Snapping is allowed.', "That one's free, dOM."];
function makePoem(subject) {
  const a = pick(COUPLETS); let b = pick(COUPLETS); while (b === a) b = pick(COUPLETS);
  return [pick(POEM_OPEN), `"Ode to ${subject}"`, ...a(subject), ...b(subject), pick(POEM_END)];
}
const poemSubject = () => (Math.random() < 0.5 ? 'Dom' : pick(CREW).name);
function poemTalk(subject = poemSubject()) {
  return { lines: makePoem(subject), choices: [['*snap snap snap*', ['Thank you, thank you. I am here all week.']],
    ['Another one!', ['Okay okay okay. One more.'], null, () => poemTalk()], ['Do one about me.', ['About you? Easy.'], null, () => poemTalk('Dom')],
    ['That was terrible.', ['Art is never terrible, dOM.', '...it was a bit terrible.']]] };
}
more('enzo', 'talk', ['"Hope is the thing with feathers." Dickinson, dOM.', 'I wrote a poem about the coffee machine. It is called "Beans".']);
more('enzo', 'mutter', ['...the woods are lovely, dark and deep...', '*mumbles a rhyme for "Kiara"*', 'Soup... hoop... group... dOM, what rhymes with soup?']);
addAsk('enzo', ['Quote me something.', () => quoteLines()], ['Make up a poem!', ['Right now? Okay okay okay.'], null, () => poemTalk()]);
AP2.enzo = [() => ({ lines: ['dOM! Listen.', ...quoteLines()], choices: [['Who said that?', ['A poet, dOM. Like me.']], ['Do one of yours.', ['You asked for it.'], null, () => poemTalk()]] }),
  () => ({ lines: ['dOM! I wrote you something.'], choices: [['Let me hear it.', [], null, () => poemTalk('Dom')], ['Please no.', ['Too late. It lives in my heart now.']]] })];
PERSONA.enzo.acts = [...PERSONA.enzo.acts, [0.08, 'yap', ['owen', 'yana', 'samira', 'geri'], ['Listen to this one.', ...POETRY.map((q) => q[0]), 'Okay okay okay. Deep, right?']]];
// ------------------------------------------------------------ Samira's dating stories: men who work with their hands, all very devout (three, told in turn)
// T(lines, [[label, reply, next?]]) - a step of a story
const T = (lines, choices) => ({ lines, choices: choices.map(([label, reply, next]) => [label, reply, null, next]) });
const DATES = [
  () => T(['Okay. So. The carpenter.', 'Hands like... Dom. HANDS.', 'He built me a chair on our second date.'], [
    ['A whole chair?', ['A whole chair. Oak.'], () => T(['Then I find out he is an Old Believer.', 'Russian Orthodox. The OLD rite. Very old.', 'He is not allowed to shave. Ever.'], [
      ['How was the beard?', ['Magnificent. Like kissing a hedge.'], () => DATE1_END()],
      ['Was that a problem?', ['The beard? No.', 'The calendar? Yes.'], () => DATE1_END()]])],
    ['On date two?', ['Shut up. It was romantic.'], () => T(['Then I find out he is an Old Believer.', 'Russian Orthodox. The OLD rite.', 'Beard forever. Prayers forever. Standing up.'], [
      ['Standing up?', ['Hours, Dom. Standing.', 'My legs. Were. Dying.'], () => DATE1_END()],
      ['Sounds intense.', ['Intense is my type. Shut up.'], () => DATE1_END()]])]]),
  () => T(['Okay. The welder.', 'Sparks, Dom. Actual sparks. Every day.'], [
    ['Romantic.', ['SO romantic.'], () => DATE2_MID()],
    ['Dangerous.', ['That is the point. Shut up.'], () => DATE2_MID()]]),
  () => T(['The stonemason.', 'He restored old churches. Forearms like... shut up, I know.'], [
    ['Go on.', [], () => DATE3_MID()],
    ['Another one?', ['There is always another one, Dom.'], () => DATE3_MID()]]),
];
const DATE1_END = () => T(['He follows the old calendar. Christmas is in January.', 'I gave him his present on December 25th.', 'He looked at me like I was insane.'], [
  ['What happened?', ['We broke up on his New Year.', 'Which is my January 14th.', 'I kept the chair.']],
  ['Did you keep the chair?', ['Obviously I kept the chair.', 'I sit on it every day. Emotionally.']]]);
const DATE2_MID = () => T(['Ethiopian Orthodox. Very devout.', 'They fast like two hundred days a year.', 'No meat, no dairy. Nothing at all until the afternoon.'], [
  ['Two hundred days?', ['I counted. I made a spreadsheet.'], () => DATE2_END()],
  ['That is commitment.', ['More commitment than he gave ME.'], () => DATE2_END()]]);
const DATE2_END = () => T(['So for our three months I book a steakhouse.', 'The best one in Amsterdam.', 'It was a Wednesday.'], [
  ['...a fasting day?', ['A FASTING day.', 'He ordered a side salad. No dressing.', 'Then he forgave me. Out loud. In front of the waiter.']],
  ['How was the steak?', ['Incredible. Both of them.', 'He watched me eat two steaks.', 'We did not make it to the next fast.']]]);
const DATE3_MID = () => T(['Greek Orthodox. He goes on a pilgrimage.', 'Mount Athos. A whole mountain of monks.', 'No women allowed. At all. For a thousand years.'], [
  ['So you waited?', ['I waited. Like a widow. In Amsterdam.'], () => DATE3_END()],
  ["You couldn't visit?", ['Not even a female goat, Dom.', 'I checked.'], () => DATE3_END()]]);
const DATE3_END = () => T(['Two weeks later he sends a letter.', 'A LETTER, Dom. On paper. With a stamp.', 'He is staying. He is becoming a monk.'], [
  ['No way.', ['Way.', 'I lost a man to a mountain.', 'A MOUNTAIN, Dom.']],
  ['At least he found peace?', ['He found peace. I found the apps again.', 'Shut up. Next.']]]);
function samiraDate(n) {
  const k = n.dateN || 0, i = k % DATES.length; n.dateN = k + 1;
  const t = DATES[i]();
  if (i === 0 && k > 0) t.lines.unshift('Okay, from the top.');
  return t;
}
more('samira', 'talk', ['I have a type, Dom. Hands.', 'Do you know any carpenters? Single ones? Asking for me.']);
addAsk('samira', ["How's your dating life?", ['Oh. Oh, Dom. Sit down.'], null, (n) => samiraDate(n)]);
AP2.samira.push((n) => ({ lines: ['Dom. Sit down.', 'I need to tell you about a guy.'], choices: [['Tell me everything.', [], null, () => samiraDate(n)], ['Not again...', ['Yes again. Shut up.'], null, () => samiraDate(n)]] }));
// ------------------------------------------------------------ Perre: hosts a podcast, loves football (talks it through with Geri), and looks out for everyone
const FOOTBALL = ['Did you see the match?', 'That second half, man.', 'Offside. That was NEVER offside.', 'Ajax will be fine. They will be fine.', 'What a goal though.', 'The ref, man. The ref.', 'Five-a-side Thursday?'];
const CARING = ['Hey, how are you doing? Really?', 'Did you eat yet?', 'You look tired. Take a break, okay?', 'Need anything? Coffee? Water?', 'Proud of you, you know.', 'Go home on time today.'];
const PODCAST_EP = [
  ['burnout in the creative industry', 'How do you keep loving the work?'],
  ['the best football kits of all time', 'Is the 1988 Dutch kit untouchable?'],
  ['starting out as a designer', 'What do you wish someone had told you?'],
  ['why we all need a hobby that is not work', 'What is yours?'],
  ['football and community', 'Do you have a team?'],
];
function podcastTalk(n) {
  const [topic, q] = PODCAST_EP[(n.podN = ((n.podN || 0) + 1)) % PODCAST_EP.length];
  return { lines: ['New episode is recording this week.', `The topic: ${topic}.`, q],
    choices: [['Good question...', ['Right? Take your time.', 'Honestly, everyone answers it differently.'], null, () => podcastMore(n, topic)],
      ['Can I be a guest?', ['Yes! Really? I would love that.', 'Thursday after lunch. I will bring tea.']],
      ['Who is the guest?', ['A friend from the industry. Super kind.', 'But I want the office on it too, you know?'], null, () => podcastMore(n, topic)]] };
}
const podcastMore = (n, topic) => ({ lines: ['Can I ask you one thing for the episode?', 'Off the record if you want.', 'How are YOU doing, Dom?'],
  choices: [['Honestly? Good.', ['Good. I am really happy to hear that.', 'That is going in the episode. The good energy.']],
    ['Bit stressed.', ['Hey. Thank you for telling me.', 'Come grab a coffee with me later, okay?', 'We will not record that part.']],
    ['Ask me about football instead.', ['HA. Okay. Fair.', 'Geri and I are doing a whole football episode next.']]] });
more('perre', 'talk', ['How are you doing? Really?', 'Come on the podcast sometime!', 'Did you see the match last night?']);
more('perre', 'mutter', ['...and that is the episode.', 'Offside. Never offside.', 'Need to edit that intro.']);
addAsk('perre', ["How's the podcast?", ['Good! Really good. Thank you for asking.'], null, (n) => podcastTalk(n)],
  ['Did you see the match?', ['Did I SEE it?', 'Ask Geri. We talked about it for an hour.', 'Worth it.']],
  ['How are you doing?', ['Me? Aw. Good, thank you.', 'Busy. But good. How are you?']]);
AP2.perre = [(n) => ({ lines: ['Dom! Got a second?', 'I am planning the next podcast episode.'], choices: [['Tell me about it.', [], null, () => podcastTalk(n)], ['Busy, sorry.', ['No worries at all! Later.', 'Drink some water, okay?']]] }),
  () => ({ lines: ['Hey Dom. How are you doing?', 'Really, though?'], choices: [['Doing great.', ['Love that. Good.']], ['Could be better.', ['Hey. Want a coffee? My treat.', 'Talk to me any time, okay?']]] }),
  () => ({ lines: ['Dom! Did you see the match?'], choices: [['What a game.', ['WHAT a game.', 'I need to find Geri. We need to talk about it.']], ['I do not follow football.', ['That is okay!', '...I will convert you. Slowly.']]] })];
PERSONA.perre.acts = [[0.3, 'yap', ['geri'], FOOTBALL], [0.2, 'yap', ['jip', 'bente', 'samira', 'enzo', 'joe', 'yana', 'tom'], CARING], ...PERSONA.perre.acts];
PERSONA.geri.acts = [...PERSONA.geri.acts, [0.12, 'yap', ['perre'], ['Perre! The match, mate!', 'That goal was a banger.', 'Banging. Absolutely banging.', 'The ref, man.', 'Five-a-side?']]];
// ------------------------------------------------------------ Joep: just back from Asia, already planning the next trip
more('joep', 'talk', ['Still jetlagged, Dom. Worth it.', 'Vietnam was insane. The FOOD.', 'Next stop: Japan. Already booked.', 'Did leg day in a Bangkok gym. Respect from the locals.', 'Asia again in spring. Cannot wait.']);
more('joep', 'mutter', ['...cheaper flights via Doha...', 'Pho for breakfast. Every day. Miss it.', '*scrolls through holiday photos*']);
const joepTrip = () => ({ lines: ['Okay so. Three weeks.', 'Hanoi, Ha Long Bay, then down to Bangkok.', 'Scooters, street food, a rave on a beach.'],
  choices: [['A rave on a BEACH?', ['Sunset to sunrise.', 'Then a coconut. Then sleep. Then pho.']],
    ['How was the food?', ['Dom. The food.', 'Pho for breakfast, banh mi for lunch.', 'Still hit my protein. Barely.']],
    ["Where's next?", ['Japan. Already booked.'], null, () => joepNext()]] });
const joepNext = () => ({ lines: ['Tokyo, Kyoto, then Osaka.', 'Gyms in Tokyo are open 24 hours, Dom.', 'Twenty. Four. Hours.'],
  choices: [['Take me with you.', ['Pack light. Bring a shaker.']], ['You go on holiday to work out?', ['I go on holiday to LIVE.', '...and to work out. Balance.']],
    ['Eat some sushi for me.', ['Sushi is just rice and protein.', 'Perfect meal prep. Japan gets it.']]] });
addAsk('joep', ['How was Asia?', ['Dom. Sit down.'], null, () => joepTrip()],
  ['Any holidays coming up?', ['Japan. In spring.', 'Tokyo, Kyoto, Osaka. Twenty-four hour gyms.']],
  ['Still jetlagged?', ['Woke up at four. Did push-ups.', 'Jetlag is just extra gym time.']]);
AP2.joep.push(() => ({ lines: ['Dom! Want to see my holiday photos?'], choices: [['Go on then.', ['*swipes*', 'Temple. Beach. Me at a gym in Bangkok.', 'Me at another gym in Bangkok.'], null, () => joepTrip()], ['Later?', ['There are four hundred. Make time.']]] }),
  () => ({ lines: ['Dom. Japan or Korea next?'], choices: [['Japan.', ['Already booked it. Good answer.']], ['Korea.', ['Ooh. After Japan. Asia twice in a year.', 'Gains AND culture.']]] }));

// ------------------------------------------------------------ Aurelion: charming, and he will talk about food all day
const CUISINE = [
  ['the perfect omelette', 'Three eggs. Butter. Low heat. Patience.', 'Barely set, Dominic. Baveuse. Like a cloud that loves you.'],
  ['bread', 'A real baguette has four ingredients.', 'Flour, water, salt, yeast. And love. So five.'],
  ['cheese', 'France has more than a thousand cheeses.', 'I have met maybe four hundred. We are friends.'],
  ['sauces', 'Five mother sauces, Dominic.', 'Béchamel, velouté, espagnole, tomate, hollandaise. Like old aunties.'],
  ['soup', "Kiara's soup today? Magnifique.", 'A good soup is a hug you can eat.'],
  ['coffee', 'Espresso. Standing up. At the bar. Two minutes.', 'Coffee is not a drink. It is a moment.'],
];
function cuisineTalk(n) {
  const [topic, a, b] = CUISINE[(n.foodN = (n.foodN || 0) + 1) % CUISINE.length];
  return { lines: ['Dominic. Let us talk about ' + topic + '.', a, b],
    choices: [['Tell me more.', ['Ah, you have taste. I knew it.'], null, () => cuisineTalk(n)], ['What should I cook tonight?', [], null, () => aurelionRecipe()],
      ["I'm starving now.", ['Bon. My work here is done.', 'Go. Eat. Something with butter.']]] };
}
const RECIPES = [['Moules marinières.', 'Mussels, white wine, shallots, a little cream.', 'Twenty minutes. Eat it with your hands. Very chic.'],
  ['Ratatouille.', 'Slowly. Everything slowly. Like a Sunday.', 'Then bread. Always bread.'],
  ['Croque monsieur.', 'Ham, gruyère, béchamel. Under the grill.', 'Simple. Elegant. Like you, Dominic.'],
  ['Steak frites.', 'Hot pan. Do not touch it. Trust the pan.', 'Then butter. Then more butter.']];
const aurelionRecipe = () => ({ lines: [...pick(RECIPES)], choices: [['Merci, chef.', ['Avec plaisir, mon ami.', 'Bring me some tomorrow.']], ['Sounds hard.', ['Nothing is hard with good butter.']]] });
more('aurelion', 'talk', ['Dominic, you look wonderful today.', 'Have you eaten? You must eat.', 'Butter. The answer is always butter.', 'Ah, the smell from the kitchen. Kiara is an artist.', 'Mon ami! Come, sit. Well. Stand. The booth is small.']);
more('aurelion', 'mutter', ['...a little more salt...', 'Mm. Gruyère.', '*hums something French*']);
addAsk('aurelion', ['Talk to me about food.', ['Ah. My favourite subject.', 'After you, of course.'], null, (n) => cuisineTalk(n)],
  ['What should I cook tonight?', ['For you? Something with butter.'], null, () => aurelionRecipe()],
  ['Best restaurant in Amsterdam?', ['Ah. A secret.', 'A tiny bistro. Six tables. No sign.', 'I will take you. Bring an appetite.']],
  ['How do you stay so charming?', ['Good food, good wine, feet up.', 'And I only talk to charming people. Like you.']]);
AP2.aurelion.push((n) => ({ lines: ['Dominic! Mon ami.', 'Have you eaten today?'], choices: [['Not yet.', ['Non non non. This is a tragedy.'], null, () => cuisineTalk(n)], ['Just a sandwich.', ['A sandwich.', 'Dominic. We need to talk.'], null, () => cuisineTalk(n)]] }),
  () => ({ lines: ['Ah, Dominic. You look très élégant today.'], choices: [['Merci!', ['Your accent is terrible. I love it.']], ['You too, Aurelion.', ['I know. But thank you, it is kind.']]] }),
  () => ({ lines: ['Dominic, a question. Very serious.', 'Butter or olive oil?'], choices: [['Butter.', ['Correct. You are a good man.']], ['Olive oil.', ['Hm. Italian of you.', 'I forgive you. Almost.']], ['Both?', ['...Dominic. Genius. Like my grandmother.']]] }));
PERSONA.aurelion.acts = [...PERSONA.aurelion.acts, [0.12, 'yap', ['kiara', 'joep', 'enzo', 'samira'], ['The soup today, magnifique.', 'Butter. Always butter.', 'Have you tried the bistro on the corner?', 'A little more salt, I think.', 'Ah, you look wonderful today.']]];
// ---- Jip: brand strategist. Taste tests, vibe checks, and questions about men and women ----
const DRINKS = [
  ['a can of sparkling yuzu water', 'It has no name yet. That is where you come in.'],
  ['a matcha oat cold brew', 'It is for "busy creatives". So, you.'],
  ['a pink hibiscus kombucha', 'Okay be honest. Like, brutally.'],
  ['a "functional" mushroom soda', 'It has lion\'s mane in it. Do not ask me what that is.'],
  ['a cucumber mint energy drink', 'It is energy, but make it spa.'],
];
const BRAND_Q = [
  ['Okay. Three words. Go.', [['Fresh, fizzy, fine.', ['Fine is a scary word in branding.', 'Writing it down anyway.']], ['Tastes like Berlin.', ['Oh that is SO good. Stealing that.']], ['Expensive cucumber water.', ['Haha. Premium. I hear premium.']]]],
  ['Who drinks this? Paint me a picture.', [['A yoga girlie.', ['Yes. Tote bag. Linen pants. Correct.']], ['A tired dad.', ['Hmm. Not the target. But noted.']], ['Owen, after a render.', ['Haha. Niche market. Loyal though.']]]],
  ['Would you pay four euros for it?', [['Yes.', ['A KING.']], ['Three, max.', ['Okay. Price sensitive. Valid.']], ['Only if it was free.', ['That is not how money works, Dom.']]]],
  ['Can or bottle?', [['Can. Always can.', ['Same. Cans are having a moment.']], ['Glass bottle.', ['Fancy. Heavy. I respect it.']], ['Do I look like I care?', ['You do now. You are in the focus group.']]]],
  ['If it was a person, who would it be?', [['Samira.', ['Loud, sweet, slightly too much. Yes.']], ['Aurelion.', ['Charming. French. Overpriced. Perfect.']], ['Enzo.', ['Reliable. Organised. A bit beige. Hmm.']]]],
  ['Does the logo feel "her" or "him"?', [['Her.', ['Interesting. Is it the pink?']], ['Him.', ['Really? It is literally lilac.']], ['Neither. It is a can.', ['Gender neutral can. Love that for it.']]]],
  ['Would you post it on your story?', [['Yes.', ['Okay so it has story energy. Big.']], ['No.', ['Ouch. Okay. Fine. Ouch.']], ['Only ironically.', ['Ironic posting still counts. Gen Z will understand.']]]],
];
function brandQs(n, left) {
  if (!left.length) return { lines: ['Okay that is everything!', 'Thank you Dom. You are a very good consumer.'], choices: [['Can I keep the drink?', ['Obviously. It is a sample. Sip sip.']], ['Who is the client?', ['NDA, babe. I would tell you but then Enzo would kill me.']]] };
  const [q, opts] = left[0];
  return { lines: [q], choices: opts.map(([label, reply]) => [label, reply, null, () => brandQs(n, left.slice(1))]) };
}
function tasteTest(n) {
  const [drink, note] = DRINKS[(n.drinkN = (n.drinkN || 0) + 1) % DRINKS.length];
  const qs = [...BRAND_Q].sort(() => Math.random() - 0.5).slice(0, 3);
  return { lines: ['Dom. Come here. Taste test.', '*hands you ' + drink + '*', note],
    choices: [['*sip* ...Ooh. Nice.', ['YES. Okay. Quick questions.'], null, () => brandQs(n, qs)],
      ['*sip* ...Hmm.', ['Hmm good or hmm bad? No, wait. Let me ask properly.'], null, () => brandQs(n, qs)],
      ['That tastes like a candle.', ['Haha, okay, okay. Valid. But stay with me.'], null, () => brandQs(n, qs)]] };
}
const VIBES = [
  ['Oat milk. Cool or try-hard?', ['Cool.', 'Try-hard.'], ['Correct.', 'Bold. Wrong, but bold.']],
  ['Is beige a personality?', ['Yes. Enzo.', 'No, it is a colour.'], ['Haha, stop. But yes.', 'That is such a beige answer.']],
  ['Lowercase logos. Yes or no?', ['yes', 'NO.'], ['you get it.', 'Wow. Okay, boomer.']],
  ['Tote bags as a personality trait?', ['Love it.', 'Exhausting.'], ['I own eleven.', 'I own eleven. Rude.']],
  ['Brat summer, is it over?', ['It never ends.', 'Long over.'], ['Thank you. Thank you.', 'Okay but what is the NEXT one then?']],
  ['Serif fonts: classy or dusty?', ['Classy.', 'Dusty.'], ['Old money. Love.', 'Bente is going to fight you.']],
  ['A brand mascot. Cute or cringe?', ['Cute.', 'Cringe.'], ['Little guy energy. Yes.', 'Cringe is the new cute though. Think about it.']],
  ['Is "authentic" still a word or is it dead?', ['Still a word.', 'Dead.'], ['Hmm. Authentically optimistic.', 'Agreed. We say "real" now.']],
];
function vibeCheck(n) {
  const [q, [a, b], [ra, rb]] = VIBES[(n.vibeN = (n.vibeN || 0) + 1) % VIBES.length];
  return { lines: ['Vibe check.', q],
    choices: [[a, [ra], null, () => vibeMore(n)], [b, [rb], null, () => vibeMore(n)]] };
}
const vibeMore = (n) => ({ lines: ['Okay okay. Another one?'], choices: [['Hit me.', [], null, () => vibeCheck(n)], ['I am vibed out.', ['Fair. You passed, by the way.']]] });
const GENDER = [
  ['Would you, as a man, call your bestie your bestie? To other friends?', [['Yes. Proudly.', ['Okay. Secure king.']], ['I would say "my mate".', ['"My mate." So British. So emotionally unavailable.']], ['I do not have a bestie.', ['Dom. That is sad. Who do you call when you cry?']]]],
  ['When is the last time you cried?', [['Last week.', ['Okay, healthy! What about?']], ['I do not remember.', ['Hmm. That is a very man answer.']], ['At a Pixar movie.', ['Up? It was Up, right? Everyone cries at Up.']]]],
  ['Do you ever compliment your guy friends? Like on their outfit?', [['All the time.', ['Love that. More of that.']], ['"Nice shoes, bro." Counts?', ['Haha. It counts. Barely.']], ['Why would I?', ['Because they also want to feel pretty, Dom!']]]],
  ['Would you go to the bathroom together with a friend? At a bar?', [['Yes.', ['Wait, really? Men do that?']], ['Never.', ['Why not! That is where all the gossip happens.']], ['Only to escape a bad date.', ['Okay that is actually smart.']]]],
  ['Would you share a dessert on a date, or get your own?', [['Share.', ['Romantic.']], ['My own. Always.', ['Haha. Protective of the tiramisu.']], ['Depends who pays.', ['Interesting. Very interesting. Writing that down.']]]],
  ['Do you have a skincare routine?', [['Water.', ['Water is not a routine, Dom.']], ['Actually, yes. Three steps.', ['Okay glowing king. Tell me everything later.']], ['I borrow from my girlfriend.', ['Classic. They all do that.']]]],
  ['Can men wear pink?', [['Obviously.', ['Correct answer.']], ['On Wednesdays.', ['Haha. Mean Girls rules. Love.']], ['I would look like a strawberry.', ['A cute strawberry though.']]]],
  ['Do you text your friends just to ask how they are doing?', [['Yes, often.', ['Okay you are rare. Stay rare.']], ['Only when I need something.', ['Hahaha. So honest. So bad.']], ['We just send memes.', ['A meme is a hug for men. I get it now.']]]],
  ['Would you ask for directions, or just walk around lost?', [['Ask.', ['Look at you, defying stereotypes.']], ['Google Maps. I am not an animal.', ['Fair. Very fair.']], ['Lost. With confidence.', ['Hahaha. There it is.']]]],
  ['Who cries more at weddings, men or women?', [['Women.', ['Hmm. Have you SEEN grooms lately?']], ['Men, secretly.', ['YES. The dads. Always the dads.']], ['Me. I cry the most.', ['Okay, I love you for that.']]]],
];
function genderQ(n) {
  const [q, opts] = GENDER[(n.genN = (n.genN || 0) + 1) % GENDER.length];
  return { lines: ['Okay, question. For research.', q],
    choices: opts.map(([label, reply]) => [label, reply, null, () => ({ lines: ['Interesting. Next one?'], choices: [['Go on then.', [], null, () => genderQ(n)], ['That is enough research.', ['Fine. But the boys at the office are very interesting data.']]] })]) };
}
addAsk('jip', ['Got anything for me to taste?', ['Oh my god, I ALWAYS do.'], null, (n) => tasteTest(n)],
  ['Vibe check me.', ['Okay. Sit up straight.'], null, (n) => vibeCheck(n)],
  ['What are you researching?', ['Men. Kind of. Gender stuff. For a brand.', 'Can I ask you something?'], null, (n) => genderQ(n)],
  ['What does a brand strategist actually do?', ['I ask people how things make them feel.', 'Then I make a slide about it.', 'Then the slide makes everyone cry. In a good way.']]);
AP2.jip.push((n) => tasteTest(n), (n) => vibeCheck(n), (n) => genderQ(n));
more('jip', 'talk', ['Vibe check: you. ...Passed.', 'Is this font giving "trust" or "tax return"?', 'Okay but how does it make you FEEL?', 'I have a can of something weird for you.']);
PERSONA.jip.acts = [...PERSONA.jip.acts, [0.12, 'yap', ['samira', 'bente', 'owen', 'joe', 'perre', 'geri'], ['Quick vibe check.', 'Would you call your bestie your bestie?', 'Taste this. No, just taste it.', 'When did you last cry?', 'Pink or lilac? Gut feeling.', 'How does this logo make you feel?']]];

for (const [id, list] of Object.entries(AP2)) {
  const base = APPROACH[id];
  APPROACH[id] = (n, now) => {
    if (id === 'kiara') return list[0](n, now);
    const h = hours(now);
    if (id === 'enzo' && h >= 10.25 && h < 11.25) return base(n, now);            // lunch count first
    const o = base ? base(n, now) : null;
    if (id === 'jip' && o) return o;                                            // Thu/Fri drinks
    // pick something different from last time
    for (let i = 0; i < 4; i++) {
      const t = (o && Math.random() < 0.45) ? base(n, now) : pick(list)(n, now);
      if (t && t.lines[0] !== n.lastAp) { n.lastAp = t.lines[0]; return t; }
    }
    return o || pick(list)(n, now);
  };
}
for (const [id, w] of [['daan', 0.05], ['perre', 0.06], ['bente', 0.05], ['jip', 0.05], ['kris', 0.05], ['quirine', 0.06], ['denise', 0.06], ['rob', 0.03], ['aurelion', 0.05], ['joep', 0.05], ['sem', 0.05]])
  PERSONA[id].acts = [...(PERSONA[id].acts || []), [w, 'approach', id]];

// ------------------------------------------------------------ the 12:50 lunch at the dining table (and Friday drinks there after five)
const DINE = { x: 3.4, z: -16.7 };
const LUNCH_SEATS = [[-0.9, -0.95, PI], [0, -0.95, PI], [0.9, -0.95, PI], [-0.9, 0.95, 0], [0, 0.95, 0], [0.9, 0.95, 0], [-1.95, 0, -PI / 2], [1.95, 0, PI / 2]]
  .map(([dx, dz, yaw]) => { const x = DINE.x + dx, z = DINE.z + dz; return { x, z, yaw, sit: true, sitH: 0.06, via: [dz ? [x, z + Math.sign(dz) * 0.65] : [x + Math.sign(dx) * 0.6, z]] }; });
const PLATES_AT = 12 + 48 / 60, CALL_AT = 12 + 49.5 / 60, LUNCH_AT = 12 + 50 / 60, LUNCH_END = 13.4;
const lunchNow = (d) => weekday(d) && hours(d) >= LUNCH_AT && hours(d) < LUNCH_END;
const ISLAND_K = { x: 4.85, z: -12.3, yaw: PI / 2 };                          // Kiara behind the island, calling everyone
const GRAB = [-11.2, -11.75, -12.85, -13.35].map((z) => ({ x: 4.85, z, yaw: PI / 2 }));   // where people pick up a plate
const JOIN_ASK = ['Enzo! Can I still join lunch?', 'Is there room for one more at lunch?', 'Am I too late for lunch?', 'Enzo. Put me down for lunch?'];
const JOE_ASK = ['Enzo, mate. Lunch. Am I in?', 'Mate, can I still get in on lunch?', 'Did I miss the lunch list? FUCKING HELL.'];
const JOIN_YES = ['Okay okay okay. You are in!', 'Counting you. One more!', 'Too late! ...kidding. You are in.', 'Hmm. I will ask Kiara. ...yes. In.'];
const drinksNow = (d) => wd(d) === 5 && hours(d) >= 17 && hours(d) < 19;
export const gatherNow = (d) => (lunchNow(d) ? 'lunch' : drinksNow(d) ? 'drinks' : null);
const GATHER = {
  lunch: {
    _: ['Mmm.', 'So good.', 'Pass the bread?', 'Is there more?', 'Seconds!', 'Kiara, this is amazing.'],
    daan: ['Love this. Love this team.', 'Honestly? Best lunch in Amsterdam.'], perre: ['Everyone got enough? There is more.', 'Geri. The match. Later. We need to talk.', 'This is so nice. All of us here.'],
    bente: ['At least this one did not burn.', 'Better than my breakfast. Ha.'], samira: ['Would you rather only eat soup forever?', 'Shut up, this is so good.', 'Boiled uncle.', 'Anyone know a single plumber? Devout is fine. Devout is preferred.'],
    jip: ['♪ soup soup soup ♪', 'Drinks Friday? Yes? Yes.'], yana: ["What's the tea?", 'Tell me something fun. Anything.'],
    rein: ['Brought my own. Eggs. Avocado.', 'Frietje wants your crust.'], tom: ['Itadakimasu!', 'My daughter would love this. She hates everything.'],
    rob: ['Good.', 'Mm.'], sjoerd: ['Is it Friday? Feels like a Friday.', 'At 42 you appreciate soup.'], erifili: ['...good soup.', '...'],
    sem: ['Bouldering after this. Sick.', 'Owen, about that tool...'], geri: ['Party Saturday. Who is in?', 'This soup is a banger.'],
    joep: ['Brought my own. Chicken, rice, broccoli.', 'Protein, people.', 'In Vietnam lunch was a dollar. Just saying.'], aurelion: ['Bon appétit.', 'Mm. The concept of soup.', 'Kiara. This is a masterpiece.', 'Pass the bread, mon ami.'],
    quirine: ['Hours before Friday, everyone!', "I'll put lunch in the planning."], denise: ['Did everyone fill in their hours?', 'Lovely, Kiara!'],
    liselot: ['Eat mindfully, beautiful souls.', 'Chew... and breathe.'], enzo: ["Chef's kiss, Kiara!", "Counted right, didn't I?", 'Oweeen! Say something nice!'],
    owen: ['Who made this? ...Kiara? Fine. Good.', 'Enzo. Mouth. Closed.', 'We are soooo back.'], kiara: ['Is it good? Be honest. No, lie.', 'Where are my keys? ...oh, my pocket.'],
    kris: ['Sorry, gotta take this.', 'Uh huh. Uh huh.'], joe: ["FUCKING HELL, that's hot.", 'Have you seen the news, mate?'], luka: ['This is mid. Kidding.', 'Cig after?'],
  },
  drinks: {
    _: ['Cheers!', 'Proost!', 'Friday!!', 'One more?', 'Who is buying the next round?'],
    geri: ['DJ set at Raum tonight. Coming?', 'Banger playlist incoming.'], jip: ['Told you. Drinks!', '♪ friday friday ♪'], luka: ['Beer. Finally.', 'You look less tired now.'],
    samira: ['Would you rather drink beer or wine forever?', 'Shut UP.'], daan: ['Ayyy! To the team!', 'Proud of you all, honestly.'], joep: ['Water. Rave tomorrow.', 'Okay ONE beer.'],
    enzo: ['dOM! Cheers!', 'Okay okay okay, one more.'], sjoerd: ["I'm leaving. Well. In a bit."], owen: ['One drink. Then I leave. I am not leaving.', 'Who picked this music? Geri? Obviously.', 'We are soooo back.'],
    joe: ['Fucking governments, mate. Cheers.'], tom: ['Kanpai!'], rob: ['Cheers.'], aurelion: ['Santé!'], erifili: ['...cheers.'], yana: ['Okay NOW tell me the tea.'],
  },
};
const gatherLine = (n, kind) => pick(Math.random() < 0.7 && GATHER[kind][n.id] ? GATHER[kind][n.id] : GATHER[kind]._);
// ------------------------------------------------------------ Samira's would-you-rather: a few rounds, a "why?", a verdict, then your turn
// a talk is { lines, choices: [[label, reply lines, id?, then?]] }; then() gives the next talk, so a conversation can keep going
const WYR_FULL = [
  { q: 'fight one horse-sized duck or a hundred duck-sized horses?', a: 'The big duck.', b: 'The hundred tiny horses.', ra: ['One giant duck. Brave.', 'It will honk at you. Loudly. Forever.'], rb: ['A hundred tiny hooves. Everywhere.', "They'd go for your ankles. Boiled uncle."] },
  { q: 'lose your phone or your wallet?', a: 'My phone.', b: 'My wallet.', ra: ['No phone? You would last one hour.', 'Less. Forty minutes.'], rb: ['Your cards are all in your phone anyway.', 'Cheater answer.'] },
  { q: 'only eat soup or only eat bread forever?', a: 'Soup.', b: 'Bread.', ra: ['Kiara will love you.', 'Soup for breakfast though. Think about it.'], rb: ['Just bread. Dry.', 'Bente would burn it anyway.'] },
  { q: 'be famous or rich?', a: 'Famous.', b: 'Rich.', ra: ['Famous for what? Be honest.', '...for looking tired? Luka would agree.'], rb: ['Rich. Boring.', 'Correct. But boring.'] },
  { q: 'give up music or movies?', a: 'Movies.', b: 'Music.', ra: ['Smart.', 'Geri would have disowned you.'], rb: ['NO MUSIC?', 'Geri is crying somewhere right now.'] },
  { q: 'always be ten minutes late or twenty minutes early?', a: 'Late.', b: 'Early.', ra: ['So... Sjoerd.', 'You are Sjoerd. Congratulations.'], rb: ['Twenty minutes early.', 'Alone. In the dark. With Tom journaling.'] },
  { q: 'have no eyebrows or one giant eyebrow?', a: 'No eyebrows.', b: 'One giant one.', ra: ['You look permanently surprised now.', 'Forever.'], rb: ['A unibrow.', 'Iconic, honestly.'] },
  { q: 'talk football with Perre all day or listen to Joe rant all day?', a: 'Perre. Football.', b: 'Joe. Ranting.', ra: ['Eight hours of offside rules.', 'Enjoy. Shut up.'], rb: ['FUCKING HELL, mate.', 'All day long. Good luck.'] },
  { q: 'never smoke again or never drink again?', a: 'No more smoking.', b: 'No more drinking.', ra: ['Luka will miss you at the tree.'], rb: ['Jip will never forgive you.', 'Friday drinks, Dom. FRIDAY drinks.'] },
  { q: 'get your nails done every week or never cut your hair again?', a: 'Nails. Every week.', b: 'Never cut my hair.', ra: ['FINALLY. Someone who gets it.', "I'll send you my nail person."], rb: ['You would look like Geri in a year.', 'Actually... not bad.'] },
  { q: 'only whisper or only shout, forever?', a: 'Whisper.', b: 'Shout.', ra: ['Like Erifili.', '...hi.'], rb: ['So, Joe.', 'FUCKING HELL, then.'] },
  { q: 'do yoga with Liselot every morning or a twelve hour rave with Joep every weekend?', a: 'Yoga.', b: 'The rave.', ra: ['Beautiful soul. Ew.'], rb: ['Twelve hours. Then meal prep.', 'You will die.'] },
];
const WYR_NEXT = ['Okay. Next one.', 'Next. Quick.', 'Okay okay. Harder one.', 'Good. Now this one.'];
const WYR_DODGE = ['Boiled uncle answer.', 'No. Choose.', 'Shut up and choose.', 'That is not an option, Dom.'];
const WYR_VERDICT = [['Okay. Verdict:', 'You are a boiled uncle.'], ['Okay. Verdict:', 'You passed. Barely.'], ['Okay. Verdict:', 'Weird answers. I respect it.'], ['Verdict:', 'Shut up. You did well.']];
function samiraWYR(round = 0, used = [], again = null) {
  const pool = WYR_FULL.filter((w) => !used.includes(w));
  const w = again || pick(pool.length ? pool : WYR_FULL);
  const seen = again ? used : [...used, w];
  const next = () => (round < 2 ? samiraWYR(round + 1, seen) : wyrVerdict());
  const why = (mine) => ({ lines: ['Why?'], choices: [
    ['Gut feeling.', [pick(['Weak. But okay.', 'Gut feeling. Respect.', 'Your gut is a boiled uncle.'])], null, next],
    ['Long story...', ['*you explain for way too long*', 'Okay, I stopped listening.', 'Shut up.'], null, next],
    ["Why'd YOU pick?", [pick(['I would pick ' + (mine ? 'the other one' : 'the same') + '. Obviously.', 'I ask the questions, Dom.']), 'Anyway.'], null, next],
    ['Gotta get back to work.', ['Coward.', 'We continue this later. Shut up.']]] });
  return {
    lines: again ? ['Would you rather ' + w.q] : round === 0 ? ['Dom. Would you rather ' + w.q] : [pick(WYR_NEXT), 'Would you rather ' + w.q],
    choices: [[w.a, w.ra, null, () => why(true)], [w.b, w.rb, null, () => why(false)],
      ['Can I say both?', [pick(WYR_DODGE)], null, () => samiraWYR(round, seen, w)]],
  };
}
function wyrVerdict() {
  return { lines: [...pick(WYR_VERDICT), 'Now YOU ask ME one.'], choices: [
    ['Boring or annoying?', ['Annoying. Obviously.', 'Have you met me?']],
    ['Lose your nails or your voice?', ['...', 'Not funny. Shut up.', '...voice. Obviously.']],
    ['Soup or Joe ranting forever?', ['Soup. Next question. No, no more questions.']],
    ['I got nothing.', ['Boiled uncle.', 'Back to work. Shut up.']]] };
}
const SEM_OWEN = ['So I got this new tech thing...', 'How do you get your renders like that?', 'Bro, the flute is HARD.', 'Okay but hear me out.', 'Are you going bouldering?'];
const OWEN_SEM = ['Mm.', 'Sem. Focus.', 'Aaaaalright man alright....', 'We are soooo back.', 'Inspire me..', 'The flute? Really?'];
const CHECKIN = { a: ['Sup?', 'What you working on?', 'Show me.', 'Okay okay okay.'], b: ['Hey Enzo.', 'Stuff.', 'Nothing. Sup?', 'Look at this.'] };
const LUKA_BUTT = ['Honestly? That idea is mid.', 'You both look tired.', "I'd never wear that.", 'That song is bad, actually.', 'Who asked? Me. I asked.'];

// ------------------------------------------------------------ the crew
// m: 1 = he, 0 = she, null = not specified (Luka)
const S = (skin) => skin;
const CREW = [
  { id: 'daan', name: 'Daan', m: 1, role: 'boss', look: { skin: S('#e6b48e'), hair: '#3a2618', hairStyle: 'slick', jacket: 0x17171a, shirt: 0x26262a, pants: 0x141416, shoes: 0x2a1a12 },
    lines: ["Ayyy! What's up, my guy?"] },
  { id: 'perre', name: 'Perre', m: 1, role: 'perre', look: { skin: S('#d9a47e'), hair: '#6e665e', hairStyle: 'slick', jacket: 0xb8875a, shirt: 0x111111, pants: 0xe6dcc6, shoes: 0xf4f4f4, glasses: 'shades', wide: true } },
  { id: 'bente', name: 'Bente', m: 0, look: { skin: S('#f0c4a4'), hair: '#e0c48e', hairStyle: 'long', shirt: 0xf08a3a, stripes: 0xf6d860, pants: 0x7a9ac8, shoes: 0xf6f6f6, slim: true } },
  { id: 'samira', name: 'Samira', m: 0, look: { skin: S('#e2a888'), hair: '#e6c88a', hairStyle: 'ponytail', jacket: 0x1e1e24, shirt: 0xf4f4f4, pants: 0x1a1a1e, pantsSheen: true, shoes: 0xf4f4f4, chain: 0xe8c050, earrings: 0xe8c050, slim: true } },
  { id: 'jip', name: 'Jip', m: 0, look: { skin: S('#eebc98'), hair: '#f0d898', hairStyle: 'bob', shirt: 0xf6ece0, collar: 0xffffff, skirt: 0xc49a72, pants: S('#eebc98'), shoes: 0x7a2a2a, earrings: 0xe8d8a0, slim: true } },
  { id: 'yana', name: 'Yana', m: 0, role: 'yana', look: { skin: S('#f0c8a8'), hair: '#18121a', hairStyle: 'bun', shirt: 0x151515, accent: 0x9dff3a, pants: 0x6b6f72, wide: true, shoes: 0x111111, soles: 0x2a2a2a, earrings: 0xd8dce0, slim: true } },
  { id: 'rein', name: 'Rein', m: 1, look: { skin: S('#eab896'), hair: '#d8bf86', beard: '#c0a070', shirt: 0x2f6f8a, sweater: 0x8a4a9a, pants: 0x30333a, tall: true, buff: true } },
  { id: 'tom', name: 'Tom', m: 1, look: { skin: S('#c98a5e'), hair: '#2a1a12', hat: { type: 'cap', color: 0x1a1a1e }, beard: '#3a2418', jacket: 0x2a3a6a, shirt: 0xf2f0ea, pants: 0x1c1c20, wide: true, shoes: 0xe8e4da } },
  { id: 'rob', name: 'Rob', m: 1, look: { skin: S('#e8b090'), hair: '#a07850', beard: '#a07862', shirt: 0x4a6a9a, stripes: 0x8aa8d0, pants: 0x3a4a68, shoes: 0xf2f2f2 } },
  { id: 'sjoerd', name: 'Sjoerd', m: 1, look: { skin: S('#f0c09c'), hair: '#5a3e28', glasses: true, chin: true, shirt: 0x6a7a8a, pants: 0x3a4a62, shoes: 0x2a2a2a, tall: true, slim: true } },
  { id: 'erifili', name: 'Erifili', m: 0, look: { skin: S('#f2d6c2'), hair: '#120c0c', hairStyle: 'braids', shirt: 0x141414, collar: 0xf8f8f8, skirt: 0x141414, pants: 0x1a1a1a, shoes: 0x0c0c0c, soles: 0x2a2a2a, slim: true } },
  { id: 'sem', name: 'Sem', m: 1, role: 'drifter', look: { skin: S('#c99a72'), hair: '#1e140e', hat: { type: 'beanie', color: 0xd46a2a }, glasses: true, beard: '#2a1a12', shirt: 0x5a7a4a, pants: 0xb8a07a, shoes: 0xe86a2a, soles: 0x2a2a2a } },
  { id: 'geri', name: 'Geri', m: 1, look: { skin: S('#e6bfa2'), hair: '#1e1410', hairStyle: 'long', beard: '#2a1c14', shirt: 0x141416, pants: 0x121214, shoes: 0x0e0e0e, scarf: [0xff3a7a, 0x2ad0ff, 0xffd23a] } },
  { id: 'joep', name: 'Joep', m: 1, look: { skin: S('#e2b49a'), hair: '#2a1d16', hairStyle: 'buzz', beard: '#6a5446', shirt: 0xf2f2ee, tank: true, pants: 0x2a2d35, tall: true, buff: true } },
  { id: 'aurelion', name: 'Aurelion', m: 1, look: { skin: S('#c89070'), hair: '#1a1210', hairStyle: 'slick', beard: '#2a1a14', jacket: 0x1e2436, shirt: 0xf2f0ea, stripes: 0x1e2436, pants: 0x2a2a30, shoes: 0x141414 } },
  { id: 'quirine', name: 'Quirine', m: 0, look: { skin: S('#f3c9a8'), hair: '#d8b070', hairStyle: 'ponytail', shirt: 0xf2c84a, pants: 0x6a8ac0, shoes: 0xf4f4f4, slim: true } },
  { id: 'denise', name: 'Denise', m: 0, look: { skin: S('#d29a72'), hair: '#5a3a22', hairStyle: 'long', shirt: 0xe2507a, pants: 0xf0ece4, shoes: 0xc89a6a, earrings: 0xe8c050, slim: true } },
  { id: 'liselot', name: 'Liselot', m: 0, role: 'yoga', look: { skin: S('#efc3a0'), hair: '#d8b070', hairStyle: 'bun', shirt: 0xe86aa0, pants: 0x2a9a9a, shoes: 0xf0f0f0, slim: true } },
  { id: 'enzo', name: 'Enzo', m: 1, look: { skin: S('#dcaa88'), hair: '#1e1a22', hairStyle: 'short', glasses: true, beard: '#2a1a16', shirt: 0x8a8c90, pants: 0xc8b89a, shoes: 0xf6f6f6 } },
  { id: 'owen', name: 'Owen', m: 1, role: 'owen', look: { skin: S('#ecb994'), hair: '#5a3e2a', hairStyle: 'curly', jacket: 0x8a2222, shirt: 0x161616, pants: 0x1a1a1e, wide: true, shoes: 0x161616, soles: 0xf2f2f2, chain: 0xc8ccd0 } },
  { id: 'kiara', name: 'Kiara', m: 0, role: 'chef', look: { skin: S('#9a6040'), hair: '#1a100c', hairStyle: 'long', hat: { type: 'chef', color: 0xf8f8f8 }, shirt: 0xf4f4f0, apron: 0x2a2a2a, pants: 0x2a2a2a, shoes: 0x1a1a1a, earrings: 0xe8c050, slim: true } },
  { id: 'kris', name: 'Kris', m: 1, look: { skin: S('#f1c6a2'), hair: '#f1c6a2', hairStyle: 'bald', jacket: 0x161618, shirt: 0x222226, pants: 0x1e1e22, shoes: 0x121212, buff: true } },
  { id: 'joe', name: 'Joe', m: 1, look: { skin: S('#e8bea0'), hair: '#e4e0d8', beard: '#e4e0d8', hat: { type: 'beanie', color: 0xd02a22 }, shirt: 0x8ab8d8, pants: 0x8ab8d8, shoes: 0xe8e8e8 } },
  { id: 'luka', name: 'Luka', m: null, look: { skin: S('#e4b08a'), hair: '#3a2a20', hairStyle: 'curly', jacket: 0x4a5a3a, shirt: 0xe8e0d0, pants: 0x2a2a2e, wide: true, shoes: 0xd8d0c0, chain: 0xc8ccd0 } },
];

// ------------------------------------------------------------ the LED ticker: random things people in the office say
const TICKER = [[null, CHAT], [null, CHAT], ['perre', ['New episode is out!', 'Did you see the match?', 'How is everyone doing?', 'Offside. Never offside.']], ['daan', CALL], ['daan', DAP], ['daan', ["Ayyy! What's up, my guy?"]],
  ['kiara', CLEANING], ['liselot', YOGA_LINES], ['owen', ["Let's make it look good instead.", 'Inspire me..', 'We are soooo back.', 'Aaaaalright man alright....']],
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
  daan: { a: 9.5, b: 17.33, gaps: (d) => [[13.75 + hash(dayKey(d) + 'd1') * 0.5, 17 + hash(dayKey(d) + 'd2') * 0.1]] },   // 4-5 hours somehow: meeting at 2, pops back at 5 for 20 min
  perre: { days: (d) => [1, 3, 4].includes(wd(d)), a: 12, b: 16 },                        // Monday, Wednesday and Thursday; the busiest schedule you can imagine
  bente: { days: (d) => [1, 2, 4].includes(wd(d)), a: 9.25, b: 17.92 },                    // not on Wednesday or Friday
  samira: { a: 9.25, b: 17.92 }, jip: { a: 9.25, b: 17.92 },
  quirine: { a: 9.25, b: 17.25 }, denise: { a: 9.25, b: 17.25 },
  yana: { days: yanaDay, a: 9.75, b: 16.75 },
  rein: { a: 9.25, b: 17.92, gaps: () => [[13.5, 13.85]] },                               // walking Frietje after lunch
  tom: { a: 9.0, b: 17.92 },
  rob: { days: (d) => someDays(d, 'rob', 3), a: 11, b: 18 },
  sjoerd: { a: 10, b: 18.25 },
  erifili: { days: (d) => wd(d) === 4 || wd(d) === 5, a: 10, b: 18.25 },                  // Thursday and Friday
  sem: { days: (d) => someDays(d, 'sem', 2), a: (d) => 10 + hash(dayKey(d) + 'sem') * 4, len: 3.5 },   // some days, 3-4 hours
  geri: { a: 10, b: 18.25 },
  joep: { a: 8.5, b: 16, gaps: (d) => [...(hash(dayKey(d) + 'jgym') < 0.5 ? [[14 + hash(dayKey(d) + 'jg2'), 15.5 + hash(dayKey(d) + 'jg2')]] : []),   // gym every other day
    ...(hash(dayKey(d) + 'jwalk') < 0.4 ? [[13.5, 13.85]] : [])] },                                                                             // sometimes on Rein's walk
  aurelion: { days: (d) => someDays(d, 'aur', 2), a: 10, b: 19.25 },
  liselot: { days: (d) => wd(d) === yogaDay(d), a: 7.75, b: 9.5, exact: true },             // ONLY there for the yoga class
  enzo: { a: 9.5, b: 17.92 },
  owen: { a: 9.25, b: 17.92 },
  kiara: { a: 11.83, b: 14, exact: true },                                                 // in at 11:50, lunch at 12:50, gone around 2
  kris: { a: 10, b: 19 },
  joe: { a: 11, b: 19.5 },
  luka: { days: (d) => someDays(d, 'luka', 4), a: 10, b: 18.25, gaps: (d) => (hash(dayKey(d) + 'gym') < 0.5 ? [[15 + hash(dayKey(d) + 'g2'), 16.5 + hash(dayKey(d) + 'g2')]] : []) },   // gym every other day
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
  // ...but only while still inside the blocked patch the end itself stands in (sitting in a chair, leaning on a counter)
  function solid(ax, az, x, z) { const L = Math.hypot(x - ax, z - az), n = Math.ceil(L / 0.08); for (let k = 0; k <= n; k++) if (!isBlocked(ax + (x - ax) * k / n, az + (z - az) * k / n)) return false; return true; }
  function los(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.08), aIn = isBlocked(ax, az), bIn = isBlocked(bx, bz);
    for (let k = 1; k < n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (isBlocked(x, z) && !(t * L < 0.45 && aIn && solid(ax, az, x, z)) && !((1 - t) * L < 0.45 && bIn && solid(bx, bz, x, z))) return false;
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
  // walk to a spot: the route is worked out when the walk actually starts (from wherever they are by then),
  // so several walks queued at once (a tour past a few desks) never start from a stale position
  function goTo(n, spot, o = {}) { return { go: [], lazy: true, spot, arms: o.arms, speed: o.speed }; }
  function pathTo(n, spot) {
    const pts = [];
    let sx = n.x, sz = n.z;
    if (n.at && n.at.via) for (const p of [...n.at.via].reverse()) { pts.push(p); [sx, sz] = p; }
    const entry = spot.via ? spot.via[0] : [spot.x, spot.z];
    pts.push(...route(sx, sz, entry[0], entry[1]), entry);
    if (spot.via) pts.push(...spot.via.slice(1), [spot.x, spot.z]);
    return pts;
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
    const gk = gatherNow(now);
    if (!gk) n.gatherSpot = null;
    else if ((role !== 'chef' || n.served === dayKey(now)) && (gk !== 'lunch' || byId.kiara.here) && joinGather(n, now, gk)) return;
    if (role === 'chef') {
      const h = hours(now), today = dayKey(now);
      if (h >= PLATES_AT && h < LUNCH_AT) {     // plates are out on the island: Kiara stands behind them, and from 12:49:30 calls every 10 seconds
        if (n.at !== ISLAND_K) n.plan.push(goTo(n, ISLAND_K));
        n.plan.push(stay(ISLAND_K, 3, { arms: 'none', tick: () => {
          const t = hours(lastNow) + lastNow.getSeconds() / 3600, b = Math.floor(t * 360);
          if (t >= CALL_AT && n.readiB !== b) { n.readiB = b; say(n, 'Lunch readii!', 3); }
        } }));
        return;
      }
      if (h >= LUNCH_AT && n.served !== today) { n.served = today; n.plan.push(stay(n.at || CLEAN[0], 3, { arms: 'dap', start: () => say(n, 'Lunch readii! Come come come!', 4) })); if (lastP && Math.hypot(lastP.x - DINE.x, lastP.z - DINE.z) > 5) { approachCool = 0; n.apCool = 0; act(n, 'approach', ['kiara']); } return; }
      if (h < LUNCH_AT) { const spot = pick(CLEAN.filter((c) => c !== n.at)); n.plan.push(goTo(n, spot), stay(spot, rnd(7, 14), { arms: 'wipe', start: () => say(n, pick(['Chop chop!', 'Smells good, right?', 'Almost ready!', 'Who ate the croutons?'])) })); return; }
      if (Math.random() < 0.22 && act(n, 'water', [])) return;
      const spot = pick(CLEAN.filter((c) => c !== n.at));
      if (Math.random() < 0.18) { n.plan.push(goTo(n, COFFEE), stay(COFFEE, rnd(5, 9), { arms: 'none', start: () => say(n, pick(['Coffee, anyone?', 'Break time.', 'Mmm.'])) })); return; }
      n.plan.push(goTo(n, spot), stay(spot, rnd(7, 15), { arms: 'wipe', tick: (dt) => { if (Math.random() < dt * 0.06) say(n, pick(CLEANING)); } }));
      return;
    }
    if (role === 'yoga') {
      const h = hours(now);
      if (!atHome) { n.plan.push(goTo(n, YOGA)); return; }
      const hand = Math.random() < 0.22;
      n.plan.push(stay(YOGA, hand ? rnd(4, 6) : rnd(6, 10), { arms: hand ? 'handstand' : Math.random() < 0.6 ? 'yoga' : 'none', start: () => say(n, hand ? 'And... handstand.' : pick(YOGA_LINES)) }));
      return;
    }
    if (YOGIS.includes(n.id) && yogaNow(now) && byId.liselot.here) {        // Liselot's class around the lunch table
      const spot = n.yogaSpot && n.at === n.yogaSpot ? n.yogaSpot : yogaSpot(n);
      if (spot) { n.plan.push(goTo(n, spot), stay(spot, rnd(6, 10), { arms: Math.random() < 0.6 ? 'yoga' : 'none', until: () => !yogaNow(lastNow) })); return; }
    } else n.yogaSpot = null;
    if (askLunch(n, now)) return;
    if (!atHome) { n.plan.push(goTo(n, n.home), stay(n.home, rnd(20, 60), { arms: 'type', work: role !== 'yana' })); return; }
    const r = Math.random();
    {                                            // mostly at the desk, doing their thing from the character sheet now and then
      const h = hours(now), today = dayKey(now);
      if (n.id === 'tom' && h < 9.5 && n.journal !== today) { n.journal = today; if (act(n, 'journal', [])) return; }        // journaling 9:00 - 9:30
      if (n.id === 'enzo' && h >= 10.25 && h < 11.25 && n.lunchCount !== today) { n.lunchCount = today; if (act(n, 'lunchcount', [])) return; }   // ~10:30
      if (n.id === 'kris' && h >= 12.3 && h < 12.8 && byId.kiara.here && n.prep !== today) { n.prep = today; if (act(n, 'krisprep', [])) return; }
      if (n.id === 'enzo' && h >= 10.25 && h < 11.25 && n.domLunch !== today && act(n, 'approach', ['enzo'])) { n.domLunch = today; return; }   // ...and Dom
      if (n.id === 'bente') {                // breakfast in the oven at 9:25... and then forgotten
        if (h >= 9.4 && h < 10.5 && n.bk !== today) { n.bk = today; n.bkOn = true; n.plan.push(goTo(n, OVEN), stay(OVEN, 4, { arms: 'wipe', start: () => say(n, 'Breakfast in the oven!') })); return; }
        if (n.bkOn && h >= 10.6 && Math.random() < 0.3) {
          n.bkOn = false; say(n, 'MIJN ONTBIJT!', 2.5);
          n.plan.push(goTo(n, OVEN, { speed: 3 }), stay(OVEN, 5, { arms: 'facepalm', start: () => say(n, '...charcoal. Again. Kut.', 3.5) })); return;
        }
        if (h >= 14 && Math.random() < 0.08 && act(n, 'couchwork', [])) return;
      }
      if (n.id === 'samira' && h >= 15 && Math.random() < 0.3) {   // can't focus anymore by three
        say(n, pick(["I can't focus anymore.", "It's past three. I'm done.", 'Brain: off.']));
        if (act(n, 'yap', [['enzo', 'owen', 'bente', 'jip'], ['Shut up.', 'No WAY.', 'Boiled uncle.', 'Listen. LISTEN.', 'Be serious.']]) || act(n, 'wander', [])) return;
      }
      if (n.id === 'jip' && [4, 5].includes(now.getDay()) && h >= 16 && n.drinks !== today && act(n, 'approach', ['jip'])) { n.drinks = today; return; }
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
  // pop out of the front door for a while (coffee run, meeting elsewhere), then come back to the desk
  function outing(n, secs) {
    n.plan.push(goTo(n, DOOR), { fn: () => { n.away = true; } }, stay(DOOR, secs, {}), { fn: () => { n.away = false; } });
  }
  // a free spot next to Dom, on the side the walker is coming from
  function nearDom(n) {
    const P = lastP, a0 = Math.atan2(n.z - P.z, n.x - P.x);
    for (let i = 0; i < 10; i++) {
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.6, x = P.x + Math.cos(a) * 0.85, z = P.z + Math.sin(a) * 0.85;
      if (freeSpot(x, z)) return { x, z, yaw: Math.atan2(-(P.x - x), -(P.z - z)) };
    }
    return { x: P.x + 0.8, z: P.z, yaw: PI / 2 };
  }
  let approachCool = 25;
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
      case 'pester': {                       // Samira, bothering Bente or Jip while they work
        const t = p.filter((m) => ['bente', 'jip'].includes(m.id) && free(n, m));
        if (!t.length) return false;
        const m = pick(t), lines = { a: SAM_PESTER, b: m.id === 'jip' ? JIP_BUSY : BENTE_BUSY };
        if (m.id === 'bente' && n.at === n.home) {     // Bente sits right next to her: she just leans over
          const dur = rnd(10, 18); let turn = 0, next = 0.3;
          m.busy = true; m.held = dur + 1;
          n.plan.push(stay(n.home, dur, { arms: 'talk', tick: (dt, tt) => {
            if (tt < next) return;
            next = tt + rnd(1.8, 2.8); const who = turn++ % 2 ? m : n; say(who, pick(who === n ? lines.a : lines.b), 2.4);
          }, end: () => { m.busy = false; m.held = 0; } }));
          return true;
        }
        chatWith(n, m, lines, rnd(12, 20)); return true;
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
      case 'approach': {                     // walk up to Dom and start a conversation (main.js shows it)
        const A = APPROACH[args[0]];
        if (!A || approachCool > 0 || n.apCool > 0 || !lastP || !hooks.canApproach?.() || Math.hypot(lastP.x - n.x, lastP.z - n.z) > 16) return false;
        const talk = A(n, lastNow); if (!talk) return false;
        approachCool = 70; n.apCool = 420;
        let said = false;
        const go = (tries) => n.plan.push(goTo(n, nearDom(n), { speed: 1.6 }), { fn: () => {
          if (said) return;
          if (lastP && Math.hypot(lastP.x - n.x, lastP.z - n.z) < 1.8 && hooks.canApproach?.()) { said = true; hooks.onApproach?.(n, talk); }
          else if (tries > 0) go(tries - 1);
        } });
        go(2);
        return true;
      }
      case 'coffee': {                       // Yana takes a couple of people to the coffee shop around the corner
        const t = shuffled(p.filter((m) => ['owen', 'geri', 'enzo'].includes(m.id) && free(n, m))).slice(0, 2);
        if (!t.length) return false;
        say(n, 'Coffee at the corner?');
        const secs = rnd(70, 120);
        for (const m of t) { m.plan = []; m.step = null; m.plan.push(stay(m.home, 1.5, { arms: 'type', start: () => say(m, pick(['Yes!', 'Go on then.', 'Always.'])) })); outing(m, secs); }
        outing(n, secs);
        return true;
      }
      case 'elsewhere':                      // Perre, off to a meeting somewhere else
        say(n, pick(['Off to a meeting. Ciao ciao!', 'Another meeting. Back later!', 'Gotta run!']));
        outing(n, rnd(90, 180));
        return true;
      case 'couchwork':                      // Bente takes her laptop to the lounge couch for the afternoon
        if (COUCH_A.taken) return false;
        n.plan.push(goTo(n, COUCH_A), stay(COUCH_A, rnd(40, 80), { arms: 'type', tick: mutterTick(n) }));
        return true;
      case 'flute':
        n.plan.push(stay(n.home, rnd(10, 18), { arms: 'flute', tick: (dt) => { if (n.sayT <= 0 && Math.random() < dt * 0.5) say(n, pick(['♪ fweee ♪', '♪ fwoo... fweep ♪', '♪ ~ fwe ~ ♪'])); } }));
        return true;
      case 'owenchat': {                     // Sem only really comes in to talk to Owen
        if (!owen.here || !free(n, owen)) return false;
        chatWith(n, owen, { a: SEM_OWEN, b: OWEN_SEM }, rnd(20, 32)); return true;
      }
      case 'draw': case 'sculpt': {          // Owen, sketchbook or a lump of clay at his desk
        const say1 = name === 'draw' ? ['*sketch sketch sketch*', 'Hmm. No.', 'oh god', "I can't with this shit man", 'it is what it is sometimes', "Let's make it look good instead."]
          : ['*squish*', 'The nose. The NOSE.', 'oh god', 'it is what it is sometimes', 'Hmm. Better.', "I can't with this shit man"];
        n.plan.push(stay(n.home, rnd(30, 60), { arms: name, tick: (dt) => { if (n.sayT <= 0 && Math.random() < dt * 0.035) say(n, pick(say1)); } }));
        return true;
      }
      case 'mealprep':
        n.plan.push(stay(n.home, rnd(12, 20), { arms: 'eat', start: () => say(n, pick(['Meal prep. Chicken, rice, broccoli.', 'Fuel.', 'Day four of the same tub.'])) }));
        return true;
      case 'feetup':                         // Aurelion in the booth, feet up on the desk
        n.plan.push(stay(n.home, rnd(25, 50), { arms: 'feetup', start: () => { if (Math.random() < 0.4) say(n, pick(['Feet up, mind clear.', 'Mm. Bon.', 'The concept is... the vibe.'])); } }));
        return true;
      case 'checkin': {                      // Enzo walks round to see what Dom, Yana, Samira, Owen and Geri are up to
        if (Math.random() < 0.3 && act(n, 'approach', ['enzo'])) return true;
        const t = p.filter((m) => ['yana', 'samira', 'owen', 'geri'].includes(m.id) && free(n, m));
        if (!t.length) return false; chatWith(n, pick(t), CHECKIN, rnd(5, 8)); return true;
      }
      case 'booth': {                        // Enzo borrows the booth when Aurelion isn't in
        const b = SEATS.aurelion;
        if (byId.aurelion.here || b.taken) return false;
        b.taken = true;
        n.plan.push(goTo(n, b), stay(b, rnd(30, 60), { arms: 'phone', end: () => { b.taken = false; }, tick: (dt) => { if (n.sayT <= 0 && Math.random() < dt * 0.06) say(n, pick(['Yes. Yes. Okay.', 'Booth life.', 'Can you hear me?'])); } }), { fn: () => { b.taken = false; } });
        return true;
      }
      case 'phonebye':
        n.plan.push(stay(n.home, 3.5, { arms: 'phone', start: () => say(n, 'Mhm. Yea. Ok. Bye.') }));
        return true;
    }
    return false;
  }
  // ~12:00: a few people (Joe nearly every day) walk over to Enzo to ask if they can still join lunch
  const lunchAsks = { day: '', count: 0, cool: 0 };
  function askLunch(n, now) {
    const h = hours(now), e = byId.enzo, today = dayKey(now);
    if (h < 11.95 || h >= 12.3 || !weekday(now) || n === e || ['chef', 'yoga'].includes(n.def.role)) return false;
    if (lunchAsks.day !== today) { lunchAsks.day = today; lunchAsks.count = 0; lunchAsks.cool = 0; }
    if (n.askedLunch === today || lunchAsks.count >= 4 || lunchAsks.cool > 0 || !free(n, e)) return false;
    if (Math.random() > (n.id === 'joe' ? 0.6 : 0.04)) return false;
    n.askedLunch = today; lunchAsks.count++; lunchAsks.cool = 25;
    chatWith(n, e, { a: n.id === 'joe' ? JOE_ASK : JOIN_ASK, b: JOIN_YES }, rnd(6, 8));
    e.held = 30;                              // Enzo stays at his desk until they get there
    return true;
  }
  // the lunch plates on the island: out at 12:48, one gone for everyone who picks one up
  const plates = new THREE.Group(), plateMat = new THREE.MeshLambertMaterial({ color: 0xf4f1ea }), foodMats = [0xe0a040, 0x8fb04a, 0xc8603a].map((c) => new THREE.MeshLambertMaterial({ color: c }));
  for (let i = 0; i < 18; i++) {
    const p = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.025, 10), plateMat); p.add(dish);
    const food = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.035, 7), foodMats[i % 3]); food.position.y = 0.025; p.add(food);
    p.position.set(i % 2 ? 4.38 : 4.12, 0.985, -11.15 - Math.floor(i / 2) * 0.26);
    plates.add(p);
  }
  plates.visible = false; scene.add(plates);
  const plateDay = { day: '', taken: 0 };
  function takePlate(now) { if (plateDay.day !== dayKey(now)) { plateDay.day = dayKey(now); plateDay.taken = 0; } plateDay.taken++; }
  function updatePlates(now) {
    const h = hours(now), on = weekday(now) && h >= PLATES_AT && h < LUNCH_END && byId.kiara.here;
    plates.visible = on;
    if (on) { const left = plateDay.day === dayKey(now) ? Math.max(0, 18 - plateDay.taken) : 18; plates.children.forEach((p, i) => { p.visible = i < left; }); }
  }
  // lunch / drinks: the chairs round the dining table first, then standing round it
  const gatherSpots = [];
  function gatherSpot(n) {
    if (!gatherSpots.length) for (const [cx, cz, rx, rz, k0] of [[DINE.x, DINE.z, 2.75, 1.75, 18], [DINE.x, DINE.z, 3.3, 2.3, 22]]) for (let k = 0; k < k0; k++) {
      const a = k / k0 * PI * 2, x = cx + Math.cos(a) * rx, z = cz + Math.sin(a) * rz;
      if (freeSpot(x, z) && !isBlocked(x, z) && !gatherSpots.some((q) => Math.hypot(q.x - x, q.z - z) < 0.75)) gatherSpots.push({ x, z, yaw: Math.atan2(-(cx - x), -(cz - z)) });
    }
    const taken = new Set(npcs.filter((m) => m !== n && m.here && m.gatherSpot).map((m) => m.gatherSpot));
    if (n.gatherSpot && !taken.has(n.gatherSpot)) return n.gatherSpot;
    n.gatherSpot = shuffled(LUNCH_SEATS).find((q) => !taken.has(q)) || gatherSpots.find((q) => !taken.has(q)) || null;
    return n.gatherSpot;
  }
  function joinGather(n, now, kind) {
    const key = kind + dayKey(now);
    if (n.gatherKey !== key) {
      n.gatherKey = key; n.gatherSkip = n.def.role !== 'chef' && Math.random() < (kind === 'lunch' ? 0.08 : 0.3);
      if (n.gatherSkip) say(n, pick(kind === 'lunch' ? ['Skipping lunch. Deadline.', 'Eating at my desk today.', 'Save me some!'] : ['Not tonight, sorry!', 'Gotta run after this.', 'One more render...']));
    }
    if (n.gatherSkip) return false;
    const spot = gatherSpot(n); if (!spot) return false;
    const arriving = n.at !== spot;
    if (arriving && kind === 'lunch' && n.def.role !== 'chef') { const g = pick(GRAB); n.plan.push(goTo(n, g), stay(g, 1.2, { arms: 'none', start: () => takePlate(lastNow) })); }
    else if (!arriving && kind === 'lunch' && n.plateKey !== n.gatherKey) takePlate(now);   // placed straight at the table by a time jump
    if (kind === 'lunch') n.plateKey = n.gatherKey;
    if (arriving) n.plan.push(goTo(n, spot));
    n.plan.push(stay(spot, rnd(20, 40), { arms: kind === 'lunch' && Math.random() < 0.7 ? 'eat' : 'talk', until: () => gatherNow(lastNow) !== kind,
      ...(arriving ? { start: () => say(n, pick(kind === 'lunch' ? ['Lunch!', 'Ooh, soup.', 'Smells amazing, Kiara!', 'Finally.'] : ['Cheers!', 'Proost!', 'Friday!', 'Drinks!'])) } : {}),
      tick: (dt) => { if (n.sayT <= 0 && Math.random() < dt * 0.045) say(n, gatherLine(n, kind)); } }));
    return true;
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
    n.here = true; n.leaving = false; n.away = false; n.av.root.visible = true; n.plan = []; n.step = null; n.at = null;
    if (instant) {
      const h = n.home;
      n.x = h.x; n.z = h.z; n.yaw = h.yaw; n.at = h;
      n.plan.push(stay(h, rnd(3, 40), { arms: n.def.role === 'chef' ? 'wipe' : n.def.role === 'yoga' ? 'yoga' : 'type', work: !!h.sit && n.def.role !== 'yana' }));
    } else { n.x = DOOR.x; n.z = DOOR.z; n.yaw = 0; }
  }
  // a time jump (the TIME slider, [ ], day buttons): nobody walks, everyone is simply where they'd be
  function vanish(n) {
    if (n === owen && smash.phase !== 'idle') { if (smash.phase === 'playing') hooks.onSmashEnd?.(); smash.phase = 'idle'; owen.busy = false; }
    n.here = false; n.leaving = false; n.away = false; n.av.root.visible = false; n.work.active = false; n.bubble.style.display = 'none';
    n.plan = []; n.step = null; n.at = null; n.busy = false; n.held = 0; n.gatherSpot = null;
  }
  function place(n, now) {
    if (n === owen && smash.phase !== 'idle') vanish(n);
    arrive(n, true); n.busy = false; n.held = 0; n.gatherSpot = null; n.talking = false;
    const role = n.def.role, gk = gatherNow(now);
    if (role === 'chef') { n.plan = []; if (hours(now) >= LUNCH_AT) n.served = dayKey(now); }   // Kiara decides right away (plates, calling, cleaning)   // no "lunch is ready" if we jumped past it
    if (gk && (gk !== 'lunch' || byId.kiara.here || role === 'chef')) {
      const key = gk + dayKey(now);
      if (n.gatherKey !== key) { n.gatherKey = key; n.gatherSkip = role !== 'chef' && Math.random() < (gk === 'lunch' ? 0.08 : 0.3); }
      const spot = !n.gatherSkip && gatherSpot(n);
      if (spot) { n.plan = []; n.x = spot.x; n.z = spot.z; n.yaw = n.yawT = spot.yaw; n.at = spot; joinGather(n, now, gk); return; }
    }
    if (!role && Math.random() < 0.2) {        // shuffle a little: some people are up and about
      const w = pick(WANDER.filter((q) => !npcs.some((m) => m !== n && m.here && m.at === q)));
      if (w) { n.plan = [stay(w, rnd(4, 12))]; n.x = w.x; n.z = w.z; n.yaw = n.yawT = w.yaw; n.at = w; }
    }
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
      if (n.step.fn) { const f = n.step.fn; n.step = null; f(); return; }   // clear first: fn may interrupt() this person (a chat), which would re-queue it
      if (n.step.wait !== undefined && n.step.at && Math.hypot(n.step.at.x - n.x, n.step.at.z - n.z) > 0.3) { n.plan.unshift(n.step); n.step = goTo(n, n.step.at); }   // not there yet: walk, never slide
      if (n.step.lazy) { n.step.go = pathTo(n, n.step.spot); n.step.lazy = false; n.step.i = 0; }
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
  let first = true, dapCool = 0, lastP = null, lastNow = new Date(); let lastPhase = null;
  const tmp = new THREE.Vector3();
  const api = {
    npcs, byId, smash, dog,
    // debug: make someone do one of their sheet activities right now (window.__uv.crew.act('owen', 'guitar'))
    act(id, name) { const n = byId[id], a = (PERSONA[id]?.acts || []).find((q) => q[1] === name); n.plan = []; n.step = null; if (name === 'approach') { approachCool = 0; n.apCool = 0; } return act(n, name, a ? a.slice(2) : []); },
    update(dt, now, P, playing, inside = true) {
      const jump = first ? 1e9 : Math.abs(now - lastNow) / 60e3;   // minutes the clock just skipped (0 while it simply runs)
      lastP = P; lastNow = now;
      if (jump > 0.5) {                        // the time was changed: put everyone where they'd be, instantly
        const shuffle = jump >= 2;                 // a real jump (slider / [ ] / day): everyone gets re-placed
        if (shuffle) for (const n of npcs) n.gatherSpot = null;
        if (hours(now) < LUNCH_AT) { plateDay.taken = 0; byId.kiara.served = null; for (const n of npcs) n.plateKey = null; }   // back before lunch: all the plates are out again
        for (const n of [...npcs].sort((a, b) => (b.def.role === 'chef') - (a.def.role === 'chef'))) {   // Kiara first: lunch needs her there
          const want = n.sched(now);
          if (want && (!n.here || n.leaving || shuffle)) place(n, now);
          else if (!want && n.here) vanish(n);
        }
      } else for (const n of npcs) {          // who should be in right now?
        const want = n.sched(now);
        if (want && !n.here) arrive(n, false);
        else if (want && n.leaving) { n.leaving = false; n.plan = []; n.step = null; }
        else if (!want && n.here && !n.leaving) leave(n);
      }
      first = false;
      lunchAsks.cool -= dt;
      updatePlates(now);
      // plates out / lunch / drinks just started: people wrap up what they're doing within a few seconds and go
      const hNow = hours(now), phase = (gatherNow(now) || '') + (weekday(now) && hNow >= PLATES_AT && hNow < LUNCH_AT ? 'plates' : '');
      if (phase !== lastPhase) {
        if (lastPhase !== null && phase) for (const n of npcs) {
          if (!n.here || n.leaving || n.away || n.busy || n.talking || n.held > 0 || (phase === 'plates' && n.def.role !== 'chef')) continue;
          const st = n.step || n.plan[0], t0 = n.step ? n.t : 0;
          if (st && st.wait !== undefined && !st.hold) { st.wait = Math.min(st.wait, t0 + (n.def.role === 'chef' ? 0 : rnd(0.5, 8))); n.plan = n.step ? [] : [st]; }
        }
        lastPhase = phase;
      }
      approachCool -= dt;
      for (const n of npcs) {
        if (n.apCool > 0) n.apCool -= dt;
        if (!n.here) continue;
        runStep(n, dt, now);
        if (!n.here) continue;   // just walked out of the door this frame: stay hidden
        if (n.armsOT > 0) { n.armsOT -= dt; n.av.arms = n.armsO; }
        // turn to face Dom for a moment after talking to him (if standing)
        if (n.faceT > 0) { n.faceT -= dt; if (n.av.pose !== 'sit') n.yawT = Math.atan2(-(P.x - n.x), -(P.z - n.z)); }
        if (n.yawT !== undefined) { let d = n.yawT - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * Math.min(1, dt * 10); }
        n.av.root.position.set(n.x, 0, n.z); n.av.root.rotation.y = n.yaw;
        n.av.root.visible = !n.away && !(inside && n.z > -0.2);           // out on the street: hidden while you're indoors (the street is blacked out)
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
        if (!n.here || n.away) continue;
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
      const P_ = PERSONA[n.id], gk = gatherNow(lastNow);
      const lines = gk && n.gatherSpot && n.at === n.gatherSpot ? [gatherLine(n, gk)] : P_ ? [pick(P_.talk)] : n.def.lines || [pick(GENERIC)];
      if (n.id === 'enzo') { n.armsO = 'dap'; n.armsOT = 1.8; hooks.onDap?.(n); }   // the too-long mid high five
      return lines.map((l) => `${n.name.toUpperCase()}: ${l}`);
    },
    // keep someone standing there, facing Dom, while main.js shows a conversation they started
    hold(n) {
      n.talking = true;
      if (!(n.step && n.step.hold)) interrupt(n, { hold: true, wait: 1.8, pose: 'stand', arms: 'talk', tick: () => { if (n.talking) { n.t = 0; n.faceT = 0.3; } } });
    },
    // Luka takes Dom up on the smoke he offered: off to the tree too
    smokeWith(n) { n.plan = []; n.step = null; smokeBreak(n); },
    // the dialogue menu: what Dominic can ask this person
    asks(n) {
      const gk = gatherNow(lastNow), extra = gk && n.gatherSpot && n.at === n.gatherSpot
        ? [[gk === 'lunch' ? "How's the food?" : 'Cheers!', () => [gatherLine(n, gk), gatherLine(n, gk)]]] : [];
      return [...extra, ...(ASKS[n.id] || [])].map(([label, reply, id, then]) => ({ label, id, then: then && (() => then(n, lastNow)),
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
