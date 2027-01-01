# 添加科技线

在 [config.lua](/wiki/plugin_guide) 里填 `category = "upgrade"`。本例复制科技一，只调整二级「鹰眼」的射程加成，完整保留其他节点、价格和技能绑定。

## 入口 dove_demo.lua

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

## 自定义节点

科技线包含 `techs` 和 `patch(UP)`。整线的 `patch` 最先执行，负责绑定 `user_power_1`、`user_power_2` 和援军模板。参考 `kr1/upgrades/line1.lua` 至 `line4.lua`。

- `class` 选 `archers`、`barracks`、`mages`、`engineers`、`rain` 或 `reinforcements`。每列按 `level` 从 1 排到 6。
- `price` 是星星消耗，`icon` 是图标帧号，`from_kr` 选择图标来源。
- 已购买且满足关卡上限的节点按等级升序执行 `patch(UP, u)`，同级按节点键排序。`u` 是当前节点，示例的射程系数就保存在这里。
- 大地图点「切换科技」，选 Dove Demo，核对鹰眼说明、二级效果以及切回科技一后的 25% 加成。
