"""Makes the film of Eris at rest out of what idle.py rendered: pose after pose, each a round that is seen twice, and between two of them she turns to smoke as she spins and comes out of it as the next.
python reel.py <folder with the pictures> <film.npz>: how light it is in 3 by 5 places of every character; bake.py makes characters of that."""
import sys, time, numpy as np
from multiprocessing import Pool
from letters import *; import smoke, idle
def light(folder, a, k, i, C=152): d = dict(np.load(f'{folder}/{a}-{k}{i:+04d}.npz')); P, w, looks, yaw = idle.moment(a, k, i); return (*shade(d, C, hands=smoke.hands(d, P, yaw)), d['z'], d['view'], yaw)
def posed(job): folder, a, i, C, R = job; return cells(*light(folder, a, 'on', i, C)[:2], C, R)
def spins(job): folder, a, i = job; return light(folder, a, 'to', i)
def smokes(job): pics, seed = job; return [cells(v.astype(np.float32), h.astype(np.float32)) for v, h in smoke.change([(v, h, z.astype(float), q) for v, h, z, q, y in pics], np.array([p[4] for p in pics]), seed)]
# for where but one drawing can play, and that a small one: she sways to and fro in one of her poses, by so many frames either way of one; each is seen twice
SMALL = ('lies', 42, 16, 42)
if __name__ == '__main__':
    folder, out = sys.argv[1:3]; t = time.time(); film = {}
    with Pool(4) as p:
        for a in idle.ORDER: film[f'{a}-on'] = p.map(posed, [(folder, a, i, 152, 63) for i in range(idle.ROUND)], 9)
        a, mid, by, n = SMALL; at = mid - by * np.cos(np.pi * np.arange(n) / (n - 1)); i0 = int(at.min()); on = range(i0, int(at.max()) + 2)
        for C, R in ((96, 40), (48, 20)): S = np.array(p.map(posed, [(folder, a, i, C, R) for i in on], 3)); i = np.floor(at).astype(int); k = (at - i)[:, None, None]; film[f'small-{C}'] = S[i - i0] * (1 - k) + S[i + 1 - i0] * k
        print('poses', round(time.time() - t, 1), flush=True); pics = [p.map(spins, [(folder, a, i) for i in range(idle.TURN)], 6) for a in idle.ORDER]; print('spins', round(time.time() - t, 1), flush=True)
        for a, F in zip(idle.ORDER, p.map(smokes, [(q, 3 + 11 * k) for k, q in enumerate(pics)], 1)): film[f'{a}-to'] = F
    np.savez(out, **{k: np.array(F, np.float16) for k, F in film.items()}); print(out, round(time.time() - t, 1), 's')
