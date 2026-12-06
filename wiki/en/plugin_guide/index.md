# Plugin Development Guide

Welcome to the world of plugin development! This chapter also covers core extensions: adding heroes, tech lines and spells.

## Where plugins live

Dove keeps plugins in the `plugins/` directory inside your save directory. Every plugin needs a unique entry name so it cannot clash with other plugins.

A typical plugin directory looks like this (the directory name must exactly match `entry`, otherwise the plugin manager refuses to load it):

- `${entry}.lua`: the plugin entry file.
- `config.lua`: the plugin metadata file.
- (optional) `README.md`: the plugin introduction.
- (optional) `${entry}_config.lua`: the plugin configuration file.

## Plugin metadata file

The basic format of the metadata file:

```lua
return {
	name = "Plugin name",
	entry = "Unique plugin entry name, i.e. the value of ${entry}.",
	version = "Plugin version",
	desc = "Short description of what the plugin does",
	url = "Plugin repository URL, or an empty string",
	by = "Author account name",
	category = "other", -- Plugin type. One of: "gameplay", "cosmetic", "display", "tower", "hero", "enemy", "level", "upgrade", "generation", "spell", "other",
	enabled = true, -- Enabled state; when false the mod is not loaded
	priority = 0, -- Load priority; use 0 if unsure
	branch = "master", -- Optional: release channel, "master" stable / "dev" developer preview
	min_version = "2.0.7.8", -- Optional: minimum game version required to run this plugin. Omit or leave empty for no restriction
	release_version = "2.1.0.9", -- Optional, only for branch = "dev": automatically promote to stable once the stable game reaches this version
}
```

Except for the optional `min_version`, `branch` and `release_version`, none of the metadata fields may be `nil`.

### min_version: requiring a minimum game version

`min_version` is an **optional** field that declares "this plugin only runs on this game version or newer". Its value is a dotted version string, compared against the `id` field of the game's own `version.lua` (for example `2.0.7.7`).

When a player tries to **download or update** the plugin from the plugin manager, the game version is compared against `min_version` segment by segment:

- Game version **greater than or equal to** `min_version`: download/install proceeds normally.
- Game version **strictly lower than** `min_version`: the download/update is refused, and the player sees a popup saying "`plugin name (plugin version)` requires game version `min_version` or newer. Please update the game first."

Omitting `min_version`, or setting it to an empty string, means no version restriction at all — identical to how older plugins behave.

So if your plugin uses interfaces, assets or fields that only exist in newer game builds, set `min_version` so players on older builds are not left with a plugin that cannot run.

### branch: release channel

The default game build follows `master`; the developer preview follows `dev`. Plugin channels map one-to-one; `branch` only decides which store channel the plugin is uploaded to and which clients can see it. It does **not** affect local loading; that is still controlled by `enabled` and the plugin manager.

| Value | Meaning |
|---|---|
| `"master"` (default) | Stable channel: visible to every client and counted in download/hot rankings. |
| `"dev"` | Preview channel: only visible to developer-preview builds (`version.branch == "dev"`); the entry is marked `[dev]`. |

Rules:

- The server keeps separate master/dev namespaces; the same `entry` does not overwrite the other channel.
- A developer-preview store receives both master and dev releases: the dev release is shown when its version is not lower than master, otherwise master is shown. If one side declares a `min_version` the current game does not satisfy, the compatible side wins.
- A dev release always reports 0 downloads. When a master entry with the same name exists, its comments, likes and cover are reused.
- Stable uploads ask whether to include a `cover.*` file from the plugin root; dev uploads first ask whether to "convert to master and upload" or "continue uploading as dev".

### release_version: promoting dev plugins automatically

`release_version` is an **optional** field that **only applies to `branch = "dev"` plugins**. Its value is a dotted game version compared against the game's `version.lua` `id`.

When you upload a plugin on the dev channel and want it promoted automatically once the stable game reaches a certain version, write:

```lua
return {
	-- ...
	branch = "dev",
	release_version = "2.1.0.9",
}
```

Dev plugins that satisfy all of the following are queued for an automatic promotion test:

- `branch = "dev"`;
- `release_version` is set;
- the current game version is **greater than or equal to** `release_version`;
- if a master release with the same entry exists, the dev version must also be newer than it.

There are two triggers:

- the server receives an update push on the game's `master` branch;
- a dev plugin finishes uploading while the current game already satisfies `release_version`; it is queued immediately instead of waiting for the next game update.

The server then runs an initialisation test on each plugin (level plugins are also entered and played). On success it promotes the plugin automatically:

- the packaged `config.lua` gets `branch = "master"` and loses `release_version`;
- it is published to the master channel as a stable update;
- the dev release is kept, with `release_version` erased so it is not promoted twice.

If the test fails, the dev release is left untouched and the next trigger tries again. Omitting `release_version` (or leaving it empty) disables auto-promotion; the field is ignored when uploading with `branch = "master"`.

## Plugin entry file

A minimal plugin entry file:

```lua
local hook_utils = require("hook_utils")
-- hook: the plugin itself
local hook = hook_utils:new()

-- Every plugin gets init called during game startup, which is where the plugin
-- applies its changes.
function hook:init(mod_data)
	self.mod_data = mod_data
end

-- Remember to return the plugin, otherwise it cannot be recognised!
return hook
```

## Plugin readme

Write the plugin introduction in `README.md`; it becomes the detail content you can open from the plugin manager.

`README.md` should generally not be too long: its job is to complement the description of what the plugin does, and it may also contain the plugin's changelog. Deep technical details are better kept out of `README.md` so the page stays readable.

## Plugin configuration file

Besides the metadata file `config.lua`, a plugin may ship an **optional** configuration file `${entry}_config.lua` that lets players tune plugin parameters from the config button in the plugin manager. Without that file the plugin simply has no tunable parameters and no config button appears.

```lua
-- ${entry}_config.lua
return {
	attack_cooldown = 1,
	use_damage_true = false,
	key_label_map = {
		attack_cooldown = "Attack cooldown (s)",
		use_damage_true = "Deal true damage",
	},
}
```

For field descriptions, choice buttons, groups, multilingual labels, and update merge rules, see [⚙️ Plugin Configuration](/wiki/plugin_guide/config).

Inside your plugin, require the config file like this:

```lua
-- Do not literally write ${entry}; replace it with your plugin's entry name.
local config = require("${entry}.${entry}_config")
```

For namespace isolation, any file that belongs to a plugin directory should be required with the `${entry}.` prefix. Otherwise files with the same name in different plugins can clash.

## Chapters

- [🔌 Developer Mode](/wiki/plugin_guide/developer) — enable uploads and manage plugins straight from the game
- [🛠️ Editing Templates](/wiki/plugin_guide/templates) — modify tower, hero, enemy and other entity templates
- [🎨 Asset Management](/wiki/plugin_guide/assets) — import and register textures, music, languages and data
- [⚙️ Plugin Configuration](/wiki/plugin_guide/config) — `${entry}_config.lua`, its reserved fields and update merge rules
- [🔥 Hot Reload](/wiki/plugin_guide/hot_reload) — apply plugin changes without restarting (reload / unload / on_config_change)
- [🗺️ Custom Level Maps](/wiki/plugin_guide/custom_levels) — the full structure of a map plugin, using Demon Valley as the example
- [🦸 Adding a Hero](/wiki/plugin_guide/heroes) — registry declaration through textures, animations, sounds and i18n
- [⚗️ Adding a Tech Line](/wiki/plugin_guide/tech_lines) — new `lineN.lua`, dropdown registration, tech patches
- [✨ Adding a Spell](/wiki/plugin_guide/spells) — SPELL module, templates, assets and level scaling
