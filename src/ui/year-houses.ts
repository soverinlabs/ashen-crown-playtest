import './year-houses.css';
import type { Senses } from '../brain';
import { effectOf, houseRules, type HouseView } from '../sim/houses';
import { rulers } from '../sim/courts';
import { politics } from '../sim/politics';
import type { Seat } from '../sim/year';
import { clock, leaning } from '../sim/year';

const realm = (id: keyof typeof rulers) => rulers[id].realm;

function label(traits: string[]) {
  return traits.map((trait) => trait[0]!.toUpperCase() + trait.slice(1)).join(' · ');
}

export function houseCard(info: Senses, seat: Seat) {
  const houses = info.houses as HouseView | undefined;
  if (!houses) return '';
  const court = houses.courts[seat.id];
  if (!court) return '';
  const pact =
    (houses.pacts.player?.place === seat.id &&
      `Pact with you · ${houses.pacts.player.until - info.tick}s`) ||
    (houses.pacts.enemy?.place === seat.id &&
      `Pact with Veyra · ${houses.pacts.enemy.until - info.tick}s`) ||
    '';
  const feud = houses.feud;
  const inFeud = !!feud && (feud.a === seat.id || feud.b === seat.id);
  const rival = politics.rivals[seat.id];
  const need = effectOf(court.traits);
  const canPact =
    leaning(seat, 'player') >= houseRules.policy.pactFavor &&
    !houses.pacts.player &&
    !court.married.player &&
    !pact &&
    !court.mourning;
  const canBanners =
    seat.oath === 'player' && !court.mourning && court.bannersReady <= 0 && !!court.levies.length;
  const canJoin = inFeud && (!feud!.helpers.player || feud!.helpers.player === seat.id);
  const canKill =
    !court.mourning && !houses.assassin && info.realm.gold >= houseRules.assassin.gold;
  return `<section class="house-card ${court.mourning ? 'mourning' : ''} ${court.crowning ? 'crowning' : ''}">
    <div class="house-nature"><b>${label(court.traits)}</b> · age ${court.age}<small>Heir · ${label(court.heirTraits)}, ${court.heirAge}</small></div>
    ${court.mourning ? '<em class="house-mourn">In mourning</em>' : ''}
    ${court.crowning ? '<em class="house-crown">Heir crowned</em>' : ''}
    ${pact ? `<em class="house-pact">${pact}</em>` : ''}
    ${
      inFeud && feud
        ? `<em class="house-feud">Feud with ${realm(
            feud.a === seat.id ? feud.b : feud.a,
          )} · ${feud.begun ? `ends ${clock(feud.end)}` : `starts ${clock(feud.start)}`}</em>`
        : rival
          ? `<small>Rival · ${realm(rival)}</small>`
          : ''
    }
    <div class="house-acts">
      ${
        canJoin
          ? `<button data-deal="join_feud">Join this feud <small>Fight with ${seat.name}</small></button>`
          : ''
      }
      ${
        canBanners
          ? `<button data-deal="call_banners">Call the banners <small>${houseRules.banners.seconds}s with your army</small></button>`
          : court.bannersReady > 0
            ? `<footer>Banners rest ${court.bannersReady}s</footer>`
            : ''
      }
      ${
        canPact
          ? `<button data-deal="marriage" ${
              info.realm.word < need.pactWord || info.realm.gold < need.pactGold ? 'disabled' : ''
            }>Marriage pact <small>${need.pactWord} Word · ${need.pactGold} gold · ${houseRules.pact.duration}s</small></button>`
          : ''
      }
      ${
        canKill
          ? `<button data-deal="assassinate">Send assassin <small>${houseRules.assassin.gold} gold · ${houseRules.assassin.travel}s · ${houseRules.assassin.catch}% caught</small></button>`
          : ''
      }
    </div>
  </section>`;
}

export function houseLedgerLine(info: Senses, seat: Seat) {
  const houses = info.houses as HouseView | undefined;
  if (!houses) return '';
  const court = houses.courts[seat.id];
  if (!court) return '';
  const pact =
    houses.pacts.player?.place === seat.id
      ? ' · Pact with you'
      : houses.pacts.enemy?.place === seat.id
        ? ' · Pact with Veyra'
        : '';
  return `<div class="house-ledger">${label(court.traits)}, age ${court.age} · heir ${court.heirAge}${pact}${
    court.mourning ? ' · mourning' : ''
  }</div>`;
}
