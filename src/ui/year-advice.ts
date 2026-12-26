import type { Senses } from '../brain';
import { warGoal } from './year-chronicle';
import { unavailable } from '../sim/loyalty';
import { capacity } from '../sim/keep';
import { counters, healthPercent } from '../sim/troops';
import { distance } from '../sim/data';
import {
  assembly,
  captains,
  clock,
  count,
  decisionAt,
  DEED_TIME,
  forced,
  guardTime,
  keeps,
  OATH_FAVOR,
  shelter,
  THAW,
  troops,
  WALL,
  type Seat,
} from '../sim/year';

export function headlines(info: Senses, news: Senses['news']) {
  const holdings = [
    'Dawn Keep',
    ...(info.villages ?? []).filter((site) => site.owner === 'player').map((site) => site.name),
    ...info.seats.filter((seat) => seat.oath === 'player').map((seat) => seat.name),
  ];
  const priority = (item: Senses['news'][number]) => {
    if (
      (item.morale && (!item.hero || item.owner === 'player')) ||
      (item.politics === 'appeal' && item.text.includes('asks you')) ||
      /Ice cracking|River floods|Move clear|your squads|You lost/i.test(item.text) ||
      holdings.some(
        (place) =>
          item.text.includes(place) &&
          /raid|bandits|wraith|blight|siege|gate|fell|climbed|sallies/i.test(item.text),
      )
    )
      return 3;
    if (
      /Bandit raid on|Bandits (ride|burned)|barrows stir|Ash wraiths leave|Ash storm|Stay within 6|sallies|is broken|climbed the wall/.test(
        item.text,
      )
    )
      return 2;
    return item.rumour ? 1 : 0;
  };
  const recent = [];
  for (let index = news.length - 1; index >= 0; index--) {
    const item = news[index];
    if (item.tick <= info.tick - 7) break;
    if (
      item.side !== 'enemy' &&
      (item.world ||
        item.parley ||
        item.rumour ||
        item.morale ||
        item.hero ||
        item.politics === 'appeal')
    )
      recent.push(item);
  }
  return recent.sort((left, right) => priority(right) - priority(left)).slice(0, 2);
}

export function travel(seconds: number) {
  if (seconds < 10) return 'a few seconds';
  if (seconds < 50) return `about ${Math.round(seconds / 5) * 5} seconds`;
  if (seconds < 75) return 'about a minute';
  if (seconds < 105) return 'about a minute and a half';
  return `about ${Math.round(seconds / 60)} minutes`;
}

export function voteNews(before: Senses, after: Senses) {
  const changes = after.seats.filter((seat, index) => seat.oath !== before.seats[index].oath);
  if (!changes.length) return '';
  if (changes.length > 2) {
    return (['player', 'enemy', 'neutral'] as const)
      .map((side) => {
        const towns = changes.filter((seat) => seat.oath === side).map((seat) => seat.name);
        const label = { player: 'You', enemy: 'Veyra', neutral: 'Free' }[side];
        return towns.length ? `${label}: ${towns.join(', ')}` : '';
      })
      .filter(Boolean)
      .join(' · ');
  }
  return changes
    .map((seat) => {
      if (seat.oath === 'neutral') return `${seat.name} is free`;
      const who = seat.oath === 'player' ? 'you' : 'Veyra';
      return `${seat.name} chose ${who}${forced(seat) ? ' under guard' : ' freely'}`;
    })
    .join(' · ');
}

export function veyraLine(before: Senses, after: Senses, last: number) {
  if (after.tick - last < 60 || after.winner) return '';
  if (after.fear === 'player' && before.fear !== after.fear) {
    const sworn = count(after.seats, 'enemy');
    if (sworn === 5) return 'All five houses fly my colors. Can you turn even one?';
    if (sworn === 4) {
      const last = after.seats.find((seat) => seat.oath !== 'enemy')!;
      return `Four stand with me. Only ${last.name} holds out.`;
    }
    return 'Three stand with me. Now the others fear me.';
  }
  if (after.realm.broken > before.realm.broken && before.realm.promise) {
    const town = after.seats.find((seat) => seat.id === before.realm.promise?.place);
    if (town) return `${town.name} told me your grain never came.`;
  }
  if (after.tick === 480) return 'The flood is over. Even your keep can fall now.';
  if (after.tick === 960) return 'No one needs your bridges on the ice.';
  const lost = after.seats.find(
    (seat, index) => seat.oath === 'player' && before.seats[index].oath === 'enemy',
  );
  if (lost) return `I thought ${lost.name} was mine.`;
  if (before.rivalKeep === WALL && after.rivalKeep !== null && after.rivalKeep < WALL)
    return 'You shook my walls. They still stand.';
  if (!count(before.seats, 'player') && count(after.seats, 'player'))
    return 'Your first oath. Can you keep it until the thaw?';
  return '';
}

export function townProgress(info: Senses, seat: Seat) {
  const vote = decisionAt(info.tick, info.seats, seat, 'player');
  if (seat.guard === 'player' && seat.willing === 'player') return 'Free to leave';
  if (seat.taking === 'player' && vote === null) {
    if (seat.id === 'redreach') return `Patrol ${seat.seconds}/${DEED_TIME}s`;
    if (seat.id === 'saltmere' && seat.drill) return `Drill ${seat.drill}/${DEED_TIME}s`;
  }
  if (seat.guard === 'player') return 'Keep a guard';
  if (seat.oath === 'player') return '';
  if (vote !== null && seat.favor >= OATH_FAVOR && !forced(seat))
    return `Vote ${clock(Math.max(info.tick + 1, vote))}`;
  if (seat.seconds) {
    const left = guardTime(info.tick) - seat.seconds;
    return left > 0
      ? `Hold ${left}s`
      : `Vote ${clock(assembly(info.tick, info.seats, seat, 'player'))}`;
  }
  return '';
}

export function guardPost(info: Senses, selected: string[]) {
  const group = info.own.filter((unit) => selected.includes(unit.id));
  if (group.length < 2) return;
  for (const seat of info.seats) {
    if (seat.taking !== 'player' || seat.willing === 'player') continue;
    const here = group.filter((unit) => distance(unit, seat) < 4.5);
    if (here.length >= 2) {
      const guard = here.reduce((best, unit) => (unit.hp > best.hp ? unit : best));
      return { seat, guard };
    }
  }
}

const cue = (text: string, target = '') => ({ text, target });

export function fightReport(info: Senses, selected: string[]) {
  const { tick, shots, own, foes } = info;
  const ram = shots.find((shot) => shot.ram && shot.keepDamage);
  if (ram) {
    const home = ram.side === 'enemy';
    const fort = home ? info.siege?.home : info.siege?.rival;
    const keep = home ? 'Dawn Keep' : 'Dusk Keep';
    const target = fort && !distance(ram.to, fort.gate) ? `the gate at ${keep}` : keep;
    const damage = shots.reduce(
      (sum, shot) =>
        sum +
        (shot.ram && shot.side === ram.side && !distance(shot.to, ram.to) ? shot.keepDamage! : 0),
      0,
    );
    return {
      pos: ram.to,
      label: keep,
      text: `Rams struck ${target} for ${Math.ceil(damage)}. ${home ? 'Send squads home.' : 'Protect your rams.'}`,
    };
  }
  const siege = shots.find((shot) => shot.side === 'enemy' && !distance(shot.to, keeps.player));
  if (siege)
    return {
      pos: siege.to,
      label: 'Dawn Keep',
      text: 'Dawn Keep is under attack. Send help home.',
    };
  const wounded = own.filter((unit) => tick - unit.hit <= 3);
  const engaged = wounded.length ? wounded : own.filter((unit) => unit.fired === tick);
  const lead = engaged.sort(
    (left, right) =>
      Number(selected.includes(right.id)) - Number(selected.includes(left.id)) ||
      left.hp - right.hp,
  )[0];
  if (!lead) {
    if (!shots.length) return;
    return {
      pos: shots[0].to,
      label: 'Last clash',
      text: 'Find the fight to see where the blows landed.',
    };
  }
  const leader = info.realm.captains?.[lead.army];
  const name = leader?.name ?? captains[lead.army].name;
  const withdrawal = leader && unavailable(leader, tick);
  if (withdrawal) return { pos: lead, label: name, text: withdrawal };
  const friends = own.filter((unit) => distance(unit, lead) < 14);
  const nearby = foes.filter((unit) => distance(unit, lead) < 14);
  const label = nearby.length
    ? `${name} · ${friends.length} against ${nearby.length} in sight`
    : name;
  const warning = nearby.find((foe) => counters(foe.kind, lead.kind));
  const prey = nearby.find((foe) => counters(lead.kind, foe.kind));
  const unit = troops[lead.kind].name;
  const text =
    lead.stance === 'back'
      ? `${name}: Our ${unit} are fighting their way home.`
      : healthPercent(lead) <= 40 && selected.includes(lead.id)
        ? `${name}: ${unit} at ${Math.ceil(lead.hp)} health. Press F${lead.army === 2 && !lead.repeat && !info.trained ? ' twice' : ''} to fall back.`
        : warning
          ? `${name}: Their ${troops[warning.kind].name} beat our ${unit}.`
          : prey
            ? `${name}: Our ${unit} beat their ${troops[prey.kind].name}.`
            : `${name}: ${unit} at ${Math.ceil(lead.hp)} health. Hold Tab to slow the fight.`;
  return { pos: lead, label, text };
}

export function fieldAdvice(info: Senses) {
  const { tick, realm, seats, own } = info;
  if (realm.promise && realm.food < 30 && realm.gold >= 25)
    return cue(
      `Buy grain in Supplies before your promise falls due at ${clock(realm.promise.due)}.`,
      '#stores',
    );
  if (tick >= THAW - 30) {
    const ours = count(seats, 'player');
    const theirs = count(seats, 'enemy');
    if (ours !== theirs)
      return cue(
        `${ours > theirs ? 'You lead' : 'Veyra leads'} by ${Math.abs(ours - theirs)}. ${info.villages ? warGoal : 'The most oaths at the thaw wins the crown.'}`,
      );
    if (realm.word !== info.word)
      return cue(`Oaths are tied. ${realm.word > info.word ? 'You lead' : 'Veyra leads'} on Word.`);
    return cue('Oaths and Word are tied. Keep health counts next.');
  }
  if (realm.mill === 0 && realm.gold >= 45)
    return cue('Your mill has fallen. Rebuild it for 45 gold in Supplies.', '#stores');
  if (realm.food < 20 && realm.gold >= 25)
    return cue('Food is low. Open Supplies to buy grain.', '#stores');
  if (tick >= 930 && tick < 960) return cue('Frost is coming. Reach a fire before winter.');
  if (tick >= 450 && tick < 480) return cue('The river will fall when summer comes.');
  if (tick >= 960) {
    const cold = own.find(
      (unit) =>
        healthPercent(unit) < 60 &&
        unit.stance !== 'back' &&
        !shelter(unit, 'player', realm.mill, seats),
    );
    if (cold)
      return cue(
        `${(realm.captains ?? captains)[cold.army].name} has wounded troops in the cold. Reach a fire or fall back.`,
        `[data-army="${cold.army}"]`,
      );
  }
  const close = seats.find(
    (seat) =>
      seat.oath !== 'player' &&
      !forced(seat) &&
      seat.hearings.player.proof &&
      seat.favor < OATH_FAVOR &&
      seat.favor >= OATH_FAVOR - 3,
  );
  if (close && realm.food >= 80 + (realm.promise ? 30 : 0))
    return cue(
      `${close.name} needs ${OATH_FAVOR - close.favor} more favor. Share the harvest in Supplies for 3.`,
      '#stores',
    );
  if (realm.food >= capacity(realm, 'food') && realm.gold >= 500 && own.length < 12)
    return cue(
      info.villages
        ? 'Gold and food are full. Pick a captain to recruit a squad.'
        : 'Both stores are full. Pick a captain to recruit a squad.',
    );
  if (
    realm.food >= 40 + (realm.promise ? 30 : 0) &&
    !realm.reserve &&
    tick < 960 &&
    !seats[4].hearings.player.proof
  )
    return cue('Store 40 food in Supplies to win Taren’s trust.', '#stores');
  if (realm.food >= capacity(realm, 'food') && seats.some((seat) => seat.favor < 16))
    return cue('Food is full. Share 80 food for 3 favor in Supplies.', '#stores');
  if (info.fear === 'player')
    return cue(`Veyra has ${count(seats, 'enemy')} oaths. Your gifts count twice.`);
  if (info.fear === 'enemy')
    return cue(`You have ${count(seats, 'player')} oaths. Veyra’s gifts count twice.`);
  return cue(
    [
      'Spring · Cross at the two fords.',
      'Summer · See farther and harvest twice as much.',
      'Winter · Cross the ice but stay near a fire.',
    ][Math.floor(tick / 480)],
  );
}

export function springAdvice(info: Senses, army: number, court: string, ordered: boolean) {
  const { realm, seats, own, tick } = info;
  const [road, mill] = seats;
  const town = (seat: Seat) => `#oaths [data-court="${seat.id}"]`;
  const onWay = (seat: Seat) => own.some((unit) => distance(unit.goal, seat) < 4.5);
  const send = '#court [data-act="send"]';
  if (court) {
    if (court === road.id && !road.hearings.player.proof && army >= 0 && !onWay(road))
      return cue('Choose Patrol the road to earn Oran’s trust.', send);
    if (court === mill.id && !mill.hearings.player.proof && !realm.promise && realm.mill)
      return cue('Promise grain to earn Ilyen’s trust.', '#court [data-deal="pledge"]');
    if (court === mill.id && army === 1 && !onWay(mill))
      return cue('Choose Defend Elderfen to guard the mill road.', send);
    return cue('A free oath lasts even when your army leaves.');
  }
  if (!ordered && army < 0)
    return cue(
      info.villages ? `${warGoal} Pick Bran.` : 'Pick Bran to start winning three oaths.',
      '[data-army="0"]',
    );
  if (!ordered)
    return cue('Click Redreach to hear what Oran wants.', '#towns [data-court="redreach"]');
  if (realm.promise && realm.food < 30 && realm.gold >= 25)
    return cue('Buy grain in Supplies before you break your promise.', '#stores');
  if (realm.food < 20) return cue('Food is low. Open Supplies to buy grain.', '#stores');
  if (tick < 120 && onWay(road) && !road.hearings.player.proof) {
    const call = info.calls.find((item) => item.place === road.id && item.need === 'food');
    if (call && realm.food >= 15 && road.favor < OATH_FAVOR)
      return cue(
        'Send Redreach 15 food to help your patrol win favor.',
        `[data-answer="${call.id}"]`,
      );
    if (road.seconds)
      return cue(`Guard the road for ${DEED_TIME - road.seconds}s more to earn Oran’s trust.`);
    return cue('Hold Redreach alone for 20 seconds to earn Oran’s trust.');
  }
  if (tick < 120 && road.hearings.player.proof && road.favor < OATH_FAVOR && !realm.promise)
    return cue(`Oran needs ${OATH_FAVOR - road.favor} more favor to swear freely.`, town(road));
  if (realm.promise) {
    const seat = seats.find((site) => site.id === realm.promise!.place)!;
    return cue(`Keep 30 food for ${seat.name} until ${clock(realm.promise.due)}.`);
  }
  if (!mill.hearings.player.proof && realm.mill && realm.food >= 30 && tick < 265)
    return cue('Open Elderfen to pledge grain before the 5:00 vote.', town(mill));
  if (!onWay(mill) && own.some((unit) => unit.army === 1 && distance(unit, unit.goal) < 1))
    return army === 1
      ? cue('Send Nessa to guard Elderfen before the vote.', town(mill))
      : cue('Pick Nessa to guard Elderfen before the vote.', '[data-army="1"]');
  if (tick < 300 && mill.hearings.player.proof && mill.favor < OATH_FAVOR)
    return cue(`Elderfen needs ${OATH_FAVOR - mill.favor} more favor for a free oath.`, town(mill));
  if (!realm.reserve && realm.food >= 40)
    return cue('Store 40 food in Supplies to win Taren’s trust.', '#stores');
  return cue('Elderfen and Saltmere vote at 5:00, but a third oath waits for summer.');
}
