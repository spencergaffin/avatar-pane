# avatar-pane

An animated avatar that lives in a side pane beside the chat and reacts to what Claude is doing:

| Mode | When |
| --- | --- |
| Idle | nothing is happening |
| Thinking | a turn started, the model is reasoning, or a tool just returned |
| Writing | Claude is streaming its reply |
| Running *Tool* | a tool call is in progress (the tool's name is shown) |
| Done | the turn just ended (for 4 seconds, then back to Idle) |

## Install

```
/plugin install avatar-pane --marketplace spencergaffin/avatar-pane
```

Answer `y` to add the marketplace, then pick a scope. Baking new skins needs Node and a local Chromium (Playwright); the included skins play without either.

## Changing the look

- **Switch skins:** `/avatar monkey`, `/avatar donut`, `/avatar robot`, `/avatar cat`, `/avatar ghost`, `/avatar blob`. The choice is remembered across sessions. `/avatar` alone reopens the pane.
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

Skins are baked with [Charlight](https://github.com/atomictime01-netizen/charlight) (MIT) using **its own renderer**: WebGL, 2x2 samples per character, the site's lighting and exposure, so frames match what charlight.vercel.app shows. Frames are baked in seven sizes (36 to 120 columns). On the desktop app, VS Code and the phones, each state's loop is sent once as a self-playing SVG (`hooks/svg.ts`): every frame is one block of text (HTML inside the SVG), stacked in a film strip and slid up one frame at a time by a single CSS animation. The app plays it locally, so nothing crosses the network per frame and no frame is skipped or doubled. Because the strip is HTML, the browser can slide it on its own, off the page's main thread: when the app is busy (a long reply streaming into the chat, a new drawing loading), the avatar keeps moving. Drawn as SVG text, the same loop froze for about 0.3 s after each moment the app was busy. One SVG is capped at 131,072 characters, so the mod picks the largest frame size at which every state's whole loop fits (one size for the whole skin, so a change of state keeps the same grid). Each distinct frame is written once and the animation's keyframes go back to it each time it comes round, so a swing (which comes back through the same frames) or a spin of a symmetric shape costs half. Nothing is drawn through SVG `<use>` copies, which make a drawing slower to load and so start its clock late. Detail, frame rate and loop length trade against each other inside that cap: the per-mode `fps` and `loop` set the balance. Characters are drawn in one ink with Charlight's faint, wide glow. The font is held to 0.6em per character and each frame is placed by its center column in the font's own character widths, so in a wider or narrower monospace font the drawing only stretches evenly about its middle and no row sticks out past another. Loops play at 30 frames a second: an even two screen refreshes per frame at 60 Hz and four at 120 Hz. A rate that doesn't divide the screen's (24 or 28) shows some frames longer than others, which reads as judder. The frames are stored as text files in `ascii/<skin>/`, and the pane loads each one only when it's first needed. Every drawing is opaque in the skin's background color from its first paint, so the box never blanks or flashes, whatever the app paints under a drawing while it loads.

## Transitions: a murmuration

A change never cuts from one loop to the next. The avatar's own characters fly, like a flock of starlings or a drift of smoke, from the pose on screen into the new loop, and land on the frame of it closest to where they set off, so the loop carries on from there (`hooks/murmur.ts`).

| Change | Flight | How it moves |
| --- | --- | --- |
| State (thinking, writing, a tool, done, idle) | 2.0 s | a small murmuration: the flock loosens, swirls and gathers into the new motion |
| Avatar (`/avatar donut`, `/avatar monkey`, ...) | 2.6 s | a murmuration: the flock spreads wide, rolls in waves, trails smoke, and gathers into the new shape |

How it works:

- **Matching the birds.** The characters of both shapes are matched one to one by sliced optimal transport (each character becomes a bird, its shade its weight), so every bird has the shortest flight it can.
- **Momentum.** The flock takes off moving the way the avatar was moving: the mod reads each loop's motion around every bird (where transport carries the birds a few frames on), so a spinning donut's birds go on spinning and a twisting one's go on twisting, then ease off and peel away toward where they land. They come in moving the way the new loop moves, so the loop takes over a flock already in its motion. The flock rises into the air and comes down without a jolt. Nothing stops or holds anywhere from one loop to the next.
- **The flight.** Birds follow a curl-noise current (swirling, never bunching) and a slow wave through the flock. Each frame is drawn back into characters with a soft blur, with smoke trailing behind the birds. The first and last few frames blend with the loops themselves as they play, so the landing is exact.
- **Computed live in the mod.** The flight is computed when the change happens, in small steps so other hooks never wait. Hooks run without a JIT, so this takes about a second for a state change and a second and a half for an avatar change. The mod learns how long (it starts by allowing 1.5 s for a state change and 2 s for an avatar change, so even the first flight is never late) and starts the flight from where the avatar will be by the time it's ready.
- **Played by the app.** Like the loops, a flight is sent as self-playing SVG film strips at 30 frames a second. A state change's flight usually fits in one SVG; one that doesn't (an avatar change, about 100,000 and 80,000 characters) is split into drawings put up one after another. Every drawing starts with 0.3 s of exactly what is already on screen and runs 0.3 s into the next one. A drawing starts its clock a moment before the app first paints it, and the overlap hides that.
- **One clean-up per change.** Nothing is taken away while a flight is in the air (taking a drawing away costs the app a moment's work, which could hold up the frame on screen). A second after the new loop lands, everything under it goes at once.
- **Never cut short.** A change that comes mid-flight waits: the next flight is worked out while the flock is in the air and sets off from the flock as it lands, toward the latest state (any passed by in between are skipped). The avatar may run a little behind Claude, but its motion never breaks, however fast the states come (a tool, then thinking, then writing).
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
