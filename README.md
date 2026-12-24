# avatar-pane

An animated avatar that lives in a side pane beside the chat and reacts to what Claude is doing:

| Mode | When |
| --- | --- |
| Idle | nothing is happening |
| Thinking | a turn started, the model is reasoning, or a tool just returned |
| Writing | Claude is streaming its reply |
| Running *Tool* | a tool call is in progress (the tool's name is shown), until the last of them ends when several run at once |
| Done | the turn just ended (for 8 seconds, then back to Idle) |

## Install

```
/plugin install avatar-pane --marketplace spencergaffin/avatar-pane
```

Answer `y` to add the marketplace, then pick a scope. Baking new skins needs Node and a local Chromium (Playwright); the included skins play without either.

## Changing the look

- **Switch skins:** `/avatar donut`, `/avatar monkey`, `/avatar flock`, `/avatar black hole`, `/avatar octopus`, `/avatar eris`, `/avatar robot`, `/avatar cat`, `/avatar ghost`, `/avatar blob`. The choice is remembered across sessions. `/avatar` alone reopens the pane.
- **Watch one state:** `/avatar show thinking` holds the avatar on one state (`idle`, `thinking`, `writing`, `running`, `done`) so you can watch its loop, and the flight into it, for as long as you like. Another `/avatar show <state>` flies to that one; `/avatar show off` goes back to following Claude, landing on whatever Claude is doing by then.
- **Take the tour:** `/avatar tour` plays every state of black hole, flock, donut, flock and black hole, about 8 seconds each (3 and a half minutes in all). The octopus's Running goes on longer there: it lands already on its way into camouflage, and the tour waits until it has hunted (`hunting` in `hooks/course.ts`). `/avatar tour monkey flock` plays those. It ends on the avatar you had before; any other `/avatar` command ends it early.
- **Tune it in the pane:** `/avatar tune` (below).
- **Default skin and speed:** the `skin` and `speed` options in the config menu.
- **Redraw a hand-drawn skin:** edit `hooks/skins.ts`. Every skin has frames and a color per mode.

## The tuner (`/avatar tune`)

Pick a skin and a state (or "all states"), then change:

- **Motion, loop length, frames per second, turns** — how it moves.
- **Zoom, tilt (pitch), turn (yaw)** — the camera.
- **Light angle, light height, contrast** — Charlight's lighting.
- **Characters** — a ramp (`donut`, `fine`, `blocks`, `digits`, `binary`) or your own, faint to heavy; **edges** draws outlines.
- **Caption** — the state's label.
- **Colors (every skin)** — every avatar uses one color scheme, the monkey's to start with (`theme.json`): ink, background and each state's caption color. Changing it here changes it for all skins, including new ones.
- **Avatar width** — how wide the avatar draws. Every skin draws in the same box (width × 0.825, so 560 × 462 by default), fitted to the box, so a tall shape and a wide one come out the same size.

A preview of the selected state shows under the controls. **Apply** re-bakes the skin with Charlight (a few seconds); **Use this skin** makes it the avatar. **New skin from a shape** makes a skin from any Charlight shape (`sphere`, `cube`, `knot`, `gem`, `heart`, `star`, `helix`, `mug`, `rocket`, ...) and bakes it. Every setting is saved in `ascii/<skin>.json`.

## The avatars

- **donut** and **monkey** are baked from 3D models (below). While Claude writes, the donut is a murmuration, the same one as the black hole's.
- **black-hole** is the donut turned into a black hole: a flat ring of dust, lit like the donut and seen along the paths light takes around one. Idle turns and sways while specks are swept up into it, under a thin ring of light: a line of dots that stand still. A running tool brings it level to stare while the dust grinds slowly round. Now and then the dust surges and the ring glares with it, never twice alike and with a calm in between, and specks drift in, each at its own pace. Writing is a murmuration.
  - **Thinking** is a storm. It turns slowly, and every few rounds it pulls in a lot of dust, faster and faster, and blows it out of both poles as thin, winding strands of smoke. How many rounds go by in between varies.
  - **Done** looks straight down into a slow swirl, which opens out of the hole and is seen once. Its rim folds over onto it, sweeping round, and slides down into the hole until all of it has gone in. There are four of it, each folding from another side, so the part that is left the longest is somewhere else each time (`takes` in `skin.json`). The stars behind stay where they are throughout. Idle then comes back out of that point as a longer murmuration, of four seconds, in one of five ways (spiral, fountain, burst, stream, bloom), the next each time.
  - Between idle and thinking nothing flies: it is the same hole seen from the same place, so the dust turns from calm to storm, and back, patch by patch where it is (`near` in `skin.json`, `shift` in `hooks/murmur.ts`).
  - `node tools/bake-black-hole.mjs` bakes it, with nothing but Node; its `STATES` list holds every speed, angle and brightness.
- **octopus** is an octopus under water: an eye on the side of its head, no more than a small bump in a dark socket, its body hanging behind that like a bag, and eight long arms that grow out of the head, with a web between them, beaded with suckers, soft light running down them. Idle swims about, toward you and big, then off along the sides and smaller, everything trailing a little behind the body as it does in water. Each arm has a mind of its own, as an octopus's have: it rises, points and rolls over at its own pace. They weigh nothing in the water: they float and sway, and taper to fine tips (`TAPER`). Now and then one at the back, never one at the sides or in front, draws in a little in a soft bend, and lets go again (`CURLS`, `INNER`). They fan out and hang aslant in long soft bends, stream behind when it swims off, tilt toward you where the box has no room for them, and stand so that nearly always all eight can be seen. Writing is a murmuration of its own.
  - **No pattern to it.** There are four rounds, 20 seconds each, and short clips that lead out of one and into another (`course` in `skin.json`). Now and then it takes one: it goes over to another round, **turns** to face the other way, turns to **face you** (that is the fourth round, and about a fifth of the time), or, near the side of the tank, unrolls one of the arms nearest to it up the **glass** and feels it, or works its arms a little to stay where it is: a slight **push**, one arm after another, that lifts it a bit, or some **treading of water**, each arm at its own beat. Which one, and when, is left to chance: at rest a turn comes about every minute and a half, a touch about every three minutes and some work with the arms about every two, none ever on a beat. Only a turn changes which way it faces: it keeps to that in every state. All of that is in `hooks/course.ts`. If nothing more is sent, the round it is in just goes on.
  - **Thinking** is its skin at play. All of the body wears a pattern of light and dark that moves, so it is never empty: bands that march down it, comets with fading tails, drifting blots, a winding stripe, chequers that turn into each other, dark clouds passing over a bright skin, or two waves going through each other. Every few seconds the next one comes in behind a bright front that sets out at the back of the head and runs down the arms, each arm passing it on at its own pace; now and then it climbs from the tip of one arm instead, and runs down all the others. All are big, since an arm is only four or five characters across.
  - It is livelier then: it does something every few seconds, and pushes or treads water about every half a minute.
  - It swims on as in idle, frame for frame, so between the two nothing flies and nothing moves out of place, not even in the midst of a turn: only the light comes and goes (`near` in `skin.json`).
  - **Done** is a cloud of ink. Something has startled it: it lets out a burst of ink and is off, up and away from the lower right to the upper left, body first, as an octopus does it: its arms open, close and drive it on, trail after it as it glides, open once more; and it is so scared that it hides at once: within its first second its skin has taken the color of the water (`MELTS`), and all that darts off through the ink is a ripple. The cloud billows and is drawn out into a big murmuration. That much is seen once, and the murmuration goes on for as long as it is wanted (`once` in `skin.json`). When it comes back from there to rest, it faces you three times out of four (`FACES` in `hooks/course.ts`).
  - **Running** is foraging. It swims just as it does at rest, a little lower and with less of a way to go, a wave running down every arm. One of them is out, or two: each sets off on its own, stretches far out, feels to and fro, hangs in the water ahead or probes one spot (`ERRANDS`), then draws in and falls back in with the others. What its end feels runs up it as a light. Now and then it goes after something, never twice within some seconds (`WAYS` in `hooks/course.ts` says how much of it is done in each way). It always lies in wait for that (`stalk`, `ambush`): it melts into the background as below, and while it is hidden its prey comes in from the side, a small **fish**, its tail beating, or a small **crab**, its claws up and its legs running (`PREY`, `LOOKS`). Unseen it takes up its stance, and is all there again just before it strikes. It **looms**: it sinks and tips forward over what is there, the web between its legs spreads like a hood, and its legs lift off and open out to its sides, tips first, in wide bends that never reach over its head, each in its own way and never all alike twice (`SHAPES`, `POSES`), while one goes on feeling about ahead. Then it strikes. It is always the foremost leg on your side that gets it, so that what it eats can be seen (`feeding`). Either it is a small, quick **lunge**: that leg reaches out first, and the body only glides after it, leaning in as it goes, until one pull brings the catch in under the legs, behind which it is gone; nothing it catches comes before its face. Or there is something that won't come loose: two legs float out, close on it from above and below, the end of each winding round it in one small, snug loop (`winding`), and **tug**, the whole body going back with that, until it comes free. Then both sweep it in under the others, where it is gone at once. It does that half as often as the lunge. (An arm that has hold of something is worked out from where that is, so its end is always just there: `holding` in `tools/bake-octopus.mjs`.)
  - **On one clock.** What is sent to the app at once plays on one clock; what is sent after it may come in half a second early or late, and that shows as a skip. So at rest all of it is sent at once, with the flight it lands from: some four minutes of swimming, another choice of things each time, until it has hidden for the first time (`resting` in `hooks/course.ts`); and what comes after that takes over while it is hidden, where nothing shows. While it is busy, it too lands with all that it does next, at once: one thing after another for half a minute or so, and by the shortest way back to where that began, from where it goes on again (`whole` and `stretch` in `hooks/course.ts`). While something runs that ends in a hunt (`huntsAgain`), and what comes next takes over while it lies in wait in that (`LURKS`): another hunt, another way round each time, so it never becomes a loop, and nobody sees it change. Thinking never hides, so there nothing takes over for the first minute and more (`LONG_MS`), and then where that shows least (`stillest`).
  - **Camouflage.** Once idle has lasted three and a half minutes, its skin breaks up in blotches, the ends of its arms first and its head last, until only a few faint specks of it are adrift; then a bright ripple runs down it from the head, and behind that it is back. How long it stays hidden is another each time, by up to seven seconds. While it stays at rest it does so again every four minutes or so (`HIDES` in `hooks/course.ts`).
  - **For as long as you leave it.** In the cloud, the machine the mod runs on goes to sleep some minutes after Claude's last word, and then nothing more can be sent. So once it has hidden for the first time, the app gets a long swim, all at once (`wander` in `hooks/course.ts`): nine minutes of hiding, turning round and back and feeling the side, in no order and after uneven waits, that then begins again, for ever. It is one film of each, shown again and again at other times, so all of it is some 35 drawings. For as long as the machine is awake, another one takes over while it lies hidden at the end, and every other one faces you in between.
  - It comes out of a murmuration in the middle of a stroke: it lands where it moves the most, up to three times as fast as its own pace, and glides out into that over three seconds (`glided` in `hooks/course.ts`).
  - Out of writing it is thrown a little the way the flock was going, as if a wave had pushed it, and drifts back as it glides (`thrown` in `hooks/course.ts`, `THROWN` in `hooks/register.tsx`).
  - `node tools/bake-octopus.mjs` bakes it, with nothing but Node. It is a 3D model worked out in that file: `LOOK` and `SWIMS` hold its shape and its pace, `CLIPS` what it does now and then, `THINKING` and `PATTERNS` the light in its skin, `DASH` and `INK` how it leaves.
- **eris** is the goddess, leaning on both elbows under water, her chin on her hand, with a sly grin; and as long as Claude rests she goes on from there to nine more faces. Each is one picture that stays just as it is: only her hair moves, a great dark mass that floats as if it weighed nothing. While Claude thinks she stands, one hand on her hip, and looks up from under her brows; that, too, is one picture, and only her hair moves; her eyes always glow a little, and now and then flare up (`flares` in `skin.json`). She is just begun: writing, running and done have no picture of their own yet, and Idle plays on through them (`as` in `skin.json`).
  - She is made from two stills of a film, straight into characters, by the files in `tools/eris`: `cut.py` and `stand_cut.py` take each apart (the water, her hair, she herself), `move.py` and `stand.py` let her hair drift, `letters.py` makes characters of it. Those are 184 by 76, as her face needs that many. Each is the one whose own shape, seen in 3 by 5 places, comes nearest to what is there, and it stays as long as no other is plainly better, so nothing flickers.
  - Her faces in Idle are `faces` in `skin.json`, each a loop of its own (`idle-184-2.txt` and on). Eight of them belong together in twos and threes, as they are of one shot of the film. Between those there is a way drawn beforehand (`ways`; `idle-184-2-3.txt` leads from the second to the third): she turns her head, closes her eyes, sits up, in some eighty pictures at 30 a second, and nothing flies. It begins on the last of the round that it leaves and ends on the very picture of the next one's round that comes then. Between all others the flock flies, in one of the four ways below.
  - Which comes next is in `hooks/faces.ts`: along a way while there is one to a face that she has not had since she came there, and then to one of those she has not had for the longest. After a way she stays 6.5 to 9 s, after a flight 10 to 18 s (`STAYS` in `hooks/register.tsx`). She comes back from work with another face than she left with.
  - Her pictures are some eight thousand characters each, and nearly all of them stand still. So one drawing has those, and it is always on show. Where her hair moves, five or six more lie over it side by side, each with all the movement of its piece (`areas` in `skin.json`, `asideSteps` in `hooks/svg.ts`). None takes over from another. When they still took turns, some once started six seconds after the others in the app, and the pane was empty for two seconds of every round.
  - Each of those pieces has three film strips that take turns, picture by picture (`SHEETS` in `hooks/svg.ts`). While one is seen, the other two already lie at the pictures they show next, too faint to be seen. With one strip a piece of her hair was missing now and then for a single picture, most likely as the browser had not painted the next one yet. Flights have three as well.
  - Her hair flows: slow waves run out along it, from her head to its ends, and never back. A round is one whole turn of them, 3.7 s in Idle and 4.2 s while she thinks (`ROUND` in `tools/eris/film.py`), so the loop has no seam, and each of its frames is a picture of its own, 30 a second. A longer round takes more and thinner pieces: with ten of them instead of six, half as many pictures of her hair were shown.
  - Both times the water is a cloud around her that thins out into the empty pane, and it shifts all the time, like smoke: soft wisps of shade, in the color of the background, rise through it, so its characters grow fainter and clearer again. She herself (`water` in `skin.json`) lies over that. The cloud itself swells and shrinks: soft shades all around it push in and draw back, two breaths in 24 s, each at its own time, but never as far as her hair (`edge` in `skin.json`, `RIM` in `hooks/svg.ts`). All that moves on eight times a second (`TICKS` in `hooks/svg.ts`); at 60, half as many pictures of her hair were shown.
  - On her way from Idle to thinking, and back, the whole flock goes round once more, as smoke (`whirls` in `skin.json`), and takes four seconds instead of three. It does so in four ways that come in turn: a whirl, a hollow ring, a ribbon that turns over, and a winding plume (`WAYS` in `hooks/murmur.ts`), and she never goes back by the way she just came (`wayOf` in `hooks/register.tsx`).
  - The water behind her has no part in the murmurations: it fades as the flock takes off, and comes back as it lands. `behind` in `skin.json` says which characters it is written in.
  - To make her again: `pip install opencv-python-headless numpy scipy`; `python tools/eris/cut.py <first still> <clip>` and `python tools/eris/stand_cut.py <second still>`, then in the same folder `python tools/eris/film.py ascii/eris`. The stills and the clip are not in this repository.
  - The faces are made in `tools/eris/faces`, from the same clip, in one folder: `frames.py <clip>`, `clean.py` and `fill.py` (another figure is taken out of the pictures, and what he hid of her put back), `shots.py` (each drawing of the three shots in layers: her light, her hair, she herself), then `bake.py bk face 18,19,20,22,24,27,28,29,30`, `bake.py bk way 18-19,19-20,20-19,19-18,27-28,28-27,29-30,30-29`, and `write.py bk ascii/eris`. On a way, what lies between two drawings of the film is worked out from how each place moves from the one to the other, and she goes at one even pace: the film itself holds one drawing and leaps to the next (`far_` in `faces.py`).
- **flock** is a murmuration and nothing else, drawn in characters shaded like Charlight's. It is never still.
- **robot**, **cat**, **ghost** and **blob** are drawn by hand.

### The donut's dance

While Claude thinks, the donut winds itself into an endless eight with a slightly pointed top, spins there like a top, and unwinds slowly into the ring again (`hooks/dance.ts`). It spins one, two or three times round, one most often and never three twists alike in a row. Coming out of a tool or out of writing, the first two twists go the other way round. The pace is measured as it is baked: each frame changes the picture by about as much as the one before, so it slows into the ring instead of snapping back to it. Any ring-shaped skin can dance: `"motion": "dance"`, then bake it.

### Flock

Flock flies a murmuration of its own for each state, 20 to 24 seconds long and 48 for idle: a cloud of characters, heavy where the flock is thick and faint where it thins out, trailing smoke. It never makes a picture of anything, and it always stays one flock. It is stretched, bent, leaned and opened, and carried by swirls and rolling waves, each wandering at its own pace, so there is always empty space somewhere and it hardly ever looks the same. The loop has no seam, and begins somewhere else each time.

It is baked by `node tools/bake-flock.mjs`, which needs nothing but Node. How long each state's loop is, how fast it flies and how readily it opens up is in the `STATES` list there.

## Transitions: a murmuration

Every change, of state or of avatar, is one flight (`hooks/murmur.ts`), except between two states that look much the same (idle and thinking of the black hole and of the octopus), where the picture only shifts. The avatar's own characters become a flock: it opens wide, turns, rolls in waves with smoke behind it, and gathers into the next thing. It flies one of six figures (swirl, rise, sweep, spiral, bloom, ribbon), the next each time.

- **From any frame.** It can set off from any frame of any loop. What takes over is always a few frames off from what was up, so it waits up to 0.8 s for a moment in which little moves (`calmest`). The flock leaves with the motion the avatar had, and arrives with the motion of the loop it comes to.
- **No seams.** At either end the flight shows the loops' own frames, and is part flock and part that loop for some frames after and before, so there is nothing to see of the change-over. It lifts off softly and slows down all the way in, over three seconds: it glides into the new shape. The background is one color at every moment.
- **Always to the latest state.** One that comes and goes within 0.3 s is passed by. If Claude moves on while the flock is in the air, it still lands, and is seen there for about two seconds before it sets off again (`TURN_MS`): cut off in the air, where everything moves, it skipped. So the avatar may run a little behind Claude, but its motion never breaks; the label under it keeps up.
- **One drawing hands over to the next while both move.** A long loop is several drawings, and the clocks of those that load at once can be a few tenths of a second apart. So each plays on for a moment past its turn, and the next one fades in over it (`HAND` and `SPARE` in `hooks/svg.ts`). The app starts those clocks one after another as it loads the drawings, the last of forty most of a second after the first; so they are piled up in such an order that the ones that hand over to each other load side by side, and next to the flight what it lands in (`piled`).
- **No file is read whole that is too big for that.** The app lets a mod read four megabytes at a time; what is longer is read in parts (`readAll` in `hooks/register.tsx`).
- **Everything that moves lands on whole pixels, at a scale held exactly.** What moves apart from the page is painted once and pushed along. A fraction of a pixel off, or with its scale off by the last bit, its letters come out blurred, until the page paints them again: a flicker. So each drawing works out how large it is on the screen, rounds the distance between its frames to whole pixels, and is up to 2 px narrower than its place where that makes its scale a round number (`whole` in `hooks/svg.ts`). For the same reason nothing in it is clipped.
- **An ending is seen through.** A state that comes to an end of its own (done, of the black hole and of the octopus) plays to it before idle takes over, however late it came up. Something new for Claude to do doesn't wait for that.

## How it stays smooth

The mod runs in the session, which may be in the cloud, and the app shows what it draws. So it sends whole animations, as SVG that plays by itself, and never single frames. What it took to have those play without a hitch:

- **Apart from the page.** The browser can play `transform` and `opacity` animations without the page's main thread, so nothing the app is busy with holds them up. In an SVG it does that only where the zoom is exactly 1, and on a screen scaled to 125% it is not. So everything that moves is zoomed back by as much (`apart` in `hooks/svg.ts`).
- **Painted before it shows.** The browser doesn't paint what is hidden. If something turns up unpainted while it moves, the browser drops the whole picture, whatever else is in it, until it has caught up. So everything new waits in its place, too faint to change any color (`faint`). The browser paints that before it moves on to it, and what was on screen plays on meanwhile.
- **Nothing covered too soon.** A drawing's background comes in only with its characters. On a busy page those can be late, and then what is under it shows a little longer, never an empty box. And what a flight ends in turns up under it only shortly before it lands: at the takeoff, a late flight would have let it show through.
- **No long jumps.** A loop is a strip of frames that slides from one to the next. The browser paints it some way ahead, no further. So the frames are laid out with the next one always near (`arrange`), and a loop that is too large for one drawing is handed from one to the next only once that is painted.
- **No more than needed.** A change's drawings go up together, but are laid out one after another, each a while before it is needed. No more than two changes are ever up at once, and a flight takes itself out once it is over.
- **Not forgotten.** Editing the mod loads it again just as the turn ends, right when done is to show. So what Claude is doing, and which way the octopus faces, is written down (`doing` in `types/index.d.ts`), and the new copy goes on with done.
- **On time.** The app fetches the pane at most about once a second, whenever that suits it. The mod sees the fetch, and only then settles when the flight begins, so it takes off from exactly what is on screen.
- **Nothing already up is touched.** The app loads a drawing again from its beginning if anything about it changes. So nothing does, not even its description; new drawings go on top, and what they cover is taken away once it can't be seen.
- **One outline.** Every drawing shares the pane's 560 × 462 outline, so a flight and the loop it lands in are exactly the same size.

VS Code and the phone apps get the loops alone, each fading in over the last: whether they can show one drawing through another isn't known.

## ASCII animation skins (from 3D models)

Skins are baked with [Charlight](https://github.com/atomictime01-netizen/charlight) (MIT) using **its own renderer**: WebGL, 2x2 samples per character, the site's lighting and exposure, so frames match what charlight.vercel.app shows. They are drawn in one ink with Charlight's faint, wide glow, and stored as text in `ascii/<skin>/`; the pane loads each file when it's first needed.

The drawings are pure SVG text, because the app drops HTML inside an SVG. One drawing holds at most 131,072 characters. On the desktop app a loop is spread over as many drawings as it needs, so `draw` in the skin's settings picks the size freely; elsewhere, and without `draw`, the mod takes the largest size at which every state fits in one. Every state of a skin is drawn at the same size. Each frame is written once however often it is shown, so a swing, which comes back through the same frames, or a spin of a symmetric shape costs half. Every row is centered on one column and the font is held to 0.6em per character, so the drawing keeps its shape in whatever font the app has.

Included: `monkey` (Blender's Suzanne, from Charlight's test files) and `donut` (Charlight's built-in donut, the example in its README).

**From a model file** (`.blend`, `.glb`, `.fbx`, `.obj`, `.stl`, ...):

    tools/make-skin.sh path/to/model.glb my-skin

Charlight is cloned and installed once into `~/.cache/charlight` (or `$CHARLIGHT_DIR`), served locally, and driven in headless Chromium. Then `/avatar my-skin`.

**Tuning by hand:** edit `ascii/<skin>.json` and run `node tools/bake-ascii.mjs ascii/<skin>.json` (the tuner does this for you).

| Field | Meaning |
| --- | --- |
| `model` or `shape` | a model file beside the JSON, or a Charlight shape (`donut`, `sphere`, `cube`, `knot`, `gem`, `heart`, `star`, `helix`, `mug`, `rocket`, `robot`) |
| `fps` | frames per second (default 30); also settable per mode |
| `sizes` | `[columns, rows]` to bake; rows = columns / 2 keeps it square |
| `draw` | the columns to draw it at on the desktop app (one of `sizes`) |
| per mode: `motion` | `float`, `drift` (float's turn, nod and bob rocked back and forth: half the frames, so a higher fps fits), `swing`, `spin`, `flip` (end over end), `twist` (a twist travels up through the ring, always turning the same way: the ring folds into a figure 8 with its crossing where the twist is, and opens back into a ring as the twist leaves the top; the tube stays round), `dance` (see above; it paces itself, so `loop` and `turns` do nothing), `tumble`, `bounce`, `pulse`, `still`, or `murmuration` (no pose of the model but a flock, as Flock and the black hole write; `loop` is 24 unless set, always 30 fps, and it can take a `seed`) |
| `loop` | seconds per loop (frames = loop x fps) |
| `turns`, `yaw`, `pitch`, `zoom` | motion and camera |
| `light`, `lightY`, `contrast` | lighting, as in Charlight |
| `ramp` or `chars` | `donut`, `fine`, `blocks`, `digits`, `binary`, or your own characters faint to heavy |
| `edges` | draw outlines with `/ - \\ |` |
| `clip`, `clipSpeed` | which of the model's own animations to play, and how fast |
| `label` | the mode's caption (colors come from `theme.json`, shared by every skin) |
| `symmetric` | the shape looks the same turned half a turn (on for `donut` and `sphere`): spins and flips repeat halfway, so each frame is stored once and more detail fits |

Limits (Charlight's): a `.blend` file's own animation and image textures don't come through, so export GLB from Blender to keep them. The model's own animation plays inside every mode.
