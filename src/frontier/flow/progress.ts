import { dispute } from '../../sim/market';
import { standing } from '../../sim/authority';
import { destination, foodPrice } from '../../sim/routes';
import { shards } from '../../sim/relics';
import { voteDeadline, span, type Year } from '../../sim/year';

export function crownWarning(y: Year) {
  const state = y.relics;
  if (!state || y.winner) return '';
  const remaining = voteDeadline(y) - y.tick;
  if (state.crown) {
    const left = Math.max(0, 60 + state.crown.start - y.tick);
    if (left > remaining) return '';
    return state.crown.side === 'player'
      ? 'Protect your captains for ' + left + 's to win.'
      : 'Pharah wins in ' + left + 's. Defeat a captain carrying a crown piece.';
  }
  if (remaining <= 60) return '';
  for (const side of ['enemy', 'player'] as const) {
    const n = shards.filter((id) => state.items[id].holder?.side === side).length;
    if (n >= 2)
      return (
        (side === 'enemy' ? 'Pharah holds ' : 'You hold ') +
        n +
        '/3 crown pieces. Hold all three for 60s in winter to win.'
      );
  }
  return '';
}

// Derive the next lesson from the same state as the order referee. Players
// can recruit first, lose a vote or resume halfway through a delivery.
export function progress(y: Year) {
  const h = y.household!,
    { lead, known, backed, trust, votes } = standing(y);
  const town = y.seats.find((s) => s.id === 'glasscourt')!;
  const next = y.seats.filter((s) => s.oath !== 'player').sort((a, b) => b.favor - a.favor)[0];
  const stop = destination(y);
  if (stop)
    return {
      title: h.mission
        ? 'Coordinate with your squad'
        : h.cargo?.job === 'courier'
          ? h.cargo.stage
            ? 'Deliver the mail'
            : 'Collect the mail'
          : h.cargo?.job === 'stone'
            ? h.cargo.stage
              ? 'Take stone to Nysa farm'
              : 'Load stone at Tegea'
            : h.cargo?.job === 'carrier'
              ? h.cargo.stage
                ? 'Take grain to Tegea quarry'
                : 'Collect grain at Nysa farm'
              : h.cargo?.job === 'collector'
                ? h.cargo.stage
                  ? 'Return to the pay office'
                  : 'Collect debts at Tegea quarry'
                : h.cargo?.job === 'protector'
                  ? h.cargo.stage
                    ? 'Escort workers to North Bridge'
                    : 'Meet the workers in Petra'
                  : h.cargo?.stage
                    ? 'Finish the job'
                    : 'Start the job',
      target: stop,
      detail: '',
    };
  if (voteDeadline(y) - y.tick <= 60) {
    const ahead = votes > y.seats.filter((s) => s.oath === 'enemy').length;
    return {
      title: ahead ? 'Protect your lead' : 'Final minute of voting',
      target: ahead ? undefined : next?.id,
      detail: ahead
        ? 'Keep your towns and defend Ardea Keep until the vote.'
        : 'Secure another vote by meeting a council’s request. Trust breaks a tie.',
    };
  }
  if (
    h.freight?.kind === 'escort' &&
    h.freight.trips < 4 &&
    lead &&
    !h.freight.blocked?.includes('Pharah')
  )
    return {
      title: 'Protect the trade route',
      target: 'fenacre',
      detail:
        'Choose Command troops at Nysa. Right-click the farm to send guards. Each protected shipment pays 6 gold. Press C to return.',
    };
  if (h.debt) {
    const grain = ['families', 'buyer'].includes(h.debt);
    if (!grain && y.realms.player.gold < 18)
      return {
        title: 'Earn enough to repay the seller',
        target: 'office',
        detail:
          'You owe 18 gold. Take paid work, then return to the fish stall to repay the debt and gain 1 trust.',
      };
    return {
      title: 'Keep your word',
      target: grain ? 'fenacre' : 'fish',
      detail:
        'Return ' +
        (grain ? '12 food to Nysa' : '18 gold to the fish seller') +
        ' to regain 1 trust. Unpaid debts cost food in winter.',
    };
  }
  if (h.writ && y.breakfast === 'waiting' && !lead)
    return {
      title: 'Speak to the guards',
      target: 'guards',
      detail: 'Show the pay record to hire on credit. You’ll owe 18 gold.',
    };
  if (h.freight?.blocked && lead && h.freight.blocked.includes('Pharah'))
    return {
      title: 'Reopen the trade route',
      target: 'fenacre',
      detail:
        'Pharah controls Nysa, the farm that supplies your route. Choose Command troops and send guards to retake it. Trade resumes automatically.',
    };
  if (dispute(y))
    return h.checking
      ? {
          title: 'Find the payment',
          target: 'office',
          detail: 'Ask the market courier to check the toll book.',
        }
      : {
          title: 'Trouble at the fish stall',
          target: 'fish',
          detail:
            'You earn your pay unloading Livia’s fish. A guard wants a second fee. Walk to the gold ring.',
        };
  if (h.day?.shipment && !lead && !known && !h.freight) {
    const crew = h.day.shipment === 'crew';
    if (h.porter === 'walking')
      return {
        title: 'Fish on the way',
        target: crew ? 'trade-5' : 'trade-1',
        detail: 'The worker will finish the delivery. You can explore while you wait.',
      };
    if (!h.done?.includes(crew ? 'courier' : 'carrier'))
      return crew
        ? {
            title: 'Work at the docks',
            target: 'trade-5',
            detail: 'Visit the workers’ kitchen. The crew will pay 18 gold to carry mail.',
          }
        : {
            title: 'Work at the bakery',
            target: 'trade-1',
            detail:
              'Ask the baker about hauling grain for 24 gold. Or hire three guards for 6 gold at the market.',
          };
  }
  // The street card owns kitchen guidance. Dismissing it must leave the street open.
  if (h.day?.stage === 'safe' && !h.day.shipment && !h.freight && !lead && !known)
    return { title: 'Explore Ardea', target: '', detail: '' };
  if (h.sharedMeal && h.cart === 'cart-lift' && !h.freight && !lead && !known)
    return {
      title: 'A share of the catch',
      target: 'fish',
      detail: 'The crew vouched for you. Return to Livia for a share of four shipments.',
    };
  if (h.localStart && !known && h.freight && !lead)
    return {
      title: 'Your share of the catch',
      target: 'office',
      detail:
        'Shipments pay automatically. Check Pay in the journal or take a mail job while you wait.',
    };
  // A job at the courier is optional. Never auto-track it after the arrest or gate deal.
  if (!known && !lead && (h.day?.stage === 'lead' || h.day?.stage === 'passage'))
    return { title: 'Explore Ardea', target: '', detail: '' };
  if (!known)
    return {
      title: h.localStart ? 'Find paid work' : 'A day without work',
      target: 'office',
      detail: lead
        ? 'Your guards need supplies. Meet the courier for paid work.'
        : h.localStart
          ? h.sharedMeal
            ? 'Meet the market courier for an 18 gold delivery.'
            : 'The courier pays 18 gold for a delivery. Follow the gold ring.'
          : 'No boats today. Veyra lost a day’s pay. Follow the gold ring to the market courier.',
    };
  if (!lead)
    return {
      title: h.localStart ? 'Choose your next job' : 'Meet the guards',
      target: 'guards',
      detail: h.localStart
        ? (h.done?.length ? 'Press E to ride. ' : '') +
          'Hire guards to move supplies or find more work at Ardea’s market.'
        : 'Talk to the guards beside the fish stall. Hire three for 6 gold.',
    };
  const firstTown = h.localStart && !h.atWar && !votes;
  if ((firstTown || trust < 2) && y.realms.player.promise)
    return {
      title: 'Keep your food promise',
      target: y.realms.player.promise.place,
      detail: 'Keep 30 food available. Delivery is automatic and earns 2 trust.',
    };
  if (h.delivery)
    return {
      title: 'Guards on their way to Nysa',
      target: firstTown ? 'highmere' : 'fenacre',
      detail: firstTown
        ? 'Go to Larisa. Your guards will collect 30 food for you to offer its council.'
        : 'Your guards buy 30 food on arrival. Choose Command troops to check their route. You can keep working.',
    };
  if ((firstTown || trust < 2) && y.realms.player.food < 30 && !h.supplied && lead) {
    const cost = foodPrice(y);
    const enough = y.realms.player.gold >= cost;
    return {
      title: firstTown ? 'Get food for Larisa' : 'Rebuild trust with a food delivery',
      target: enough ? 'fish' : 'office',
      detail: enough
        ? 'Give your guards ' +
          cost +
          ' gold at the fish stall. They’ll buy 30 food for a town council.'
        : 'Earn ' +
          cost +
          ' gold for a food run. Your squad can buy 30 food at Nysa for a council promise.',
    };
  }
  if (firstTown) {
    const seat = y.seats.find((s) => s.id === 'highmere')!;
    if (seat.hearings.player.proof && seat.favor >= 4)
      return {
        title: 'Larisa has your delivery',
        target: undefined,
        detail: 'The council is deciding whether to support you. You can leave town.',
      };
    if (y.realms.player.food >= 30)
      return {
        title: 'Earn Larisa’s support',
        target: seat.id,
        detail: 'Meet the council in Larisa. Choose Promise food and keep 30 food until delivery.',
      };
  }
  if (h.localStart && h.atWar && !h.fed.every(Boolean)) {
    if (y.realms.player.gold < 6)
      return {
        title: 'Earn the remaining guard pay',
        target: 'office',
        detail:
          'You need ' +
          (6 - y.realms.player.gold) +
          ' more gold to hire the other guards. Take a paid job from the courier in Ardea.',
      };
    return {
      title: 'Bring in the other guards',
      target: 'guards',
      detail:
        'Ride back to Ardea. Hire the other three guards for 6 gold to start collecting taxes and supplying your army.',
    };
  }
  if (trust < 2)
    return {
      title: 'Rebuild trust',
      target: next?.id ?? town.id,
      detail:
        'Promise a council 30 food. Keep it in reserve until delivery to earn 2 trust.' +
        (votes ? ' Reach 2 to restore access to spies and treaties.' : ''),
    };
  if (!backed)
    return {
      title: 'Win a town’s support',
      target: next?.id,
      detail:
        'You can train troops at Ardea. Visit ' +
        next?.name +
        ' and meet its council. Build 4 support and meet their request to win their vote.',
    };
  return {
    title: votes >= 3 ? 'Defend your majority' : 'Build an alliance',
    target: next?.id,
    detail:
      (votes >= 3
        ? 'Keep three votes until time runs out. '
        : 'You need three votes for a majority. ') +
      (next
        ? 'Meet the council in ' + next.name + ' to seek another vote.'
        : 'Protect your allies.'),
  };
}

// Changes worth explaining even while another job owns the waypoint.
export function permissions(y: Year) {
  const { lead, known, backed } = standing(y);
  const winter = y.tick >= 2 * span(y);
  return {
    winter,
    horse: !!y.household?.day || !!y.household?.done?.length,
    lead,
    train: lead && known,
    build: (lead || !y.household?.localStart) && known && y.realms.player.word >= 1,
    backed,
  };
}
export function lesson(
  before: ReturnType<typeof permissions>,
  now: ReturnType<typeof permissions>,
  showHorse = true,
) {
  const tips = [];
  if (!before.winter && now.winter && (now.lead || showHorse))
    tips.push('Winter has started. Squads use more food. Check supplies in Journal.');
  if (before.backed && !now.backed)
    tips.push('Spies and treaties are on hold. You need one town vote and 2 trust.');
  if (!before.backed && now.backed)
    tips.push(
      'You can now send spies and negotiate treaties.' +
        (now.lead ? ' You can lead a third company.' : ''),
    );
  if (!before.lead && now.lead)
    tips.push('G · More · Command to give orders. Right-click to move guards. C to return.');
  if (showHorse && !before.horse && now.horse) tips.push('Press E to ride or call your horse.');
  const keep = [
    !before.train && now.train && 'train troops',
    !before.build && now.build && 'build defenses',
  ].filter(Boolean);
  if (keep.length) tips.push('Visit Ardea Keep to ' + keep.join(' and ') + '.');
  return tips.join(' ');
}
