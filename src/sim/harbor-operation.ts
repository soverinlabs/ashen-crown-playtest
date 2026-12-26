import { refuge } from './courier';
import type { Point } from './payroll';
import {
  canDefend,
  coversSignal,
  harborForces,
  helenaNetwork,
  pilotSecured,
  type Signal,
} from './south-hollow';

export const harborSites = {
  quay: { x: -6, z: -86 },
  signal: { x: -10, z: -92 },
  lane: { x: -12, z: -81 },
  road: { x: -15, z: -84 },
  barracks: { x: -15, z: -90 },
} satisfies Record<string, Point>;
type Site = keyof typeof harborSites;
type Squad = Point & { target: Site; strength: number; moving: boolean };
type Order = { key: 'KeyE' | 'KeyF' | 'KeyG'; label: string; detail: string; target: Point };
type Post = 'quay' | 'signal';
export const millHands = { x: -5.4, z: -90.15 };
export const inspectorPost = { x: -10.95, z: -87.9 };
export const marcusPost = { x: -5.83, z: -86 };
export const pilotPost = { x: -5.2, z: -81.25 };
export type Harbor = {
  phase: 'deploy' | 'counter' | 'settle' | 'done';
  ally: Squad;
  enemy: Squad;
  dockhands?: Squad;
  fedMill?: boolean;
  insider?: Squad;
  marcus?: Squad;
  brothersTogether?: boolean;
  city: 'Watch' | 'Merchants' | 'Army' | null;
  personal: string | null;
  message: string;
  boarded: boolean;
  sail: boolean;
  flee: boolean;
  wasCaptive: boolean;
  gold: number;
  rook: boolean;
  proof: boolean;
  escortOrder: Signal['escortOrder'];
  register: boolean;
  families: boolean;
  captive: boolean;
  cargo: 'army' | 'merchant' | 'watch';
  claim: Post;
  secured: Post | null;
  order: Order['key'] | null;
  exemption: boolean;
  sailedAlone: boolean;
  rescued: boolean;
  neighbors: boolean;
  hiddenPassage: boolean;
  familyDeal: boolean;
  sabinaBerth?: boolean;
  helenaPilot?: true;
  tradeRights?: boolean;
  walk?: number;
  pilot?: Squad & { stage: 'meet' | 'escort' | 'safe' | 'blocked' | 'recalled' };
};

function squad(target: Site, strength: number): Squad {
  return { ...harborSites[target], target, strength, moving: false };
}

export function newHarbor(s: Signal, rook = false): Harbor {
  if (!s.outcome || !s.route.result)
    throw new Error('Resolve South Hollow before taking the port.');
  const { result: cargo, entry, start, gold } = s.route;
  const proof = s.outcome === 'proof' || s.outcome === 'both';
  const families = s.outcome === 'families' || s.outcome === 'both';
  const reported = s.courier?.stage === 'reported' || s.courier?.diversion === 'exposed';
  const diverted = s.courier?.diversion === 'stopped' && s.courier.rider === refuge;
  const { crew, army } = harborForces(cargo, proof, reported);
  const exposed =
    !entry &&
    start === 'verified' &&
    s.alarm &&
    s.outcome === 'both' &&
    s.register?.phase !== 'posted';
  const captive = !!exposed || (!!entry && !(entry === 'trade' && start === 'passage'));
  return {
    phase: 'deploy',
    ally: squad('road', crew),
    enemy: reported
      ? { ...squad('signal', army), x: harborSites.signal.x - 1.2 }
      : diverted
        ? { ...squad('quay', army), x: harborSites.quay.x - 1.8 }
        : squad('barracks', army),
    ...(s.route.brothersSeparated &&
      s.route.evidence?.decision === 'reveal' &&
      s.alarm === false &&
      s.outcome === 'both' &&
      !captive && { brothersTogether: true }),
    ...(s.route.brothersSeparated &&
      s.route.evidence?.decision === 'conceal' &&
      !captive && { marcus: { ...squad('quay', 1), ...marcusPost } }),
    dockhands: cargo === 'merchant' && families ? { ...squad('quay', 2), ...millHands } : undefined,
    ...(entry === 'mill' &&
      cargo === 'merchant' &&
      families &&
      s.route.inspection !== 'seized' && { fedMill: true }),
    insider:
      s.route.inspectorLead === 'turned' ? { ...squad('signal', 1), ...inspectorPost } : undefined,
    city: null,
    personal: null,
    message: reported
      ? 'The scout warned four soldiers at the signal. The quay is open.'
      : diverted
        ? 'The false order drew the patrol to the quay. Take the signal.'
        : s.route.shipment?.berth && helenaNetwork(s.route) && s.courier?.stage === 'cutOff'
          ? 'You stopped the scout. Draw the patrol to the quay to trade port rights for armed help.'
          : 'The army wants the only berth. Draw its patrol, then change your order.',
    boarded: false,
    gold,
    rook: rook && s.route.order !== 'rook',
    proof,
    escortOrder: s.escortOrder,
    register: s.outcome === 'proof',
    families,
    captive,
    wasCaptive: captive,
    sail: false,
    flee: false,
    cargo,
    claim: 'quay',
    secured: null,
    order: null,
    exemption: s.outcome === 'exemption',
    sailedAlone: false,
    rescued: false,
    neighbors: entry === 'barricade' && families,
    ...(s.route.shipment?.berth && { sabinaBerth: true }),
    ...(families && pilotSecured(s) && { helenaPilot: true }),
    familyDeal:
      !s.route.shipment?.berth &&
      cargo === 'merchant' &&
      families &&
      !canDefend(
        crew,
        army - Number(entry === 'barricade'),
        rook && s.route.order !== 'rook',
        gold,
      ),
    hiddenPassage: !!captive && s.alarm !== null && s.outcome === 'families',
  };
}

// Older saves may contain both offers. Only the original berth applies.
function pilotBargain(h: Harbor) {
  return h.familyDeal && !h.sabinaBerth;
}

// The reserve is spent at contact only. A feint can never consume it.
function reserve(h: Harbor) {
  if (pilotBargain(h))
    return { label: 'Trade the prison route for family passage', cost: 0, bonus: 0 };
  if (h.ally.strength >= h.enemy.strength) return { label: 'Send the crew', cost: 0, bonus: 0 };
  if (h.enemy.strength - h.ally.strength > 2 || (!h.rook && h.gold < 8))
    return { label: 'Sell the route · earn 8 gold', cost: -8, bonus: 0 };
  if (h.rook) return { label: 'Call Rook', cost: 0, bonus: 2 };
  return { label: 'Hire hands · 8 gold', cost: 8, bonus: 2 };
}

function government(h: Harbor) {
  if (!h.secured) return 'Army';
  if (h.tradeRights) return 'Merchants';
  if (h.secured === 'signal' && h.cargo === 'merchant') return 'Merchants';
  if (h.proof || h.cargo === 'watch') return 'Watch';
  return 'Merchants';
}

export function canHoldPost(h: Harbor, post: Post) {
  const blocked = post === 'signal' && (h.neighbors || h.proof);
  return canDefend(h.ally.strength, h.enemy.strength - Number(blocked), h.rook, h.gold);
}
function familySeats(h: Harbor) {
  if (h.tradeRights)
    return h.sabinaBerth
      ? ' The armed landing cost the families their seats.'
      : ' The guards turn the families back.';
  return h.sabinaBerth ? ' Sabina can board families.' : ' Families stay ashore.';
}

// A family berth or a posted register gets an audience with the pilot.
// He only risks his armed landing once the patrol has left the courtyard.
export function landingOffer(h: Harbor) {
  return !!(h.sabinaBerth || h.proof) && !watchRelief(h, 'signal');
}
export function canLand(h: Harbor) {
  return (
    !h.pilot && h.phase === 'deploy' && landingOffer(h) && h.enemy.target === 'quay' && committed(h)
  );
}
export function pilotOffer(h: Harbor) {
  return h.families && (!!h.helenaPilot || (!h.familyDeal && !h.sabinaBerth && h.cargo === 'army'));
}
function privateBerth(h: Harbor) {
  return !!h.helenaPilot && h.pilot?.stage === 'safe';
}
function canEscort(h: Harbor) {
  return (
    h.phase === 'deploy' &&
    !h.pilot &&
    pilotOffer(h) &&
    h.enemy.target === 'signal' &&
    (!!h.helenaPilot || committed(h))
  );
}
export function onApron(h: Harbor) {
  return h.pilot?.stage === 'meet' || h.pilot?.stage === 'escort';
}

export function watchRelief(h: Harbor, post = h.secured) {
  return (
    h.cargo === 'watch' && post === 'signal' && coversSignal(h.escortOrder, h.proof, h.families)
  );
}

// A dispatched escort covers the signal. Only a waiting family convoy
// still gives the crew a competing use for the berth.
export function escortRescue(h: Harbor) {
  return (
    h.phase === 'counter' && (privateBerth(h) || !!h.tradeRights || (watchRelief(h) && !h.families))
  );
}

function canHire(h: Harbor) {
  return (
    !h.tradeRights && h.phase === 'counter' && h.secured === 'signal' && h.dockhands && h.gold >= 8
  );
}
function canReachInspector(h: Harbor) {
  return (
    h.insider &&
    (h.ally.strength >= h.enemy.strength || h.enemy.target === 'signal' || !committed(h))
  );
}
function canSignalInspector(h: Harbor) {
  return h.phase === 'counter' && h.secured === 'quay' && !!h.insider;
}
export function canSendMillCrew(h: Harbor) {
  return !!(
    h.fedMill &&
    h.dockhands &&
    !h.tradeRights &&
    !h.insider &&
    h.phase === 'counter' &&
    h.secured === 'quay'
  );
}
export function canLeadRescue(h: Harbor) {
  return (
    !h.tradeRights &&
    !!h.marcus &&
    h.phase === 'counter' &&
    !h.captive &&
    !!h.secured &&
    !watchRelief(h) &&
    !canHire(h) &&
    !canSignalInspector(h)
  );
}
export function holdingSignal(h: Harbor) {
  return h.dockhands?.target === 'signal' && !h.dockhands.moving && h.city !== 'Army';
}

export function harborActions(h: Harbor): Order[] {
  const { quay, signal, lane } = harborSites;
  if (h.phase === 'done') return [];
  if (h.phase === 'deploy') {
    if (onApron(h)) {
      const detail = 'The pilot turns back. No second attempt.';
      return [
        { key: 'KeyE', label: 'Abandon escort for the quay', detail, target: quay },
        { key: 'KeyF', label: 'Abandon escort for the signal', detail, target: signal },
      ];
    }
    const divert = h.proof && !h.neighbors && h.ally.strength < h.enemy.strength;
    const orders: Order[] = [
      {
        key: 'KeyE',
        label: 'Defend the quay',
        detail:
          h.fedMill && !h.insider
            ? 'Hold the quay. Send the ferry crew to the jailer instead of boarding families.'
            : !h.pilot && landingOffer(h)
              ? 'Draw the patrol here to open a landing. G trades port rights for armed help.'
              : canReachInspector(h)
                ? 'Take the quay while the patrol guards the signal. Then call the inspector.'
                : !canHoldPost(h, 'quay')
                  ? canHoldPost(h, 'signal')
                    ? 'Draw the patrol here, then switch. Holding the quay needs 8 gold.'
                    : 'Draw the patrol away from the prisoners. You cannot keep the quay.'
                  : h.hiddenPassage
                    ? 'Hold the quay. The families can smuggle Marcus aboard.'
                    : h.families
                      ? 'Secure a berth for the families.'
                      : 'Hold the pier for the prison column.',
        target: quay,
      },
      {
        key: 'KeyF',
        label: 'Take the signal',
        detail:
          h.helenaPilot && !h.pilot
            ? 'Draw the patrol here. Switch to G to escort Mum’s pilot and free the crew for a rescue.'
            : pilotOffer(h) && !h.pilot
              ? divert
                ? 'Draw patrol to the quay first for a free signal defense. Or F first, then G to escort the pilot.'
                : 'Draw the patrol here. Switch early to G for free family seats.'
              : canReachInspector(h)
                ? 'Draw the army here. Then take the quay so the inspector can free the prisoners.'
                : divert
                  ? 'Draw the patrol to the quay first. Show proof at the signal to hold it for free.'
                  : !canHoldPost(h, 'signal')
                    ? pilotBargain(h)
                      ? 'Rescue prisoners or trade their route for family seats.'
                      : 'You cannot hold the port. Rescue prisoners or sell their route.'
                    : h.hiddenPassage && h.neighbors
                      ? 'Neighbors block reinforcements. Marcus stays captive if you sail.'
                      : h.hiddenPassage
                        ? 'Marcus stays captive if you take the signal and sail.'
                        : h.neighbors
                          ? h.cargo === 'watch' && h.proof
                            ? 'Neighbors block the army. The Watch can hold during a rescue.'
                            : 'Signal your neighbors to block army reinforcements.'
                          : h.dockhands && h.gold >= 8
                            ? 'Take the signal. Hire two dockhands for 8 gold to guard it during a rescue.'
                            : h.cargo === 'merchant'
                              ? 'Call the merchant pilot you supplied.'
                              : watchRelief(h, 'signal')
                                ? 'Signal the Watch. Free prisoners without losing the port.'
                                : h.escortOrder === 'gate'
                                  ? 'The Watch guards South Hollow. Rescuing prisoners costs you the port.'
                                  : 'Draw the patrol away from the quay.',
        target: signal,
      },
    ];
    if (!h.order && committed(h)) {
      const signalGuarded = h.enemy.target === 'signal';
      const guarded = orders[signalGuarded ? 1 : 0];
      guarded.detail =
        h.ally.strength < h.enemy.strength
          ? 'The garrison outnumbers you. A direct attack gives up the post.'
          : 'Fight the garrison here and prepare for the prison column.';
      if (signalGuarded && !canReachInspector(h))
        orders[0].detail = 'Get past the garrison. Face the prison column on the quay.';
      if (!signalGuarded) orders[1].detail = 'Take the open signal without giving up trade rights.';
    }
    if (canEscort(h))
      orders.push({
        key: 'KeyG',
        label: h.helenaPilot ? 'Escort Mum’s pilot' : 'Escort the pilot',
        detail: h.helenaPilot
          ? 'Beat the patrol to the ramp. He boards the families while you free prisoners. Lose the port.'
          : 'Beat the patrol to the ramp. Families sail free. Give up the port and prisoners.',
        target: pilotPost,
      });
    if (canLand(h))
      orders.push({
        key: 'KeyG',
        label: 'Trade port rights for two guards',
        detail: h.families
          ? h.sabinaBerth
            ? 'Reach the signal. Merchants take the port. Troops replace the families on the boat.'
            : 'Reach the signal. Merchants take the port and turn the families back.'
          : 'Reach the signal. Merchants take the port and hold it while you free the prisoners.',
        target: millHands,
      });
    return orders;
  }
  if (h.phase === 'counter') {
    const intercept: Order = {
      key: 'KeyE',
      label: h.captive ? 'Intercept Marcus’s guards' : 'Stop the prison column',
      detail: privateBerth(h)
        ? 'Mum’s pilot holds the boat for the families. Send the crew to the prison lane.'
        : h.tradeRights
          ? 'Two merchant guards hold the signal. Send your crew down the prison lane.'
          : watchRelief(h)
            ? h.families
              ? 'Watch guards hold the port. Free prisoners.' + familySeats(h)
              : 'Your escort holds the signal. Send three guards down the lane.'
            : h.secured
              ? 'Free the prisoners. Leave the berth undefended.'
              : 'Free the prisoners. Concede the port.',
      target: lane,
    };
    if (escortRescue(h)) return h.order ? [] : [intercept];
    if (watchRelief(h) && h.families)
      return [
        intercept,
        {
          key: 'KeyF',
          label: 'Keep the berth for the families',
          detail: h.captive
            ? 'The Watch holds the port. Marcus and the other prisoners stay captive.'
            : 'The Watch holds the port. The army takes the prisoners.',
          target: signal,
        },
      ];
    const post = h.claim;
    const help = reserve(h);
    const wins = h.ally.strength + help.bonus >= h.enemy.strength;
    const orders: Order[] = [
      intercept,
      {
        key: 'KeyF',
        label: wins ? help.label + ' to the ' + post : help.label,
        detail: wins
          ? h.hiddenPassage && post === 'quay'
            ? 'Hide Marcus among the families. The other prisoners stay.'
            : h.register && h.captive
              ? 'Hold the port. Strike Marcus off the list. The rest stay captive.'
              : h.captive
                ? 'Hold the port. Marcus stays captive.'
                : 'Hold the port. The prisoners go with the army.'
          : pilotBargain(h)
            ? h.cargo === 'merchant'
              ? 'Families can board. The army keeps the prisoners and port.'
              : 'Give up the prisoners and port. Family seats cost 8 gold at boarding.'
            : h.sabinaBerth && h.families
              ? 'The army takes the prisoners and port. Sabina still boards families for free.'
              : h.cargo === 'merchant'
                ? 'The army keeps the prisoners. Your seal still buys passage.'
                : 'The army takes the prisoners. You can pay the pilot.',
        target: harborSites[post],
      },
    ];
    if (canLeadRescue(h))
      orders.push({
        key: 'KeyG',
        label: 'Send Marcus to free the prisoners',
        detail:
          'Marcus stays ashore with them. A larger army can overrun your crew before he gets there.',
        target: h.marcus!,
      });
    else if (canSignalInspector(h))
      orders.push({
        key: 'KeyG',
        label: 'Signal the inspector',
        detail:
          'He turns the jailer. Hold the quay. If the larger army beats him there, lose the port.',
        target: inspectorPost,
      });
    else if (canSendMillCrew(h))
      orders.push({
        key: 'KeyG',
        label: 'Send the ferry crew to free Marcus',
        detail:
          (h.ally.strength < h.enemy.strength
            ? 'The army can retake the quay.'
            : 'Your squad holds the quay.') + familySeats(h),
        target: millHands,
      });
    else if (canHire(h))
      orders.push({
        key: 'KeyG',
        label: 'Hire dockhands · 8 gold',
        detail: 'Two hold the signal. Your squad frees the prisoners.' + familySeats(h),
        target: millHands,
      });
    return orders;
  }
  const passage: Order[] = canBoardWithSabina(h)
    ? [
        {
          key: 'KeyG',
          label: 'Call Sabina · board the families',
          detail: h.secured
            ? 'Give the merchants control of the port. Free companions sail with the families.'
            : 'The army keeps the port. Sabina takes the families and free companions for no gold.',
          target: quay,
        },
      ]
    : [];
  if (!h.secured) {
    const escape = exitRoute(h);
    const familyFare = pilotBargain(h) && !h.rescued;
    const exits: Order[] = [
      {
        key: 'KeyE',
        label: familyFare
          ? escape.cost
            ? 'Board the families · 8 gold'
            : 'Board the families'
          : escape.label,
        detail: privateBerth(h)
          ? 'Mum’s pilot takes the families. The prisoners go free. The army keeps the port.'
          : h.pilot?.stage === 'safe'
            ? 'Use the pilot’s passage. The army takes the port and keeps the prisoners.'
            : familyFare
              ? escape.cost
                ? 'Pay the pilot 8 gold for the family seats. Prisoners stay.'
                : 'Use the seats you traded for. Leave the prisoners behind.'
              : escape.sail
                ? 'Take the pilot boat with free companions. Families stay.'
                : 'The army blocks the ships. Escape inland on foot.',
        target: quay,
      },
      {
        key: 'KeyF',
        label: 'Join the occupation',
        detail: h.captive
          ? 'Serve the army to free Marcus. Nobody sails.'
          : 'Keep your household safe by serving the army.',
        target: signal,
      },
    ];
    if (h.exemption)
      exits.push({
        key: 'KeyG',
        label: 'Sail alone on 417',
        detail: 'Keep your gold. Marcus stays in Vera. Tomas serves in your place.',
        target: quay,
      });
    return exits.concat(passage);
  }
  const city = government(h);
  return [
    {
      key: 'KeyE',
      label: h.families && !h.rescued ? 'Board the families' : 'Launch the pilot boat',
      detail:
        (h.secured === 'signal' ? 'Your pilot' : 'Your crew') +
        ' sails. The ' +
        city +
        ' take the port.',
      target: quay,
    },
    {
      key: 'KeyF',
      label: h.captive ? 'Trade the berth for Marcus' : 'Trade the port for amnesty',
      detail: 'Accept army control. No passengers sail.',
      target: signal,
    },
    ...passage,
  ];
}

function canBoardWithSabina(h: Harbor) {
  return (
    !privateBerth(h) &&
    !h.tradeRights &&
    h.sabinaBerth &&
    h.families &&
    !h.exemption &&
    (h.rescued || !h.secured)
  );
}

function exitRoute(h: Harbor) {
  if (h.pilot?.stage === 'safe') return { sail: true, cost: 0, label: 'Board the families' };
  if (h.secured) return { sail: true, cost: 0, label: 'The crew opens the berth' };
  if (h.cargo === 'merchant') return { sail: true, cost: 0, label: 'Use the river seal' };
  if (h.gold >= 8) return { sail: true, cost: 8, label: 'Bribe the pilot · 8 gold' };
  return { sail: false, cost: 0, label: 'Flee up the lane' };
}

function march(unit: Squad, dt: number, flank: number, depth = 0) {
  const goal = harborSites[unit.target];
  const dx = goal.x + flank - unit.x,
    dz = goal.z + depth - unit.z;
  const d = Math.hypot(dx, dz);
  const step = Math.min(1, (dt * 2.65) / (d || 1));
  unit.x += step * dx;
  unit.z += step * dz;
  unit.moving = d > 0 && step < 1;
  return Math.max(0, dt - d / 2.65);
}

// Round the cargo stacks behind the patrol before turning up the prison lane.
// Use both legs of the same path on recall. Only the last leg counts as contact.
function ferryMarch(hands: Squad, dt: number) {
  const out = hands.target === 'lane';
  const site = harborSites[hands.target];
  const turnX = -10.95,
    turnZ = millHands.z;
  if (out ? hands.x > turnX : hands.z > turnZ) {
    dt = march(hands, dt, turnX - site.x, turnZ - site.z);
    if (hands.moving) return 0;
  }
  return out
    ? march(hands, dt, turnX - site.x)
    : march(hands, dt, millHands.x - site.x, millHands.z - site.z);
}

function settle(h: Harbor, leave: boolean, alone = false, sabina = false) {
  h.sailedAlone = alone;
  h.phase = 'done';
  const route = exitRoute(h);
  h.city = sabina && h.secured ? 'Merchants' : leave ? government(h) : 'Army';
  h.sail = leave && (alone || sabina || route.sail);
  h.flee = leave && !h.sail;
  h.boarded =
    sabina ||
    (h.sail &&
      (!!h.secured || pilotBargain(h) || h.pilot?.stage === 'safe') &&
      h.families &&
      (!h.rescued || privateBerth(h)));
  if (leave) h.gold -= alone || sabina ? 0 : route.cost;
  else h.captive = false;
  const families = h.boarded
    ? 'Families aboard.'
    : h.families
      ? 'Families stayed ashore.'
      : 'Families still in South Hollow.';
  const marcus = h.brothersTogether
    ? h.boarded
      ? 'Marcus and Tomas sail together.'
      : 'Marcus and Tomas stay with the families.'
    : h.captive
      ? 'Marcus remains a prisoner.'
      : h.marcus?.target === 'lane' && h.rescued
        ? 'Marcus leads the prisoners inland.'
        : alone
          ? 'Marcus stays in Vera.'
          : h.sail
            ? 'Marcus sails with you.'
            : leave
              ? 'Marcus flees with you.'
              : 'Marcus is free.';
  h.personal = families + ' ' + marcus;
  if (h.pilot?.stage === 'safe' && leave) {
    h.message = privateBerth(h)
      ? 'Mum’s pilot took the families. Your crew freed the prisoners. The army kept the port.'
      : 'The pilot got the families out. The army kept the port and prisoners.';
    return;
  }
  if (h.tradeRights) {
    h.message = leave
      ? 'The merchants own the landing and collect every toll.'
      : 'You broke the trade charter. The army seized the landing.';
    return;
  }
  if (sabina) {
    h.message = h.secured
      ? 'Sabina took the port in exchange for family passage.'
      : 'Sabina got the families out under occupation.';
    return;
  }
  h.message = alone
    ? 'You sailed alone on 417.'
    : leave
      ? h.secured
        ? 'You held the ' + h.secured + '.'
        : h.sail
          ? route.cost
            ? 'You paid the pilot 8 gold.'
            : 'Your river seal bought passage.'
          : 'You escaped inland.'
      : h.secured
        ? 'The army grants your household amnesty.'
        : 'You now serve the occupation.';
}

// Scouts follow changes until they have marched out of the barracks courtyard.
function committed(h: Harbor) {
  const start = harborSites.barracks;
  return Math.hypot(h.enemy.x - start.x, h.enemy.z - start.z) >= 1.6;
}
// The pilot and crew must meet before either can escort the other.
// Return the unused fraction of each leg so a slow frame cannot flip a race.
function crossApron(h: Harbor, dt: number) {
  const pilot = h.pilot!;
  const guardTime = Math.hypot(h.enemy.x + 7.2, h.enemy.z + 84.25) / 2.65;
  const d = Math.min(dt, guardTime);
  let left = d;
  if (pilot.stage === 'meet') {
    left = Math.min(march(pilot, d, -2.38, 2.45), march(h.ally, d, -2.38, 1.25));
    if (!pilot.moving && !h.ally.moving) pilot.stage = 'escort';
  }
  if (pilot.stage === 'escort') {
    left = Math.min(march(pilot, left, 0.55, 2), march(h.ally, left, -0.5, 1.5));
  }
  march(h.enemy, d - left, -1.2, 1.75);
  if (pilot.stage === 'escort' && !pilot.moving && !h.ally.moving && guardTime > d - left + 1e-9) {
    pilot.stage = 'safe';
    h.order = null;
    h.phase = h.helenaPilot ? 'counter' : 'settle';
    h.enemy.moving = false;
    h.message = h.helenaPilot
      ? 'The courier’s orders got through. Mum’s pilot holds the boat. Your crew can turn back.'
      : 'Pilot through. Families can board for free. The prisoners stay in army hands.';
  } else if (guardTime <= dt) {
    pilot.stage = 'blocked';
    h.ally.moving = pilot.moving = h.enemy.moving = false;
    h.order = null;
    h.phase = 'counter';
    h.claim = 'signal';
    h.message = 'Patrol cut off the pilot. Turn on the prison column or contest the signal.';
  } else
    h.message =
      pilot.stage === 'meet'
        ? 'Meet the pilot. The patrol has spotted him. E or F abandons the escort.'
        : 'Cover him to the ramp. E or F abandons the escort.';
}
export function stepHarbor(h: Harbor, dt: number, key?: string) {
  if (!Number.isFinite(dt) || dt < 0 || h.phase === 'done') return;
  if (key === 'KeyG' && canEscort(h)) {
    h.ally.target = h.enemy.target = 'quay';
    h.pilot = { ...squad('quay', 1), ...pilotPost, stage: 'meet' };
    h.order = 'KeyG';
  }
  if (onApron(h)) {
    if (key !== 'KeyE' && key !== 'KeyF') return crossApron(h, dt);
    h.pilot!.stage = 'recalled';
  }
  if (h.pilot && h.pilot.stage !== 'safe')
    march(h.pilot, dt, pilotPost.x - harborSites.quay.x, pilotPost.z - harborSites.quay.z);
  if (key === 'KeyG' && h.phase === 'settle' && !h.secured && h.exemption)
    return settle(h, true, true);
  if (key === 'KeyG' && h.phase === 'settle' && canBoardWithSabina(h))
    return settle(h, true, false, true);
  const insider = canSignalInspector(h) ? h.insider : undefined;
  const marcus = canLeadRescue(h) ? h.marcus : undefined;
  const ferry = canSendMillCrew(h) ? h.dockhands : undefined;
  const rescuer = insider ?? marcus ?? ferry;
  if (
    key === 'KeyE' ||
    (key === 'KeyF' && !escortRescue(h)) ||
    (key === 'KeyG' && (canLand(h) || canHire(h) || rescuer))
  ) {
    if (h.phase === 'settle') return settle(h, key === 'KeyE');
    if (h.phase === 'deploy') {
      h.ally.target = key === 'KeyE' ? 'quay' : 'signal';
      if (!committed(h)) h.enemy.target = h.ally.target;
    } else {
      const intercept = key === 'KeyG' && rescuer;
      h.ally.target = key === 'KeyF' || intercept ? h.claim : 'lane';
      if (insider) insider.target = intercept ? 'lane' : 'signal';
      if (marcus) marcus.target = intercept ? 'lane' : 'quay';
      if (ferry) ferry.target = intercept ? 'lane' : 'quay';
      else if (h.dockhands && !h.tradeRights)
        h.dockhands.target = key === 'KeyG' && !rescuer ? 'signal' : 'quay';
      if (intercept) h.enemy.target = h.claim;
      // Helena's pilot draws the patrol onto the ramp. The crew gets a clear
      // run at the jailer instead of having to cross the retreating patrol.
      else if (!privateBerth(h) && (!h.order || key === 'KeyG')) h.enemy.target = 'lane';
      h.message = intercept
        ? ferry
          ? h.sabinaBerth
            ? 'The ferry crew rushes the jailer. Sabina still holds seats for your families.'
            : 'The ferry crew rushes the jailer. Recall them before contact to keep family seats.'
          : marcus
            ? 'Marcus runs to the prison column. Defend the ' + h.claim + '.'
            : 'The inspector runs to the jailer. Hold the quay until the column breaks.'
        : key === 'KeyG'
          ? 'Dockhands move to the signal. Change orders before interception to keep your gold.'
          : key === 'KeyE'
            ? privateBerth(h)
              ? 'Your crew cuts off the prison column. Mum’s pilot waits for the families.'
              : h.tradeRights
                ? 'The merchants guard the landing. Your crew cuts off the prisoners.'
                : escortRescue(h)
                  ? 'Two Watch guards hold the signal. Three move to intercept.'
                  : 'Your crew moves to cut off the prison column.'
            : pilotBargain(h)
              ? 'Your crew trades the prison route for family seats.'
              : reserve(h).cost < 0
                ? 'Your crew goes to sell the prisoner route.'
                : 'Your crew moves to defend the ' + h.claim + '.';
    }
    h.order = key;
  }
  if (h.dockhands && !ferry && h.dockhands.target !== 'lane') {
    const hands = h.dockhands;
    if (h.tradeRights) march(hands, dt, 3.54, 0.2);
    else if (hands.target === 'signal') march(hands, dt, 1.2, 0.7);
    else if (h.fedMill && h.claim === 'quay') ferryMarch(hands, dt);
    else march(hands, dt, millHands.x - harborSites.quay.x, millHands.z - harborSites.quay.z);
  }
  // The inspector must reach the jailer near the end of the prison lane.
  // Calling him back moves him to his post without rewinding the army.
  const contact = ferry
    ? ferryMarch(ferry, dt)
    : rescuer?.target === 'lane'
      ? march(rescuer, dt, marcus ? 0.72 : 1.05)
      : marcus
        ? march(marcus, dt, marcusPost.x - harborSites.quay.x, 0)
        : insider
          ? march(
              insider,
              dt,
              inspectorPost.x - harborSites.signal.x,
              inspectorPost.z - harborSites.signal.z,
            )
          : 0;
  if (!h.order) return;
  // Stop both forces at the moment the jailer releases the prisoners.
  const elapsed = rescuer && h.order === 'KeyG' ? dt - contact : dt;
  march(h.ally, elapsed, 1.2);
  const left = march(h.enemy, elapsed, -1.2, privateBerth(h) ? 1.75 : 0);
  if (rescuer && h.order === 'KeyG') {
    // Compare actual arrival times even if a long frame crosses both contacts.
    if (rescuer.moving) return;
    if (h.ally.moving || (h.ally.strength < h.enemy.strength && !h.enemy.moving && left > 1e-9)) {
      h.secured = null;
      h.message = ferry
        ? 'The army retook the quay. The ferry crew freed the prisoners.' + familySeats(h)
        : marcus
          ? 'The army took the port. Marcus leads the prisoners inland.'
          : 'The army reached the quay first. The inspector still frees the prisoners.';
    }
    if (ferry) h.familyDeal = false;
    h.rescued = true;
    h.captive = false;
    h.enemy.moving = false;
    h.order = null;
    h.phase = 'settle';
    if (h.secured)
      h.message =
        (ferry
          ? 'The ferry crew freed the prisoners. Your squad holds the quay.'
          : marcus
            ? 'Marcus leads the prisoners inland. Your crew holds the ' + h.claim + '.'
            : 'The jailer obeys. Prisoners freed. Your crew holds the quay.') +
        (h.families ? familySeats(h) : '');
    return;
  }
  // The hired guards already cover the signal. Resolve at the prison
  // column before another order can take back the agreed wages.
  if (h.enemy.target === 'lane' && !h.enemy.moving && h.order !== 'KeyG') {
    h.enemy.target = h.claim;
    march(h.enemy, left, -1.2);
  }
  if (
    h.ally.moving ||
    h.enemy.moving ||
    marcus?.moving ||
    (h.phase === 'counter' && (h.order === 'KeyG' || h.tradeRights) && !holdingSignal(h))
  ) {
    if (h.phase === 'deploy') {
      if (h.order === 'KeyG')
        h.message = 'Reach the signal to grant trade rights. E or F calls off the landing.';
      else if (canLand(h) && h.order === 'KeyE')
        h.message = 'Switch to the signal. G calls armed merchants. F keeps the charter.';
      else if (canEscort(h))
        h.message = h.insider
          ? 'Switch to the quay for the inspector, or G to escort the pilot.'
          : 'The patrol is headed to the signal. G sends your crew to escort the pilot.';
      else if (h.insider && h.enemy.target === 'signal')
        h.message = !committed(h)
          ? 'Wait for the patrol to leave the barracks.'
          : h.ally.target === 'signal'
            ? 'The patrol committed to the signal. Switch to the quay now.'
            : 'Hold course for the quay. The inspector waits by the prison lane.';
      else if (h.insider && h.ally.strength >= h.enemy.strength && h.ally.target === 'quay')
        h.message = 'Your crew can take the quay directly. The inspector waits by the lane.';
      else if (h.insider && !committed(h))
        h.message = 'The patrol still follows you. Switch to the signal to draw it out.';
      else if (!canHoldPost(h, 'signal'))
        h.message = committed(h)
          ? 'Patrol committed. The army will retake the port. Watch for prisoners.'
          : 'Draw the patrol out. The army will retake the port.';
      else if (
        h.proof &&
        !h.neighbors &&
        h.ally.strength < h.enemy.strength &&
        h.enemy.target === 'quay' &&
        h.ally.target === 'signal'
      )
        h.message = 'Reach the signal. The guards have seen the proof and will block the lane.';
      else if (!canHoldPost(h, 'quay')) {
        if (h.enemy.target === 'signal')
          h.message = committed(h)
            ? 'The patrol guards the signal. Prepare to intercept the prisoners.'
            : 'Switch to the quay now to draw the patrol away from the signal.';
        else if (h.ally.target === 'signal')
          h.message = 'Keep moving to the signal. Your neighbors will block the lane.';
        else
          h.message = committed(h)
            ? 'Patrol committed. Switch to the signal now.'
            : 'Draw the patrol to the quay. Wait for them to commit.';
      } else if (h.neighbors && h.ally.target === 'signal' && h.ally.strength >= h.enemy.strength)
        h.message = 'Hold the signal. Your neighbors can block reinforcements.';
      else if (h.enemy.target !== h.ally.target)
        h.message = 'The patrol took the bait. Your route is clear.';
      else if (h.ally.strength >= h.enemy.strength)
        h.message = 'Your crew can hold this post against the patrol.';
      else
        h.message = committed(h)
          ? 'Patrol committed. Switch posts to slip past.'
          : 'Draw the patrol out of the barracks before switching.';
    }
    return;
  }
  if (h.phase === 'deploy') {
    h.claim = h.ally.target === 'signal' ? 'signal' : 'quay';
    if (h.enemy.target !== h.claim || h.ally.strength >= h.enemy.strength) h.secured = h.claim;
    else h.claim = h.claim === 'signal' ? 'quay' : 'signal';
    if (h.secured) h.ally.strength++; // Entrenched crew defends its post.
    const diverted = h.proof && h.enemy.target === 'quay';
    const cutOff = h.secured === 'signal' && (h.neighbors || diverted);
    if (!cutOff) h.enemy.strength++;
    // A failed diversion can leave the crew with passage but no berth.
    // Offer seats for the families instead of gold they can no longer spend.
    // Sabina's seats survive losing the quay. Never barter the same seats twice.
    if (
      !h.sabinaBerth &&
      h.families &&
      (h.cargo === 'merchant' || h.gold >= 8) &&
      reserve(h).cost < 0
    )
      h.familyDeal = true;
    h.phase = 'counter';
    if (h.order === 'KeyG' && h.secured === 'signal') {
      h.tradeRights = true;
      h.dockhands ??= { ...squad('signal', 2), ...millHands };
      h.dockhands.target = 'signal';
      h.dockhands.moving = true;
      h.familyDeal = false;
      h.message = h.families
        ? h.sabinaBerth
          ? 'The merchants take the landing. The families lose their seats.'
          : 'The merchants take the landing. Their guards turn the families back.'
        : 'Trade charter sealed. The merchants move to guard your signal.';
      h.order = null;
      return;
    }
    h.message =
      (pilotBargain(h) || reserve(h).cost < 0
        ? 'The port will fall. '
        : h.secured
          ? 'You hold the ' + h.secured + '. '
          : 'Driven back. Counterattack at the ' + h.claim + '. ') +
      (cutOff
        ? h.neighbors
          ? 'Your neighbors block reinforcements. Prisoners are in the lane.'
          : 'Guards saw the proof and blocked reinforcements. Prisoners are in the lane.'
        : 'Reinforcements bring prisoners down the lane.');
    if (canSignalInspector(h))
      h.message =
        'Your crew holds the quay. Signal the inspector to free the prisoners before the army returns.';
  } else {
    if (h.order === 'KeyE' || h.order === 'KeyG') {
      h.rescued = true;
      h.captive = false;
      if (h.order === 'KeyG') {
        h.gold -= 8;
        h.message = 'Prisoners freed. Dockhands hold the signal for 8 gold.' + familySeats(h);
      } else {
        if (!watchRelief(h) && !h.tradeRights) h.secured = null;
        h.message = privateBerth(h)
          ? 'Prisoners freed. Mum’s pilot can take the families past the army.'
          : h.tradeRights
            ? 'Prisoners freed. Merchants hold the signal.' + (h.families ? familySeats(h) : '')
            : h.secured
              ? 'Prisoners freed. The Watch holds the signal.' + (h.families ? familySeats(h) : '')
              : 'Prisoners freed. The army occupies the berth.';
      }
    } else {
      const help = reserve(h);
      h.gold -= help.cost;
      if (help.bonus) h.rook = false;
      h.ally.strength += help.bonus;
      h.secured = h.ally.strength >= h.enemy.strength ? h.claim : null;
      const smuggled = h.secured === 'quay' && h.hiddenPassage;
      const released = smuggled || (h.secured && h.register && h.captive);
      if (released) h.captive = false;
      h.message = smuggled
        ? 'The families hide Marcus at the quay. The rest stay in chains.'
        : released
          ? 'You erased Marcus’s name. The guards release him. You hold the port.'
          : h.secured
            ? 'The crew holds the ' + h.claim + '.'
            : pilotBargain(h)
              ? 'The army keeps the prisoners. The pilot will board the families.'
              : 'The army took the prisoners and paid you 8 gold.';
    }
    h.phase = 'settle';
  }
  h.order = null;
}

export function harborObjective(h: Harbor): [string, string, Point] {
  const title = {
    deploy:
      !h.order && committed(h)
        ? h.enemy.target === 'signal'
          ? 'The scout warned the signal guards. The quay is open.'
          : 'The courier drew the guards to the quay. Take the open signal.'
        : onApron(h)
          ? 'Escort the pilot before the patrol closes the ramp.'
          : canEscort(h)
            ? 'G escorts the pilot. Switch before your crew gets too far up the pier.'
            : h.helenaPilot && !h.pilot
              ? 'Draw the patrol to the signal. Escort Mum’s pilot to free your crew for a rescue.'
              : canLand(h)
                ? 'Reach the signal with G for armed help or F to keep your rights.'
                : h.fedMill && !h.insider
                  ? 'Draw the patrol to the signal. Take the quay to send the ferry crew after Marcus.'
                  : canReachInspector(h)
                    ? 'Draw the army to the signal. Switch to the quay to use your inspector.'
                    : !canHoldPost(h, 'signal')
                      ? 'Draw out the army. Prepare to intercept the prison column.'
                      : !canHoldPost(h, 'quay')
                        ? 'Draw the patrol to the quay first, then switch to the signal.'
                        : h.ally.strength >= h.enemy.strength
                          ? 'Take the harbor. Your crew can hold either post.'
                          : 'Take the harbor. Draw the patrol to one post, then switch.',
    counter: privateBerth(h)
      ? 'Mum’s pilot holds the boat. Intercept the prison column.'
      : h.tradeRights
        ? 'The merchants hold the landing. Intercept the prison column.'
        : canSendMillCrew(h)
          ? 'Send the ferry crew to Marcus or keep them for the families.'
          : canLeadRescue(h)
            ? 'Marcus can lead the escape inland while your crew holds the port.'
            : h.sabinaBerth && h.families
              ? 'Sabina can take the families after a rescue. You must give up the port.'
              : canSignalInspector(h)
                ? h.families
                  ? 'Signal the inspector to free the prisoners or keep the berth for the families.'
                  : 'Signal the inspector to free the prisoners while your crew holds the quay.'
                : escortRescue(h)
                  ? h.order
                    ? 'Cutting off the prison column.'
                    : 'Free the prisoners without giving up the port.'
                  : canHire(h)
                    ? 'Spend 8 gold to hold the signal during a rescue or keep the berth for families.'
                    : watchRelief(h) || pilotBargain(h)
                      ? 'Who gets out, the prisoners or the families?'
                      : reserve(h).cost < 0
                        ? 'Free the prisoners or sell their route.'
                        : 'Choose between the prisoners and the port.',
    settle: h.tradeRights
      ? 'Honor the trade charter or surrender the landing to the army.'
      : canBoardWithSabina(h)
        ? 'Sabina kept your family berth. Who leaves Vera?'
        : 'Who leaves Vera?',
    done: h.message,
  }[h.phase];
  return [title, 'Harbor', harborSites[h.ally.target]];
}

// Last call never spends gold, frees a captive or accepts passage for the player.
export function closeHarbor(h: Harbor) {
  if (h.phase === 'done') return;
  if (onApron(h)) h.pilot!.stage = 'recalled';
  for (const unit of [h.ally, h.enemy, h.insider, h.marcus, h.dockhands, h.pilot])
    if (unit) unit.moving = false;
  h.phase = 'done';
  h.order = null;
  h.city = government(h);
  h.personal = h.brothersTogether
    ? 'Marcus and Tomas stayed with the families.'
    : h.captive
      ? 'Marcus remains a prisoner.'
      : 'Marcus is free in Vera.';
  h.message =
    (h.families ? 'Families stayed ashore.' : 'Families remain at South Hollow.') +
    (h.secured ? ' Your force held the ' + h.secured + '.' : ' The army took the unguarded port.');
}
