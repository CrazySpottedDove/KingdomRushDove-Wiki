# Adding a spell

Set `category` to `"spell"`. This spell grants 10 gold when cast on valid ground. Supply the two scripts below plus the atlas and translations described in [Asset management](/wiki/plugin_guide/assets).

## Entry script dove_demo.lua

Append the full module path. The selector and battle both use `spell_system`. Match the final component of the module path to `M.name`.

```lua
local plugin = {}
function plugin:init(plugin_data)
    local spells = require("spell_system")
    table.arrayensure(spells.module_names, "dove_demo.dove_demo_grant")
    local i18n = require("i18n")
    i18n:merge_locales(i18n.current_locale, "dove_demo.assets.strings")
    local map = require("screen_map")
    map.plugin_required_textures.dove_demo_grant_ui = {
        path = "dove_demo/assets/images", use_bytecode = false
    }
end
return plugin
```

## Spell module dove_demo_grant.lua

Both scenes need `assets/images/dove_demo_grant_ui.lua`. Supply the button, pointer and portrait sprites in this group. When selected, the spell registers its controller for the third power during stage loading.

```lua
local M = {
    name = "dove_demo_grant",
    i18n = "POWER_DOVE_DEMO_GRANT",
    control = "power_dove_demo_grant_control",
    button_icon = "dove_demo_button",
    pointer_icon = "dove_demo_pointer",
    portrait = "dove_demo_portrait",
    resources = {
        game = {
            required_textures = {}, required_sounds = {}, required_exoskeletons = {},
            plugin_required_sounds = {}, plugin_required_exoskeletons = {},
            plugin_required_textures = {
                dove_demo_grant_ui = {path = "dove_demo/assets/images", use_bytecode = false}
            }
        }
    }
}

function M.register_templates(E)
    local GR = require("grid_db")
    local bit = require("bit")
    local sim = require("simulation")
    local tt = E:register_t(M.control, "power_control_custom")
    tt.cooldown = 40
    tt.user_selection.can_select_point_fn = function(this, x, y, store)
        return GR:cell_is(x, y, bit.bor(TERRAIN_LAND, TERRAIN_ICE))
            and not GR:cell_is(x, y, TERRAIN_NOWALK)
    end
    tt.main_script.insert = function(this, store)
        store.player_gold = store.player_gold + 10
        return true
    end
    tt.main_script.update = function(this, store)
        coroutine.yield()
        sim:queue_remove_entity(this)
    end
    E:set_template("user_power_3", tt)
end

function M.apply(level)
    local ctrl = require("entity_db"):get_template(M.control)
    ctrl.cooldown = level >= 6 and 24 or level >= 4 and 30 or level >= 2 and 36 or 40
end

return M
```

## Scaling and text

The game calls `apply(level)` before upgrade patches. Average the first power and reinforcement levels, then apply the minimum of 1, maximum of 6 and the stage cap. Compare against thresholds to handle half steps. Test with both columns at 0, 2, 4 and 6, then check cooldown on a capped stage. Describe the tier-six effect in the long text.

```lua
return {
    POWER_DOVE_DEMO_GRANT_NAME = "Supplies",
    POWER_DOVE_DEMO_GRANT_DESCRIPTION = "Target the ground to gain 10 gold.",
    POWER_DOVE_DEMO_GRANT_LARGE_DESCRIPTION = "Gain 10 gold. Cooldown 24 seconds."
}
```
