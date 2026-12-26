import { backedBySeller, nextBuyer } from './market';
import { canDirect } from './authority';
import { placeId } from './valley';
import { capacity } from './keep';
import type { Year } from './year';
import { report } from './household';

export const jobs = {
  stone: ['Tegea', 'Nysa', 'elderfen', 30],
  carrier: ['Nysa', 'Tegea', 'elderfen', 24],
  protector: ['Petra', 'North Bridge', 'redreach', 36],
  collector: ['Tegea', 'Pay office', 'elderfen', 42],
  raid: ['North Bridge', 'Fish stall', 'glasscourt', 55],
  courier: ['Nysa', 'Kyrene', 'glasscourt', 18],
} as const;
type Job = keyof typeof jobs;
export type Mission = 'intercept' | 'access' | 'secure';
type Freight = 'invest' | 'partner' | 'escort';
export type RouteAction =
  | Freight
  | Job
  | Mission
  | 'cover'
  | 'dispatch'
  | 'unload'
  | 'restock'
  | 'deliver'
  | 'cancel'
  | 'send'
  | 'fund'
  | 'finish';
export type Routes = {
  quarry?: 'backed' | 'seized';
  porter?: 'walking' | 'arrived';
  restock?: 'promised' | 'delivered';
  freight?: { kind: Freight; next: number; trips: number; earned: number; blocked?: string };
  receipts?: { tick: number; text: string }[];
  cargo?: { job: Job; stage: 0 | 1; due: number };
  done?: Job[];
  delivery?: { budget: number; due: number; ids: string[] };
  mission?: { kind: Mission; due: number };
  result?: Mission;
  supplied?: boolean;
  winter?: boolean;
  help?: string;
};
export function foodPrice(y: Year) {
  return y.household?.result === 'access' ||
    y.villages!.some((v) => v.id === 'fenacre' && v.owner === 'player')
    ? 8
    : 20;
}
export function destination(y: Year) {
  const h = y.household!;
  const name = h.cargo ? jobs[h.cargo.job][h.cargo.stage] : h.mission ? 'North Bridge' : '';
  return name === 'Pay office'
    ? 'office'
    : name === 'Fish stall'
      ? 'fish'
      : name === 'North Bridge'
        ? 'north'
        : placeId(name);
}
type Support = (seat: string, amount: number, reason: string) => void;
const nearMill = (y: Year, ids?: string[]) =>
  y.units.some(
    (u) =>
      u.side === 'player' &&
      canDirect(y, u) &&
      (!ids || ids.includes(u.id)) &&
      Math.hypot(u.x + 7, u.z + 9) < 4,
  );
// Completed work and returned budgets cannot be collected again.
function credit(y: Year, amount: number) {
  const r = y.realms.player;
  const carried = Math.min(amount, Math.max(0, 500 - r.gold));
  r.gold += carried;
  if (amount === carried) return '';
  const chest = (y.household!.chest ??= { gold: 0, food: 0, timber: 0, stone: 0 });
  chest.gold += amount - carried;
  return ' Sent ' + (amount - carried) + ' gold to your home chest.';
}

export function routeOrder(y: Year, a: RouteAction, support: Support) {
  const h = y.household!,
    r = y.realms.player;
  if (a === 'cover') {
    if (
      !h.localStart ||
      h.quarry ||
      !h.done?.includes('carrier') ||
      h.done.includes('collector') ||
      h.cargo ||
      h.mission
    )
      return 'The crew can’t take your offer.';
    if (r.gold < 12) return 'You need 12 gold to clear the debt.';
    r.gold -= 12;
    h.quarry = 'backed';
    return report(y, 'The crew kept their pay. The quarry is open.');
  }
  if (a === 'unload') {
    if (h.porter !== 'walking' || h.restock !== 'promised') return 'No load in transit.';
    h.porter = 'arrived';
    if (h.day?.shipment) {
      const crew = h.day.shipment === 'crew';
      const pay = crew ? 4 : 8;
      const stored = credit(y, pay);
      h.day.paidAt = y.tick;
      h.restock = 'delivered';
      (h.traded ??= []).push(crew ? 5 : 1);
      if (crew) {
        h.sharedMeal = true;
        h.lunchAt = y.tick;
        r.word = Math.min(10, r.word + 1);
      }
      report(
        y,
        (crew ? 'The dock crew' : 'The baker') +
          ' paid ' +
          pay +
          ' gold.' +
          (crew && !h.done?.length ? ' You earned a travel cloak.' : '') +
          (h.done?.includes(crew ? 'courier' : 'carrier')
            ? ''
            : crew
              ? ' Ask about mail work.'
              : ' Ask about hauling grain.') +
          stored,
      );
    }
    return null;
  }
  // Older recordings dispatched without a physical worker.
  if (a === 'restock' || a === 'dispatch') {
    const buyer = nextBuyer(y);
    if (!buyer || !h.freight || h.freight.trips >= 4 || h.restock || h.cargo || h.mission)
      return 'No shipment available.';
    if (a === 'dispatch') h.porter = 'walking';
    h.restock = 'promised';
    if (!h.baked) (h.traded ??= []).push(1);
    if (h.porter)
      return report(
        y,
        'Follow the worker in yellow to the ' + buyer.name + ' or take another job.',
      );
    return report(y, 'Livia will send the next catch to the ' + buyer.name + '.');
  }
  if (a === 'invest' || a === 'partner' || a === 'escort') {
    if (h.cart === 'cart-steal') return 'The seller remembers the theft.';
    if (h.freight) return 'You already have a shipping contract.';
    if (a === 'invest' && r.gold < 8) return 'You need 8 gold to invest.';

    if (a === 'partner' && !backedBySeller(y) && (r.word < 2 || !h.done?.includes('courier')))
      return 'Deliver the mail and reach 2 trust first.';
    if (a === 'escort' && !y.units.some((u) => u.side === 'player' && canDirect(y, u)))
      return 'Recruit guards first.';
    if (a === 'invest') r.gold -= 8;
    h.freight = { kind: a, next: y.tick + 30, trips: 0, earned: 0 };
    return report(
      y,
      a === 'escort'
        ? 'Send guards to Nysa. Each protected shipment pays 6 gold.'
        : a === 'invest'
          ? 'Paid 8 gold for a share of four shipments.'
          : backedBySeller(y)
            ? 'The seller gave you a share of four shipments.'
            : 'Kyrene backed four shipments on your reputation.',
    );
  }
  if (a === 'cancel') {
    if (!h.cargo && !h.mission) return 'No trip in progress.';
    if (h.cargo?.stage) r.word = Math.max(0, r.word - 1);
    delete h.cargo;
    delete h.mission;
    return report(
      y,
      h.quarry === 'seized' && !h.done?.includes('collector')
        ? 'The crew still lost their pay. Return to Tegea to finish the collection.'
        : 'Trip cancelled.',
    );
  }
  if (a === 'deliver') {
    const c = h.cargo;
    if (!c) return 'No delivery due.';
    const [from, to, seat, pay] = jobs[c.job];
    if (
      c.job === 'protector' &&
      !y.units.some(
        (u) =>
          u.side === 'player' &&
          canDirect(y, u) &&
          Math.hypot(u.x - (c.stage ? 0 : -26), u.z - (c.stage ? -14 : 20)) < 4,
      )
    )
      return 'Bring a squad. Select your guards, right-click here, then press C.';
    if (!c.stage) {
      c.stage = 1;
      if (c.job === 'collector' && h.localStart) h.quarry = 'seized';
      if (c.job === 'raid') {
        h.witness = true;
        r.word = Math.max(0, r.word - 2);
      }
      return report(y, from + ' complete. Continue to ' + to + '.');
    }
    const stored = credit(y, pay);
    const first = !h.done?.includes(c.job);
    if (first) (h.done ??= []).push(c.job);
    const gain = c.job === 'raid' || c.job === 'collector' ? -2 : first ? 2 : 0;
    if (gain) support(seat, gain, from + ' to ' + to);
    delete h.cargo;
    return report(
      y,
      'Earned ' +
        pay +
        ' gold. ' +
        (first && h.done?.length === 1 && !h.day
          ? 'You earned a horse. Press E to mount or call it. '
          : '') +
        (gain
          ? (y.seats.find((s) => s.id === seat)?.name ?? seat) +
            ' support ' +
            (gain > 0 ? '+' : '') +
            gain +
            '.'
          : 'No new support.') +
        (first && c.job === 'protector' && h.day?.stage === 'safe'
          ? ' The Petra workers will meet you at Helena’s kitchen.'
          : '') +
        stored,
    );
  }
  if (a === 'send' || a === 'fund') {
    if (h.delivery || h.supplied) return 'You already sent a team.';
    const budget = a === 'send' ? 8 : 20;
    const team = h.fed.findIndex(Boolean);
    const ids = y.units.filter((u) => u.side === 'player' && u.army === team).map((u) => u.id);
    if (!ids.length) return 'Hire guards at the market first.';
    if (r.gold < budget) return 'You need ' + budget + ' gold.';
    r.gold -= budget;
    h.delivery = { budget, due: y.tick + 180, ids };
    return report(
      y,
      'Your guards have ' + budget + ' gold for food. They have three minutes to reach Nysa.',
    );
  }
  if (a === 'finish') {
    if (!h.mission) return 'No operation in progress.';
    const kind = h.mission.kind;
    const mill = y.villages!.find((v) => v.id === 'fenacre')!;
    if (!nearMill(y)) return 'Station a squad at Nysa while you meet the workers here.';
    if (kind === 'secure' && mill.owner !== 'player') return 'Take control of Nysa first.';
    if (kind === 'access' && r.gold < 20) return 'You need 20 gold to pay for access.';
    if (kind === 'intercept') {
      const taken = Math.min(60, y.realms.enemy.gold, Math.max(0, 500 - r.gold));
      if (!taken) return 'No room for gold or no wages to take.';
      r.gold += taken;
      y.realms.enemy.gold -= taken;
      h.witness = true;
      r.word = Math.max(0, r.word - 1);
      report(y, 'Took ' + taken + ' gold from Pharah. Workers saw you. Trust fell by one.');
    } else if (kind === 'access') {
      r.gold -= 20;
      support('glasscourt', 4, 'paid for river access');
      report(y, 'Kyrene support +4. Your team can now buy food at Nysa for 8 gold.');
    } else {
      support('redreach', 3, 'secured the crossing');
      r.food = Math.min(capacity(r, 'food'), r.food + 20);
      report(y, 'Argos support +3. The bridge patrol delivered 20 food.');
    }
    h.result = kind;
    delete h.mission;
    return;
  }
  if (h.mission || h.cargo) return 'Finish or cancel your current trip first.';
  if (a === 'access' || a === 'secure' || a === 'intercept') {
    if (
      h.result ||
      !y.units.some((u) => u.side === 'player' && canDirect(y, u)) ||
      y.breakfast === 'waiting'
    )
      return 'You need fed troops and an open route.';
    h.mission = { kind: a, due: y.tick + 240 };
    return report(y, 'Send troops to Nysa. Go to North Bridge yourself within four minutes.');
  }
  if (!Object.hasOwn(jobs, a)) return 'Unknown route.';
  if (
    a === 'collector' &&
    (h.quarry === 'backed' || (h.localStart && h.done?.includes('collector')))
  )
    return 'The miners no longer owe money.';
  if (a === 'stone' && (h.quarry !== 'backed' || h.done?.includes('stone')))
    return 'No stone is ready for you.';
  h.cargo = { job: a, stage: 0, due: y.tick + 240 };
  return report(y, 'Reach ' + jobs[a][0] + ' then ' + jobs[a][1] + ' within four minutes.');
}
export function routesTick(y: Year, support: Support, season: number) {
  const h = y.household!,
    r = y.realms.player,
    d = h.delivery;
  const f = h.freight;
  if (f && f.trips < 4 && y.tick >= f.next) {
    const site = y.villages!.find((v) => v.id === 'fenacre')!;
    const bridge = y.bridge;
    const blocked =
      bridge?.crossing === -14 && bridge.closes <= y.tick && y.tick < bridge.opens
        ? 'North Bridge is closed. Trade resumes when it opens.'
        : site.burnedUntil > y.tick
          ? 'Wait for Nysa to rebuild.'
          : site.owner === 'enemy'
            ? 'Take Nysa back from Pharah.'
            : f.kind === 'escort' && !nearMill(y)
              ? 'Station your guards at Nysa to protect shipments.'
              : f.kind === 'partner' && r.word < 2
                ? 'Restore 2 trust by keeping a food promise.'
                : '';
    if (blocked) {
      if (f.blocked !== blocked) report(y, 'Shipments paused. ' + blocked);
      f.blocked = blocked;
    } else if (h.porter === 'walking') {
      delete f.blocked;
    } else {
      delete f.blocked;
      const buyer = h.restock === 'promised' ? nextBuyer(y) : undefined;
      if (buyer) {
        h.restock = 'delivered';
        if (h.baked) h.lunchAt = y.tick;
      }
      const pay = (f.kind === 'escort' ? 6 : f.kind === 'partner' ? 3 : 5) + (buyer?.extra ?? 0);
      const stored = credit(y, pay);
      f.earned += pay;
      f.trips++;
      f.next = y.tick + 45;
      if (f.trips === 4) support('glasscourt', 2, 'completed four shipments');
      report(
        y,
        (buyer ? 'The ' + buyer.name + ' received the fish. ' : '') +
          'Shipment ' +
          f.trips +
          '/4 paid ' +
          pay +
          ' gold.' +
          (f.trips === 4 ? ' Kyrene support +2.' : '') +
          stored,
      );
    }
  }
  if (d) {
    const alive = y.units.some((u) => d.ids.includes(u.id));
    const price = foodPrice(y);
    if (!alive || y.tick >= d.due) {
      delete h.delivery;
      const stored = alive ? credit(y, d.budget) : '';
      report(
        y,
        alive
          ? 'Team missed Nysa. Budget returned. Try again.' + stored
          : 'Team lost on the road with the money.',
      );
    } else if (nearMill(y, d.ids)) {
      delete h.delivery;
      const stored = credit(y, price > d.budget ? d.budget : d.budget - price);
      if (price > d.budget)
        report(y, 'Nysa wants 20 gold. Your team refused and returned the money.' + stored);
      else {
        h.supplied = true;
        r.food = Math.min(capacity(r, 'food'), r.food + 30);
        support('glasscourt', 2, 'supplied the mill');
        report(y, 'Your guards bought 30 food for ' + price + ' gold. Kyrene support +2.' + stored);
      }
    }
  }
  if ((h.cargo && y.tick >= h.cargo.due) || (h.mission && y.tick >= h.mission.due)) {
    if (h.cargo?.stage) r.word = Math.max(0, r.word - 1);
    delete h.cargo;
    delete h.mission;
    report(y, 'Time ran out. Any cargo is lost. Meet the market courier for another job.');
  }
  if (!h.winter && y.tick >= 2 * season) {
    h.winter = true;
    const cost = (h.debt ? 12 : 0) + (h.hinge ? 8 : 0);
    r.food = Math.max(0, r.food - cost);
    if (h.witness) support('glasscourt', -2, 'witnesses reported theft');
    report(
      y,
      'Winter costs ' +
        cost +
        ' food for unpaid debts and gate repairs.' +
        (h.witness ? ' Witnesses cost you 2 support at Kyrene.' : ''),
    );
  }
  if (!y.openCampaign && !h.help && y.tick >= 3 * season - 180) {
    const allies = y.seats.filter((s) => s.oath === 'player').length;
    const aid = allies * (h.supplied ? 12 : 6);
    r.food = Math.min(capacity(r, 'food'), r.food + aid);
    h.help = allies + ' allied courts sent ' + aid + ' food for the final three minutes.';
    report(y, h.help);
  }
}
