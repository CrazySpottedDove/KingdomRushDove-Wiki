# Asset management

These examples use `dove_demo`. Separate Lua module names with dots and start resource paths one level below `plugins/`. Prefix group names, sprites, sound IDs and translation keys with the entry.

## Textures and atlases

Place matching desktop `dove_demo_ui.dds` and Android `dove_demo_ui.astc` textures in `assets/images/`. Upload both for platform-specific distribution. Use the DDS filename in `assets/images/dove_demo_ui.lua`.

```lua
return {
    dove_demo_icon = {
        a_name = "dove_demo_ui.dds",
        a_size = {128, 128},
        size = {64, 64},
        trim = {0, 0, 0, 0},
        f_quad = {64, 0, 64, 64},
        alias = {}
    }
}
```

`a_size` is the atlas size, `size` the untrimmed sprite size and `trim` the left, top, right and bottom margins. This example takes a 64 × 64 region starting 64 pixels from the top-left corner along the x-axis. List other names for that region in `alias`.

Register the map group during `init`. Use `game` for battle and `game_gui` for its interface. Declare stage assets in stage data and hero or spell assets in their respective scene tables.

```lua
local map = require("screen_map")
map.plugin_required_textures.dove_demo_ui = {
    path = "dove_demo/assets/images",
    use_bytecode = false
}
```

## Sound

Put `dove_demo_hit.ogg` in `assets/sounds/`. In the same directory, `groups.lua` lists files to preload and their directory.

```lua
return {
    dove_demo_battle = {
        files = {"dove_demo_hit.ogg"},
        parent_dir = "dove_demo/assets/sounds"
    }
}
```

Define the playback ID in the adjacent `sounds.lua`.

```lua
return {
    dove_demo_hit = {
        files = {"dove_demo_hit.ogg"},
        gain = 1, loop = false, source_group = "DEFAULT"
    }
}
```

Register the definitions and request the group during `init`. Call `S:queue("dove_demo_hit")` in battle.

```lua
local game = require("game")
local S = require("sound_db")
S:register_groups(require("dove_demo.assets.sounds.groups"))
S:register_sounds(require("dove_demo.assets.sounds.sounds"))
table.arrayensure(game.plugin_required_sounds, "dove_demo_battle")
```

## Animations and skeletons

Pack sprites `dove_demo_run_0001` through `dove_demo_run_0008`. Set the frame range in `data/animations.lua`.

```lua
return {
    dove_demo_run = { prefix = "dove_demo_run", from = 1, to = 8 }
}
```

Hook the animation database in `init` for shared animations. Put skeleton files in `assets/exoskeletons/` and map each name to `{path = "dove_demo/assets/exoskeletons"}` in the scene’s `plugin_required_exoskeletons`.

```lua
local A = require("animation_db")
require("hook_utils").HOOK(A, "load", function(next, db, ...)
    next(db, ...)
    db:register_animations(require("dove_demo.data.animations"))
end)
```

## Translations

Return matching keys from `assets/strings/zh-Hans.lua` and `assets/strings/en.lua`, for example `return { DOVE_DEMO_TITLE = "Demo" }`. Merge the current language in `init` before calling `_("DOVE_DEMO_TITLE")`. If loading the locale module fails, the game tries Simplified Chinese.

```lua
local i18n = require("i18n")
i18n:merge_locales(i18n.current_locale, "dove_demo.assets.strings")
```
