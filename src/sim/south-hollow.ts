import {advanceDetail} from './split-shipment';
import {
  canTurnRunner,
  registerLane,
  registry,
  type RegisterRun,
} from './register-run';
import {
  canRedirect,
  messengerLane,
  scoutLane,
  advanceCourier,
  canCutOff,
  newCourier,
  refuge,
  relay,
  scoutPost,
} from './courier';
import { decideEvidence, hasFamilyProof } from './ardea-evidence';
import type { Point } from './payroll';
import type { RouteOperation } from './route-operation';

export const rescueTravel = 12.5;
export const meeting = { x: -146, z: 41.9 };
export const bell = { x: -132.4, z: 43 };
export const watchPost = { x: -136.9, z: 45.4 };
export const gate = { x: -135, z: 71 };
type Outcome = 'families' | 'proof' | 'both' | 'sealed' | 'exemption';
type Offer = {
  key: string;
  label: string;
  target: Point;
  detail: string;
  outcome?: Outcome;
  cost?: number;
};

export function helenaNetwork(route: RouteOperation) {
  const paper = route.evidence;
  return (
    (route.pass === 'army' || route.pass === 'river') &&
    paper?.decision === 'bargain' &&
    paper.recipient === 'helena' &&
    hasFamilyProof(paper)
  );
}

export function newSignal(route: RouteOperation) {
  if (!route.result || !route.pass) throw new Error('A shipment must arrive before the warning.');
  return {
    route,
    ...(((route.pass === 'escort' && route.entry !== 'barricade') || helenaNetwork(route)) && {
      courier: newCourier(),
    }),
    pass: route.pass,
    alarm: null as boolean | null,
    escortOrder: null as 'gate' | 'signal' | null,
    outcome: null as Outcome | null,
    register: undefined as RegisterRun | undefined,
    lift: 0,
    departure: undefined as number | undefined,
    returning: undefined as number | undefined,
    message: route.message,
  };
}
export type Signal = ReturnType<typeof newSignal>;

const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.z - q.z);
const quiet = {
  escort: [
    'Send the Watch inside',
    'Free the families and take the register. The escort stays here during the harbor rescue.',
  ],
  army: [
    'Flash the army pass',
    'Enter quietly. A bribe of 8 gold secures both families and proof.',
  ],
  river: [
    'Show the river seal',
    'Enter quietly. A ferry for 8 gold secures both families and proof.',
  ],
};
export function brothers(s: Signal) {
  const { evidence, brothersSeparated } = s.route;
  return !!(brothersSeparated && evidence && hasFamilyProof(evidence));
}

function courierSafe(s: Signal) {
  return !s.courier?.diversion && s.courier?.stage === 'cutOff' && s.courier.rider === refuge;
}
export function pilotSecured(s: Signal) {
  return !s.route.shipment?.berth && helenaNetwork(s.route) && courierSafe(s);
}

function gateAlly(s: Signal) {
  if (brothers(s) && s.route.evidence?.decision === 'reveal')
    return {
      label: 'Open for Marcus and Tomas',
      detail:
        'Marcus brings Tomas and the register through with the families. He cannot lead the port rescue.',
      result: 'Marcus got Tomas out with the register. ',
    };
  const { entry } = s.route;
  if (entry === 'barricade')
    return {
      approach: 'Signal the neighbors',
      label: 'Call the neighbors',
      detail: 'Your barricade held. Neighbors will help families through for free.',
      result: 'Your neighbors clear the way. ',
    };
  if (entry === 'escort' && s.pass === 'army')
    return {
      approach: 'Show the clerk your pass',
      label: 'Call in the clerk’s debt',
      detail: 'You supplied the army. Its clerk will waive the 8 gold fee.',
      result: 'The clerk waives the fee. ',
    };
  if (entry === 'mill' && s.pass === 'river')
    return {
      label: 'Call the mill ferry',
      detail: 'The mill crew received your shipment. Their ferry will take the families for free.',
    };
  if (s.pass === 'escort' && s.escortOrder !== 'signal')
    return { label: 'Commit the escort', detail: quiet.escort[1] };
  if (s.pass === 'escort' && s.escortOrder === 'signal' && s.route.witness)
    return {
      label: s.route.witness === 'Tomas' ? 'Use Tomas’s gate pass' : 'Use the witness’s gate pass',
      detail: 'Free the families and publish the register while the Watch holds the harbor signal.',
      result: 'The clerk accepts the signed pass. ',
    };
  if (s.escortOrder === 'signal' && courierSafe(s))
    return {
      label: 'Call the courier’s gate crew',
      detail: 'The rescued courier warned the gate. Families and register go free.',
      result: 'The courier’s crew took the register. ',
    };
}
function inCustody(s: Signal) {
  return !!s.route.entry && !(s.route.entry === 'trade' && s.route.start === 'passage');
}
// A docket can expose the shipment, but without a signer the Watch must
// escort families through the gate itself. Sending the grain to the mill
// also leaves the Watch short of supplies to cover both posts.
function needsGateEscort(s: Signal) {
  return (
    s.pass === 'escort' &&
    s.route.start === 'verified' &&
    !s.route.witness &&
    (!s.route.entry ||
      s.route.entry === 'mill' ||
      s.route.entry === 'impounded' ||
      s.route.entry === 'recovered' ||
      s.route.entry === 'records' ||
      s.route.entry === 'expose' ||
      s.route.entry === 'trade')
  );
}
function shortLoad(s: Signal) {
  return s.pass === 'escort' && s.route.inspection === 'seized';
}
// A bell order requests relief. The sentinel can leave the barrier only
// when the clerk has the public list and someone else can admit travelers.
export function coversSignal(order: Signal['escortOrder'], proof: boolean, families: boolean) {
  return proof && (order === 'signal' || (!order && families));
}
export function releasesEscort(s: Signal) {
  return (
    s.pass === 'escort' &&
    s.route.entry !== 'barricade' &&
    coversSignal(s.escortOrder, s.outcome === 'both' || s.outcome === 'proof', s.outcome === 'both')
  );
}

// With a successful diversion, entrenchment cancels the army's extra soldier.
export function canDefend(crew: number, army: number, rook: boolean, gold: number) {
  return crew + (rook || gold >= 8 ? 2 : 0) >= army;
}
export function harborForces(cargo: RouteOperation['result'], proof: boolean, reported = false) {
  return {
    crew: 2 + Number(proof) + Number(cargo === 'watch'),
    army: 3 + Number(cargo === 'army' || reported),
  };
}
export function signalActions(s: Signal, p: Point): Offer[] {
  if (s.outcome) return [];
  const ally = gateAlly(s);
  const charter = s.pass === 'river' && s.route.result === 'merchant' && s.route.order === 'tomas';
  const paper = s.route.evidence;
  const matched = !ally && paper && !paper.decision && hasFamilyProof(paper);
  const exemption = matched && s.pass === 'army';
  if (s.alarm === null) {
    if (brothers(s) && !paper?.decision && distance(p, meeting) <= 3.2)
      return [
        {
          key: 'KeyE',
          label: 'Show Marcus the two records',
          target: meeting,
          detail: 'He will go after Tomas. Keep the bell silent to get them through.',
        },
        {
          key: 'KeyF',
          label: 'Hide the swap · send Marcus ahead',
          target: meeting,
          detail: 'Marcus can lead a prison break at the port. Tomas stays on the army roll.',
        },
      ];
    if (s.courier && canRedirect(s.courier, p))
      return [
        {
          key: 'KeyF',
          target: { x: messengerLane, z: s.courier.rider },
          label: 'Send a false order · draw the patrol to the quay',
          detail: helenaNetwork(s.route)
            ? s.route.shipment?.berth
              ? 'Sabina holds your seats. Stop the scout before he exposes the false order.'
              : 'Give up Mum’s pilot. Stop the scout before he reports the lie.'
            : 'Give up her gate crew. Turn back and stop the scout before he reports the lie.',
        },
      ];
    if (s.courier && canCutOff(s.courier, p))
      return [
        {
          label:
            s.courier.stage === 'escaping' || s.courier.diversion === 'chase'
              ? 'Stop the scout · deny reinforcements'
              : 'Turn the scout back · save the courier',
          key: 'KeyG',
          target: scoutPost(s.courier),
          detail: helenaNetwork(s.route)
            ? s.route.shipment?.berth
              ? 'Sabina holds your seats. Stop him to keep the patrol off the signal.'
              : 'Protect Mum’s pilot orders. If he reaches the relay, the signal will be guarded.'
            : 'The scout wants the Watch orders. Stop him before he signals the port.',
        },
      ];
    if (!(distance(p, bell) <= 4)) return [];
    const [label, detail] = quiet[s.pass];
    const warning = shortLoad(s)
      ? 'The Watch lacks ammunition. The escort stays at the gate, leaving the harbor undefended.'
      : needsGateEscort(s)
        ? s.route.entry === 'mill'
          ? 'The mill kept the grain. Your proof survives, but the Watch must guard the gate instead of the harbor.'
          : 'Keep your proof. Without a witness the Watch must evacuate families instead of defending the harbor.'
        : s.route.start === 'verified'
          ? 'Warn the families. Your docket survives the purge.'
          : 'Warn the families. Stop the runner or lose the register.';
    const choices: Offer[] = [
      {
        key: 'KeyE',
        label: 'Ring the alarm',
        target: bell,
        detail:
          brothers(s) && paper?.decision === 'reveal'
            ? 'The guards will move Tomas before Marcus can reach him. ' + warning
            : exemption
              ? warning + ' Lose the 417 exemption.'
              : warning,
      },
      {
        key: 'KeyF',
        label: ally?.approach ?? label,
        detail: charter
          ? 'Tomas vouched for the cargo. Pay 4 gold for the family ferry and keep the register.'
          : exemption
            ? 'Stay quiet to keep 417. You alone can sail if the port falls. Tomas serves in your place.'
            : matched && s.pass === 'river'
              ? 'Your seal already buys passage. Keep 417. The ferry can carry families for 8 gold.'
              : (ally?.detail ?? detail),
        target: bell,
      },
    ];
    // Neighbors already cover the gate, leaving the Watch free to reinforce the signal.
    if (s.pass === 'escort' && s.route.entry !== 'barricade' && !shortLoad(s))
      choices.push({
        key: 'Digit1',
        label: 'Send the Watch to the harbor signal',
        detail: s.route.witness
          ? `${s.route.witness} signed a gate pass. Free families and take the register without paying.`
          : courierSafe(s)
            ? 'The courier brought the orders through. Her crew can save the families and register for free.'
            : 'Stay quiet. Take the register to keep the port during a rescue. Saving families too costs 8 gold.',
        target: watchPost,
      });
    return choices;
  }
  if (s.register && canTurnRunner(s.register, p))
    return [
      {
        key: 'KeyG',
        target: { x: registerLane, z: s.register.z },
        label: 'Turn the runner back',
        detail: 'Save the register. Post it at the barrier without naming Marcus.',
      },
    ];
  if (!(distance(p, gate) <= 3.1)) return [];
  const signed = s.route.start === 'verified';
  const offers: Offer[] = [
    {
      key: 'KeyE',
      target: gate,
      label: 'Lift the barrier',
      outcome: 'families',
      detail: inCustody(s)
        ? 'Keep their names secret. Hold the quay and they can hide Marcus.'
        : signed
          ? 'Hide the families. Keep the signature secret to protect Marcus.'
          : 'Save the families. The officer keeps command.',
    },
  ];
  if (s.escortOrder === 'signal')
    offers[0].detail = inCustody(s)
      ? 'No register for the Watch. Hold the quay to hide Marcus among the families.'
      : 'Free families. Without the register, your escort cannot hold the port during a rescue.';
  if (s.alarm) {
    if (s.register?.phase === 'secured')
      offers.push({
        key: 'KeyG',
        target: gate,
        label: 'Post the original and lift',
        detail: 'Free the families and turn a guard without showing Marcus’s signature.',
        outcome: 'both',
      });
    offers.push(
      signed
        ? {
            key: 'KeyF',
            target: gate,
            label: 'Post the docket and lift',
            detail: inCustody(s)
              ? 'Expose the signer and free the families. Marcus remains in prison.'
              : 'Free the families. The signature identifies Marcus to the port guards.',
            outcome: 'both',
          }
        : {
            key: 'KeyF',
            target: gate,
            label: 'Seal the road',
            detail:
              'The families hide in the village. Keep your pass and earn 4 gold from the patrol.',
            cost: -4,
            outcome: 'sealed',
          },
    );
  } else {
    if (!ally || inCustody(s) || s.escortOrder === 'signal')
      offers.push({
        key: 'KeyF',
        target: gate,
        label: 'Seize the register',
        detail:
          s.escortOrder === 'signal'
            ? 'Leave families trapped. Take the signal to rescue prisoners without losing the port.'
            : inCustody(s)
              ? 'Leave families trapped. Hold the port to erase Marcus’s name.'
              : 'Leave families trapped. Save your gold and gain a guard.',
        outcome: 'proof',
      });
    if (exemption)
      offers.push({
        key: 'KeyH',
        target: gate,
        label: 'Claim 417 · passage for you alone',
        detail:
          'Tomas, Marcus’s brother, serves in your place. Families stay trapped. No register.',
        outcome: 'exemption',
      });
    if (s.route.entry === 'recovered') {
      offers[0].label = 'Spend the half-load';
      offers[0].detail = 'The carriers lift once for the families. No register or harbor crew.';
    }
    const cost = ally ? 0 : charter ? 4 : 8;
    if (s.route.gold >= cost && !approaching(s))
      offers.push({
        key: 'KeyG',
        target: gate,
        label: ally
          ? ally.label
          : s.pass === 'river'
            ? `Charter the ferry · ${cost} gold`
            : 'Bribe the clerk · 8 gold',
        detail:
          charter && s.route.gold - cost >= 8
            ? 'Free families and publish proof. Keep 8 gold to hire dockhands during the rescue.'
            : inCustody(s)
              ? 'Free the families and publish the register. Marcus stays in prison.'
              : 'Free the families and publish the register.',
        outcome: 'both',
        cost,
      });
  }
  for (const offer of offers) {
    if (!offer.outcome || offer.outcome === 'sealed' || offer.outcome === 'exemption') continue;
    if (s.route.shipment?.berth && winches(offer.outcome)) {
      offer.detail += ' Sabina can board them after a rescue.';
      continue;
    }
    if (pilotSecured(s) && winches(offer.outcome)) {
      offer.detail += ' Escort Mum’s pilot at the port to free your crew for a rescue.';
      continue;
    }
    const { crew, army } = harborForces(
      s.route.result,
      offer.outcome !== 'families',
      s.courier?.stage === 'reported' || s.courier?.diversion === 'exposed',
    );
    const gold = s.route.gold - (offer.cost ?? 0);
    if (canDefend(crew, army, s.route.rookAvailable, gold)) continue;
    if (
      s.route.entry === 'barricade' &&
      winches(offer.outcome) &&
      canDefend(crew, army - 1, s.route.rookAvailable, gold)
    ) {
      offer.detail += ' Hold the signal. The quay needs 8 gold.';
    } else if (
      offer.outcome !== 'families' &&
      canDefend(crew, army - 1, s.route.rookAvailable, gold)
    ) {
      offer.detail += ' Hold the signal by luring the patrol to the quay first.';
    } else if (s.pass === 'river' && winches(offer.outcome)) {
      offer.detail += ' Trade the prisoner route for seats.';
    } else if (s.route.result === 'army' && winches(offer.outcome)) {
      offer.detail += ' Draw the patrol to the signal. Escort the pilot for free family seats.';
    } else {
      offer.detail += ' Keeping the port needs 8 gold.';
    }
  }
  return offers;
}

export function winches(outcome?: string) {
  return outcome === 'families' || outcome === 'both';
}

function approaching(s: Signal) {
  return (
    brothers(s) &&
    s.route.evidence?.decision === 'reveal' &&
    !s.alarm &&
    (s.departure ?? 0) < rescueTravel
  );
}

export function stepSignal(s: Signal, p: Point, dt: number, key?: string) {
  if (!Number.isFinite(dt) || dt < 0) return;
  if (s.register && !s.outcome) {
    if (key === 'KeyG' && canTurnRunner(s.register, p)) {
      s.register.phase = s.register.z === registry ? 'secured' : 'returning';
      s.message = 'He turned back with the register. Ride beside him to the barrier.';
      return;
    }
    const reaction = advanceDetail(s.route.split, s.register, dt);
    if (reaction) s.message = reaction;
  }
  if (s.courier && !s.outcome) {
    if (s.alarm === null && key === 'KeyF' && canRedirect(s.courier, p)) {
      s.courier.diversion = 'chase';
      s.message = '“I’ll draw them to the quay. Stop that scout on the north road!”';
      return;
    }
    // Riders from the mill approach the chase from the other end of the street.
    const network = helenaNetwork(s.route);
    if (
      network &&
      s.courier.stage === 'waiting' &&
      Math.abs(p.x - scoutLane) < 7 &&
      p.z > 10 &&
      p.z <= 26
    )
      s.courier.stage = 'pursuit';
    const arrived = courierSafe(s);
    const message = advanceCourier(s.courier, p, dt, key === 'KeyG' && s.alarm === null);
    if (network && !arrived && courierSafe(s))
      s.message = s.route.shipment?.berth
        ? 'The scout never sounded the alarm. Sabina still holds your seats.'
        : 'Mum’s pilot got the orders. Get the families through the barrier to meet him.';
    if (message && s.alarm === null) {
      s.message =
        network && s.courier.stage === 'cutOff' && !s.courier.diversion
          ? s.route.shipment?.berth
            ? 'The patrol is still in barracks. Ride beside her to send them to the quay instead.'
            : 'She’s carrying orders for Mum’s pilot. Ride alongside to send a false order instead.'
          : message;
      if (key === 'KeyG') return;
    }
  }
  if (brothers(s) && ['reveal', 'conceal'].includes(s.route.evidence!.decision ?? '')) {
    s.departure = Math.min(rescueTravel, (s.departure ?? 0) + dt);
    if (s.route.evidence?.decision === 'reveal' && (s.alarm || s.outcome))
      s.returning = Math.min(7, (s.returning ?? 0) + dt);
  }
  if (s.outcome) return;
  if (!key) return;
  const offer = signalActions(s, p).find((a) => a.key === key);
  if (!offer) return;
  if (s.alarm === null) {
    if (offer.target === meeting) {
      const paper = s.route.evidence;
      const tell = key === 'KeyE';
      if (paper && decideEvidence(paper, tell ? 'reveal' : 'conceal', tell ? 'marcus' : null))
        s.message = tell
          ? 'Marcus: “My brother took your place? Keep that bell quiet. I’ll get him and the book.”'
          : 'Marcus: “I’ll meet you at the quay. Get me close to the prisoners.”';
      return;
    }
    s.alarm = key === 'KeyE';
    if (s.pass === 'escort' && !s.alarm && s.route.entry !== 'barricade')
      s.escortOrder = key === 'Digit1' ? 'signal' : 'gate';
    if (s.alarm) s.register = { phase: 'running', z: registry };
    s.message = s.alarm
      ? 'The families heard you. Stop the runner before he burns the register.'
      : offer.detail;
    if (shortLoad(s)) {
      s.escortOrder = 'gate';
      s.message =
        'With ammunition seized, the Watch stays at the gate. No reinforcements at the harbor.';
    } else if (s.alarm && needsGateEscort(s)) {
      s.escortOrder = 'gate';
      s.message =
        'The runner has the register. Your docket survives. The Watch leaves the harbor to evacuate families.';
    }
    if (s.escortOrder === 'signal')
      s.message = s.route.witness
        ? 'Show the pass at the barrier. The clerk can admit families and release the guard to the signal.'
        : 'Take the register to release the guard. If you only lift the gate, he stays with the families.';
    return;
  }
  if (!offer.outcome) return;
  if (winches(offer.outcome)) {
    // The ratchet holds on release. The last stroke commits the deal and payment.
    const helped = s.route.entry === 'recovered' && !s.alarm && key === 'KeyE';
    s.lift = Math.min(1, s.lift + dt / 1.4);
    if (helped && s.lift >= 0.45 / 1.4) s.lift = 1;
    if (s.lift < 1) return;
  } else s.lift = 0;
  const paper = s.route.evidence;
  if (key === 'KeyH' && (!paper || !decideEvidence(paper, 'exemption', null))) return;
  s.outcome = offer.outcome;
  s.route.gold -= offer.cost ?? 0;
  if (s.alarm && key === 'KeyG' && s.register?.phase === 'secured') {
    s.register.phase = 'posted';
    s.message =
      'The guard saw the army seal and changed sides. ' +
      (inCustody(s) ? 'Marcus still needs rescuing.' : 'Marcus’s name stays hidden.');
    return;
  }
  if (key === 'KeyH') {
    s.message = '417 clears you alone. Tomas must serve in your place. The barrier stays shut.';
    return;
  }
  if (brothers(s) && s.route.evidence?.decision === 'reveal' && key === 'KeyG') {
    s.message =
      'Marcus got Tomas and the register out. The prison column still needs a rescue leader.';
    return;
  }
  if (brothers(s) && s.route.evidence?.decision === 'reveal') {
    s.message = s.alarm
      ? 'The alarm sent Tomas away with the patrol. '
      : 'The patrol took Tomas before Marcus could secure his release. ';
    if (offer.outcome === 'both')
      s.message += 'Posting the docket exposed Marcus to the port guards.';
    else if (offer.outcome === 'sealed') s.message += 'The patrol paid you 4 gold.';
    else
      s.message += offer.outcome === 'proof' ? 'You kept the register.' : 'The families got out.';
    return;
  }
  if (s.route.entry) {
    if (offer.outcome === 'proof' && inCustody(s)) {
      s.message = 'You have the prison list. Hold the port to free Marcus.';
      return;
    }
    const receipt =
      key === 'KeyE' && !s.alarm && s.route.entry === 'recovered' ? 'The carriers took the grain and lifted the gate. ' : offer.outcome === 'sealed'
        ? 'The patrol paid you 4 gold. '
        : key === 'KeyG'
          ? (gateAlly(s)?.result ?? '')
          : '';
    s.message =
      receipt +
      (inCustody(s)
        ? 'Marcus is still in the riverside prison.'
        : 'Marcus is free. The guard honored your deal.');
    return;
  }
  s.message =
    offer.outcome === 'sealed'
      ? 'The army pays you 4 gold. Marcus travels under merchant protection.'
      : s.route.start === 'passage'
        ? 'The merchants kept their word. Marcus is safe.'
        : offer.outcome === 'families'
          ? 'Marcus can slip through to the quay unseen.'
          : s.alarm
            ? 'Your posted signature gave Marcus away. Port guards put him in the prison column.'
            : 'You exposed the officer without naming Marcus.';
}

export function signalObjective(s: Signal, p: Point): [string, string, Point] {
  if (s.outcome)
    return [
      {
        both: 'Families crossed the barrier. The army’s signature is public.',
        families: 'Families crossed the barrier. They still need seats.',
        sealed: 'The patrol takes the road. The families remain in hiding.',
        proof: 'The officer is exposed. The families are trapped.',
        exemption: 'Only you have passage. The families are trapped. Tomas must serve.',
      }[s.outcome],
      'Barrier',
      gate,
    ];
  if (s.register?.phase === 'running' && p.z < s.register.z)
    return [
      'Block the runner with the red book or let him burn it.',
      'Runner',
      { x: registerLane, z: s.register.z },
    ];
  if (s.register?.phase === 'returning')
    return [
      'The runner is bringing the book back. Escort him or open the gate now.',
      'Barrier',
      gate,
    ];
  if (s.alarm === null && s.courier?.diversion === 'chase')
    return [
      'Ride north past the scout. Stop him before he exposes the false order.',
      'Scout',
      { x: scoutLane, z: s.courier.scout - 1.45 },
    ];
  if (s.alarm !== null)
    return [
      distance(p, gate) <= 3.1
        ? approaching(s)
          ? 'Marcus is coming. Hold for both brothers or lift now.'
          : 'Choose who gets through the barrier.'
        : 'Ride to the South Hollow barrier.',
      'Barrier',
      gate,
    ];
  if (s.pass === 'escort' && s.route.entry !== 'barricade' && distance(p, bell) <= 4)
    return ['Warn the families or give your Watch escort an order.', 'Warning bell', bell];
  if (
    brothers(s) &&
    !s.route.evidence?.decision &&
    p.x < meeting.x + 3.2 &&
    distance(p, meeting) < 10
  )
    return [
      'Marcus asks why his brother was taken. Stop or ride on to the bell.',
      'Marcus',
      meeting,
    ];
  const c = s.courier;
  if (c?.stage === 'waiting' && helenaNetwork(s.route) && p.x < -149 && p.z >= 26)
    return [
      'Protect Mum’s courier north of the mill road or continue east to the bell.',
      'Scout',
      { x: -155, z: 23 },
    ];
  if (c && p.z < 36 && Math.abs(p.x + 155) < 9) {
    if (c.stage === 'waiting' && p.z < -3)
      return [
        'A scout is chasing the blue courier. Ride past him to protect our orders.',
        'South turn',
        { x: -155, z: 8 },
      ];
    if (c.stage === 'pursuit')
      return [
        'The scout wants our orders. Ride ahead of him and cut him off, or keep riding.',
        'Scout',
        { x: -155, z: c.scout + 1.45 },
      ];
    if (c.stage === 'cutOff' && !c.diversion && c.scout > relay && p.z < c.rider + 3)
      return [
        helenaNetwork(s.route)
          ? s.route.shipment?.berth
            ? 'Ride beside her to send the patrol to the quay, or leave them in barracks.'
            : 'Stay beside her to divert the patrol, or let her reach Mum’s pilot.'
          : 'Ride beside the courier to draw the patrol to the quay, or let her warn the gate.',
        'Courier',
        { x: messengerLane, z: c.rider },
      ];
    if (c.stage === 'taking' || c.stage === 'escaping')
      return [
        'He has our orders. Get north of him before he signals the port, or ride on.',
        'Scout',
        { x: -155, z: c.scout - 1.45 },
      ];
  }
  const goal = 'The mark on Mum’s door means conscription. Warn South Hollow.';
  if (s.pass === 'river') {
    if (p.x < -202) return [goal, 'Mill road', { x: -200, z: 43 }];
  } else {
    if (s.route.shipment && p.x < -186 && p.z < 2)
      return [goal, 'Pass south of the cart', { x: -184, z: -3 }];
    if (p.x < -165 && p.z < 0) return [goal, 'East road', { x: -162, z: -16 }];
    if (p.z < 6) return [goal, 'South turn', { x: -155, z: 8 }];
    if (p.z < 41 && p.x < -149) return [goal, 'Village turn', { x: -155, z: 43 }];
  }
  return [goal, 'Warning bell', bell];
}
