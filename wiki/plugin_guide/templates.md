# 修改实体模板

## 找到目标

从模板名查找定义。公共组件和基础模板在 `all/components.lua`、`all/templates.lua`，本体入口在 `kr1/game_templates.lua`。普通敌人查 `kr1/enemies.lua`，首领查 `kr1/boss.lua`，基础塔查 `kr1/foundamental_towers.lua`。关卡专用模板看关卡数据的 `required_templates`。

## 调整哥布林的基础生命

把下面的代码放进 `dove_demo.lua`。钩子挂在 `entity_db:load()`，先让本体注册模板，再运行插件函数。

```lua
local plugin = {}
local hooks = require("hook_utils")
local E = require("entity_db")
local apply = require("dove_demo.templates")

function plugin:init(plugin_data)
    hooks.HOOK(E, "load", function(next, db, ...)
        next(db, ...)
        apply(db)
    end)
end

return plugin
```

**dove_demo/templates.lua**

```lua
return function(db)
    local goblin = db:get_template("enemy_goblin")
    goblin.health.hp_max = 30
end
```

模板模块返回函数，每次建立基础模板时重新取表。游戏可以复用模板快照，适合把固定修改放在这里。验证时选有哥布林的关卡，控制难度、第三法术和自定义倍率，这些都会影响最终生命。

## 新建实体和局内逻辑

在上面的函数内用 `db:register_t("dove_demo_scout", "enemy_goblin")` 从哥布林派生模板，修改返回表。让波次的 `creep` 指向新名字。要改变行为，把函数放在 `dove_demo/scripts.lua` 返回的表里，将函数引用赋给新模板的 `main_script.update` 等字段。更新协程通过 `coroutine.yield()` 交还控制权，实体增删走 `simulation` 的队列。

## 只修改一关

在关卡数据中写 `required_templates = { "dove_demo.templates.stage" }`。该模块在载入时直接注册模板。之后依次执行关卡的 `level:init(store)`、所选法术的模板注册、难度调整。英雄模板就绪后再应用法术等级、科技和自定义配置。
