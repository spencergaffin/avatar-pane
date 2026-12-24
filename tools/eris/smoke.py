"""She turns to smoke as she spins, and out of the smoke she comes again as another. What of her goes, goes as smoke does: in sheets that go on turning as she did, wind up and roll over, lit from up on our left."""
import numpy as np, numba as nb
from scipy import ndimage as nd
from letters import noise, soft, rim
TAU = 2 * np.pi; FPS = 30
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) or 1)
def view(q): at, to, wide = q[:3], q[3:6], q[6]; z = unit(at - to); x = unit(np.cross([0, 1, 0], z)); return at, x, np.cross(z, x), z, np.linalg.norm(at - to) / wide
def places(z, q):
    """Where in the room what a picture shows is."""
    H, W = z.shape; at, x, y, back, k = view(q); j, i = np.mgrid[0:H, 0:W]; u = ((i + .5) / W - .5) / k; v = (.5 - (j + .5) / H) * H / W / k; z = np.minimum(z, 60); return at + (u * z)[..., None] * x + (v * z)[..., None] * y - z[..., None] * back
def hands(d, P, yaw=0.):
    """Where her hands are in a picture `d` of her in pose P, turned by `yaw`: 1 there, 0 away from them."""
    X = places(d['z'].astype(float), d['view']); c, s = np.cos(yaw), np.sin(yaw); out = 0
    for q, side in (('R', -1), ('L', 1)):
        sh = np.array([side * 1.57, -.87, .22]); v = np.array(P['arms'][q]['wrist'], float) - sh; n = np.linalg.norm(v); w = sh + v * min(1, 4.5 / n) + .75 * unit(P['arms'][q]['hand']['way']); w = np.array([w[0] * c + w[2] * s, w[1], w[2] * c - w[0] * s]); out = np.maximum(out, 1 - soft(np.linalg.norm(X - w, axis=2), 1.0, 1.9))
    return out
class Eddies:
    """A flow without sources, that changes slowly: what is close together stays so for long."""
    def __init__(s, seed, grain, much, n=8): r = np.random.default_rng(seed); s.k = r.normal(0, 1, (n, 3)) / grain * 2.2; a = r.normal(0, 1, (n, 3)); s.d = np.cross(s.k, a); s.d /= np.linalg.norm(s.d, axis=1)[:, None]; s.d *= much * (2 / n) ** .5; s.p = r.random(n) * TAU; s.f = r.normal(0, 1.1, n)
@nb.njit(fastmath=True, parallel=False)
def drift(P, S, omega, up, K, D, F0, dt, grow, wide_, y0, tall):
    """One step: about her axis, faster near it; with the eddies; and into the scrolls `S` (where about her axis, how high, how wide, how fast), which turn with her and wind up what comes near."""
    for i in range(len(P)):
        x, y, z, h = P[i, 0], P[i, 1], P[i, 2], P[i, 4]; r = (x * x + z * z) ** .5 + 1e-6; a = omega / (1 + (r / 5.) ** 2) ** .7 * dt; c, s = np.cos(a), np.sin(a); x, z = x * c + z * s, z * c - x * s
        e = (y - y0) / tall; to = (.18 + .82 * h) * wide_ * (.62 + .38 * np.cos(2.2 * e)); g = (to / r - 1) * grow * dt; g = min(.05, max(-.05, g)); vx = vy = vz = 0.
        for k in range(len(K)): q = np.cos(K[k, 0] * x + K[k, 1] * y + K[k, 2] * z + F0[k]); vx += D[k, 0] * q; vy += D[k, 1] * q; vz += D[k, 2] * q
        t = np.arctan2(x, z); da = dy = 0.
        for k in range(len(S)):
            v = y - S[k, 1]; b = t - S[k, 0]; b -= TAU * np.floor(b / TAU + .5); b *= max(r, 1.2); q = S[k, 3] * np.exp(-(b * b + v * v) / 2 / S[k, 2] ** 2); da += v * q; dy -= b * q
        a = da / max(r, 1.2) * dt; c, s = np.cos(a), np.sin(a); x, z = x * c + z * s, z * c - x * s; vy += dy
        P[i, 0] = x * (1 + g) + vx * dt; P[i, 2] = z * (1 + g) + vz * dt; P[i, 1] = y + (vy + up * (h - .45) - 1.2 * max(0., abs(e) - .9) * (1 if e > 0 else -1)) * dt
@nb.njit(fastmath=True)
def splat(P, at, X, Y, Z, k, H, W, out, back_):
    """Onto the picture; what is behind, darker."""
    for i in range(len(P)):
        m0, m1, m2 = P[i, 0] - at[0], P[i, 1] - at[1], P[i, 2] - at[2]; d = -(m0 * Z[0] + m1 * Z[1] + m2 * Z[2])
        if d < 1: continue
        u = ((m0 * X[0] + m1 * X[1] + m2 * X[2]) / d * k + .5) * W - .5; v = H * .5 - (m0 * Y[0] + m1 * Y[1] + m2 * Y[2]) / d * k * W - .5; a = int(np.floor(u)); b = int(np.floor(v)); fu, fv = u - a, v - b
        r = (P[i, 0] ** 2 + P[i, 2] ** 2) ** .5 + .6; w = P[i, 3] * (1 - back_ * (.5 - .5 * P[i, 2] / r))
        if 0 <= a < W - 1 and 0 <= b < H - 1: out[b, a] += w * (1 - fu) * (1 - fv); out[b, a + 1] += w * fu * (1 - fv); out[b + 1, a] += w * (1 - fu) * fv; out[b + 1, a + 1] += w * fu * fv
def rise(pics, yaw, seed, first, last, n, count=12.):
    """`pics`: (light, z, view) for each frame of her spin, `yaw` how far she has turned at each. All of her has gone between the frames `first` and `last`, her hair's ends and her gown before her face. For each of `n` frames: what is left of her (0..1 for each place), and the smoke."""
    r = np.random.default_rng(seed); H, W = pics[0][0].shape; P = np.zeros((0, 5)); E = [Eddies(seed, 7., 1.8), Eddies(seed + 50, 3.4, 1.9), Eddies(seed + 99, 1.7, 1.1)]; K, D, F0, F1 = (np.concatenate([getattr(e, q) for e in E]) for q in 'kdpf'); rate = np.gradient(yaw) * FPS; out = []
    S = np.array([(TAU * j * .382 + r.normal(0, .2), -9 + 12.5 * (j + .5) / 13, 1.0 + .75 * r.random(), (-1) ** j * (4.2 + 2.4 * r.random())) for j in range(13)])
    for i in range(n):
        m = min(i, len(pics) - 1); v, z, q = pics[m]; body = v > .01; at = np.minimum(z, 60)[body]; left = np.ones((H, W), np.float32)
        if i <= last + 6 and body.any():
            X = places(z, q)[body]; a = np.arctan2(X[:, 0], X[:, 2]) - yaw[m]; R = np.hypot(X[:, 0], X[:, 2]); c = .6 * noise(1.5 * np.cos(a) * 1.2 + 20 + seed, X[:, 1] * .42 + 1.5 * np.sin(a) + 30, 1.3, seed) + .4 * noise(3.1 * np.cos(a) + .5 * R + 40, X[:, 1] * 1.05 + 3.1 * np.sin(a) + 50, 2.1, seed + 3)
            core = np.exp(-(R / 2.4) ** 2 - ((X[:, 1] - 1.2) / 3.6) ** 2); late = soft(.62 * (c - .5) * 2.2 + .55 * core + .28, 0, 1); when = first + 4 + (last - first - 8) * late; gone = soft(i, when - 4, when + 4); go = v[body] * (gone - soft(i - 1, when - 4, when + 4)); left[body] = 1 - gone; mass = go.sum()
            if mass > .5:
                k = int(mass * count) + 1; pick = np.searchsorted(np.cumsum(go), r.random(k) * mass).clip(0, len(go) - 1); X = X[pick] + r.normal(0, .02, (k, 3)); h = np.clip(.5 + 1.8 * (noise(X[:, 0] * .5 + 60, X[:, 1] * .4 + 60, 1.2 + seed, seed + 9) - .5) + .02 * r.normal(size=k), 0, 1); deep = noise(X[:, 0] * .5 + 90, X[:, 1] * .35 + 90, .4, seed + 21); X[:, 2] = X[:, 2] * (1 - soft(deep, .45, .55)) - soft(deep, .45, .55) * (np.abs(X[:, 2]) + 2.2 * soft(deep, .5, .9)); P = np.concatenate([P, np.column_stack([X, np.full(k, mass / k), h])])
        d = np.zeros((H, W))
        if len(P): S[:, 0] += .62 * rate[min(i, len(rate) - 1)] / FPS; S[:, 1] += 1.1 / FPS; drift(P, S, float(rate[min(i, len(rate) - 1)]), 2.2, K, D, F0 + F1 * i / FPS, 1 / FPS, 1.1, 5.6, -2.6, 7.5); at, X, Y, Z, k = view(pics[m][2]); splat(P, at, X, Y, Z, k, H, W, d, .62)
        out.append((left, d))
    return out
TONES = ((0, 0), (.06, .02), (.14, .12), (.35, .40), (.6, .74), (.9, .98))
def lit(d):
    """How light smoke of such a depth is: where it is thick no lighter, dark on the side away from the lamp; and its folds a little plainer than they are, or in characters all of it is one grey."""
    d = nd.gaussian_filter(d, (2.3, 1.5)); d = np.maximum(0, d + .45 * (d - nd.gaussian_filter(d, (12, 8)))); s = sum(nd.shift(nd.gaussian_filter(d, 2.5 + 2 * j), (4 + 6 * j, 3 + 5 * j), order=1) for j in range(3)); v = (1 - np.exp(-3 * d)) * (.25 + .75 * np.exp(-.46 * s)); v = np.maximum(0, v + .3 * (v - nd.gaussian_filter(v, (24, 14)))); return np.interp(v, *zip(*TONES)) * rim(d.shape, 24, 24)
def change(pics, yaw, seed):
    """Her spin from one pose to the next, by way of smoke: `pics` (light, head, z, view) as she turns. Light and head for each frame."""
    return [both(*q) for q in parts(pics, yaw, seed)]
def both(me, h, d): near = nd.gaussian_filter((me > .3).astype(float), 3.); return 1 - (1 - np.minimum(me, 1)) * (1 - lit(d) * (1 - .55 * near)), h
def parts(pics, yaw, seed):
    N = len(pics); one = [(v, z, q) for v, h, z, q in pics]; up = rise(one, yaw, seed, 6, .52 * N, round(.72 * N)); down = rise(one[::-1], yaw[::-1], seed + 7, 6, .52 * N, round(.72 * N)); out = []
    for i in range(N):
        j = N - 1 - i; k = float(soft(i, .30 * N, .70 * N)); left = np.zeros_like(pics[0][0]); d = np.zeros_like(left)
        if i < len(up): left = left + up[i][0] * (1 - soft(i, .5 * N, .55 * N)); d = d + up[i][1] * (1 - k)
        if j < len(down): left = np.maximum(left, down[j][0] * (1 - soft(j, .5 * N, .55 * N))); d = d + down[j][1] * k
        v, h, z, q = pics[i]; out.append((v * left, h * left, d))
    return out
