"""From light to characters: how light it is in 3 by 5 places of each one, and which character comes nearest to that."""
import numpy as np, json, os
from scipy import ndimage as nd
from PIL import Image
soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
SIGNS = {" ": [0]*15, ".": [0,0,0,0,0,0,0,0,0,0,39,0,0,0,0], "'": [0,9,0,0,43,0,0,2,0,0,0,0,0,0,0], ",": [0,0,0,0,0,0,0,0,0,2,42,0,5,15,0], ":": [0,0,0,0,25,0,0,13,0,0,38,0,0,0,0], ";": [0,0,0,0,25,0,0,13,0,0,43,0,1,19,0], "\"": [5,9,5,23,40,23,1,1,1,0,0,0,0,0,0], "^": [0,8,0,15,47,15,16,2,16,0,0,0,0,0,0], "!": [0,7,0,0,47,0,0,39,0,0,26,0,0,0,0], "+": [0,0,0,0,22,0,23,59,23,0,19,0,0,0,0], "*": [0,4,0,11,50,11,13,34,13,4,2,4,0,0,0], "x": [0,0,0,20,3,20,7,71,7,30,21,30,0,0,0], "o": [0,0,0,12,33,12,47,0,47,31,33,30,0,0,0], "#": [0,4,4,17,45,44,43,48,37,27,26,1,0,0,0], "%": [5,1,3,46,40,19,23,52,32,18,28,39,0,0,0], "$": [1,17,1,36,47,23,15,53,30,27,51,33,0,8,0], "@": [1,12,2,36,30,45,45,37,47,43,30,30,10,28,10]}
RAMP = " .,:;!*xo#$@"
def rim(shape, x, y, top=None):
    """Nothing is cut off at the edges of the box: it fades there, over so many places."""
    H, W = shape; i, j = np.arange(W), np.arange(H); return np.outer(soft(j, -1, y if top is None else top) * soft(H - 1 - j, -1, y), soft(i, -1, x) * soft(W - 1 - i, -1, x))
def clean(s, C=152, R=63, lo=.035, hi=.095):
    """What is faint, and by itself, goes, softly: it was but specks, that took as much room as all else in their line."""
    s = s.astype(np.float32); q = s.reshape(R, 5, C, 3).mean((1, 3)); k = soft(nd.gaussian_filter(q, (1.6, 3.2)), lo, hi); return (s * np.repeat(np.repeat(k, 5, 0), 3, 1)).astype(np.float32)
G = np.array([SIGNS[c] for c in SIGNS], float) / 100; CH = np.array(list(SIGNS)); INK = G.mean(1); FULL = INK.max(); FLAT = np.array([c in RAMP for c in SIGNS])
written = lambda k: '\n'.join(''.join(CH[r]).rstrip() for r in k)
def signs(s, C=152, R=63, was=None, blank=.07, edge=1.0, lift=.35, stick=.008):
    """Which sign stands in each place. `was`: those of the frame before; one stays unless another is plainly better, so that nothing flickers between two that are as good."""
    q = s.reshape(R, 5, C, 3).transpose(0, 2, 1, 3).reshape(R, C, 15); v = q.mean(2); mask = v > .012; w = nd.uniform_filter(np.where(mask, v, 0), 3, mode='constant') / np.maximum(nd.uniform_filter(mask.astype(float), 3, mode='constant'), .1)
    g = np.clip(v + lift * (v - w), 0, 1.02); x = q - v[..., None]; rough = np.sqrt((x ** 2).mean(2)); e = soft(rough, .07, .17)[..., None]
    off = G - INK[:, None]; d = 60 * (INK[None, None] - g[..., None] * FULL) ** 2 - edge * .024 * e * np.einsum('rci,ki->rck', x, off) + np.where(FLAT, 0, .012) * (1 - e); d[..., 0] = np.where(v < blank if was is None else v < np.where(was > 0, .85, 1.12) * blank, -1, 9)
    if was is not None: d -= stick * (np.arange(len(CH)) == was[..., None])
    return d.argmin(2)
