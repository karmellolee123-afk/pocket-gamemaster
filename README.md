# Pocket Gamemaster

A video-game style D&D 3.5e character HUD with its own local AI gamemaster, plus **Pocket Gamemaster Link**, a Foundry VTT module that connects the app to your table.

| Part | Folder | Version |
|---|---|---|
| Desktop app (full program) | `app/` | 0.3.34 |
| Foundry module | `foundry-module/pocket-gamemaster/` | 1.8.9 |
| Old-style update installer (`Install-Update.bat`) and notes | `patch/` | 0.3.34 |
| Backup folders copied from the PC's install folder, unchanged | `pc-install-backups/` | |

### History kept word for word
- **"Add full Pocket Gamemaster 0.3.26 exactly as installed on the PC"**: all 700 program files, byte for byte.
- **"Apply Pocket Gamemaster 0.3.34 update"**: the update zip's files on top. Every one matches the release fingerprints in `patch/Install-Update.bat`.

`node_modules` isn't stored here. GitHub reinstalls it when it builds the app.

## Automatic updates

### Desktop app
The app already has an updater built in (`app/main/updates.js`). It checks GitHub a few seconds after it starts and again every 4 hours. It downloads new versions in the background and installs them when you close the app.

It only switches on in a copy installed from this repo's **Setup .exe**. Install that once from the Releases page. After that, updates come in by themselves. Character saves are kept in Documents and aren't touched.

### Foundry module
In Foundry, go to Add-on Modules → Install Module → Manifest URL and paste:

```
https://raw.githubusercontent.com/karmellolee123-afk/pocket-gamemaster/main/foundry-module/pocket-gamemaster/module.json
```

After that, Foundry's **Check for Updates** button finds new versions by itself.

## Releasing a new version

GitHub Actions builds everything (`.github/workflows/release.yml`). Each release is syntax-checked first and stops if a version number doesn't match.

**Desktop app**
1. Change files in `app/` and bump `version` in `app/package.json`, for example to 0.3.35.
2. Make a release with the tag `v0.3.35`. GitHub builds the Setup .exe and the update files. Installed apps pick it up within a few hours.

**Foundry module**
1. Bump `version` in `foundry-module/pocket-gamemaster/module.json` and change the version in its `download` link to match.
2. Make a release with the tag `foundry-v1.8.10`.
