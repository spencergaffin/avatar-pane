"""What stands in Blender, kept from one picture to the next: only what moved is given anew, so a picture takes about a second. Needs Blender's Python (pip install bpy openexr)."""
import bpy, os, time, numpy as np, OpenEXR
AX = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float) # room (y up, z to us) -> Blender (z up, y away)
soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) or 1)
class Stage:
    def __init__(s, size=(480, 396), samples=8):
        bpy.ops.wm.read_factory_settings(use_empty=True); s.size = size; s.mesh, s.lamp, s.mats, s.tex, s.last = {}, {}, {}, {}, {}
        sc = s.scene = bpy.context.scene; v = sc.view_layers[0]; v.use_pass_z = v.use_pass_object_index = True; r = sc.render; i = r.image_settings; i.media_type = 'MULTI_LAYER_IMAGE'; i.file_format = 'OPEN_EXR_MULTILAYER'; i.color_depth = '16'; i.exr_codec = 'NONE'
        r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = samples; c.use_denoising = False; c.use_adaptive_sampling = False; c.max_bounces = 0; r.use_persistent_data = True; r.resolution_x, r.resolution_y = size; r.resolution_percentage = 100; r.film_transparent = True
        if os.environ.get('ONE', '1') == '1': r.threads_mode, r.threads = 'FIXED', 1 # (several of these run side by side)
        cam = bpy.data.cameras.new('c'); s.cam = bpy.data.objects.new('c', cam); cam.sensor_width = 36; bpy.context.collection.objects.link(s.cam); sc.camera = s.cam
    # ---- materials: how light a thing is comes from its `tone`, and from pictures laid on it ----
    def material(s, name, build):
        m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(build(Nodes(s, t)), out.inputs[0]); s.mats[name] = m; return m
    def paint(s, name, v):
        """The picture that the materials know as `name`: v[y, x], from the bottom up."""
        n = v.shape[0]; im = bpy.data.images.new(name, n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; p = np.ones((n * n, 4), np.float32); p[:, :3] = v.reshape(n * n, -1); im.pixels.foreach_set(p.ravel()); old = None
        for t in s.tex.get(name, ()): old = t.image; t.image = im
        if old: bpy.data.images.remove(old)
        return im
    # ---- things ----
    def put(s, name, V, F, material, index, sub=1, lit=(), shadow=True, **attr):
        """A thing by its points and its faces (four corners each); given again, only its points move."""
        V = np.asarray(V, float)
        if name not in s.mesh:
            F = np.asarray(F); m = bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co', (V @ AX.T).astype(np.float32).ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); m.update(calc_edges=True); m.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
            o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); m.materials.append(s.mats[material]); o.pass_index = index; s.mesh[name] = (o, m)
            if sub: q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
            if not shadow: o.visible_diffuse = o.visible_glossy = o.visible_shadow = False
            for k in lit: s.lamp[k][1].objects.link(o)
            for k in attr: m.attributes.new(k, 'FLOAT_COLOR', 'POINT')
        else: o, m = s.mesh[name]; m.vertices.foreach_set('co', (V @ AX.T).astype(np.float32).ravel())
        for k, a in attr.items():
            c = np.ones((len(V), 4), np.float32); a = np.asarray(a, np.float32); c[:, :3] = a if a.ndim == 2 else a[:, None]; m.attributes[k].data.foreach_set('color', c.ravel())
        m.update(); m.update_tag()
    def light(s, name, at, to, power, size=1, kind='AREA'):
        """A lamp that lights only the things put down as `lit` by it, and whose light only those stand in."""
        from mathutils import Vector
        if name not in s.lamp:
            l = bpy.data.lights.new(name, kind); o = bpy.data.objects.new(name, l); bpy.context.collection.objects.link(o); k = bpy.data.collections.new(name); o.light_linking.receiver_collection = k; o.light_linking.blocker_collection = k; s.lamp[name] = (o, k)
        o = s.lamp[name][0]; o.data.energy = power
        if kind == 'AREA': o.data.size = size
        a, b = Vector(AX @ np.array(at, float)), Vector(AX @ np.array(to, float)); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler()
    def camera(s, at, to, wide):
        from mathutils import Vector
        a, b = Vector(AX @ np.array(at, float)), Vector(AX @ np.array(to, float)); s.cam.location = a; s.cam.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); s.cam.data.lens = 36 * (a - b).length / wide; s.view = (np.array(at, float), np.array(to, float), wide)
    def where(s, p):
        """Where in the picture a place is: 0..1 across and down."""
        at, to, wide = s.view; z = unit(at - to); x = unit(np.cross([0, 1, 0], z)); y = np.cross(z, x); m = np.asarray(p, float) - at; far = np.linalg.norm(at - to); d = -(m @ z); return np.stack([(m @ x) / d * far / wide + .5, .5 - (m @ y) / d * far / wide * s.size[0] / s.size[1]], -1)
    def shoot(s):
        p = f'/dev/shm/eris-{os.getpid()}.exr'; s.scene.render.filepath = p; bpy.ops.render.render(write_still=True); ch = {}
        for q in OpenEXR.File(p, separate_channels=True).parts: ch.update({k.split('.', 1)[1]: c.pixels.astype(np.float32) for k, c in q.channels.items()})
        os.remove(p); return dict(lum=ch['Combined.R'], a=ch['Combined.A'], z=ch['Depth.Z'], what=ch['Object Index.X'])
class Nodes:
    """Shaders, written as sums."""
    def __init__(s, stage, tree): s.s, s.n, s.l = stage, tree.nodes, tree.links
    def new(s, kind): return s.n.new('ShaderNode' + kind)
    def two(s, op, a, b=0.):
        m = s.new('Math'); m.operation = op
        for i, q in enumerate((a, b)):
            if hasattr(q, 'node'): s.l.new(q, m.inputs[i])
            else: m.inputs[i].default_value = q
        return m.outputs[0]
    def add(s, a, b): return s.two('ADD', a, b)
    def mul(s, a, b): return s.two('MULTIPLY', a, b)
    def less(s, a, b): return s.two('SUBTRACT', a, b)
    def attr(s, name, k=0):
        a = s.new('Attribute'); a.attribute_name = name; q = s.new('SeparateXYZ'); s.l.new(a.outputs['Vector'], q.inputs[0]); return q.outputs[k]
    def picture(s, name, at, k=0):
        t = s.new('TexImage'); t.extension = 'EXTEND'; a = s.new('Attribute'); a.attribute_name = at; s.l.new(a.outputs['Vector'], t.inputs[0]); s.s.tex.setdefault(name, []).append(t); q = s.new('SeparateColor'); s.l.new(t.outputs[0], q.inputs[0]); return q.outputs[k]
    def seen(s):
        """Which way a place looks, as we see it: toward our right, up, and toward us."""
        if not hasattr(s, '_seen'):
            g = s.new('NewGeometry'); t = s.new('VectorTransform'); t.vector_type = 'NORMAL'; t.convert_from = 'WORLD'; t.convert_to = 'CAMERA'; s.l.new(g.outputs['Normal'], t.inputs[0]); q = s.new('SeparateXYZ'); s.l.new(t.outputs[0], q.inputs[0]); s._seen = q.outputs[0], q.outputs[1], s.mul(q.outputs[2], -1.)
        return s._seen
    def toward(s, x, y, z):
        """How far a place is turned toward a lamp that stands there, as we see it (0..1)."""
        l = (x * x + y * y + z * z) ** .5; a, b, c = s.seen(); return s.two('MAXIMUM', s.add(s.add(s.mul(a, x / l), s.mul(b, y / l)), s.mul(c, z / l)), 0.)
    def power(s, a, k): return s.two('POWER', a, k)
    def facing(s): w = s.new('LayerWeight'); w.inputs[0].default_value = .5; return s.less(1., w.outputs['Facing'])
    def lit(s, v, rough=.5, spec=.25):
        p = s.new('BsdfPrincipled'); s.l.new(v, p.inputs['Base Color']); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = spec; return p.outputs[0]
    def glows(s, v): e = s.new('Emission'); s.l.new(v, e.inputs[1]); return e.outputs[0]
