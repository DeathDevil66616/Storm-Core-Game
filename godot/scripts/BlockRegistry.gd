class_name BlockRegistry
extends RefCounted

## Block types enum corresponding to the voxel system
enum BlockType {
	AIR = 0,
	GRASS = 1,
	DIRT = 2,
	STONE = 3,
	BEDROCK = 4,
	SPONGE = 5,
	WATER = 6,
	WATER_SOURCE = 7,
	TORCH = 8,
	SAND = 11,
	GRAVEL = 12,
	OAK_LOG = 26,
	OAK_LEAVES = 27,
	BIRCH_LOG = 28,
	BIRCH_LEAVES = 29,
	SPRUCE_LOG = 30,
	SPRUCE_LEAVES = 31,
	ACACIA_LOG = 32,
	ACACIA_LEAVES = 33,
	JUNGLE_LOG = 34,
	JUNGLE_LEAVES = 35,
	SHORT_GRASS = 36,
	TALL_GRASS = 37,
	FERN = 38,
	LARGE_FERN = 39,
	DEAD_BUSH = 40,
	CACTUS = 41,
	SUGAR_CANE = 42,
	GLASS = 45,
	ICE = 47,
	SNOW_BLOCK = 48,
	CLAY = 49,
	COAL_ORE = 50,
	IRON_ORE = 51,
	GOLD_ORE = 52,
	DIAMOND_ORE = 53,
	EMERALD_ORE = 54,
	COPPER_ORE = 55,
	REDSTONE_ORE = 56,
	LAPIS_ORE = 57,
	MOSS_BLOCK = 60,
	MUD = 61,
	PACKED_MUD = 62,
	MUD_BRICKS = 63,
	TUFF = 64,
	DEEPSLATE = 65,
	BASALT = 70,
	ANDESITE = 71,
	DIORITE = 72,
	GRANITE = 73,
	OBSIDIAN = 74,
	SANDSTONE = 75,
	RED_SANDSTONE = 76,
	TERRACOTTA = 77
}

class BlockDef:
	var id: int
	var identifier: String
	var name: String
	var category: String
	var tile_top: int
	var tile_bottom: int
	var tile_side: int
	var is_solid: bool = true
	var is_flora: bool = false
	var is_transparent: bool = false
	var is_liquid: bool = false

	func _init(p_id: int, p_ident: String, p_name: String, p_cat: String, p_top: int, p_bottom: int, p_side: int, p_solid: bool = true, p_flora: bool = false, p_transp: bool = false, p_liquid: bool = false):
		id = p_id
		identifier = p_ident
		name = p_name
		category = p_cat
		tile_top = p_top
		tile_bottom = p_bottom
		tile_side = p_side
		is_solid = p_solid
		is_flora = p_flora
		is_transparent = p_transp
		is_liquid = p_liquid

static var _defs: Dictionary = {}
static var _id_by_identifier: Dictionary = {}

static func _static_init():
	_register(BlockDef.new(BlockType.AIR, "sc:air", "Ar", "Terrain", 0, 0, 0, false, false, true))
	_register(BlockDef.new(BlockType.GRASS, "sc:grass", "Bloco de Grama", "Terrain", 0, 2, 1))
	_register(BlockDef.new(BlockType.DIRT, "sc:dirt", "Terra", "Terrain", 2, 2, 2))
	_register(BlockDef.new(BlockType.STONE, "sc:stone", "Pedra", "Stone", 3, 3, 3))
	_register(BlockDef.new(BlockType.BEDROCK, "sc:bedrock", "Rocha Matriz", "Terrain", 4, 4, 4))
	_register(BlockDef.new(BlockType.SPONGE, "sc:sponge", "Esponja", "Utility", 5, 5, 5))
	_register(BlockDef.new(BlockType.WATER, "sc:water", "Água", "Nature", 14, 14, 14, false, false, true, true))
	_register(BlockDef.new(BlockType.WATER_SOURCE, "sc:water_source", "Fonte de Água", "Nature", 14, 14, 14, false, false, true, true))
	_register(BlockDef.new(BlockType.TORCH, "sc:torch", "Tocha", "Utility", 6, 6, 6, false, true, true))
	_register(BlockDef.new(BlockType.SAND, "sc:sand", "Areia", "Terrain", 11, 11, 11))
	_register(BlockDef.new(BlockType.GRAVEL, "sc:gravel", "Cascalho", "Terrain", 12, 12, 12))
	_register(BlockDef.new(BlockType.OAK_LOG, "sc:oak_log", "Tronco de Carvalho", "Wood", 21, 21, 20))
	_register(BlockDef.new(BlockType.OAK_LEAVES, "sc:oak_leaves", "Folhas de Carvalho", "Wood", 22, 22, 22, true, false, true))
	_register(BlockDef.new(BlockType.GLASS, "sc:glass", "Vidro", "Utility", 45, 45, 45, true, false, true))
	_register(BlockDef.new(BlockType.ICE, "sc:ice", "Gelo", "Nature", 47, 47, 47, true, false, true))
	_register(BlockDef.new(BlockType.SNOW_BLOCK, "sc:snow_block", "Bloco de Neve", "Nature", 48, 48, 48))
	_register(BlockDef.new(BlockType.MOSS_BLOCK, "sc:moss_block", "Bloco de Musgo", "Nature", 60, 60, 60))
	_register(BlockDef.new(BlockType.TUFF, "sc:tuff", "Tufo", "Stone", 64, 64, 64))
	_register(BlockDef.new(BlockType.DEEPSLATE, "sc:deepslate", "Ardósia Profunda", "Stone", 65, 65, 65))
	_register(BlockDef.new(BlockType.BASALT, "sc:basalt", "Basalto", "Stone", 70, 70, 70))
	_register(BlockDef.new(BlockType.ANDESITE, "sc:andesite", "Andesito", "Stone", 71, 71, 71))
	_register(BlockDef.new(BlockType.DIORITE, "sc:diorite", "Diorito", "Stone", 72, 72, 72))
	_register(BlockDef.new(BlockType.GRANITE, "sc:granite", "Granito", "Stone", 73, 73, 73))
	_register(BlockDef.new(BlockType.SHORT_GRASS, "sc:short_grass", "Grama Baixa", "Foliage", 36, 36, 36, false, true, true))
	_register(BlockDef.new(BlockType.TALL_GRASS, "sc:tall_grass", "Grama Alta", "Foliage", 37, 37, 37, false, true, true))
	_register(BlockDef.new(BlockType.FERN, "sc:fern", "Samambaia", "Foliage", 38, 38, 38, false, true, true))
	_register(BlockDef.new(BlockType.LARGE_FERN, "sc:large_fern", "Samambaia Grande", "Foliage", 39, 39, 39, false, true, true))
	_register(BlockDef.new(BlockType.DEAD_BUSH, "sc:dead_bush", "Arbusto Seco", "Foliage", 40, 40, 40, false, true, true))
	_register(BlockDef.new(BlockType.CACTUS, "sc:cactus", "Cacto", "Nature", 81, 81, 41))
	_register(BlockDef.new(BlockType.SUGAR_CANE, "sc:sugar_cane", "Cana de Açúcar", "Nature", 42, 42, 42, false, true, true))
	_register(BlockDef.new(BlockType.CLAY, "sc:clay", "Argila", "Terrain", 49, 49, 49))
	_register(BlockDef.new(BlockType.COAL_ORE, "sc:coal_ore", "Minério de Carvão", "Ores", 50, 50, 50))
	_register(BlockDef.new(BlockType.IRON_ORE, "sc:iron_ore", "Minério de Ferro", "Ores", 51, 51, 51))
	_register(BlockDef.new(BlockType.GOLD_ORE, "sc:gold_ore", "Minério de Ouro", "Ores", 52, 52, 52))
	_register(BlockDef.new(BlockType.DIAMOND_ORE, "sc:diamond_ore", "Minério de Diamante", "Ores", 53, 53, 53))
	_register(BlockDef.new(BlockType.EMERALD_ORE, "sc:emerald_ore", "Minério de Esmeralda", "Ores", 54, 54, 54))
	_register(BlockDef.new(BlockType.COPPER_ORE, "sc:copper_ore", "Minério de Cobre", "Ores", 55, 55, 55))
	_register(BlockDef.new(BlockType.REDSTONE_ORE, "sc:redstone_ore", "Minério de Redstone", "Ores", 56, 56, 56))
	_register(BlockDef.new(BlockType.LAPIS_ORE, "sc:lapis_ore", "Minério de Lápis-Lazúli", "Ores", 57, 57, 57))
	_register(BlockDef.new(BlockType.MUD, "sc:mud", "Lama", "Terrain", 61, 61, 61))
	_register(BlockDef.new(BlockType.PACKED_MUD, "sc:packed_mud", "Lama Compactada", "Terrain", 62, 62, 62))
	_register(BlockDef.new(BlockType.MUD_BRICKS, "sc:mud_bricks", "Tijolos de Lama", "Building", 63, 63, 63))
	_register(BlockDef.new(BlockType.OBSIDIAN, "sc:obsidian", "Obsidiana", "Stone", 74, 74, 74))
	_register(BlockDef.new(BlockType.SANDSTONE, "sc:sandstone", "Arenito", "Stone", 78, 78, 75))
	_register(BlockDef.new(BlockType.RED_SANDSTONE, "sc:red_sandstone", "Arenito Vermelho", "Stone", 79, 79, 76))
	_register(BlockDef.new(BlockType.TERRACOTTA, "sc:terracotta", "Terracota", "Building", 77, 77, 77))
	_register(BlockDef.new(BlockType.BIRCH_LOG, "sc:birch_log", "Tronco de Bétula", "Wood", 82, 82, 28))
	_register(BlockDef.new(BlockType.BIRCH_LEAVES, "sc:birch_leaves", "Folhas de Bétula", "Wood", 29, 29, 29, true, false, true))
	_register(BlockDef.new(BlockType.SPRUCE_LOG, "sc:spruce_log", "Tronco de Pinheiro", "Wood", 83, 83, 30))
	_register(BlockDef.new(BlockType.SPRUCE_LEAVES, "sc:spruce_leaves", "Folhas de Pinheiro", "Wood", 31, 31, 31, true, false, true))
	_register(BlockDef.new(BlockType.ACACIA_LOG, "sc:acacia_log", "Tronco de Acácia", "Wood", 84, 84, 32))
	_register(BlockDef.new(BlockType.ACACIA_LEAVES, "sc:acacia_leaves", "Folhas de Acácia", "Wood", 33, 33, 33, true, false, true))
	_register(BlockDef.new(BlockType.JUNGLE_LOG, "sc:jungle_log", "Tronco da Selva", "Wood", 85, 85, 34))
	_register(BlockDef.new(BlockType.JUNGLE_LEAVES, "sc:jungle_leaves", "Folhas da Selva", "Wood", 35, 35, 35, true, false, true))

static func _register(bdef: BlockDef):
	_defs[bdef.id] = bdef
	_id_by_identifier[bdef.identifier] = bdef.id

static func get_def(block_id: int) -> BlockDef:
	return _defs.get(block_id, null)

static func get_id_by_identifier(identifier: String) -> int:
	var clean = identifier.strip_edges().to_lower()
	if not clean.begins_with("sc:"):
		clean = "sc:" + clean
	return _id_by_identifier.get(clean, BlockType.AIR)

static func is_solid(block_id: int) -> bool:
	var d = get_def(block_id)
	return d != null and d.is_solid

static func is_transparent(block_id: int) -> bool:
	if block_id == BlockType.AIR:
		return true
	var d = get_def(block_id)
	return d != null and d.is_transparent
