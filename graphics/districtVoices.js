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
