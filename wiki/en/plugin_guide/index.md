# Plugin development

## Load your first plugin

Open the game save directory and create `plugins/dove_demo/`. The Windows distribution includes a shortcut named 存档位置. Use these two files to verify loading.

**dove_demo/config.lua**

```lua
return {
    entry = "dove_demo",
    name = "Dove Demo",
    version = "1.0.0",
    by = "your_account",
    desc = "Print a message when the plugin starts.",
    url = "",
    category = "other",
    enabled = true,
    priority = 0,
    branch = "master",
    min_version = "2.1.2.8"
}
```

**dove_demo/dove_demo.lua**

```lua
local plugin = {}

function plugin:init(plugin_data)
    local cfg = plugin_data.config
    print(cfg.entry, cfg.version, plugin_data.has_plugin_config)
end

return plugin
```

Press **F3** on the map, turn on plugins, enable Dove Demo and apply. Look for `dove_demo`, `1.0.0` and `false` in the startup log. Adding [dove_demo_config.lua](/wiki/plugin_guide/config) changes the last value to `true`. Put player instructions in a root-level `README.md`.

## Names and loading order

- Match the directory, `entry` and entry script basename exactly, including case. The store accepts ASCII letters, digits, underscores and hyphens. Choose a unique ID and avoid the reserved name `config`.
- Prefix private modules with the entry. Load `dove_demo/data/items.lua` with `require("dove_demo.data.items")`. The manager mounts `plugins/dove_demo.zip` at the same path. A local directory takes precedence. Move it outside `plugins/` when testing the ZIP.
- Startup evaluates entry scripts in descending `priority` order and calls `init` in ascending order. Register content in `init`. Use distinct priorities when order matters.

## Store metadata

Set `by` to the uploading account's username. Increment the plugin's `version` for each release. Set optional `min_version` to the earliest tested game version. The manager compares numeric components against `id` in `version.lua`. The example targets 2.1.2.8.

Choose one `category` by purpose. Use `gameplay`, `cosmetic` or `display` for general changes, `tower`, `hero` or `enemy` for units, `level` for a map, `generation` for a campaign, `upgrade` for an upgrade line, `spell` for a spell or `other` for remaining cases.

## Guides by task

- [Settings and updates](/wiki/plugin_guide/config)
- [Hot reload and hooks](/wiki/plugin_guide/hot_reload)
- [Entity templates and scripts](/wiki/plugin_guide/templates)
- [Atlases, sounds, animations and translations](/wiki/plugin_guide/assets)
- [Custom maps and waves](/wiki/plugin_guide/custom_levels)
- [Adding a generation](/wiki/plugin_guide/generations)
- [Adding a hero](/wiki/plugin_guide/heroes)
- [Adding an upgrade line](/wiki/plugin_guide/tech_lines)
- [Adding a spell](/wiki/plugin_guide/spells)
- [Developer mode, packaging and release channels](/wiki/plugin_guide/developer)
