# Pocket Gamemaster

A video-game style D&D 3.5e character HUD with its own local AI gamemaster, plus **Pocket Gamemaster Link**, a Foundry VTT module that connects the app to your table.

## DMs: get the Foundry module here

In Foundry: **Add-on Modules → Install Module →** paste this into **Manifest URL** at the bottom → **Install**:

```
https://raw.githubusercontent.com/karmellolee123-afk/pocket-gamemaster/main/foundry-module/pocket-gamemaster/module.json
```

That link always points at the newest module. Then turn on **Pocket Gamemaster Link** in your world (Game Settings → Manage Modules). Updates come through Foundry's **Check for Updates**. Players don't install this; they use the app.

| Part | Folder | Version |
|---|---|---|
| Desktop app (full program) | `app/` | 0.3.73 |
| Foundry module | `foundry-module/pocket-gamemaster/` | 1.8.21 |
| Old-style update installer (`Install-Update.bat`) and notes | `patch/` | 0.3.34 |
| Backup folders copied from the PC's install folder, unchanged | `pc-install-backups/` | |

### History kept word for word
- **"Add full Pocket Gamemaster 0.3.26 exactly as installed on the PC"**: all 700 program files, byte for byte.
- **"Apply Pocket Gamemaster 0.3.34 update"**: the update zip's files on top. Every one matches the release fingerprints in `patch/Install-Update.bat`.

`node_modules` isn't stored here. GitHub reinstalls it when it builds the app.

## Automatic updates

### Desktop app
The app already has an updater built in (`app/main/updates.js`). It checks GitHub a few seconds after it starts and again every 4 hours. It downloads new versions in the background and installs them when you close the app.

**One-click install or reinstall:** download https://github.com/karmellolee123-afk/pocket-gamemaster/releases/latest/download/Pocket-Gamemaster-Setup.exe and double-click it. It closes the app if it's open, reinstalls, and opens it again.

It only switches on in a copy installed from this repo's **Setup .exe**. Install that once from the Releases page. After that, updates come in by themselves. Character saves are kept in Documents and aren't touched.

### Foundry module
In Foundry, go to Add-on Modules → Install Module → Manifest URL and paste:

```
https://raw.githubusercontent.com/karmellolee123-afk/pocket-gamemaster/main/foundry-module/pocket-gamemaster/module.json
```

After that, Foundry's **Check for Updates** button finds new versions by itself.

## Tests

`cd tests && npm install && npm test` loads the real app in a simulated browser and checks the 3.5 math. GitHub runs them on every change and before every release.

## Releasing a new version

GitHub Actions builds everything (`.github/workflows/release.yml`). Each release is syntax-checked first and stops if a version number doesn't match.

**Desktop app**
1. Change files in `app/` and bump `version` in `app/package.json` (and `app/package-lock.json`), for example to 0.3.36.
2. Go to Actions → Release → **Run workflow** and type the tag, for example `v0.3.36`. GitHub syntax-checks the app, builds the Setup .exe into a hidden draft, checks every file is there, then publishes it as Latest. Installed apps pick it up within a few hours.

**Foundry module**
1. Bump `version` in `foundry-module/pocket-gamemaster/module.json` and change the version in its `download` link to match.
2. Go to Actions → Release → **Run workflow** and type `foundry-v1.8.10`, or make a release with that tag. The bundled copy in `app/foundry-module/` should be kept the same.
