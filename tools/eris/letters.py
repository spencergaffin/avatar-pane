"""From light to characters. `ready` makes a picture of what Blender hands over: what is behind something else goes dark along its edge, so that face, arms, hair and gown stay apart; `letters` writes it."""
import numpy as np, json, os
from scipy import ndimage as nd
from PIL import Image
soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
SIGNS = {" ": [0]*15, ".": [0,0,0,0,0,0,0,0,0,0,39,0,0,0,0], "'": [0,9,0,0,43,0,0,2,0,0,0,0,0,0,0], ",": [0,0,0,0,0,0,0,0,0,2,42,0,5,15,0], ":": [0,0,0,0,25,0,0,13,0,0,38,0,0,0,0], ";": [0,0,0,0,25,0,0,13,0,0,43,0,1,19,0], "\"": [5,9,5,23,40,23,1,1,1,0,0,0,0,0,0], "^": [0,8,0,15,47,15,16,2,16,0,0,0,0,0,0], "!": [0,7,0,0,47,0,0,39,0,0,26,0,0,0,0], "+": [0,0,0,0,22,0,23,59,23,0,19,0,0,0,0], "*": [0,4,0,11,50,11,13,34,13,4,2,4,0,0,0], "x": [0,0,0,20,3,20,7,71,7,30,21,30,0,0,0], "o": [0,0,0,12,33,12,47,0,47,31,33,30,0,0,0], "#": [0,4,4,17,45,44,43,48,37,27,26,1,0,0,0], "%": [5,1,3,46,40,19,23,52,32,18,28,39,0,0,0], "$": [1,17,1,36,47,23,15,53,30,27,51,33,0,8,0], "@": [1,12,2,36,30,45,45,37,47,43,30,30,10,28,10]}
RAMP = " .,:;!*xo#$@"; NEAR, ARM = float(os.environ.get('NEAR', .5)), float(os.environ.get('ARM', .85))
def curve(v, pts): x, y = zip(*pts); return np.interp(v, x, y)
def ready(d, C=152, R=63, **how): return cells(*shade(d, C, **how), C, R)
def shade(d, C=152, gap=.75, tones=None, mist=1., hands=None):
    """`d`: lum, a (how much is covered), z (depth), what (1 skin, 2 hair, 3 gown, 4 head). How light each place of the picture is drawn, and where her head is."""
    lum, a, z, what = d['lum'], d['a'], np.minimum(d['z'], 1e3), d['what']; H, W = lum.shape; cell = W / C; T = {1: [(0, .07), (.2, .26), (.5, .54), (.8, .82), (1.2, .98)], 2: [(0, .05), (.02, .12), (.05, .20), (.12, .32), (.3, .50), (.6, .66), (2, .85)], 3: [(0, .06), (.05, .15), (.15, .30), (.35, .47), (.7, .70), (1.2, .92)], 4: [(0, 0), (.08, .04), (.25, .26), (.5, .66), (.75, .96), (1.05, 1.08)], **(tones or {})}
    v = np.zeros_like(lum)
    for k, pts in T.items(): m = np.abs(what - k) < .5; v = np.where(m, curve(lum, pts), v)
    v = v * np.where(what > .5, 1, 0)
    # her hands are lighter than her arms: they are what speaks, after her face
    if hands is not None: v = np.where(np.abs(what - 1) < .5, np.clip(v * (ARM + (NEAR + 1 - ARM) * hands), 0, 1.02), v)
    # what lies behind an edge: dark next to it
    r = max(1, int(round(gap * cell))); near = nd.minimum_filter(z, footprint=[[(x * x + (y / 1.25) ** 2) <= r * r for x in range(-r, r + 1)] for y in range(-int(r * 1.25), int(r * 1.25) + 1)]); step = z - near
    dark = nd.gaussian_filter(np.where(np.abs(what - 1) < .5, soft(step, .14, .5), soft(step, .22, .7)) * (what > .5), cell * .16); v = v * (1 - .93 * dark)
    # and round her head, more of it; and between her and her hair behind her, or her waist is lost in it
    head = np.abs(what - 4) < .5; me = (what > .5) & (np.abs(what - 2) > .5); zb = np.where(me, z, 1e3); r3 = max(1, int(round(1.3 * cell))); q = nd.minimum_filter(zb, footprint=[[(x * x + (y / 1.25) ** 2) <= r3 * r3 for x in range(-r3, r3 + 1)] for y in range(-int(r3 * 1.25), int(r3 * 1.25) + 1)]); v = v * (1 - .9 * nd.gaussian_filter(((z - q > .3) & (np.abs(what - 2) < .5)).astype(float), cell * .16))
    if head.any():
        zh = np.where(head, z, 1e3); r2 = max(1, int(round(1.35 * cell))); q = nd.minimum_filter(zh, footprint=[[(x * x + (y / 1.25) ** 2) <= r2 * r2 for x in range(-r2, r2 + 1)] for y in range(-int(r2 * 1.25), int(r2 * 1.25) + 1)]); dark = nd.gaussian_filter(((z - q > .12) & ~head & (what > .5)).astype(float), cell * .16); v = v * (1 - .95 * dark)
    v = np.where(a > .02, v, 0) * np.clip(a, 0, 1)
    if 'tail' in d and mist: v = hem(v, a, what, d['tail'], d.get('w', 0.), mist, H, W)
    return v * rim(v.shape, 15, 18, 3), (head & (a > .5)).astype(np.float32)
def rim(shape, x, y, top=None):
    """Nothing is cut off at the edges of the box: it fades there, over so many places."""
    H, W = shape; i, j = np.arange(W), np.arange(H); return np.outer(soft(j, -1, y if top is None else top) * soft(H - 1 - j, -1, y), soft(i, -1, x) * soft(W - 1 - i, -1, x))
def cells(v, head, C=152, R=63, crisp=1.2):
    """Numbers for 3 by 5 places in each character; in her face light and dark are drawn apart."""
    s, k = (np.asarray(Image.fromarray(q.astype(np.float32)).resize((C * 3, R * 5), Image.BOX), np.float32) for q in (v, head)); q, k = (x.reshape(R, 5, C, 3).mean((1, 3)) for x in (s, k)); to = np.where(q < .5, .5 * (2 * q) ** (1 + crisp), 1 - .5 * (2 * (1 - q).clip(0)) ** (1 + crisp))
    return np.clip(s + np.repeat(np.repeat((to - q) * k, 5, 0), 3, 1), 0, 1.1).astype(np.float32)
def clean(s, C=152, R=63, lo=.035, hi=.095):
    """What is faint, and by itself, goes, softly: it was but specks, that took as much room as all else in their line."""
    s = s.astype(np.float32); q = s.reshape(R, 5, C, 3).mean((1, 3)); k = soft(nd.gaussian_filter(q, (1.6, 3.2)), lo, hi); return (s * np.repeat(np.repeat(k, 5, 0), 3, 1)).astype(np.float32)
def noise(x, y, z, seed=0):
    X, Y, Z = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64), int(np.floor(z)); f = lambda t: t * t * (3 - 2 * t); u, v, w = f(x - X), f(y - Y), f(z - Z)
    def h(i, j, k): n = ((X + i) * 374761393 ^ (Y + j) * 668265263 ^ (Z + k + seed) * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535
    l = lambda j, k: h(0, j, k) * (1 - u) + h(1, j, k) * u; p = lambda k: l(0, k) * (1 - v) + l(1, k) * v
    return p(0) * (1 - w) + p(1) * w
def round_(x, y, w, r=.8, seed=0):
    """Noise that is the same again after a whole turn of `w`."""
    return .6 * noise(x + r * np.cos(w), y + r * np.sin(w), 0, seed) + .4 * noise(2.1 * x + 7 + 1.3 * r * np.cos(w + 2), 2.1 * y + 1.3 * r * np.sin(w + 2), 3, seed)
def hem(v, a, what, tail, w, much, H, W):
    """Where her gown ends it goes up in smoke: it frays, and wisps come off it, wind and curl."""
    y, x = np.mgrid[0:H, 0:W]; x = (x + .5) / W; y = (y + .5) / W; n = len(tail); g = np.linspace(-.22, 1, n); near = np.zeros_like(x)
    for k in range(n):
        if g[k] > .42: r = .055 + .075 * (g[k] - .42); d2 = ((x - tail[k][0]) ** 2 + (y - tail[k][1] * H / W) ** 2) / r / r; near = np.maximum(near, np.exp(-d2 / 2) * soft(g[k], .38, .65))
    bx, by = round_(7 * x, 7 * y, w, .5, 5) - .5, round_(7 * x + 40, 7 * y, w, .5, 9) - .5; fray = round_(38 * x + 5 * bx, 30 * y + 5 * by, w, .9, 2)
    # wisps: along the lines where two clouds are as thick as each other
    wisp = lambda f, seed: np.exp(-((round_(f * x + 6 * bx, 1.25 * f * y + 6 * by, w, .7, seed) - .5) / .035) ** 2 / 2); thick = round_(8 * x + 3 * bx, 9 * y + 3 * by, w, .8, 31)
    c = np.maximum(wisp(8, 1) * soft(thick, .30, .62), .8 * wisp(13, 17) * soft(thick, .42, .7)); c = np.maximum(c, .55 * soft(thick, .55, .8))
    low = (np.abs(what - 3) < .5) * soft(near, .1, .8); v = v * (1 - low * .6 * soft(.54 - fray, -.05, .1)); return np.maximum(v, much * near ** .7 * c * .40)
G = np.array([SIGNS[c] for c in SIGNS], float) / 100; CH = np.array(list(SIGNS)); INK = G.mean(1); FULL = INK.max(); FLAT = np.array([c in RAMP for c in SIGNS])
def letters(s, C=152, R=63, blank=.07, edge=1.0, lift=.35): return written(signs(s, C, R, None, blank, edge, lift))
written = lambda k: '\n'.join(''.join(CH[r]).rstrip() for r in k)
def signs(s, C=152, R=63, was=None, blank=.07, edge=1.0, lift=.35, stick=.008):
    """Which sign stands in each place. `was`: those of the frame before; one stays unless another is plainly better, so that nothing flickers between two that are as good."""
    q = s.reshape(R, 5, C, 3).transpose(0, 2, 1, 3).reshape(R, C, 15); v = q.mean(2); mask = v > .012; w = nd.uniform_filter(np.where(mask, v, 0), 3, mode='constant') / np.maximum(nd.uniform_filter(mask.astype(float), 3, mode='constant'), .1)
    g = np.clip(v + lift * (v - w), 0, 1.02); x = q - v[..., None]; rough = np.sqrt((x ** 2).mean(2)); e = soft(rough, .07, .17)[..., None]
    off = G - INK[:, None]; d = 60 * (INK[None, None] - g[..., None] * FULL) ** 2 - edge * .024 * e * np.einsum('rci,ki->rck', x, off) + np.where(FLAT, 0, .012) * (1 - e); d[..., 0] = np.where(v < blank if was is None else v < np.where(was > 0, .85, 1.12) * blank, -1, 9)
    if was is not None: d -= stick * (np.arange(len(CH)) == was[..., None])
    return d.argmin(2)
