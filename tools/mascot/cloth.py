"""Hangs the jersey on the body: python cloth.py <out.npz>. It falls for a moment, as cloth does, and keeps its folds."""
import sys
import time

import bpy
import numpy as np

import mascot
from shape import UNIT, block, kit, world

M = UNIT * 0.001


def mesh(name, v, f):
    me = bpy.data.meshes.new(name)
    me.from_pydata((world(v) * 0.001).tolist(), [], np.asarray(f).tolist())
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return kit.out(o)


def hang(frames=50):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    v, f = block(mascot.BODY, mascot.ROUND, mascot.FULL, (14, 16, 8), 7, mascot.NARROWS)
    body = mesh("body", v + mascot.MIDDLE, f)
    c = body.modifiers.new("collision", "COLLISION")
    body.collision.thickness_outer = 0.010 * M
    body.collision.cloth_friction = 12
    v, f, uv, held = mascot.jersey_cut()
    ob = mesh("jersey", v, f)
    # what is held is drawn in to the body as it falls: that gathers the rest into folds
    q = v.copy()
    pull = held[:, None] * 0.0
    ob.shape_key_add(name="Basis")
    k = ob.shape_key_add(name="in")
    mid = mascot.MIDDLE
    top = held > 0
    line = q[top]
    d = line - (0, line[:, 1].mean(), 0)
    # (0.015 nearer, along the way out of it)
    n = np.stack([np.sign(line[:, 0]) * np.maximum(np.abs(line[:, 0]) - (mascot.BODY[0] / 2 - mascot.ROUND), 0), 0 * line[:, 0], np.sign(line[:, 2]) * np.maximum(np.abs(line[:, 2]) - (mascot.BODY[2] / 2 - mascot.ROUND), 0)], 1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    q[top] = line - n * 0.012
    # and the straps over the arms are held too, more loosely
    co = (world(q) * 0.001)
    k.data.foreach_set("co", co.ravel())
    k.value = 0
    k.keyframe_insert("value", frame=1)
    k.value = 1
    k.keyframe_insert("value", frame=15)
    g = ob.vertex_groups.new(name="held")
    for i, w in enumerate(held):
        if w > 0:
            g.add([i], float(w), "REPLACE")
    m = ob.modifiers.new("cloth", "CLOTH")
    t = m.settings
    t.quality = 7
    t.mass = 0.18
    t.tension_stiffness = t.compression_stiffness = 14
    t.shear_stiffness = 4
    t.bending_stiffness = 0.12
    t.air_damping = 2.2
    t.vertex_group_mass = "held"
    m.collision_settings.collision_quality = 3
    m.collision_settings.distance_min = 0.012 * M
    m.collision_settings.use_self_collision = True
    m.collision_settings.self_distance_min = 0.008 * M
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for i in range(1, frames + 1):
        s.frame_set(i)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    w = np.empty(len(e.data.vertices) * 3)
    e.data.vertices.foreach_get("co", w)
    w = w.reshape(-1, 3) / M
    return np.stack([w[:, 0], w[:, 2], -w[:, 1]], 1), f, uv


if __name__ == "__main__":
    t = time.time()
    v, f, uv = hang()
    np.savez(sys.argv[1], v=v, f=f, uv=uv)
    print("jersey: %d points, from %.3f to %.3f high, %.0f s" % (len(v), v[:, 1].min(), v[:, 1].max(), time.time() - t))
