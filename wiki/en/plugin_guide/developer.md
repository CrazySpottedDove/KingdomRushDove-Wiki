# Developer mode and publishing

Create `developer.lua` in the save directory. Replace the example values with your store credentials. Keep this plaintext password file local and outside the plugin directory.

```lua
return {
    account = "your_account",
    password = "your_password"
}
```

## Before uploading

1. Enable the development copy, enter a stage, restart it, exit and enter again. For configurable plugins, test saved values after a restart and an update.
2. Check `entry`, `name`, `version` and `by` in [config.lua](/wiki/plugin_guide). Match `by` to `account` exactly. A manual ZIP must contain `config.lua` and `<entry>.lua` at its root.
3. Add `README.md` and an optional `cover.png` at the root. Exclude source art and test files with `.gitignore`. The manager skips root-level `.git/`, `.backup/`, `.tmp/` and `cover.*`. Covers upload separately after confirmation. Keep the cover outside ignore rules.
4. Reopen the game, press **F3** on the map, filter local plugins to your own work and select Upload. The manager compares remote files and sends a patch or a full package as needed. Verify the version, cover and description in the target store.

## Release channels

| Goal | config.lua setting |
|---|---|
| Publish to stable | `branch = "master"` |
| Test in preview builds | `branch = "dev"` |
| Test for automatic promotion when stable reaches a target | Set `branch = "dev"` and replace `release_version = "2.1.2.8"` with your target |

Each channel stores its own release for the same `entry`. Preview clients prefer the dev release when its version equals or exceeds stable. Choosing conversion to master during upload rewrites the local channel settings.

Automatic promotion requires the stable game to reach `release_version` and the plugin to exceed any existing stable version. The server checks initialization and enters the stage for level plugins. Passing publishes a master package and clears the promotion marker. Set `min_version` separately for installation requirements.
