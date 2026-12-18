# Pocket Gamemaster Link (Foundry module)

This small module connects Foundry to the Pocket Gamemaster app. Rolls go to Foundry chat, HP and conditions stay in sync, the DM sees everyone's sheets and can hand out loot, XP and unlocks, and the group can share homebrew. It works with Foundry 11 to 13 and the D35E system.

Pocket Gamemaster has to run on the same computer as the browser (or Foundry app) you play in.

## Install it (the DM, once per world)

**Self-hosted Foundry**

1. In Pocket Gamemaster, click the Foundry button in the top bar, then **Open the module folder**.
2. Copy the `pocket-gamemaster` folder into Foundry's `Data/modules` folder. On Windows that's `%LOCALAPPDATA%\FoundryVTT\Data\modules`.
3. Restart Foundry, open your world, and turn on **Pocket Gamemaster Link** in Manage Modules.

**The Forge**

1. Upload `pocket-gamemaster.zip` and `module.json` (both in the module folder) to your Forge Assets Library.
2. Copy the zip's link, paste it into `module.json` as the `"download"` value, upload `module.json` again, and copy its link.
3. In The Forge: My Foundry → Add-on Modules → Install Module → paste the `module.json` link. Then turn it on in your world.

## Link your app (every player)

1. Start Pocket Gamemaster and click the Foundry button in the top bar. It shows your 6-digit link code.
2. In Foundry: Game Settings → Configure Settings → Pocket Gamemaster Link → paste the code into **Link code**.
3. The Foundry button lights up when you're linked. Each app follows the character assigned to that user in Foundry (User Configuration); players without one use the first character they own.

## Updates

When the DM publishes a new app version through Foundry, everyone's app offers to update itself. The first update asks you to trust the DM's publisher key; after that, only updates signed with that key are accepted.
