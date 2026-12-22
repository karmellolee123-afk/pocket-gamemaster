# What Pocket Gamemaster already does (0.3.42)

A Windows desktop app (Electron) for D&D 3.5e: a video-game style character HUD, a local AI gamemaster that runs on your own PC, DM tools, and a live link to Foundry VTT.

## Character sheet and rules engine
- **Full 3.5 rules layer** (`d35.js`): race, classes (multiclass and gestalt), ability scores, skill ranks, Misc/Temp boxes and gear all calculate into stats, saves, BAB, attacks, pools and features. Bonus types stack the way the rules say.
- **"Why is it 21?"**: hover or right-click any number to see the exact sum behind it (`qol.js`, `sheet35.js`).
- **Effects engine** (`effects35.js`): feats, class features, race traits, items, buff spells, conditions and tactics are written as real modifiers, not just text.
- **Built-in 3.5 SRD**: classes, races, feats, skills, spells, psionic powers, monsters, magic items, special materials, weapons, armor, goods, conditions, domains and the full rules text, all searchable offline (Compendium).
- **SRD fixes** (`fixes35.js`): corrections that also update characters saved before them.
- **Level Up wizard**: pick the class, see the HP gained, ability increases every 4th level, feats (locked ones show what's missing), skills (cross-class skills take half ranks) and spells.
- **Build planner**: plan future levels (class, feats, ability increases) and see BAB, saves and HP at each one, with warnings for anything that won't be legal yet. It also shows the earliest level you qualify for each prestige class.
- **Rules check**: a badge counts feats without their prerequisites, skill ranks over max, and prestige classes taken without their requirements, with a "DM allowed" option for each.
- **Export**: copy a 3.5 stat block, or print the character sheet or save it as a PDF.
- **Templates**: half-dragon, vampire, lich and others, scaling with Hit Dice.
- **Native campaign classes**: a large catalogue of extra classes, including revamped Ranger and Tall Knight previews.
- **Spellcasting**: preparing spells with metamagic, concentration, arcane spell failure, domains, spontaneous cure/inflict, summon nature's ally swaps, specialist schools, spell-like abilities and psionics (Psion/Wilder).
- **Companions**: animal companion, familiar, paladin's mount, cohort or anything else, each with its own sheet that grows with your level.
- **Doubles and clones**: mirror images, summons and shadow clones with their own HP, AC, attacks and countdown timers.
- **Crafting**: persistent crafting projects with payments and real checks.
- **Items**: category tree and tags; potions, scrolls and wands cast their spell.
- **Triggers**: "When … do …" rules on abilities (on crit, on damage, below half HP, start of round, rest…).
- **Formula helper**: a "Grows…" button writes level-scaling formulas for you.
- **Optional campaign rules**: table-supplied house rules that never override the SRD.

## Combat
- **Dice**: d20 checks, attacks with crit confirmation, damage, roll cards, a combat log, and a dice tray with pools and custom expressions.
- **Full attack preview**: every swing before you roll, what applies to each one, and the exact dice to pick up after you mark hits.
- **Attacks that cost something**: an attack can spend a pool, an action or uses first, and won't roll if you can't pay.
- **Guided 3.5 checks**: grapple, trip, bull rush and others, step by step.
- **Hotbars**: pages, form-specific bars, extra bars, and a picker sorted like Baldur's Gate (attacks, items, spells, Sp, Su, Ex).
- **Battle board / Field**: movable boxes, HUD, conditions with Remove / Ask DM, combat tools, target selection, reset combat.
- **"What can I do to this target?"**: filters your options by what the party knows about the target.
- **Body tab**: injuries and limbs on a body figure.

## Importing and homebrew
- **Character import**: from a PDF character sheet; matches feats, items and features to the SRD with their effects working, and lets you review it before creating the character. The local AI can help.
- **Homebrew library**: classes, races, feats, spells and items you made or read from Word, PDF or text files, including whole sourcebooks. Share them through Foundry. Revision tracking with three-way updates.
- **Class reader**: turns a Word, PDF or text class description into a working class (hit die, BAB, saves, skills, level table).
- **Sourcebook Studio**: the local AI drafts, the rules are checked, and you approve.
- **Boss documents**: the DM reads a file of bosses into homebrew monsters with phases, recharge powers and damage tiers.
- **Starter kits**: one-click bundles of editable data.

## The Gamemaster (local AI)
- **Local AI gamemaster** using node-llama-cpp, running entirely on your PC. You download the model inside the app, and nothing is sent online.
- **Looks up the rules first** (`rulebook.js`): finds the built-in rules that match your question, answers from them, and links each one so you can check it.
- **Ask about anything**: right-click a number, a feat or a rule to ask about it.
- **Chibi gamemaster companion**: an animated character (race, colors, hair, outfit, pose and expression all changeable) with pets. She walks around, reacts to rolls, crits, level ups and dying, can be picked up and thrown, and gives gifts. She has several personalities with hundreds of lines, imported Shimeji packs, and a mini-games corner.
- **Azalea's library**: an illustrated, interactive reference library on top of the compendium.

## DM mode
- Party overview from Foundry, an encounter builder with runnable SRD monsters, a monster browser, monster advancement (more Hit Dice, target CR, templates, class levels, boss scaling) and editable monster sheets.
- Rewards: XP, levels, items with hidden info, coins, story unlocks and boons. House rules pushed to players.
- "Test this ability" on a throwaway copy of a character, with rulings remembered.
- Downtime projects that advance when the DM moves time forward. Player-side travel planning.

## Foundry VTT link (module 1.8.11)
- Live link over your local network: rolls go to Foundry chat, HP and conditions sync both ways, and Foundry's combat tracker drives the rounds.
- Party frames, "On the map" (who's on the scene, with their pictures; players never see enemy HP or AC), and click to target.
- Character pairing per Foundry world, user and actor, with pause sync.
- The DM can hand out items, rewards and homebrew. Scene link and a local token library with numbered token placement.

## Safety, saving and settings
- Characters are saved as files in **Documents → Pocket Gamemaster**, with backups, a Trash with restore, recovery files, and failed-save warnings with retry.
- Waits for every save before closing or restarting for an update. If a save failed, it asks: retry, export a recovery file, or close anyway.
- Automated rules tests (`tests/`) run the real app on every change and before every release.
- Undo, a combat log, themes, ambient effects, sound effects (synthesized, no files), zoom, an "Adventure" RPG-style layout or Classic, and a settings page with categories.
- **Automatic updates** from GitHub Releases (from 0.3.35 on).
