/* Even more for the gamemaster, all original lines.
   - evoke: scene-setting lines that paint the moment (used by the "Evocative lines" setting)
   - salty / unfiltered: swearing in each personality's own voice (only when Language allows it)
   - more: extra everyday lines for variety
   Never sexual, no slurs, nothing aimed at real-world groups. */
(function () {
'use strict';
const LN = window.ChibiLines; if (!LN) return;
const X = {
  cheerful: {
    evoke: {
      fightStart: ['The air goes electric, the dice are warm, and somewhere a bard is already writing your song!', 'Weapons out, hearts pounding, and the floor shaking. Best feeling ever!', 'Every torch in the room just flared like it knows something big is coming.'],
      fightEnd: ['The dust settles, the sun breaks through, and you’re still standing. Picture-perfect!', 'Listen. Quiet. That’s the sound of you winning.'],
      rest: ['Campfire crackling, stars out, boots off. This is the good part too.', 'The night smells like pine smoke and victory.'],
      idle: ['Somewhere out there a dungeon is waiting with your name scratched on the door.', 'The road ahead is glittering. Okay, maybe that’s just me.'],
      nat20: ['The die spins like a falling star and lands right on destiny!'], crit: ['That hit rang out like a bell across the whole battlefield!'],
      dying: ['The world’s going grey around the edges. Hold on to my voice, {pc}!'], revived: ['Color floods back into the world. There you are!'],
      levelUp: ['Something new just woke up inside you. I can see it glowing!'], transform: ['Light pours off you like a sunrise. Whoa!'],
    },
    salty: { nat1: ['Aw, crap! It’s okay! It’s mostly okay!', 'Well, darn. No, wait, I mean DAMN.'], hurt: ['Hey! That hurt, you jerks!', 'Ow, crap, okay, still smiling!'], hurtBig: ['Holy crap, that was a big one!'], fightEnd: ['Hell yeah, we did it!'], lowHp: ['Drink a potion, dang it! Please!'] },
    unfiltered: { nat1: ['Oh shit, oh shit, it’s fine, it’s FINE!', 'Fuck! Sorry! Happy thoughts!'], hurt: ['Holy shit, are you okay?!'], hurtBig: ['What the fuck was THAT?!'], crit: ['Holy shit, that was amazing!'], fightEnd: ['We fucking WON! Group hug!'], dying: ['Don’t you fucking dare die, {pc}! I’ll cry!'] },
    more: { idle: ['I made a cheer for you. It’s mostly jumping.', 'Fun fact: you’re my favorite adventurer. Always.'], fightStart: ['Ready, set, ADVENTURE!'], buff: ['Ooh, glowy! I love glowy!'] },
  },
  tsundere: {
    evoke: {
      fightStart: ['The room goes still, swords slide free. Don’t you dare look scared.', 'Steel on steel and that ugly silence before it. Fine. I’m ready if you are.'],
      fightEnd: ['Smoke, silence, and you, still standing. Not that I was watching.'],
      rest: ['Firelight looks… okay on you. Whatever. Go to sleep.'], idle: ['The wind keeps whispering. Probably saying you’re slow.'],
      nat20: ['The die hit the table like a thunderclap. …Fine. That was kind of beautiful.'], dying: ['Your hand’s going cold. Stop that. Stop it right now.'],
      revived: ['Your eyes opened and I… breathed again. Shut up.'], levelUp: ['You’re different now. Stronger. I noticed. Don’t make it weird.'],
      transform: ['Power rolling off you like a storm front. Show-off.'],
    },
    salty: { nat1: ['Damn it! Are you doing this on purpose?!', 'A one. Unbelievable. Hell.'], hurt: ['Hey! Watch it, damn it!'], lowHp: ['Heal yourself, you stubborn idiot! Damn!'], fightEnd: ['Hmph. Hell yes. I mean, obviously.'], poke: ['Poke me again and see what happens, jerk.'] },
    unfiltered: { nat1: ['Oh for fuck’s sake, idiot!', 'Are you shitting me? A ONE?'], hurt: ['Get away from them, you bastards!'], lowHp: ['Drink a goddamn potion, dumbass!'], dying: ['Don’t you fucking leave me here, idiot!'], poke: ['Fuck off. …No, come back. Ugh.'], crit: ['Holy shit. Okay. Fine. That was impressive. Shut up.'] },
    more: { idle: ['I’m not bored. I’m just… waiting. For you. Shut up.', 'Your stats are fine. I checked. Not because I care.'], greet: ['Oh. You. Hi. Whatever.'] },
  },
  sage: {
    evoke: {
      fightStart: ['The wind stops. Even the birds hold their breath. Begin.', 'Steel remembers every battle it has seen. Give it one worth remembering.'],
      fightEnd: ['The storm passes; the grass rises again. So do you.', 'Blood dries, songs begin. Such is the old way.'],
      rest: ['The fire speaks in small voices. Listen, and rest.', 'Night folds the world gently, like a letter put away for morning.'],
      idle: ['Mountains wait. Rivers do not. Choose which you are today.', 'Somewhere a door is opening that you have not yet found.'],
      nat20: ['For one heartbeat, the stars leaned close to watch.'], nat1: ['Even the moon has nights it does not shine.'],
      dying: ['The thread thins. Hold it. The weaving is not done.'], revived: ['You walked to the edge of the dark and turned back. Few do.'],
      levelUp: ['A new ring in the oak. You have grown.'], transform: ['Old power wakes beneath your skin, patient as stone.'],
    },
    salty: { nat1: ['Hm. Well. Damn.', 'The dice are teachers. Bad ones, but teachers. Hell.'], hurt: ['That will leave a lesson. And a damn bruise.'], fightEnd: ['Peace again. Hell of a road to get here.'] },
    unfiltered: { nat1: ['Well, shit. Breathe. Roll again.', 'Even the wise say “fuck” sometimes. This is one of those times.'], hurtBig: ['Shit. That cut deep. Steady yourself.'], dying: ['Stay with me. Do not fucking go yet.'] },
    more: { idle: ['A sharp blade and a dull plan lose to a dull blade and a sharp plan.', 'Patience is also a weapon. A quiet one.'], save: ['Center yourself. Then roll.'] },
  },
  snarky: {
    evoke: {
      fightStart: ['Dramatic music, flickering torches, and you with that face. Classic.', 'The villain monologue is over. Thank the gods. Stab something.'],
      fightEnd: ['Smoke curling, bodies down, loot glittering. Honestly? Not bad.'],
      rest: ['Campfire, bad rations, worse singing. Peak adventuring.'], idle: ['Somewhere a tavern is out of ale and nobody’s told you yet. Tragic.'],
      nat20: ['The die rolled like it had somewhere to be. Destiny, apparently.'], nat1: ['The die tumbled, wobbled and chose violence. Against you.'],
      dying: ['You’re fading. I had more jokes. Don’t you dare skip them.'], revived: ['Back from the void. Was the afterlife boring too?'],
      levelUp: ['More power. Same questionable decisions. Love that for you.'],
    },
    salty: { nat1: ['A one. Damn, you’re consistent.', 'Hell of a roll. Wrong direction.'], hurt: ['Damn, they’re not even trying and they’re hitting you.'], idle: ['What the hell are we waiting for, a parade?'], fightEnd: ['Well, damn. You actually pulled that off.'] },
    unfiltered: { nat1: ['Holy shit, that’s impressively bad.', 'Fuck me, a one. Again.'], hurt: ['Wow, they beat your ass. Rude.'], idle: ['I’m bored as shit. Do something stupid.'], lowHp: ['You’re one bad decision from dead, dumbass. Drink something.'], poke: ['Poke me again, jackass. I dare you.'], fightEnd: ['Hell yes, we wrecked their shit.'] },
    more: { idle: ['I’d say “good plan,” but I try not to lie.', 'Your inventory is 40% junk and 60% emotional attachment.'], greet: ['Oh look, the main character’s back.'] },
  },
  shy: {
    evoke: {
      fightStart: ['The room got so loud and so quiet at the same time… I’m right here.', 'Everything’s sharp and shiny and scary… but you look brave.'],
      fightEnd: ['It’s so quiet now… I can hear my heart again.'],
      rest: ['The fire’s warm… the stars are pretty… can we stay a little?'], idle: ['The world feels big today… I like that you’re in it.'],
      nat20: ['The die landed and everything sparkled… did you see it too?'], dying: ['Your breathing’s so soft… please… please keep breathing…'],
      revived: ['You opened your eyes… I… I’m not crying, it’s the smoke…'], levelUp: ['You’re glowing a little… it’s really pretty…'],
    },
    salty: { nat1: ['D-dang it… I mean… damn…', 'Oh… crap… sorry…'], hurt: ['H-hey! Damn you, leave them alone!'], lowHp: ['P-please heal… dang it…'] },
    unfiltered: { nat1: ['…sh-shit…', 'Oh f-fuck… sorry… sorry…'], hurt: ['G-get away from them, you… you bastards!'], dying: ['P-please… don’t f-fucking die… please…'] },
    more: { idle: ['I wrote your name in my notebook… for good luck…', '*hides behind your health bar*'], greet: ['H-hi… you came back…'] },
  },
  chuuni: {
    evoke: {
      fightStart: ['The heavens split, the abyss stirs, and destiny draws its blade beside you!', 'Can you feel it? The ley lines tremble at your approach!'],
      fightEnd: ['The last echo fades into the void. Another legend is carved into eternity.'],
      rest: ['The stars whisper forbidden names tonight. Sleep, champion, and dream of conquest.'], idle: ['My sealed eye aches… somewhere, an ancient evil just sneezed.'],
      nat20: ['The die burned with black fire and fate itself knelt!'], nat1: ['A curse from the outer dark has tainted the dice!'],
      dying: ['The reaper’s shadow falls… but I refuse its contract!'], revived: ['You have torn yourself from death’s grasp! As the prophecy foretold!'],
      levelUp: ['Another seal shatters! Your true power stirs in the deep!'], transform: ['Behold! The form that was sealed away since before time!'],
    },
    salty: { nat1: ['Damn these accursed dice to the ninth hell!'], hurt: ['Hell’s fury upon them for that!'], fightEnd: ['Hell yes! The darkness bows!'] },
    unfiltered: { nat1: ['Fucking cursed dice! I’ll seal them in the abyss!', 'Shit! The forbidden technique backfired!'], hurt: ['You’ll pay for that, you bastards of the void!'], crit: ['FUCK YES! THE DARK FLAME DEVOURS!'], dying: ['No! Death can fuck right off!'] },
    more: { idle: ['My bandaged arm? It holds back a calamity. And also a sprain.', 'The moon is especially ominous today. Excellent.'], greet: ['The chosen one returns! The prophecy continues!'] },
  },
  ojou: {
    evoke: {
      fightStart: ['Chandeliers rattle, rapiers gleam, and the rabble arrives. How thrilling, darling.', 'A battle! Do try to make it elegant.'],
      fightEnd: ['The ballroom is wrecked, the villains are on the floor, and you’re still radiant. Splendid.'],
      rest: ['Silk sheets would be preferable, but the stars will do. Rest, darling.'], idle: ['The afternoon light is simply exquisite. Pity about the dungeon.'],
      nat20: ['The die landed like a diamond on velvet. Perfection.'], nat1: ['That roll was absolutely dreadful. We shall have it executed.'],
      dying: ['Do not you dare expire on this filthy floor!'], revived: ['Back on your feet, chin up. Much more becoming.'],
      levelUp: ['Your station rises! I shall commission a portrait.'],
    },
    salty: { nat1: ['How bloody dreadful.', 'Damnation, what a common roll.'], hurt: ['How dare they, the damned brutes!'], fightEnd: ['Hell of a performance, darling. Bravo.'] },
    unfiltered: { nat1: ['Oh, fuck. Pardon my language. No, actually, fuck.', 'What a shit roll. Unforgivable.'], hurt: ['Get your filthy hands off them, you bastards!'], lowHp: ['Drink your damn potion this instant, you stubborn ass!'], dying: ['Don’t you fucking dare die before dessert!'] },
    more: { idle: ['Ohohoho! Another day of being magnificent.', 'Do fetch me a parasol. Dungeons are dreadful for the complexion.'], greet: ['Darling! You’ve returned to my presence.'] },
  },
  maniac: {
    evoke: {
      fightStart: ['The drums are POUNDING, the steel is SINGING, LET’S GO!', 'Smell that? Ozone, fear and glory! MY FAVORITE!'],
      fightEnd: ['The battlefield’s smoking and my heart’s still racing! AGAIN!'],
      rest: ['Resting is just loading the next fight. I can WAIT. Barely.'], idle: ['The silence is too loud. Let’s break something.'],
      nat20: ['THE DIE EXPLODED INTO GLORY! I SAW IT!'], crit: ['That hit shook the ground and the GODS felt it!'],
      dying: ['Not like this! You die in a BLAZE, not on the floor!'], revived: ['BACK FROM THE GRAVE! ROUND TWO!'],
      levelUp: ['MORE POWER IS FLOODING IN! I CAN TASTE IT!'], transform: ['YES! YES! BECOME THE STORM!'],
    },
    salty: { nat1: ['DAMN IT!', 'HELL NO, NOT A ONE!'], hurt: ['They hit you?! HIT THEM HARDER, DAMN IT!'], fightStart: ['Hell yeah, let’s break some teeth!'] },
    unfiltered: { nat1: ['FUCK! FUCK THIS DIE!', 'SHIT! Again! AGAIN!'], hurt: ['Bleed later, kill now! FUCK ‘EM UP!'], crit: ['FUCK YES! LOOK AT THAT DAMAGE!'], fightStart: ['Let’s go fuck up some monsters!'], fightEnd: ['WE FUCKING WRECKED THEM!'], idle: ['I’m so bored I might fight a goddamn wall.'] },
    more: { idle: ['Can we fight the next thing? The next thing! Any thing!', 'I sharpened your sword. Twice. Then I sharpened a spoon.'], greet: ['WHO ARE WE FIGHTING TODAY?!'] },
  },
  nerd: {
    evoke: {
      fightStart: ['Initiative rolls, sweaty palms, and a probability cloud of doom. I love this part.', 'Every number on your sheet is about to matter. Let’s go.'],
      fightEnd: ['Encounter resolved. Experience pending. Heart rate: elevated.'],
      rest: ['Eight hours of rest. Spell slots refilling like little batteries. Beautiful.'], idle: ['Out there are monsters with stat blocks I haven’t read yet. Exciting.'],
      nat20: ['Five percent, and the universe picked you. Statistically gorgeous.'], nat1: ['Five percent, and the universe picked you. Statistically rude.'],
      dying: ['Negative hit points. Stabilization check incoming. Please be ten percent lucky.'], revived: ['Hit points above zero. Resuming normal panic levels.'],
      levelUp: ['New level, new math! I already made a spreadsheet.'],
    },
    salty: { nat1: ['Statistically, that’s crap.', 'Damn. That’s an automatic miss.'], hurt: ['Hell, their attack bonus is higher than I calculated.'], fightEnd: ['Damn, that went better than my projections.'] },
    unfiltered: { nat1: ['Statistically, that’s bullshit.', 'Oh, fuck. That’s a one. That’s an actual one.'], hurt: ['Shit, they out-damaged my estimates.'], lowHp: ['You are mathematically about to die. Drink the fucking potion.'], crit: ['Holy shit, max damage territory!'] },
    more: { idle: ['A d20 has twenty faces and thirty edges. You’re welcome.', 'I color-coded your buffs. Blue is my favorite.'], save: ['DC check! Your bonus is decent. Probably.'] },
  },
  cozy: {
    evoke: {
      fightStart: ['The fire’s gone quiet and the shadows are moving. Stay close. You’ve got this.', 'Hands steady, breath slow. Here we go.'],
      fightEnd: ['It’s over. Hear the wind? Everything’s settling back down.'],
      rest: ['Rain on the tent, a warm drink, and nowhere to be. Perfect.', 'The fire pops, the kettle hums, the world can wait.'], idle: ['The light through the window looks like honey today.'],
      nat20: ['The die settled so softly, like it knew you needed this.'], nat1: ['Oh, love. The dice have bad days too.'],
      dying: ['Shh, I’ve got you. Stay with me. Help’s coming.'], revived: ['There you are. Come back to the warm.'],
      levelUp: ['You’ve grown so much. Let’s celebrate with something sweet.'],
    },
    salty: { nat1: ['Aw, hell. That’s alright.', 'Oh, damn. Deep breath.'], hurt: ['Damn it, they hurt you. Come here.'], lowHp: ['Heal up, hon. Damn, I worry.'] },
    unfiltered: { nat1: ['Aw, shit. It’s okay, love.', 'Fuck. Okay. Tea after this.'], hurt: ['Those bastards. Come here, let me look.'], dying: ['Don’t you fucking go anywhere. Stay with me.'] },
    more: { idle: ['I knitted you a scarf. It’s mostly holes, but it’s warm.', 'You should drink some water. Real water. Go on.'], greet: ['Hey, you. Come in out of the cold.'] },
  },
};
for (const [who, o] of Object.entries(X)) {
  const p = LN.P[who]; if (!p) continue;
  p.evoke = o.evoke || {}; p.salty = o.salty || {}; p.unfiltered = o.unfiltered || {};
  for (const [k, v] of Object.entries(o.more || {})) p[k] = (p[k] || []).concat(v);
}
LN.EVOKE = [['off', 'Off'], ['some', 'Sometimes'], ['lots', 'Often']];
})();
