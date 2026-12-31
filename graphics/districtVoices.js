import { jobs } from './residents/people.mjs';
// Work questions are shared by occupation. The five merchants, buyers and
// both porters keep their transactional and weather-specific exchanges.
export const district = [
  [
    'Where do you sell the grain?',
    'The miller buys it at South Docks. He pays by weight.',
    'If I can get a good price at the docks I’ll sell the lot today.',
  ],
  [
    'What are you watching for?',
    'Carts blocking the gate. I need room for a line of riders.',
    'I’ve sent two people ahead to check the road to the docks.',
  ],
  [
    'Where can I find the church?',
    'North of the market. Look for the tower.',
    'Take the street north from the stalls and turn right.',
  ],
  [
    'When does the next load come in?',
    'Soon as we get the ropes tied.',
    'There’s another boat waiting for this berth.',
  ],
  [
    'Where have you sailed from?',
    'We’ve been running supplies down the coast from Aulon.',
    'Aulon. We’ve barely had time to get the sails dry.',
  ],
  [
    'Can you take passengers?',
    'I can take two once the grain comes off.',
    'Ask me when I know how much cargo I’ve got.',
  ],
  [
    'What are you catching?',
    'Mackerel mostly. We salt what we can’t sell.',
    'We had a good haul before a knot came loose in the net.',
  ],
  [
    'How long does a repair take?',
    'A split board takes a day. If the frame’s wet, a week.',
    'I won’t know until we get the boat out of the water.',
  ],
  [
    'When do the stores close?',
    'When the last load’s weighed. I keep a key for the night crew.',
    'I’m waiting on a delivery from the south. Then I can lock up.',
  ],
  [
    'What’s selling well?',
    'Cups. Everyone needs one and the journey’s hard on them.',
    'Jugs fetch twice as much if you know who needs one.',
  ],
  [
    'What’s fresh today?',
    'The apples came in this morning.',
    'I keep the best fruit in the shade.',
  ],
  [
    'How much grain have you got?',
    'Enough for the morning. I’ve promised the next sack to the baker.',
    'It depends on how much we lose to damp.',
  ],
  [
    'How early do you start?',
    'I light the oven before the horses get fed.',
    'I start at night so the bread’s warm when the stalls open.',
  ],
  [
    'Which road do you take?',
    'The wide one if I’ve got a full load. It’s easier to turn.',
    'I take the quieter lanes when the market fills up.',
  ],
  [
    'What can I feed the horses?',
    'An apple from Aulon will do nicely.',
    'There’s a grain stall at South Docks. Ask for oats.',
  ],
  [
    'Is the road clear?',
    'For someone on foot, yes. We’re keeping the carts apart.',
    'You can get through. Watch out for the people carrying boxes.',
  ],
  [
    'When does your watch end?',
    'Once the next pair arrive. We count everyone through first.',
    'When the captain comes back from the gate.',
  ],
  [
    'What’s in the letter?',
    'The seal’s still on it. I’d like to keep my job.',
    'Ask the clerk who wrote it. I’m just taking it over.',
  ],
  [
    'Who gets a copy of the count?',
    'One copy stays here. The other goes to the captain.',
    'We send a copy to the docks so the keepers can check it.',
  ],
  [
    'What do you collect here?',
    'A fee on the cargo. You can walk through for free.',
    'We charge by the load. Empty carts pay nothing.',
  ],
  [
    'Can I bring anything for the sick?',
    'Cups. We break more than you’d think.',
    'The infirmary’s short of cups. The potter in Aulon sells them.',
  ],
  [
    'What are you making?',
    'A new bench. Someone set a crate of iron on the last one.',
    'I’m smoothing a board so it won’t snag a sleeve.',
  ],
  [
    'Do you mend tools?',
    'I can put an edge on a blade. Bring your own handle.',
    'If it’s cracked I’ll need to heat it again.',
  ],
  [
    'Who buys your cloth?',
    'The stall owners. They need fresh covers every season.',
    'The merchants take most of it. I keep the short pieces for repairs.',
  ],
  [
    'Where do you take the flock?',
    'We stay on the high ground when the tide’s in.',
    'I keep them clear of the wagons until the market shuts.',
  ],
].map((lines, i) => [jobs[i][0], ...lines]);

// A different question for each trade when rain changes the work.
export const wetWork = [
  ['Can you still sell the grain?', 'Once it dries. The miller checks the bottom of every sack.'],
  ['Can the riders get through?', 'One at a time. The horses slip on the turn.'],
  ['Where can I get dry?', 'The church is open. Leave your wet coat by the door.'],
  ['Are you still unloading?', 'Only the barrels. The sacks can wait until it clears.'],
  ['How do you hold a wet rope?', 'Wrap a cloth round your palm or you’ll lose the skin.'],
  ['Can you sail in this?', 'I can sail in rain. It’s the wind that worries me.'],
  ['What happens to the nets?', 'We hang them up or the knots start to rot.'],
  ['Can you mend a wet hull?', 'I can fit the board today. Sealing it will have to wait.'],
  ['Are the stores dry?', 'So far. I’ve moved the grain away from the door.'],
  ['Does rain hurt trade?', 'I sell twice as many covers for the carts.'],
  ['Will the fruit keep?', 'If I dry it before I pack it away.'],
  ['How do you protect the flour?', 'Two bags, one inside the other.'],
  ['How do I keep the bread dry?', 'Tuck it under your coat with the crust facing out.'],
  ['Which way is safe in this?', 'Keep to the stones. A wheel can sink in the mud.'],
  ['What do you check after a wet ride?', 'The saddle. A wet strap can rub a sore in minutes.'],
  ['Where should I walk?', 'Close to the walls. Give the carts room to stop.'],
  ['Is the watch still on?', 'All night. The next shift owes me a dry cloak.'],
  ['Is the letter safe?', 'It’s wrapped in oiled cloth inside my bag.'],
  ['How do you keep the ink from running?', 'I keep the book shut until I’m under cover.'],
  ['Do you weigh wet cargo?', 'Only after it dries. Nobody wants to pay for water.'],
  ['What do you need in this weather?', 'Dry cloth. Wet bandages do more harm than good.'],
  ['Can you work wet wood?', 'I leave it a little wide. It shrinks as it dries.'],
  ['Does the rain slow you down?', 'I spend half my time wiping rust off the tools.'],
  ['How do you keep the thread dry?', 'I wrap the whole bundle in waxed linen.'],
  ['Where do the sheep go in the rain?', 'Up the slope. Water collects in the low field.'],
];

// Trades shared with the towns have different customers along the farm road.
export const farmVoices = [
  {
    0: [
      'Where do the apples go?',
      'The firm ones go up to Aulon. We press the bruised ones here.',
      'The buyer from the docks wants a whole cart this time.',
    ],
    14: [
      'Is the horse ready?',
      'Almost. I’m brushing the grit out before I put the saddle on.',
      'The messenger can take her when I’ve checked the straps.',
    ],
    11: [
      'Whose grain is this?',
      'I’m collecting it from the farms along the lane.',
      'The farmer keeps one sack in ten for seed.',
    ],
    17: [
      'Where are you headed?',
      'Aulon. I’m waiting for the orchard count.',
      'I’ve got the price of grain for the traders in town.',
    ],
  },
  {
    8: [
      'What do you keep here?',
      'Dry boards for the shipwrights at South Docks.',
      'We keep the sawn timber covered until a cart comes.',
    ],
    21: [
      'Who ordered these boards?',
      'A shipwright at South Docks. He’ll send back any that don’t lie flat.',
      'These are for the next boat repair. We’re short by six boards.',
    ],
    22: [
      'What needs fixing?',
      'The saw teeth. A nail in the wood took three of them out.',
      'A cart broke a pin on the way in. I’ll have it ready soon.',
    ],
    15: [
      'Why stop the carts here?',
      'I check the ropes before they take that bend with a full load.',
      'One loose board can knock a rider off a horse.',
    ],
  },
  {
    11: [
      'How much is left to weigh?',
      'Just the sacks from the farms above the vines.',
      'Two carts came together. We’re counting the first load again.',
    ],
    19: [
      'What does the farmer owe?',
      'Only the tax on the grain that’s sold. We leave the seed alone.',
      'It depends on the weight. I’m waiting for the final count.',
    ],
    13: [
      'What are you hauling?',
      'Grain to the docks. I bring empty barrels back for the vineyards.',
      'This load is grain. The next one will be barrels of wine.',
    ],
    0: [
      'Why grow grain near the vines?',
      'The vines do well on the slope. We keep the flat fields for grain.',
      'We can sell the grain before the grapes are ready.',
    ],
  },
];
