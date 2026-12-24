"""Eris in her poses. python poses.py <out folder> <pose>... writes a still of each: <pose>.npz with light, depth and what is what."""
import sys, os, time; from mane import *; from stage import Stage
U = f.U; SLY = {U+'mouth-corner-puller': .75, U+'mouth-parling': .5, U+'eyebrows-%-extern-up': .7, U+'eyebrows-%-down': .3}
POSES = {
 'stands': {'chest': (0.16, 0.02, -0.06), 'hips': (0.24, 0, 0.13), 'head': (0.12, -0.36, 0.14), 'hair': {}, 'legs': [(0, 0.1, 0), (0.3, 0.02, 0.1), (0.5, -0.12, 0), (0.8, -0.1, -0.1), (1, 0.1, -0.1)], 'tail': 1.0, 'eye': (0, 6.0, 12), 'at': (0, -2.5, 0), 'wide': 18.8, 'big': 1.24, 'strands': 2,
  'arms': {'R': {'wrist': (-3.0, -4.75, 0.7), 'pole': (-1, 0, -0.7), 'hand': {'way': (-0.55, -1, 0.25), 'palm': (0.2, -0.15, -1), 'curl': (0.05, 0.15, 0.25, 0.35), 'fan': 0.2}},
           'L': {'wrist': (1.75, -4.0, 0.75), 'pole': (1, 0.1, -0.5), 'hand': {'way': (-0.75, -0.5, 0.25), 'palm': (-0.35, 0.1, -1), 'curl': (0.1, 0.15, 0.2, 0.25), 'fan': 0.1}}}},
 'floats': {'chest': (-0.3, -0.06, -0.12), 'hips': (-0.5, 0.12, 0.16), 'head': (-0.16, -0.3, 0.08), 'hair': {'lean': 0.15}, 'legs': [(0, 0.15, 0.35), (0.2, 0.3, 0.45), (0.4, -0.3, -0.5), (0.6, -1.1, -0.6), (0.8, -1.75, -0.1), (1, -2.6, 0.1)], 'tail': 0.86, 'eye': (0, 5.2, 11.5), 'at': (0.3, -1.9, 0), 'wide': 17.4, 'big': 1.24, 'strands': 2,
  'arms': {'R': {'wrist': (-4.9, -2.3, 1.3), 'pole': (-0.2, -1, -0.5), 'hand': {'way': (-0.9, 0.1, 0.3), 'palm': (0, -0.7, 0.7), 'curl': (0.05, 0.1, 0.2, 0.25), 'fan': 0.22}},
           'L': {'wrist': (4.7, 0.45, 1.2), 'pole': (0.1, -1, -0.4), 'lift': (0.1, 0), 'hand': {'way': (0.7, 0.65, 0.2), 'palm': (0.3, -0.3, 0.9), 'curl': (0.05, 0.15, 0.25, 0.3), 'fan': 0.22}}}},
 # lying on her front in the water, up on her elbows, chin on her hands: big, close to us, all of her trailing off behind
 'lies': {'chest': (-0.75, 0.75, 0.06), 'hips': (-1.2, 1.35, 0.05), 'head': (0.02, -0.2, -0.2), 'hair': {'right': 1.0, 'longR': 1.0}, 'strands': 3, 'legs': [(0, 1.3, -0.35), (0.3, 1.35, -0.3), (0.55, 1.75, -0.2), (0.8, 2.4, 0), (1, 3.2, 0)], 'tail': 0.8, 'big': 1.24, 'eye': (0.7, 3.4, 9.6), 'at': (1.75, -0.1, 0), 'wide': 14.0,
  'arms': {'L': {'wrist': (0.8, -0.02, 2.0), 'pole': (0.75, -1.5, 0.5), 'lift': (0.12, 0.15), 'hand': {'way': (-0.9, 0.1, 0.15), 'palm': (0, -1, 0.15), 'curl': (0.12, 0.2, 0.25, 0.3), 'fan': 0.1}},
           'R': {'wrist': (-0.55, -0.12, 2.15), 'pole': (-0.5, -1.7, 0.6), 'lift': (0.12, 0.15), 'hand': {'way': (0.8, -0.5, 0.1), 'palm': (0.3, -0.7, -0.3), 'curl': (0.25, 0.35, 0.4, 0.45), 'fan': 0.2}}}},
 # sitting on nothing, her gown swept aside and up
 'sits': {'chest': (0.22, 0.02, 0.1), 'hips': (0.7, -0.35, 0.12), 'head': (0.05, -0.26, -0.12), 'hair': {}, 'strands': 2, 'legs': [(0, 1.0, 0.9), (0.2, 1.25, 0.75), (0.42, 1.35, 0.1), (0.62, 1.6, -0.2), (0.82, 2.2, -0.2), (1, 3.0, 0)], 'tail': 0.9, 'big': 1.22, 'eye': (0.8, 4.6, 11.5), 'at': (2.35, -1.45, 0), 'wide': 17.8,
  'arms': {'R': {'wrist': (-3.35, -4.3, 1.1), 'pole': (-0.9, -0.1, -0.7), 'hand': {'way': (-0.75, -0.55, 0.4), 'palm': (0, -0.7, -0.7), 'curl': (0.05, 0.1, 0.15, 0.2), 'fan': 0.2}},
           'L': {'wrist': (0.95, -0.35, 1.75), 'pole': (0.9, -1, 0.3), 'lift': (0.06, 0.1), 'hand': {'way': (-0.45, 0.9, -0.1), 'palm': (-0.3, -0.1, -1), 'curl': (0.25, 0.4, 0.55, 0.65), 'fan': 0.08}}}},
}
class Her:
    """She, in Blender. `show` puts her in a pose, at a moment `w` of a round (0 to a whole turn), and gives the picture."""
    def __init__(s, size=(480, 396), samples=8, rows=63, light=None):
        g = s.g = Stage(size, samples); s.rows = rows; s.paints = {}
        # how light a place is: by how it is turned to a lamp up on our left, and to one behind her on the right; nothing casts a shadow
        body = lambda n, low=.13: n.add(n.add(low, n.mul(.87, n.power(n.toward(-.60, .50, .72), 1.5))), n.mul(.5, n.power(n.toward(.95, .25, -.12), 2.)))
        cloth = lambda n, tone: n.add(n.mul(tone, n.add(n.add(.30, n.mul(.70, n.toward(-.50, .30, .80))), n.mul(.45, n.power(n.toward(.95, .25, -.12), 2.)))), n.mul(.30, n.power(n.toward(-.35, .35, .85), 14.)))
        g.material('skin', lambda n: n.glows(n.add(n.mul(n.less(1., n.picture('cloth', 'wide', 0)), n.mul(n.attr('tone'), body(n))), n.mul(n.picture('cloth', 'wide', 0), cloth(n, n.mul(n.picture('cloth', 'wide', 1), .55))))))
        fair = light or (lambda n: n.add(.44, n.add(n.mul(.52, n.power(n.toward(-.62, .30, .72), 1.15)), n.mul(.16, n.toward(.1, .1, 1.)))))
        g.material('head', lambda n: n.glows(n.mul(n.mul(n.picture('face', 'front'), n.attr('tone')), fair(n))))
        g.material('gown', lambda n: n.glows(n.add(n.mul(n.less(1., n.attr('tone', 1)), cloth(n, n.mul(n.attr('tone'), .62))), n.mul(n.attr('tone', 1), n.mul(n.attr('tone'), n.power(n.facing(), 2.2))))))
        g.material('hair', lambda n: n.glows(n.mul(n.attr('tone'), n.add(n.add(n.attr('tone', 1), n.mul(n.less(1., n.attr('tone', 1)), n.power(n.facing(), 3.))), n.mul(.55, n.power(n.toward(.93, .3, .15), 3.))))))
        g.paint('cloth', bodice())
    def paint(s, **how):
        k = tuple(sorted(how.items()))
        if k != s.paints.get('now'): s.g.paint('face', face(**how)); s.paints['now'] = k
    def show(s, P, w=0., mood=SLY, turned=None, before=None, **looks):
        """`before(j)`: the pose she had j moments ago, for her hair to come after her; `turned(points, part, along)`: she spins, and what hangs comes after."""
        g = s.g; big = P.get('big', 1.2); at, to, wide = np.array(P['eye'], float), np.array(P['at'], float), P['wide']; g.camera(at, to, wide); z = unit(at - to); x = unit(np.cross([0, 1, 0], z)); y = np.cross(z, x); room = lambda q: to + x * q[0] + y * q[1] + z * q[2]
        V = f.shape({**f.HER, **mood}); X, J, base = f.pose(V, P); k = smooth(5.7, 6.35, REST[:, 1])[:, None] * (np.abs(REST[:, 0]) < 1.6)[:, None]
        X = X + (X - J['head'][1]) * (big - 1) * k; up = (J['head'][0] @ np.array([0, .8, -.1]) + J['chest'][0] @ np.array([0, .2, 0])) * P.get('neck', .32); X = X + up * k; head = (J['head'][0], J['head'][1] + up, J['head'][2], big) # her head a little larger than life, for it is what one looks at; and a longer neck
        was = None
        if before is not None:
            past = []
            for j in range(5): Q = before(j); _, Jq, _ = f.pose(V, Q, skin=False); u = (Jq['head'][0] @ np.array([0, .8, -.1]) + Jq['chest'][0] @ np.array([0, .2, 0])) * Q.get('neck', .32); past.append((Jq['head'][0], Jq['head'][1] + u, Q.get('big', 1.2)))
            was = lambda root: np.stack([(root - J['head'][2]) @ R_.T * b_ + a_ for R_, a_, b_ in past])
        (gv, gf, gt), spine = gown(J['waist'], J['hips'], P['legs'], w, tail=P.get('tail', 1)); hp, hr, ht, hl = mane(head, J['chest'], w, P['hair'], was=was); look = z
        if turned is not None: n_ = hp.shape[1]; X, gv, hp, spine = turned(X, 0, 0.), turned(gv, 1, soft(-gv[:, 1], 2.5, 11.)), turned(hp.reshape(-1, 3), 2, np.tile(np.linspace(0, 1, n_), len(hp))).reshape(hp.shape), turned(spine, 1, soft(-spine[:, 1], 2.5, 11.))
        hv, hf, hc = locks(hp, hr, ht, hl, look, strands=P.get('strands', 4))
        far = np.linalg.norm(at - to); px = far / wide / ((at - head[1]) @ z - 1.2) * big * g.size[0]; s.row = g.size[1] / s.rows / px; s.paint(row=round(s.row, 3), **looks)
        for name, part_, i, lamp in (('her', BODY, 1, 'skin'), ('head', HEAD, 4, 'head'), ('eyes', EYES, 4, 'head')): d = part_.ids; g.put(name, X[d], part_.F, lamp, i, 1, (), tone=TONE[d], front=FRONT[d], wide=WIDE[d])
        g.put('gown', gv, gf, 'gown', 3, 0, (), tone=gt); g.put('hair', hv, hf, 'hair', 2, 0, (), False, tone=hc)
        d = g.shoot(); d['w'] = w; d['view'] = np.array([*at, *to, wide]); d['tail'] = g.where(spine[::3]); d['face'] = g.where(head[0] @ (np.array([0, 6.95, 1.35]) - head[2]) * big + head[1]); return d
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True); her = Her(size=(560, 462), samples=12)
    for n in sys.argv[2:]: t = time.time(); d = her.show(POSES[n]); np.savez(f'{sys.argv[1]}/{n}.npz', **d); np.save(f'{sys.argv[1]}/{n}.face.npy', d['face']); print(n, 'row', round(her.row, 3), 'took', round(time.time() - t, 2), flush=True)
