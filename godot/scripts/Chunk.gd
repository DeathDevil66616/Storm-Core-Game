class_name Chunk
extends StaticBody3D

const CHUNK_SIZE_X: int = 16
const CHUNK_SIZE_Z: int = 16
const CHUNK_HEIGHT: int = 64
const MIN_Y: int = 0

var chunk_x: int = 0
var chunk_z: int = 0
var blocks: Dictionary = {} # Vector3i -> block_id
var mesh_instance: MeshInstance3D
var collision_shape: CollisionShape3D

const ATLAS_COLS: int = 16
const ATLAS_ROWS: int = 16

# Directions and face normals
const FACES = [
	Vector3i(0, 1, 0),  # TOP
	Vector3i(0, -1, 0), # BOTTOM
	Vector3i(0, 0, 1),  # SOUTH (+Z)
	Vector3i(0, 0, -1), # NORTH (-Z)
	Vector3i(1, 0, 0),  # EAST (+X)
	Vector3i(-1, 0, 0)  # WEST (-X)
]

func setup(cx: int, cz: int):
	chunk_x = cx
	chunk_z = cz
	position = Vector3(cx * CHUNK_SIZE_X, 0, cz * CHUNK_SIZE_Z)
	
	mesh_instance = MeshInstance3D.new()
	mesh_instance.material_override = TextureAtlas.get_material()
	add_child(mesh_instance)
	
	collision_shape = CollisionShape3D.new()
	add_child(collision_shape)

func set_block(lx: int, ly: int, lz: int, block_id: int):
	var key = Vector3i(lx, ly, lz)
	if block_id == BlockRegistry.BlockType.AIR:
		blocks.erase(key)
	else:
		blocks[key] = block_id

func get_block(lx: int, ly: int, lz: int) -> int:
	var key = Vector3i(lx, ly, lz)
	if blocks.has(key):
		return blocks[key]
	var wx = chunk_x * CHUNK_SIZE_X + lx
	var wz = chunk_z * CHUNK_SIZE_Z + lz
	return WorldGenerator.get_procedural_block(wx, ly, wz)

func rebuild_mesh():
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	
	for lx in range(CHUNK_SIZE_X):
		for lz in range(CHUNK_SIZE_Z):
			for ly in range(MIN_Y, CHUNK_HEIGHT):
				var b_id = get_block(lx, ly, lz)
				if b_id == BlockRegistry.BlockType.AIR:
					continue
				
				var bdef = BlockRegistry.get_def(b_id)
				if bdef == null:
					continue
				
				# Check 6 faces for visibility
				for f_idx in range(6):
					var offset = FACES[f_idx]
					var nx = lx + offset.x
					var ny = ly + offset.y
					var nz = lz + offset.z
					
					var neighbor = get_block(nx, ny, nz)
					if BlockRegistry.is_transparent(neighbor):
						var tile_idx = bdef.tile_side
						if f_idx == 0:
							tile_idx = bdef.tile_top
						elif f_idx == 1:
							tile_idx = bdef.tile_bottom
						
						_add_face(st, Vector3(lx, ly, lz), f_idx, tile_idx)
	
	var mesh = st.commit()
	mesh_instance.mesh = mesh
	
	# Generate physics collision shape
	if mesh.get_surface_count() > 0:
		var shape = mesh.create_trimesh_shape()
		collision_shape.shape = shape
	else:
		collision_shape.shape = null

func _add_face(st: SurfaceTool, pos: Vector3, face_idx: int, tile_idx: int):
	var normal = Vector3(FACES[face_idx])
	var tx = (tile_idx % ATLAS_COLS) / float(ATLAS_COLS)
	var ty = (tile_idx / ATLAS_COLS) / float(ATLAS_ROWS)
	var tw = 1.0 / ATLAS_COLS
	var th = 1.0 / ATLAS_ROWS
	
	var uv0 = Vector2(tx, ty + th)
	var uv1 = Vector2(tx + tw, ty + th)
	var uv2 = Vector2(tx + tw, ty)
	var uv3 = Vector2(tx, ty)
	
	var v = []
	match face_idx:
		0: # Top (+Y)
			v = [Vector3(0, 1, 1), Vector3(1, 1, 1), Vector3(1, 1, 0), Vector3(0, 1, 0)]
		1: # Bottom (-Y)
			v = [Vector3(0, 0, 0), Vector3(1, 0, 0), Vector3(1, 0, 1), Vector3(0, 0, 1)]
		2: # South (+Z)
			v = [Vector3(0, 0, 1), Vector3(1, 0, 1), Vector3(1, 1, 1), Vector3(0, 1, 1)]
		3: # North (-Z)
			v = [Vector3(1, 0, 0), Vector3(0, 0, 0), Vector3(0, 1, 0), Vector3(1, 1, 0)]
		4: # East (+X)
			v = [Vector3(1, 0, 1), Vector3(1, 0, 0), Vector3(1, 1, 0), Vector3(1, 1, 1)]
		5: # West (-X)
			v = [Vector3(0, 0, 0), Vector3(0, 0, 1), Vector3(0, 1, 1), Vector3(0, 1, 0)]

	st.set_normal(normal)
	
	# Triangle 1
	st.set_uv(uv0)
	st.add_vertex(pos + v[0])
	st.set_uv(uv1)
	st.add_vertex(pos + v[1])
	st.set_uv(uv2)
	st.add_vertex(pos + v[2])
	
	# Triangle 2
	st.set_uv(uv0)
	st.add_vertex(pos + v[0])
	st.set_uv(uv2)
	st.add_vertex(pos + v[2])
	st.set_uv(uv3)
	st.add_vertex(pos + v[3])
