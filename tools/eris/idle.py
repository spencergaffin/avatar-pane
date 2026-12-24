"""Eris at rest, as pictures: she poses, spins, goes up in smoke and comes out of it in another form, all of her in sight all along.
python idle.py <folder> <part/parts> [act...] renders them; reel.py makes a film of them."""
import sys, os, time; from poses import *
FPS = 30; T = 3.6 # a round of any act
S = np.sin
ease = lambda u: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, u)))
bump = lambda t, a, b, c, d: ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c))) # comes from a to b, goes from c to d
blink = lambda t, *at: max([0] + [bump(t, a - .1, a, a + .03, a + .19) for a in at])
add = lambda a, b: tuple(x + y for x, y in zip(a, b))
def bend(P, chest=(0, 0, 0), head=(0, 0, 0), hips=(0, 0, 0), sway=None, bob=(0, 0, 0), hair=None, water=None, **arms):
    """P, moved a little. `sway(g)`: how much farther to our right, and toward us, her gown leans at g of its length; `bob`: how she drifts."""
    Q = dict(P); Q['chest'] = add(P['chest'], chest); Q['head'] = add(P['head'], head); Q['hips'] = add(P['hips'], hips); Q['at'] = add(P['at'], [-x for x in bob]); Q['eye'] = add(P['eye'], [-x for x in bob])
    k = np.sin(water); q = np.sin(water - 1.4); hair = {'wide': .28 * q, 'fall': -.20 * k, 'lean': .16 * np.sin(water + .8), **(hair or {})} if water is not None else hair
    if hair: Q['hair'] = {**P['hair'], **{k: P['hair'].get(k, DEFAULT.get(k, 0)) + v for k, v in hair.items()}}
    if sway: K = np.array(P['legs'], float); g = np.linspace(0, 1, 11); Q['legs'] = [(u, np.interp(u, K[:, 0], K[:, 1]) + sway(u)[0], np.interp(u, K[:, 0], K[:, 2]) + sway(u)[1]) for u in g]
    Q['arms'] = {}
    for s in 'LR':
        A = P['arms'][s]; B = Q['arms'][s] = {**A, 'hand': dict(A['hand'])}
        for k, v in arms.get(s, {}).items():
            if k in ('wrist', 'pole'): B[k] = add(A[k], v)
            elif k == 'lift': B[k] = add(A.get(k, (0, 0)), v)
            elif k in ('way', 'palm'): B['hand'][k] = add(A['hand'][k], v)
            elif k == 'curl': B['hand']['curl'] = tuple(max(0, x + y) for x, y in zip(A['hand']['curl'], v))
    return Q
DEFAULT = {'full': 1., 'lift': 1., 'fall': 1., 'lean': 0., 'long': 1., 'curl': 1., 'stiff': 1., 'sway': 1., 'wide': 1., 'left': 1., 'right': 1., 'longL': 1., 'longR': 1.}
def mix(A, B, k):
    """Between two poses."""
    m = lambda a, b: tuple(np.asarray(a, float) * (1 - k) + np.asarray(b, float) * k); Q = {}
    for q in ('chest', 'hips', 'head', 'eye', 'at'): Q[q] = m(A[q], B[q])
    for q, d in (('wide', 0), ('tail', 1.), ('big', 1.2), ('neck', .32)): Q[q] = A.get(q, d) * (1 - k) + B.get(q, d) * k
    Q['strands'] = (A if k < .5 else B).get('strands', 4); Q['hair'] = {q: A['hair'].get(q, DEFAULT[q]) * (1 - k) + B['hair'].get(q, DEFAULT[q]) * k for q in DEFAULT}
    g = np.linspace(0, 1, 11); a, b = (np.array(x['legs'], float) for x in (A, B)); Q['legs'] = [(u, *(np.interp(u, a[:, 0], a[:, i]) * (1 - k) + np.interp(u, b[:, 0], b[:, i]) * k for i in (1, 2))) for u in g]; Q['arms'] = {}
    for s in 'LR':
        a, b = A['arms'][s], B['arms'][s]; h, i = a['hand'], b['hand']; Q['arms'][s] = {'wrist': m(a['wrist'], b['wrist']), 'pole': m(a['pole'], b['pole']), 'lift': m(a.get('lift', (0, 0)), b.get('lift', (0, 0))), 'hand': {'way': m(h['way'], i['way']), 'palm': m(h['palm'], i['palm']), 'curl': m(h['curl'], i['curl']), 'fan': h.get('fan', .1) * (1 - k) + i.get('fan', .1) * k}}
    return Q
# how she is in the midst of a spin: drawn up, her arms close, one hand high
TWIRL = {'chest': (0, -.08, 0), 'hips': (0, .06, 0), 'head': (0, -.16, 0), 'hair': {'full': 1.05}, 'legs': [(0, 0, .05), (.5, .05, .05), (1, 0, 0)], 'tail': .95, 'big': 1.24, 'strands': 2, 'eye': (0, 5.4, 12), 'at': (0, -2.2, 0), 'wide': 18.4,
 'arms': {'R': {'wrist': (.9, -1.5, 1.7), 'pole': (-1, -.6, .1), 'hand': {'way': (.8, .5, -.1), 'palm': (0, 0, -1), 'curl': (.1, .15, .2, .25), 'fan': .12}}, 'L': {'wrist': (1.1, 3.4, .6), 'pole': (1, .2, -.1), 'lift': (.35, 0), 'hand': {'way': (-.45, .9, 0), 'palm': (-.5, -.2, .6), 'curl': (.1, .15, .25, .3), 'fan': .16}}}}
# ---- the acts: each a pose that lives. After a round all of it is the same again ----
def lies(t):
    w = TAU * t / T; t %= T; look = bump(t, .5, .85, 1.9, 2.3); pleased = bump(t, 2.0, 2.5, 3.0, 3.6)
    return bend(POSES['lies'], water=w, head=(.10 * S(w) + .10 * look, .03 * S(w + 1.2), .08 * S(w + .5) - .05 * pleased), chest=(.03 * S(w - .5), .015 * S(w), .02 * S(w - .4)), hips=(.05 * S(w - 1), .03 * S(w), .06 * S(w - 1.4)), bob=(.05 * S(w + 1), .10 * S(w - .3), 0), sway=lambda g: (.16 * g * S(w - 2.6 * g), .34 * g * S(w - 1.2 - 2.2 * g)),
        R={'curl': tuple(.12 * S(w - .6 * i) for i in range(4))}, L={'curl': tuple(.07 + .10 * S(2 * w - .8 * i) for i in range(4)), 'wrist': (0, .02 * S(w), 0)}), w, dict(look=(.9 * look, .1 * look), shut=blink(t, 2.15), raised=.7 + .5 * look, grin=.8 + .2 * pleased, smirk=.05 + .03 * pleased)
def sits(t):
    w = TAU * t / T; t %= T; look = bump(t, 1.5, 1.9, 2.8, 3.3); q = bump(t, .3, 1.5, 1.9, 3.3)
    return bend(POSES['sits'], water=w, head=(.10 * S(w + .4) - .12 * look, .03 * S(w + 1.4), .09 * S(w - .3)), chest=(.05 * S(w - .4), .02 * S(w), .035 * S(w)), hips=(.05 * S(w - .8), .02 * S(w), .03 * S(w - .5)), bob=(.08 * S(w), .16 * S(w - 1), 0), sway=lambda g: (.14 * g * S(w - 2.4 * g), .22 * g * S(w - 1.3 - 2.4 * g)),
        R={'wrist': (-.15 * q + .1 * S(w), 1.7 * q + .15 * S(w - .5), .7 * q), 'pole': (.5 * q, -.9 * q, .3 * q), 'way': (-.2 * q, .8 * q, .2 * q), 'palm': (0, 1.2 * q, 1.1 * q), 'curl': tuple(.1 * S(w - .6 * i) + .18 * q for i in range(4))}, L={'curl': tuple(.05 + .14 * S(2 * w - .7 * i) for i in range(4)), 'wrist': (.03 * S(w), .03 * S(w + 1), 0)}), w, dict(look=(-.9 * look, 0), shut=blink(t, 3.0), raised=.8 + .4 * look, grin=.7 + .3 * q, smirk=.05)
def floats(t):
    w = TAU * t / T; t %= T; look = bump(t, .4, .8, 1.8, 2.2)
    return bend(POSES['floats'], water=w, head=(.14 * S(w + .2), .04 * S(w + 1), .10 * S(w - .5)), chest=(.12 * S(w - .5), .03 * S(w), .06 * S(w - .2)), hips=(.12 * S(w - .9), .03 * S(w), .07 * S(w - .8)), bob=(.18 * S(w), .22 * S(w - 1.1), 0), sway=lambda g: (.26 * g * S(w - 2.8 * g), .16 * g * S(w - 1 - 2 * g)),
        R={'wrist': (.12 * S(w), .55 * S(w + .3), .2 * S(w + 1)), 'way': (0, .42 * S(w - .4), 0), 'curl': tuple(.14 * S(w - .6 * i) for i in range(4))}, L={'wrist': (-.1 * S(w), .5 * S(w - 2.6), .2 * S(w)), 'way': (0, .4 * S(w - 3.3), 0), 'curl': tuple(.14 * S(w - 3 - .6 * i) for i in range(4))}), w, dict(look=(.8 * look, 0), shut=blink(t, 2.4), raised=.8 + .3 * look, grin=.85, smirk=.05)
def stands(t):
    w = TAU * t / T; t %= T; q = bump(t, .5, 1.5, 2.0, 3.3)
    return bend(POSES['stands'], water=w, head=(.12 * S(w) - .08 * q, .03 * S(w + 1), .08 * S(w + .5) - .16 * q), chest=(.08 * S(w - .4), .02 * S(w), .05 * S(w)), hips=(.08 * S(w - .7), .02 * S(w), -.10 * S(w - .2)), bob=(.12 * S(w - .3), .10 * S(w - 1.2), 0), sway=lambda g: (.22 * g * S(w - 2.6 * g), .10 * g * S(w - 2 * g)),
        R={'wrist': (-1.0 * q - .12 * S(w), 2.5 * q + .12 * S(w + 1), 1.5 * q), 'pole': (.7 * q, -1.1 * q, .4 * q), 'way': (-.35 * q, 1.2 * q, .3 * q), 'palm': (-.1 * q, 1.0 * q, 1.5 * q), 'curl': tuple(.1 * S(w - .6 * i) + .1 * q for i in range(4))}, L={'wrist': (.04 * S(w), .06 * S(w), 0)}), w, dict(look=(-.7 * q, 0), shut=blink(t, 3.2), raised=.75 + .4 * q, grin=.8 + .2 * q, smirk=.06)
# in which order; between two acts she turns once round herself, all in one motion, and is another when she faces us again. (She turns so that a gown that lies to her side sweeps past behind her, not before our eyes.)
ORDER = ['floats', 'lies', 'stands', 'sits']; ACTS = {'floats': floats, 'lies': lies, 'stands': stands, 'sits': sits}; WAY = {'floats': -1, 'lies': 1, 'stands': -1, 'sits': 1}
ROUND = round(T * FPS); TURN, AFTER = 72, 12 # frames from one act to the next; for so many at its end only her hair and her gown are still coming round
round_of = lambda u: u - np.sin(TAU * u) / TAU # how much of a turn is done
slow = lambda u: (lambda q: q ** 3 * (10 - 15 * q + 6 * q * q))(min(1, max(0, u)))
def moment(name, kind, i):
    """She at a frame of an act, or of the change from it to the next one: pose, where in its round she is, looks, and how far she has turned."""
    if kind == 'on': return (*ACTS[name](i / FPS), 0.)
    b = ORDER[(ORDER.index(name) + 1) % len(ORDER)]; u = min(1, max(0, i / (TURN - AFTER))); A, _, la = ACTS[name](i / FPS); B, _, lb = ACTS[b]((i - TURN) / FPS); k = ease((u - .14) / .72); M = mix(A, B, k); P = mix(M, {**TWIRL, 'strands': M['strands']}, .85 * slow(u / .5) * slow((1 - u) / .5))
    w = TAU * (i / ROUND + (1 - TURN / ROUND) * slow(i / TURN)) # (so that at its end she is where the next round begins)
    return P, w, {q: (tuple(x * (1 - k) + y * k for x, y in zip(la[q], lb[q])) if isinstance(la[q], tuple) else la[q] * (1 - k) + lb[q] * k) for q in la}, WAY[name] * TAU * round_of(u)
def picture(her, name, kind, i):
    P, w, looks, yaw = moment(name, kind, i); before = lambda j: moment(name, kind, i - 3.5 * j)[0]; turned = None
    if kind == 'to':
        angle = lambda i: WAY[name] * TAU * round_of(min(1, max(0, i / (TURN - AFTER))))
        def turned(X, part_, late):
            lag = (0, AFTER / 2, AFTER)[part_]; g = np.linspace(0, 1, 9); a = np.interp(np.asarray(late, float), g, [angle(i - lag * u) for u in g]) * np.ones(len(X)); v = np.interp(np.asarray(late, float), g, [abs(angle(i - lag * u + .5) - angle(i - lag * u - .5)) * FPS for u in g]) * np.ones(len(X)); c, s_ = np.cos(a), np.sin(a); out = 1 + (0, .03, .06)[part_] * v * np.asarray(late) ** 1.2; x, z = X[:, 0] * out, X[:, 2] * out; return np.stack([x * c + z * s_, X[:, 1] + (0, 0, .16)[part_] * v * np.asarray(late) ** 1.5, z * c - x * s_], 1)
    return her.show(P, w, turned=turned, before=before, **{k: round(v, 3) if not isinstance(v, tuple) else tuple(round(x, 3) for x in v) for k, v in looks.items()})
def frames(name): return [('on', i) for i in range(ROUND)] + [('to', i) for i in range(TURN)]
if __name__ == '__main__':
    where = sys.argv[1]; part_, parts = map(int, sys.argv[2].split('/')); os.makedirs(where, exist_ok=True); every = int(os.environ.get('EVERY', 1)); only = os.environ.get('ONLY', ''); her = Her(size=(456, 378), samples=int(os.environ.get('SAMPLES', 8)), rows=63); T0 = time.time()
    jobs = [(a, k, i) for a in (sys.argv[3:] or ORDER) for k, i in frames(a) if i % every == 0 and only in ('', k)]; n = len(jobs); jobs = jobs[n * (part_ - 1) // parts:n * part_ // parts]
    for a, k, i in jobs:
        p = f'{where}/{a}-{k}{i:+04d}.npz'
        if os.path.exists(p): continue
        d = picture(her, a, k, i); np.savez(p + '.part.npz', **{q: v.astype(np.float16) if isinstance(v, np.ndarray) and v.ndim == 2 and q != 'z' else v for q, v in d.items()}); os.rename(p + '.part.npz', p)
    print(part_, len(jobs), 'pictures', round(time.time() - T0, 1), 's')
