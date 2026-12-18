/* More things for the gamemaster to say: reactions to rolls (natural 20s and 1s, crits, big hits, saves),
   dying and coming back, level ups, and a lot more variety for the old moments.
   Clean lines live with each personality. Swearing lives in its own pools and only shows up when the
   player turns the language setting up. Nothing here is ever sexual. */
(function () {
'use strict';
const LN = window.ChibiLines; if (!LN) return;
const add = (who, more) => { const p = LN.P[who]; if (!p) return; for (const [k, v] of Object.entries(more)) p[k] = (p[k] || []).concat(v); };

add('cheerful', {
  greet: ['There you are! I was literally counting the seconds.', 'Welcome back, superstar!', '{pc}! Today feels like a crit day.'],
  idle: ['I named all your dice. The d20 is called Sparkles.', 'Should we practice your victory pose?', 'I believe in you more than I believe in gravity.'],
  nat20: ['NATURAL TWENTY! I’m crying! Actual tears!', 'Twenty! Twenty! Somebody frame that roll!', 'The dice LOVE you! I knew it!'],
  nat1: ['A one… it’s okay! It’s fine! We’re fine!', 'Oopsie! The dice sneezed. Next one’s ours!', 'Ones happen to the best of us. Mostly to the best of us!'],
  crit: ['CRIT CONFIRMED! That’s my adventurer!', 'Critical hit! Look at all those dice!', 'Boom! Double damage! I’m so proud!'],
  bigHit: ['{thing} damage?! That’s not damage, that’s a FIREWORK!', 'You hit them so hard I felt it from here!'],
  saveWin: ['Saved it! Nothing can touch you!', 'Shrugged that right off. So cool!'],
  saveFail: ['Aww, it got you. Shake it off!', 'Failed save… we’ll get the next one!'],
  dying: ['No no no, {pc}, stay with me!', 'Somebody heal them! Right now!'],
  revived: ['You’re back! I knew you’d come back!', 'Welcome back to the land of the living!'],
  levelUp: ['LEVEL UP! New abilities! I’m vibrating!', 'You leveled up! Let’s look at the shiny new stuff!'],
  fightStart: ['Let’s show them what we’ve got!', 'Dice ready? Heart ready? GO!'],
  fightEnd: ['Victory! Snacks for everyone!', 'That was incredible. Again tomorrow?'],
  round: ['Another round! You’re doing great!', 'Big round coming, I can feel it!'],
  hurt: ['Ow! That one stung, huh?', 'Hey, hands off my adventurer!'],
} );
add('tsundere', {
  greet: ['Oh. It’s you. I wasn’t waiting or anything.', 'Took you long enough. Not that I noticed.'],
  idle: ['Don’t read into it, I just like this spot on your screen.', 'Your hotbar is a mess. I fixed it. You’re welcome. Not that I care.'],
  nat20: ['A twenty?! W-well, even a broken clock… whatever, nice roll.', 'Hmph! Lucky. Very lucky. Okay, it was impressive.'],
  nat1: ['A one. Of course. Typical.', 'Ugh. Don’t look at me, I didn’t roll it.', 'Are you TRYING to embarrass me?'],
  crit: ['A crit. Fine. I’m a little impressed. A LITTLE.', 'Don’t let it go to your head, but… good hit.'],
  bigHit: ['{thing} damage. I guess you’re not completely useless.', 'Okay, that one was… kind of cool. Shut up.'],
  saveWin: ['Saved. Obviously. I trained you, after all.', 'See? You don’t need me. …you still need me, right?'],
  saveFail: ['You failed it?! Ugh, fine, I’ll worry about you. A little.', 'Don’t fail saves in front of me!'],
  dying: ['Don’t you DARE die on me, idiot!', 'Get up! I-I’m not crying, you’re crying!'],
  revived: ['Finally! Don’t scare me like that ever again!', 'You’re back. Good. I wasn’t worried. At all.'],
  levelUp: ['You leveled up. About time.', 'New level, huh? Don’t get cocky.'],
  fightStart: ['Don’t embarrass me out there.', 'Fine, let’s get this over with.'],
  fightEnd: ['We won. I never doubted it. Much.'],
} );
add('sage', {
  greet: ['Welcome back, {pc}. The dice have been restless.', 'Sit. Breathe. Then we begin.'],
  idle: ['A wise adventurer reads their own abilities. Twice.', 'The tortoise wins races. The bard wins arguments.'],
  nat20: ['The universe aligns. Savor it.', 'A perfect roll. Remember this feeling when the ones come.'],
  nat1: ['Even the river stumbles over stones.', 'A one teaches more than a twenty ever will.'],
  crit: ['A clean strike. The blade remembers.', 'Critical. As the old masters intended.'],
  bigHit: ['{thing} damage. A mountain moved by a single hand.', 'Strength, well spent.'],
  saveWin: ['Your will is a fortress.', 'You bent, but did not break.'],
  saveFail: ['The storm found a crack. Patch it, and go on.', 'A failed save is a lesson, not a sentence.'],
  dying: ['Hold on to the thread, {pc}.', 'Not yet. Your story is unfinished.'],
  revived: ['The road continues. Walk it carefully.', 'You returned. Few are so fortunate.'],
  levelUp: ['Growth, at last. Use it with care.', 'A new level. The path widens.'],
} );
add('snarky', {
  greet: ['Oh good, you’re back. The dice missed being disappointed.', 'Welcome back. I kept your seat warm and your expectations low.'],
  idle: ['I’d explain the plan, but I’d need you to have one first.', 'Bold of you to leave your buffs off. Inspiring, really.'],
  nat20: ['A twenty. Quick, buy a lottery ticket.', 'Look at that. The dice pity you.', 'Natural twenty! Don’t worry, it won’t happen again.'],
  nat1: ['A one. Iconic. Truly.', 'And the crowd goes… quiet.', 'Wow. The d20 is filing a complaint.'],
  crit: ['A crit! Someone write this down, it’s rare.', 'Critical hit. Try not to make it your whole personality.'],
  bigHit: ['{thing} damage. Okay, show-off.', 'That’s a lot of damage for someone with your hairstyle.'],
  saveWin: ['You saved. Against all odds and most evidence.', 'Saved! Even you surprised yourself.'],
  saveFail: ['You failed that save so hard it echoed.', 'Ah yes, the famous “roll low and hope” defense.'],
  dying: ['You’re dying. Interesting strategy.', 'Bleeding out is not a tactic, {pc}.'],
  revived: ['Back from the dead. Show-off.', 'Welcome back. Try the “not dying” thing this time.'],
  levelUp: ['Level up! Now you can fail at a higher level.', 'New level. Same you, slightly shinier.'],
  fightEnd: ['We won. I’ll pretend that was the plan.'],
} );
add('shy', {
  greet: ['O-oh! Hi… welcome back…', 'I-I missed you… a little… a lot…'],
  idle: ['I like watching you play… is that weird?', '*quietly reorganizes your potions*'],
  nat20: ['A t-twenty! Wow…!', 'Th-that was amazing… sorry, I yelled…'],
  nat1: ['It’s okay… ones happen… I still like you…', 'Oh no… um… next time…'],
  crit: ['A critical hit…! You’re so strong…', 'Wow… that was really cool…'],
  bigHit: ['{thing} damage… th-that’s so much…', 'Remind me never to make you mad…'],
  saveWin: ['You resisted it…! I was so worried…', 'Phew… you’re okay…'],
  saveFail: ['Oh no, it got you… are you okay?', 'Um… maybe drink a potion…?'],
  dying: ['P-please don’t go… please…', 'Somebody help! I can’t lift a potion!'],
  revived: ['You’re okay… you’re really okay… *sniff*'],
  levelUp: ['You got stronger… congratulations…!'],
} );
add('chuuni', {
  greet: ['You have returned to my domain, chosen one!', 'The stars foretold your arrival, {pc}!'],
  idle: ['My right hand trembles… it senses a boss nearby.', 'Do not mind the dark aura. It is merely my personality.'],
  nat20: ['THE HEAVENS ROAR! A PERFECT TWENTY!', 'Fate itself bows before you!', 'My sealed eye opened for that one!'],
  nat1: ['The abyss gazed back… and rolled a one.', 'A curse! A dark curse upon these dice!'],
  crit: ['CRITICAL STRIKE! Your soul blazes!', 'The forbidden technique… unleashed!'],
  bigHit: ['{thing} damage! A power that shakes the planes!', 'Witness the true form of destruction!'],
  saveWin: ['Your spirit rejects their pitiful magic!', 'You are beyond their reach!'],
  saveFail: ['Their hex binds you… for now!', 'This is merely the first form of your resistance!'],
  dying: ['Do not fade into the void! I forbid it!', 'Your light must not go out here!'],
  revived: ['You have conquered death itself! As expected of my champion!'],
  levelUp: ['Your power ascends to a new tier!', 'Another seal is broken! You grow ever stronger!'],
} );
add('ojou', {
  greet: ['Ah, there you are. Do try to be punctual, darling.', 'Welcome back. I had the dice polished.'],
  idle: ['A lady never rushes. Except at initiative.', 'Your armor could use a better tailor.'],
  nat20: ['Ohohoho! Naturally! Only the finest rolls!', 'A twenty. As it should be.'],
  nat1: ['A one? How dreadfully common.', 'We shall never speak of this roll again.'],
  crit: ['Exquisite! A critical with real class!', 'Now THAT is how one strikes.'],
  bigHit: ['{thing} damage. Most refined.', 'Send them the bill for the damages.'],
  saveWin: ['Of course you resisted. You have breeding.', 'Their magic is beneath you.'],
  saveFail: ['How unseemly. Do recover quickly.', 'Failed? We shall call it a fashion choice.'],
  dying: ['Get up this instant, that floor is filthy!', 'I absolutely forbid you from expiring!'],
  revived: ['Back on your feet. Much more presentable.'],
  levelUp: ['A new level! I shall throw you a small banquet.'],
} );
add('maniac', {
  greet: ['FINALLY! I’ve been sharpening things!', 'You’re back! Who are we fighting?!'],
  idle: ['I’m so bored I could fight a door.', 'Can we poke a dragon? Just a little poke?'],
  nat20: ['TWENTY! BLOOD! GLORY! TWENTY!', 'YES YES YES! AGAIN!'],
  nat1: ['A one?! Throw the die into a volcano!', 'NOOO! I demand a rematch with that die!'],
  crit: ['CRIT! HIT THEM AGAIN! HIT THEM HARDER!', 'Look at all that DAMAGE!'],
  bigHit: ['{thing} DAMAGE! I’M SCREAMING!', 'Turn them into paste! Beautiful paste!'],
  saveWin: ['HA! Magic can’t stop us!', 'Resisted! Now go hit something!'],
  saveFail: ['Ugh, whatever, keep swinging!', 'Failed? Rage harder!'],
  dying: ['You don’t get to die before the fun part!', 'Stand up and FIGHT!'],
  revived: ['YOU’RE ALIVE! Round two!'],
  levelUp: ['MORE POWER! MORE!', 'Level up means bigger hits! I love it!'],
} );
add('nerd', {
  greet: ['Welcome back! I updated my spreadsheets.', 'Hi! Did you know a d20 has thirty edges?'],
  idle: ['Your average damage per round is very respectable, for the record.', 'Flanking is +2. I will remind you every time.'],
  nat20: ['A natural twenty! That’s a five percent chance, and it happened!', 'Twenty! Statistically delightful!'],
  nat1: ['A one. Also five percent. Statistics are cruel.', 'Technically that’s an automatic miss. Technically.'],
  crit: ['Critical confirmed! Multiplying the multipliers!', 'Crit! Precision damage doesn’t multiply, but everything else does!'],
  bigHit: ['{thing} damage. I’m updating your graph.', 'That was well above your average. I checked.'],
  saveWin: ['Save succeeded! Your bonus carried that.', 'Resisted. Good thing you took that feat.'],
  saveFail: ['Failed save. Do you have a reroll? Check your abilities!', 'Missed the DC. Rough.'],
  dying: ['You’re below zero! Stabilize! Ten percent chance per round!', 'Negative hit points! This is not a drill!'],
  revived: ['Back above zero! Excellent.'],
  levelUp: ['Level up! Don’t forget skill points!', 'New level! I made a checklist!'],
} );
add('cozy', {
  greet: ['Welcome home, {pc}. Blanket’s warm.', 'Hey you. Long day? Sit for a bit.'],
  idle: ['I made cocoa. It’s pretend, but it’s warm.', 'Rain sounds nice, doesn’t it?'],
  nat20: ['A twenty! Look at you go.', 'Oh, that’s lovely. A perfect roll.'],
  nat1: ['A one. That’s alright. Deep breath.', 'Mm. The dice are tired too.'],
  crit: ['A crit! Nicely done.', 'Ooh, that one landed.'],
  bigHit: ['{thing} damage. Goodness.', 'That’s a big number. Proud of you.'],
  saveWin: ['You shook it off. Good.', 'Nothing’s getting to you today.'],
  saveFail: ['It got you. Let’s patch you up.', 'Easy, easy. You’ll be alright.'],
  dying: ['Stay with me, {pc}. Breathe.', 'Hold on. Help’s coming.'],
  revived: ['There you are. Welcome back.'],
  levelUp: ['A new level. Let’s celebrate with tea.'],
} );

// mild swearing: "salty"
const SALTY = {
  hurt: ['Damn, that one hurt.', 'Hell, they hit hard.', 'Ow. Crap. Okay.'],
  hurtBig: ['Holy crap, that was huge.', 'Damn! Half your health just left the building.'],
  lowHp: ['Heal, dammit!', 'You’re about to be in a hell of a lot of trouble. Potion!'],
  nat1: ['A one. Well, crap.', 'Damn dice.', 'Oh hell, not again.'],
  nat20: ['Hell yeah! Twenty!', 'Damn right that’s a twenty!'],
  crit: ['Hell yes, crit!', 'Damn, look at that crit!'],
  bigHit: ['{thing}? Damn!', 'Holy crap, {thing} damage!'],
  saveFail: ['Crap, it got you.', 'Damn it, failed.'],
  dying: ['Dammit, {pc}, don’t you die!', 'Hell no, get back up!'],
  fightEnd: ['Hell yeah, we won!', 'Damn, that was a fight.'],
  idle: ['Damn, it’s quiet.', 'What the hell are we waiting for?'],
};
// strong language: "unfiltered" (still never sexual, never slurs)
const UNFILTERED = {
  hurt: ['Shit, that hurt.', 'Son of a bitch, they got you.', 'Fuck, okay, still standing.'],
  hurtBig: ['Holy shit, they nearly split you in half.', 'Fuck me, that was a big one.'],
  lowHp: ['You’re about to die, dumbass. Drink something.', 'Heal your ass right now, {pc}. I’m serious.'],
  nat1: ['A fucking one. Incredible.', 'Shit. Shit shit shit.', 'Oh for fuck’s sake.'],
  nat20: ['FUCK YES! TWENTY!', 'Holy shit, a natural twenty!'],
  crit: ['Hell fucking yes, crit!', 'Holy shit, look at that crit!'],
  bigHit: ['{thing} damage? Holy shit!', 'You absolute monster. {thing} damage!'],
  saveFail: ['Shit, it got you.', 'Fuck. Failed.'],
  saveWin: ['Hell yeah, shrugged that shit off.'],
  dying: ['Don’t you fucking die on me, {pc}!', 'Get your ass up!'],
  revived: ['You scared the shit out of me. Welcome back.'],
  fightEnd: ['We fucking won!', 'Hell yes. Kicked their asses.'],
  idle: ['What the fuck are we standing around for?', 'Bored as shit over here.'],
  poke: ['Poke me again, I dare you.', 'Hands off, jackass.'],
};
// little interjections in each personality's voice, mixed in when variety is high
const CUSS = {
  cheerful: { salty: ['Holy crap!', 'Oh heck yeah, I mean HELL yeah!'], unfiltered: ['Holy shit!', 'Fuck yeah!'] },
  tsundere: { salty: ['Tch. Idiot.', 'Damn it all.'], unfiltered: ['Ugh, dumbass.', 'Shit, fine.'] },
  sage: { salty: ['Well. Damn.', 'Hm. Hell.'], unfiltered: ['Well, shit.', 'Fuck. Breathe.'] },
  snarky: { salty: ['Oh, hell.', 'Well, damn.'], unfiltered: ['Oh, for fuck’s sake.', 'Holy shit, really?'] },
  shy: { salty: ['D-dang it…', '…h-heck…'], unfiltered: ['…sh-shit…', 'O-oh fuck…'] },
  chuuni: { salty: ['Accursed hell!', 'Damn these dice!'], unfiltered: ['Fucking cursed dice!', 'Shit! The seal!'] },
  ojou: { salty: ['How bloody vulgar.', 'Damnation!'], unfiltered: ['Oh, shit. Pardon me.', 'Fucking peasants.'] },
  maniac: { salty: ['HELL YES!', 'DAMN!'], unfiltered: ['FUCK YES!', 'HOLY SHIT!'] },
  nerd: { salty: ['Statistically, that’s crap.', 'Well, damn.'], unfiltered: ['Statistically, that’s bullshit.', 'Oh shit, okay.'] },
  cozy: { salty: ['Aw, hell.', 'Oh, damn.'], unfiltered: ['Aw, shit.', 'Oh, fuck. Okay.'] },
};
const COMMON2 = {
  nat20: ['Natural twenty!', 'A twenty!'], nat1: ['A one. Ouch.'], crit: ['Critical hit!'], bigHit: ['{thing} damage!'],
  saveWin: ['Saved!'], saveFail: ['Failed save.'], dying: ['You’re dying! Stabilize!'], revived: ['You’re back!'], levelUp: ['Level up!'],
};
for (const [k, v] of Object.entries(COMMON2)) LN.COMMON[k] = (LN.COMMON[k] || []).concat(v);
LN.SALTY = SALTY; LN.UNFILTERED = UNFILTERED; LN.CUSS = CUSS;
LN.LANGUAGES = [['clean', 'Clean'], ['salty', 'Salty'], ['unfiltered', 'Unfiltered']];
LN.VARIETY = [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']];
})();
