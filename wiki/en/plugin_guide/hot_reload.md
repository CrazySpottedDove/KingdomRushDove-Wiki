# Hot reload

Apply builds a plan from final switch states and changed settings, including changes to the global switch. The manager unloads in descending priority order, loads in ascending order, then delivers settings. It checks the required callbacks for the entire batch and saves and restarts if any are missing.

## A reversible hook

Put `return { trace = true, key_label_map = { trace = "Trace" } }` in `dove_demo_config.lua`. This entry prints the first simulation step after tracing is enabled.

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

Startup calls `init`. Enabling at runtime calls `reload` on a fresh entry instance. Forward arguments and return values, calling `next` once. Pass the same function object to unregister the hook.

Offer live unloading only for fully reversible changes. Plugins that modify shared templates or register generations can implement just `init` and rebuild state on restart. Test two cycles of enabling, changing settings and disabling. Expect one print per activation and none after disabling.
