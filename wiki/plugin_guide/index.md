# 插件开发

## 先跑通一个插件

打开游戏存档目录，在 `plugins/` 下创建 `dove_demo/`。Windows 发行包可用「存档位置」快捷方式进入。下面两个文件就能验证加载流程。

**dove_demo/config.lua**

```lua
return {
    entry = "dove_demo",
    name = "Dove Demo",
    version = "1.0.0",
    by = "your_account",
    desc = "Print a message when the plugin starts.",
    url = "",
    category = "other",
    enabled = true,
    priority = 0,
    branch = "master",
    min_version = "2.1.2.8"
}
```

**dove_demo/dove_demo.lua**

```lua
local plugin = {}

function plugin:init(plugin_data)
    local cfg = plugin_data.config
    print(cfg.entry, cfg.version, plugin_data.has_plugin_config)
end

return plugin
```

大地图按 **F3**，打开插件总开关，启用 Dove Demo 并应用。启动日志应打印 `dove_demo`、`1.0.0` 和 `false`。添加 [dove_demo_config.lua](/wiki/plugin_guide/config) 后，第三项变成 `true`。在根目录放 `README.md` 可向玩家展示用法。

## 文件名和加载顺序

- 目录名、`entry`、入口文件名去掉扩展名后三者一致，大小写也要相同。商店接受英文字母、数字、下划线和连字符。选一个唯一名称，避开保留名 `config`。
- 自有模块使用插件名前缀。例如 `dove_demo/data/items.lua` 用 `require("dove_demo.data.items")`。ZIP 安装时，管理器将 `plugins/dove_demo.zip` 挂载到同一路径。同名开发目录优先，验证 ZIP 时把开发目录移到 `plugins/` 外。
- 启动时先按 `priority` 从高到低执行入口文件，再从低到高调用 `init`。把注册和修改放在 `init` 里。需要确定先后时给出不同优先级。

## 商店元数据

`by` 填上传账号的用户名，`version` 是插件版本。每次发布递增版本号。`min_version` 可填已测试的最低本体版本，对照本体 `version.lua` 的 `id`；管理器按点分数字比较。示例按 2.1.2.8 编写。

`category` 按主要功能选一项。玩法用 `gameplay`，美化用 `cosmetic`，显示用 `display`，防御塔、英雄、敌人分别用 `tower`、`hero`、`enemy`，单关用 `level`，整代用 `generation`，科技用 `upgrade`，法术用 `spell`，其余用 `other`。

## 按任务查阅

- [配置面板与更新合并](/wiki/plugin_guide/config)
- [热重载与钩子](/wiki/plugin_guide/hot_reload)
- [实体模板和脚本](/wiki/plugin_guide/templates)
- [图集、声音、动画和翻译](/wiki/plugin_guide/assets)
- [自制关卡与波次](/wiki/plugin_guide/custom_levels)
- [添加代际](/wiki/plugin_guide/generations)
- [添加英雄](/wiki/plugin_guide/heroes)
- [添加科技线](/wiki/plugin_guide/tech_lines)
- [添加法术](/wiki/plugin_guide/spells)
- [开发者模式、打包与发布渠道](/wiki/plugin_guide/developer)
