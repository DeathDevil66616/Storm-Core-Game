class_name TextureAtlas
extends RefCounted

const ATLAS_COLS: int = 16
const ATLAS_ROWS: int = 16
const TILE_SIZE: int = 32

static var _cached_texture: ImageTexture = null
static var _cached_material: StandardMaterial3D = null

static func get_material() -> StandardMaterial3D:
	if _cached_material != null:
		return _cached_material
		
	var tex = get_texture()
	_cached_material = StandardMaterial3D.new()
	_cached_material.albedo_texture = tex
	_cached_material.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST
	_cached_material.roughness = 0.9
	_cached_material.specular = 0.08
	return _cached_material

static func get_texture() -> ImageTexture:
	if _cached_texture != null:
		return _cached_texture
		
	var width = ATLAS_COLS * TILE_SIZE
	var height = ATLAS_ROWS * TILE_SIZE
	var img = Image.create(width, height, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	
	# Generate individual 32x32 tile procedural pixel textures
	_paint_all_tiles(img)
	
	_cached_texture = ImageTexture.create_from_image(img)
	return _cached_texture

static func _set_tile_pixel(img: Image, tile_idx: int, lx: int, ly: int, color: Color):
	var col = tile_idx % ATLAS_COLS
	var row = tile_idx / ATLAS_COLS
	var px = col * TILE_SIZE + lx
	var py = row * TILE_SIZE + ly
	if px >= 0 and px < img.get_width() and py >= 0 and py < img.get_height():
		img.set_pixel(px, py, color)

static func _hash(x: int, y: int, seed_val: int = 0) -> float:
	var n = sin(float(x) * 12.9898 + float(y) * 78.233 + float(seed_val) * 37.719) * 43758.5453
	return n - floor(n)

static func _smooth_noise(x: float, y: float, seed_val: int = 0) -> float:
	var x0 = int(floor(x))
	var y0 = int(floor(y))
	var x1 = x0 + 1
	var y1 = y0 + 1
	var fx = x - float(x0)
	var fy = y - float(y0)
	var sx = fx * fx * (3.0 - 2.0 * fx)
	var sy = fy * fy * (3.0 - 2.0 * fy)

	var n00 = _hash(x0, y0, seed_val)
	var n10 = _hash(x1, y0, seed_val)
	var n01 = _hash(x0, y1, seed_val)
	var n11 = _hash(x1, y1, seed_val)

	var nx0 = lerpf(n00, n10, sx)
	var nx1 = lerpf(n01, n11, sx)
	return lerpf(nx0, nx1, sy)

static func _voronoi(x: float, y: float, seed_val: int = 0) -> Vector2:
	var xi = int(floor(x))
	var yi = int(floor(y))
	var min_dist = 999.0
	var min_id = 0.0

	for dy in range(-1, 2):
		for dx in range(-1, 2):
			var cx = xi + dx
			var cy = yi + dy
			var px = float(cx) + _hash(cx, cy, seed_val)
			var py = float(cy) + _hash(cx, cy, seed_val + 1337)
			var d = sqrt((x - px) * (x - px) + (y - py) * (y - py))
			if d < min_dist:
				min_dist = d
				min_id = _hash(cx, cy, seed_val + 777)
	return Vector2(min_dist, min_id)

static func _paint_all_tiles(img: Image):
	# 0: Grass Top - Modern lush meadow with blade tufts, light dapples, wild clover & deep layered blades
	var grass_greens = [
		Color(0.10, 0.28, 0.06), # Deep forest shadow beneath turf
		Color(0.16, 0.42, 0.09), # Shaded blade base
		Color(0.22, 0.58, 0.12), # Rich meadow foliage
		Color(0.30, 0.72, 0.16), # Vibrant sunlit grass
		Color(0.42, 0.85, 0.22), # Golden-green blade crest
		Color(0.56, 0.94, 0.32), # Sun-bleached specular dew tip
		Color(0.70, 0.98, 0.44)  # Specular blade apex
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var macro = _smooth_noise(float(x) / 5.5, float(y) / 5.5, 101)
			var blade = _smooth_noise(float(x) * 0.85 + float(y) * 0.35, float(y) * 0.9 - float(x) * 0.25, 102)
			var micro = _hash(x, y, 103)
			var tuft_x = x % 6
			var tuft_y = y % 6
			var is_tuft_tip = (tuft_x == 2 or tuft_x == 3) and (tuft_y == 1 or tuft_y == 2) and micro > 0.42
			var is_tuft_base = (tuft_x == 2 or tuft_x == 3) and (tuft_y == 4 or tuft_y == 5) and micro > 0.45
			var is_clover = (x % 11 == 4 and y % 11 == 4) or (x % 13 == 8 and y % 13 == 8)

			if is_clover:
				_set_tile_pixel(img, 0, x, y, Color(0.48, 0.92, 0.25))
			elif is_tuft_tip:
				_set_tile_pixel(img, 0, x, y, grass_greens[5] if micro > 0.7 else grass_greens[4])
			elif is_tuft_base:
				_set_tile_pixel(img, 0, x, y, grass_greens[0])
			else:
				var val = macro * 0.42 + blade * 0.46 + micro * 0.12
				var idx = int(clamp(floor(val * 5.2), 0, grass_greens.size() - 2))
				_set_tile_pixel(img, 0, x, y, grass_greens[idx])

	# 1: Grass Side - Layered turf with exposed root tendrils, pebbles and overhang onto loam
	var dirt_colors = [
		Color(0.24, 0.12, 0.05), # Dark rich loam humus
		Color(0.31, 0.16, 0.07),
		Color(0.39, 0.20, 0.09),
		Color(0.47, 0.25, 0.11),
		Color(0.56, 0.30, 0.13),
		Color(0.65, 0.36, 0.16)
	]
	var grass_high = Color(0.56, 0.94, 0.32)
	var grass_mid = Color(0.30, 0.72, 0.16)
	var grass_base = Color(0.16, 0.42, 0.09)
	var grass_shadow = Color(0.12, 0.06, 0.02)
	var root_color = Color(0.72, 0.52, 0.28) # Warm earthy root tendril
	var root_shadow = Color(0.18, 0.09, 0.03)

	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var wave = sin(float(x) * 0.5) * 2.8 + cos(float(x) * 1.1) * 1.6
			var hang = int(round(9.0 + wave + _hash(x, 0, 104) * 3.2))

			if y < hang:
				if y == hang - 1:
					_set_tile_pixel(img, 1, x, y, grass_base)
				elif y <= 2:
					_set_tile_pixel(img, 1, x, y, grass_high if x % 3 == 0 else grass_mid)
				else:
					var n = _smooth_noise(float(x) * 0.8, float(y) * 0.8, 105)
					_set_tile_pixel(img, 1, x, y, grass_high if n > 0.65 else (grass_mid if n > 0.35 else grass_base))
			elif y == hang:
				_set_tile_pixel(img, 1, x, y, grass_shadow)
			else:
				# Upper soil under grass turf has fine root tendrils penetrating down
				var root_noise = _smooth_noise(float(x) * 1.4 + float(y) * 0.6, float(y) * 1.8, 109)
				var is_root = y < (hang + 7) and root_noise > 0.74 and _hash(x, y, 110) > 0.4
				var is_pebble = _hash(int(x / 2), int(y / 2), 107) > 0.93
				var is_stick = ((x + y * 2) % 15 == 0) and y > (hang + 3) and _hash(x, y, 111) > 0.65

				if is_root:
					_set_tile_pixel(img, 1, x, y, root_color if (x + y) % 2 == 0 else root_shadow)
				elif is_stick:
					_set_tile_pixel(img, 1, x, y, Color(0.40, 0.26, 0.14))
				elif is_pebble:
					var is_light = (x % 2 == 0 and y % 2 == 0)
					_set_tile_pixel(img, 1, x, y, Color(0.68, 0.72, 0.76) if is_light else Color(0.38, 0.40, 0.44))
				else:
					var clod = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 106)
					var micro = _hash(x, y, 108)
					var idx = int(clamp(floor((clod * 0.7 + micro * 0.3) * dirt_colors.size()), 0, dirt_colors.size() - 1))
					_set_tile_pixel(img, 1, x, y, dirt_colors[idx])

	# 2: Dirt - Rich living soil with organic root fibers, gravel pebbles, small twigs & humus clods
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var clod = _smooth_noise(float(x) / 4.0, float(y) / 4.0, 201)
			var sub_clod = _smooth_noise(float(x) / 2.0, float(y) / 2.0, 202)
			var micro = _hash(x, y, 203)

			# Organic root tendrils weaving through soil
			var root_tendril1 = sin(float(x) * 0.6 + float(y) * 0.4) > 0.88 and _hash(x, y, 205) > 0.45
			var root_tendril2 = cos(float(x) * 0.5 - float(y) * 0.7) > 0.90 and _hash(x, y, 206) > 0.40
			var is_root = root_tendril1 or root_tendril2

			# Natural embedded pebbles of various mineral shades
			var pebble_hash = _hash(int(x / 3), int(y / 3), 204)
			var is_pebble = pebble_hash > 0.92
			var pebble_type = int(pebble_hash * 100.0) % 3

			# Fallen twigs / sticks
			var is_twig = ((x * 2 + y) % 19 == 0) and _hash(x, y, 207) > 0.58

			if is_root:
				var is_lit = (x + y) % 2 == 0
				_set_tile_pixel(img, 2, x, y, Color(0.74, 0.54, 0.30) if is_lit else Color(0.48, 0.33, 0.17))
			elif is_twig:
				_set_tile_pixel(img, 2, x, y, Color(0.38, 0.24, 0.12) if (x % 2 == 0) else Color(0.24, 0.14, 0.07))
			elif is_pebble:
				var is_light = (x % 3 == 0 and y % 3 == 0)
				if pebble_type == 0:
					_set_tile_pixel(img, 2, x, y, Color(0.72, 0.75, 0.80) if is_light else Color(0.42, 0.44, 0.48))
				elif pebble_type == 1:
					_set_tile_pixel(img, 2, x, y, Color(0.82, 0.74, 0.62) if is_light else Color(0.50, 0.44, 0.36))
				else:
					_set_tile_pixel(img, 2, x, y, Color(0.58, 0.60, 0.64) if is_light else Color(0.32, 0.34, 0.38))
			else:
				var val = clod * 0.5 + sub_clod * 0.35 + micro * 0.15
				var idx = int(clamp(floor(val * dirt_colors.size()), 0, dirt_colors.size() - 1))
				_set_tile_pixel(img, 2, x, y, dirt_colors[idx])

	# 3: Stone - Natural chiseled bedrock & rock facets with cleavage bevels & micro-fissures
	var stone_tones = [
		Color(0.24, 0.25, 0.28), # Crevice shadow
		Color(0.30, 0.32, 0.36),
		Color(0.37, 0.40, 0.44),
		Color(0.45, 0.47, 0.52),
		Color(0.54, 0.56, 0.61),
		Color(0.62, 0.65, 0.70), # Bevel highlight lip
		Color(0.72, 0.75, 0.81)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 5.5, float(y) / 5.5, 301)
			var rock_noise = _smooth_noise(float(x) / 3.0, float(y) / 3.0, 302)
			var micro = _hash(x, y, 303)
			var is_crevice = v.x < 0.28
			var is_highlight = v.x >= 0.28 and v.x < 0.58 and (x % 4 == 0 or y % 4 == 0)

			if is_crevice:
				_set_tile_pixel(img, 3, x, y, stone_tones[0])
			elif is_highlight:
				_set_tile_pixel(img, 3, x, y, stone_tones[5])
			else:
				var blend = v.y * 0.45 + rock_noise * 0.45 + micro * 0.1
				var idx = int(clamp(floor(blend * 5.0) + 1, 1, stone_tones.size() - 2))
				_set_tile_pixel(img, 3, x, y, stone_tones[idx])

	# 4: Bedrock - Indestructible dark slate with obsidian fractures & cosmic void luster
	var bedrock_palette = [
		Color(0.02, 0.02, 0.03),
		Color(0.05, 0.05, 0.07),
		Color(0.09, 0.10, 0.13),
		Color(0.14, 0.15, 0.21),
		Color(0.20, 0.22, 0.30),
		Color(0.28, 0.31, 0.42)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 4.5, float(y) / 4.5, 401)
			var fracture = v.x < 0.32
			var highlight = v.x >= 0.32 and v.x < 0.65 and (x + y) % 3 == 0
			if fracture:
				_set_tile_pixel(img, 4, x, y, Color(0.01, 0.01, 0.02))
			elif highlight:
				_set_tile_pixel(img, 4, x, y, Color(0.35, 0.40, 0.54))
			else:
				var n = _smooth_noise(float(x) / 2.5, float(y) / 2.5, 402)
				var idx = int(clamp(floor((v.y * 0.6 + n * 0.4) * bedrock_palette.size()), 0, bedrock_palette.size() - 1))
				_set_tile_pixel(img, 4, x, y, bedrock_palette[idx])

	# 5: Sponge - Porous living sea sponge with 3D shadow pores and golden fibers
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 3.8, float(y) / 3.8, 501)
			if v.x < 0.42:
				_set_tile_pixel(img, 5, x, y, Color(0.27, 0.10, 0.02) if v.x < 0.2 else Color(0.47, 0.21, 0.05))
			else:
				var fiber = _smooth_noise(float(x), float(y), 502)
				var gold = Color(0.85, 0.70, 0.14) * (0.85 + fiber * 0.3)
				_set_tile_pixel(img, 5, x, y, gold)

	# 6: Torch - Stick with fire core and red incandescent embers
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			if y < 14:
				var flame_dist = abs(float(x) - 15.5) + (float(y) * 0.4)
				if flame_dist < 4.0:
					_set_tile_pixel(img, 6, x, y, Color(1.0, 1.0, 1.0, 1.0))
				elif flame_dist < 8.0:
					_set_tile_pixel(img, 6, x, y, Color(1.0, 0.88, 0.25, 1.0))
				elif flame_dist < 12.0:
					_set_tile_pixel(img, 6, x, y, Color(0.98, 0.45, 0.08, 1.0))
				else:
					_set_tile_pixel(img, 6, x, y, Color(0.85, 0.15, 0.15, 1.0))
			else:
				if x >= 13 and x <= 18:
					var grain = (x % 2 == 0)
					_set_tile_pixel(img, 6, x, y, Color(0.52, 0.29, 0.14) if grain else Color(0.40, 0.22, 0.10))
				else:
					_set_tile_pixel(img, 6, x, y, Color(0, 0, 0, 0))

	# 11: Sand - Wind-swept desert dunes with golden ripples & quartz glints
	var sand_palette = [
		Color(0.97, 0.92, 0.72),
		Color(0.93, 0.85, 0.63),
		Color(0.89, 0.78, 0.53),
		Color(0.84, 0.71, 0.44),
		Color(0.79, 0.64, 0.34)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var ripple1 = sin((float(x) * 0.45 + float(y) * 0.2) * 0.8) * 0.35
			var ripple2 = cos((float(x) * 0.15 - float(y) * 0.35) * 0.6) * 0.2
			var grain = (_hash(x, y, 1001) - 0.5) * 0.18
			var sparkle = _hash(x, y, 1002) > 0.97
			if sparkle:
				_set_tile_pixel(img, 11, x, y, Color(1.0, 1.0, 1.0, 1.0))
			else:
				var val = clamp(0.5 + ripple1 + ripple2 + grain, 0.0, 1.0)
				var idx = int(floor(val * (sand_palette.size() - 1)))
				_set_tile_pixel(img, 11, x, y, sand_palette[idx])

	# 12: Gravel - Rounded river pebbles with drop shadows and bevel light
	var gravel_tones = [
		Color(0.28, 0.33, 0.41),
		Color(0.39, 0.45, 0.54),
		Color(0.49, 0.55, 0.62),
		Color(0.58, 0.64, 0.72),
		Color(0.20, 0.25, 0.33)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 4.5, float(y) / 4.5, 901)
			var is_crevice = v.x < 0.28
			var is_specular = v.x > 0.8 and (x % 3 == 0 and y % 3 == 0)
			if is_crevice:
				_set_tile_pixel(img, 12, x, y, Color(0.12, 0.16, 0.23))
			elif is_specular:
				_set_tile_pixel(img, 12, x, y, Color(0.89, 0.91, 0.94))
			else:
				var idx = int(floor(v.y * gravel_tones.size()))
				_set_tile_pixel(img, 12, x, y, gravel_tones[idx % gravel_tones.size()])

	# 14: Water - Dynamic azure aqua with caustic reflections
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var caustic1 = sin(float(x) * 0.35 + float(y) * 0.25) * 0.3
			var caustic2 = cos(float(x) * 0.25 - float(y) * 0.35) * 0.25
			var val = 0.5 + caustic1 + caustic2
			var c = Color(0.10, 0.48 + val * 0.25, 0.88 + val * 0.12, 0.82)
			_set_tile_pixel(img, 14, x, y, c)

	# 20: Oak Log Side - Furrowed dark vertical tree bark
	var oak_bark = [
		Color(0.24, 0.16, 0.09),
		Color(0.31, 0.21, 0.12),
		Color(0.38, 0.26, 0.15),
		Color(0.46, 0.31, 0.19),
		Color(0.54, 0.38, 0.23),
		Color(0.17, 0.11, 0.05)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var wobble = sin(float(y) * 0.28) * 1.8
			var gx = int(round(float(x) + wobble + 32.0)) % 6
			if gx == 0:
				_set_tile_pixel(img, 20, x, y, oak_bark[5])
			elif gx == 1:
				_set_tile_pixel(img, 20, x, y, oak_bark[4])
			else:
				var n = _smooth_noise(float(x), float(y) / 3.0, 2701)
				_set_tile_pixel(img, 20, x, y, oak_bark[int(floor(n * 4.0))])

	# 21: Oak Log Top - Concentric growth rings & outer bark rim
	var oak_rings = [
		Color(0.64, 0.47, 0.28),
		Color(0.72, 0.55, 0.33),
		Color(0.79, 0.61, 0.38),
		Color(0.55, 0.40, 0.23)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var dx = float(x) - 15.5
			var dy = float(y) - 15.5
			var r = sqrt(dx * dx + dy * dy)
			if r > 13.8:
				_set_tile_pixel(img, 21, x, y, Color(0.17, 0.11, 0.05))
			elif r > 12.5:
				_set_tile_pixel(img, 21, x, y, Color(0.38, 0.26, 0.15))
			else:
				var ring_idx = int(floor(r * 0.85)) % oak_rings.size()
				_set_tile_pixel(img, 21, x, y, oak_rings[ring_idx])

	# 22: Oak Leaves - Dense stylized foliage with individual exposed leaf shapes, veins & twigs
	var oak_leaf_greens = [
		Color(0.10, 0.24, 0.05), # Canopy deep shade
		Color(0.16, 0.36, 0.08), # Inner shadowed foliage
		Color(0.24, 0.52, 0.12), # Rich leaf midtone
		Color(0.34, 0.68, 0.18), # Vibrant sunlit leaf surface
		Color(0.48, 0.84, 0.24), # Exposed leaf edge & tip
		Color(0.64, 0.96, 0.36)  # Dewdrop glint & sun specular
	]
	var twig_color = Color(0.36, 0.22, 0.12)

	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var micro_h = _hash(x, y, 2901)
			# Exposed branching twigs visible through canopy gaps
			var is_twig = ((x * 2 + y * 3) % 17 == 0 or (x * 3 - y * 2 + 32) % 23 == 0) and micro_h > 0.52 and micro_h < 0.68
			if is_twig:
				_set_tile_pixel(img, 22, x, y, twig_color)
			elif micro_h >= 0.13:
				# Individual leaf cluster layout (3x3 / 4x4 petal structures)
				var lx = x % 4
				var ly = y % 4
				var is_leaf_tip = (lx == 1 or lx == 2) and (ly == 0 or ly == 3)
				var is_vein = (lx == 1 and ly == 2) or (lx == 2 and ly == 1)
				var cluster = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 2902)

				if is_vein and cluster > 0.4:
					_set_tile_pixel(img, 22, x, y, Color(0.52, 0.88, 0.28))
				elif is_leaf_tip and micro_h > 0.6:
					_set_tile_pixel(img, 22, x, y, oak_leaf_greens[5] if cluster > 0.65 else oak_leaf_greens[4])
				else:
					var idx = int(clamp(floor(cluster * 5.0), 0, oak_leaf_greens.size() - 2))
					_set_tile_pixel(img, 22, x, y, oak_leaf_greens[idx])

	# 28: Birch Log Side & 82: Birch Log Top
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var is_lenticel = (
				(y % 8 == 2 and x > 4 and x < 12) or
				(y % 8 == 6 and x > 18 and x < 26) or
				(y % 12 == 9 and x > 10 and x < 16)
			)
			if is_lenticel:
				_set_tile_pixel(img, 28, x, y, Color(0.12, 0.12, 0.12))
			else:
				var h = _hash(x, y, 3001)
				_set_tile_pixel(img, 28, x, y, Color(0.86 + h * 0.1, 0.86 + h * 0.1, 0.86 + h * 0.1))

	# 29: Birch Leaves - Bright golden-lime foliage with distinct round exposed leaves
	var birch_greens = [
		Color(0.24, 0.44, 0.08),
		Color(0.35, 0.60, 0.13),
		Color(0.48, 0.76, 0.18),
		Color(0.62, 0.90, 0.26),
		Color(0.78, 0.98, 0.38)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var micro_h = _hash(x, y, 3201)
			if micro_h >= 0.12:
				var lx = x % 4
				var ly = y % 4
				var is_leaf_edge = (lx == 0 or lx == 3 or ly == 0 or ly == 3)
				var cluster = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 3202)
				if is_leaf_edge and micro_h > 0.55:
					_set_tile_pixel(img, 29, x, y, birch_greens[4] if cluster > 0.5 else birch_greens[3])
				else:
					var idx = int(clamp(floor(cluster * 4.2), 0, birch_greens.size() - 1))
					_set_tile_pixel(img, 29, x, y, birch_greens[idx])

	# 30: Spruce Log Side & 83: Spruce Log Top
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var c = Color(0.16, 0.10, 0.05) if x % 5 == 0 else Color(0.25, 0.17, 0.10) * (0.8 + _smooth_noise(float(x), float(y) / 3.0, 3301) * 0.4)
			_set_tile_pixel(img, 30, x, y, c)

	# 31: Spruce Leaves - Deep conifer pine needles with needle tufts
	var spruce_greens = [
		Color(0.08, 0.18, 0.10),
		Color(0.13, 0.28, 0.16),
		Color(0.19, 0.39, 0.22),
		Color(0.26, 0.52, 0.30),
		Color(0.38, 0.68, 0.42)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var micro_h = _hash(x, y, 3501)
			if micro_h >= 0.14:
				# Needle tuft directionality
				var is_needle_tip = (x + y * 2) % 5 == 0 and micro_h > 0.5
				var cluster = _smooth_noise(float(x) / 3.0, float(y) / 3.0, 3502)
				if is_needle_tip:
					_set_tile_pixel(img, 31, x, y, spruce_greens[4])
				else:
					var idx = int(clamp(floor(cluster * 4.0), 0, spruce_greens.size() - 2))
					_set_tile_pixel(img, 31, x, y, spruce_greens[idx])

	# 32: Acacia Log Side & 84: Acacia Log Top
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var c = Color(0.32, 0.32, 0.32) if x % 6 == 0 else Color(0.44, 0.44, 0.44) * (0.85 + _smooth_noise(float(x), float(y) / 3.0, 3601) * 0.3)
			_set_tile_pixel(img, 32, x, y, c)

	# 33: Acacia Leaves - Warm savanna olive-gold canopy with fine feather leaves
	var acacia_greens = [
		Color(0.22, 0.32, 0.08),
		Color(0.32, 0.46, 0.12),
		Color(0.44, 0.60, 0.18),
		Color(0.58, 0.76, 0.24),
		Color(0.72, 0.88, 0.32)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var micro_h = _hash(x, y, 3801)
			if micro_h >= 0.14:
				var is_tip = (x % 3 == 0) and micro_h > 0.6
				var cluster = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 3802)
				if is_tip:
					_set_tile_pixel(img, 33, x, y, acacia_greens[4])
				else:
					var idx = int(clamp(floor(cluster * 4.0), 0, acacia_greens.size() - 2))
					_set_tile_pixel(img, 33, x, y, acacia_greens[idx])

	# 34: Jungle Log Side & 85: Jungle Log Top
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var c = Color(0.28, 0.20, 0.10) if x % 5 == 0 else Color(0.38, 0.28, 0.16) * (0.85 + _smooth_noise(float(x), float(y) / 3.0, 3901) * 0.3)
			_set_tile_pixel(img, 34, x, y, c)

	# 35: Jungle Leaves - Dense tropical canopy with large broad leaves & vivid exotic blossoms
	var jungle_greens = [
		Color(0.10, 0.28, 0.08),
		Color(0.16, 0.42, 0.12),
		Color(0.24, 0.58, 0.18),
		Color(0.34, 0.74, 0.24),
		Color(0.48, 0.90, 0.32)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var is_blossom = _hash(x, y, 4101) > 0.965
			if is_blossom:
				_set_tile_pixel(img, 35, x, y, Color(0.98, 0.22, 0.45)) # Tropical orchid blossom
			elif _hash(x, y, 4102) >= 0.12:
				var cluster = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 4103)
				var is_vein = (x + y) % 6 == 0 and cluster > 0.4
				if is_vein:
					_set_tile_pixel(img, 35, x, y, jungle_greens[4])
				else:
					var idx = int(clamp(floor(cluster * 4.2), 0, jungle_greens.size() - 1))
					_set_tile_pixel(img, 35, x, y, jungle_greens[idx])

	# 36: Short Grass
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var in_blade = y >= 10 and abs(float(x) - 15.5) <= (31.0 - float(y)) * 0.45 + _hash(x, y, 4201)
			if in_blade:
				_set_tile_pixel(img, 36, x, y, Color(0.42, 0.82, 0.23) if y < 14 else Color(0.24, 0.58, 0.14))

	# 37: Tall Grass
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var sway = sin((31.0 - float(y)) * 0.1) * 2.0
			var in_blade = y >= 3 and abs(float(x) - (15.5 + sway)) <= (31.0 - float(y)) * 0.38 + _hash(x, y, 4301)
			if in_blade:
				_set_tile_pixel(img, 37, x, y, Color(0.51, 0.90, 0.31) if y < 7 else Color(0.24, 0.58, 0.14))

	# 41: Cactus Side & 81: Cactus Top
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var is_groove = (x % 8 == 0)
			var is_spine = (y % 8 == 4 and (x % 8 == 2 or x % 8 == 6))
			if is_spine:
				_set_tile_pixel(img, 41, x, y, Color(1.0, 0.95, 0.60))
			elif is_groove:
				_set_tile_pixel(img, 41, x, y, Color(0.11, 0.20, 0.05))
			else:
				var cg = Color(0.31, 0.51, 0.18) * (0.85 + _hash(x, y, 4701) * 0.3)
				_set_tile_pixel(img, 41, x, y, cg)

	# 45: Glass - Crystal border with clean diagonal specular shine
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var is_border = (x <= 1 or x >= 30 or y <= 1 or y >= 30)
			var is_glint = (x + y >= 20 and x + y <= 22) or (x + y >= 42 and x + y <= 43)
			if is_border:
				_set_tile_pixel(img, 45, x, y, Color(0.92, 0.96, 1.0, 0.9))
			elif is_glint:
				_set_tile_pixel(img, 45, x, y, Color(1.0, 1.0, 1.0, 0.6))
			else:
				_set_tile_pixel(img, 45, x, y, Color(0.85, 0.94, 1.0, 0.15))

	# 47: Ice - Glacial crystalline cyan with internal fracture web
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 6.0, float(y) / 6.0, 1401)
			var crack = v.x < 0.2
			var bubble = _hash(x, y, 1402) > 0.96
			if crack or bubble:
				_set_tile_pixel(img, 47, x, y, Color(1.0, 1.0, 1.0, 0.95))
			else:
				var c = Color(0.45 + v.y * 0.2, 0.80 + v.y * 0.15, 0.92, 0.75)
				_set_tile_pixel(img, 47, x, y, c)

	# 48: Snow Block - Crisp powder snow with soft ambient shadows
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var n = _smooth_noise(float(x) / 4.0, float(y) / 4.0, 1601)
			var sparkle = _hash(x, y, 1602) > 0.98
			if sparkle:
				_set_tile_pixel(img, 48, x, y, Color(1.0, 1.0, 1.0, 1.0))
			else:
				var c = Color(0.88 + n * 0.12, 0.92 + n * 0.08, 0.96 + n * 0.04)
				_set_tile_pixel(img, 48, x, y, c)

	# 49: Clay - Silky smooth riverbed sediment
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var n = _smooth_noise(float(x) / 4.0, float(y) / 4.0, 1201)
			var c = Color(0.45, 0.49, 0.56) * (0.85 + n * 0.3)
			_set_tile_pixel(img, 49, x, y, c)

	# Ores: embedded gems and metallic veins with specular highlights
	_paint_ore(img, 50, Color(0.12, 0.12, 0.14), Color(0.28, 0.28, 0.32), 501, false, false) # Coal
	_paint_ore(img, 51, Color(0.85, 0.72, 0.62), Color(0.96, 0.85, 0.76), 511, true, false)  # Iron
	_paint_ore(img, 52, Color(0.98, 0.82, 0.18), Color(1.0, 0.94, 0.45), 521, true, false)   # Gold
	_paint_ore(img, 53, Color(0.22, 0.88, 0.92), Color(0.72, 0.98, 1.0), 531, false, true)   # Diamond
	_paint_ore(img, 54, Color(0.18, 0.88, 0.35), Color(0.65, 0.98, 0.72), 541, false, true)  # Emerald
	_paint_ore(img, 55, Color(0.88, 0.48, 0.28), Color(0.35, 0.75, 0.68), 551, true, false)  # Copper
	_paint_ore(img, 56, Color(0.92, 0.14, 0.14), Color(1.0, 0.45, 0.45), 561, false, true)   # Redstone
	_paint_ore(img, 57, Color(0.12, 0.28, 0.75), Color(0.95, 0.85, 0.35), 571, false, true)  # Lapis

	# 60: Moss Block - Lush velvet emerald cushion
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var n = _smooth_noise(float(x) / 3.0, float(y) / 3.0, 6001)
			var micro = _hash(x, y, 6002)
			var c = Color(0.34, 0.50, 0.18) * (0.8 + (n * 0.6 + micro * 0.4) * 0.4)
			_set_tile_pixel(img, 60, x, y, c)

	# 61: Mud - Deep rich chocolate loam with wet reflections
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var n = _smooth_noise(float(x) / 4.0, float(y) / 4.0, 6101)
			var glint = _hash(x, y, 6102) > 0.96 and n > 0.6
			if glint:
				_set_tile_pixel(img, 61, x, y, Color(0.55, 0.42, 0.35))
			else:
				_set_tile_pixel(img, 61, x, y, Color(0.24, 0.17, 0.14) * (0.8 + n * 0.4))

	# 64: Tuff - Volcanic olive-gray ash stone
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 3.5, float(y) / 3.5, 6401)
			var c = Color(0.28, 0.30, 0.26) if v.x < 0.26 else Color(0.40, 0.42, 0.38) * (0.8 + v.y * 0.4)
			_set_tile_pixel(img, 64, x, y, c)

	# 65: Deepslate - Dark stratified slate with chiseled horizontal bands
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var is_cleavage = (y % 6 == 0)
			var is_highlight = (y % 6 == 1)
			if is_cleavage:
				_set_tile_pixel(img, 65, x, y, Color(0.10, 0.11, 0.12))
			elif is_highlight:
				_set_tile_pixel(img, 65, x, y, Color(0.32, 0.34, 0.38))
			else:
				var n = _smooth_noise(float(x) / 4.0, float(y) / 2.0, 6501)
				_set_tile_pixel(img, 65, x, y, Color(0.18, 0.19, 0.22) * (0.85 + n * 0.3))

	# 70: Basalt - Columnar volcanic dark rock
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var c = Color(0.24, 0.25, 0.28) * (0.8 + _smooth_noise(float(x) / 2.0, float(y) / 5.0, 7001) * 0.4)
			_set_tile_pixel(img, 70, x, y, c)

	# 71: Andesite - Smooth volcanic neutral slate
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var n = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 7101)
			_set_tile_pixel(img, 71, x, y, Color(0.52, 0.54, 0.58) * (0.85 + n * 0.3))

	# 72: Diorite - Salt-and-pepper igneous rock
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 3.5, float(y) / 3.5, 7201)
			var micro = _hash(x, y, 7202)
			var b = (v.y * 0.6 + micro * 0.4)
			_set_tile_pixel(img, 72, x, y, Color(b, b, b * 1.05))

	# 73: Granite - Pinkish-salmon feldspar with quartz crystals
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 4.0, float(y) / 4.0, 7301)
			var c = Color(0.65, 0.44, 0.38) * (0.8 + v.y * 0.4)
			_set_tile_pixel(img, 73, x, y, c)

	# 74: Obsidian - Vitreous dark glass with purple reflections
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 4.5, float(y) / 4.5, 7401)
			var is_reflect = v.x < 0.28 and (x + y) % 2 == 0
			if is_reflect:
				_set_tile_pixel(img, 74, x, y, Color(0.35, 0.25, 0.50))
			else:
				_set_tile_pixel(img, 74, x, y, Color(0.08, 0.06, 0.12) * (0.7 + v.y * 0.5))

	# 75: Sandstone Side & 78: Sandstone Top
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var is_border = (x <= 1 or x >= 30 or y <= 1 or y >= 30)
			_set_tile_pixel(img, 78, x, y, Color(0.72, 0.65, 0.45) if is_border else Color(0.88, 0.82, 0.64))
			var band = (int(y / 5) % 4)
			var c = Color(0.85, 0.78, 0.58) * (0.9 + float(band) * 0.05)
			_set_tile_pixel(img, 75, x, y, c)

	# 77: Terracotta - Warm adobe baked clay
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var n = _smooth_noise(float(x) / 3.5, float(y) / 3.5, 7701)
			_set_tile_pixel(img, 77, x, y, Color(0.62, 0.35, 0.25) * (0.85 + n * 0.3))

static func _paint_ore(img: Image, tile_idx: int, ore_main: Color, ore_spec: Color, seed_val: int, is_metallic: bool, is_gem: bool):
	var stone_tones = [
		Color(0.30, 0.32, 0.36),
		Color(0.37, 0.40, 0.44),
		Color(0.45, 0.47, 0.52),
		Color(0.54, 0.56, 0.61)
	]
	for y in range(TILE_SIZE):
		for x in range(TILE_SIZE):
			var v = _voronoi(float(x) / 5.5, float(y) / 5.5, 301)
			var ore_v = _voronoi(float(x) / 4.0, float(y) / 4.0, seed_val)
			var is_ore = ore_v.x < 0.38 and _hash(int(x / 4), int(y / 4), seed_val + 99) > 0.45

			if is_ore:
				var is_specular = (x % 3 == 0 and y % 3 == 0) or ore_v.x < 0.15
				if is_specular:
					_set_tile_pixel(img, tile_idx, x, y, ore_spec)
				else:
					var shade = 0.85 + ore_v.y * 0.3
					_set_tile_pixel(img, tile_idx, x, y, ore_main * shade)
			else:
				var idx = int(floor(v.y * stone_tones.size()))
				_set_tile_pixel(img, tile_idx, x, y, stone_tones[idx % stone_tones.size()])

static func get_block_color(block_id: int) -> Color:
	match block_id:
		BlockRegistry.BlockType.GRASS: return Color(0.32, 0.70, 0.18)
		BlockRegistry.BlockType.DIRT: return Color(0.44, 0.23, 0.10)
		BlockRegistry.BlockType.STONE: return Color(0.54, 0.56, 0.61)
		BlockRegistry.BlockType.BEDROCK: return Color(0.14, 0.15, 0.21)
		BlockRegistry.BlockType.SAND: return Color(0.93, 0.85, 0.63)
		BlockRegistry.BlockType.GRAVEL: return Color(0.49, 0.55, 0.62)
		BlockRegistry.BlockType.OAK_LOG: return Color(0.46, 0.31, 0.19)
		BlockRegistry.BlockType.OAK_LEAVES: return Color(0.26, 0.49, 0.13)
		BlockRegistry.BlockType.GLASS: return Color(0.85, 0.95, 1.0, 0.7)
		BlockRegistry.BlockType.COAL_ORE: return Color(0.25, 0.25, 0.25)
		BlockRegistry.BlockType.IRON_ORE: return Color(0.85, 0.72, 0.62)
		BlockRegistry.BlockType.GOLD_ORE: return Color(0.98, 0.82, 0.18)
		BlockRegistry.BlockType.DIAMOND_ORE: return Color(0.22, 0.88, 0.92)
		BlockRegistry.BlockType.EMERALD_ORE: return Color(0.18, 0.88, 0.35)
		BlockRegistry.BlockType.COPPER_ORE: return Color(0.88, 0.48, 0.28)
		BlockRegistry.BlockType.REDSTONE_ORE: return Color(0.92, 0.14, 0.14)
		BlockRegistry.BlockType.LAPIS_ORE: return Color(0.12, 0.28, 0.75)
		BlockRegistry.BlockType.TORCH: return Color(1.0, 0.85, 0.2)
		BlockRegistry.BlockType.SPONGE: return Color(0.85, 0.70, 0.14)
		BlockRegistry.BlockType.WATER, BlockRegistry.BlockType.WATER_SOURCE: return Color(0.10, 0.48, 0.88, 0.82)
		BlockRegistry.BlockType.MOSS_BLOCK: return Color(0.34, 0.50, 0.18)
		BlockRegistry.BlockType.MUD: return Color(0.24, 0.17, 0.14)
		BlockRegistry.BlockType.TUFF: return Color(0.40, 0.42, 0.38)
		BlockRegistry.BlockType.DEEPSLATE: return Color(0.18, 0.19, 0.22)
		BlockRegistry.BlockType.BASALT: return Color(0.24, 0.25, 0.28)
		BlockRegistry.BlockType.ANDESITE: return Color(0.52, 0.54, 0.58)
		BlockRegistry.BlockType.DIORITE: return Color(0.80, 0.80, 0.82)
		BlockRegistry.BlockType.GRANITE: return Color(0.65, 0.44, 0.38)
		BlockRegistry.BlockType.OBSIDIAN: return Color(0.12, 0.08, 0.16)
		BlockRegistry.BlockType.SANDSTONE: return Color(0.85, 0.78, 0.58)
		BlockRegistry.BlockType.TERRACOTTA: return Color(0.62, 0.35, 0.25)
		_: return Color(0.5, 0.5, 0.5)
