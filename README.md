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

Pick a skin and a state, then change:

- **How it moves in that state** — motion (`float`, `look`, `talk`, `spin`, `hop`, `sway`, `still`), speed, amount, and which way it faces. These show at once; no re-bake.
- **Colors and caption** — ink, shadow ink, background, the state's caption color and label. Also at once.
- **The drawing** — zoom, tilt, detail (characters across), light angle and height, contrast, characters (a ramp or your own, faint to heavy), outlines. These need **Apply**, which re-draws the model with Charlight (a couple of seconds).
- **Avatar width** — how wide the avatar draws in the pane.

A preview of the selected state shows under the controls. **Use this skin** makes it the avatar. **New skin from a shape** makes a skin from any Charlight shape (`sphere`, `cube`, `knot`, `gem`, `heart`, `star`, `helix`, `mug`, `rocket`, ...). Every setting is saved in `ascii/<skin>.json`.

## How the animation works: one sequence, many motions

A skin is **one** sequence: the model drawn by [Charlight](https://github.com/atomictime01-netizen/charlight) (MIT) at every angle of a full turn, 120 drawings 3 degrees apart (`ascii/<skin>/turntable.txt`), made with Charlight's own renderer (WebGL, 2x2 samples per character, its lighting and exposure, measured once over the whole turn so no angle is brighter than another).

The states aren't separate animations. Each is a **motion through that one sequence**: how the model turns (a sway, a look around, a spin) plus a bob, tilt, hop or squash of the drawing (`hooks/motion.ts`). When the state changes, the new motion starts from the exact pose and speed the model has at that moment and eases into the new movement over about a second, the way a body would. A spin slows into a look; a look settles into a float. Nothing jumps, because nothing is swapped: it's the same model, still moving.

Playback runs in the app: each stretch of motion is sent once as a self-playing SVG (`hooks/svg.ts`). Each drawing it uses is written once, and every frame places one of them, so nothing crosses the network per frame. When the state changes, the new stretch is laid over the old one, starting on the pose the old one is showing, and the old one is removed a moment later.

Included: `monkey` (Blender's Suzanne, from Charlight's test files) and `donut` (Charlight's donut).

**From a model file** (`.blend`, `.glb`, `.fbx`, `.obj`, `.stl`, ...):

    tools/make-skin.sh path/to/model.glb my-skin

Charlight is cloned and installed once into `~/.cache/charlight` (or `$CHARLIGHT_DIR`), served locally, and driven in headless Chromium. Then `/avatar my-skin`.

**By hand:** edit `ascii/<skin>.json`. Motions and colors apply as soon as the file is saved from the tuner; for the drawing, run `node tools/bake-ascii.mjs ascii/<skin>.json`.

| Field | Meaning |
| --- | --- |
| `model` or `shape` | a model file beside the JSON, or a Charlight shape (`donut`, `sphere`, `cube`, `knot`, `gem`, `heart`, `star`, `helix`, `mug`, `rocket`, `robot`) |
| `turntable` | drawings in one turn (default 120) |
| per state: `motion` | `float`, `look`, `talk`, `spin`, `hop`, `sway` or `still` |
| `speed`, `amount`, `facing` | how fast and how big the motion is, and the angle it centers on |
| `color`, `label` | the state's caption color and text |
| `defaults`: `cols` | characters across (detail) |
| `zoom`, `pitch` | camera |
| `light`, `lightY`, `contrast` | lighting, as in Charlight |
| `ramp` or `chars` | `donut`, `fine`, `blocks`, `digits`, `binary`, or your own characters faint to heavy |
| `edges` | draw outlines with `/ - \\ |` |
| `ink`, `ink2`, `background` | heavy and faint character colors, and the card's background |

Limits: a `.blend` file's image textures don't come through (export GLB from Blender to keep them), and a model's own built-in animation isn't played.
