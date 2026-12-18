class_name ChunkManager
extends Node3D

@export var render_distance: int = 4
@export var player_node_path: NodePath

var player: Node3D
var chunks: Dictionary = {} # Vector2i -> Chunk
var modified_blocks: Dictionary = {} # Vector3i -> block_id

func _ready():
	if player_node_path:
		player = get_node(player_node_path)
	update_chunks()

func _process(_delta):
	if player:
		var pcx = int(floor(player.global_position.x / Chunk.CHUNK_SIZE_X))
		var pcz = int(floor(player.global_position.z / Chunk.CHUNK_SIZE_Z))
		_check_chunk_updates(pcx, pcz)

func _check_chunk_updates(center_cx: int, center_cz: int):
	for x in range(center_cx - render_distance, center_cx + render_distance + 1):
		for z in range(center_cz - render_distance, center_cz + render_distance + 1):
			var coord = Vector2i(x, z)
			if not chunks.has(coord):
				_spawn_chunk(x, z)

func _spawn_chunk(cx: int, cz: int):
	var chunk = Chunk.new()
	chunk.setup(cx, cz)
	add_child(chunk)
	chunks[Vector2i(cx, cz)] = chunk
	chunk.rebuild_mesh()

func update_chunks():
	var center_cx = 0
	var center_cz = 0
	if player:
		center_cx = int(floor(player.global_position.x / Chunk.CHUNK_SIZE_X))
		center_cz = int(floor(player.global_position.z / Chunk.CHUNK_SIZE_Z))
	_check_chunk_updates(center_cx, center_cz)

func set_world_block(wx: int, wy: int, wz: int, block_id: int):
	var key = Vector3i(wx, wy, wz)
	modified_blocks[key] = block_id
	
	var cx = int(floor(float(wx) / Chunk.CHUNK_SIZE_X))
	var cz = int(floor(float(wz) / Chunk.CHUNK_SIZE_Z))
	var lx = posmod(wx, Chunk.CHUNK_SIZE_X)
	var lz = posmod(wz, Chunk.CHUNK_SIZE_Z)
	
	var coord = Vector2i(cx, cz)
	if chunks.has(coord):
		var chunk = chunks[coord]
		chunk.set_block(lx, wy, lz, block_id)
		chunk.rebuild_mesh()
		
	# Rebuild adjacent chunk if on boundary
	if lx == 0 and chunks.has(Vector2i(cx - 1, cz)):
		chunks[Vector2i(cx - 1, cz)].rebuild_mesh()
	elif lx == Chunk.CHUNK_SIZE_X - 1 and chunks.has(Vector2i(cx + 1, cz)):
		chunks[Vector2i(cx + 1, cz)].rebuild_mesh()
		
	if lz == 0 and chunks.has(Vector2i(cx, cz - 1)):
		chunks[Vector2i(cx, cz - 1)].rebuild_mesh()
	elif lz == Chunk.CHUNK_SIZE_Z - 1 and chunks.has(Vector2i(cx, cz + 1)):
		chunks[Vector2i(cx, cz + 1)].rebuild_mesh()
