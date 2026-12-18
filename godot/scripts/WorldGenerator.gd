class_name WorldGenerator
extends RefCounted

const BEDROCK_Y: int = 0
const WATER_LEVEL: int = 12

static func _hash2d(x: int, z: int, seed_val: int = 0) -> float:
	var n = sin(float(x) * 12.9898 + float(z) * 78.233 + float(seed_val) * 37.719) * 43758.5453
	return n - floor(n)

static func _hash3d(x: int, y: int, z: int, seed_val: int = 0) -> float:
	var n = sin(float(x) * 12.9898 + float(y) * 45.123 + float(z) * 78.233 + float(seed_val) * 37.719) * 43758.5453
	return n - floor(n)

## Returns surface height at world coordinate (x, z)
static func get_surface_height(x: int, z: int) -> int:
	var h1 = sin(float(x) * 0.035) * cos(float(z) * 0.035) * 6.5
	var h2 = sin(float(x) * 0.09 + float(z) * 0.07) * 2.5
	var h3 = cos(float(x) * 0.018 - float(z) * 0.024) * 4.0
	return int(round(16.0 + h1 + h2 + h3))

## Generates base procedural block identifier at world position (x, y, z)
static func get_procedural_block_identifier(x: int, y: int, z: int) -> String:
	if y <= BEDROCK_Y:
		return "sc:bedrock"
		
	var surface_y = get_surface_height(x, z)
	
	# Bedrock, stone, dirt and surface
	if y < surface_y - 3:
		# Underground stone & ores
		var ore_n = _hash3d(x, y, z, 777)
		if y < 6 and ore_n > 0.985:
			return "sc:diamond_ore"
		elif y < 10 and ore_n > 0.975:
			return "sc:gold_ore"
		elif y < surface_y - 6 and ore_n > 0.955:
			return "sc:iron_ore"
		elif ore_n > 0.94:
			return "sc:coal_ore"
		return "sc:stone"
		
	elif y < surface_y:
		if surface_y <= WATER_LEVEL + 1:
			return "sc:sand"
		return "sc:dirt"
		
	elif y == surface_y:
		if surface_y <= WATER_LEVEL + 1:
			return "sc:sand"
		return "sc:grass"
		
	# Above surface: check water, foliage, and trees
	if y <= WATER_LEVEL:
		return "sc:water"
		
	# Tree generation: check nearby trunk positions within a 2-block radius
	for ox in range(-2, 3):
		for oz in range(-2, 3):
			var tx = x + ox
			var tz = z + oz
			# Determine if a tree grows at (tx, tz)
			# Trees spawn only on grass above water level
			var tree_surface = get_surface_height(tx, tz)
			if tree_surface > WATER_LEVEL + 1:
				# Use a deterministic grid hash to avoid trees overlapping
				var is_tree = (abs(tx) % 8 == 3 and abs(tz) % 8 == 4 and _hash2d(tx, tz, 999) > 0.35)
				if is_tree:
					var trunk_height = 5
					var rel_x = x - tx
					var rel_z = z - tz
					var rel_y = y - tree_surface
					
					# Trunk
					if rel_x == 0 and rel_z == 0 and rel_y >= 1 and rel_y <= trunk_height:
						return "sc:oak_log"
						
					# Leaves crown (layers 3, 4, 5, 6 above surface)
					if rel_y >= 3 and rel_y <= trunk_height + 1:
						var max_dist = 2 if rel_y <= 4 else 1
						if abs(rel_x) <= max_dist and abs(rel_z) <= max_dist:
							# Corner culling on outer leaves
							if abs(rel_x) == max_dist and abs(rel_z) == max_dist and _hash3d(x, y, z, 555) > 0.4:
								continue
							return "sc:oak_leaves"

	return "sc:air"

## Generates base procedural block at world position (x, y, z)
static func get_procedural_block(x: int, y: int, z: int) -> int:
	return BlockRegistry.get_id_by_identifier(get_procedural_block_identifier(x, y, z))
