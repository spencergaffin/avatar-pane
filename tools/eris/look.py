"""Her paint and her hair."""
from scene import *
unit = f.unit; TAU = 2 * np.pi
REST = f.shape(f.HER)
def smooth(a, b, x): return soft(x, a, b)
def paints(n=1400):
    y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = 5.9 + (y + .5) / n * 2; a = np.abs(x)
    v = np.full((n, n), .8)
    def line(px, py, wide, dark, edge=.012):
        nonlocal v
        px, py, wide = map(np.array, (px, py, wide)); my = np.interp(a, px, py); w = np.interp(a, px, wide) ; inside = (a > px[0]) & (a < px[-1]); d = np.abs(y - my)
        m = (1 - smooth(0, edge, d - w)) * inside; v = v * (1 - m) + dark * m
    # soft shadow in the hollow of the eye
    v *= 1 - .45 * np.exp(-((a - .29) / .15) ** 2 - ((y - 7.1) / .06) ** 2)
    line([.075, .12, .22, .34, .43, .52], [7.13, 7.155, 7.205, 7.25, 7.235, 7.18], [.014, .036, .038, .032, .022, .004], .01)
    line([.13, .2, .28, .36, .43, .5], [7.03, 7.075, 7.095, 7.08, 7.07, 7.115], [.006, .018, .024, .028, .024, .003], .005) # upper lashes, drawn out to a point
    line([.2, .3, .4, .45], [6.965, 6.955, 6.985, 7.04], [.002, .005, .009, .008], .1)
    # lips
    up = np.interp(a, [0, .045, .12, .2], [6.455, 6.475, 6.44, 6.385]); lo = np.interp(a, [0, .08, .15, .2], [6.255, 6.262, 6.31, 6.38])
    m = smooth(-.008, .008, up - y) * smooth(-.008, .008, y - lo) * (a < .2); v = v * (1 - m) + np.where(y > 6.39, .16, .24) * m
    return v
def eyes(n=1400):
    y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = 5.9 + (y + .5) / n * 2; a = np.abs(x); r = np.hypot(a - .268, y - 7.018)
    v = np.full((n, n), .95); m = 1 - smooth(.062, .07, r); v = v * (1 - m) + .03 * m
    return v
def image(name, v):
    n = v.shape[0]; im = bpy.data.images.new(name, n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; p = np.ones((n * n, 4), np.float32); p[:, :3] = v.reshape(-1, 1); im.pixels.foreach_set(p.ravel()); return im
def painted(im, rough=.45, spec=.3, shine=0, cloth=None):
    def b(n):
        p = painted_(im, rough, spec, shine)(n)
        if cloth:
            l = p.inputs['Base Color'].links[0]; src = l.from_socket; t = n.nodes.new('ShaderNodeTexImage'); t.image = cloth; t.extension = 'EXTEND'; u = n.nodes.new('ShaderNodeAttribute'); u.attribute_name = 'wide'; m = n.nodes.new('ShaderNodeVectorMath'); m.operation = 'MULTIPLY'
            n.links.new(u.outputs['Vector'], t.inputs[0]); n.links.new(src, m.inputs[0]); n.links.new(t.outputs[0], m.inputs[1]); n.links.new(m.outputs[0], p.inputs['Base Color'])
        return p
    return b
def painted_(im, rough=.45, spec=.3, shine=0):
    def b(n):
        p = n.nodes.new('ShaderNodeBsdfPrincipled'); t = n.nodes.new('ShaderNodeTexImage'); t.image = im; t.extension = 'EXTEND'; u = n.nodes.new('ShaderNodeAttribute'); u.attribute_name = 'front'
        c = n.nodes.new('ShaderNodeAttribute'); c.attribute_name = 'tone'; m = n.nodes.new('ShaderNodeVectorMath'); m.operation = 'MULTIPLY'
        n.links.new(u.outputs['Vector'], t.inputs[0]); n.links.new(t.outputs[0], m.inputs[0]); n.links.new(c.outputs['Vector'], m.inputs[1]); n.links.new(m.outputs[0], p.inputs['Base Color'])
        if shine: n.links.new(m.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = shine
        p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = spec; return p
    return b
def dress(n=2048):
    y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 4 - 2; y = (y + .5) / n * 8; a = np.abs(x)
    edge = 5.2 - .5 * np.clip(a / .95, 0, 1) ** 1.3; m = smooth(-.012, .012, edge - y) * (1 - smooth(1.32, 1.42, a + .25 * np.clip(y - 3.9, 0, 1) * 1.1))
    return 1 - m * .84
WIDE = np.stack([(REST[:, 0] + 2) / 4, REST[:, 1] / 8, np.zeros(len(REST))], 1)
FRONT = np.stack([(REST[:, 0] + 1) / 2, (REST[:, 1] - 5.9) / 2, np.zeros(len(REST))], 1)

# ---- hair ----
C0, RAD = np.array([0, 7.2, .3]), np.array([.8, .97, 1.08])
def roots(n, rng):
    ids = np.unique(np.concatenate([q for q, g in zip(f.F, f.G) if g == 'body'])); p = REST[ids]
    keep = SCALP(p) & (np.abs(p[:, 0]) < .8); p = p[keep]
    out = [p[rng.integers(len(p))]] # as far apart as can be
    d = np.linalg.norm(p - out[0], axis=1)
    for _ in range(n - 1): i = np.argmax(d + rng.random(len(p)) * .02); out.append(p[i]); d = np.minimum(d, np.linalg.norm(p - p[i], axis=1))
    return np.array(out)
SCALP = lambda p: (p[:, 1] > 6.7) & (p[:, 1] > 7.72 - 1.35 * np.clip(.95 - p[:, 2], 0, .75))
def hair(head, chest, t=0, T=0, lean=0, wild=0, long=1, locks=110, each=70, seed=3, puff=1, front=9):
    """Locks that leave the parting, fall round her face and float down, each on its own slow wave. With `T`, all of that is the same again every T seconds."""
    rng = np.random.default_rng(seed); R0 = roots(locks, rng); Rh, ah, H0 = head; N = 34; P, K = [], []
    part = .1
    for i, r in enumerate(R0):
        q = (r - C0) / RAD; nrm = unit(q / RAD); side = np.sign(r[0] - part) or 1; back = float(np.clip((.5 - r[2]) / 1.2, 0, 1)); hi = float(np.clip((r[1] - 7.2) / .9, 0, 1))
        ph = rng.random(3) * TAU; L = (7.2 + 2.2 * rng.random() - 1.2 * (1 - back) * hi) * long; ds = L / N
        d = unit(nrm * .8 + np.array([side * .8 * (1 - back * .6), .1, -.35 * back]) + rng.normal(0, .22, 3)); r = r - nrm * .06; p = Rh @ (r - H0) + ah; d = Rh @ d; path = [p.copy()]
        for k in range(1, N):
            s = k / N; go = soft(s, .02, .3)
            if T: w = TAU * t / T; wave = lambda q, a: .6 * np.sin(q + a) + .55 * np.sin(q + 1.3 * a - w)
            sway = (np.array([1.25 * wave(TAU * 1.5 * s, ph[0] * .5 + side), .5 * wave(TAU * .9 * s, ph[1]), .5 * wave(TAU * s, ph[2])]) if T else np.array([1.25 * np.sin(TAU * (1.5 * s - .1 * t) + ph[0] * .5 + side), .5 * np.sin(TAU * (.9 * s - .08 * t) + ph[1]), .5 * np.sin(TAU * (s - .09 * t) + ph[2])])) * (.3 + 1.15 * s) * (.8 + .4 * wild)
            want = np.array([side * (.55 - .5 * go + .75 * s * s) * puff + lean * s, -1 + .55 * wild * s * 2.2, -.35 * back]) + sway * go
            d = unit(d + (unit(want) - d) * (.2 + .1 * go)); p = p + d * ds
            for c, rad, M in ((C0 - H0, RAD * 1.1, Rh),):  # keep out of her head
                z = M.T @ (p - ah) - c; l = np.linalg.norm(z / rad)
                if l < 1: p = ah + M @ (c + z / l)
            z = Rh.T @ (p - ah) + H0; free = .98 - .3 * soft(z[1], 7.3, 7.95) # her face stays free
            if z[2] > .55 and z[1] < 7.95 and side * z[0] < free: z[0] += (side * free - z[0]) * .55; p = Rh @ (z - H0) + ah
            if p[1] < .3: # and lie behind her shoulders, or in front of them
                e = np.array([1.95, 1.5, .85]); c = np.array([0, -1.45, .15]); z = chest[0].T @ (p) - c; l = np.linalg.norm(z / e)
                if l < 1: zz = np.array([z[0], z[1], (1 if i % front == 0 else -1) * e[2] * np.sqrt(max(0, 1 - (z[0]/e[0])**2 - (z[1]/e[1])**2))]); p = p + (chest[0] @ (c + zz) - p) * .5
            if p[1] < 1.6 and i % front: p[2] += (min(p[2], -.6) - p[2]) * .11
            path.append(p.copy())
        path = np.array(path); s = np.linspace(0, 1, N); fat = (.13 + .17 * soft(s, .0, .35)) * (1 - soft(s, .35, 1.05) ** 1.1) * (.7 + .7 * rng.random()) * puff
        tan = np.gradient(path, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]; u = np.cross(tan, [0.2, 0.1, 1]); u /= np.linalg.norm(u, axis=1)[:, None]; w = np.cross(tan, u)
        for _ in range(each):
            a, m = rng.random() * TAU, np.sqrt(rng.random()); a2 = a + 1.4 * s * rng.normal(); wob = .05 * np.sin(TAU * (2 * s + rng.random())) * s
            end = .55 + .45 * rng.random() ** .7; x = np.interp(s * end, s, np.arange(N)); i0 = np.minimum(x.astype(int), N - 2); g = (x - i0)[:, None]
            c = path[i0] * (1 - g) + path[i0 + 1] * g; ff = np.interp(s * end, s, fat) * m + wob
            K.append(i); P.append(c + u[i0] * (np.cos(a2) * ff)[:, None] + w[i0] * (np.sin(a2) * ff * .6)[:, None])
    return np.array(P), np.array(K)
def only(lamp, things):
    k = bpy.data.collections.new('k')
    for o in things: k.objects.link(o)
    lamp.light_linking.receiver_collection = k; lamp.light_linking.blocker_collection = k
def grow(P, thick, m):
    n, k = P.shape[:2]; c = bpy.data.hair_curves.new('hair'); c.add_curves([k] * n); c.attributes['position'].data.foreach_set('vector', (P.reshape(-1, 3) @ AX.T).astype(np.float32).ravel())
    r = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); s = np.linspace(0, 1, k); r.data.foreach_set('value', np.tile(thick * (1 - .92 * s ** 3), n).astype(np.float32))
    o = bpy.data.objects.new('hair', c); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def strand(v, rough=.35, spec=.4):
    def b(n):
        p = n.nodes.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value = (v, v, v, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = spec; return p
    return b
