# Editing entity templates

## Locate a definition

Search by template ID. Start with `all/components.lua`, `all/templates.lua` and the loader in `kr1/game_templates.lua`. See `kr1/enemies.lua` for enemies, `kr1/boss.lua` for bosses and `kr1/foundamental_towers.lua` for base towers. Check the stage's `required_templates` for stage-specific definitions.

## Change goblin base HP

Place this entry in `dove_demo.lua`. Hook `entity_db:load()` and run the plugin function after the game has registered its templates.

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

The module returns a function that looks up fresh tables on each base load. The game can reuse a snapshot, so use this hook for fixed changes. Test on a stage with goblins. Control for difficulty, third spell and custom multipliers when checking final HP.

## Add an entity and its behavior

Inside the function, derive a template with `db:register_t("dove_demo_scout", "enemy_goblin")` and edit the returned table. Use the new ID as the wave's `creep`. For custom behavior, return a table of functions from `dove_demo/scripts.lua` and assign a function to the new template's `main_script.update`. Yield with `coroutine.yield()` and queue entity insertion and removal through `simulation`.

## Limit changes to one stage

Set `required_templates = { "dove_demo.templates.stage" }` in stage data. Register templates directly when this module runs. The game then calls `level:init(store)`, registers selected spell templates and adjusts difficulty. Once hero templates are ready, it applies spell scaling, upgrades and custom settings in order.
