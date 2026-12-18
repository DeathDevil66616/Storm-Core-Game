class_name HUD
extends CanvasLayer

signal slot_selected(index: int)
signal block_chosen_for_slot(slot_idx: int, block_id: int)

@onready var crosshair: Control = $Crosshair
@onready var hotbar_container: HBoxContainer = $HotbarContainer/HBoxContainer
@onready var block_name_label: Label = $BlockNameLabel
@onready var debug_label: Label = $DebugLabel
@onready var inventory_panel: PanelContainer = $InventoryPanel
@onready var inventory_grid: GridContainer = $InventoryPanel/MarginContainer/VBoxContainer/ScrollContainer/GridContainer

var current_slot: int = 0
var hotbar_blocks: Array = [
	BlockRegistry.BlockType.GRASS,
	BlockRegistry.BlockType.DIRT,
	BlockRegistry.BlockType.STONE,
	BlockRegistry.BlockType.OAK_LOG,
	BlockRegistry.BlockType.OAK_LEAVES,
	BlockRegistry.BlockType.SAND,
	BlockRegistry.BlockType.GLASS,
	BlockRegistry.BlockType.TORCH,
	BlockRegistry.BlockType.DIAMOND_ORE
]

var slot_panels: Array = []
var label_fade_timer: float = 0.0

func _ready():
	_setup_hotbar()
	_setup_inventory_grid()
	inventory_panel.visible = false
	update_selected_slot(0)

func _setup_hotbar():
	# Clean existing children
	for child in hotbar_container.get_children():
		child.queue_free()
	slot_panels.clear()
	
	for i in range(9):
		var panel = PanelContainer.new()
		panel.custom_minimum_size = Vector2(52, 52)
		
		# Slot background style
		var sb = StyleBoxFlat.new()
		sb.bg_color = Color(0.12, 0.12, 0.14, 0.75)
		sb.border_width_left = 2
		sb.border_width_top = 2
		sb.border_width_right = 2
		sb.border_width_bottom = 2
		sb.border_color = Color(0.3, 0.3, 0.35, 0.8)
		sb.corner_radius_top_left = 6
		sb.corner_radius_top_right = 6
		sb.corner_radius_bottom_left = 6
		sb.corner_radius_bottom_right = 6
		panel.add_theme_stylebox_override("panel", sb)
		
		var center = CenterContainer.new()
		center.set_anchors_preset(Control.PRESET_FULL_RECT)
		panel.add_child(center)
		
		var icon = ColorRect.new()
		icon.name = "Icon"
		icon.custom_minimum_size = Vector2(30, 30)
		center.add_child(icon)
		
		var num_label = Label.new()
		num_label.text = str(i + 1)
		num_label.add_theme_font_size_override("font_size", 11)
		num_label.add_theme_color_override("font_color", Color(0.85, 0.85, 0.85, 0.7))
		num_label.position = Vector2(5, 3)
		panel.add_child(num_label)
		
		hotbar_container.add_child(panel)
		slot_panels.append(panel)
		
	_refresh_hotbar_icons()

func _setup_inventory_grid():
	for child in inventory_grid.get_children():
		child.queue_free()
		
	var available_blocks = [
		BlockRegistry.BlockType.GRASS,
		BlockRegistry.BlockType.DIRT,
		BlockRegistry.BlockType.STONE,
		BlockRegistry.BlockType.BEDROCK,
		BlockRegistry.BlockType.OAK_LOG,
		BlockRegistry.BlockType.OAK_LEAVES,
		BlockRegistry.BlockType.SAND,
		BlockRegistry.BlockType.GRAVEL,
		BlockRegistry.BlockType.GLASS,
		BlockRegistry.BlockType.ICE,
		BlockRegistry.BlockType.SNOW_BLOCK,
		BlockRegistry.BlockType.TORCH,
		BlockRegistry.BlockType.SPONGE,
		BlockRegistry.BlockType.COAL_ORE,
		BlockRegistry.BlockType.IRON_ORE,
		BlockRegistry.BlockType.GOLD_ORE,
		BlockRegistry.BlockType.DIAMOND_ORE,
		BlockRegistry.BlockType.MOSS_BLOCK,
		BlockRegistry.BlockType.TUFF,
		BlockRegistry.BlockType.DEEPSLATE,
		BlockRegistry.BlockType.BASALT,
		BlockRegistry.BlockType.ANDESITE,
		BlockRegistry.BlockType.DIORITE,
		BlockRegistry.BlockType.GRANITE
	]
	
	for b_id in available_blocks:
		var def = BlockRegistry.get_def(b_id)
		if def == null:
			continue
			
		var btn = Button.new()
		btn.custom_minimum_size = Vector2(140, 48)
		btn.text = "  " + def.name
		btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
		
		var color_swatch = ColorRect.new()
		color_swatch.custom_minimum_size = Vector2(24, 24)
		color_swatch.color = TextureAtlas.get_block_color(b_id)
		color_swatch.position = Vector2(10, 12)
		btn.add_child(color_swatch)
		
		btn.pressed.connect(func(): _on_inventory_block_clicked(b_id))
		inventory_grid.add_child(btn)

func _on_inventory_block_clicked(block_id: int):
	hotbar_blocks[current_slot] = block_id
	_refresh_hotbar_icons()
	update_selected_slot(current_slot)
	emit_signal("block_chosen_for_slot", current_slot, block_id)

func _refresh_hotbar_icons():
	for i in range(slot_panels.size()):
		var panel = slot_panels[i]
		var icon = panel.find_child("Icon", true, false) as ColorRect
		if icon and i < hotbar_blocks.size():
			var b_id = hotbar_blocks[i]
			icon.color = TextureAtlas.get_block_color(b_id)

func update_selected_slot(slot_idx: int):
	current_slot = clamp(slot_idx, 0, 8)
	
	for i in range(slot_panels.size()):
		var panel = slot_panels[i]
		var sb: StyleBoxFlat = panel.get_theme_stylebox("panel").duplicate()
		if i == current_slot:
			sb.border_color = Color(1.0, 0.85, 0.2, 1.0)
			sb.border_width_left = 3
			sb.border_width_top = 3
			sb.border_width_right = 3
			sb.border_width_bottom = 3
			sb.bg_color = Color(0.2, 0.22, 0.28, 0.9)
		else:
			sb.border_color = Color(0.3, 0.3, 0.35, 0.8)
			sb.border_width_left = 2
			sb.border_width_top = 2
			sb.border_width_right = 2
			sb.border_width_bottom = 2
			sb.bg_color = Color(0.12, 0.12, 0.14, 0.75)
		panel.add_theme_stylebox_override("panel", sb)
		
	# Show block name
	var b_id = hotbar_blocks[current_slot]
	var def = BlockRegistry.get_def(b_id)
	if def:
		block_name_label.text = def.name
		block_name_label.modulate.a = 1.0
		label_fade_timer = 2.5

func get_active_block() -> int:
	if current_slot >= 0 and current_slot < hotbar_blocks.size():
		return hotbar_blocks[current_slot]
	return BlockRegistry.BlockType.GRASS

func toggle_inventory() -> bool:
	inventory_panel.visible = not inventory_panel.visible
	if inventory_panel.visible:
		crosshair.visible = false
		Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
	else:
		crosshair.visible = true
		Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	return inventory_panel.visible

func is_inventory_open() -> bool:
	return inventory_panel.visible

func update_debug_info(pos: Vector3, facing: String, target_block_name: String):
	var fps = Engine.get_frames_per_second()
	var text = "FPS: %d\n" % fps
	text += "Posição: X: %.1f, Y: %.1f, Z: %.1f\n" % [pos.x, pos.y, pos.z]
	text += "Direção: %s\n" % facing
	if target_block_name != "":
		text += "Mirando: %s\n" % target_block_name
	text += "\n[1-9 / Scroll] Selecionar Bloco\n[E] Inventário | [Esc] Liberar Mouse"
	debug_label.text = text

func _process(delta: float):
	if label_fade_timer > 0.0:
		label_fade_timer -= delta
		if label_fade_timer < 1.0:
			block_name_label.modulate.a = max(0.0, label_fade_timer)
