import { islandCustomer, islandResident } from './islandLife.js';
import { localMarket } from './westLife.js';
import { start, end, clusters } from './corridor.js';
import { wetWork, farmVoices } from './districtVoices.js';
import { voices } from './voices.js';

// Dialogue is authored with blader/humanizer v5.0.2. Pick complete exchanges
// locally so the speaker, price and outcome cannot drift from the transaction.
const counter = {
  30: ['Can I get an apple?', 'The horses like these.', 'I picked these this morning.'],
  28: ['Could I buy that cup?', 'Mind the handle when you pack it.', 'It’s heavier than it looks.'],
  31: [
    'Is that loaf for sale?',
    'You’ll want to eat it while it’s warm.',
    'I can wrap it for you.',
  ],
  32: [
    'Could I take that jug?',
    'Hold it by the neck as well as the handle.',
    'I’ve checked it for leaks.',
  ],
  34: ['Could I buy some oats?', 'A handful will do for one horse.', 'Mind you keep them dry.'],
};
const sold = {
  9: ['Will this jug do?', 'It’ll do nicely. Here are your two gold pieces.'],
  7: ['Will this cup do?', 'Yes, that’s the size we use. Here are your two gold pieces.'],
};
const followUp = {
  9: ['How’s the jug holding up?', 'It hasn’t leaked a drop. Thanks for bringing it down.'],
  7: ['Was the cup the right size?', 'Yes, it matches the ones we’ve got.'],
  62: ['Did the cup make it back?', 'Yes, thanks. We’re using it at the infirmary.'],
};

export function dialogue(seed, district) {
  const last = new Map(),
    memory = new Map();
  return (id, event, t, weather, context = {}) => {
    const key = id + '/' + event;
    const previous = last.get(key);
    // Separate streams per resident and event. Visiting the stable can't
    // change what the dockworker will say at the same time.
    let h = (seed ^ Math.imul(id, 2654435761)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    const pick = (lines) => {
      const options = lines.filter((line) => line !== previous);
      const answer = options[((h >>> 16) + Math.floor(t / 18)) % options.length] ?? lines[0];
      last.set(key, answer);
      return answer;
    };
    if (event === 'buy') {
      const stock = context.stock ?? id;
      const [question, a, b] = counter[stock];
      if (district) {
        const advice = {
          30: 'Take the firm one if you’re saving it for a horse.',
          28: 'I’ve smoothed the rim on that one.',
          31: 'Break it open now and you’ll smell the grain.',
          32: 'Leave a little space at the top so it won’t spill.',
          34: 'Rub a few between your fingers. See how dry they are?',
        };
        return [question, pick([a, b, advice[stock]]) + ' One gold, please.'];
      }
      return [question, pick([a, b]) + ' One gold, please.'];
    }
    if (event === 'collect')
      return ['Did the infirmary send word?', 'They paid for your loaf. Here you are.'];
    if (event === 'share') {
      memory.set(id, ['Did you get a chance to eat?', 'I did. Thanks for sharing your bread.']);
      return [
        'Would you like some bread?',
        weather === 'rain'
          ? 'Thanks. I’ll tuck it away till the rain stops.'
          : pick([
              'Thanks, I’ve been hungry for hours.',
              'I’d love some. My hands are clean, I promise.',
            ]),
      ];
    }
    const stevedore = district && (id === 3 || id === 4);
    if (event === 'sell' || event === 'donate' || event === 'credit') {
      if (event === 'sell' && islandResident(id)?.id === 'sabratha') {
        const horse = context.job === 14;
        memory.set(
          id,
          horse
            ? ['Did the horses eat?', 'They finished every grain. Thanks for bringing the oats.']
            : ['Did the jug hold up?', 'Yes. The drivers have already emptied it twice.'],
        );
        return horse
          ? ['Are these enough oats?', 'Enough for the pair. Here’s your two gold.']
          : ['Will this jug do for the drivers?', 'It’ll hold plenty. Here’s your two gold.'];
      }
      memory.set(id, followUp[stevedore ? 9 : id]);
      if (event === 'sell') return sold[stevedore ? 9 : id];
      return [
        'Could you use this cup?',
        event === 'credit'
          ? 'Yes, thank you. The baker has a loaf for you.'
          : 'Yes. We need one for the sickroom.',
      ];
    }
    if (memory.has(id)) {
      const exchange = memory.get(id);
      memory.delete(id);
      return exchange;
    }
    const western = district && id >= 800 && context.x !== undefined;
    if (western) {
      const island = islandResident(id);
      const town = island ?? localMarket(context);
      const customer = islandCustomer(id);
      if (customer) {
        const answer = context.done && customer.thanks ? customer.thanks : customer.reply;
        return [
          'What’s happening in ' + town.name + '?',
          pick(previous === answer ? town.news : [answer]),
        ];
      }
      if (context.mode === 'carry') return ['What’s in the crate?', pick(town.cargo)];
      if (town.quay && id === town.start + 11)
        return ['What’s happening on the wharf?', pick(town.quay)];
      const voice = town.voices?.[context.job];
      if (voice && context.mode === 'work') return ['What are you working on here?', pick(voice)];
      if (island || context.mode === 'work' || previous === undefined || context.job === 0)
        return ['What keeps you busy around ' + town.name + '?', pick(town.news)];
    }
    const rural = district && !western && context.z > start && context.z < end;
    if (rural && context.mode === 'work') {
      const location = clusters.findIndex((z) => Math.abs(z - context.z) < 20);
      const local = farmVoices[location]?.[context.job];
      if (local) return [local[0], pick(local.slice(1))];
    }
    if (district && context.mode === 'carry') {
      if (context.grip === 0)
        return [
          'Why stop here?',
          pick([
            'I’ve set the crate down to get a better hold.',
            'I need a moment to rest my hands before I lift it again.',
          ]),
        ];
      const route = rural
        ? context.job === 21
          ? 'Mind the corners. These tools need to get back to the timber yard.'
          : context.job === 10
            ? 'Careful with the box. The fruit bruises on the bends.'
            : 'I can manage. The road levels out at the next crossing.'
        : context.z > 42
          ? 'I keep to the warehouse side. There’s less traffic there.'
          : context.z < -18
            ? 'I take the side streets to avoid the market crowd.'
            : 'I keep to the road. It’s hard to see my feet with this box.';
      return [
        'Need a hand with that?',
        pick([
          route,
          weather === 'rain'
            ? 'Just give me room. The wood’s slippery.'
            : 'Could you clear a path for me?',
          'I’ve got it. Just watch your toes when I turn.',
        ]),
      ];
    }
    if (district && ![7, 9, 10, 11, 62].includes(id)) {
      const job = context.job ?? (stevedore ? 3 : Math.floor(id / 3) % district.length);
      if (weather === 'rain' && previous !== wetWork[job][1]) {
        last.set(key, wetWork[job][1]);
        return wetWork[job];
      }
      const [, question, ...answers] = district[job];
      return [question, pick(answers)];
    }
    const voice = voices[id];
    const specific = voice[weather];
    if (specific && weather !== 'day' && previous !== specific) {
      last.set(key, specific);
      return [voice.question, specific];
    }
    return [voice.question, pick(voice.day)];
  };
}
