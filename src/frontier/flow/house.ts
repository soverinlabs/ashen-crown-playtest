import { effectOf, houseRules } from '../../sim/houses';
import { politics } from '../../sim/politics';
import { clock, OATH_FAVOR, type Seat, type Year } from '../../sim/year';
import type { Intel } from './survey';
import { near } from './campaign';

export function rivalOf(info: Intel, seat: Seat) {
  return info.seats.find((other) => other.id === politics.rivals[seat.id]);
}

export function household(info: Intel, seat: Seat) {
  const house = info.houses?.courts[seat.id];
  if (!house) return;
  const { pactGold, pactWord } = effectOf(house.traits);
  const pact = info.houses!.pacts.player;
  const sworn = seat.oath === 'player';
  const room = Math.max(0, 12 - info.own.length);
  const leader = info.own
    .slice()
    .sort((first, second) => near(first, seat) - near(second, seat))[0];
  const captain = leader && info.realm.captains?.[leader.army]?.name;
  const levies = house.levies.slice(0, room);
  const ready = info.tick + house.bannersReady;
  const need = houseRules.policy.pactFavor;
  const obstacle = pact
    ? `${info.seats.find((place) => place.id === pact.place)?.name} pact until ${clock(pact.until)}`
    : house.married.player
      ? 'Already married here'
      : info.houses?.pacts.enemy?.place === seat.id
        ? 'Bound to Pharah'
        : seat.favor < need
          ? `Need +${need} support`
          : info.realm.word < pactWord
            ? `Need ${pactWord} trust`
            : info.realm.gold < pactGold
              ? `Need ${pactGold} gold`
              : '';
  const waiting = house.mourning
    ? 'In mourning'
    : !sworn
      ? 'Win their vote first'
      : house.bannersReady
        ? `Rest until ${clock(ready)}`
        : !room
          ? 'Host full'
          : !captain
            ? 'Raise a company first'
            : !levies.length
              ? 'No living levies ready'
              : '';
  return {
    pactGold,
    pactWord,
    need,
    obstacle,
    room,
    captain,
    levies,
    waiting,
    ready,
    until: info.tick + houseRules.banners.seconds,
  };
}

export function returnDate(year: Pick<Year, 'journal' | 'tick'>, place: Seat['id']) {
  for (let index = year.journal.length - 1; index >= 0; index--) {
    const { side, command, tick } = year.journal[index];
    if (
      side === 'player' &&
      command.type === 'court' &&
      command.deal === 'call_banners' &&
      command.place === place &&
      tick <= year.tick
    )
      return tick + houseRules.banners.seconds;
  }
}

export function kinship(info: Intel, seat: Seat, year: Year) {
  const offer = household(info, seat);
  if (!offer) return '';
  const { pactGold, pactWord, need, obstacle, room, captain, levies, waiting, until } = offer;
  const borrowed = info.own.filter((unit) => unit.house === seat.id);
  const due = returnDate(year, seat.id);
  const terms = borrowed.length
    ? `${borrowed.length} serving${due ? ` · home at ${clock(due)}` : ''}`
    : `${room} places free${!waiting ? ` · ${captain} gets ${levies.length} ${levies.length === 1 ? 'Levy' : 'Levies'} (${levies.map((unit) => unit.hp).join(' / ')} HP) until ${clock(until)}` : ''}`;
  return `<p>Help this court, meet its leader and reach +${OATH_FAVOR} support. At +${need}, marriage protects the vote for ${clock(houseRules.pact.duration)} unless the leader changes.</p>
    <button data-deal="marriage" ${obstacle ? 'disabled' : ''}>Marriage agreement<i>${pactGold} gold · ${pactWord} trust</i></button>
    <small>${obstacle || 'Ready to sign'}</small>
    <p>${terms}. An allied court can lend without a wedding.</p>
    <button data-deal="call_banners" ${waiting ? 'disabled' : ''}>Request troops<i>${waiting || 'Send now'}</i></button>`;
}
