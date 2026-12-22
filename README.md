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

- **Switch skins:** `/avatar donut`, `/avatar monkey`, `/avatar flock`, `/avatar robot`, `/avatar cat`, `/avatar ghost`, `/avatar blob`. The choice is remembered across sessions. `/avatar` alone reopens the pane.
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

## The avatars

- **donut** and **monkey** are baked from 3D models (below).
- **flock** is a flock of over a thousand little birds, each drawn with a stroke or two, and nothing else. It is never still and never shows quite the same thing twice.
- **robot**, **cat**, **ghost** and **blob** are drawn by hand.

### The donut's dance

While Claude thinks, the donut winds itself into an endless eight with slightly pointed ends, spins there like a top, and unwinds slowly into the ring again (`hooks/dance.ts`). It spins one, two or three times round, one most often and never three twists alike in a row. Coming out of a tool or out of writing, the first two twists go the other way round. The pace is measured as it is baked: each frame changes the picture by about as much as the one before, so it slows into the ring instead of snapping back to it. Any ring-shaped skin can dance: `"motion": "dance"`, then bake it.

### Flock

A flock flies *performances* (`flock/*.json`), one for each state, of 16 to 32 seconds each. A performance is a chain of scenes: a cloud, a river, a ring, a galaxy, two flocks circling each other, geese, a tornado; and now and then a shape, such as a great bird, a moon, an infinity sign or a heart. There are always empty places, in the middle or at the sides. Birds near you are larger and brighter than birds far away. The whole flock also sways on three slow rhythms of 29, 37 and 47 seconds that never line up, so when a performance comes round again it looks different. It breathes very slightly on the beat, at 90 beats a minute in 4/4.

The performances belong to no avatar in particular. They live in `flock/`, and `hooks/flock.ts` gives them to whoever asks: the Flock avatar flies them, and every other avatar flies through them on its way from one thing to the next.

To change them, edit `flock/flock.json` (which scenes, for how many bars, how large, where) and run `node tools/bake-flock.mjs`. New scenes go in the `SCENES` list in that file, new birds in `MARKS`. It needs nothing but Node.

## Transitions: through the flock

Every change, of state or of avatar, is one flight (`hooks/flight.ts`). The avatar comes apart into its own characters, a few at a time; they fly into a performance of the flock, joining it in mid-air, and out of it into their places in the next thing, which is already playing when they get there. Between two avatars the flock itself flies for a while in between. How near a character is shows in its brightness. Which part of which performance is chosen by chance, never one flown lately.

- **From any frame.** A flight can set off from any frame of any loop, from the Flock avatar, and from the middle of another flight, whose birds then simply turn. Each character leaves with the motion the avatar has at that place, and arrives with the motion the next loop has there.
- **Nothing to skip.** The characters are not frames of a film. Each flies its own curve, moved by the browser at the screen's full rate.
- **No seams.** An edge crosses the avatar as it takes off, and again as it lands. On one side of it is the loop, on the other the same characters flying or arrived, glow and all, so there is nothing to see of it. The background is one color at every moment.
- **Always to the latest state.** One that comes and goes within 0.3 s is passed by. If Claude moves on while the flock is in the air, it turns toward the new state, though not before it has flown for 1.5 s. So the avatar may run a little behind Claude, but its motion never breaks; the label under it keeps up.

## How it stays smooth

The mod runs in the session, which may be in the cloud, and the app shows what it draws. So it sends whole animations, as SVG that plays by itself, and never single frames. What it took to have those play without a hitch:

- **Apart from the page.** The browser can play `transform` and `opacity` animations without the page's main thread, so nothing the app is busy with holds them up. In an SVG it does that only where the zoom is exactly 1, and on a screen scaled to 125% it is not. So everything that moves is zoomed back by as much (`apart` in `hooks/svg.ts`).
- **Painted before it shows.** The browser doesn't paint what is hidden. If something turns up unpainted while it moves, the browser drops the whole picture, whatever else is in it, until it has caught up, and a flight has hundreds of pieces. So everything new waits in its place, too faint to change any color (`faint`). The browser paints that before it moves on to it, and what was on screen plays on meanwhile.
- **No long jumps.** A loop is a strip of frames that slides from one to the next. The browser paints it some way ahead, no further. So the frames are laid out with the next one always near (`arrange`), and a loop that is too large for one drawing is handed from one to the next only once that is painted.
- **Nothing to lay out again.** Letters that change size are laid out and painted again at every size. So characters keep their size as they fly, and birds, which don't, are strokes.
- **No more than needed.** A change's drawings go up together, but are laid out one after another, each when it is needed. No more than two changes are ever up at once, and each part of a flight takes itself out once it is out of sight. Every animation starts with its drawing and outlasts it, because one that starts or ends makes the page work through the whole drawing again.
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
| per mode: `motion` | `float`, `drift` (float's turn, nod and bob rocked back and forth: half the frames, so a higher fps fits), `swing`, `spin`, `flip` (end over end), `twist` (a twist travels up through the ring, always turning the same way: the ring folds into a figure 8 with its crossing where the twist is, and opens back into a ring as the twist leaves the top; the tube stays round), `dance` (see above; it paces itself, so `loop` and `turns` do nothing), `tumble`, `bounce`, `pulse` or `still` |
| `loop` | seconds per loop (frames = loop x fps) |
| `turns`, `yaw`, `pitch`, `zoom` | motion and camera |
| `light`, `lightY`, `contrast` | lighting, as in Charlight |
| `ramp` or `chars` | `donut`, `fine`, `blocks`, `digits`, `binary`, or your own characters faint to heavy |
| `edges` | draw outlines with `/ - \\ |` |
| `clip`, `clipSpeed` | which of the model's own animations to play, and how fast |
| `label` | the mode's caption (colors come from `theme.json`, shared by every skin) |
| `symmetric` | the shape looks the same turned half a turn (on for `donut` and `sphere`): spins and flips repeat halfway, so each frame is stored once and more detail fits |

Limits (Charlight's): a `.blend` file's own animation and image textures don't come through, so export GLB from Blender to keep them. The model's own animation plays inside every mode.
