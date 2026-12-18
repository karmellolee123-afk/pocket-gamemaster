# Pocket Gamemaster

A video-game style D&D 3.5e character HUD with its own local AI gamemaster, plus **Pocket Gamemaster Link**, a Foundry VTT module that connects the app to your table.

| Part | Folder | Current version |
|---|---|---|
| Desktop app (changed files from the 0.3.34 update) | `app/` | 0.3.34 |
| Foundry module | `foundry-module/pocket-gamemaster/` | 1.8.9 |
| Desktop update installer and notes | `patch/` | 0.3.34 |

> `app/` currently holds the 33 files that the 0.3.34 update replaces, not the whole program. The rest of the app (`main/main.js`, the HTML/CSS and the other renderer files) still needs adding before full desktop auto-updates can be built.

## Foundry module: automatic updates

Install once in Foundry with this manifest URL (Add-on Modules → Install Module → Manifest URL):

```
https://raw.githubusercontent.com/karmellolee123-afk/pocket-gamemaster/main/foundry-module/pocket-gamemaster/module.json
```

After that, Foundry's **Check for Updates** button finds new versions by itself.

> The repo must be **public** for Foundry to read this link.

## Releasing a new version

Releases are built automatically by GitHub Actions (`.github/workflows/release.yml`).

**Foundry module**
1. Bump `version` in `foundry-module/pocket-gamemaster/module.json` and change the version in its `download` link to match.
2. Push, then tag it: `git tag foundry-v1.8.10 && git push --tags`

**Desktop update**
1. Change the files in `app/` and bump `version` in `app/package.json`.
2. Update the hashes and file list in `patch/Install-Update.bat`.
3. Tag it: `git tag v0.3.35 && git push --tags`

Every release is syntax-checked first. A release stops if the tag and the version number don't match.

## Installing the desktop update

See `patch/README.txt`. In short: extract the zip, close Pocket, run `Install-Update.bat` and type `UPDATE`.
