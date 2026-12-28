import {validSplit} from '../../sim/split-shipment';
import { validEvidence } from '../../sim/ardea-evidence';
import { validRegister } from '../../sim/register-run';
import { validCourier } from '../../sim/courier';
import { walkLimit } from '../../sim/harbor-walk';
import { district } from '../../sim/intake-road';
import { bookingTicks, marchTicks, crewInYard, payrollOutcome, type Payroll } from '../../sim/payroll';
import { ferrySeconds, type RouteOperation } from '../../sim/route-operation';
import { validShipment } from '../../sim/shipment';
import { helenaNetwork, pilotSecured, rescueTravel, type Signal } from '../../sim/south-hollow';
import { canLand, landingOffer, onApron, type Harbor } from '../../sim/harbor-operation';
import type { Journey } from '../ride';

export type OperationSave = {
  state: Payroll;
  start: Journey;
  streetElapsed?: number;
  trail?: { x: number; z: number }[];
  started: boolean;
  takeOnArrival: boolean;
  route?: RouteOperation;
  signal?: Omit<Signal, 'route'>;
  harbor?: Harbor;
};

// Only the latest stage owns the payload. Reconnect shared evidence after JSON round-trips.
export function restoreOperation(data: OperationSave, rider?: Journey) {
  const { state, route, signal, harbor, start } = data;
  if (state.booking !== undefined) {
    const b = state.booking;
    const post = district(-215.15, -12);
    if (
      !b || !data.started ||
      (state.entry !== 'trade' && state.entry !== 'records') ||
      !!state.guardTrade !== (state.entry === 'trade') ||
      !Number.isSafeInteger(b.ticks) || b.ticks < 0 || b.ticks > bookingTicks ||
      !Number.isSafeInteger(b.postTicks) || b.postTicks < 0 || b.postTicks > marchTicks ||
      (b.ticks < bookingTicks && b.postTicks !== 0) ||
      b.guard?.x !== post.x || b.guard.z !== post.z ||
      b.payKey !== (b.ticks === bookingTicks ? 'clerk' : 'marcus') ||
      state.freed !== state.completed ||
      state.intakeGold !== (state.freed ? 2 : 0) ||
      (state.freed && (!state.guardTrade || state.load !== 'passage' || b.ticks === bookingTicks)) ||
      (state.guardTrade && state.load === 'passage' && !state.freed && state.gold < 2) ||
      !!route !== !!payrollOutcome(state)
    ) return;
  }
  const validPoint = (p: { x: number; z: number }) =>
    Number.isFinite(p?.x) && Number.isFinite(p?.z);
  const funds = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (
    !rider ||
    (data.trail !== undefined &&
      (!Array.isArray(data.trail) || data.trail.length > 512 || !data.trail.every(validPoint))) ||
    (data.streetElapsed !== undefined &&
      (!Number.isFinite(data.streetElapsed) || data.streetElapsed < 0)) ||
    ![
      rider,
      start,
      state.wagon,
      state.escort,
      state.clerk,
      state.tomas,
      state.prison,
      state.rook,
      state.marcus,
    ].every(validPoint) ||
    !funds(state.gold) ||
    (state.crewWait !== undefined &&
      (!funds(state.crewWait) ||
        state.crewWait > 626 ||
        state.crewTicks !== undefined ||
        state.entry !== 'expose' ||
        !state.freed)) ||
    (state.crewTicks !== undefined &&
      (!funds(state.crewTicks) ||
        state.crewTicks > 900 ||
        state.entry !== 'expose' ||
        !state.freed ||
        route?.witness !== undefined)) ||
    (state.crewStopped !== undefined &&
      (state.crewStopped !== true || state.crewTicks === undefined)) ||
    (state.coverLot !== undefined &&
      ((state.coverLot !== 1 && state.coverLot !== 2) ||
        !((state.brokenLots ?? 0) & (1 << state.coverLot)) ||
        !crewInYard(state))) ||
    (state.coverTicks === undefined) !== (state.coverLot === undefined) ||
    (state.coverTicks !== undefined && (!funds(state.coverTicks) || state.coverTicks > 90)) ||
    (state.caseFiled !== undefined &&
      (state.caseFiled !== true ||
        !!state.entry ||
        (state.caseOwner !== 'intake' && state.caseOwner !== 'player'))) ||
    (state.evidence !== undefined && !validEvidence(state.evidence)) ||
    (route?.evidence !== undefined && !validEvidence(route.evidence)) ||
    !(state.remainder >= 0 && state.remainder < 1) ||
    (route &&
      (!validPoint(route.cargo) ||
        !validPoint(route.inspector) ||
        route.start !== payrollOutcome(state) ||
        route.riverside !== (state.booking && route.start !== 'intercept' ? true : undefined) ||
        !validShipment(route) ||
        !validSplit(route,signal?.register) ||
        (route.grainCrew !== undefined &&
          (route.grainCrew !== state.entry || !['watch','mill'].includes(route.grainCrew))) ||
        (route.drawing !== undefined && (route.drawing !== true || route.grainCrew !== 'watch' ||
          route.inspection !== 'closing' || route.branch !== 'road' || !route.carrying)) ||
        (route.ferry !== undefined &&
          (route.grainCrew !== 'mill' || route.result !== null || !route.carrying || !route.loaded ||
           route.branch !== 'mill' || !Number.isFinite(route.ferry) || route.ferry < 0 || route.ferry >= ferrySeconds ||
           Math.hypot(route.cargo.x+220, route.cargo.z-50)>4.5)) ||
        (route.brothersSeparated && (!state.booked || !state.freed || !!state.entry)) ||
        (route.millGuard &&
          route.grainCrew !== 'mill' &&
          !route.yardAlarm &&
          !route.millGuard.cageAlert &&
          state.caseOwner !== 'player') ||
        !!route.millGuard?.filed !==
          (!!state.caseFiled &&
            state.freed &&
            route.start === 'verified' &&
            state.caseOwner === 'player') ||
        route.entry !== (state.booking && !state.freed && route.start === 'passage' ? 'records' : state.entry) ||
        !funds(route.gold) ||
        !(route.remainder >= 0 && route.remainder < 1) ||
        !['yard', 'road', 'mill'].includes(route.branch))) ||
    !!signal !== !!route?.result ||
    (signal &&
      ((signal.register !== undefined &&
        (signal.alarm !== true ||
          !validRegister(signal.register) ||
          (signal.register.phase === 'posted' && signal.outcome !== 'both'))) ||
        (signal.courier !== undefined &&
          (((signal.pass !== 'escort' || route?.entry === 'barricade') &&
            !(route && helenaNetwork(route))) ||
            !validCourier(signal.courier))) ||
        (signal.departure !== undefined &&
          !(signal.departure >= 0 && signal.departure <= rescueTravel)) ||
        (signal.returning !== undefined && !(signal.returning >= 0 && signal.returning <= 7)) ||
        !route?.pass ||
        signal.pass !== route.pass ||
        !(signal.lift >= 0 && signal.lift <= 1))) ||
    (harbor &&
      (!signal?.outcome ||
        (harbor.helenaPilot !== undefined && harbor.helenaPilot !== true) ||
        !!harbor.helenaPilot !==
          (!!route &&
            ['both', 'families'].includes(signal.outcome) &&
            pilotSecured({ ...signal, route })) ||
        (harbor.walk !== undefined &&
          (harbor.phase !== 'done' ||
            !Number.isFinite(harbor.walk) ||
            harbor.walk < 0 ||
            harbor.walk > walkLimit(harbor))) ||
        !validPoint(harbor.ally) ||
        !validPoint(harbor.enemy) ||
        (harbor.fedMill !== undefined &&
          (harbor.fedMill !== true ||
            route?.entry !== 'mill' ||
            route.inspection === 'seized' ||
            route.result !== 'merchant' ||
            !['both', 'families'].includes(signal.outcome) ||
            !harbor.families ||
            !harbor.dockhands ||
            harbor.dockhands.strength !== 2 ||
            !validPoint(harbor.dockhands))) ||
        (harbor.dockhands?.target === 'lane' &&
          (!harbor.fedMill ||
            !!harbor.insider ||
            harbor.tradeRights ||
            !(
              harbor.rescued ||
              harbor.phase === 'done' ||
              (harbor.phase === 'counter' && harbor.order === 'KeyG' && harbor.secured === 'quay')
            ))) ||
        (harbor.phase === 'deploy' &&
          harbor.order === 'KeyG' &&
          !canLand(harbor) &&
          !onApron(harbor)) ||
        (harbor.pilot &&
          (!validPoint(harbor.pilot) ||
            !harbor.families ||
            (!harbor.helenaPilot && (harbor.sabinaBerth || harbor.cargo !== 'army')) ||
            harbor.tradeRights ||
            !['meet', 'escort', 'safe', 'blocked', 'recalled'].includes(harbor.pilot.stage) ||
            (onApron(harbor) && (harbor.order !== 'KeyG' || harbor.phase !== 'deploy')) ||
            (harbor.pilot.stage === 'safe' &&
              ((harbor.rescued && !harbor.helenaPilot) ||
                harbor.secured ||
                (!(harbor.helenaPilot && harbor.phase === 'counter') &&
                  !['settle', 'done'].includes(harbor.phase)) ||
                harbor.pilot.x !== -5.45 ||
                harbor.pilot.z !== -84)))) ||
        (harbor.brothersTogether &&
          (!route?.brothersSeparated ||
            route.evidence?.decision !== 'reveal' ||
            signal.alarm !== false ||
            signal.outcome !== 'both' ||
            harbor.captive ||
            !!harbor.marcus)) ||
        (harbor.tradeRights &&
          (!landingOffer(harbor) ||
            harbor.proof !== (signal.outcome === 'both' || signal.outcome === 'proof') ||
            harbor.phase === 'deploy' ||
            harbor.secured !== 'signal' ||
            !harbor.dockhands ||
            !validPoint(harbor.dockhands) ||
            harbor.dockhands.strength !== 2 ||
            harbor.dockhands.target !== 'signal' ||
            harbor.boarded)) ||
        (harbor.marcus &&
          (!validPoint(harbor.marcus) ||
            !route?.brothersSeparated ||
            route.evidence?.decision !== 'conceal')) ||
        !funds(harbor.gold) ||
        !!harbor.sabinaBerth !== !!route?.shipment?.berth ||
        harbor.cargo !== route?.result))
  )
    throw Error('Invalid operation checkpoint');
  if (route) {
    state.evidence = route.evidence;
    // Older saves offered the signature to any free Tomas. Preserve settled orders.
    if (route.witness !== 'Tomas') route.tomasAvailable = false;
    // Older saves recorded custody on the street only. Never reopen a settled rescue.
    if (!harbor && !state.entry && state.freed && state.booked) route.brothersSeparated = true;
  }
  return { ...data, signal: signal && route ? { ...signal, route } : undefined };
}
