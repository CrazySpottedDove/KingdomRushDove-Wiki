# Plugin Configuration

This chapter covers the format of `${entry}_config.lua`, its UI metadata, and how the game merges settings on update.

## Two kinds of config

A plugin directory contains two files whose names include `config`, with completely different jobs:

| File | Location | Purpose | Who edits it |
|------|----------|---------|--------------|
| `config.lua` | plugin root | Plugin metadata: name, version, author, category, etc. | The plugin author; players never touch it |
| `${entry}_config.lua` | plugin root | Plugin parameters: numbers and toggles players can tune | Players, from the plugin manager |

- For metadata fields see the "Plugin metadata file" section of the [Plugin Development Guide](/wiki/plugin_guide).
- The configuration file is **optional**: without `${entry}_config.lua` there is no config button in the plugin manager.
- The file name must be `${entry}_config.lua` (replace `${entry}` with your own entry), otherwise the game will not find it.

## Basic format

The configuration file is simply a Lua file returning a table:

```lua
-- ${entry}_config.lua
return {
	-- Tunable parameters: numbers, booleans, strings, flat arrays
	attack_cooldown = 1,
	use_damage_true = false,
	damage_type = "physical",
	attack_damages = {
		50,
		100,
		150,
	},

	-- Reserved field: parameter name → display label
	key_label_map = {
		attack_cooldown = "Attack cooldown (seconds)",
		use_damage_true = "Deal true damage",
		damage_type = "Damage type",
		attack_damages = "Attack damage per level",
	},

	-- Reserved field: display order (optional)
	key_order_list = {
		"attack_cooldown",
		"attack_damages",
		"damage_type",
		"use_damage_true",
	},
}
```

Supported value types:

| Type | Editor | Example |
|------|--------|---------|
| `number` | numeric input | `attack_cooldown = 1` |
| `boolean` | toggle | `use_damage_true = false` |
| `string` | text input | `damage_type = "physical"` |
| flat array | one input row per element | `attack_damages = { 50, 100, 150 }` |

Arrays must be **contiguous and one-dimensional**, with number, boolean or string elements. Nested tables are not supported and will not be rendered as editable rows.

## Reserved fields

- `key_label_map` (optional) supplies display labels as strings or locale maps. With the basic format alone, every visible parameter needs a label here.
- `key_order_list` (optional) gives the display order for basic entries. When supplied, a basic entry needs both a label and a place in the list. Otherwise the game sorts entries by display label. `__config_ui` can also place fields independently of this list.
- `__config_ui` (optional) supplies field labels, descriptions, choices, ordering, and groups. Game version `2.1.2.0` supports this field.
- `__default_config` is maintained by the game. It records the default parameter values used by Reset and by the update merge.

## Customising the panel with `__config_ui`

Put `__config_ui` in the same Lua table as the parameter values. This example places the toggle at the top and puts the damage type and damage per level under the Combat and Stats filters.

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

| Field | Behaviour |
|-------|-----------|
| `fields.<key>.label` | Display label. Takes precedence over `key_label_map`. With both labels omitted, fields registered in `fields`, `order`, or `groups` display the parameter name. |
| `fields.<key>.description` | Text shown below the label. For numeric inputs, use it to tell players the recommended range. Input handling stays the same. |
| `fields.<key>.choices` | Shows choice buttons for a `number` or `string` parameter. Use raw values such as `{ 1, 2, 3 }` or entries shaped like `{ value = ..., label = ... }`. Match the choice values to the parameter type. The game saves the selected `value`. If the current value has been removed from the list, the panel adds it as an extra choice so the player can still switch to a new option. |
| `order` | An array of parameter names and `{ group = "group_id" }` entries, in display order. Remaining ordinary entries follow `key_order_list` if supplied, or display-label order otherwise. |
| `groups.<group_id>` | An array of categories. Each has a `title` and can list fields in `keys`, child categories in `groups`, or both. A field can appear in several categories. Its group controls placement even if the field also appears in `order`. |

Groups placed in `order` preserve the declared category and `keys` order. Other named groups appear after the ordinary entries, sorted by group ID, with their categories and fields sorted by display title and label. You can also put `{ keys = { ... } }` directly in the array part of `groups` to place those fields after the explicit `order` entries, without category buttons.

All labels, descriptions, choice captions, and category titles accept strings or locale maps. For a locale map, the game tries the current locale, then the default locale (`zh-Hans`), then the alphabetically first locale key. To support older game versions, you can keep a string-based `key_label_map` and a `key_order_list` alongside the new metadata.

### Nested groups

To organise tower settings by type, tower and stat category, give the top-level group an ID such as `towers`. Each nested `groups` takes an array of categories directly. You can repeat this pattern at any depth. Keep the values at the top level of the config table so the plugin can still read `config.ranger_price`.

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
					title = "Archers",
					groups = {
						{
							title = "Rangers",
							keys = { "ranger_enabled" },
							groups = {
								{ title = "Base stats", keys = { "ranger_price" } },
								{ title = "Skill stats", keys = { "ranger_poison" } },
							},
						},
						{ title = "Musketeers", keys = { "sniper_price" } },
					},
				},
				{ title = "Mages", groups = {
					{ title = "Fire Mage", keys = { "fire_price" } },
				} },
			},
		},
	},
}
```

Each level selects its first non-empty category in display order. There is no **All** button. In this example, the panel opens on **Archers → Rangers → Base stats**.

- Switch to **Skill stats** to edit `ranger_poison`. The parent field `ranger_enabled` stays visible on both tabs. A field listed more than once along the selected path appears only once.
- Select **Musketeers** to see only `sniper_price`. The third row of buttons disappears because this tower has no child categories. Return to **Rangers** and the panel remembers **Skill stats** while it stays open.
- The panel skips categories with no available fields in their own `keys` or descendants. The ordering rules above apply at every level.

## Reading the config inside your plugin

The configuration file sits in the plugin root; require it with the `${entry}.` prefix:

```lua
local config = require("${entry}.${entry}_config")

function hook:init(mod_data)
	self.attack_cooldown = config.attack_cooldown
end
```

The `${entry}.` prefix is mandatory: every file unique to a plugin directory must be required with it, otherwise identically named files in different plugins collide.

## Merge rules on update

After a player has customised the configuration, a plugin update will **not** wipe their settings:

- The new version's `${entry}_config.lua` is merged with the player's local configuration.
- Fields the player changed keep the player's values.
- Fields the player never touched (still equal to the old defaults) take the new version's defaults.
- Fields the player added locally, but which the new version lacks, are kept.
- Fields newly added by the new version are merged in.
- `__config_ui` follows the new plugin version. If the new package omits it, the old definition is removed.
- Deciding whether a player "changed" a field relies on `__default_config`; for older plugins without that record the game falls back to "keep local values, only add new fields".

## Conventions and gotchas

- Put **only player-facing tunables** in the configuration file. Implementation constants — tier thresholds, special-case name lists, size caps — belong at the top of your plugin module, not in the player's face.
- Use `snake_case` names. A field referenced by `fields`, `order`, or `groups` needs a value in the configuration table. A toggle can have the value `false`.
- Keep parameter types stable where possible. Upgrades may retain a player-edited value in its previous type, so account for previously published formats when reading the configuration.
- Apply in the config panel stages the edits. Apply in the plugin manager writes them to disk and processes the change under the hot-reload rules. See [🔥 Hot Reload](/wiki/plugin_guide/hot_reload).
