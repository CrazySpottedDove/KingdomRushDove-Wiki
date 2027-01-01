# 添加代际

一张独立地图用 [关卡插件](/wiki/plugin_guide/custom_levels)。要让多关共用一张大地图、旗帜、进度和科技设置，选择 `category = "generation"`。本例用 `dove_demo` 作插件名，`valley` 作代际 ID。

## 入口 dove_demo.lua

```lua
local plugin = {}
function plugin:init(plugin_data)
    local i18n = require("i18n")
    i18n:merge_locales(i18n.current_locale, "dove_demo.assets.strings")
    require("generations.registry"):register(require("dove_demo.gen"))
end
return plugin
```

## 描述文件 gen.lua

以下示例需要配套的地图数据和图集。对照本体 `kr1/generations/kr4/init.lua` 查看各表的用法。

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

## 对齐关卡编号

- `ranges` 从 1 连续编号，第一段是主线。示例有两关主线和一关支线。`data/map_points.lua` 的 `flags` 给出各关的 `number` 和 `pos`，`data/level_data.lua` 提供选关信息。
- 第一关的逻辑名是 `level_valley_001`。实际文件放在 `data/levels/`，使用 `level_001.lua`、`level_001_data.lua`、`level_001_grid.lua` 和 `level_001_paths.lua`。战役波次放在 `data/waves/level_001_waves_campaign.lua`。
- 在语言表中提供 `MAP_UI_GEN_VALLEY`、`LEVEL_VALLEY_001_TITLE` 和 `LEVEL_VALLEY_001_HISTORY`。地图图集提供背景和 `dove_demo_thumb_001` 等缩略图。
- 逐关检查旗帜、缩略图和挑战模式。通关后切到其他代际再切回，确认进度和科技等级。
