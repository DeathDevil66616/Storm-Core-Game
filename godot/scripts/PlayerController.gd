class_name PlayerController
extends CharacterBody3D

@export var walk_speed: float = 4.317
@export var sprint_speed: float = 5.612
@export var jump_velocity: float = 8.5
@export var mouse_sensitivity: float = 0.002
@export var reach_distance: float = 5.0
@export var hud_path: NodePath

@onready var camera_pivot: Node3D = $CameraPivot
@onready var camera_3d: Camera3D = $CameraPivot/Camera3D
@onready var ray_cast: RayCast3D = $CameraPivot/Camera3D/RayCast3D

var gravity: float = 24.0
var selected_block: int = BlockRegistry.BlockType.GRASS
var chunk_manager: ChunkManager
var hud: HUD = null

func _ready():
	Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)
	chunk_manager = get_tree().get_first_node_in_group("chunk_manager")
	
	if hud_path:
		hud = get_node_or_null(hud_path)
	if hud == null:
		hud = get_tree().get_first_node_in_group("hud")
		
	if hud:
		selected_block = hud.get_active_block()
		hud.block_chosen_for_slot.connect(_on_hud_block_chosen)

func _on_hud_block_chosen(_slot_idx: int, block_id: int):
	selected_block = block_id

func _input(event):
	# If inventory is open, do not process camera rotation or world interaction
	var inv_open = (hud != null and hud.is_inventory_open())
	
	# Key 'E' toggles inventory
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_E:
			if hud:
				hud.toggle_inventory()
				selected_block = hud.get_active_block()
			return
			
		# Number keys 1-9 for hotbar slots
		if not inv_open and event.keycode >= KEY_1 and event.keycode <= KEY_9:
			var slot_idx = event.keycode - KEY_1
			if hud:
				hud.update_selected_slot(slot_idx)
				selected_block = hud.get_active_block()
			return

	# Mouse wheel for hotbar scrolling
	if not inv_open and event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			if hud:
				var next_slot = (hud.current_slot - 1 + 9) % 9
				hud.update_selected_slot(next_slot)
				selected_block = hud.get_active_block()
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			if hud:
				var next_slot = (hud.current_slot + 1) % 9
				hud.update_selected_slot(next_slot)
				selected_block = hud.get_active_block()

	if inv_open:
		if event.is_action_pressed("ui_cancel"):
			hud.toggle_inventory()
			selected_block = hud.get_active_block()
		return

	if event is InputEventMouseMotion and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		rotate_y(-event.relative.x * mouse_sensitivity)
		camera_pivot.rotate_x(-event.relative.y * mouse_sensitivity)
		camera_pivot.rotation.x = clamp(camera_pivot.rotation.x, deg_to_rad(-89), deg_to_rad(89))
		
	if event.is_action_pressed("ui_cancel"):
		if Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
			Input.set_mouse_mode(Input.MOUSE_MODE_VISIBLE)
		else:
			Input.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)

	if event.is_action_pressed("break_block") and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		_break_target_block()
		
	if event.is_action_pressed("place_block") and Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:
		_place_target_block()

func _physics_process(delta: float):
	var inv_open = (hud != null and hud.is_inventory_open())
	
	if not is_on_floor():
		velocity.y -= gravity * delta

	if not inv_open and Input.is_action_just_pressed("jump") and is_on_floor():
		velocity.y = jump_velocity

	var is_sprinting = Input.is_action_pressed("sprint") and not inv_open
	var current_speed = sprint_speed if is_sprinting else walk_speed

	var input_dir = Vector2.ZERO
	if not inv_open:
		input_dir = Input.get_vector("move_left", "move_right", "move_forward", "move_backward")
		
	var direction = (transform.basis * Vector3(input_dir.x, 0, input_dir.y)).normalized()
	
	if direction != Vector3.ZERO:
		velocity.x = direction.x * current_speed
		velocity.z = direction.z * current_speed
	else:
		velocity.x = move_toward(velocity.x, 0, current_speed)
		velocity.z = move_toward(velocity.z, 0, current_speed)

	move_and_slide()

func _process(_delta: float):
	if hud:
		var facing = _get_facing_direction()
		var target_name = _get_target_block_name()
		hud.update_debug_info(global_position, facing, target_name)

func _get_facing_direction() -> String:
	var yaw_deg = fposmod(rad_to_deg(rotation.y), 360.0)
	if yaw_deg >= 315 or yaw_deg < 45:
		return "Norte (-Z)"
	elif yaw_deg >= 45 and yaw_deg < 135:
		return "Oeste (-X)"
	elif yaw_deg >= 135 and yaw_deg < 225:
		return "Sul (+Z)"
	else:
		return "Leste (+X)"

func _get_target_block_name() -> String:
	if not ray_cast.is_colliding():
		return ""
	var hit_pos = ray_cast.get_collision_point()
	var normal = ray_cast.get_collision_normal()
	var block_pos = (hit_pos - normal * 0.5).floor()
	var bx = int(block_pos.x)
	var by = int(block_pos.y)
	var bz = int(block_pos.z)
	
	var cx = int(floor(float(bx) / Chunk.CHUNK_SIZE_X))
	var cz = int(floor(float(bz) / Chunk.CHUNK_SIZE_Z))
	var lx = posmod(bx, Chunk.CHUNK_SIZE_X)
	var lz = posmod(bz, Chunk.CHUNK_SIZE_Z)
	
	if chunk_manager and chunk_manager.chunks.has(Vector2i(cx, cz)):
		var chunk = chunk_manager.chunks[Vector2i(cx, cz)]
		var b_id = chunk.get_block(lx, by, lz)
		var def = BlockRegistry.get_def(b_id)
		if def:
			return "%s (X:%d, Y:%d, Z:%d)" % [def.name, bx, by, bz]
	return ""

func _break_target_block():
	if not ray_cast.is_colliding():
		return
	var hit_pos = ray_cast.get_collision_point()
	var normal = ray_cast.get_collision_normal()
	var block_pos = (hit_pos - normal * 0.5).floor()
	var bx = int(block_pos.x)
	var by = int(block_pos.y)
	var bz = int(block_pos.z)
	
	if by <= WorldGenerator.BEDROCK_Y:
		return # Cannot break bedrock
		
	if chunk_manager:
		chunk_manager.set_world_block(bx, by, bz, BlockRegistry.BlockType.AIR)

func _place_target_block():
	if not ray_cast.is_colliding():
		return
		
	if hud:
		selected_block = hud.get_active_block()
		
	var hit_pos = ray_cast.get_collision_point()
	var normal = ray_cast.get_collision_normal()
	var block_pos = (hit_pos + normal * 0.5).floor()
	var bx = int(block_pos.x)
	var by = int(block_pos.y)
	var bz = int(block_pos.z)
	
	# Check if placement collides with player AABB
	var p_min = global_position - Vector3(0.3, 0.0, 0.3)
	var p_max = global_position + Vector3(0.3, 1.8, 0.3)
	var b_min = Vector3(bx, by, bz)
	var b_max = Vector3(bx + 1, by + 1, bz + 1)
	
	var overlaps = (p_min.x < b_max.x and p_max.x > b_min.x and
					p_min.y < b_max.y and p_max.y > b_min.y and
					p_min.z < b_max.z and p_max.z > b_min.z)
	if overlaps:
		return
		
	if chunk_manager:
		chunk_manager.set_world_block(bx, by, bz, selected_block)
