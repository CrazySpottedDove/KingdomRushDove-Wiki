# Adding an upgrade line

Set `category = "upgrade"` in [config.lua](/wiki/plugin_guide). This example copies line 1 and changes the tier-two Eagle Eye range bonus while retaining the other nodes, prices and power bindings.

## Entry script dove_demo.lua

```lua
local plugin = {}
function plugin:init(plugin_data)
    local UP = require("kr1.upgrades")
    local line = table.deepclone(UP.list["1"])
    line.techs.archer_eagle_eye.range_factor = 1.30
    UP.list.dove_demo = line

    local i18n = require("i18n")
    local strings = i18n.msgs[i18n.current_locale]
    strings.UPGRADES_dove_demo = "Dove Demo"
    for id in pairs(line.techs) do
        for index, suffix in ipairs({"_NAME", "_DESCRIPTION"}) do
            strings["UPGRADE_dove_demo_" .. id .. suffix] =
                _("UPGRADE_1_" .. id .. suffix)
        end
    end
    strings.UPGRADE_dove_demo_archer_eagle_eye_DESCRIPTION =
        i18n.current_locale == "zh-Hans" and "箭塔射程提高 30%。" or "Archer range +30%."
end
return plugin
```

## Custom nodes

A line provides `techs` and `patch(UP)`. The line patch runs first and binds `user_power_1`, `user_power_2` and the reinforcement template. See `kr1/upgrades/line1.lua` through `line4.lua`.

- Choose `archers`, `barracks`, `mages`, `engineers`, `rain` or `reinforcements` for `class`. Give each column levels 1–6.
- `price` is the star cost, `icon` the frame number and `from_kr` the icon source.
- Purchased nodes within the stage cap run `patch(UP, u)` in ascending level order, with ties sorted by node key. The current node `u` holds values such as the range factor.
- Switch to Dove Demo on the map. Check the Eagle Eye tooltip and tier-two effect, then switch back to line 1 and verify its 25% bonus.
