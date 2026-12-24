"""Her hair. Every lock is a path that sets out from her head, rises, falls over and hangs in one slow current; none is placed by hand, so what lies side by side flows the same way."""
from look import *
C0, RAD = np.array([0, 7.2, .3]), np.array([.8, .97, 1.08]) # her head, as an egg
def roots(st):
    """Where the locks leave her head (as directions from its middle, x to our right), how far each is combed back over it before it falls, and what it is like: how far it stands off, how long, how thick, how much it curls at its end, whether it hangs in front of her (1) or behind (-1, -2), how light it is, and how far out to its side it is drawn."""
    out = []; rng = np.random.default_rng(st.get('seed', 5)); J = lambda a: (rng.random() - .5) * 2 * a
    def lock(side, at, way, comb, off, long, r, curl, lay, tone=1., out_=.5): out.append((side, np.array(at, float), np.array(way, float), off, long, r, curl, lay, tone, comb, out_))
    for side in (-1, 1):
        big = st.get('left', 1.) if side < 0 else st.get('right', 1.)
        for i in range(8): # all along the line where her hair begins: up, and back over her head
            u = i / 7; lock(side, (side * (.05 + .82 * u ** .9), .43 - .26 * u ** 1.5, .90 - .52 * u ** 1.3), (side * (.10 + .25 * u), 1.1 - .7 * u, -.15 - .6 * u), 1.75 - .95 * u + J(.1), (.42 - .22 * u) * big, 11.6 - 1.4 * u + J(1.4), .23 + .05 * (1 - u), side * (1.2 + J(1.)), -1, 1., .45 + .55 * u + J(.1))
        for i in range(6): # from her crown
            u = i / 5; lock(side, (side * (.10 + .78 * u), .90 - .40 * u, .15 - .30 * u), (side * .5, .6, -.7), .85 - .2 * u, (.46 - .16 * u) * big, 11.8 + J(1.8), .34, side * (1.1 + J(1.2)), -1, .95, .30 + .85 * u + J(.1))
        for i in range(8): # from the back of her head, behind it all: the body of it
            u = i / 7; lock(side, (side * (.08 + .84 * u), .55 - .70 * u, -.75), (side * (.3 + .6 * u), .1, -.8), .1, .34 * big, 12.0 + J(2.0), .46, side * (1.0 + J(1.2)), -2, .8, .10 + 1.15 * u + J(.08))
        for i in (1, 2): # and a few thin ones that go their own way
            lock(side, (side * (.12 + .33 * i), .95 - .22 * i, .25 - .3 * i), (side * (.45 + .3 * i), 1.3 - .5 * i, -.1), .1, (.55 + .1 * i) * big, 5.4 + 2.6 * i + J(.8), .10, side * (2.4 + J(.8)), -1, 1.3, .95 - .12 * i + J(.12))
    return out
def flow(p, w, st):
    """Which way hair is drawn at a place `p` (from the middle of her head, in heads): slowly down, and with the swells of the current."""
    x, y, z = p.T; a = st.get('sway', 1.)
    v = np.stack([.55 * np.sin(.9 * y + .3 * x + w) + .25 * np.sin(1.8 * y - .5 * x + 2 * w + 1.3), .20 * np.sin(1.1 * x + .6 * y + w + 2.1), .25 * np.sin(1.1 * y - .4 * x + w + .7)], 1) * a
    for cx, cy, r, much in st.get('eddies', ()): # places it turns about
        dx, dy = x - cx - .18 * np.sin(w), y - cy - .18 * np.cos(w); g = much * np.exp(-(dx * dx + dy * dy) / 2 / r / r); v[:, 0] -= g * dy / r; v[:, 1] += g * dx / r
    return v
def mane(head, chest, w=0., style=None, N=54, was=None):
    """All her locks, as points along each. `was(root)`: where a lock's root was, at five moments up to when what is at its end felt it (see `trails`)."""
    st = {'full': 1., 'lift': 1., 'fall': 1., 'lean': 0., 'long': 1., 'curl': 1., 'stiff': 1., 'wide': 1., **(style or {})}; R, ah, H0, big = head; L = roots(st); ds = 1 / (N - 1)
    side, e, way, off, long, r, curl, lay, tone, comb, out_ = (np.array([l[k] for l in L]) for k in range(11)); e = e / np.linalg.norm(e, axis=1)[:, None]; long = long * st['long'] * np.where(side < 0, st.get('longL', 1.), st.get('longR', 1.)); off = off * st['full']
    # in heads, from its middle; turned as the room is
    p = (e * .97) @ np.diag(RAD) @ R.T; d = way / np.linalg.norm(way, axis=1)[:, None]; d = d * np.array([1, st['lift'], 1]); d = d / np.linalg.norm(d, axis=1)[:, None]; d = d @ R.T; mid = ah + R @ (C0 - H0) * big; P = [p.copy()]; Rc, ac = chest[0], chest[1]
    for k in range(1, N):
        s = k * ds; at = s * long # so far along, in heads
        free = soft(at, comb, comb + 1.5); aside = side * out_ * st['wide'] * (1 - .75 * soft(at, comb + 1.2, comb + 4.2)); down = np.stack([(st['lean'] + aside) * free, -(.25 + .75 * free) * st['fall'], np.where(lay > 0, .1, -.12) * free], 1); v = down + flow(p, -w, st) * (.10 + .90 * soft(s, .15, .65) * (1 + .5 * s))
        # combed: along her head, back over it
        nrm = (p @ R) / RAD ** 2; nrm = nrm / (np.linalg.norm(nrm, axis=1)[:, None] + 1e-9); to = np.stack([side * out_ * .45, .12 + 0 * side, -1 + 0 * side], 1); to = to - nrm * (to * nrm).sum(1)[:, None]; to = (to / (np.linalg.norm(to, axis=1)[:, None] + 1e-9)) @ R.T; v = to * (1 - free)[:, None] + v * free[:, None]
        v = v / (np.linalg.norm(v, axis=1)[:, None] + 1e-9); a = curl * st['curl'] * (1.75 * soft(s, .70, 1.02) + .32 * np.sin(5.2 * s + 1.7 * curl - w) * soft(s, .3, .7) * (1 - soft(s, .7, .85))); c_, s_ = np.cos(a), np.sin(a); v = np.stack([v[:, 0] * c_ - v[:, 1] * s_, v[:, 0] * s_ + v[:, 1] * c_, v[:, 2]], 1)
        keep = (.30 * (1 - free) + .13 * free + .12 * soft(s, .68, .9))[:, None] / st['stiff']; d = d + (v - d) * keep; d = d / np.linalg.norm(d, axis=1)[:, None]; p = p + d * (long * ds)[:, None]
        # not into her head, but as far off it as the lock lies
        q = p @ R; rad = RAD * (1.0 + off * soft(at, 0, 1.0))[:, None]; g = np.sqrt(((q / rad) ** 2).sum(1)); q = np.where((g < 1)[:, None], q / np.maximum(g, .2)[:, None], q); q = q * (1 + (1 / np.maximum(g, 1) - 1) * (1 - free) * .8)[:, None]
        # not over her face: beside it
        at_y = np.clip((q[:, 1] + .36) / .86, -1, 1); least = .93 * np.sqrt(1 - at_y ** 2); q[:, 0] += side * np.maximum(0, least - side * q[:, 0]) * .45 * soft(q[:, 2], -.05, .3); p = q @ R.T
        # nor through her shoulders: behind them, or in front
        x = (p * big + mid - ac) @ Rc; o = np.array([0, -1.45, .15]); e2 = np.array([2.0, 1.55, .95]); g = (x - o) / e2; z = o[2] + np.where(lay > 0, 1, -1) * e2[2] * np.sqrt(np.maximum(0, 1 - g[:, 0] ** 2 - g[:, 1] ** 2)) + np.where(lay > 0, .12, -.05); inside = np.where(lay > 0, x[:, 2] < z, x[:, 2] > z) & (g[:, 0] ** 2 + g[:, 1] ** 2 < 1); x[:, 2] += np.where(inside, z - x[:, 2], 0) * .35; p = (x @ Rc.T + ac - mid) / big
        P.append(p.copy())
    P = np.array(P).transpose(1, 0, 2) * big + mid
    if was is not None: # what hangs far down follows late
        k = np.linspace(0, 1, N); at = was(e * .97 * RAD + C0); D = at - at[:1]; j = np.minimum((k * (len(at) - 1)).astype(int), len(at) - 2); u = (k * (len(at) - 1) - j)[:, None, None]; P = P + (D[j] * (1 - u) + D[j + 1] * u).transpose(1, 0, 2) * .85
    return P, r * big, tone, lay
LIGHT = unit([-.55, .75, .5])
def shaded(P, look, base=.42, shine=.50, tight=12):
    """How light each lock is along its length: hair shines where it runs across the light."""
    T = np.gradient(P, axis=1); T /= np.linalg.norm(T, axis=2)[..., None] + 1e-9; h = unit(LIGHT + look); c = T @ h; k = np.sqrt(np.maximum(0, 1 - c * c)); return base + shine * k ** tight
def locks(P, r, tone, lay, look, strands=4, **how):
    """The locks as they are drawn: each of so many strands round it, with dark between them."""
    out = Many(); M = max(16, 4 * strands); t = shaded(P, look, **how); N = P.shape[1]; u = np.linspace(0, 1, N)[:, None]; a = np.arange(M)[None] / M * TAU
    for i, p in enumerate(P):
        f_ = r[i] * (.7 + .3 * soft(u[:, 0], 0, .12)) * np.clip(1 - soft(u[:, 0], .5, 1.0) ** 1.9, .05, 1); k = .5 + .5 * np.cos(strands * a + (1.1 + i % 3) * 1.4 * u + i); V, F = tube(p, f_, f_ * .62, M, up=(.1, .05, 1), form=1 + .07 * (2 * k - 1)); out.add(V, F, (tone[i] * (.9 if lay[i] < -1 else 1) * (1.5, .30, 1.0, .20, 1.25, .5)[i % 6] * t[i][:, None] * (.16 + 1.05 * k ** 1.4) * (.12 + .88 * soft(u, .004, .035))).reshape(-1), np.broadcast_to(.38 * (1 - soft(u, .06, .34)) * soft(u, .01, .05), (N, M)).reshape(-1))
    return out.all()
