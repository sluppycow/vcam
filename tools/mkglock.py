# Build assets/models/glock_service.glb from the CC0 OpenGameArt "High Poly Glock 18 (No Textures)" by locarem.
# usage: python3 tools/mkglock.py /path/Glock_HighPoly.obj assets/models/glock_service.glb
# Visible mesh: the source decimated to ~8.5k tris (it is an open triangle soup, 2.5k loose pieces, which shades fine).
# glock_hit: a closed copy (voxel remesh at 0.6 mm, Taubin smoothed, ~4k tris) that is never drawn (material.visible=false in
# weapons.js) and is the only mesh the hand-sinking tools test against, because inside/outside tests need a closed surface.
import sys, numpy as np, trimesh
src, dst = sys.argv[1], sys.argv[2]
S, W, PITCH, TRIS, HIT = 0.0228, 1.45, 0.0006, 8500, 4000
m = trimesh.load(src, force='mesh')
v = m.vertices
# model axes: x = length (+ rear), z = down, y = width (centre -0.23). Gun frame: -Z muzzle, +Y up, +X right.
g = np.stack([-(v[:, 1] + 0.23) * S * W, -v[:, 2] * S, v[:, 0] * S], 1)
m = trimesh.Trimesh(g, m.faces, process=True)
vis = m.simplify_quadric_decimation(face_count=TRIS)
vox = m.voxelized(PITCH).fill()
mc = vox.marching_cubes
if mc.extents.max() > 1.0:  # index space -> metres
    mc.apply_transform(vox.transform)
trimesh.smoothing.filter_taubin(mc, lamb=0.5, nu=-0.53, iterations=25)  # remove the voxel stair-steps before decimating
mc = mc.simplify_quadric_decimation(face_count=HIT)
mc.merge_vertices()
parts = [q for q in mc.split(only_watertight=False) if len(q.faces) >= 60]  # drop loose crumbs left by decimation
mc = trimesh.util.concatenate(parts); mc.merge_vertices(); trimesh.repair.fill_holes(mc)
trimesh.repair.fix_normals(mc)
print('hit closed', mc.is_watertight, 'tris', len(mc.faces), 'bounds', mc.bounds.round(4).tolist(), 'vis tris', len(vis.faces), vis.bounds.round(4).tolist())
c = vis.triangles_center[:, 1]
slide = vis.submesh([np.where(c > 1.67 * S)[0]], append=True)
frame = vis.submesh([np.where(c <= 1.67 * S)[0]], append=True)
M = trimesh.visual.material.PBRMaterial
ms = M(name='glock_slide', baseColorFactor=[40, 41, 44, 255], metallicFactor=0.55, roughnessFactor=0.45)
mf = M(name='glock_frame', baseColorFactor=[30, 31, 33, 255], metallicFactor=0.0, roughnessFactor=0.75)
# magazine: hidden inside the grip at rest (only the floorplate shows), drops out on reload
ang = np.radians(22); ax = np.array([0, np.cos(ang), -np.sin(ang)])
def box(ext, centre):
    b = trimesh.creation.box(extents=ext); b.apply_transform(trimesh.transformations.rotation_matrix(-ang, [1, 0, 0])); b.apply_translation(centre); return b
bot = np.array([0, -0.058, 0.080])
plate = trimesh.creation.box(extents=[0.024, 0.005, 0.040]); plate.apply_translation([0, -0.0615, 0.0795])  # flush with the frame's flat bottom
mag = trimesh.util.concatenate([box([0.021, 0.095, 0.026], bot + ax * 0.0475), plate])
sc = trimesh.Scene()
for name, mesh, mat in [('glock_slide', slide, ms), ('glock_frame', frame, mf), ('pistol_magazine', mag, mf), ('glock_hit', mc, mf)]:
    mesh = mesh.smooth_shaded if name in ('glock_slide', 'glock_frame') else mesh
    mesh.visual = trimesh.visual.TextureVisuals(material=mat)
    sc.add_geometry(mesh, node_name=name, geom_name=name)
sc.export(dst, include_normals=True)
import os; print('wrote', dst, os.path.getsize(dst), 'bytes')
