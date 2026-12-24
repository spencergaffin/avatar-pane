"""From one pose to the next: she spins, winds up into a coil of ribbons and smoke, and unwinds as the next."""
from poses import *; from scipy import ndimage as nd; import cv2; cv2.setNumThreads(1)
AXIS = {'lean': (286, 236), 'stand': (290, 236), 'recline': (270, 270), 'rise': (286, 236)}
def coil(p, cx, cy, seed, turn, n=23):
    """Ribbons that roll round a middle like a breaking wave, `p` 0 to 1 all the way: they lift off, wind up, and let go. Those behind first, then those in front."""
    rng = np.random.default_rng(seed); B, F = Sheet(), Sheet(); m = 36; s = np.linspace(0, 1, m)
    for j in range(n):
        back = j < n * .5; born, gone = -.04 + .22 * rng.random(), .82 + .22 * rng.random(); q = (p - born) / (gone - born); a0 = TAU * (j * .618 + .08 * rng.random()); long = 1.2 + 1.3 * rng.random(); wide = 16 + 40 * rng.random() ** 1.6; R = 80 + 168 * rng.random() ** .85; tone, lit = .13 + .15 * rng.random(), .30 + .28 * rng.random(); inn = .10 + .42 * rng.random(); tip = .25 + .55 * rng.random()
        k = float(soft(q, 0, .4) * soft(1 - q, 0, .4))
        if k < .01: continue
        # outside slower than inside; it draws in as it winds up, and opens again
        size = R * (1.10 - .22 * np.sin(np.pi * np.clip(q, 0, 1))); a = a0 + turn * (.62 + 34 / R) + long * s; r = size * (1 - (1 - inn) * s ** 1.15) + tip * 34 * np.exp(-s * 7); x = cx + r * np.cos(a) * 1.08; y = cy + r * np.sin(a) * .90; w = wide * k * np.sin(np.pi * np.clip(s * .94 + .03, 0, 1)) ** 1.1 * (R / 130) ** .4
        P = np.stack([x, y], 1); S = B if back else F; o = taper(P, np.maximum(w, .3), 2); S.fill(o, tone * (.7 if back else 1.15), line=.6 if back else 1.4); c = spline(P, 2); T = n2(np.gradient(c, axis=0)); ww = np.interp(np.linspace(0, 1, len(c)), s, w); up = np.clip(.55 - .6 * (np.stack([-T[:, 1], T[:, 0]], 1) @ np.array([.4, .9])), .1, 1.2); S.streak(c - np.stack([-T[:, 1], T[:, 0]], 1) * (ww * .20)[:, None], np.maximum(ww * .36, .3), lit * (.7 if back else 1.25) * (.5 + .7 * up), 0, o)
    return B, F
def turned(v, cx, cy, angle, k, seed, w, gone):
    """The picture turned about its upright axis, wound up more and more toward its middle, and eaten by smoke."""
    c = max(np.cos(angle), .10); x, y = XX - cx, YY - cy; r = np.hypot(x, y); t = k * 2.0 * np.exp(-(r / 190) ** 2) + k * .35; cs, sn = np.cos(t), np.sin(t); X, Y = x * cs + y * sn, -x * sn + y * cs; g = 1 + .22 * abs(k); X, Y = X * g / c, Y * g
    X = X + 16 * k * np.sin(Y / 30 + seed); Y = Y + 12 * k * np.sin(X / 34 + seed)
    o = cv2.remap(v.astype(np.float32), ((X + cx) * K).astype(np.float32), ((Y + cy) * K).astype(np.float32), cv2.INTER_LINEAR); n = .55 * cloud(w, 40, .9, seed) + .30 * cloud(w + 1, 15, .7, seed + 7) + .15 * cloud(w + 2, 6, .5, seed + 13); return o * soft(n + .16 * np.exp(-(r / 130) ** 2), gone * 1.25 - .24, gone * 1.25)
def mist(p, cx, cy, turn, seed, k):
    """Smoke that is stirred round with her: winding streaks of it, thick near the middle, thin far out."""
    x, y = (X4 - cx) / 1.1, Y4 - cy; r = np.hypot(x, y) + 1e-6; a = turn * (.62 + 34 / (r + 40)) + 1.9 * np.log(r / 60 + .35); c, s = np.cos(-a), np.sin(-a); X, Y = x * c - y * s, x * s + y * c; q = .5 * noise(X / 58 + 9, Y / 58 + 9, seed) + .3 * noise(X / 25 + 40, Y / 25 + 40, seed + 1) + .2 * noise(X / 11 + 90, Y / 11 + 90, seed + 2); R = 106 + 46 * k
    return wide(k * .60 * soft(q, .49, .78) * np.exp(-(r / R) ** 2.4))
def change(A, B, p, wa, wb, seed):
    """`p`: how far, 0 to 1; `wa`, `wb`: how far round each pose is by then."""
    na, nb = A.__name__, B.__name__; e = lambda t: t * t * (1.6 - .6 * t); (ax, ay), (bx, by) = AXIS[na], AXIS[nb]; f = float(soft(p, .2, .8)); cx = ax * (1 - f) + bx * f; turn = 1.05 * TAU * (float(soft(p, -.15, 1.15)) - .5); v = 0
    if p < .60: t = p / .60; v = turned(A(wa), ax, ay, e(t) * 1.25, e(t), seed, wa, float(soft(t, .05, 1.06)))
    if p > .40: t = (1 - p) / .60; u = turned(B(wb), bx, by, -e(t) * 1.25, -e(t), seed + 50, wb, float(soft(t, .05, 1.06))); v = np.maximum(v, u) if p < .60 else u
    k = float(np.sin(np.pi * p)); cy = ay * (1 - f) + by * f; Bk, Fr = coil(p, cx, cy, seed, turn); w = TAU * p
    b = np.maximum(smoke(Bk, w, .9, 1.3 * k), mist(p, cx, cy, turn, seed, k ** .8)); fv, fa = Fr.tone(); s = smoke(Fr, w + 1, .6, 1.2 * k); bright = np.clip(s * 1.25, 0, .66); a = nd.gaussian_filter(fa, 1.2) * soft(bright, .02, .12); return np.maximum(np.maximum(v, b * (1 - soft(v, .02, .1))) * (1 - .85 * a), bright)
