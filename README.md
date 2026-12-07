# Uni_Verse Office

A walkable, real-time recreation of the Uni_Verse studio at Lijnbaansgracht 297h, Amsterdam.
The look is Pokémon Emerald-style 2D pixel art: an orthographic, pixel-snapped top-down view over low-poly geometry with
tiny pixel textures and a low-res render using 5-bit colour and dithering. A Mega Man Legends-style chase cam is optional.

## Play it online
**https://certifiedlame.github.io/uni-verse-office/** runs in any browser, phones included (hold the phone sideways).
The online version has the same jukebox music as the USB build. The music files themselves stay out of the repo (assets/music is git-ignored); deploy.mjs bakes them into the page.
To update it, run `npm run deploy`. It builds the web version and pushes it to the `gh-pages` branch, which Pages serves.

## Playing it (USB stick)
Copy both files in **`dist/`** onto the stick, then double-click **`Play Uni_Verse Office.cmd`**. It opens the game full-screen in its own Edge (or Chrome) window.
You can also double-click `Uni_Verse_Office.html` to play it in any browser.

When you press start, the character walks in through the front door. You can walk back out and stroll along the street; **walking off either end of the street ends the game**, unless you've picked up a ciggie from Geri: then you go for a smoke by the tree out front instead (the tin tray on the tree pit works too):
the end card shows and the window closes. If a browser refuses to close the window, it tells you to close it yourself.
It's one self-contained file and needs no internet or install. The in-game clock follows the computer's real time. The sun and moon are placed where they really are over Amsterdam at that moment, so low winter sun pours through the front windows, sunsets turn golden, and at night the lamps and the windows upstairs light up.

| Key | Action |
|---|---|
| Arrows / WASD | walk (hold **Shift** to run) |
| Z / Space / Enter | talk / inspect (a **!** appears when something or someone is nearby) |
| X | strike a (menacing) pose |
| C / Tab | cycle camera presets: default (almost flat, a touch of depth) / flat / mid / Legends |
| , and . / slider | blend the camera anywhere between Emerald and Legends (bottom-left slider, remembered) |
| M | mute Dominic's velcro-pants and keychain sounds |
| TIME slider | scrub through the day to preview the lighting (NOW goes back to the real clock) |
| + / - | zoom the Emerald cam |
| Q / R or mouse drag | turn the Legends cam |
| [ / ] | move the clock back / forward 30 min (to preview dusk or night) |
| P | cycle the pixel size · **O** toggles the vertex wobble · **H** hides the help |

Gamepads work too: left stick to walk, A to talk, B to run, Y for the camera, right stick to turn, triggers to strike a pose.

**Phones and tablets**: hold the phone sideways. Put your thumb anywhere on the left half for a joystick (push it all the way to run).
Use **A** to talk, hold **B** to run, and tap **POSE** and **CAM**. Drag on the right half to turn the Legends cam. On touch screens the game renders
with chunkier pixels, smaller shadow maps and no floor reflections, so it stays smooth.

## The crew
Everybody has their own desk (see `SEATS` in `src/crew.js`) and mostly works there. Their PC boots when they sit down.
Now and then they get up for a coffee, wander off, or walk over for a chat (speech bubbles). Walk up and press Z to talk to anyone.
People without a desk drop in now and then. Schedules follow the in-game clock, so the TIME slider moves people in and out of the office.
- **Daan**: in from 9, off to a meeting around 2, back at 5 for twenty minutes. Mostly on calls, pacing the meeting room. He daps you up whenever he sees you.
- **Perre**: in from 12 till 4, always on the move and debating with Jip, Bente and Samira.
- **Yana**: in two days a week (mostly Wednesday and Thursday), working on her own laptop.
- **Kiara**: the chef. She keeps the kitchen spotless.
- **Liselot**: yoga on Wednesday or Thursday from 8:00 to 9:30, sometimes stays for a coffee.
- **Sem**: drops in at random.
- **Frietje**: Rein's windhond. She's very anxious and slinks away whenever you get close, unless she's in her bed (under the desks between Rein and Tom). In there she lets you give her a careful scratch.
- **Owen**: stand in front of him and strike a pose (X / trigger / POSE). He'll head for the sofa to play Smash. Press Z at the sofa to sit down and play.
  Push the stick to get up again (he won't take it well).

Everyone else is in all day for now; proper hours can follow.

Behaviour patterns and conversation topics come from the character sheet (v001), in `PERSONA` in `src/crew.js`: what each person says when you talk to them, little desk mutterings, and activities picked now and then. Examples: Owen playing guitar on the green couch, Geri, Luka and Erifili going out to the tree for a smoke, Sjoerd calling people over to his screen, Enzo's lunch count, Samira's would-you-rather rounds, Joe's rants (with Kris laughing), Kiara watering the plants, and Daan dapping up everyone he passes. Debug: `__uv.crew.act('owen', 'guitar')`. Everyone's look is a placeholder that is easy to change in `CREW` in `src/crew.js`.
The options are listed at the top of `src/avatar.js`.

## Layout
- **Street**: Lijnbaansgracht with the canal, trees, parked cars, the railing, bikes and bollards, plus the 294–299 facades. Herringbone paving and murky canal colours taken from street view.
- **No. 297**: the lounge (cloud sofa), the kitchen and travertine island, the dark oval dining table,
  the steel-and-glass meeting room, and the courtyard out back.
- **No. 296 (the workfloor)**: five desk pods (every desk has a monitor and a PC, and the chairs are all different), a desk against the party wall,
  two closets, the cyan couch, the printer and the dog bed. Three doorways lead through to 297.
- **Toilets**: two separate little rooms, each with a tiny sink and mirror (one off the workfloor, one off the lounge).
- **Phone booth**: in the front corner of the lounge.

## Development
```
npm install
npm run build     # -> dist/Uni_Verse_Office.html
npm run watch     # rebuild on save
```
Source code lives in `src/`:
- `world.js`: all the geometry and furniture, plus the interactable text
- `textures.js`: the procedural pixel textures
- `avatar.js`: the character rig: hairstyles, outfits and poses (sit, type, phone, wipe, dap, game, menace, yoga)
- `crew.js`: the crew, with seats, schedules, walking routes, chit-chat, Daan's dap-ups and the Smash challenge
- `sfx.js`: synthesised walk sounds (nylon swish, velcro crackle, key jingle)
- `main.js`: the renderer, cameras, input, time of day and HUD wiring

## Jukebox music

Drop `.mp3` / `.m4a` / `.ogg` files into `assets/music/` and run `npm run build`. They're baked into the single HTML file (so it still works offline from the USB stick) and play in alphabetical order. Walk up to the jukebox and press Z: each press plays the next track, and the volume rises as you get closer.
