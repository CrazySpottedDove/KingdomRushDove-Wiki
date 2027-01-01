# 资源管理

以下示例使用 `dove_demo`。Lua 模块名用点分隔，插件资源路径从 `plugins/` 下一级写起。每个组名、精灵名、音效 ID 和语言键都加插件前缀。

## 纹理与图集

在 `assets/images/` 中放入同尺寸的桌面纹理 `dove_demo_ui.dds` 和安卓纹理 `dove_demo_ui.astc`。上传时一起打包，商店按平台分发。图集描述文件 `assets/images/dove_demo_ui.lua` 使用 DDS 文件名。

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

`a_size` 是整张图集尺寸，`size` 是裁剪前精灵尺寸，`trim` 依次是左、上、右、下裁边。示例从左上角向右 64 像素处截取 64 × 64 的区域。`alias` 可列出共用这块区域的其他精灵名。

在 `init` 中为大地图注册这个组。战斗用 `game`，战斗界面用 `game_gui`。单关资源写在关卡数据里，英雄和法术按各自模块的场景声明。

```lua
local map = require("screen_map")
map.plugin_required_textures.dove_demo_ui = {
    path = "dove_demo/assets/images",
    use_bytecode = false
}
```

## 声音

把 `dove_demo_hit.ogg` 放进 `assets/sounds/`。同目录的 `groups.lua` 指定预加载文件和目录。

```lua
return {
    dove_demo_battle = {
        files = {"dove_demo_hit.ogg"},
        parent_dir = "dove_demo/assets/sounds"
    }
}
```

同目录的 `sounds.lua` 定义播放 ID。

```lua
return {
    dove_demo_hit = {
        files = {"dove_demo_hit.ogg"},
        gain = 1, loop = false, source_group = "DEFAULT"
    }
}
```

在 `init` 注册并声明使用场景。进关后用 `S:queue("dove_demo_hit")` 播放。

```lua
local game = require("game")
local S = require("sound_db")
S:register_groups(require("dove_demo.assets.sounds.groups"))
S:register_sounds(require("dove_demo.assets.sounds.sounds"))
table.arrayensure(game.plugin_required_sounds, "dove_demo_battle")
```

## 动画和骨骼

为连续编号的 `dove_demo_run_0001` 至 `dove_demo_run_0008` 准备图集。在 `data/animations.lua` 定义播放范围。

```lua
return {
    dove_demo_run = { prefix = "dove_demo_run", from = 1, to = 8 }
}
```

通用动画在 `init` 里挂接动画库。骨骼文件放在 `assets/exoskeletons/`，在对应场景的 `plugin_required_exoskeletons` 按名称填写 `{path = "dove_demo/assets/exoskeletons"}`。

```lua
local A = require("animation_db")
require("hook_utils").HOOK(A, "load", function(next, db, ...)
    next(db, ...)
    db:register_animations(require("dove_demo.data.animations"))
end)
```

## 多语言

`assets/strings/zh-Hans.lua` 和 `assets/strings/en.lua` 分别返回同一组键的翻译表，例如 `return { DOVE_DEMO_TITLE = "演示" }`。在 `init` 中先合并当前语言，再通过 `_("DOVE_DEMO_TITLE")` 取值。语言模块加载失败时会尝试默认的简体中文模块。

```lua
local i18n = require("i18n")
i18n:merge_locales(i18n.current_locale, "dove_demo.assets.strings")
```
