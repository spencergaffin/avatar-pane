"""python film.py <ascii/eris>: draws Eris at rest, makes characters of it, and writes the avatar. No model, no pictures: all of her is drawn here.
She takes four poses in turn. Each goes round once in so many pictures and is seen twice; between two of them she spins into smoke and out of it."""
import sys, os, json, time, numpy as np
from multiprocessing import Pool
from ink import cells; from letters import signs, written, clean; from poses import ALL; from spin import change
ROUND, TURN, FPS, STICK, TAU = (86, 84, 80, 72), 40, 30, .014, 2 * np.pi
SMALL = (30, 4.1, 1.1) # where but one drawing can play: so many pictures of the first pose, to and fro about one moment of it
def rest(j): a, i, C, R = j; return cells(ALL[a](TAU * i), C, R)
def spin(j): a, i = j; b = (a + 1) % len(ALL); return cells(change(ALL[a], ALL[b], (i + 1) / (TURN + 1), TAU * i / ROUND[a], TAU * (i - TURN) / ROUND[b], 3 + 7 * a))
def run(job):
    """Characters for these pictures, one after the other, so that nothing flickers between two that are as good."""
    S, C, R, laps, was = job
    for lap in range(laps):
        F = []
        for s in S: was = signs(clean(s, C, R), C, R, was, stick=STICK); F.append(was)
    return F
def act(job): on, to = job; F = run((on, 152, 63, 2, None)); return F, run((to, 152, 63, 1, F[-1]))
def text(F, C):
    """All of a loop's pictures, the first to the full size of its grid, so that it is placed by that."""
    t = [written(k) for k in F]; l = t[0].split('\n'); t[0] = '\n'.join([*l[:-1], l[-1].ljust(C)]); return '\f'.join(t)
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); put = lambda name, t: print(name, len(t), open(f'{out}/{name}', 'w').write(t) and ''); t0 = time.time(); n, mid, by = SMALL
    with Pool(4) as p:
        on = p.map_async(rest, [(a, i / N, 152, 63) for a, N in enumerate(ROUND) for i in range(N)], 6); to = p.map_async(spin, [(a, i) for a in range(len(ALL)) for i in range(TURN)], 4); at = [(mid - by * np.cos(np.pi * i / (n - 1))) / TAU for i in range(n)]
        s96, s48 = p.map(rest, [(0, q, 96, 40) for q in at], 4), rest((0, at[n // 2], 48, 20)); on, to = np.array(on.get()), np.array(to.get()); print('drawn', round(time.time() - t0), 's', flush=True); c = np.r_[0, np.cumsum(ROUND)]
        A = p.map(act, [(on[c[a]:c[a + 1]], to[a * TURN:(a + 1) * TURN]) for a in range(len(ALL))], 1)
    put('idle-152.txt', text([k for a, b in A for k in a + b], 152)); plays, at = [], 0
    for N in ROUND: plays += [[at, at + N], [at, at + N + TURN]]; at += N + TURN
    small = run((s96, 96, 40, 1, None)); small += small[-2:0:-1]; put('idle-96.txt', text(small, 96)); still = text([signs(clean(s48, 48, 20), 48, 20)], 48); put('idle-48.txt', still)
    look = {'color': '#bdf7c8', 'ramp': ".',:;!+*xo#%$@", 'msPerFrame': 1000 / FPS, 'frames': [still], 'stream': {'dir': 'ascii/eris', 'sizes': [['48', 48], ['96', 96]], 'count': len(small)}}
    # (only at rest has she a picture so far: in the others that plays on)
    put('skin.json', json.dumps({'background': '#04110b', 'draw': 152, 'modes': {m: {'label': n, **look, **({'plays': plays} if m == 'idle' else {'as': 'idle'})} for m, n in (('idle', 'Idle'), ('thinking', 'Thinking'), ('talking', 'Writing'), ('tool', 'Running'), ('done', 'Done'))}}, separators=(',', ':')))
