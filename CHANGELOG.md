# Changelog

## 0.3.73
- **Action pills show what's left** (Std 1/1, Swift 2/2…). Click spends one, including linked actions (your table's full-round rule). Right-click, or click a spent one, for: get one back, +1 this round, −1 this round, or +1 every round (adds an "Extra … action" ability you can switch off).
- **Conditions limit your actions by the rules:** dazed, stunned, paralyzed, helpless, unconscious, cowering or fascinated = no actions; staggered or disabled = one move or one standard, no full-round; nauseated = one move only. A warning shows under the pills and locked actions show a 🔒.
- **Actions list** (⚔ Actions, next to Dice): every 3.5 combat action grouped by cost, marked safe / provokes / may provoke, greyed out when you can't afford it. Clicking spends the right action. Total defense, Fight defensively and Charge use your own abilities; trip, bull rush, disarm, sunder, grapple and feint open the guided maneuver check.

## 0.3.72
- **Fewer tabs:** Journal is one page (Notes, Quests and People side by side, tonight's rolls underneath) plus the Compendium. Companions moved under Character. The Bestiary tab is gone (it's the Compendium's Monsters section). Old pages still open from the command bar and links.
- **Hide tabs you never use:** Settings → Appearance → Tabs to show, per player.
- **No duplicate ways to the same place:** the Bag/Sheet/Abilities/Journal/Quests/Camp chips in the top bar (the tabs do that; keyboard shortcuts still work), Level up and Loadouts on the Campfire (they're on Character and Gear), Combat tools on the Journal (it's on the Field), and the DM tool links in Settings (that's the Game Master tab).
- **Settings on one page:** every section on one scrolling page, the list on the left jumps to it and follows your scrolling, search jumps to the right section. Colour-blind mode and tabs settings are proper switches in an Accessibility & tabs card. Connection & updates and Interface detail moved into their sections.
- **Best attack** (Field, top right): hit chance on every swing, crit odds and expected damage against the target's AC (from Foundry, or type it), with concealment. Tries every Power Attack number and tells you the best one, one click to use it.

## 0.3.71
- A real roulette wheel: 37 pockets in European order. It spins, the ball drops into the number that came up, and the result shows when it lands. In the solo Wheel and on the DM's live table. Motion off skips the spin.

## 0.3.70
- Sub-tabs are a row under the main tabs on every page (no more left sidebar eating the screen).
- "Tidy up" and "Customize layout" moved up into the page title row instead of taking their own line.
- Inventory header wraps cleanly instead of squashing (Sort, Select, shops, Grid/List, Add item).
- Clover look: the sub-tab row is readable again.
- Live casino table: results say "Won", "Lost" or "Push" instead of "Paid 0 gp".

## 0.3.69
- Removed the Campfire button from the top bar (Campfire is a tab now).

## 0.3.68
- **Fixed:** tabs at the top squashed the Vault, Codex, Northern Saga, Clover and Arena looks into the left side. Every look is full width again. Side-rail looks (Persona, Frontier Pilot, Orbit) use the full width too.
- **Esc menu removed** while tabs are at the top: no Menu button, and Esc no longer opens the full-screen menu (Esc still closes pop-ups).
- **Casino games are clearer:** "How to play" steps for each game, real dice with pips, your bet shown while you play, every bet button says what it pays, and Liar's Dice spells out the claim ("at least 3 fours among all 10 dice").
- **Live casino table:** a green felt table with the dealer at the top, the pot and the result in the middle, and players in seats around the rail (chips, cards, whose turn it is, a turn timer). The DM deals, rolls or spins, can hit or stand for a slow player, kick, pause, skip and start the next hand, and sees his own face-down card.

## 0.3.67
- **One page, tabs at the top.** Every screen (The Field, Campfire, Character, Abilities, Gear, Journal, Homebrew, Settings, DM) is now a tab across the top — no more jumping into a separate full-screen menu. Works in every look. Turn it off in Settings → Look ("Tabs at the top") if you want the old menu back.
- **DM shop: add lots of items at once from the rulebook.** Session → Shop has a new "Add from the rulebook" card: search gear, weapons, armour and magic items, tick as many as you want, set stock for each, pick the shop, set a price % and restock days, then add them all in one click. Prices round up to coins the shop accepts. The 50-item shop limit still applies.

## 0.3.66

The old animations are gone; only each layout's own moments play now.
- **The old centre-screen banner is retired.** "Round 2", rests and abilities going off now show in your layout's own style (slashed panels, speech bubble, terminal box, carved banner…). "Round 1 / Encounter started" and "Encounter over" no longer double up with the fight start and fight end moments.
- **The old "Critical hit" text is gone**; a confirmed critical plays your layout's natural-20 moment instead.
- **The old portrait glow and spark burst, and the quick bar shaking when you take damage, are gone.**
- **The old layout menu pop-ins (Ink Riot's slam, Arcane Codex's page flip) are gone.**
- In Arena Clash, an ability that fires on its own plays the super move cut-in.
- With motion turned off, those messages show as a normal notification instead.

## 0.3.65

Arena Clash rebuilt as a real fighting-game screen.
- **A versus HUD across the top**: your portrait and name on the left with a long slanted health bar (green at full, yellow once hurt, blue for temporary HP, a red trail that drains after a hit) and your two party members' mini bars under it; **your target mirrored on the right** with its health (or how hurt it looks) and AC; the **round in a medallion** in the middle (∞ outside a fight).
- **Energy gauges**: every resource bar on the quick bar becomes a segmented blue gauge with a big stock number that pulses when full.
- **Inspiration as 7 glowing orbs** under the medallion.
- **Fight start**: the screen splits blue vs red with your name against your target's, a big **VS**, then **READY? → FIGHT!**
- **Super move cut-in**: using an ability that spends a resource letterboxes the screen and flashes its name over speed lines.
- **Hit counter** on your side of the screen: hits this round plus the damage total.
- **The menu is a character-select roster**: square tiles, the picked one glows gold, with a big icon beside it.

## 0.3.64

A new layout, a much better terminal, and every layout's animations redone.

**Arena Clash (new layout)**
- An anime fighting-game HUD: huge slanted gold health bar, energy-gauge resource bars, bold italic lettering, slanted panels and a speed-line arena behind everything.
- **"ROUND 1… READY?… FIGHT!"** when a fight starts, a **character cut-in + "CRITICAL!!"** super flash on a natural 20, **"K.O.!"** when the fight ends, a **power-up aura** on level up, and a **combo counter** ("3 HITS") for attacks in the same round.

**Vault Terminal, rebuilt as a real CRT**
- Curved, vignetted screen with phosphor glow, a rolling scan bar, a subtle flicker and a blinking cursor on every heading.
- Segmented bars, [ BRACKETED ] buttons, glowing icons, a hex-dump menu and a CRT power-on when the menu opens.
- Boot-up text when you switch to it, **"!! HOSTILE DETECTED !!"** with static when a fight starts, typed **level-up** readout.

**New animations for every layout**
- Every layout now has its own moments for: switching to it, a fight starting, a fight ending, a natural 20, a level up, and a **transition when you change section**.
- **Ink Riot**: slashing red/black/yellow panels, halftone, "BATTLE START!", a star-burst "CRITICAL!", "RANK UP!".
- **Clover Cove**: falling leaves and petals, a bouncy speech bubble, sparkles for "Amazing!", a balloon on level up, a soft iris wipe.
- **Starwatch**: radar sweeps, a red-alert pulse for "CONTACT", a targeting reticle for "DIRECT HIT", a scan-line wipe.
- **Arcane Codex**: a wax seal slams down, runes fly out on a natural 20, a page-turn between sections.
- **Frontier Pilot** and **Northern Saga** keep their drop-in, lock-on, compass, constellation and wisps, now with fight-end moments and section wipes.
- Every other skin gets a clean card for fights, natural 20s and level ups.
- Big hits shake the screen. All of it turns off with Settings → motion.

## 0.3.63

Big moments for the Frontier Pilot and Northern Saga layouts. All effects are drawn for Pocket Gamemaster and stop when motion is turned off.

**Frontier Pilot**
- **Neural-link boot-up** when you switch to it: a scan line sweeps the screen, your name types in, the HUD corners lock on.
- **Drop inbound** when a fight starts: a streak falls from the sky, an impact flash and the screen shakes.
- **Core online** burst on a natural 20; **upgrade installed** when you level up.
- **Lock-on brackets** close around your target card when you pick a new target.
- The movement pill becomes a **speed readout**; panels get a **scan sweep** on hover; dropships drift across the backdrop.

**Northern Saga**
- A **compass bar** at the top with your **active quests as gold markers** (hover for the name).
- A **location banner** fades in when you change section ("Gear", "The Campfire", "Journal"…).
- A **shockwave** when a fight starts.
- **Level up** draws a **star constellation** with "Your legend grows".
- A natural 20 pulls **glowing spirit wisps** into your portrait.
- The **northern lights shimmer**, smoke rises from the hall, fog drifts, and snow keeps falling.

## 0.3.62

Two new whole-app layouts (the palette button next to Menu, or Settings → Interface layouts). No Link module update needed.
- **Frontier Pilot**: a pilot's helmet HUD over a frontier world at sunset: orange and cyan readouts, cut-corner panels, hazard-striped quick bar, a left command rail and a full-screen mission-style menu.
- **Northern Saga**: carved stone, gold trim and runes, a mountain hold under the northern lights with falling snow, top shortcuts and a centred carved-stone menu.
- All art is drawn for Pocket Gamemaster; your panel positions, colours and hotbars stay as they are.

## 0.3.61 (Link module 1.8.21)

- Open Turn overview on the Field to review actions, timed effects, spells, and reactions. Review your last fight after combat.
- Compare two class choices, check feat requirements, and roll spell resistance and dispel checks.
- Plan watches and camp duties, give companion orders, and track objectives, relationships and consequences in the Journal.
- Game Masters can hold reinforcements, track group checks, and schedule local events on the campaign calendar.
- Build conditional homebrew bonuses, choose Field detail in Settings, and check the Foundry connection. Desktop builds save extra character copies before updates.

## 0.3.60 (Link module 1.8.21)

- Inspect gear beside what you wear, sort favorites first and protect items from sale.
- Build magic weapons and armor with seven properties and a price calculator in the item editor.
- Game Masters can save reward templates with pictures, export a private collection and track curses and identification DCs in Secrets. Update Link before sending enchanted gear or artwork.
- All 280 remaining catalog placeholders now have categories. Added 234 prices and 145 weights where listed. Supplemental effects still need manual review.

## 0.3.59 (Link module 1.8.20)

- Game Master → Rewards → Custom item now lets you enter equipment stats, bonuses, charges, value and description. Edit each reward before sending. Private notes remain on the DM’s computer. Update Foundry Link to 1.8.20 and both desktop apps to 0.3.59.

- Find 20 more artifacts and read the rules for the Annulus and Psicrown of the Crystal Mind. The catalog now has 5,831 entries, including 280 index-only listings.
- Equip several Ioun Stones at once. Pink grants Constitution and deep red grants Dexterity. For existing stones, choose Orbiting stone under Worn on.
- Apply skill bonuses from climbing, swimming and jumping rings, selected crystal masks and third eyes. Correct the Strength bonus from Gauntlets of Ogre Power. Other special abilities may still require manual handling.

## 0.3.58 (Link module 1.8.19)

- Search all gear together in All items. Filter by source, material or type, including masterwork and +1 through +5 gear.
- Explore 5,811 entries including equipment variants, treasure, poisons, mount armor and psionic items. The catalog is still growing. 282 listings marked Index only need book details. Check Manual items with your DM for effects and enchantments.
- Customize an item before adding it or use an existing item as a template. Preview weight, damage, armor and charges. Add your own searchable tags.
- Name extra equipment slots for each character. Removing a slot returns its equipped item to your pack.
- Keep your existing Foundry Link 1.8.19.

## 0.3.57 (Link module 1.8.19)

- Game Master → Shops lets you set up recurring merchants and assign crafting commissions. Update the Foundry Link module and Pocket on both sides.
- Open Gear → Inventory when a shopkeeper is visible. Check the coin rules, quantity and remaining purse before buying. Trained characters can appraise purchases for hidden discoveries.
- Select multiple items and move them to one bag in a single step. Enhancement tiers now show the selected bonus and price.
- Journal holds your session log and tools. The separate Session button and Table tab are gone. Clover Cove has darker lettering, and all five layouts have direct field shortcuts.
- Open Journal → Guide for a walkthrough.

## 0.3.56 (Link module 1.8.18)

- Choose Ink Riot, Clover Cove, Vault Terminal, Arcane Codex or Starwatch from the palette next to Session. Each character remembers its layout. Choose Gilded Tavern to return to the original menu.
- Open Session to search your sheet and rules offline, link journal notes, compare builds and review your session. Find daily copies of your character in History.
- Try equipment before committing to a change, check your odds against a target and buy back recently sold junk.
- Update the Foundry Link module for party votes, shared supplies, coin splits and loot claims. The GM can prepare encounters and other session notes in Pocket.


## 0.3.55 (Link module 1.8.17)

Play together at the DM’s casino. Update the Foundry Link module, then go to Campfire → Games of chance to join.

- Take turns against one dealer in Twenty-One, bet on the same Wheel spin or Over/Under Seven roll, or bluff your friends in Liar’s Dice. Only you can see your dice. The last player with dice wins the pot after any house cut.
- Your bet comes out of your purse when you join. Stay linked until the DM pays out. If you miss a payment, use Check seat or payment while the DM’s app is still open.
- DMs can open a shared table under Game Master → Casino, set the turn timer and pot cut, pause, skip turns or remove players. A timeout stands in Twenty-One and costs a die in Liar’s Dice. Closing the table returns unsettled bets.
- All five solo games are still available when there’s no shared game.

## 0.3.54 (Link module 1.8.16)

Games of chance, with your real coins.
- **Campfire → Games of chance**: Twenty-One, Over/Under Seven, the Wheel, Liar's Dice (Sense Motive can read the dealer's bluff) and Three-Card Monte (the dealer may cheat; Spot can catch the switch and you can call him out).
- Bets come out of your purse and winnings go back in; every bet can be undone and goes in the log. The table shows your purse and how you're doing tonight.
- **Game Master → Casino**: open a table for the party with a name, minimum and maximum bet, which games, and how much the house favours itself (generous, standard, stingy). Close it any time, and choose whether players may still play at their own Campfire.
- The DM sees every bet and result as it happens, with each player's running total.
- The house setting is shown on every player's table and applies to everyone; the DM can't fix a single roll.
- **Update the Pocket Gamemaster Link module to 1.8.16** in Foundry for the DM's table to reach players. Playing at your own Campfire works without it.

## 0.3.53

Coins without the maths. No Link module update needed.
- **The DM can give any coin**: Hand out rewards has PP, GP, SP and CP boxes instead of just Gold.
- **＋ and − by each coin in your Bag**: click ＋ by GP, type 200, and it's added to what you have.
- **Type +200 or −50 in a coin box** to add or spend instead of replacing the number.
- **＋ Add coins** takes a mix at once ("2 pp 50 gp 5 sp"; start with a minus to spend).
- **Spending more of one coin than you have breaks a bigger coin and gives change** (5 gp with only 2 gp breaks a platinum). If you can't afford it, nothing changes. Every add or spend can be undone and goes in the log.
- **Rolled durations**: an ability can last "1d4+1 rounds"; it's rolled each time it starts and tells you the result.

## 0.3.52

Fixes.
- **The "Drop on someone to give it" bar no longer gets stuck on screen.** It goes away when you stop dragging, drop anywhere, press Esc, click, or change page (before, it could stay up if the item redrew mid-drag).
- **The Bag's "Select" and "Shop" buttons no longer repeat across the whole inventory bar.** Two add-ons kept re-adding them on every redraw.
- The same kind of repeat can no longer happen to the quick bar slot menu ("Rename on the bar", "On every page") or the item history.

## 0.3.51

The game asks at the right moment, tracks your movement, and the hotbar gets named pages. No Link module update needed.

**Pop-ups at the right moment**
- **Situational bonuses on the roll card**: roll a save and it asks "Does any of this apply? +2 Still Mind vs. enchantment". Click to add it; click again to take it off. Works for checks, saves and attacks (to-hit and damage).
- **Evasion / Improved Evasion** say on a Reflex save card what happens: no damage, half, or full.
- **Stunning Fist** on an unarmed attack card: "Declared Stunning Fist on this attack" spends the use (even on a miss, per the rules).
- **Cleave / Great Cleave** after you mark a melee hit: "Did that drop it?" rolls the extra attack and its damage.
- **Defensive Roll** when a hit drops you to 0: roll the Reflex save (DC = the damage); on a success you get half back.
- **Deflect Arrows / Snatch Arrows** when you take damage in a fight: one click undoes a ranged hit (once per round).
- **Below half HP**: offers your healing ability (Wholeness of Body, Lay on Hands, a cure potion…).
- **Fast healing / regeneration**: heal at the start of each round.
- **Your usual openers**: the stances you turned on in the first round of your last fight are offered when the next fight starts.
- **Diehard** and **Slippery Mind** remind you when they matter.
- Every pop-up has **Don't ask again**; turn one back on from its ⋯ on the Abilities page (**Ask me again**), or turn all of them off from **Manage**.

**Movement this turn**
- In a fight, a **Move 20/30 ft** pill sits above the main button. With Foundry linked it reads your token and measures the 3.5e way (diagonals 5, 10, 5…).
- It says what's still allowed: full attack and 5-ft step, move action used, double move, run, past your limit.
- Click it to add 5 / 10 ft or a whole move, mark **difficult terrain** (costs double), a **5-foot step**, **Charge** or **Run**, or start over.
- A full attack card warns you when you moved too far for one.

**Hotbar pages with names**
- The page counter shows the page's name; click it for the list: switch, **rename**, **new page from a template** (Combat: attacks and actions; Out of a fight: utility, healing, items; a copy; empty), delete.
- **Switch automatically** to a page when a fight starts, and to another when it ends.
- Right-click a slot → **On every page** keeps that slot on all your pages (a blue dot marks it).

**Before → after**
- Hover a toggle or stance (on the quick bar or its **Turn on** button) to see exactly what changes: to-hit, damage, AC, saves, initiative, speed. Worked out on a throwaway copy, so nothing is spent.

## 0.3.50

- **Campfire moved to the top bar**, next to Editing and Inspiration, as its own button. It's for between fights, so it's off the combat bar. The **R** key still opens it.
- The combat bar's **⋯** now holds End fight, Time and **Rest** (for a quick rest without opening the Campfire).

## 0.3.49

The Abilities tab and the quick bar, rebuilt after a review with ChatGPT and Gemini. No Link module update needed.

**Abilities tab: one page instead of two views**
- One list grouped by where things come from (or by action type), with search and filters: **All · Ready now · Use · Toggles · Passives · ★ Starred**, plus an action-type picker. Search finds effects too ("reflex", "swift", "initiative").
- **Each row says what it does for you, in numbers, and whether it's really counting**, straight from the rules: "+4 initiative · Counting", "+2 saves vs. enchantment · Only sometimes", "+1 dodge AC (against the opponent you pick)". Feats no longer show their prerequisites where the effect should be.
- **Uses** show as pips (up to 5) or a number. **Use / Turn on / Turn off** and the amount box sit on the row. One star; Edit, hotbar, house-rule off and Delete live in **⋯** (class and race features can't be deleted by accident).
- **Click a row** for the details panel: full text (filled in from the rulebook when the sheet had none), where it came from and at what level, Ex/Su/Sp, each bonus with its own status, prerequisites ✓/✗, and **what it leads to** (Dodge → Mobility → Spring Attack, with what you still need).
- **Feat slots** counted properly ("7 of 7 chosen", free class feats like a monk's Improved Unarmed Strike aren't counted as picks). An unspent feat gets a **Pick** button.
- Each class shows **what you get next level** ("Next at Monk 9: Improved evasion").
- **Needs attention** appears only when something's wrong: a feat to pick, a choice to make, something not counting, a build issue.
- Gear effects and consumables are separate groups; tactics are folded; conditions stay on their own page. The old card page is still there as **Cards**.
- "What makes you special" moved to Character → Background.

**Quick bar**
- **Every slot shows its name**, so two swords aren't a guess. Right-click a slot → **Rename on the bar** for a short name.
- **Why you can't use something shows on the slot**: a red cost you can't pay, 0 uses left.
- **Empty slots fade out** until you hover the bar. One page? The page arrows hide.
- **Resource bars carry their full names** ("Fighting Spirit", "Resolve Points").
- **Hover an ability** to light up the resource and action it spends. **Hover an action** (Standard, Swift…) to highlight what you can do with it.
- Actions are **labelled pills**; attacks of opportunity are one **AoO 1/1** counter (click to record one); the unlimited Free action is gone.
- **Dice** behind one button. **End fight, Time, Campfire** behind ⋯ next to the main button.
- **AC, Touch, Flat-footed and saves** next to your portrait; race and class moved into the portrait's tooltip.
- **☰ All actions**: everything you can do, grouped by action type, with search; use it or put it on the bar in one click.
- Fits 1280-wide windows without cutting off slots.

## 0.3.48

Waves 2 and 3 of the feature list, a tidier home screen, and fight-night tools. **Update the Pocket Gamemaster Link module in Foundry to 1.8.15** (Foundry → Add-on Modules → Check for Updates) for flanking, map pings, party skills and selling.

**In the fight**
- **Stances row** under the fight strip: Power Attack, Combat Expertise, Fight Defensively, Total Defense, Charge, Rage. One click each; the amount box sits right next to it (no popup).
- **Reactions row:** attacks of opportunity left this round (click to record one), a readied action that clears when the round moves on, and your immediate-action abilities.
- **Full attacks one swing at a time,** with the target noted on each swing so you can switch targets between swings. "All at once" if you prefer (remembered).
- **Flanking from the map:** you and an ally on opposite sides of your target adds +2 to melee attacks by itself.
- **Target card:** 📍 Ping it on everyone's Foundry map, and **Recall lore**: a Knowledge check (DC 10 + its Hit Dice) that reveals immunities and weak spots. Your spellbook then flags spells it shrugs off and the good picks.
- **Party skills** (Combat tools): who in the party should roll Spot, Diplomacy and the rest.

**Your character**
- **XP bar** in Experience and under your name, with **+ Add XP** that can split an encounter ("1200 / 4"). Hidden for milestone games.
- **Resistance icons** on Defenses: 🔥 ❄️ ⚡ 🧪 🛡️ and more.
- **What makes you special** on the Feats page; star (☆) any ability to list it there.
- **Inspector:** right-click a number → "Keep it open (Inspector)" for a side panel with every bonus, what doesn't stack and why.
- **Respec last level** (Campfire): back to before your last level-up so you can choose again.
- **Feat finder:** filter feats by what they improve (Attack, AC, Saves, Skills, Spells…) and "only ones I qualify for".
- **Spell sets:** save today's preparations as "Dungeon day" and load them in one click.
- **Inspiration** now says "Inspiration" next to the ✦.

**Gear**
- **Camp chest:** leave things at camp; they stop counting toward your load.
- **Sell to a friend:** set a price; they accept, the coins move, the item moves.
- **Drag an item onto a portrait** to give it.
- **Select** several items and move, tag, junk or delete them at once.
- **Shop:** buy from the rulebook with a cart and a total, paid from your purse.
- **Identify:** mark an item unidentified ("Unidentified ring") and identify it later.
- **History** on every item: what happened to it and when.

**Table and sessions**
- **Tonight's rolls** (Journal): nat 20s, nat 1s, average d20, coldest streak, best moment, and a **Session recap** to copy.
- **Night watches** (Campfire): split the night, see your watch, roll Spot and Listen.

**Home screen and settings**
- **Tidier home screen:** boxes go in order (fight first, then defense and offense, checks, map). Long boxes go two columns wide instead of tall, and anything still long gets a **Show all** button. **Tidy up** re-packs a messy layout (Undo puts it back).
- **Layouts:** save a box layout and use it on any character.
- **Settings search** and **colour-blind mode** (blue and orange with shapes instead of red and green).
- **Controller support:** D-pad or stick moves, A presses, B goes back, bumpers flip menu tabs.

## 0.3.47

See who you're attacking, your own shortcut keys, and the class line fixed. **Update the Pocket Gamemaster Link module in Foundry to 1.8.14** (Foundry → Add-on Modules → Check for Updates) so token pictures come through.

- **Enemy token pictures from Foundry:** target a token in Foundry and a card sits above your hotbar with its picture, name, how hurt it looks and its conditions (only what the DM's Link settings allow; the DM also sees exact HP and AC). Several targets show "+2 more"; × drops the target in Foundry too; click the card for "What can I do to this target?".
- **Attack roll cards say who you're hitting:** "You → [face] Goblin Boss".
- **Token pictures actually show:** the Link module now sends small copies of each token picture (once each), so faces appear on the target card, the map list and the target picker instead of letters. Works with self-hosted games and animated tokens.
- **Shortcut keys in the top bar:** I Bag, C Sheet, K Abilities, J Journal, L Quests, R Camp, plus ? Keys. Click them or press them.
- **Change any key:** ? → Change keys, click a key and press the new one; clashes swap. Next round, target, command bar and the Q/E tab flip can be changed too. Saved per PC.
- **Fixed: the race and class line under your name** was saved once when the character was made and never updated. It now follows the classes on your sheet (gestalt shows A // B). A subtitle you type yourself stays; clear it to go back to automatic.
- **"Name said as"** in Story → Description shows next to your name in the top bar.

## 0.3.46

The table plays together: DM checks, loot piles, quests, inspiration, aid another, shared buffs, and fewer clicks for everyday jobs. **Update the Pocket Gamemaster Link module in Foundry to 1.8.13** (Foundry → Add-on Modules → Check for Updates). Gifts, checks, loot and aid now go through a verified channel, so both the DM and players need 1.8.13.

- **DM group and secret checks:** Game Master → Party → "Group check" or "Secret check". Players get a card that rolls on their own sheet (with the advantage choice); secret checks roll quietly and only the DM sees the totals. Results land in one list on the DM's screen. (Secret checks never actually worked before: Foundry dropped them. Fixed.)
- **Loot piles:** the DM types the items ("rope, dagger, potion of cure light wounds") and posts the pile; every player sees it and claims items. First come, first served, and the item lands straight in the claimer's bag.
- **Quest log** (Journal → Quests, or press L): quests with steps you tick off, active / done / failed, notes. The DM can send a quest to the whole party.
- **People & places** (Journal): everyone you meet and everywhere you go, searchable.
- **Inspiration:** the ✦ in the top bar. Spend, gain or set; the DM can award it.
- **Aid another:** in Combat tools and the fight strip. Pick a friend and they get +2 on their next check, attack or AC, used up automatically.
- **Share a buff:** an active buff (Bless, Haste…) gets a Share button that puts a copy on a friend's sheet.
- **Junk:** "Mark as junk" on any item, then one "Sell junk" button sells them all at half price and adds the coins. Items with no price of their own use the SRD price; ones it can't price are flagged.
- **Duplicate** any item from its menu.
- **Reminders:** Campfire → "Set a reminder" fires when Foundry's clock reaches that in-world time.
- **Keys:** I bag, C character, K abilities, J journal, L quest log, R campfire, H home, ? for the list. (Q / E still flip menu tabs.)

## 0.3.45

Tighter boxes, no more jumping, works at any window size, potions, equip from your bag, giving items to friends, Foundry's clock on your sheet, buff routines and loadouts. **Update the Pocket Gamemaster Link module in Foundry to 1.8.12** (Foundry → Add-on Modules → Check for Updates) for giving items, the clock and party rests.

- **Give items and coins:** "Give to…" on any item. Your other characters get it at once; a friend at the table (through Foundry) gets Accept / Decline, and the item only leaves your bag when they accept. "Give coins" and "Split with party" in the purse.
- **Foundry's clock drives your sheet:** when the DM moves time in Foundry (core clock or Simple Calendar), effects tick down and expire, dawn brings back daily uses, a jump of 8+ hours offers the 8-hour rest, and the in-world date and time sit in the top bar. Ignored during combat (the combat tracker already counts rounds).
- **Party rest:** the DM presses "Call a party rest" (Game Master → Party or the Campfire); every linked player gets a card to rest.
- **"While you rested"** card after any rest: hit points and pools back, uses back, what ended.
- **Buff routines** (Abilities page and Campfire): save the buffs you always turn on and use them all with one click; already-active ones are skipped and anything out of uses is reported.
- **Loadouts** (Gear): save what you're wearing as a named set and switch with one click.
- **Play / Edit** button in the top bar: Play hides skill bookkeeping (ranks, misc, temp, class-skill dots) for a clean sheet; Edit brings it back.
- **Status strip** on the home screen during a fight: your turn or whose turn, who's next, the round, your target, and what ends this round.
- **Hotbar:** anything you can't use right now shows a lock; hovering says why (action used up, not enough Fighting Spirit, no uses left).
- **Ammunition:** after a fight you're offered to pick up half of what you fired.
- **Bag:** sort by name, weight, value, kind or newest; item names on every tile.
- **Abilities:** "All" no longer lists the 30-odd rule conditions unless one is on you (they're under Conditions); the cards fill wide screens.
- **Campfire** rebuilt around resting: in-world time, food and water, rests with previews, party rest for the DM, buff routines, loadouts; travel, crafting and downtime under "More".
- **AI downloads by itself** the first time (sized to your PC's memory: 0.6, 1.4 or 3 GB), resumes if interrupted, with a Cancel button.
- **Advantage picked after a roll** now says so in the log and in Foundry chat, so the table can see it.
- **Fixed:** the Game Master Tokens page could freeze the whole app; trail rations with charges ("7 of 7") counted as 0 food and were never eaten by the calendar; the Play/Edit button was hidden by the top bar; "New Day (Dawn)" was described as "A breather".

- **Advantage / Disadvantage after any check:** the roll card asks. Pick one and it rolls a second d20 and keeps the higher or lower (card, log and Foundry update). Cards stay up while your mouse is on them.
- **Boxes no longer jump** when you click something: each box keeps its column, and the page and scrolling boxes keep their place when the sheet redraws.
- **Any screen size:** saved layouts now reflow into columns for the window you have, boxes stack with no gaps or overlaps, and a saved size is a cap instead of a fixed height.
- **Shorter boxes:** ability Temp only shows when it differs; Defense shows only the AC parts you have on one line and puts DR, resistances, immunities, vulnerabilities and senses in one row with one "+ Add"; SR only when above 0; Finesse only with Weapon Finesse; Skills fit without sideways scrolling and fold trained-only skills you can't use; Turn order header no longer crushes; Foundry box is one line.
- **Removed** the duplicate page row at the bottom of the home screen (Menu and Esc do this).
- **Fixed: Settings** squeezed into a thin strip under the menu.
- **On the map / Select targets** is a compact grid; broken token pictures show the initial.
- **Potions and oils:** all 93 from the DMG table, plus scrolls of every core spell and wands of every core spell up to 4th level, priced by the DMG rules. Cure potions heal when used; wands come with 50 charges.
- **Wide windows use all the space:** boxes fill three or four columns, and Skills takes two so its table fits.
- **Boxes that grow push the ones below them down** instead of overlapping, and the Defense "+ Add" menu pops out instead of getting cut off inside the box.
- **Foundry token pictures load** (the app used to block web images), and any that can't load show the creature's initial.
- **Gear like BG3:** on a wide window the paper doll and your bag sit side by side, so you can drag straight onto the body. Double-click an item to equip or take it off; a gold dot marks items you can equip.

## 0.3.44

Updates you can see.

- **Fixed: "Restart now" on the "Update ready" message did nothing.** The button closed the message without restarting, so updates only went in after closing the app yourself. Same fix for "Show me around" on the helper's welcome.
- **You see updates happening:** "Downloading update v…" when one is found, progress along the way, then "Update ready" with Restart now. If a check fails it says so once (it retries every few hours) instead of failing silently.
- **updates.log** in the app's data folder records every check, download and error, so a stuck update can be diagnosed.

## 0.3.43

- **One-click reinstall.** Download `Pocket-Gamemaster-Setup.exe` from the Releases page (or this permanent link: https://github.com/karmellolee123-afk/pocket-gamemaster/releases/latest/download/Pocket-Gamemaster-Setup.exe) and double-click it. No wizard, no admin prompt, no "close the app first" box: it closes a running copy, reinstalls over it, puts the Desktop and Start-menu shortcuts back on the new copy, and opens the app. Character saves in Documents are never touched.

## 0.3.42

The gamemaster looks up the rules before answering.

- **Rules lookup.** Ask a rules question and the app first finds the matching built-in rules, spells, feats, conditions, class features, items or monsters, and the local AI answers from that text instead of from memory. House rules come first, then homebrew and your sheet, then the rulebook. It understands table talk (AoO, AC, "dual wielding", "5 foot step"), small typos, and follow-up questions.
- **"Rules looked up"** buttons under each answer open the full rule, so you can check it. They show even if the AI isn't downloaded or is switched off.
- Things the app only knows by name (book-only spells, maneuvers and items) are passed to the AI as "not in the app, don't guess", with the book and page. Unearthed Arcana rules stay out unless you turn them on or ask about them.
- **Fixed: the gamemaster's answers were not shown.** Asking from the command bar or by right-clicking opened a box that D&D characters no longer have, so only the first sentence was ever spoken. The chat now opens in its own window over the page you're on.
- Long sheets on a small AI memory setting no longer crowd out the ability you asked about.

## 0.3.41

- **Share on Wi-Fi** (Turn order box → 📶): players on the same Wi-Fi scan a QR code and follow the turn order live on their phones, with nothing to install. Each picks their character: "You're up next", then a gold "It's your turn!" and a buzz. Read-only, off until you turn it on, a new secret link each time, and it only sends names, initiative and whose turn it is. Stops when you click Stop or close the app. If Windows asks about the firewall, allow private networks.

## 0.3.40

Turn-order timing and 3.5 rules, from the fifth review round (ChatGPT ran the code and reproduced most of these).

- **Your round turns over on your turn.** Effects tick and your actions come back when your turn comes up, not when the list wraps, so a buff you cast on your turn lasts until your turn N rounds later.
- **Flat-footed until your first turn**, put on when turns start and taken off when you act (uncanny dodge still keeps your Dex bonus).
- **Delay and Ready:** ⏸ on your turn steps out; **Jump in** puts you just before whoever is up, and that becomes your place from then on.
- **Surprise round:** tick "Surprise round" before starting and mark the unaware (●/◌); they're skipped until round 1.
- **Ties** go to the higher initiative bonus (yours is filled in when you roll; type "Goblin 14 +2" for others). Click any initiative number to change it.
- **N, the dock button (now "Next Turn") and "end turn"** move one turn while turns are running, instead of a whole round.
- **↶ Undo** button in the turn order.
- Fixed: ending the fight left a turn "active"; removing whoever was up restarted from the top; with everyone down, Next kept spinning rounds; Tumble showed with half a rank; "Nothing active" showed while conditions were on.
- **Foundry:** joining a fight in round 5 stays round 5; your effects tick once per turn of yours, even if several rounds pass between messages; the app can't advance a fight Foundry is running. Module **1.8.11** also sends updates when combatants are added, removed, re-rolled or defeated.

## 0.3.39

The Combat screen, round 2: the rest of the council's ideas, plus an initiative tracker.

- **Turn order (initiative tracker)** on the Combat screen.
  - **With Foundry linked:** it shows Foundry's combat tracker live, so every player's app shows the same order, the round, and whose turn it is. A gold **Your turn!** lights up on yours. Hidden monsters stay hidden, and enemy initiative only shows if the GM allows it, same as before.
  - **Without Foundry:** run it here. **Roll my initiative** (d20 + your Init), **+ Add** everyone else ("Goblin 14", one per line), **Start turns / Next turn**. Mark someone down (✝) to skip them; going past the end starts a new round and ticks your effects like Next Round does.
  - **Show the table:** a big full-screen view (Now / Up next / the order) for a TV or second screen, so the whole table can see whose turn it is. Esc closes it.
- **Daily uses** box: every ability with uses per day, rest or fight (Stunning Fist, Rage, Wholeness of Body…) with what's left; click to use one. Spell slots show as pips for each spell level.
- **Quick checks** box: Concentration, Tumble, Spot, Listen, Escape Artist, Sense Motive, Balance and Climb, one click to roll. Trained-only skills appear once you have ranks.
- **Stunning Fist fix:** monks now get 1 use per monk level (plus 1 per 4 levels of other classes), as the SRD says. A level 8 monk had 2; now 8. Characters saved earlier are updated automatically, unless you changed that formula yourself.
- Foundry module **1.8.10**: tells the app exactly which combatant is up, so two monsters with the same name can't be mixed up. Update it from Foundry's module list.
- The Combat screen now redraws as soon as Foundry's turn changes (it was only redrawing on an old screen name).

## 0.3.38

Layout and navigation, from the fourth review round (ChatGPT, Gemini, Copilot). All three said the same thing: players find things faster with plain names and fewer clicks.

- **Plain section names.** Path → **Character**, Arts → **Abilities**, Chronicle → **Journal**, Workshop → **Homebrew**. The old names stay in each section's description.
- **Arms and Satchel are one section: Gear**, with **Equipped** (the paper doll) and **Inventory** (bags, coins, weight) in its side list.
- **Jump row on the Combat screen:** Sheet · Skills · Abilities · Spells · Equipped · Inventory · Notes, one click each. Esc still opens everything.
- **Quick conditions on the Combat screen:** Prone, Flat-footed, Grappling, Stunned, Blinded, Shaken, Entangled and Invisible, one click on or off, lit while on.
- **Customize layout.** The drag hint and Lock / Show-hide / Reset buttons on every page are now one quiet button. Boxes only move, resize, hide or pin while you're customizing; Done puts them back.
- **Bestiary** is in the Journal's side list.
- **Campaign supplies** (rations and water) moved from the Sheet to Gear → Inventory.
- **Level up / Plan / Export** sit in one row instead of a tall stack.
- **Feat names** get the full row width; the kind ("Sheet modifier") sits under the name instead of squeezing it.
- The floating key-hint strip no longer covers buttons (the keys are shown on the tab bar, the Close button and the command box).

## 0.3.37

Fixes from the third review round (ChatGPT, Gemini, Copilot).

- **AC: losing your Dex bonus counts once.** Being flat-footed *and* stunned (or blinded and cowering) took the Dex bonus away twice. Dex 16 flat-footed + stunned now shows AC 8, not 5. A Dex penalty still stays.
- **Dodge bonuses go away with your Dex bonus**, as the SRD says.
- **Restart now only restarts when everything is saved.** If a save failed, you get the same Retry / Export recovery file / Close anyway choice as closing the window, and nothing is lost.
- **Closing the window never discards work because of an error.** Only a clear "all saved" (or your "Close anyway") closes it; a frozen page still closes on a second click of X after 10 seconds.
- **Rules check: monk and ranger bonus feats.** Each class slot skips prerequisites for one feat, not every feat in its list.
- **Prestige classes: requirements the app can't prove are marked "check by hand"** (a feat with a named school or weapon, or a story requirement) instead of quietly counting as met.
- **Levelling up uses up the build plan's next step** when you take a level in that class.
- **Export:** speed is your real Land Speed (after armor, load and conditions), racial Hit Dice use the race's own die, and gestalt characters count one Hit Die per level.

## 0.3.36

**New**
- **Build planner** (the Plan button next to Level up): plan your next levels with a class, feats and ability increases, and see your BAB, saves and HP at every level. It warns about feats you won't qualify for yet, too many feats for a level, ability increases off the 4th-level schedule, and prestige classes you can't enter yet.
- **Prestige classes**: the earliest level you qualify for each prestige class, following your plan, and what's still missing.
- **Rules check**: a badge on the sheet counts anything that breaks a 3.5 rule right now: feats without their prerequisites, skill ranks over the maximum, and prestige classes taken without their requirements. Each one can be marked "DM allowed". Monk bonus feats and ranger combat style feats correctly ignore prerequisites.
- **Export** (next to Level up): copy a 3.5 stat block for forums, Discord or a Foundry journal, or print the character sheet. Choose "Microsoft Print to PDF" to save it as a PDF.

**Rules fixes** (each checked against the SRD)
- Negative levels now take 5 max HP each. The app already said they did, but the math never applied it.
- Flat-footed, blinded, stunned, cowering and pinned only take away the Dex bonus you actually had (after armor's max Dex), and never twice on Flat-Footed AC. Uncanny dodge keeps your Dex only against being flat-footed.
- Cross-class skills: 1 skill point buys half a rank, and a half rank adds nothing until it makes a full rank.
- Bag of Holding Type II and IV hold 500 and 1,500 lb, and Heward's Handy Haversack holds 120 lb.

**Safety**
- If a character couldn't be saved when you close the app or restart it for an update, it now asks: Retry save, Export recovery file, or Close anyway.

**Behind the scenes**
- 36 automated rules tests run the real app on every change and before every release.

## 0.3.35
- The app waits for every save before closing or restarting for an update.
- Automatic updates only install stable releases and log any problems.
- The bundled Foundry module matches the public Foundry Link 1.8.9.
- Releases are built from pinned package versions, uploaded as a hidden draft, checked, then published.

## 0.3.34 and earlier
See `patch/Whats-New.txt`.
