"""Eris at rest, as a film: she poses, spins, goes up in smoke and comes out of it in another form. python idle.py <folder> [part/parts] renders the pictures that tools/eris/reel.py makes a film of."""
import sys, os
from eris import *
FPS = 30
BACK = 1.2  # so many seconds of an act come before it (she spins out of the smoke) and after it (into it)
U = f.U
ease = lambda u: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, u)))
bump = lambda t, a, b, c, d: ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c))) # comes from a to b, goes from c to d
def mix(a, b, k): return tuple(x + (y - x) * k for x, y in zip(a, b))
def mood(*parts):
    out = {}
    for name, k in parts:
        for q, w in f.MOODS[name].items(): out[q] = out.get(q, 0) + w * k
    return out
def lids(m, shut):
    m = dict(m); m[U + 'eye-%-closure'] = m.get(U + 'eye-%-closure', 0) * (1 - shut) + 1.0 * shut
    for k in (U + 'eye-%-slit', U + 'eye-%-opened-up'):
        if k in m: m[k] *= 1 - shut
    return m
def blink(t, *at): return max([0] + [bump(t, a - .1, a, a + .03, a + .19) for a in at])
S = np.sin; TAU = 2 * np.pi
def bend(P, chest=(0, 0, 0), head=(0, 0, 0), hips=None, gaze=None, up=0, **arms):
    """P, moved a little; `up`: how much she has breathed in."""
    Q = {k: v for k, v in P.items()}; add = lambda a, b: tuple(x + y for x, y in zip(a, b))
    Q['chest'] = add(P['chest'], (chest[0], chest[1] - .035 * up, chest[2])); Q['head'] = add(P['head'], head); Q['hips'] = add(P.get('hips', P['chest']), hips or (chest[0] * .7, chest[1] * .7, chest[2] * .7))
    if gaze: Q['gaze'] = add(P['gaze'], gaze)
    Q['arms'] = {}
    for s in 'LR':
        A = P['arms'][s]; B = Q['arms'][s] = {**A, 'hand': dict(A['hand'])}; l = A.get('lift', (0, 0)); B['lift'] = (l[0] + .05 * up, l[1])
        for k, v in arms.get(s, {}).items():
            if k == 'wrist': B['wrist'] = add(A['wrist'], v)
            elif k in ('way', 'palm'): B['hand'][k] = add(A['hand'][k], v)
            elif k == 'curl': B['hand']['curl'] = tuple(max(0, x + y) for x, y in zip(A['hand']['curl'], v))
    return Q
# ---- the acts: each a pose that lives. What it does at t seconds; a round one is the same again after `T` ----
def leans(t):
    T = 5; w = TAU * t / T; t %= T; look = bump(t, 1.0, 1.35, 2.7, 3.1)
    return bend(POSES['leans'], head=(.10 * S(w) + .05 * look, .035 * S(w + 1.2), .07 * S(w + .6)), chest=(.05 * S(w - .5), .02 * S(w), .03 * S(w - .4)), gaze=(.24 * look, .02 * look), up=S(w + 2),
        R={'curl': tuple(.10 * S(w - .5 * i) for i in range(4))}, L={'curl': tuple(.05 * S(w - .5 * i) for i in range(4))}), lids(mood(('sly', 1 + .12 * S(w + 1))), blink(t, 3.0)), {'T': T, 't': t}
def tilts(t):
    T = 4.4; w = TAU * t / T; t %= T; look = bump(t, 2.1, 2.5, 3.7, 4.2); wave = bump(t, .2, .9, 1.8, 2.7)
    return bend(POSES['tilts'], head=(.12 * S(w + .3), .045 * S(w + 1.5), .10 * S(w - .6)), chest=(.07 * S(w - .4), .02 * S(w), .04 * S(w)), gaze=(.3 * look, .03 * look), up=S(w + 1),
        L={'wrist': (.12 * S(w), .10 * S(w + 1), 0), 'way': (.12 * S(w - .3), 0, .08 * S(w)), 'curl': tuple(.12 * S(w - .6 * i) + .55 * wave * max(0, S(TAU * (t - .3) / 1.25 - .8 * i)) for i in range(4))}), lids(mood(('interested', 1), ('sly', .25 + .25 * S(w))), blink(t, 2.2, 3.8)), {'T': T, 't': t}
def stands(t):
    w = TAU * t / 5.2; q = bump(t, .9, 2.2, 3.4, 5)
    return bend(POSES['stands'], head=(.12 * S(w), .04 * S(w + 1), .10 * S(w + .5) - .22 * q), chest=(.10 * S(w - .4) - .15 * q, .03 * S(w), .05 * S(w) + .05 * q), hips=(.10 * S(w - .7), .02 * S(w), -.09 * q), up=S(w + 1),
        R={'wrist': (-.25 * S(w) - 1.0 * q, .2 * S(w + 1) + 1.3 * q, .9 * q), 'way': (-.6 * q, .5 * q, .3 * q), 'curl': tuple(.1 * S(w - .6 * i) for i in range(4))}, L={'wrist': (.05 * S(w), .06 * S(w), 0)}), mood(('sly', 1)), {'t': t + 3}
def floats(t):
    w = TAU * t / 5.6; q = ease((t - .8) / 4.6)
    return bend(POSES['floats'], head=(.3 * q + .1 * S(w), .06 * S(w + 1), -.2 * q + .08 * S(w)), chest=(.42 * q + .08 * S(w - .5), .05 * S(w), .16 * q + .04 * S(w)), up=S(w),
        R={'wrist': (.1 * S(w), .9 * q + .35 * S(w + .4), .3 * S(w)), 'way': (0, .35 * S(w - .4) + .4 * q, 0), 'curl': tuple(.12 * S(w - .6 * i) for i in range(4))}, L={'wrist': (0, -.8 * q + .35 * S(w - .8), .2 * S(w)), 'way': (0, .35 * S(w - 1.6) - .5 * q, 0), 'curl': tuple(.12 * S(w - 1.2 - .6 * i) for i in range(4))}), mood(('interested', 1)), {'t': t + 5}
# name: what she does, how long a round of it is, how often it is seen, which way she spins as she comes, and goes, where she is (over, up)
ACTS = {'leans': (leans, 5, 2, 1, 1, (0, 0)), 'floats': (floats, 4, 1, 1, 1, (-1.6, .5)), 'tilts': (tilts, 4.4, 2, -1, -1, (0, 0)), 'stands': (stands, 4, 1, -1, -1, (1.5, .2))}
CALM, SETS = .3, .7 # so long before the end of an act she sets off into her spin; and so long after its start all of her has come out of one, her hair too
def ends(name):
    """When an act is over. One that is seen again and again goes just where it came in: so in between it is whole rounds, and each picture of those is on as often as any other."""
    _, T, n, *_ = ACTS[name]; return T * n + (int(SETS * FPS) + 1 + int(CALM * FPS)) / FPS * (n > 1)
def spin(name, t, kind):
    """How far round she is: she comes out of a spin, slower and slower, and goes into the next, faster and faster."""
    _, _, _, come, go, _ = ACTS[name]
    return TAU * (-come * 1.2 * (max(0, CALM - t) / (BACK + CALM)) ** 2 if kind == 'in' else go * 1.2 * (max(0, t - ends(name) + CALM) / (BACK + CALM)) ** 2.1 if kind == 'out' else 0)
def film(name, t, path, kind='on', size=(360, 297), samples=5):
    do, T, n, *_, (over, up) = ACTS[name]; P, m, how = do(t); small = P.get('small'); lag = .05 if not small else .035
    CLEAR(); V = f.shape({**f.HER, **m}); X, at, base = f.pose(V, P); yaw = spin(name, t, kind)
    about = lambda p, a: np.stack([p[..., 0] * np.cos(a) + p[..., 2] * np.sin(a), p[..., 1], -p[..., 0] * np.sin(a) + p[..., 2] * np.cos(a)], -1)
    X = about(X, yaw)
    tone = np.ones((len(V), 3)); face = REST[:, 1] >= 5.7
    if not small: tone[~face] = .62
    tone[SCALP(REST)] = .02; A = {'tone': tone, 'front': FRONT, 'wide': WIDE}; sel = lambda g: [q for q, G in zip(f.F, f.G) if g in G]
    her = [mesh('her', X, sel('body'), mat('skin', painted(image('paint', paint), cloth=image('dress', cloth))), 1, attr=A)]
    ei = mat('eyes', painted(image('eyes', iris), .08, .5, .4))
    for g in ('helper-l-eye', 'helper-r-eye'): her.append(mesh(g, X, sel(g), ei, 1, attr=A))
    her.append(mesh('teeth', X, sel('teeth'), mat('t', glow(.8)), 1))
    if small: her.append(mesh('skirt', X, sel('helper-skirt'), mat('s', flat(.3, .4, .3)), 1))
    h, k = hair(at['head'], at['chest'], locks=95, each=50, **how, **P['hair'])
    low = np.clip(2.4 - h[..., 1], 0, 9); low = low * low / (low + 2.2); past = np.vectorize(lambda d: spin(name, t - d, kind))(np.linspace(0, 9 * lag, 40)); turn = np.interp(low * lag, np.linspace(0, 9 * lag, 40), past) # her hair comes after her
    h = about(h, turn); fast = abs(spin(name, t + .02, kind) - spin(name, t - .02, kind)) / .04; out = 1 + .012 * min(fast, 12) * np.clip(low / 4, 0, 1); h[..., 0] *= out; h[..., 2] *= out; h[..., 1] += .018 * min(fast, 12) * low * .5
    w = .009 if not small else .02
    locks = [grow(h[k % 3 == q], w, mat('hair', strand((.08, .2, .42)[q], .3, .5))) for q in range(3)]
    only(light('AREA', (-1.2, 1.8, 8.5), (0, 1.2, 1), 400 if not small else 330, 2), her); only(light('AREA', (3, -1, 7), (0, .8, 1), 60, 3), her); only(light('AREA', (-6, 3, 3), (0, -1, 0), 110, 1.5), her)
    if small: only(light('SUN', (-3, 3, 6), (0, 0, 0), 2.0), her[:1] + her[-1:])
    only(light('SUN', (-4, 5, 5), (0, 1, 0), 5), locks); only(light('SUN', (5, 3, 4), (0, 0, 0), 2), locks); only(light('SUN', (0, 5, -4), (0, 1, 0), 3), locks)
    x, y, wide = P['view']; x -= over; y -= up; far = 16 if not small else 40; camera((x, y, far), (x, y, 0), wide); return shoot(path, *size, samples)
def frames(name):
    """The frames of an act that are rendered, counted from its start: every one of the spins, and every other one of the rest."""
    _, T, n, *_ = ACTS[name]; end = round(T * FPS); b = int(BACK * FPS)
    # (for where the last ones of a round act are, see `ends`)
    return [('in', i) for i in range(-b, int(SETS * FPS) + 1)] + [('on', i) for i in range(0, end + 1, 2)] + [('out', i) for i in range(-int(CALM * FPS), b + 1)]
if __name__ == '__main__':
    paint, cloth, iris = paints(), dress(), eyes(); import time; T0 = time.time()
    where = sys.argv[1]; part, parts = map(int, (sys.argv[2] if len(sys.argv) > 2 else '1/1').split('/')); os.makedirs(where, exist_ok=True)
    only_ = sys.argv[3:] or list(ACTS); jobs = [(a, k, i) for a in only_ for k, i in frames(a)][part - 1::parts]
    for a, k, i in jobs:
        path = f'{where}/{a}-{k}{i:+04d}.png'
        if os.path.exists(path): continue
        t = i / FPS + (ends(a) if k == 'out' else 0)
        film(a, t, path + '.part.png', k, samples=5 if k == 'on' else 3); os.rename(path + '.part.png', path)
