# avatar-pane

An animated avatar that lives in a side pane beside the chat and reacts to what Claude is doing:

| Mode | When |
| --- | --- |
| Idle | nothing is happening |
| Thinking | a turn started, the model is reasoning, or a tool just returned |
| Writing | Claude is streaming its reply |
| Running *Tool* | a tool call is in progress (the tool's name is shown), until the last of them ends when several run at once |
| Done | the turn just ended (for 4 seconds, then back to Idle) |

## Install

```
/plugin install avatar-pane --marketplace spencergaffin/avatar-pane
```

Answer `y` to add the marketplace, then pick a scope. Baking new skins needs Node and a local Chromium (Playwright); the included skins play without either.

## Changing the look

- **Switch skins:** `/avatar monkey`, `/avatar donut`, `/avatar robot`, `/avatar cat`, `/avatar ghost`, `/avatar blob`. The choice is remembered across sessions. `/avatar` alone reopens the pane.
- **Watch one state:** `/avatar show thinking` holds the avatar on one state (`idle`, `thinking`, `writing`, `running`, `done`) so you can watch its loop, and the flight into it, for as long as you like. Another `/avatar show <state>` flies to that one; `/avatar show off` goes back to following Claude, landing on whatever Claude is doing by then.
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

## ASCII animation skins (from 3D models)

Skins are baked with [Charlight](https://github.com/atomictime01-netizen/charlight) (MIT) using **its own renderer**: WebGL, 2x2 samples per character, the site's lighting and exposure, so frames match what charlight.vercel.app shows. Frames are baked in seven sizes (36 to 120 columns). On the desktop app, VS Code and the phones, each state's loop is sent once as a self-playing SVG (`hooks/svg.ts`): every frame stacked in a film strip, slid up one frame at a time by a single CSS animation. The app plays it locally, so nothing crosses the network per frame. In a corner of each loop a speck in the background's own color moves all the time: with nothing else moving on screen, the desktop app was seen to show only about half of a loop's frames. The drawing is pure SVG: the app scrubs every drawing it shows and drops HTML inside an SVG (`foreignObject`), so frames are SVG text. One SVG is capped at 131,072 characters, so the mod picks the largest frame size at which every state's whole loop fits (one size for the whole skin, so a change of state keeps the same grid). Each distinct frame is written once and the animation's keyframes go back to it each time it comes round, so a swing (which comes back through the same frames) or a spin of a symmetric shape costs half. Nothing is drawn through SVG `<use>` copies, which make a drawing slower to load and so start its clock late. Detail, frame rate and loop length trade against each other inside that cap: the per-mode `fps` and `loop` set the balance. Characters are drawn in one ink with Charlight's faint, wide glow. Every row is centered on one shared column and the font is held to 0.6em per character, so the drawing keeps its shape in whatever monospace font the app has. The frames are stored as text files in `ascii/<skin>/`, and the pane loads each one only when it's first needed. A plain sheet of the skin's background color lies under every drawing and is never replaced, so the box never blanks or flashes while one loads.

## Transitions: a murmuration

A change never cuts from one loop to the next. The avatar's own characters fly, like a flock of starlings or a drift of smoke, from the pose on screen into the new loop, and land on the frame of it closest to where they set off, so the loop carries on from there (`hooks/murmur.ts`).

Every change flies the same way, for every skin: a change of state (thinking, writing, a tool, done, idle) just as much as a change of avatar (`/avatar donut`, `/avatar monkey`, ...). For 2.6 s the flock spreads wide, rolls in waves, trails smoke, and gathers into the new shape. It flies one of six figures, the next one each time, so no two flights in a row look alike:

| Figure | The flock |
| --- | --- |
| swirl | turns about its middle as it opens out |
| rise | lifts like smoke, the top first, and comes down into the new shape |
| sweep | streams out to one side in a long arc and swings back |
| spiral | winds round a long way as it goes |
| bloom | opens out every way at once and closes |
| ribbon | stretches into a ribbon with long waves rolling through it |

Each time round the six, the flock turns and sweeps the other way.

How it works:

- **Matching the birds.** The characters of both shapes are matched one to one by sliced optimal transport (each character becomes a bird, its shade its weight), so every bird has the shortest flight it can.
- **Momentum.** The flock takes off moving the way the avatar was moving: the mod reads each loop's motion around every bird (where transport carries the birds a few frames on), so a spinning donut's birds go on spinning and a twisting one's go on twisting, then ease off and peel away toward where they land. They come in moving the way the new loop moves, so the loop takes over a flock already in its motion. The flock rises into the air and comes down without a jolt. Nothing stops or holds anywhere from one loop to the next.
- **The flight.** Birds follow a curl-noise current (swirling, never bunching) and a slow wave through the flock. Each frame is drawn back into characters with a soft blur, with smoke trailing behind the birds.
- **Liftoff and touchdown.** For the first and last 0.3 s the loops themselves play. The flock lifts off from the old loop's own frame and lands on the new loop's own frame, gathered and in shape: its spread, turn, smoke and trails grow from nothing and die away to nothing. The flight comes in over the old loop, and gives way to the new one, only then, while both play the same loop. Every bird lands on a place of its own, so the landed flock draws the loop exactly. Until a bird takes off, it takes its shade from the old loop as that loop plays on, and once it is down, from the new loop. The parts of the avatar still waiting, or already down, keep moving.
- **Computed live in the mod.** The flight is computed when the change happens, in small steps so other hooks never wait. Hooks run without a JIT, so this takes one to one and a half seconds. The mod learns how long (it starts by allowing 2 s, so even the first flight is never late) and starts the flight from where the avatar will be by the time it's ready. A flight ready later than that starts that much further into its run, never replaying what was shown: up to liftoff the run is the old loop, which is on screen anyway. One that would come in only once the flock is in the air is worked out again.
- **Sent once, whole.** Like the loops, a flight is sent as self-playing SVG film strips at 30 frames a second. A flight rarely fits in one SVG, so it's split into two or three drawings, each under the cap. They go up together, in one update, with the new loop under them, 0.3 s before any of them shows, so the app has painted them by the time the flight fades in. A drawing takes 0.2 to 0.9 s to reach the app, never the same twice, so nothing is timed by when it is sent. The app starts the clocks of drawings that arrive together on the same frame, and from there each one comes in, plays its share and fades out from over the next by its own clock, while both show the same frames. The last uncovers the new loop, already in step, at touchdown. The trip can only shift the moment of takeoff: there the flight fades in over the old loop in a quarter of a second.
- **Nothing already up is touched.** The app loads a drawing again, from its first frame, if anything about it changes, even the words that describe it to a screen reader. So a drawing keeps its place, its size and its description for as long as it is up; the label under the avatar is the only thing that follows Claude at once. New drawings go on top, and what they cover, or a flight that is through, is taken away later, when it no longer shows.
- **Never cut short.** A change that comes mid-flight waits: the next flight is worked out while the flock is in the air and sets off 0.3 s after it lands, toward the latest state (any passed by in between are skipped). The avatar may run a little behind Claude, but its motion never breaks, however fast the states come (a tool, then thinking, then writing).
- **Loops only in VS Code and on the phones.** A flight's drawings lie one over another, so they have to be drawn see-through. The desktop app does that; whether VS Code and the phone apps do isn't known, so there each loop fades in over the last instead.
- **One outline for every drawing.** Loops and flights all share the pane's 560 × 462 outline, so however the app sizes the pane, a flight and the loop it lands in are drawn at exactly the same size.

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
| per mode: `motion` | `float`, `drift` (float's turn, nod and bob rocked back and forth: half the frames, so a higher fps fits), `swing`, `spin`, `flip` (end over end), `twist` (a twist travels up through the ring, always turning the same way: the ring folds into a figure 8 with its crossing where the twist is, and opens back into a ring as the twist leaves the top, pass after pass, with no frame held; the tube stays round), `tumble`, `bounce`, `pulse` or `still` |
| `loop` | seconds per loop (frames = loop x fps) |
| `turns`, `yaw`, `pitch`, `zoom` | motion and camera |
| `light`, `lightY`, `contrast` | lighting, as in Charlight |
| `ramp` or `chars` | `donut`, `fine`, `blocks`, `digits`, `binary`, or your own characters faint to heavy |
| `edges` | draw outlines with `/ - \\ |` |
| `clip`, `clipSpeed` | which of the model's own animations to play, and how fast |
| `label` | the mode's caption (colors come from `theme.json`, shared by every skin) |
| `symmetric` | the shape looks the same turned half a turn (on for `donut` and `sphere`): spins and flips repeat halfway, so each frame is stored once and more detail fits |

Limits (Charlight's): a `.blend` file's own animation and image textures don't come through, so export GLB from Blender to keep them. The model's own animation plays inside every mode.
