"""Smoke, on the picture: her dress goes up in it, and it rolls up round her feet like scrolls."""
import numpy as np
soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(x, y, z, seed=0):
    X, Y, Z = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64), int(np.floor(z)); f = lambda t: t * t * (3 - 2 * t); u, v, w = f(x - X), f(y - Y), f(z - Z)
    def h(i, j, k): n = ((X + i) * 374761393 ^ (Y + j) * 668265263 ^ (Z + k + seed) * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535
    l = lambda j, k: h(0, j, k) * (1 - u) + h(1, j, k) * u; p = lambda k: l(0, k) * (1 - v) + l(1, k) * v
    return p(0) * (1 - w) + p(1) * w
cloud = lambda x, y, z: .55 * noise(x, y, z) + .3 * noise(2.1 * x + 7, 2.1 * y, 2.1 * z) + .15 * noise(4.3 * x, 4.3 * y + 3, 4.3 * z)
PUFFS = [(-.33, .86, .12, .5), (.33, .85, .12, .5), (-.21, .92, .16, .75), (.2, .91, .165, .75), (-.08, .97, .15, .9), (.09, .99, .16, .9)]
ASIDE = [(-.3, .83, .1, .4), (.26, .9, .13, .6), (-.17, .9, .15, .7), (.36, .82, .08, .35), (.06, .95, .15, .85), (-.36, .95, .12, .5), (-.06, .98, .13, .8)]
PUFFS = [(-.3, .9, .1, .4), (.31, .87, .09, .35), (-.19, .93, .14, .65), (.2, .94, .15, .65), (-.05, .96, .14, .85), (.07, .99, .14, .8), (-.4, .97, .09, .4)]
def hem(a, t, puffs=PUFFS, over=0):
    h, w = a.shape; y, x = np.mgrid[0:h, 0:w]; x = (x + .5) / w - .5 - over; y = (y + .5) / h; r = 1.212
    gone = soft(y, .7, 1.0); c = cloud(16 * x + 3, 9 * y + .5 * t, .3 * t); a = a * (1 - gone * soft(.25 + .6 * gone - c, -.12, .12)) * (1 - .5 * gone)
    for px, py, R, much in puffs:
        way = -1 if px < 0 else 1; u, v = (x - px) / R * way, (y - py) / (R * .85 * r); d = np.hypot(u, v); rough = cloud(2.4 * u + 40 * px, 2.4 * v + 40 * py, .35 * t); turn = (d * 2.1 + .9 * (rough - .5) - np.arctan2(v, u) / 2 / np.pi - .1 * t) % 1
        roll = soft(turn, 0, .55) * (1 - soft(turn, .72, .95)); g = much * soft(1 - d + .6 * (rough - .5), .02, .4) * (.1 + .75 * roll) * soft(rough, .22, .5) * (d < 1); a = np.maximum(a, g * .75)
    return a
