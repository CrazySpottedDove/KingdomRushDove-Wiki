# 添加法术

把 `category` 设为 `"spell"`。本例在合法地面释放后增加 10 金币。准备两个 Lua 文件，另按[资源管理](/wiki/plugin_guide/assets)提供图集和语言表。

## 入口 dove_demo.lua

把完整模块路径加入法术列表。选择界面和对局都通过 `spell_system` 查找模块。文件名最后一段必须与 `M.name` 一致。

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

## 法术模块 dove_demo_grant.lua

地图和战斗都需要 `assets/images/dove_demo_grant_ui.lua`。在该组中定义按钮、指针和海报三个精灵。选中法术后，系统在进关时调用 `register_templates`，将控制器绑定到第三技能。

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

## 等级和文案

系统在科技补丁前调用 `apply(level)`。法术等级取第一技能和援军等级的平均值，最低 1 级，最高 6 级，受关卡上限限制。结果可能带半级，用门槛比较判断。分别测试第一技能和援军等级为 0、2、4、6 的情况，并选一关科技受限的地图验证冷却。语言表中的详细说明对应 6 级效果。

```lua
return {
    POWER_DOVE_DEMO_GRANT_NAME = "补给",
    POWER_DOVE_DEMO_GRANT_DESCRIPTION = "选择地面获得 10 金币。",
    POWER_DOVE_DEMO_GRANT_LARGE_DESCRIPTION = "获得 10 金币，冷却 24 秒。"
}
```
