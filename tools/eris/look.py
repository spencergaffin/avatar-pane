"""Eris, all of her: her body, a face painted to be read from far off, her hair, and a gown that ends in smoke."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, figure as f
from figure import unit, part, turn
TAU = 2 * np.pi; soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
smooth = lambda a, b, x: soft(x, a, b)
REST = f.shape(f.HER); NECK = f.joints(REST)[f.BONES['neck01']['head']]
# ---- paint: her face, seen from the front, and the cloth of her bodice ----
def grid(n, x0, x1, y0, y1): y, x = np.mgrid[0:n, 0:n]; return x0 + (x + .5) / n * (x1 - x0), y0 + (y + .5) / n * (y1 - y0)
def face(row=.0, n=640, look=(0, 0), shut=0., smirk=.05, frown=.1, raised=.8, grin=.6, drop=0., bold=1., glint=1., **_):
    """Her face, seen from the front, x -1..1, y 5.9..7.9: skin in half-tones, brows, painted eyes, lips. `row`: how high a row of characters is there."""
    x, y = grid(n, -1, 1, 5.9, 7.9); a = np.abs(x); v = np.full((n, n), 1.); put = lambda v, m, dark: v * (1 - m) + dark * m; step = lambda d, e=.012: smooth(-e, e, d); g = lambda cx, cy, rx, ry: np.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)
    # the hollows: about the eyes, beside the nose, under it, under her cheekbones, under her lip
    for q in (-1, 1): v = v * (1 - .22 * g(q * .30, 7.00, .26, .13)) * (1 - .34 * g(q * .12, 6.98, .06, .12)); v = v * (1 - .28 * np.exp(-(((x * q - .62) * .8 + (y - 6.5) * .6) / .10) ** 2 - (((x * q - .62) * -.6 + (y - 6.5) * .8) / .26) ** 2))
    v = v * (1 - .34 * np.exp(-((x - .085) / .045) ** 2) * smooth(6.62, 6.75, y) * (1 - smooth(6.98, 7.1, y))); v = v * (1 - .5 * g(0, 6.585, .11, .035)) * (1 - .30 * g(0, 6.19, .16, .045))
    # the eye: an almond, a dark line above it that is drawn out at its outer corner, and a bright white with a dark iris
    e = a - .30; long = max(.19, 1.25 * row); high = max(.115, .95 * row) * (1 - .8 * shut); mid = 6.955 + .26 * e; r = np.clip(1 - (e / np.where(e < 0, long, long * 1.3)) ** 2, 0, 1); up, lo = .62 * high * r ** .55, .38 * high * r ** .9; eye = step(mid + up - y) * step(y - mid + lo)
    v = put(v, eye, .06); line = max(.030, .42 * row); v = put(v, step(mid + up + line * r ** .3 - y) * step(y - mid - up + line * .55) * (r > .02), .02)
    if row < .07: iris = np.hypot((x - np.sign(x) * .285 - look[0] * .08) / .062, (y - mid - .01 - look[1] * .04) / .075); v = put(v, eye * step(up * .75 + mid - y), 1.25); v = put(v, eye * smooth(1.05, .85, iris), .06); v = put(v, eye * smooth(.42, .25, np.hypot(iris * 0 + (x - np.sign(x) * .285 - look[0] * .08 + .02) / .062, (y - mid - .035) / .075)), 1.6)
    # brows
    t = max(.030, .36 * row); px = np.array([.06, .16, .28, .40, .52, .66]); mild = np.array([.03, .055, .085, .105, .08, -.01]); hard = np.array([-.10, -.06, .02, .11, .13, .06]); my = 7.15 + np.interp(a, px, mild + (hard - mild) * frown) - drop + raised * np.clip(x * 6, 0, 1) * (.045 + .05 * np.sin(np.pi * np.clip(a / .6, 0, 1))); w = np.interp(a, px, np.array([.75, 1.05, 1.05, .9, .65, .15]) * t); v = put(v, (1 - smooth(-.004, .014, np.abs(y - my) - w)) * smooth(.05, .075, a) * (1 - smooth(.62, .66, a)), .14)
    # lips: closed or a little open, one corner higher
    c = max(.27, 1.55 * row); q = np.clip(a / c, 0, 1); lift = smirk * (x + .15) * 1.2 + (.05 + .05 * grin) * q ** 2; t = y - 6.375 - lift; hu, hl = max(.058, .62 * row) * np.interp(q, [0, .12, .3, 1], [.78, .9, 1, .25]), max(.085, .80 * row) * (1 - q ** 3); inside = (a < c)
    v = put(v, step(hu - t) * step(t) * inside, .07); v = put(v, step(-t) * step(t + hl) * inside, .30 - .1 * q); v = put(v, (.5 if row < .07 else .12) * np.exp(-((x + .06) / .10) ** 2 - ((t + .55 * hl) / (.25 * hl + 1e-6)) ** 2) * inside, .8)
    gap = max(.012, .20 * row) + grin * max(.05, .45 * row); m = step(.25 * gap * (1 - q ** 2) - t) * step(t + .75 * gap * (1 - q ** 2)) * (q < .96); v = put(v, m, .03)
    if grin > .3 and row < .115: v = put(v, step(.12 * gap - t) * step(t + .50 * gap * (1 - q ** 2)) * (q < .72), 1.15)
    return v
def bodice(n=1024):
    """Where the cloth of her gown lies on her (first), and how light it is there (second): it is wrapped round her, in folds that run down across her from one side."""
    x, y = grid(n, -2, 2, 0, 8); a = np.abs(x); edge = 5.45 - 1.38 * (a / 1.38) ** 1.05; m = smooth(-.012, .012, edge - y) * (1 - smooth(-.03, .03, a - 1.42 - .45 * np.clip(4.3 - y, 0, 9))) * (a < 1.97)
    q = y - 3.9 + .62 * (x + .7) + .16 * (x + .7) ** 2; k = .5 + .5 * np.cos(TAU * q / (.66 + .05 * x)); t = .55 + .75 * k ** 2.2; t = t * (1 - .55 * smooth(.02, .2, edge - y) * 0) + .5 * np.exp(-((edge - y - .06) / .05) ** 2)
    k = smooth(NECK[1] - 2.3, NECK[1] - 3.1, y) if False else 1 - smooth(2.15, 3.05, y); t = t * (1 - k) + .82 * k; return np.stack([m, t, 0 * m], -1)
WIDE = np.stack([(REST[:, 0] + 2) / 4, REST[:, 1] / 8, np.zeros(len(REST))], 1)
FRONT = np.stack([(REST[:, 0] + 1) / 2, (REST[:, 1] - 5.9) / 2, np.zeros(len(REST))], 1)
class Part:
    """Some of her: its points among all of hers, and its faces."""
    def __init__(s, faces): F = np.array(faces); s.ids = np.unique(F); back = -np.ones(len(REST), int); back[s.ids] = np.arange(len(s.ids)); s.F = back[F]
_low = (REST[:, 1] - NECK[1] < -3.75) & (np.abs(REST[:, 0]) < 2.4)
_body = [q for q, G in zip(f.F, f.G) if G == 'body' and not _low[q].any()]; _top = [REST[q, 1].mean() > 5.93 and np.abs(REST[q, 0]).max() < 1.2 for q in _body]
HEAD, BODY, EYES = Part([q for q, k in zip(_body, _top) if k]), Part([q for q, k in zip(_body, _top) if not k]), Part([q for q, G in zip(f.F, f.G) if G in ('helper-l-eye', 'helper-r-eye')])
SCALP = (REST[:, 1] > 6.7) & (REST[:, 1] > 7.68 + .12 * soft(np.abs(REST[:, 0]), .02, .3) - 1.2 * np.clip(1.0 - REST[:, 2], 0, .75))
TONE = np.where(SCALP, .03, np.where(REST[:, 1] < 5.8, 1 - .5 * soft(REST[:, 1], 4.95, 5.6), 1.)) # (her neck lies in the shade of her chin)
# ---- tubes: locks of hair, the gown, its tongues of smoke ----
def along(path, up=(0, 0, 1)):
    """Two directions across a path that turn as little as can be along it."""
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; u = np.array(up, float); U = []
    for t in T: u = u - t * (u @ t); u = u / (np.linalg.norm(u) + 1e-9); U.append(u)
    U = np.array(U); return U, np.cross(T, U)
def tube(path, wide, deep, M=14, up=(0, 0, 1), form=None):
    """Points and faces of a tube round `path`, `wide` across `up` and `deep` along it; `form` (along by round): how far out it is there."""
    N = len(path); U, W = along(path, up); a = np.arange(M) / M * TAU; r = np.ones((N, M)) if form is None else form
    P = path[:, None] + W[:, None] * (np.cos(a)[None] * r * np.asarray(wide)[:, None])[..., None] + U[:, None] * (np.sin(a)[None] * r * np.asarray(deep)[:, None])[..., None]
    i = np.arange(N - 1)[:, None] * M + np.arange(M)[None]; j = np.arange(N - 1)[:, None] * M + (np.arange(M)[None] + 1) % M
    return P.reshape(-1, 3), np.stack([i, j, j + M, i + M], -1).reshape(-1, 4)
class Many:
    def __init__(s): s.V, s.F, s.T, s.n = [], [], [], 0
    def add(s, V, F, tone, second=0.): s.V.append(V); s.F.append(F + s.n); b = lambda q: np.broadcast_to(np.asarray(q, float).reshape(-1), (len(V),)); s.T.append(np.stack([b(tone), b(second), np.zeros(len(V))], 1)); s.n += len(V)
    def all(s): return np.concatenate(s.V), np.concatenate(s.F), np.concatenate(s.T)
# ---- the gown ----
def gown(waist, hips, legs, w=0., tail=1., tongues=30, seed=3, flare=1.):
    """From her waist down: over her hips, along where her legs are (`legs`: from top to bottom (how far along, toward our right, toward us), as angles from straight down), and out into tongues that curl as smoke does."""
    Rw, aw, Hw = waist; Rp, ap, Hp = hips; start = aw + Rw @ np.array([0, .45, .22]); pel = ap + Rp @ np.array([0, .0, .75]); L0 = np.linalg.norm(pel - start); m = 8.6 * tail; N = 72; s = np.linspace(0, L0 + m, N); K = np.array(legs, float); ds = s[1] - s[0]; p = start.copy(); path = [p.copy()]; d = unit(pel - start)
    for k in range(1, N): # (it bends over her hips little by little, or it creases)
        q = s[k] - L0; g = max(0, q / m); a, b = np.interp(g, K[:, 0], K[:, 1]), np.interp(g, K[:, 0], K[:, 2]); wave = .20 * g * np.sin(TAU * .8 * g - w); to = np.array([np.sin(a + wave), -np.cos(a + wave) * np.cos(b), np.sin(b)]); y = soft(q, -1.0, 1.3); d = unit(d + (unit(unit(pel - start) * (1 - y) + unit(to) * y) - d) * .22); p = p + d * ds; path.append(p.copy())
    path = np.array(path); q = s - L0; g = q / m; at = [-1.8, -1.5, -1.05, -.5, 0, .12 * m, .27 * m, .45 * m, .62 * m, .8 * m, .92 * m, m]
    wide = np.interp(q, at, [1.02, 1.17, 1.42, 1.57, 1.68, 1.62, 1.34, 1.02, .84, .72, .5, .08]); deep = np.interp(q, at, [.40, .54, .80, .96, 1.06, 1.05, .9, .74, .62, .55, .4, .06]); side = Rp @ np.array([1., 0, 0]); up = np.cross(side, unit(path[1] - path[0])) * -1
    M = 72; a = np.arange(M) / M * TAU; G, A = g[:, None], a[None]; fold = np.cos(6 * A + 4.2 * G + .6 * np.sin(w) * soft(G, 0, .6)); deepness = .3 + .7 * soft(G, .0, .5); form = 1 + deepness * .12 * fold + .11 * soft(G, .02, .2) * (1 - soft(G, .5, .8)) * np.cos(2 * (A - np.pi / 2) + np.pi) * (np.sin(A) > 0); form = 1 + (form - 1) * soft(np.linspace(0, 1, N), .0, .07)[:, None]
    tone = .30 + 1.0 * (.5 + .5 * fold) ** 2.4; tone = tone + (.75 - tone) * (1 - soft(G, -.22, -.05)) * .6; tone = tone * (1 - soft(G, .3, .75) * (1 - soft(.5 + .5 * fold, .25, .8))) * (1 - .6 * soft(G, .55, 1.0)); out = Many(); V, F = tube(path, wide, deep, M, up=up, form=form); out.add(V, F, tone.reshape(-1)) # (farther down it comes apart in ribbons)
    U, W = along(path, up); rng = np.random.default_rng(seed)
    for i in range(tongues): # smoke: it comes away from her in thin tongues that wind, rise and roll up, fainter and fainter
        u = i / (tongues - 1); g0 = .30 + .68 * u ** .85; th = i * 2.4 + .7; k = int(np.argmin(np.abs(g - g0))); ca, sa = np.cos(th), np.sin(th); p = path[k] + (W[k] * ca * wide[k] + U[k] * sa * deep[k]) * .7; T = unit(path[min(k + 1, N - 1)] - path[k - 1]); way = 1 if ca >= 0 else -1; o = unit(W[k] * way * .9 + U[k] * sa * .3); long = (4.4 + 2.6 * rng.random()) * flare * (1 - .3 * u); fat = .05 + .10 * rng.random() ** 1.5; d = unit(T + .3 * o); n = 40; Q = [p.copy()]; c1, c2 = rng.random() * 6.28, 1.0 + .8 * rng.random()
        for j in range(1, n):
            r = j / (n - 1); bend = .1 + .75 * np.sin(5.4 * r - w + c1) * (.35 + .65 * r) + 1.0 * soft(r, 0, .6) + 3.9 * c2 * soft(r, .55, 1.08) + .15 * np.sin(2 * w + c1 + 8 * r) * r; to = T * np.cos(bend) + o * np.sin(bend); d = unit(d + (to - d) * .34); p = p + d * long / (n - 1); Q.append(p.copy())
        Q = np.array(Q); r = np.linspace(0, 1, n); f_ = fat * (.7 + .6 * soft(r, 0, .35)) * np.clip(1 - soft(r, .35, 1.02) ** 1.1, .05, 1); V, F = tube(Q, f_, f_ * .6, 10, up=U[k]); out.add(V, F, (.62 * (1 - soft(r, .05, .95)) + .04)[:, None].repeat(10, 1).reshape(-1), 1.)
    return out.all(), path
