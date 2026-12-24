"""Eris as a real figure: MakeHuman's free (CC0) human, shaped, given an expression and posed. The data: git clone https://github.com/makehumancommunity/makehuman, and MAKEHUMAN=<it>/makehuman/data. Units as there: 1 = 10 cm, x to the viewer's right, y up, z toward the viewer."""
import json, os, numpy as np
D = os.environ.get('MAKEHUMAN', 'makehuman/makehuman/data')
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) or 1)
def rot(axis, a):
    x, y, z = unit(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c+x*x*C, x*y*C-z*s, x*z*C+y*s], [y*x*C+z*s, c+y*y*C, y*z*C-x*s], [z*x*C-y*s, z*y*C+x*s, c+z*z*C]])
def turn(yaw=0, pitch=0, roll=0): return rot([0, 0, 1], roll) @ rot([0, 1, 0], yaw) @ rot([1, 0, 0], pitch)
def part(R, t):
    a = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if a < 1e-6: return np.eye(3)
    ax = np.array([R[2, 1]-R[1, 2], R[0, 2]-R[2, 0], R[1, 0]-R[0, 1]]); return rot(ax, a * t)
def frame(d, n):
    d = unit(d); n = np.asarray(n, float); n = unit(n - d * (n @ d)); return np.stack([d, n, np.cross(d, n)], 1)

V0, F, G = [], [], []
g = ''
for l in open(f'{D}/3dobjs/base.obj'):
    if l.startswith('v '): V0.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g = l.split()[1]
    elif l.startswith('f '): F.append([int(x.split('/')[0]) - 1 for x in l.split()[1:]]); G.append(g)
V0 = np.array(V0); G = np.array(G)
SK = json.load(open(f'{D}/rigs/default.mhskel')); BONES = SK['bones']; WT = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
ORDER = []
def walk(p):
    for k, b in BONES.items():
        if b['parent'] == p: ORDER.append(k); walk(k)
walk(None)
_arm = lambda b: any(b.startswith(k) for k in ('clavicle', 'shoulder', 'upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))
ORDER = [b for b in ORDER if not _arm(b)] + [b for b in ORDER if _arm(b)]
_t = {}
def target(name):
    if name not in _t:
        a = np.array([[float(x) for x in l.split()] for l in open(f'{D}/targets/{name}.target') if l.strip() and l.strip()[0] != '#']).reshape(-1, 4); _t[name] = (a[:, 0].astype(int), a[:, 1:])
    return _t[name]
def shape(mix):
    V = V0.copy()
    for k, w in mix.items():
        for n in ([k.replace('*', 'l', 1), k.replace('*', 'r', 1)] if '*' in k else [k.replace('%', 'left', 1), k.replace('%', 'right', 1)] if '%' in k else [k]):
            i, d = target(n); V[i] += w * d
    return draped(V)
def draped(V, wide=.34):
    """The bodice of her dress: it lies over her as cloth does, not on her as a skin. How far it stands out in front is what it is round about there."""
    global _cloth
    if _cloth is None:
        q = np.array([q for q, g in zip(F, G) if g == 'body']); body = np.unique(q); p = V[body]
        s = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
        k = np.zeros(len(V)); k[body] = s(p[:, 1], .2, 1.4) * (1 - s(p[:, 1], 4.7, 5.1)) * (1 - s(np.abs(p[:, 0]), .8, 1.45)) * s(p[:, 2], -.1, .4)
        area = np.zeros(len(V)); c = np.linalg.norm(np.cross(V[q[:, 2]] - V[q[:, 0]], V[q[:, 3]] - V[q[:, 1]]), axis=1)
        for i in range(4): np.add.at(area, q[:, i], c)
        near = body[(p[:, 2] > -.3) & (p[:, 1] > -.6) & (p[:, 1] < 5.6) & (np.abs(p[:, 0]) < 1.5)]; to = np.flatnonzero(k > 0)
        w = np.exp(-((V[to, None, :2] - V[None, near, :2]) ** 2).sum(-1) / 2 / wide ** 2) * area[near]; _cloth = to, near, w / w.sum(1)[:, None], k[to]
    to, near, w, k = _cloth; V = V.copy(); V[to, 2] += (w @ V[near, 2] + .05 - V[to, 2]) * k
    return V
_cloth = None

# who she is: narrow face, high cheekbones, slanted eyes a little close together, full lips, long neck and arms
HER = {
  'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-averagemuscle-minweight': .45, 'macrodetails/universal-female-young-averagemuscle-averageweight': .55,
  'macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions': .7,
  'head/head-invertedtriangular': .45, 'head/head-oval': .3, 'head/head-scale-horiz-decr': .35, 'head/head-fat-decr': .4,
  'cheek/*-cheek-bones-incr': .7, 'cheek/*-cheek-volume-decr': .45, 'chin/chin-width-decr': .5, 'chin/chin-triangle': .4,
  'eyes/*-eye-scale-incr': 1.6, 'eyes/*-eye-corner2-up': .8, 'eyes/*-eye-trans-in': .25,
  'eyebrows/eyebrows-angle-up': .5, 'eyebrows/eyebrows-trans-up': .2,
  'mouth/mouth-lowerlip-volume-incr': .6, 'mouth/mouth-upperlip-volume-incr': .6, 'mouth/mouth-upperlip-height-incr': .4, 'mouth/mouth-lowerlip-height-incr': .3, 'mouth/mouth-cupidsbow-incr': .4,
  'nose/nose-scale-horiz-decr': .5, 'nose/nose-point-width-decr': .4, 'nose/nose-width2-decr': .4,
  'breast/nipple-point-decr': 1, 'breast/nipple-size-decr': 1,
  'neck/neck-scale-horiz-decr': .5, 'neck/neck-scale-vert-incr': .3,
}
U = 'expression/units/caucasian/'
MOODS = {
  'calm': {},
  'sly': {U+'mouth-corner-puller': .75, U+'mouth-parling': 1.15, U+'mouth-upward-retraction': .3, U+'eyebrows-%-extern-up': .7, U+'eyebrows-%-down': .75, U+'eye-%-slit': .35},
  'interested': {U+'mouth-corner-puller': .5, U+'eyebrows-%-extern-up': .7, U+'eyebrows-left-up': .7, U+'eye-%-opened-up': .25},
  'annoyed': {U+'eyebrows-%-down': 1.15, U+'eyebrows-%-extern-up': .75, U+'mouth-depression': .65, U+'mouth-compression': .45, U+'nose-compression': .35, U+'eye-%-slit': .4},
  'bored': {U+'eye-%-closure': .38, U+'mouth-depression': .35, U+'mouth-pursing': .25, U+'eyebrows-right-up': .5},
}
_w = {}
def weights():
    if not _w:
        for b, l in WT.items(): l = np.array(l); _w[b] = l[:, 0].astype(int), l[:, 1]
    return _w
def joints(V): return {k: V[v].mean(0) for k, v in SK['joints'].items()}

def pose(V, P, skin=True):
    """V bent into pose P. Every turn is given as seen in the room: chest, head; for each arm the place of the wrist from the base of the neck, which way the elbow points, and the hand."""
    J = joints(V); H = {b: J[BONES[b]['head']] for b in ORDER}; T = {b: J[BONES[b]['tail']] for b in ORDER}
    R, at = {}, {}
    chest, head, hips = turn(*P.get('chest', (0, 0, 0))), turn(*P.get('head', (0, 0, 0))), turn(*P.get('hips', P.get('chest', (0, 0, 0))))
    want = {'root': hips}
    for i, b in enumerate(['spine05', 'spine04', 'spine03', 'spine02', 'spine01']): want[b] = part(chest @ hips.T, (i + 1) / 5) @ hips
    for b, k in (('neck01', .25), ('neck02', .5), ('neck03', .75), ('head', 1)): want[b] = part(head @ chest.T, k) @ chest
    base = J[BONES['neck01']['head']]
    lay = {}
    def put(b):
        p = BONES[b]['parent']; R[b] = want.get(b, R[p] if p else np.eye(3)); at[b] = H[b] if not p else at[p] + R[p] @ (H[b] - H[p])
    for b in ORDER:
        s = b[-1]
        if b.startswith('clavicle'):
            lift = P['arms'][s].get('lift', (0, 0)); q = 1 if s == 'L' else -1
            want[b] = rot([0, 0, 1], q * lift[0]) @ rot([0, 1, 0], -q * lift[1]) @ chest
        if b.startswith('upperarm01'):
            A = P['arms'][s]; put(b); sh = at[b]; root = at['neck01']
            el, wr = f'lowerarm01.{s}', f'wrist.{s}'
            a, c = np.linalg.norm(H[el] - H[b]), np.linalg.norm(H[wr] - H[el]); to = root + np.array(A['wrist']) - sh; d = np.linalg.norm(to); d = min(d, (a + c) * .995); u = unit(to)
            x = (a*a - c*c + d*d) / (2*d); h = np.sqrt(max(a*a - x*x, 0)); pole = np.array(A['pole'], float); pole = unit(pole - u * (pole @ u)); E = sh + u * x + pole * h; W = sh + u * d
            n0, n1 = np.cross(H[el] - H[b], H[wr] - H[el]), np.cross(E - sh, W - E)
            up = frame(E - sh, n1) @ frame(H[el] - H[b], n0).T; lo = frame(W - E, n1) @ frame(H[wr] - H[el], n0).T
            m = [H[f'finger{i}-1.{s}'] for i in (2, 3, 5)]; way0 = m[1] - H[wr]; palm0 = np.cross(m[2] - m[0], way0) * (1 if s == 'L' else -1) # out of the palm
            hd = A['hand']; hr = frame(hd['way'], hd['palm']) @ frame(way0, palm0).T
            want[b] = up
            want[f'upperarm02.{s}'] = up; want[el] = lo
            tw = hr @ lo.T; fw = unit(W - E); q = fw @ np.array([tw[2,1]-tw[1,2], tw[0,2]-tw[2,0], tw[1,0]-tw[0,1]]) / 2; ang = 2 * np.arctan2(q, 1 + (np.trace(tw) - 1) / 2)
            want[f'lowerarm02.{s}'] = rot(fw, ang * .55) @ lo; want[wr] = hr
            across = unit(np.cross(way0, palm0))
            for i in range(1, 6):
                for k in (1, 2, 3):
                    f = f'finger{i}-{k}.{s}'
                    if i == 1:
                        c = hd.get('thumb', (.1, .2, .2))[k - 1]; ax = unit(np.cross(T[f] - H[f], unit(palm0) * .6 + unit(m[2] - m[0]) * .8))
                        lay[f] = rot(ax, c)
                    else:
                        cu = hd.get('curl', (.2,) * 4)[i - 2]; ax = unit(np.cross(unit(T[f] - H[f]), unit(palm0))); r = rot(ax, cu * (1, 1.15, .75)[k - 1])
                        if k == 1: r = rot(unit(palm0), -hd.get('fan', .1) * (i - 3.4) * (-1 if s == 'L' else 1)) @ r
                        lay[f] = r
        put(b)
        if b in lay: R[b] = R[BONES[b]['parent']] @ lay[b]
        if b.startswith('eye.') and 'gaze' in P: R[b] = R[BONES[b]['parent']] @ rot([0, 1, 0], P['gaze'][0]) @ rot([1, 0, 0], -P['gaze'][1])
    if skin:
        out = np.zeros_like(V); W = np.zeros(len(V))
        for b, (i, w) in weights().items(): out[i] += w[:, None] * ((V[i] - H[b]) @ R[b].T + at[b]); W[i] += w
        miss = W < 1e-6; out[~miss] /= W[~miss][:, None]; out[miss] = V[miss]
    # stands on the base of the neck
    o = at['neck01']; return out - o if skin else None, {k: (R[b], at[b] - o, H[b]) for k, b in (('head', 'head'), ('chest', 'spine01'), ('waist', 'spine03'), ('hips', 'root'))}, base
