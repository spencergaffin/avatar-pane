"""Eris in still poses: python tools/eris/eris.py <folder> <pose>... renders p-<pose>.png there; tools/bake-eris.mjs makes characters of them."""
import sys; from look import *
down = lambda q: {'wrist': (q * 2.3, -4.6, .3), 'pole': (q, 0, -.6), 'hand': {'way': (q * .1, -1, .2), 'palm': (-q, 0, 0), 'curl': (.15, .25, .3, .35)}}
POSES = {
 # large
 'leans': {'mood': 'sly', 'chest': (0, .36, 0), 'hips': (0, .5, 0), 'head': (.18, .1, -.26), 'gaze': (-.1, .02), 'hair': {}, 'view': (0, 1.12, 5.2),
  'arms': {'L': {'wrist': (.72, .1, 2.0), 'pole': (1, -1.3, .1), 'lift': (.12, .15), 'hand': {'way': (-.9, .1, .15), 'palm': (0, -1, .15), 'curl': (.12, .2, .25, .3), 'fan': .1}},
           'R': {'wrist': (-.85, -.05, 2.25), 'pole': (-1, -1.3, .1), 'lift': (.12, .15), 'hand': {'way': (.8, -.5, .1), 'palm': (.3, -.7, -.3), 'curl': (.25, .35, .4, .45), 'fan': .2}}}},
 'tilts': {'mood': 'interested', 'chest': (.3, .1, .05), 'hips': (.3, .05, 0), 'head': (.38, .02, .2), 'gaze': (-.25, 0), 'hair': {'lean': -.25}, 'view': (.35, 1.0, 5.4),
  'arms': {'R': down(-1), 'L': {'wrist': (1.55, .0, 2.0), 'pole': (.9, -1, -.1), 'lift': (.05, .1), 'hand': {'way': (.35, .95, .15), 'palm': (-.7, .1, .75), 'curl': (.05, .2, .35, .5), 'fan': .16}}}},
 'glares': {'mood': 'annoyed', 'chest': (0, .12, 0), 'head': (.05, .2, .05), 'gaze': (0, .12), 'hair': {'wild': .8, 'puff': 1.25}, 'view': (0, 1.05, 5.0), 'arms': {'R': down(-1), 'L': down(1)}},
 'taps': {'mood': 'bored', 'chest': (-.2, .3, -.08), 'hips': (-.2, .4, 0), 'head': (-.3, .06, -.2), 'gaze': (.35, -.02), 'hair': {'lean': .15}, 'view': (-.35, .55, 6),
  'arms': {'L': {'wrist': (.34, -.12, 1.9), 'pole': (1, -1.3, .1), 'lift': (.12, .1), 'hand': {'way': (-.62, .72, 0), 'palm': (-.5, -.35, -.8), 'curl': (.75, .9, 1, 1.1), 'fan': .05, 'thumb': (.1, .2, .2)}},
           'R': {'wrist': (-2.0, -.95, 1.7), 'pole': (-1, -.6, -.3), 'lift': (0, .1), 'hand': {'way': (.72, -.02, .6), 'palm': (0, -1, .1), 'curl': (.1, .5, .6, .7), 'fan': .16}}}},
 # small
 'stands': {'mood': 'sly', 'chest': (.12, 0, -.05), 'hips': (.2, 0, .1), 'head': (.15, 0, .12), 'gaze': (0, 0), 'hair': {'long': 1.1}, 'view': (0, -3.4, 18), 'small': 1,
  'arms': {'R': down(-1), 'L': {'wrist': (1.5, -4.05, .5), 'pole': (1, .1, -.5), 'hand': {'way': (-.75, -.5, .25), 'palm': (-.35, .1, -1), 'curl': (.1, .15, .2, .25), 'fan': .1}}}},
 'floats': {'mood': 'interested', 'chest': (-.3, -.05, -.12), 'hips': (-.35, .1, -.05), 'head': (-.35, -.05, .1), 'gaze': (.2, 0), 'hair': {'lean': -.35, 'long': 1.15}, 'view': (.2, -3.4, 18), 'small': 1,
  'arms': {'R': {'wrist': (-3.4, -3.0, 1.2), 'pole': (-.5, -1, -.3), 'hand': {'way': (-.85, -.35, .3), 'palm': (0, -1, .2), 'curl': (.05, .1, .2, .25), 'fan': .14}},
           'L': {'wrist': (3.5, -.2, .8), 'pole': (.2, -1, -.3), 'lift': (.1, 0), 'hand': {'way': (.75, .6, .2), 'palm': (.4, -.7, .4), 'curl': (.05, .15, .25, .3), 'fan': .16}}}},
}
def show(P, path, t=2., size=(480, 396), samples=8):
    CLEAR(); V = f.shape({**f.HER, **f.MOODS[P['mood']]}); X, at, base = f.pose(V, P); small = P.get('small')
    tone = np.ones((len(V), 3)); face = REST[:, 1] >= 5.7
    if not small: tone[~face] = .62
    tone[SCALP(REST)] = .02; A = {'tone': tone, 'front': FRONT, 'wide': WIDE}; sel = lambda g: [q for q, G in zip(f.F, f.G) if g in G]
    skinny = mat('skin', painted(image('paint', paints()), cloth=image('dress', dress()))); her = [mesh('her', X, sel('body'), skinny, 2 if not small else 1, attr=A)]
    ei = mat('eyes', painted(image('eyes', eyes()), .08, .5, .4))
    for g in ('helper-l-eye', 'helper-r-eye'): her.append(mesh(g, X, sel(g), ei, 2, attr=A))
    her.append(mesh('teeth', X, sel('teeth'), mat('t', glow(.8)), 1))
    if small: her.append(mesh('skirt', X, sel('helper-skirt'), mat('s', flat(.3, .4, .3)), 1))
    h, k = hair(at['head'], at['chest'], t, locks=95, each=50, **P['hair']); w = .009 if not small else .02
    locks = [grow(h[k % 3 == q], w, mat('hair', strand((.08, .2, .42)[q], .3, .5))) for q in range(3)]
    only(light('AREA', (-1.2, 1.8, 8.5), (0, 1.2, 1), 400 if not small else 330, 2), her); only(light('AREA', (3, -1, 7), (0, .8, 1), 60, 3), her); only(light('AREA', (-6, 3, 3), (0, -1, 0), 110, 1.5), her)
    if small: only(light('SUN', (-3, 3, 6), (0, 0, 0), 2.0), her[:1] + her[-1:])
    only(light('SUN', (-4, 5, 5), (0, 1, 0), 5), locks); only(light('SUN', (5, 3, 4), (0, 0, 0), 2), locks); only(light('SUN', (0, 5, -4), (0, 1, 0), 3), locks)
    x, y, wide = P['view']; far = 16 if not small else 40; camera((x, y, far), (x, y, 0), wide); return shoot(path, *size, samples)
if __name__ == '__main__':
    for n in sys.argv[2:]: print(n, round(show(POSES[n], f'{sys.argv[1]}/p-{n}.png'), 1))
