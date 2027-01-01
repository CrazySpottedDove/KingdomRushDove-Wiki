# 热重载

点「应用」时，管理器按最终开关状态和配置差异生成计划，包含总开关影响到的插件。先按优先级从高到低卸载，再从低到高加载，最后分发配置。管理器会检查整批操作需要的回调，缺少任一项时保存并重启。

## 一个可撤销的钩子

在 `dove_demo_config.lua` 中写入 `return { trace = true, key_label_map = { trace = "Trace" } }`。下面的入口在开启追踪后打印第一次模拟更新的时间步长。

```lua
local plugin = {}
local hooks = require("hook_utils")
local sim = require("simulation")
local trace

local function tick(next, self, dt, ...)
    if trace then
        print("dove_demo", dt)
        trace = false
    end
    return next(self, dt, ...)
end

function plugin:init(plugin_data)
    trace = require("dove_demo.dove_demo_config").trace
    hooks.HOOK(sim, "do_tick", tick)
end

plugin.reload = plugin.init

function plugin:unload(plugin_data)
    hooks.UNHOOK(sim, "do_tick", tick)
end

function plugin:on_config_change(new_config)
    trace = new_config.trace
end

return plugin
```

启动时调用 `init`，运行中启用时调用新入口实例的 `reload`。处理函数要把参数和返回值传下去，并且只调用一次 `next`。卸载时传入注册时的同一个函数对象。

只为能完整撤销的操作提供热卸载。修改共享模板、注册代际等插件可以只实现 `init`，通过重启重新建立状态。验证时连续执行两轮启用、修改配置和禁用，确认每次仅打印一条，禁用后停止打印。
