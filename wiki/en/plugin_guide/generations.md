# Adding a generation

Use a [level plugin](/wiki/plugin_guide/custom_levels) for a standalone stage. Choose `category = "generation"` for a campaign with its own world map, flags, progress and upgrades. This example uses plugin entry `dove_demo` and generation ID `valley`.

## Entry script dove_demo.lua

```lua
local plugin = {}
function plugin:init(plugin_data)
    local i18n = require("i18n")
    i18n:merge_locales(i18n.current_locale, "dove_demo.assets.strings")
    require("generations.registry"):register(require("dove_demo.gen"))
end
return plugin
```

## Descriptor gen.lua

Supply the map data and atlas referenced below. See `kr1/generations/kr4/init.lua` for a working descriptor.

```lua
local common = require("kr1.generations.common")
return common.standard({
    name = "valley",
    resource_root = "plugins/dove_demo",
    label_key = "MAP_UI_GEN_VALLEY",
    background = "dove_demo_background",
    points = require("dove_demo.data.map_points"),
    map_animations = require("dove_demo.data.map_animations"),
    level_data = require("dove_demo.data.level_data"),
    ranges = {{1, 2}, {3}},
    default_upgrade_line = "1",
    thumb_key = function(i)
        return string.format("dove_demo_thumb_%03d", i)
    end,
    plugin_required_textures = {
        dove_demo_map = {path = "dove_demo/assets/images", use_bytecode = false}
    }
})
```

## Match stage numbers

- Start `ranges` at 1 and keep it contiguous. The first range is the main campaign. This example has two main stages and one side stage. Set each flag's `number` and `pos` in `data/map_points.lua` under `flags`. Supply selection details in `data/level_data.lua`.
- The first runtime ID is `level_valley_001`. In `data/levels/`, use `level_001.lua`, `level_001_data.lua`, `level_001_grid.lua` and `level_001_paths.lua`. Put campaign waves in `data/waves/level_001_waves_campaign.lua`.
- Translate `MAP_UI_GEN_VALLEY`, `LEVEL_VALLEY_001_TITLE` and `LEVEL_VALLEY_001_HISTORY`. Include the background and thumbnails such as `dove_demo_thumb_001` in the map atlas.
- Check each flag, thumbnail and challenge mode. Clear a stage and switch generations twice to check progress and upgrade persistence.
