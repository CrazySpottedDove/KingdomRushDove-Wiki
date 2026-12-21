# 插件配置

本章讲解 `${entry}_config.lua`（插件配置文件）的写法、界面元数据与更新时的合并规则。

## 两个 config 的区别

插件目录下有两个名字里带 `config` 的文件，职责完全不同：

| 文件 | 位置 | 职责 | 谁来改 |
|------|------|------|--------|
| `config.lua` | 插件根目录 | 插件元数据：名称、版本、作者、分类等 | 插件作者，玩家不改 |
| `${entry}_config.lua` | 插件根目录 | 插件参数：玩家可调的数值、开关 | 玩家在插件管理器中改 |

- 元数据字段见 [插件开发文档](/wiki/plugin_guide) 的「插件元数据文件」一节。
- 配置文件是**可选**的：没有 `${entry}_config.lua` 时，插件管理器中不会出现「配置」按钮。
- 文件名必须是 `${entry}_config.lua`（`${entry}` 换成你自己的 entry），否则本体识别不到。

## 基本格式

配置文件就是一个返回 table 的 Lua 文件：

```lua
-- ${entry}_config.lua
return {
	-- 可调参数：数字、布尔值、字符串、扁平数组
	attack_cooldown = 1,
	use_damage_true = false,
	damage_type = "physical",
	attack_damages = {
		50,
		100,
		150,
	},

	-- 保留字段：字段名 → 显示名称
	key_label_map = {
		attack_cooldown = "普攻冷却时间（秒）",
		use_damage_true = "造成真实伤害",
		damage_type = "伤害类型",
		attack_damages = "普攻各级伤害",
	},

	-- 保留字段：显示顺序（可选）
	key_order_list = {
		"attack_cooldown",
		"attack_damages",
		"damage_type",
		"use_damage_true",
	},
}
```

参数支持下列类型：

| 类型 | 编辑器表现 | 示例 |
|------|-----------|------|
| `number` | 数值输入 | `attack_cooldown = 1` |
| `boolean` | 开关 | `use_damage_true = false` |
| `string` | 文本输入 | `damage_type = "physical"` |
| 扁平数组 | 每项一行的输入列表 | `attack_damages = { 50, 100, 150 }` |

数组请写成**连续的一维数组**，元素使用数字、布尔值或字符串；嵌套 table 不是受支持的写法，本体不会把它当作可编辑项来渲染。

## 保留字段

- `key_label_map`（可选）提供字段的显示名称。标签可以是字符串或语言映射表。只用基本格式时，每个要显示的参数都需要登记标签。
- `key_order_list`（可选）为基本配置项指定显示顺序。提供列表时，基本配置项须同时列在这里并有标签；省略时，本体按显示标签排序。`__config_ui` 可以另外安排字段的显示位置。
- `__config_ui`（可选）提供字段标签、说明、候选值、顺序和分组。本体 `2.1.2.0` 已支持这一字段。
- `__default_config` 由本体自动维护，记录插件的默认参数，用于「重置」与插件更新时的配置合并。

## 用 `__config_ui` 定制配置面板

`__config_ui` 与参数值放在同一个 Lua 表里。下面的配置将开关放在顶部，将伤害类型和各级伤害放进可切换的「战斗」和「数值」分类。

```lua
-- ${entry}_config.lua
return {
	use_damage_true = false,
	damage_type = "physical",
	attack_damages = { 50, 100, 150 },

	__config_ui = {
		fields = {
			use_damage_true = {
				label = { ["zh-Hans"] = "造成真实伤害", en = "Deal true damage" },
			},
			damage_type = {
				label = { ["zh-Hans"] = "伤害类型", en = "Damage type" },
				description = {
					["zh-Hans"] = "设置普攻使用的伤害类型。",
					en = "Sets the damage type for basic attacks.",
				},
				choices = {
					{ value = "physical", label = { ["zh-Hans"] = "物理", en = "Physical" } },
					{ value = "magical", label = { ["zh-Hans"] = "魔法", en = "Magical" } },
				},
			},
			attack_damages = {
				label = { ["zh-Hans"] = "普攻各级伤害", en = "Attack damage per level" },
			},
		},
		order = { "use_damage_true", { group = "combat_settings" } },
		groups = {
			combat_settings = {
				{ title = { ["zh-Hans"] = "战斗", en = "Combat" }, keys = { "damage_type" } },
				{ title = { ["zh-Hans"] = "数值", en = "Stats" }, keys = { "attack_damages" } },
			},
		},
	},
}
```

| 接口 | 用法 |
|------|------|
| `fields.<字段名>.label` | 字段标签，优先于 `key_label_map`。两处都省略时，通过 `fields`、`order` 或 `groups` 登记的字段以参数名为标签。 |
| `fields.<字段名>.description` | 在配置项下方显示说明文字。数值的建议范围可以写在这里，界面会按普通数值输入处理。 |
| `fields.<字段名>.choices` | 为 `number` 或 `string` 参数显示候选按钮。列表元素可直接写值（如 `{ 1, 2, 3 }`），也可写 `{ value = ..., label = ... }`。请让候选值与参数类型一致，选中后保存的是 `value`。如果当前值已从候选列表移除，界面会额外显示该值，玩家仍可切换到新候选项。 |
| `order` | 由字段名和 `{ group = "分组标识" }` 组成的数组，按数组顺序排布。其后的普通项由 `key_order_list` 补齐，省略旧列表时按显示标签补齐。 |
| `groups.<分组标识>` | 分类数组。每项用 `title` 指定按钮标题，用 `keys` 列出字段，用 `groups` 列出子分类，两者可以同时使用。同一字段可加入多个分类。即使字段也列在 `order` 里，仍由分组决定它的位置。 |

在 `order` 中安排的分组保留分类与 `keys` 的声明顺序。其余命名分组放在普通项之后，按分组标识排序，组内按显示标题和标签排序。也可以直接在 `groups` 的数组部分写 `{ keys = { ... } }`，把这些字段顺序排在显式 `order` 之后，无需分类按钮。

所有标签、说明、候选按钮文案和分类标题均可用字符串或语言映射表。语言映射按当前语言、游戏默认语言（`zh-Hans`）、语言键字典序的第一项依次回退。给旧版游戏提供配置界面时，可同时保留字符串形式的 `key_label_map` 和所需的 `key_order_list`。

### 嵌套分组

按塔型、具体防御塔和数值类别逐层筛选时，只需给顶层分组取一个标识（如 `towers`）。分类内的 `groups` 直接填写分类数组，可以继续嵌套。参数值仍放在配置表顶层，插件照常用 `config.ranger_price` 读取价格。

```lua
return {
	ranger_enabled = true,
	ranger_price = 230,
	ranger_poison = { 10, 20, 30 },
	sniper_price = 250,
	fire_price = 260,
	__config_ui = {
		order = { { group = "towers" } },
		groups = {
			towers = {
				{
					title = "箭塔",
					groups = {
						{
							title = "游侠",
							keys = { "ranger_enabled" },
							groups = {
								{ title = "基础数值", keys = { "ranger_price" } },
								{ title = "技能数值", keys = { "ranger_poison" } },
							},
						},
						{ title = "火枪", keys = { "sniper_price" } },
					},
				},
				{ title = "法师塔", groups = {
					{ title = "火法师", keys = { "fire_price" } },
				} },
			},
		},
	},
}
```

每层默认选中显示顺序中的第一个非空分类，不再提供「全部」按钮。打开示例面板时，选中的是「箭塔 → 游侠 → 基础数值」。

- 切换到「技能数值」可编辑 `ranger_poison`。父分类的公共开关 `ranger_enabled` 在两个分类下都可见。同一字段在当前路径上重复列出时只显示一次。
- 选择「火枪」后只显示 `sniper_price`。火枪没有子分类，因此第三排按钮会隐藏。在同一面板内切回「游侠」，仍会选中「技能数值」。
- 如果一个分类及其所有子分类都没有可用字段，面板会跳过该分类。上面的排序规则适用于每一层。

## 在插件中读取配置

配置文件位于插件根目录，require 时写 `${entry}.` 前缀：

```lua
local config = require("${entry}.${entry}_config")

function hook:init(mod_data)
	self.attack_cooldown = config.attack_cooldown
end
```

`${entry}.` 前缀是必须的：插件目录下独有的文件在 `require` 时都要加这个前缀，否则不同插件里的同名文件会互相冲突。

## 更新时的合并规则

玩家改过配置后，插件更新**不会**把玩家的设置冲掉：

- 插件新版本自带的 `${entry}_config.lua` 会与玩家本地配置合并。
- 玩家改过的字段保留玩家的值。
- 玩家没改过（仍等于旧默认值）的字段，采用新版本的默认值。
- 玩家本地新增、而新版本没有的字段保留。
- 新版本新增的字段直接补进来。
- `__config_ui` 随插件版本更新，采用新包中的定义。新包省略该字段时，旧定义会移除。
- 判断「玩家有没有改过」依赖 `__default_config`；老插件没有这个记录时，本体退化为「保留本地值、只补新增字段」。

## 约定与注意事项

- 配置文件里**只放玩家该调的东西**。层级门槛、特例名单、尺寸上限这类实现常量，放在插件模块顶部，不要让玩家来背。
- 字段名用 `snake_case`。`fields`、`order` 和 `groups` 引用的字段需要在配置表中有实际值，包括值为 `false` 的开关。
- 字段类型尽量保持稳定。升级后，玩家修改过的值可能仍是旧类型，读取时应兼容已发布的配置格式。
- 在配置面板点「应用」会暂存修改。再到插件管理器点「应用」才会写盘，并按热重载规则处理配置变更。详见 [🔥 热重载](/wiki/plugin_guide/hot_reload)。
