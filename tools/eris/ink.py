"""Drawing in flat tones, as a cartoon is painted: closed shapes and tapered strokes, each cut out from what is behind it by a dark line. Units: the pane's own, 560 by 462."""
import numpy as np, skia
W, H, K = 560, 462, 2
TAU = 2 * np.pi
soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def spline(P, n=14, closed=False):
    """A smooth line through the points (centripetal, so that it doesn't loop where they lie close); a third number of 1 makes a corner."""
    P = [tuple(p) for p in P]; hard = [len(p) > 2 and p[2] == 1 for p in P]; Q = np.array([p[:2] for p in P], float); N = len(Q); out = []
    for i in range(N if closed else N - 1):
        g = lambda k: Q[k % N] if closed else Q[min(max(k, 0), N - 1)]
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        if hard[i]: p0 = p1 * 2 - p2 if not closed else p1 + (p1 - p2) * .5
        if hard[(i + 1) % N]: p3 = p2 + (p2 - p1) * .5
        if (p0 == p1).all(): p0 = p1 + (p1 - p2)
        if (p3 == p2).all(): p3 = p2 + (p2 - p1)
        d = [max(np.linalg.norm(b - a), 1e-6) ** .5 for a, b in ((p0, p1), (p1, p2), (p2, p3))]; t0, t1 = 0, d[0]; t2 = t1 + d[1]; t3 = t2 + d[2]; t = np.linspace(t1, t2, n, endpoint=False)[:, None]
        A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3; out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    if not closed: out.append(Q[-1:])
    return np.concatenate(out)
def taper(P, w, n=14):
    """A stroke along the points, as wide at each as `w` says (at even steps along it): its outline."""
    c = spline(P, n) if len(P) > 1 else np.array(P); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; s /= s[-1]; w = np.interp(s, np.linspace(0, 1, len(w)), w) / 2; T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; q = np.stack([-T[:, 1], T[:, 0]], 1) * w[:, None]
    a = np.linspace(-np.pi / 2, np.pi / 2, 13)[1:-1]; cap = lambda c, t, r, k: np.array([c + r * (np.cos(b) * t * k + np.sin(b) * np.array([-t[1], t[0]]) * k) for b in a])
    return np.concatenate([c + q, cap(c[-1], T[-1], w[-1], 1)[::-1], (c - q)[::-1], cap(c[0], T[0], w[0], -1)[::-1]])
def path(P):
    p = skia.Path(); b = skia.PathBuilder() if hasattr(skia, 'PathBuilder') else p; P = np.asarray(P, float); b.moveTo(*map(float, P[0]))
    for q in P[1:]: b.lineTo(*map(float, q))
    b.close(); return b.detach() if b is not p else p
class Sheet:
    def __init__(s, size=1., about=(0, 0)): s.S = skia.Surface.MakeRasterN32Premul(W * K, H * K); s.c = s.S.getCanvas(); s.c.clear(0x00000000); s.c.scale(K, K); s.c.translate(about[0] * (1 - size), about[1] * (1 - size)); s.c.scale(size, size)
    def paint(s, v, blur=0, a=1.): p = skia.Paint(AntiAlias=True, Color4f=skia.Color4f(v, v, v, a)); p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, blur)) if blur else None; return p
    def fill(s, P, v, line=0, inside=None, blur=0, a=1., ink=.0):
        p = path(P)
        if inside is not None: s.c.save(); s.c.clipPath(path(inside), True)
        if line: q = s.paint(ink); q.setStyle(skia.Paint.kStrokeAndFill_Style); q.setStrokeWidth(line * 2); q.setStrokeJoin(skia.Paint.kRound_Join); s.c.drawPath(p, q)
        s.c.drawPath(p, s.paint(v, blur, a))
        if inside is not None: s.c.restore()
    def streak(s, c, w, v, base, inside):
        """A band of light along the points, brighter and darker as it goes."""
        T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; q = np.stack([-T[:, 1], T[:, 0]], 1) * (w / 2)[:, None]; s.c.save(); s.c.clipPath(path(inside), True)
        for k in range(len(c) - 1):
            u = min(k + 2, len(c) - 1); s.c.drawPath(path([c[k] - q[k], c[k] + q[k], c[u] + q[u], c[u] - q[u]]), s.paint(max(base, float(v[k]))))
        s.c.restore()
    def tone(s):
        """How light, and how much is covered."""
        a = np.asarray(s.S.makeImageSnapshot().toarray(alphaType=skia.kPremul_AlphaType), float) / 255; return a[..., 0], a[..., 3]
def cells(v, C=152, R=63):
    from PIL import Image; from letters import rim
    return np.asarray(Image.fromarray((v * rim(v.shape, 26, 22, 16)).astype(np.float32)).resize((C * 3, R * 5), Image.BOX), np.float32)

def noise(x, y, seed=0):
    X, Y = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); f = lambda t: t * t * (3 - 2 * t); u, v = f(x - X), f(y - Y)
    def h(i, j): q = ((X + i) * 374761393 ^ (Y + j) * 668265263 ^ (seed * 1274126177)) & 0xffffffff; q = ((q ^ (q >> 13)) * 1274126177) & 0xffffffff; return ((q ^ (q >> 16)) & 0xffff) / 65535
    return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v
YY, XX = np.mgrid[0:H * K, 0:W * K] / K; Y4, X4 = np.mgrid[0:H // 2 + 1, 0:W // 2 + 1] * 2.
def wide(q):
    """What was worked out at every second unit, everywhere."""
    import cv2; return cv2.warpAffine(q, np.array([[1 / (2 * K), 0, 0], [0, 1 / (2 * K), 0]]), (W * K, H * K), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
def cloud(w, size=60., r=.8, seed=0, up=0.):
    """Soft noise that drifts, and is the same again after a whole turn of `w`."""
    x, y = X4 / size, Y4 / size; return wide(.62 * noise(x + r * np.cos(w), y + r * np.sin(w) + up, seed) + .38 * noise(2.1 * x + 7 + 1.5 * r * np.sin(w), 2.1 * y + 1.5 * r * np.cos(w) + 2 * up, seed + 3))
def smoke(S, w=0., soft_=1.0, much=1.):
    """What lies behind her, made into smoke: it glows a little beyond itself, and is eaten away where it is thin."""
    from scipy import ndimage as nd
    v, a = S.tone(); n = cloud(w, 52, .9, 5); m = cloud(w + 1, 19, .7, 9); f = cloud(w + 2.5, 8, .5, 21); low = nd.zoom(nd.gaussian_filter(v[::4, ::4], 7), 4, order=1); q = .5 * n + .32 * m + .18 * f
    # it thins to nothing where there is little of it, and in patches everywhere
    b = nd.gaussian_filter(v, soft_ * K); return np.clip(b * (.12 + 1.5 * soft(q + 1.5 * low, .50, .86)) + much * .50 * low * soft(q, .42, .66), 0, .62)
def over(back, S, w=0., low=None, side=None):
    """Her before what lies behind her. From `low` down, or from `side` on to our right, her gown frays into the smoke."""
    v, a = S.tone()
    if low or side: d = (YY - low) / 46 if low else (XX - side) / 62; k = 1 - soft(d + 1.5 * (cloud(w, 24, .8, 31) - .5), .1, .9); v, a = v * k, a * k
    return back * (1 - a) + v
