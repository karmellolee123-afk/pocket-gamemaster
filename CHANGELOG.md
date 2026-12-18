# Changelog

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
