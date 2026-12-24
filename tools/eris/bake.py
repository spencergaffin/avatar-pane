"""python bake.py <film.npz> <ascii/eris>: writes the avatar: the film that reel.py made in characters, 152 by 63 of them, and what the mod has to know of it."""
import sys, os, json, numpy as np
from multiprocessing import Pool
from letters import signs, written, clean; import idle
STICK = .014
def run(job):
    """Characters for these frames, one after the other, so that nothing flickers between two that are as good. `round_`: they go round, or to and fro."""
    S, C, R, laps, was = job
    for lap in range(laps):
        F = []
        for s in S: was = signs(clean(s, C, R), C, R, was, stick=STICK); F.append(was)
    return F
def act(job): on, to = job; F = run((on, 152, 63, 2, None)); return F, run((to, 152, 63, 1, F[-1]))
def text(F, C):
    """All of a loop's frames, the first to the full size of its grid, so that it is placed by that."""
    t = [written(k) for k in F]; l = t[0].split('\n'); t[0] = '\n'.join([*l[:-1], l[-1].ljust(C)]); return '\f'.join(t)
if __name__ == '__main__':
    film, out = dict(np.load(sys.argv[1])), sys.argv[2]; os.makedirs(out, exist_ok=True); put = lambda name, t: print(name, len(t), open(f'{out}/{name}', 'w').write(t) and '')
    with Pool(4) as p: A = p.map(act, [(film[f'{a}-on'], film[f'{a}-to']) for a in idle.ORDER], 1)
    put('idle-152.txt', text([k for on, to in A for k in on + to], 152))
    # each picture is in it once; every pose is seen twice before she goes on to the next
    one = idle.ROUND + idle.TURN; plays = [q for i in range(len(A)) for q in ([i * one, i * one + idle.ROUND], [i * one, (i + 1) * one])]
    small = run((film['small-96'], 96, 40, 1, None)); small += small[-2:0:-1]; put('idle-96.txt', text(small, 96)); still = text([signs(clean(film['small-48'][21], 48, 20), 48, 20)], 48); put('idle-48.txt', still)
    look = {'color': '#bdf7c8', 'ramp': ".',:;!+*xo#%$@", 'msPerFrame': 1000 / idle.FPS, 'frames': [still], 'stream': {'dir': 'ascii/eris', 'sizes': [['48', 48], ['96', 96]], 'count': len(small)}}
    # (only at rest has she a picture so far: in the others that plays on)
    put('skin.json', json.dumps({'background': '#04110b', 'draw': 152, 'modes': {m: {'label': n, **look, **({'plays': plays} if m == 'idle' else {'as': 'idle'})} for m, n in (('idle', 'Idle'), ('thinking', 'Thinking'), ('talking', 'Writing'), ('tool', 'Running'), ('done', 'Done'))}}, separators=(',', ':')))
