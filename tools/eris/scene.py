"""What stands in Blender: things, lights, the camera, and the picture taken. Needs Blender's Python (pip install bpy)."""
import bpy, os, sys, time, numpy as np
import figure as f
AX = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float) # room (y up, z to us) -> Blender (z up, y away)
CLEAR = lambda: bpy.ops.wm.read_factory_settings(use_empty=True)
soft = lambda x, a, b: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))

def mat(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); out = n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(build(n).outputs[0], out.inputs[0]); return m
def flat(v, rough=.5, sheen=0):
    def b(n):
        p = n.nodes.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value = (v, v, v, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Specular IOR Level'].default_value = sheen; return p
    return b
def glow(v):
    def b(n):
        p = n.nodes.new('ShaderNodeEmission'); p.inputs[0].default_value = (v, v, v, 1); return p
    return b

def mesh(name, V, faces, material, smooth=2, uv=None, attr=None):
    ids = np.unique(np.concatenate([np.array(q) for q in faces])); back = -np.ones(len(V), int); back[ids] = np.arange(len(ids))
    m = bpy.data.meshes.new(name); m.from_pydata((V[ids] @ AX.T).tolist(), [], [[int(back[i]) for i in q] for q in faces]); m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if attr is not None:
        for k, a in attr.items():
            t = m.attributes.new(k, 'FLOAT_COLOR', 'POINT'); c = np.ones((len(ids), 4), np.float32); c[:, :3] = a[ids]; t.data.foreach_set('color', c.ravel())
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); m.materials.append(material)
    if smooth: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = smooth
    return o

def light(kind, at, to, power, size=1):
    from mathutils import Vector
    l = bpy.data.lights.new('l', kind); l.energy = power
    if kind == 'AREA': l.size = size
    o = bpy.data.objects.new('l', l); a, b = Vector(AX @ np.array(at, float)), Vector(AX @ np.array(to, float)); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); return o

def camera(at, to, wide):
    from mathutils import Vector
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); a, b = Vector(AX @ np.array(at, float)), Vector(AX @ np.array(to, float)); o.location = a; o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler(); c.sensor_width = 36; c.lens = 36 * (a - b).length / wide; bpy.context.collection.objects.link(o); bpy.context.scene.camera = o

def shoot(path, w=560, h=462, samples=24):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 3
    if os.environ.get('ONE'): s.render.threads_mode, s.render.threads = 'FIXED', 1 # several of these at once
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; s.view_settings.view_transform = 'Standard'; s.render.image_settings.color_mode = 'BW';
    s.render.filepath = path; t = time.time(); bpy.ops.render.render(write_still=True); return time.time() - t
