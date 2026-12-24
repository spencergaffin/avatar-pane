"""Makes the film of Eris at rest out of the pictures that idle.py rendered: act after act, and between them she goes up in smoke that turns as she does, and comes out of it again.
python reel.py <folder with pictures> <out> writes every frame to out.f32, 348 by 235 numbers (3 by 5 for each character), and to out.json which of them is shown when."""
import sys, json, numpy as np
from multiprocessing import Pool
from PIL import Image
import smoke
W, H, FPS = 432, 295, 30
WIDE = 2 * 560 / 462 # the box is so wide, and 2 high
soft = smoke.soft
# as in idle.py: how long an act is, how often it is seen, which way she spins as she comes and goes, and where she is (as a share of the width); and the smoke her dress goes up in
ACTS = {'leans': (5, 2, 1, 1, 0, None), 'floats': (4, 1, 1, 1, -1.6 / 18, smoke.ASIDE), 'tilts': (4.4, 2, -1, -1, 0, None), 'stands': (4, 1, -1, -1, 1.5 / 18, smoke.PUFFS)}
CALM, SETS, BACK = 9, 21, 36 # frames: see idle.py
ORDER = ['leans', 'floats', 'tilts', 'stands']
folder = sys.argv[1]
known = {}
def read(name, kind, i):
    k = (name, kind, i)
    if k not in known:
        if kind == 'on' and i % 2: a = (read(name, kind, i - 1) + read(name, kind, i + 1)) / 2
        else:
            a = np.asarray(Image.open(f'{folder}/{name}-{kind}{i:+04d}.png').convert('L'), np.float32) / 255; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
            a = np.asarray(Image.fromarray(a.astype(np.float32)).resize((W, H), Image.BOX if a.shape[1] >= W else Image.BICUBIC), np.float32).clip(0)
        known[k] = a
    return known[k]
def shot(name, kind, i):
    a = read(name, kind, i); T, n, _, _, over, puffs = ACTS[name]
    return smoke.hem(a, 2 + (i + (round(T * n * FPS) if kind == 'out' else 0)) / FPS, puffs, over) if puffs else a
# ---- smoke ----
class Field:
    """Eddies: a flow without sources, that changes slowly."""
    def __init__(s, seed, grain, much): s.r = np.random.default_rng(seed); s.k = [(s.r.normal(0, 1, 2), s.r.random() * 6.28, s.r.normal(0, 1)) for _ in range(9)]; s.grain, s.much = grain, much
    def __call__(s, x, y, t):
        u = np.zeros_like(x); v = np.zeros_like(x)
        for k, p, w in s.k: q = np.cos((k[0] * x + k[1] * y) * 2.6 / s.grain + p + 1.3 * w * t); l = np.hypot(*k) + .3; u += k[1] / l * q; v -= k[0] / l * q
        return u * s.much / 3, v * s.much / 3
Y, X = np.mgrid[0:H, 0:W]; X = ((X + .5) / W - .5) * WIDE; Y = 1 - (Y + .5) / H * 2
def blur(z, s):
    if s < .3: return z
    k = lambda s: (lambda t: t / t.sum())(np.exp(-(np.arange(-int(3 * s + 1), int(3 * s + 1) + 1) / s) ** 2 / 2)).astype(np.float32); a, b = k(s), k(s * 1.08)
    f = lambda z, a: sum(w * np.roll(z, i - len(a) // 2, 0) for i, w in enumerate(a))
    p = 12; z = np.pad(z, p); return f(f(z, b).T, a).T[p:-p, p:-p]
def splat(x, y, w):
    i, j = (x / WIDE + .5) * W - .5, (1 - y) / 2 * H - .5; a, b = np.floor(i).astype(int), np.floor(j).astype(int); u, v = i - a, j - b; out = np.zeros((H + 2) * (W + 2), np.float32)
    for da, db, q in ((0, 0, (1 - u) * (1 - v)), (1, 0, u * (1 - v)), (0, 1, (1 - u) * v), (1, 1, u * v)):
        A, B = a + da + 1, b + db + 1; ok = (A >= 0) & (B >= 0) & (A < W + 2) & (B < H + 2); out += np.bincount((B * (W + 2) + A)[ok], (w * q)[ok], (H + 2) * (W + 2))
    return out.reshape(H + 2, W + 2)[1:-1, 1:-1]
def goes_up(pics, way, axis, seed, large, first, last, n, count=260_000):
    """The frames of her turning to smoke: `pics` as she spins, `way` which way, `axis` where the middle of the smoke is at each frame. All of her has gone between the frames `first` and `last`, thinner and thinner everywhere, her hair's ends and her dress before her face; there are `n`.
    What was close together stays so for long: it leaves her in sheets, that turn with her and roll up, as smoke does."""
    r = np.random.default_rng(seed); size = .95 if large else .5; head = .2 if large else .62
    far = np.hypot((X - axis[0]) / (1.2 if large else .7), (Y - head) / (1.3 if large else 1.5)); C = lambda gx, gy, q: smoke.cloud(X * gx + 9 * seed + q, Y * gy + 5 + 3 * q, seed + q)
    c, fine, front, deep, wide = C(2.6, 1.6, 0), C(8, 3.4, 1), C(3, 1.3, 2), C(2.2, 2.2, 3), C(5, 2, 4)
    when = .3 * (1 - far) + .8 * (c - .5) + .75 * (fine - .5); lo, hi = np.percentile(when, 1), np.percentile(when, 99); when = first + 5 + (last - first - 10) * soft(when, lo - .15, hi + .15)
    sheet = np.where(front > .44, 1., -1.); deep = soft(deep, .25, .75); wide = soft(wide, .22, .78)
    E1, E2, E3 = Field(seed, 1.0, .5), Field(seed + 50, .45, .62), Field(seed + 99, .2, .36)
    P = np.zeros((0, 5)); out = []; before = np.zeros_like(X); dt = 1 / FPS
    for i in range(n):
        body = pics[min(i, len(pics) - 1)]; gone = soft(i, when - 5, when + 5); go = np.where(body > .012, body, 0) * (gone - before); before = gone
        m = go.sum()
        if m > 1:
            k = int(min(count, max(60, m * 5))); at = np.searchsorted(np.cumsum(go.ravel()), r.random(k) * m).clip(0, W * H - 1)
            x = X.ravel()[at] + (r.random(k) - .5) * WIDE / W; y = Y.ravel()[at] + (r.random(k) - .5) * 2 / H; q = x - axis[i]; R = np.maximum(size * (.5 + .55 * deep.ravel()[at] + .03 * r.normal(size=k)), np.abs(q) * 1.02); z = np.sqrt(np.maximum(R * R - q * q, 0)) * sheet.ravel()[at]
            P = np.concatenate([P, np.stack([q, y, z, np.full(k, m / k), (wide.ravel()[at] + .05 * r.normal(size=k)).clip(0, 1)], 1)])
        t = i * dt
        if len(P):
            q, y, z, w, f = P.T; R = np.hypot(q, z); speed = way * (2.2 + 5.0 * soft(i, first, last + 6)) / (.55 + 1.1 * R)
            a = speed * dt; q, z = q * np.cos(a) + z * np.sin(a), z * np.cos(a) - q * np.sin(a)
            to = (.12 + .95 * f) * (.42 + .5 * np.abs(y + .15) ** 1.4); grow = np.exp((to / np.maximum(R, .05) - 1).clip(-1, .6) * 1.4 * dt); q *= grow; z *= grow
            for E in (E1, E2, E3): u, v = E(q + .6 * z, y + .3 * z, .5 * t); q = q + u * dt; y = y + v * dt
            y = y + .3 * (f - .4) * dt
            P = np.stack([q, y, z, w, f], 1); front = .3 + .7 * soft(z / np.maximum(R, .05), -.8, .6)
            old = soft(i, first, last + 10); d = blur(splat(q + axis[i], y, w * (1 + (front * 1.35 - 1) * old)), .8 + .7 * old); d = d + (.72 * (1 - np.exp(-1.9 * d)) - d) * old # (where it is thick, no brighter than she is)
        else: d = 0
        out.append((body * (1 - gone), d, i))
    return out
def change(a, b, seed):
    """From act `a` to act `b`: the frames from where she sets off into her spin until she has come to rest."""
    big = lambda n: ACTS[n][5] is None
    A = [shot(a, 'out', i) for i in range(-CALM, BACK + 1)]; B = [shot(b, 'in', i) for i in range(-BACK, SETS + 1)][::-1]
    lap = 30; N = len(A) + len(B) - lap; at = [ACTS[k][4] * WIDE for k in (a, b)]
    g = np.arange(N + 40); axis = at[0] + (at[1] - at[0]) * soft(g, 16, N - 26)
    LA, LB = len(A) + 12, len(B) + 8
    up = goes_up(A, ACTS[a][3], axis, seed, big(a), 8, 40, LA); down = goes_up(B, -ACTS[b][2], axis[:N][::-1], seed + 7, big(b), 14, 50, LB)
    out = []
    for i in range(N):
        body = np.zeros_like(X); fog = np.zeros_like(X); k = soft(i, N - LB + 2, LA - 3); j = N - 1 - i
        if i < LA: body += up[i][0]; fog += up[i][1] * (1 - k)
        if j < LB: body += down[j][0]; fog += down[j][1] * k
        mid = np.sin(np.pi * soft(i, 10, N - 18)); fog = fog * (1 + .5 * mid); out.append(body + fog)
    return out
def clear(a):
    """Made ready to be read as characters: what is dim is drawn soft, not as scattered dots; and what is bright tells itself apart from what is round it."""
    b = blur(blur(a, 5.5), 4.6); s = blur(a, 1.7); a = s + (a - s) * soft(b, .06, .22); return np.clip(a + .7 * (a - b) * soft(b, .12, .35), 0, 1)
def on_grid(a, cols=116, rows=47): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((cols * 3, rows * 5), Image.BOX), np.float32)
def scene(job):
    """An act, or the change from one to the next, ready to be read as characters: its frames, and in which order they are shown."""
    a, b, seed = job
    if b: pics = change(a, b, seed); shown = list(range(len(pics)))
    else:
        T, times, *_ = ACTS[a]; F = round(T * FPS)
        if times > 1: pics = [shot(a, 'on', i) for i in range(F)]; n = [*range(SETS + 1, F), *range(SETS + 1)]; pics = [pics[i] for i in n]; shown = list(range(F)) * times # (from where she comes in: see `ends` in idle.py)
        else: pics = [shot(a, 'on', i) for i in range(SETS + 1, F - CALM)]; shown = list(range(len(pics)))
    return np.stack([on_grid(clear(p)) for p in pics]), shown
def film(order=ORDER):
    jobs = [j for n, a in enumerate(order) for j in ((a, None, 0), (a, order[(n + 1) % len(order)], 11 + 3 * n))]; pics, shown = [], []
    with Pool(4) as pool:
        for p, s in pool.imap(scene, jobs, 1): shown += [len(pics) + i for i in s]; pics += list(p)
    return pics, shown
def save(path, pics, shown): np.stack(pics).tofile(path + '.f32'); json.dump(shown, open(path + '.json', 'w')); print(path, len(pics), 'frames, shown', len(shown))
if __name__ == '__main__':
    save(sys.argv[2], *film(sys.argv[3:] or ORDER))
    # and a small one, 48 characters by 20, short enough for one drawing: she leans there and looks at you
    F = ACTS['leans'][0] * FPS; little = lambda a: on_grid(clear(a), 48, 20); save(sys.argv[2] + '-48', [little(shot('leans', 'on', i)) for i in range(F)], list(range(F)))
