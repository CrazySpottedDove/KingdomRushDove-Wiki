# 自制关卡地图制作

从地图编辑器的「创建插件地图」开始，用 `demon_valley` 作为示例 entry。编辑器会生成插件入口、配置、关卡数据、空路径、初始网格、战役波次和波次配置。下面的封面、图集、英雄与钢铁模式文件按需添加。

制作多关战役见[添加代际](/wiki/plugin_guide/generations)。

## 目录结构

```tree
demon_valley/
├── config.lua                        # 插件元数据（category = "level"）
├── demon_valley.lua                  # 插件入口（保持最简即可）
├── README.md                         # 地图介绍（管理器详情页展示）
├── cover.png                         # 商店封面（可选）
├── assets/images/                    # 插件自带纹理
│   ├── demon_valley_bg.dds
│   ├── demon_valley_bg.astc
│   └── go_demon_valley.lua           # 纹理组描述文件
└── data/
    ├── levels/
    │   ├── demon_valley.lua          # 关卡脚本（init / update）
    │   ├── demon_valley_data.lua     # 关卡数据（实体、地形、规则）
    │   ├── demon_valley_metadata.lua # 关卡元数据（缩略图、音乐、分类）
    │   ├── demon_valley_grid.lua     # 建造网格
    │   └── demon_valley_paths.lua    # 敌人路径
    ├── waves/
    │   ├── demon_valley_waves_campaign.lua  # 战役出怪（必需）
    │   ├── demon_valley_waves_heroic.lua    # 英雄模式出怪（可选）
    │   └── demon_valley_waves_iron.lua      # 钢铁模式出怪（可选）
    └── waveconfigs/
        ├── demon_valley_waves_campaign_config.lua
        ├── demon_valley_waves_heroic_config.lua
        └── demon_valley_waves_iron_config.lua
```

## 一、插件元数据 config.lua

```lua
return {
	name = "恶魔山谷",
	entry = "demon_valley", -- 唯一标识，也是地图代码名
	version = "1.3",
	desc = "将军！我们的哨兵发现，维兹南的一支残部在恶魔山谷中集结……",
	url = "",
	by = "your_account",
	category = "level", -- 关卡类插件，插件地图列表以此识别
	enabled = true,     -- 必须启用才会被扫描
	priority = 0,
}
```

「插件地图」列出已加载且 `category = "level"`、带战役波次文件的插件。启用后点击「应用」，按提示完成加载。

## 二、插件入口 demon_valley.lua

编辑器生成的入口适用于纯地图。添加全局钩子后，按[热重载](/wiki/plugin_guide/hot_reload)的方式配对撤销。

```lua
local hook = {}

function hook:init(plugin_data)
	self.plugin_data = plugin_data
end

-- 热加载：模块是全新实例，直接复用 init 即可
hook.reload = hook.init

function hook:unload(plugin_data)
	self.plugin_data = nil
end

return hook
```

## 三、关卡脚本 data/levels/demon_valley.lua

关卡脚本定义 `init` 与 `update` 两个方法：

- `level:init(store)` 在本关 `required_templates` 加载后、难度调整前执行。关卡专用模板填写完整模块路径，例如 `"demon_valley.templates.stage"`。
- `level:update(store)`：以协程运行的标准循环——插入选中的英雄，并等待所有波次结束、敌人清空。

```lua
local LU = require("level_utils")
local level = {}

function level:init(store)
	local E = require("entity_db")

	local tt = E:get_template("enemy_demon_wolf")
	tt.dodge.chance = 0.75
end

function level:update(store)
	if store.selected_hero then
		LU.insert_hero(store)
	end
	while not store.waves_finished or LU.has_alive_enemies(store) do
		coroutine.yield()
	end
end

return level
```

## 四、关卡数据 demon_valley_data.lua

```lua
local v = require("lib.klua.vector").v
return {
	entities_list = {
		-- 塔位：template 为塔座样式，pos 为世界坐标
		{ pos = v(713, 195), template = "tower_holder_wasteland",
		  ["tower.default_rally_pos"] = v(801, 255), ["tower.holder_id"] = "170",
		  ["tower.terrain_style"] = "tower_holder_wasteland", ["ui.nav_mesh_id"] = "170" },
		-- 出怪点：path_id 关联路径编号
		{ pos = v(-85, 608), template = "editor_wave_flag", ["editor.path_id"] = 1, ["editor.r"] = 3.14, ["editor.len"] = 180 },
		-- 防守点（敌方终点）
		{ pos = v(1120, 499), template = "decal_defend_point", ["editor.exit_id"] = 1 },
		-- 背景图：render.sprites[1].name 指向插件纹理组中的精灵
		{ pos = v(512, 384), template = "decal_background",
		  ["render.sprites[1].name"] = "demon_valley_bg", ["render.sprites[1].z"] = 1000 },
	},
	invalid_path_ranges = {},
	level_mode_overrides = {
		{},
		{},
		{ locked_towers = { "tower_build_barrack" } }, -- 钢铁模式锁兵营
	},
	level_terrain_style = "tower_holder_wasteland",
	locked_hero = false,
	max_upgrade_level = 6,
	nav_mesh = {
		[160] = {}, [162] = {}, -- 塔位导航网格（地图编辑器生成）
	},
	plugin_required_textures = {
		go_demon_valley = { path = "demon_valley/assets/images", use_bytecode = false },
	},
	plugin_required_sounds = {},
	required_textures = { "go_enemies_wastelands", "go_enemies_torment", "go_stages_rotten_torment" },
	required_sounds = { "music_stage20" },
	required_exoskeletons = {},
}
```

主要字段：

| 字段 | 说明 |
| ---- | ---- |
| `entities_list` | 关卡实体列表：塔位（`tower_holder_*`）、出怪点（`editor_wave_flag`）、防守点（`decal_defend_point`）、旗帜（`decal_defense_flag`）、背景（`decal_background`）等。每个实体由 `template` + `pos` + 若干带点号的覆盖属性组成 |
| `level_terrain_style` | 塔座样式，如 `tower_holder_wasteland`（荒原）、`tower_holder_grass`（草地） |
| `max_upgrade_level` | 科技上限（恶魔山谷为 6） |
| `locked_hero` | 是否禁用英雄 |
| `level_mode_overrides` | 各模式覆盖：`[2]` 英雄模式、`[3]` 钢铁模式；钢铁模式可 `locked_towers` 锁塔 |
| `nav_mesh` | 塔位导航网格（由地图编辑器生成） |
| `required_textures` / `required_sounds` | 引用的本体资源组（敌人贴图、场景、音乐等） |
| `plugin_required_textures` | 插件自带纹理组注册：`组名 = { path = "<entry>/assets/images", use_bytecode = false }` |
| `plugin_required_sounds` | 插件自带音效组注册 |

## 五、关卡元数据 demon_valley_metadata.lua

```lua
return {
	thumbnail_sprite = nil,                    -- 缩略图：本体精灵名（与 thumbnail 二选一）
	thumbnail = "assets/images/demon_valley_bg.dds", -- 缩略图：插件内文件路径（相对插件根目录）
	battle_music = "MusicBattle_20",           -- 战斗音乐
	battle_prep_music = "MusicBattlePrep_20",  -- 备战音乐
	category = "normal",                       -- 分类：normal（常规）/ challenge（挑战）/ creative（整活）
}
```

缩略图会在插件地图卡片与选关界面展示，支持 `.dds` / `.astc` / `.png` / `.jpg`。

## 六、建造网格与敌人路径

- `demon_valley_grid.lua` 保存地形矩阵和原点，影响单位移动及落点判断。
- `demon_valley_paths.lua`：敌人行进路线（贝塞尔曲线 + 连接关系），包含 `connections` / `curves` / `paths` / `active` 四个部分。

这两个文件强烈建议通过**游戏内置的地图编辑器**绘制生成（主界面 → 选项面板 → 「地图编辑器」），不要手写。

## 七、波次与波次配置

- `data/waves/<entry>_waves_campaign.lua`：实际出怪数据（游戏运行时读取）。`campaign` 文件是**必需**的——插件地图列表要求存在该文件；`heroic` / `iron` 文件可选，存在时选关界面会显示对应模式标签。
- `data/waveconfigs/<entry>_waves_<mode>_config.lua`：波次策划配置，地图编辑器的波次工具用它生成具体的出怪文件。

```lua
-- data/waves/demon_valley_waves_campaign.lua（节选）
return {
	cash = 1000, -- 初始金币
	groups = {
		{
			interval = 990, -- 本组与下一组出怪的间隔（帧）
			waves = {
				{
					delay = 0,          -- 组内延迟（帧）
					path_index = 1,     -- 出怪路径编号
					spawns = {
						{
							creep = "enemy_demon", -- 敌人模板名
							max = 6,              -- 数量
							interval = 43,        -- 出怪间隔（帧）
							interval_next = 15,   -- 本组出完后的间隔（帧）
							path = 1,
							fixed_sub_path = 0,   -- 子路径，0 为随机
						},
					},
				},
			},
		},
	},
}
```

## 八、纹理资源

地图背景等自用图片放在 `assets/images/` 下（推荐 `.dds` / `.astc` 格式），并用一个纹理组文件描述：

```lua
-- assets/images/go_demon_valley.lua
return {
	demon_valley_bg = {
		a_name = "demon_valley_bg.dds", -- 图集文件名
		size = { 1920, 1080 },
		trim = { 0, 0, 0, 0 },
		a_size = { 1920, 1080 },
		f_quad = { 0, 0, 1920, 1080 },
		alias = {},
	},
}
```

然后在关卡数据的 `plugin_required_textures` 中注册该组（见第四节），背景实体用 `["render.sprites[1].name"] = "demon_valley_bg"` 引用。

## 保存和试玩

1. 在编辑器里画出路径 1，设置地形、出怪点、终点、塔位和背景。塔位由 `entities_list` 的塔座决定，网格定义地形和通行区域。
2. 在波次工具里生成并保存战役出怪。初始战役文件的 `groups` 为空，先用一组哥布林检查路径。对局优先加载可用的同名 TSV，再读 Lua。地图列表按 Lua 文件判断可用模式。
3. 大地图按 **F3**，启用插件并应用。打开「插件地图」，核对缩略图和模式，检查第一波、漏怪扣血和最后一波结算。
4. 在 `config.lua` 中把作者改为自己的账号，按[发布流程](/wiki/plugin_guide/developer)打包。
