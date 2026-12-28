import { joinedLimit, turnLimit, type DepartureOrder } from './street-turn';
import { canRedirect, marcusReply, returnSeconds, type Reunion } from './ardea';
import {
  discoverEvidence,
  newEvidence,
  serviceNumber,
  type FamilyEvidence,
} from './ardea-evidence';
import { convoy, grainMove, grainRun } from './convoy';
import { canClaim, hasClaimSite, workshopOffer } from './trades';
import { business, dispute, hasCatch, liviaOffer, validLot, type CartAction } from './market';
import type { Routes, RouteAction } from './routes';
import type { Year } from './year';

export const wagonDistanceCm = 300;
export const wagonBrakeCm = 160;
export const kitchenFamilyWalkTicks = 5;

export function household() {
  return {
    fed: [false, false],
    holdIron: false,
    writ: false,
    witness: false,
    hinge: 0,
    debt: '' as '' | 'families' | 'buyer' | 'wages' | 'dealer',
    report:
      'The guards have gone unpaid for three weeks. Check the pay office before they sell part of the gate.',
    reported: 0,
  };
}
export const goods = ['gold', 'food', 'timber', 'stone'] as const;
type Good = (typeof goods)[number];
export type Household = ReturnType<typeof household> &
  Routes & {
    day?: {
      evidence?: FamilyEvidence;
      arrestSeen?: boolean;
      street?: { free: boolean; flour: boolean; cageX: number; traded?: boolean };
      grainOrder?: 'watch' | 'mill';
      grainReleasedAt?: number;
      grainFee?: true;
      grainOrigin?: { x:number; z:number };
      grainSaved?: 'protected' | 'recovered';
      stage: 'choice' | 'home' | 'pay' | 'follow' | 'deal' | 'move' | 'safe' | 'lead' | 'passage';
      began: number;
      resolved?: number;
      plan?: 'marcus' | 'family' | 'work' | 'leave';
      shipment?: 'crew' | 'baker';
      paidAt?: number;
      bread?: 'take' | 'share';
      servedAt?: number;
      workersFedAt?: number;
      trailedAt?: number;
      turn?: { aid?: 'cover' | 'support'; travel: number; across: number; yaw: number };
      decoyAt?: number;
      guardedSide?: -1 | 1;
      blockedAt?: number;
      clearedAt?: number;
      acceptedAt?: number;
      keptWages?: boolean;
      wagonCm?: number;
      wagonLatched?: boolean;
      wagonBrake?: 'jam' | 'clear';
      leadSource?: 'marcus' | 'guard';
      toldHelenaAt?: number;
      rationsAt?: number;
      forFamily?: boolean;
      listedAt?: number;
      keyTakenAt?: number;
      unlockedAt?: number;
      coveredAt?: number;
      releasedAt?: number;
      reunion?: Reunion;
      familyAt?: number;
    };
    cart?: Exclude<CartAction, 'cart-check'>;
    checking?: boolean;
    traded?: number[];
    workshops?: number[];
    aidFrom?: number;
    aided?: number[];
    claimed?: number[];
    sharedMeal?: boolean;
    lunchAt?: number;
    baked?: boolean;
    chest?: Record<Good, number>;
    awning?: boolean;
    localStart?: boolean;
    atWar?: boolean;
  };
export type HouseholdOrder = {
  type: 'household';
  action:
    | CartAction
    | `day-plan-${'marcus' | 'family' | 'work' | 'leave'}`
    | `day-whistle-${number}`
    | `day-turn-${number}:${number}:${number}${'' | ':cover' | ':support'}`
    | 'day-copy'
    | DepartureOrder
    | 'day-flour'
    | 'day-street'
    | 'day-block'
    | `day-${'trail' | 'hear'}-${'left' | 'right'}`
    | 'day-unblock'
    | `day-${'key' | 'unlock' | 'cover'}-${number}`
    | 'day-grip'
    | 'day-grain-watch'
    | 'day-grain-mill'
    | `day-grain-${'watch'|'mill'}:${number}:${number}`
    | `day-grain-at:${number}:${number}`
    | 'day-grain-recall'
    | 'day-grip-brake'
    | 'day-brake-jam'
    | 'day-brake-clear'
    | `day-push-${number}`
    | `day-${'begin' | 'home' | 'follow' | 'deal' | 'bargain' | 'pass' | 'lift' | 'pay' | 'trail' | 'hear' | 'learn' | 'news' | 'rations' | 'rations-family' | 'redirect' | 'list' | 'release' | 'reunite' | 'family' | 'supper' | 'accept' | 'clear' | 'crew' | 'baker' | 'take' | 'share'}`
    | 'trade-bake'
    | 'trade-meal'
    | 'trade-sale'
    | `trade-${number}`
    | `${'workshop' | 'aid' | 'claim'}-${number}`
    | RouteAction
    | 'awning'
    | `${'store' | 'take'}-${Good}`
    | 'writ'
    | 'hold'
    | 'first'
    | 'second'
    | 'seize'
    | 'pledge'
    | 'buyer'
    | 'repair'
    | 'settle';
};
export function report(y: Year, text: string) {
  y.household!.report = text;
  y.household!.reported = y.tick;
  householdReceipt(y, text);
  y.news.push({ tick: y.tick, side: 'player', mark: 'household', text });
}
export function householdReceipt(y: Year, text: string) {
  const receipts = (y.household!.receipts ??= []);
  receipts.unshift({ tick: y.tick, text });
  if (receipts.length > 8) receipts.pop();
}
export function transact(y: Year, action: HouseholdOrder['action']) {
  const h = y.household!,
    r = y.realms.player;
  const day = h.day;
  if (action === 'day-begin') {
    if (
      day ||
      !h.localStart ||
      !y.openCampaign ||
      y.tick !== 16 ||
      y.journal.length !== y.priorOrders
    )
      return 'Already started.';
    r.gold = 4;
    h.day = { stage: 'choice', began: y.tick };
    return;
  }
  if (action.startsWith('day-depart-')) {
    const match = /^day-depart-(aboard|escaped|rail-left|rail-right):(flour|lost):(\d{1,3}):(-?\d{1,3}):(-?\d{1,2}):(\d{1,3})$/.exec(action);
    if (!match || day?.stage !== 'choice' || day.turn || day.arrestSeen)
      return 'The street has already cleared.';
    const [travel, across, yaw, offset] = match.slice(3).map((n) => Number(n) / 100);
    const rail = match[1].startsWith('rail-');
    const free = match[1] === 'escaped';
    const flour = match[2] === 'flour';
    if (travel > joinedLimit || across < -0.36 || across > 2.14 || Math.abs(yaw) > 0.86 ||
        offset > 2.1 || (rail && flour) || (free && offset)) return 'Invalid departure.';
    day.turn = { travel, across, yaw };
    day.street = { free, flour, cageX: -252 + offset };
    day.arrestSeen = true;
    day.began = y.tick;
    if (rail) {
      day.trailedAt = y.tick;
      day.guardedSide = match[1] === 'rail-left' ? -1 : 1;
    }
    if (free) day.releasedAt = y.tick;
    return;
  }
  if (action.startsWith('day-turn-')) {
    const match = /^day-turn-(\d{1,3}):(-?\d{1,3}):(-?\d{1,2})(?::(cover|support))?$/.exec(action);
    if (!match || !day || day.stage !== 'choice' || day.turn || day.arrestSeen)
      return 'The turn has passed.';
    const [travel, across, yaw] = match.slice(1).map((n) => Number(n) / 100);
    if (travel > turnLimit || across < -0.36 || across > 2.14 || Math.abs(yaw) > 0.86)
      return 'Outside the street.';
    day.turn = { travel, across, yaw };
    if (match[4] === 'cover' || match[4] === 'support') day.turn.aid = match[4];
    return;
  }
  if (action.startsWith('day-whistle-')) {
    const ms = Number(action.slice('day-whistle-'.length));
    if (
      !day ||
      day.stage !== 'choice' ||
      day.arrestSeen ||
      day.evidence ||
      day.decoyAt !== undefined ||
      !Number.isInteger(ms) ||
      ms < 23500 ||
      ms >= 31000
    )
      return 'The guard has moved on.';
    day.decoyAt = ms / 1000;
    day.guardedSide = 1;
    return;
  }
  if (action === 'day-copy') {
    if (!day || day.stage !== 'choice' || day.evidence) return 'No kitchen copy to inspect.';
    const copy = newEvidence();
    discoverEvidence(copy, 'kitchen', serviceNumber);
    day.evidence = copy;
    return report(
      y,
      `Kitchen copy ${serviceNumber}. A cross in the margin. The name is unreadable.`,
    );
  }
  if (action === 'day-street') {
    if (
      day?.stage !== 'choice' ||
      day.arrestSeen ||
      (!day.turn && day.evidence?.sources.kitchen !== serviceNumber)
    )
      return 'Finish the kitchen inspection first.';
    day.arrestSeen = true;
    return;
  }
  if (action === 'day-grain-recall' || action.startsWith('day-grain-at:')) {
    const run = day && grainRun(day, y.tick);
    if (!day || !run || day.stage !== 'safe' || !day.arrestSeen || day.grainSaved || h.atWar || y.winner)
      return 'No grain on the road.';
    if (action === 'day-grain-recall') {
      if (run.age >= 5) return 'The porter has the load.';
      delete day.grainOrder;
      delete day.grainReleasedAt;
      delete day.grainOrigin;
      return report(y, 'The driver returns to the barrier. Choose who gets the grain.');
    }
    const at = /^day-grain-at:(-\d{5}):(-?\d{1,4})$/.exec(action);
    const result = at && grainMove(day, y.tick, Number(at[1])/100, Number(at[2])/100);
    if (!result) return 'Get between the guard and the load.';
    day.grainSaved = result;
    return report(y, result === 'protected' ? 'The guard backs off. The porter has a clear path.' : 'Half a sack buys one crossing at South Hollow.');
  }
  const dispatch = /^day-grain-(watch|mill)(?::(-\d{5}):(-?\d{1,4}))?$/.exec(action);
  if (dispatch) {
    if (
      !day?.arrestSeen ||
      day.stage !== 'safe' ||
      day.resolved === undefined ||
      day.grainOrder ||
      day.plan ||
      day.shipment ||
      day.bread ||
      h.atWar ||
      y.winner
    )
      return 'No grain waiting at the gate.';
    const watch = dispatch[1] === 'watch';
    const origin = dispatch[2] ? {x:Number(dispatch[2])/100,z:Number(dispatch[3])/100} : undefined;
    if(origin && Math.hypot(origin.x+230,origin.z-2.25)>2.36) return 'Reach the lever.';
    const fee = watch && !day.grainFee && convoy(day, y.tick).impounded ? 2 : 0;
    if (r.gold < fee) return 'The guard wants 2 gold. Release the grain to the mill instead.';
    r.gold -= fee;
    if(origin) day.grainOrigin=origin;
    if (fee) day.grainFee = true;
    day.grainOrder = watch ? 'watch' : 'mill';
    day.grainReleasedAt = y.tick;
    return report(
      y,
      watch
        ? 'Cover the Watch porter before the guard seizes the grain.'
        : 'Go around the end of the rail. Cover the mill porter.',
    );
  }
  const rescue = /^day-(key|unlock|cover)-(0|[1-9]\d{0,2})$/.exec(action);
  if (rescue) {
    if (
      !day?.turn ||
      day.stage !== 'lead' ||
      day.leadSource !== 'marcus' ||
      !convoy(day, y.tick).stopped ||
      y.winner ||
      h.atWar
    )
      return 'The cage must be stopped at the grain barrier.';
    const at = y.tick + Number(rescue[2]) / 1000;
    if (rescue[1] === 'key') {
      if (day.keyTakenAt !== undefined) return 'The hook is empty.';
      day.keyTakenAt = at;
      return report(y, 'Key in hand. Unlock the chain behind the cage.');
    }
    if (day.keyTakenAt === undefined || at - day.keyTakenAt < 0.8)
      return 'Take the escort’s key first.';
    if (rescue[1] === 'unlock') {
      if (day.unlockedAt !== undefined) return 'The chain is already open.';
      day.unlockedAt = at;
      return report(y, 'Marcus is out. Get between him and the escort.');
    }
    if (
      day.unlockedAt === undefined ||
      day.coveredAt !== undefined ||
      at < day.unlockedAt + 0.9 ||
      at > day.unlockedAt + 3.6
    )
      return 'The escort has passed.';
    day.coveredAt = at;
    return report(y, 'Marcus slipped away. He can lead workers through the yard.');
  }
  if (action === 'day-block' || action === 'day-unblock') {
    if (!day || (day.stage !== 'follow' && day.stage !== 'lead')) return 'No convoy to stop.';
    const road = convoy(day, y.tick);
    if (action === 'day-block') {
      if (road.blocked) return 'The barrier is already down.';
      if (!road.canBlock) return 'Too late to stop the cart. Ask the guard about Marcus.';
      day.blockedAt = y.tick;
      return report(y, 'The barrier will stop Marcus’s cart and Helena’s grain delivery.');
    }
    if (!road.blocked) return 'The road is already open.';
    day.clearedAt = y.tick;
    return report(y, 'The road is open. Both carts can pass.');
  }
  if (day && day.resolved === undefined) {
    if (
      day.stage === 'choice' &&
      (action === 'day-home' || action === 'day-deal' || action === 'day-follow')
    ) {
      if (day.street?.free && action === 'day-follow') return 'Marcus is already free.';
      day.stage = action === 'day-home' ? 'home' : action === 'day-follow' ? 'follow' : 'deal';
      if (!day.street) day.began = y.tick;
      return report(
        y,
        day.stage === 'home'
          ? 'Helena, your mother, needs 10 gold to keep the kitchen.'
          : day.stage === 'follow'
            ? 'The guards have Marcus. Follow the prison cart.'
            : 'The officer controls the gate. Ask him to let Helena through.',
      );
    }
    if (day.stage === 'choice' && action === 'day-flour' && day.street?.flour) {
      day.street.flour = false;
      day.street.traded = true;
      day.stage = 'safe';
      day.resolved = y.tick;
      return report(y, 'Helena traded the last load for the kitchen. She can stay.');
    }
    if (day.stage === 'home' && action === 'day-lift') {
      r.gold += 8;
      day.stage = 'pay';
      return report(y, 'Livia paid you 8 gold for getting her cart back on its wheels.');
    }
    if (day.stage === 'pay' && action === 'day-pay' && r.gold >= 10) {
      r.gold -= 10;
      day.stage = 'safe';
      day.resolved = y.tick;
      return report(y, day.street?.free ? 'Helena can stay. Marcus is free.'
        : 'You paid the officer. Helena can stay. Marcus is still in custody.');
    }
    // Legacy journals have unsided trail and hear orders.
    if (
      day.stage === 'follow' &&
      (action === 'day-trail' || action === 'day-trail-left' || action === 'day-trail-right')
    ) {
      if (!convoy(day, y.tick).canTrail) return 'The cart has moved on.';
      day.trailedAt = y.tick;
      if (action !== 'day-trail' && day.decoyAt === undefined)
        day.guardedSide = action === 'day-trail-left' ? -1 : 1;
      return;
    }
    if (
      day.stage === 'follow' &&
      (action === 'day-hear' ||
        action === 'day-hear-left' ||
        action === 'day-hear-right' ||
        action === 'day-learn')
    ) {
      const { canHear, canAsk, blocked } = convoy(day, y.tick);
      const direct = action !== 'day-learn';
      if (
        direct &&
        day.guardedSide &&
        !blocked &&
        action !== (day.guardedSide === 1 ? 'day-hear-left' : 'day-hear-right')
      )
        return 'The escort covers this side. Reach the opposite wheel.';
      if (direct ? !canHear : !canAsk) return 'Ask the guard at the barrier.';
      day.leadSource = direct ? 'marcus' : 'guard';
      day.stage = 'lead';
      h.cart = 'cart-leave';
      day.resolved = y.tick;
      return report(
        y,
        direct
          ? 'Marcus called from the cart: “The guard with brass keys is taking us to the riverside prison!”'
          : 'Guard: “Marcus is on the transfer list for the riverside prison.”',
      );
    }
    if (day.stage === 'deal' && action === 'day-bargain') {
      // Marcus's cart left on the original choice. Changing plans cannot rewind it.
      day.stage = 'home';
      return report(y, 'You refused the deal. Helena needs 10 gold to keep the kitchen.');
    }
    if (
      (day.stage === 'deal' && action === 'day-accept') ||
      (day.stage === 'pay' && action === 'day-pass')
    ) {
      if (action === 'day-pass') day.keptWages = true;
      day.stage = 'move';
      day.acceptedAt = y.tick;
      return report(y, 'Clear the supply lane and the officer will let Helena through.');
    }
    // Legacy journals used day-grip and advanced in arbitrary 1–40 cm marks.
    if (
      day.stage === 'move' &&
      (action === 'day-grip' || action === 'day-grip-brake') &&
      day.wagonCm === undefined
    ) {
      day.wagonCm = 0;
      if (action === 'day-grip-brake') day.wagonLatched = true;
      return;
    }
    if (action === 'day-brake-jam' || action === 'day-brake-clear') {
      if (day.stage !== 'move' || !day.wagonLatched || day.wagonCm !== wagonBrakeCm)
        return 'The brake is out of reach.';
      day.wagonLatched = false;
      day.wagonBrake = action === 'day-brake-jam' ? 'jam' : 'clear';
      return;
    }
    // Earlier saves have a single day-clear order. Once the handles are taken,
    // only forward distance can complete this job. Absolute marks make retries safe.
    if (day.stage === 'move' && action.startsWith('day-push-')) {
      const cm = Number(action.slice('day-push-'.length));
      if (
        day.wagonCm === undefined ||
        !Number.isInteger(cm) ||
        action !== `day-push-${cm}` ||
        cm <= day.wagonCm ||
        cm > day.wagonCm + 40 ||
        cm > wagonDistanceCm
      )
        return 'Move the wagon forward.';
      if (day.wagonLatched && cm > wagonBrakeCm) return 'The brake is holding the wheel.';
      day.wagonCm = cm;
      if (cm < wagonDistanceCm) return;
    } else if (
      day.stage !== 'move' ||
      action !== 'day-clear' ||
      day.wagonCm !== undefined ||
      day.keptWages
    ) {
      return 'Finish the street emergency first.';
    }
    day.stage = 'passage';
    h.cart = 'cart-leave';
    day.resolved = y.tick;
    return report(
      y,
      day.wagonBrake === 'jam'
        ? 'Helena can pass. The brake will stop the army. Your house remains marked.'
        : 'Helena can pass. The army will follow. Your house remains marked.',
    );
  }
  if (
    action === 'day-plan-marcus' ||
    action === 'day-plan-family' ||
    action === 'day-plan-work' ||
    action === 'day-plan-leave'
  ) {
    if (day?.stage !== 'safe' || day.plan || day.bread || day.shipment || h.atWar || y.winner)
      return 'The street has changed.';
    if (action === 'day-plan-work' && !liviaOffer(y)) return 'No delivery available.';
    day.plan =
      action === 'day-plan-work'
        ? 'work'
        : action === 'day-plan-marcus'
          ? 'marcus'
          : action === 'day-plan-family'
            ? 'family'
            : 'leave';
    return;
  }
  if (action === 'day-supper') {
    if (day?.stage !== 'safe' || !h.done?.includes('protector') || h.atWar)
      return 'No workers at the kitchen.';
    if (day.workersFedAt !== undefined) return 'You already paid for their supper.';
    if (r.gold < 4) return 'You need 4 gold for two meals.';
    r.gold -= 4;
    day.workersFedAt = y.tick;
    r.word = Math.min(10, r.word + 1);
    return report(y, 'Helena served both workers. You paid 4 gold and earned their trust.');
  }
  if (action === 'day-news') {
    if (day?.stage !== 'lead' || day.toldHelenaAt !== undefined || h.atWar)
      return 'No news to share.';
    day.toldHelenaAt = y.tick;
    return report(
      y,
      day.leadSource === 'marcus'
        ? 'You told Helena what Marcus said. She’ll tell his family where to look.'
        : 'You passed on the guard’s report. Helena will warn his family to check the riverside prison.',
    );
  }
  if (
    action === 'day-reunite' ||
    action === 'day-redirect' ||
    action === 'day-rations-family' ||
    action === 'day-rations' ||
    action === 'day-family' ||
    action === 'day-list' ||
    action === 'day-release'
  ) {
    if (!day || h.atWar || y.winner || day.resolved === undefined)
      return 'The checkpoint is closed.';
    if (day.stage === 'lead' && day.toldHelenaAt === undefined)
      return 'Tell Helena where they took Marcus first.';
    if (day.stage !== 'lead' && day.stage !== 'passage' && day.stage !== 'safe')
      return 'Finish the street emergency first.';
    if (action === 'day-reunite') {
      if (day.reunion) return 'You already spoke with Marcus.';
      if (h.mission || h.cargo) return 'Finish the job first.';
      if (day.releasedAt === undefined || y.tick - day.releasedAt < returnSeconds)
        return 'Marcus hasn’t returned to the gate.';
      day.reunion = {
        at: y.tick,
        home: day.stage,
        fed: day.familyAt !== undefined || day.bread === 'share',
      };
      return report(y, 'Marcus · “' + marcusReply(day.reunion) + '”');
    }
    if (action === 'day-redirect') {
      if (!canRedirect(day, r.food)) return 'You need four unspent meals from Helena.';
      day.forFamily = !day.forFamily;
      return;
    }
    if (action === 'day-rations' || action === 'day-rations-family') {
      if (day.stage === 'safe') return 'Meet Helena at the kitchen.';
      if (day.stage === 'passage' && y.tick - day.resolved < 12)
        return 'Wait for Helena to cross the gate.';
      if (day.rationsAt !== undefined) return 'Helena already gave you her last bundle.';
      if (r.food > 496) return 'Make room for 4 food.';
      day.rationsAt = y.tick;
      if (action === 'day-rations-family') day.forFamily = true;
      r.food += 4;
      return report(y, 'Helena gave you her last 4 food. A family is waiting at the barrier.');
    }
    if (action === 'day-list') {
      if (day.listedAt !== undefined) return 'The guard already checked the list.';
      const road = convoy(day, y.tick);
      if (road.blocked) return 'Open the barrier so Marcus and the grain can get through.';
      if (!road.atPrison) return 'The prison cart is still on the road.';
      day.listedAt = y.tick;
      return report(
        y,
        'The guard found Marcus on the prison list. Lucan authorized his release for 4 food.',
      );
    }
    if (action === 'day-family') {
      if (day.familyAt !== undefined || day.bread === 'share') return 'You already fed the family.';
      if (day.stage === 'safe') {
        if (day.bread !== 'take' || day.servedAt === undefined)
          return 'Meet Helena at the kitchen.';
        if (y.tick - day.servedAt < kitchenFamilyWalkTicks) return 'The family is still walking.';
      }
      if (r.food < 4) return 'You need 4 food for the family.';
      r.food -= 4;
      day.familyAt = y.tick;
      return report(y, 'You gave the family 4 food. The parent and child can eat.');
    }
    if (day.releasedAt !== undefined) return 'Marcus is already free.';
    if (day.listedAt === undefined) return 'Ask the checkpoint guard to check the prison list.';
    if (r.food < 4) return 'You need 4 food to free Marcus.';
    r.food -= 4;
    day.releasedAt = y.tick;
    return report(y, 'The jailer took 4 food and released Marcus.');
  }
  if (action === 'day-share' || action === 'day-take') {
    if (day?.stage !== 'safe' || day.bread || h.atWar || y.winner) return 'The kitchen is closed.';
    const share = action === 'day-share';
    if (!share && r.food > 494) return 'Make room for 6 food.';
    day.bread = share ? 'share' : 'take';
    day.servedAt = y.tick;
    if (share) r.word = Math.min(10, r.word + 1);
    else r.food += 6;
    return report(
      y,
      share
        ? 'The bread is for the family. Your neighbors trust you more.'
        : 'Helena packed 6 food for your next trip.',
    );
  }
  if (action === 'day-crew' || action === 'day-baker') {
    const buyer = action === 'day-crew' ? 'crew' : 'baker';
    if (!day || !liviaOffer(y, buyer)) return 'Livia has no delivery available.';
    day.shipment = buyer;
    r.gold -= 2;
    h.porter = 'walking';
    h.restock = 'promised';
    return report(
      y,
      day.shipment === 'crew'
        ? 'Paid 2 gold to take fish to the dock crew.'
        : 'Paid 2 gold to take fish to the baker.',
    );
  }
  if (action.startsWith('day-')) return 'That moment has passed.';
  const aid = action.startsWith('aid-');
  const claim = action.startsWith('claim-');
  const workshop = aid || claim || action.startsWith('workshop-');
  if (workshop || action.startsWith('trade-')) {
    const sharing = action === 'trade-meal';
    const lunch = sharing || action === 'trade-sale';
    const baking = action === 'trade-bake';
    const id = baking ? 1 : lunch ? 5 : Number(action.slice(action.indexOf('-') + 1));
    const offer = workshop ? workshopOffer(id) : undefined;
    if (h.cargo || h.mission) return 'Finish the job first.';
    if (
      !y.openCampaign ||
      !h.localStart ||
      (workshop
        ? !offer ||
          action !== (aid ? 'aid-' : claim ? 'claim-' : 'workshop-') + id ||
          h.atWar ||
          y.winner
        : !validLot(y, id) || (!lunch && !baking && action !== 'trade-' + id))
    )
      return 'Unknown address.';
    if (
      !workshop &&
      h.day?.shipment &&
      h.porter === 'walking' &&
      id === (h.day.shipment === 'crew' ? 5 : 1)
    )
      return 'Wait for the fish delivery.';
    if (workshop && h.workshops?.includes(id)) return 'Trade complete in this town.';
    if (!workshop && h.traded?.includes(id)) return 'Already traded here.';
    if (baking) {
      if (!hasCatch(y)) return 'The baker needs the whole catch.';
      if (r.gold > 493) return 'Make room in your purse first.';
      r.food -= 6;
      r.gold += 7;
      h.baked = true;
      (h.traded ??= []).push(1, 5);
      return report(y, 'The baker made fish pies. The dock crew went without lunch.');
    }
    if (sharing) {
      if (r.food < 6) return 'Bring 6 food.';
      r.food -= 6;
      r.word = Math.min(10, r.word + 1);
      h.sharedMeal = true;
      h.lunchAt = y.tick;
      (h.traded ??= []).push(id);
      return report(
        y,
        h.done?.length
          ? 'The crew shared your food. Trust +1.'
          : 'The dock crew gave you a travel cloak. Trust +1.',
      );
    }
    // Historical trade-5 receipts replay at the original price.
    const { item, count, cost: price, name } = offer ?? business(id);
    if (aid) {
      if (count >= 0) return 'This shop does not need supplies.';
      if (h.aidFrom !== undefined) return 'Collect your food first.';
      if (!hasClaimSite(id, h.workshops)) return 'No other town has food left.';
    }
    if (claim) {
      if (item !== 'food' || count !== 4 || h.aidFrom === undefined) return 'No food is owed here.';
      if (!canClaim(id, h.aidFrom)) return 'Collect your food in another town.';
    }
    if (
      workshop &&
      !claim &&
      h.aidFrom !== undefined &&
      canClaim(id, h.aidFrom) &&
      !hasClaimSite(h.aidFrom, h.workshops, id)
    )
      return 'This is the last shop that can repay you. Claim the food instead.';
    const cost = aid || claim ? 0 : lunch ? -4 : price;
    const stock = (r[item] ?? 0) + count;
    if (r.gold < cost) return 'You need ' + cost + ' gold.';
    if (workshop && item === 'food' && count < 0 && hasCatch(y) && stock < 6)
      return 'Keep 6 food for the dock crew.';
    if (stock < 0) return 'Bring ' + -count + ' ' + item + '.';
    if (stock > 500 || r.gold - cost > 500) return 'Make room in your chest first.';
    r.gold -= cost;
    r[item] = stock;
    if (workshop) (h.workshops ??= []).push(id);
    else (h.traded ??= []).push(id);
    if (aid) {
      // One introduction earns trust. Additional favors still earn supplies.
      if (!h.aided?.length) r.word = Math.min(10, r.word + 1);
      (h.aided ??= []).push(id);
      h.aidFrom = id;
      return report(y, name + ' · Collect 4 food free at a granary or vineyard in another town.');
    }
    if (claim) {
      (h.claimed ??= []).push(id);
      delete h.aidFrom;
      return report(y, name + ' · You received 4 food for helping out.');
    }
    if (lunch) {
      h.lunchAt = y.tick;
      return report(y, 'The cook paid for six portions.');
    }
    return report(
      y,
      name + ' · ' + (count > 0 ? 'Bought ' : 'Sold ') + Math.abs(count) + ' ' + item + '.',
    );
  }
  if (action.startsWith('cart-')) {
    if (!dispute(y)) return 'The dispute is over.';
    switch (action) {
      case 'cart-check':
        if (h.checking) return 'Check the toll book.';
        h.checking = true;
        return report(y, 'The courier records every payment.');
      case 'cart-proof':
        if (!h.checking) return 'Ask the seller about the toll first.';
        r.word += 2;
        h.cart = action;
        return report(
          y,
          'The courier found her payment. The guards backed down. She’ll share the profits.',
        );
      case 'cart-pay':
        if (r.gold < 4) return 'You need 4 gold.';
        r.gold -= 4;
        r.word++;
        h.cart = action;
        return report(y, 'The guard took 4 gold. Livia kept her catch.');
      case 'cart-lift':
        if (r.food > 494) return 'Your food stores are full.';
        r.word = Math.max(0, r.word - 1);
        r.food += 6;
        h.cart = action;
        return report(y, 'Livia gave you 6 food. The guards saw you defy them. Trust −1.');
      case 'cart-steal':
        if (r.gold > 494) return 'Your purse is full.';
        r.word = Math.max(0, r.word - 2);
        r.gold += 6;
        h.cart = action;
        return report(y, 'You took her purse. Trust −2. She won’t share profits with you.');
      case 'cart-leave':
        h.cart = action;
        return report(y, 'You left the seller to settle the toll.');
      default:
        return 'Unknown action.';
    }
  }
  if (action === 'awning') {
    if (h.awning) return 'Already fitted.';
    if ((r.timber ?? 0) < 10) return 'You need 10 timber.';
    r.timber! -= 10;
    h.awning = true;
    return report(y, 'Canvas fitted over the front door.');
  }
  if (action.startsWith('store-') || action.startsWith('take-')) {
    const item = goods.find((g) => action === 'store-' + g || action === 'take-' + g);
    if (!item) return 'Unknown item.';
    const chest = h.chest ?? { gold: 0, food: 0, timber: 0, stone: 0 };
    const store = action.startsWith('store-');
    const carried = r[item] ?? 0;
    const amount = Math.min(5, store ? carried : chest[item], store ? Infinity : 500 - carried);
    if (amount <= 0) return 'No room or nothing to move.';
    h.chest = chest;
    chest[item] += store ? amount : -amount;
    r[item] = carried + (store ? -amount : amount);
    return;
  }
  const waiting = y.breakfast === 'waiting';
  if (action === 'repair') {
    if (!h.hinge) return 'The gate already shuts.';
    if (r.gold < 24) return 'Replacement iron costs 24 gold.';
    r.gold -= 24;
    const g = y.siege!.forts.player.gate;
    g.hp = Math.min(g.max, g.hp + h.hinge);
    h.hinge = 0;
    return report(y, 'New iron fitted. Ardea can shut its gate.');
  }
  if (action === 'settle') {
    if (!h.debt) return 'No unpaid claim.';
    const grain = h.debt === 'families' || h.debt === 'buyer';
    if (grain ? r.food < 12 : r.gold < 18) return grain ? 'Bring 12 food.' : 'Bring 18 gold.';
    if (grain) r.food -= 12;
    else r.gold -= 18;
    r.word = Math.min(10, r.word + 1);
    report(y, 'Repaid ' + (grain ? '12 food' : '18 gold') + '. Trust increased by one.');
    h.debt = '';
    return;
  }
  if (!waiting) {
    if (action !== 'first' && action !== 'second') return 'The guards have eaten.';
    const group = action === 'first' ? 0 : 1;
    if (h.fed[group]) return 'This squad already follows you.';
    if (r.gold < 6) return 'Hiring three guards costs 6 gold.';
    r.gold -= 6;
    h.fed[group] = true;
    return report(y, 'Squad ' + (group + 1) + ' now follows you.');
  }
  if (action === 'writ') {
    if (h.writ) return 'You have the signed claim.';
    h.writ = true;
    return report(y, 'Show this record to the guards to hire on credit.');
  }
  if (action === 'hold') {
    if (h.holdIron) return 'The guards have already agreed to wait.';
    h.holdIron = true;
    return report(y, 'The guards will leave the gate intact. They’ll stay here until they eat.');
  }
  if (action === 'first' || action === 'second') {
    const group = action === 'first' ? 0 : 1;
    if (h.fed[group]) return 'That squad has eaten.';
    if (r.gold < 6) return 'Hiring three guards costs 6 gold.';
    r.gold -= 6;
    h.fed[group] = true;
    if (!h.fed.every(Boolean))
      return report(
        y,
        h.localStart
          ? 'Three guards joined you. Open G › More › Command to give orders.'
          : 'Squad ' + (group + 1) + ' can march. The other three stay at Ardea.',
      );
    y.breakfast = 'pay';
  } else if (action === 'seize') {
    h.debt = 'dealer';
    h.witness = true;
    r.word = Math.max(0, r.word - 2);
    y.breakfast = 'seize';
  } else if (action === 'pledge') {
    if (!h.writ) return 'Find the signed claim at the pay office.';
    h.writ = false;
    h.debt = 'wages';
    y.breakfast = 'pledge';
  } else if (action === 'buyer') {
    if (y.villages?.find((v) => v.id === 'fenacre')?.owner === 'enemy')
      return 'Pharah holds the mill.';
    h.debt = 'buyer';
    y.breakfast = 'buyer';
    r.word = Math.max(0, r.word - 1);
  } else return 'Unknown household order.';
  h.fed.fill(true);
  r.food += 6;
  report(
    y,
    h.witness
      ? 'Guards fed. The dealer’s escort saw you seize the fish.'
      : h.localStart
        ? 'All six guards now take your orders.'
        : 'Guards fed. Both squads can march.',
  );
}
