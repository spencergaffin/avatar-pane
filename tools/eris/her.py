"""Eris, drawn. Her head has depth, so that it can turn and nod; her hair is sheets of locks led by a few guides; arms, hands and gown are tapered shapes with a hard shadow along one side."""
import numpy as np; from ink import *
SKIN, SHADE, HAIR, SHINE, CLOTH, FOLD, HOLLOW = .62, .33, .11, .44, .30, .13, .07
n2 = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
class Head:
    """Where her head is, and which way: yaw to our right, pitch down, roll clockwise. Points are (x, y, z) in a head 100 high from her hairline to her chin, z toward us."""
    def __init__(s, x, y, size, yaw=0., pitch=0., roll=0.): s.o = np.array([x, y], float); s.k = size / 100; s.a = (np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)); c, q = np.cos(roll), np.sin(roll); s.M = np.array([[c, -q], [q, c]]) * s.k
    def __call__(s, P):
        out = []
        for p in P: x, y, z = p[:3]; cy, sy, cp, sp = s.a; X = x * cy + z * sy; Z = z * cy - x * sy; out.append(tuple(s.M @ np.array([X, y * cp + Z * sp]) + s.o) + tuple(p[3:]))
        return out
    def one(s, *p): return np.array(s([p])[0][:2])
def face(S, h, frown=.8, raised=.5, lid=.55, grin=1., smirk=.5, look=(0., 0.), shut=0., open_=0., lit=SKIN, light=-1):
    """`lid`: how far her upper lids hang; `raised`: her brow on our right goes up; `light`: which side of us it comes from."""
    k = h.k; T = lambda P, w: taper(h(P), np.array(w) * k); C = lambda P: spline(h(P), closed=True); small = max(1., .95 / k); tiny = k < 1.25 # (what is small is drawn stronger on a small head)
    out = [(0, -52, 14), (17, -49, 8), (28, -37, 0), (31, -18, -2), (30, -2, -2), (26.5, 14, 2), (18, 32, 12), (8, 46, 22), (0, 50, 26), (-8, 46, 22), (-18, 32, 12), (-26.5, 14, 2), (-30, -2, -2), (-31, -18, -2), (-28, -37, 0), (-17, -49, 8)]
    F = C(out); S.fill(F, lit, line=2.6 + 1.2 * k); g = light
    # the shadow: all of the side away from the light, cut in under her cheekbone
    S.fill(C([(-g * x, y, z) for x, y, z in [(24, -56, 0), (19, -36, 16), (25, -20, 10), (27, -6, 6), (20, 7, 14), (17, 20, 18), (12, 33, 22), (3, 45, 27), (0, 60, 20), (50, 60, 0), (50, -56, 0)]]), SHADE, inside=F)
    S.fill(C([(-28, -44, 0), (-14, -39, 20), (0, -34, 27), (14, -39, 20), (28, -44, 0), (30, -66, 0), (-30, -66, 0)]), .50, inside=F)
    # the hollows of her eyes run into the shadow beside her nose
    for q in (-1, 1): up = 3.5 * raised if q > 0 else 0; S.fill(C([(q * 3., -8, 31, 1), (q * 8, -15 - up * .4, 31), (q * 20, -25 - up, 24), (q * 31, -23 - up, 12), (q * 31, -8, 12), (q * 21, 1.5, 24), (q * 9, 4.4, 30)]), HOLLOW, inside=F)
    S.fill(C([(-g * x, y, z) for x, y, z in [(1.0, -12, 34, 1), (6, -8, 30), (5.5, 4, 31), (8, 14, 32), (4, 17.5, 38, 1), (.6, 12, 45), (.8, 0, 39)]] ) if False else spline(h([(-g * 1.0, -12, 34, 1), (-g * 6, -8, 30), (-g * 5.5, 4, 31), (-g * 8, 14, 32), (-g * 3, 17.5, 39, 1), (-g * .2, 12, 45), (-g * .6, 0, 39)]), closed=True), SHADE * .55, inside=F)
    B = 1.22 if tiny else 1.08; H = h; h = lambda P: H([((abs(p[0]) - 16) * B * np.sign(p[0]) + 16 * np.sign(p[0]), (p[1] + 5) * (B if tiny else .92) - 5, *p[2:]) for p in P])
    for q in (-1, 1):
        w = 1 - .94 * shut; d = (5.6 * w) * (1 - .75 * lid) + 1.6 * w; lo = 3.4 * w; z = lambda x: 31 - .016 * x * x
        eye = [(4.6, 1.4, 1), (10, -2.6 - d * .85), (17, -6.0 - d), (24, -10.4 - d * .7), (30, -15, 1), (24, -5.6 + lo * .5), (16, -1.2 + lo * .8), (9, 1.4 + lo * .4)]; E = spline(h([(q * p[0], p[1], z(p[0]), *p[2:]) for p in eye]), closed=True); S.fill(E, 1.1)
        c = H.one(q * (15.4 + q * look[0] * 4.5), -4.6 + look[1] * 3, 30); a = np.linspace(0, TAU, 22, endpoint=False); r = (3.1 if tiny else 3.7) * k
        if w > .3: S.fill(c + np.stack([np.cos(a) * r, np.sin(a) * r * 1.5], 1), .0, inside=E)
        S.fill(T([(q * x, y, z(x)) for x, y in [(3.6, 2.4), (10, -3.2 - d * .85), (17, -6.8 - d), (24, -11.4 - d * .7), (30, -16), (36, -22)]], np.array([.8, 2.2, 2.8, 2.8, 2.4, .3]) * small ** .5), .0)
        up = 5 * raised * (q > 0) + 1.; f = frown; b = [(3.2, -8 - 5 * (1 - f)), (8, -13.6 - 5 * (1 - f)), (15, -21.5 - 2 * (1 - f)), (22, -26.8), (28.5, -26), (34, -18.5)]
        S.fill(T([(q * x, y - up * soft(x, 5, 18), 33 - .02 * x * x) for x, y in b], np.array([3.0, 4.6, 5.0, 4.2, 2.6, .4]) * small ** .35), .0)
    h = H
    # nose: the tip and one nostril
    if not tiny: S.fill(T([(g * 4.2, 14.4, 38), (g * 1, 17.4, 42), (-g * 3, 16.6, 40), (-g * 6.4, 13.6, 34)], np.array([.5, 1.5, 1.9, .6]) * small ** .5), .03)
    # mouth
    s = smirk; M = 1.3 if tiny else 1.22; h = lambda P: H([(p[0] * M, (p[1] - 31) * M + 31, *p[2:]) for p in P]); m = lambda P: [(x, y - s * .22 * x - .010 * grin * x * x, 35 - .035 * x * x, *r) for x, y, *r in P]; gap = 6.4 * grin + 8 * open_
    S.fill(spline(h(m([(-14.5, 27.5, 1), (-6, 23.6), (-1.8, 22), (.4, 23), (2.6, 22), (7, 23.4), (16, 27.0, 1), (9, 31.6 + gap * .85), (1, 34.2 + gap), (-7, 31.8 + gap * .8)])), closed=True), .07)
    if gap > .4: S.fill(spline(h(m([(-12, 27.8, 1), (-4, 26.8), (0, 27), (5, 26.7), (13.5, 27.2, 1), (7.5, 28.4 + gap * .85), (1, 28.6 + gap), (-5.5, 28.6 + gap * .8)])), closed=True), 1.1)
    else: S.fill(T(m([(-13, 28.6), (-5, 28.4), (1, 29), (7, 28.2), (14.5, 27.6)]), np.array([.4, 1.1, 1.3, 1.1, .4]) * small ** .5), .0)
    S.fill(T(m([(-3.6, 38.6 + gap), (1, 39.6 + gap), (5.5, 38.4 + gap)]), [.3, 1.3, .3]), .45)
    return F
# ---- hair ----
class Sheet_:
    """A sheet of hair: guides (each from root to tip, the same number of points), between which every lock and every light finds its way."""
    def __init__(s, guides, w=0., sway=1., phase=0., m=44, still=.12):
        G = np.array([spline(g, 12)[np.linspace(0, 12 * (len(g) - 1), m).astype(int)] for g in np.array(guides, float)]); r = np.linspace(0, 1, m); s.m = m; T = n2(np.gradient(G, axis=1)); N = np.stack([-T[..., 1], T[..., 0]], -1); u = np.linspace(0, 1, len(G))[:, None]
        # weightless: slow waves run down it, more and more toward the tips, not the same from one side to the other
        amp = 23 * sway * soft(r, still, 1.05) ** 1.15; wave = np.sin(4.2 * r[None] - w + phase + 1.7 * u) + .45 * np.sin(8.1 * r[None] - 2 * w + 1.3 * phase + 3.1 * u + 1); s.G = G + N * (amp * wave)[..., None]; s.k = len(G)
    def at(s, u, r=None):
        x = np.clip(u, 0, 1) * (s.k - 1); i = min(int(x), s.k - 2) if s.k > 1 else 0; f = x - i; f = f; P = s.G[i] * (1 - f) + s.G[min(i + 1, s.k - 1)] * f; return P
def hair(S, G, n=7, tone=HAIR, shine=SHINE, lights=2, lengths=None, line=1.6, seed=0, over=.85, sw=1.3, tip=.62):
    """The sheet as `n` locks that lie on each other and part toward their ends, each with thin lights along it."""
    rng = np.random.default_rng(seed); L = lengths if lengths is not None else 1 - .28 * rng.random(n); m = G.m; r = np.linspace(0, 1, m); order = np.argsort(rng.random(n)); T = []
    for i in order:
        a, b = max(0, (i - over * .5) / n), min(1, (i + 1 + over * .5) / n); e = int(m * L[i]); A, B = G.at(a)[:e], G.at(b)[:e]; q = np.linspace(0, 1, e); c = (A + B) / 2; w = 1 - soft(q, tip, 1.0) ** 1.4; A2, B2 = c + (A - c) * w[:, None], c + (B - c) * w[:, None]
        o = np.concatenate([A2, B2[::-1]]); S.fill(o, tone * (.7 + .6 * rng.random()), line=line)
        # one broad band of light where it bends over, thinning toward the tips, and a fine one beside it
        for j, (f, wd, sh) in enumerate([(-.12 + .3 * (rng.random() - .5), .40, 1.), (.55, .12, .7)][:lights]):
            x, y = int(e * (.03 + .08 * rng.random())), int(e * (.80 + .16 * rng.random())); p = c + (B2 - A2) / 2 * f; ww = np.linalg.norm(B2 - A2, axis=1); z = np.arange(x, y, 2)
            if len(z) > 5: g = np.interp(z / e, [0, .10, .30, .55, 1], [.25, .9, 1., .5, .15]); S.streak(p[z], np.maximum(ww[z] * wd, 1.1 if j else 1.9) * np.interp(np.linspace(0, 1, len(z)), [0, .15, .7, 1], [.15, 1, .8, .1]), shine * sh * (.75 + .5 * rng.random()) * g, tone, o)
def strand(S, P, w=3., tone=.42, line=.8, sway=1., w0=0., phase=0.):
    """One thin tendril on its own."""
    G = Sheet_([P, P], w0, sway, phase); c = G.G[0]; S.fill(taper(c[::3], [w * .9, w, w * .8, w * .45, .3], 3), tone, line=line)
# ---- limbs and hands ----
def limb(S, P, w, v=SKIN, line=2.2, side=0, dark=SHADE, part=.36, n=18):
    """Round, with a hard-edged shadow along one side (`part` of its width)."""
    o = taper(P, w, n); S.fill(o, v, line=line)
    if side: c = spline(P, n); T = n2(np.gradient(c, axis=0)); ww = np.interp(np.linspace(0, 1, len(c)), np.linspace(0, 1, len(w)), w); q = c + np.stack([-T[:, 1], T[:, 0]], 1) * (side * ww * (1 - part) * .5 + side * ww * .12)[:, None]; S.fill(taper(q[::6], np.interp(np.linspace(0, 1, 9), np.linspace(0, 1, len(ww)), ww) * part * 1.25, 4), dark, inside=o)
    return o
def group(S, shapes, line=2.6, part=.36):
    """Shapes that are one body: the dark line goes round all of them, never between them. Each: (points, widths, tone, side of its shadow), or (outline, None, tone, 0)."""
    O = [np.asarray(P, float) if w is None else taper(P, w, 18) for P, w, *_ in shapes]
    for o in O: S.fill(o, 0, line=line)
    for (P, w, v, side), o in zip(shapes, O):
        S.fill(o, v)
        if side: c = spline(P, 18); T = n2(np.gradient(c, axis=0)); ww = np.interp(np.linspace(0, 1, len(c)), np.linspace(0, 1, len(w)), w); q = c + np.stack([-T[:, 1], T[:, 0]], 1) * (side * ww * ((1 - part) * .5 + .12))[:, None]; S.fill(taper(q[::6], np.interp(np.linspace(0, 1, 9), np.linspace(0, 1, len(ww)), ww) * part * 1.25, 4), SHADE, inside=o)
    return O
def hand(S, at, way, size=30., flip=1, spread=.16, curl=(.25, .25, .25, .25), thumb=.75, bend=0., tone=SKIN, nails=True, line=1.7, back=False):
    """A long hand: palm, four fingers and a thumb. `way`: the angle its fingers point (0 = our right, 90 deg = down); `flip`: on which side the thumb is; `curl`: how far each finger bends (to the thumb's side)."""
    at = np.array(at, float); d = lambda a: np.array([np.cos(a), np.sin(a)]); k = size; u, v = d(way), d(way + np.pi / 2) * -flip # v: to the thumb
    P = [at + v * .17 * k, at + u * .28 * k + v * .27 * k, at + u * .55 * k + v * .27 * k, at + u * .60 * k - v * .24 * k, at + u * .3 * k - v * .27 * k, at - v * .17 * k]; palm = spline(P, closed=True)
    def finger(o, a, L, w, c):
        p = [o]; b = a
        for j, l in enumerate((.42, .33, .30)): b2 = b - flip * c * (.6, 1.1, .8)[j]; p.append(p[-1] + d(b2) * L * l); b = b2
        S.fill(taper(p, np.array([1, 1, .86, .55, .1]) * w, 8), tone, line=line)
    th = lambda: finger(at + u * .16 * k + v * .20 * k, way - flip * thumb, .62 * k, .17 * k, -.25)
    if back: th()
    for i in (3, 2, 1, 0): finger(at + u * .50 * k + v * (.20 - .135 * i) * k, way - flip * (spread * (1.5 - i) + bend), (.86, .96, .90, .72)[i] * k, .150 * k, curl[i])
    S.fill(palm, tone, line=line * .0)
    if not back: th()
# ---- ribbons of smoke, and the gown that turns into them ----
def ribbon(S, P, w, tone=.34, curl=0., w0=0., phase=0., sway=1., line=.8, light=.0, n=46, turns=.62, r0=20.):
    """A tongue of smoke: along the points, broad and then thin, its end turned over (`curl` +1 or -1: which way)."""
    c = Sheet_([P, P], w0, sway, phase, n).G[0]
    if curl:
        d = n2(c[-1] - c[-4]); a = np.arctan2(d[1], d[0]); R = r0 * np.linspace(1, .25, 20); q = [c[-1]]; st = turns * TAU / 19
        for i in range(1, 20): b2 = a + curl * st * i; q.append(q[-1] + np.array([np.cos(b2), np.sin(b2)]) * R[i] * st)
        c = np.concatenate([c, q[1:]])
    o = taper(c[::3], w, 3); S.fill(o, tone, line=line)
    if light: T = n2(np.gradient(c, axis=0)); ww = np.interp(np.linspace(0, 1, len(c)), np.linspace(0, 1, len(w)), w); g = c + np.stack([-T[:, 1], T[:, 0]], 1) * (ww * .30 * -np.sign(curl or 1))[:, None]; S.fill(taper(g[2:int(len(g) * .9):3], np.interp(np.linspace(0, 1, 7), np.linspace(0, 1, len(ww)), ww) * .30, 3), light, inside=o)
def plume(S, at, way, n=9, size=90., w=0., seed=0, fan=1.6, wide=24., tone=.17, light=.36, sway=1.3):
    """Tongues of smoke that well out of one place, lean one way and lick upward, each turned over at its end."""
    rng = np.random.default_rng(seed); at = np.array(at, float)
    for i in np.argsort(rng.random(n)):
        f = (i + .5) / n * 2 - 1; a = way + f * fan / 2; L = size * (.6 + .6 * rng.random()); s = 1 if f > 0 else -1; s = s if rng.random() < .7 else -s; p = at + (rng.random(2) - .5) * wide; P = [p]; b = a - s * .7
        for j in range(5): b += s * (.10 + .26 * rng.random()) * (1 if j < 3 else -1.6); p = p + np.array([np.cos(b), np.sin(b)]) * L / 5; P.append(p)
        k = wide * (.6 + .7 * rng.random()); ribbon(S, P, np.array([.7, 1.15, 1.05, .8, .5, .25, .04]) * k, tone * (.6 + .6 * rng.random()), -s, w, rng.random() * 6.28, sway, light=light * (.6 + .6 * rng.random()) if rng.random() < .8 else 0, r0=L * (.16 + .12 * rng.random()))
def gown(S, guides, w=0., n=9, seed=0, sway=.6, phase=0., tone=CLOTH, dark=FOLD, still=.45, tip=.72):
    """Cloth that hangs in folds: locks of it, light and dark in turn."""
    G = Sheet_(guides, w, sway, phase, 44, still); rng = np.random.default_rng(seed); L = 1 - .22 * rng.random(n); m = G.m
    for i in list(range(0, n, 2)) + list(range(1, n, 2)):
        a, b = max(0, (i - .35) / n), min(1, (i + 1.35) / n); e = int(m * L[i]); A, B = G.at(a)[:e], G.at(b)[:e]; q = np.linspace(0, 1, e); c = (A + B) / 2; k = (1 - soft(q, tip, 1.) ** 1.5)[:, None]; S.fill(np.concatenate([c + (A - c) * k, (c + (B - c) * k)[::-1]]), dark if i % 2 == 0 else tone, line=.9)
    return G
