import type { Senses } from '../brain';
import { patientPace, warGoal } from './year-chronicle';
import { parleyRules } from '../sim/parley';
import { loyaltyRules, mood, unavailable } from '../sim/loyalty';
import { courtYield, politics, type Appeal } from '../sim/politics';
import { rulers } from '../sim/courts';
import { capacity, recruitReason, upkeep } from '../sim/keep';
import { fieldXP, lord, rank, traits, veteran, type Captain } from '../sim/captains';
import { baseKinds, healthPercent, type Troop } from '../sim/troops';
import { spyRules } from '../sim/spies';
import { spyCard } from './year-intelligence';
import { houseCard } from './year-houses';
import { worldLabel } from '../sim/world';
import {
  claimTime,
  improvement,
  improveReason,
  fastRaid,
  stewardAt,
  production,
  raidTime,
  villageYield,
  type Village,
} from '../sim/holdings';
import type { Ending } from '../brain/story/story';
import { fightReport, guardPost } from './year-advice';
import { effigy } from './year-faces';
import type { EventView } from './year-events';
import {
  captains,
  assembly,
  clock,
  count,
  decisionAt,
  disposition,
  escort,
  forced,
  kinds,
  raiseReason,
  guardTime,
  OATH_FAVOR,
  type finalCouncil,
  type Pace,
  season,
  seasons,
  spoils,
  stand,
  title,
  troops,
  type Seat,
  type Spoil,
} from '../sim/year';

const crests = [
  'M22 22L32 9L42 22L37 37L27 37Z',
  'M32 8L18 31H28V40H36V31H46Z',
  'M32 7L46 24L32 40L18 24Z',
  'M14 25Q21 14 32 25T50 25L47 34Q39 42 32 34T16 34Z',
  'M13 27L24 10L32 24L40 10L51 27L32 40Z',
];
export const benefits = {
  redreach: [
    `◉ +${politics.watch}`,
    `Watch: +${politics.watch} sight at Redreach and its villages`,
  ],
  elderfen: [`♣ +${politics.yieldBonus * 100}%`, `Woods yield ${politics.yieldBonus * 100}% more`],
  glasscourt: [
    `⇄ +${politics.marketBonus * 100}%`,
    `Market trades buy ${politics.marketBonus * 100}% more`,
  ],
  saltmere: [
    `◆ +${politics.yieldBonus * 100}%`,
    `Quarries yield ${politics.yieldBonus * 100}% more`,
  ],
  highmere: [
    `⚘ +${politics.harvest.food}/${politics.harvest.interval}s`,
    `+${politics.harvest.food} food every ${politics.harvest.interval}s`,
  ],
};
export function rivalry(seat: Seat) {
  const rival = politics.rivals[seat.id];
  const { oaths, interval, loss } = politics.jealousy;
  return rival
    ? `⚔ ${rulers[rival].realm}: lose 1 favor there per ${politics.divisor} gained here`
    : `Jealous of ${oaths}+ oaths: −${loss} favor every ${interval}s`;
}
export function appealText(call: Appeal, tick: number) {
  return `${call.need === 'defend' ? 'Defend' : 'Avenge'} ${call.village} · ${call.expires - tick}s`;
}
export function courtMemories(info: Senses, seat: Seat) {
  return (info.courtMemory?.[seat.id] ?? [])
    .map(({ tick, side, deed, village }) => {
      const action = {
        gift: 'sent a gift',
        lie: 'lied',
        'broken promise': 'broke a promise',
        'broken truce': 'broke a truce',
        'broken share': 'broke a court share',
        defended: 'defended',
        avenged: 'avenged',
        raided: 'raided',
      }[deed];
      return `${clock(tick)} · ${title(side)} ${action}${village ? ` ${village}` : ''}`;
    })
    .reverse();
}
function politicsCard(info: Senses, seat: Seat, selected: string[]) {
  const { tribute, goods } = politics;
  const calls = info.calls
    .filter((call) => call.place === seat.id)
    .map(
      (call) =>
        `<button data-answer="${call.id}">${call.need} · ${call.expires - info.tick}s<small>${callText(info, call)}</small></button>`,
    );
  const appeals = info
    .appeals!.filter((call) => call.place === seat.id)
    .map((call) => {
      const site = info.villages!.find((site) => site.name === call.village)!;
      const reward = politics[call.need];
      return call.need === 'defend'
        ? `<button data-defend="${site.id}" ${!selected.length || site.burnedUntil > info.tick ? 'disabled' : ''}>${appealText(call, info.tick)}<small>${site.burnedUntil > info.tick ? 'Burned' : selected.length ? 'Send to hold' : 'Pick an army'} · +${reward.favor} favor</small></button>`
        : `<div>${appealText(call, info.tick)}<br>Burn a village Veyra holds: +${reward.favor} favor, +${reward.word} Word.</div>`;
    });
  const memory = courtMemories(info, seat)
    .map((line) => `<div>${line}</div>`)
    .join('');
  const amount =
    goods[seat.id] === 'gold'
      ? `${tribute.gold + tribute.goods} gold`
      : `${tribute.gold} gold + ${tribute.goods} ${goods[seat.id]}`;
  return `<section class="politics"><b class="${seat.oath}">${benefits[seat.id][1]} · ${title(seat.oath)}</b>
    <div class="rivalry">${rivalry(seat)}</div><div>Summer & winter tribute: ${amount}</div>
    ${appeals.join('')}${calls.join('')}${memory ? `<div class="court-memory">${memory}</div>` : ''}</section>`;
}
export function worldLine(info: Senses) {
  const { next, raid, wagon, rain, blizzard } = info.world!;
  const site = info.villages?.find((village) => village.id === raid?.target);
  const label =
    next?.kind === 'raid' && site
      ? `Bandit raid on ${site.name}`
      : next && worldLabel(next, info.seats);
  const upcoming = next ? `${label} in ${clock(next.start - info.tick)}` : 'No more departures';
  return [
    wagon && 'Caravan on the road',
    raid?.units.length && (site ? `Raid on ${site.name}` : 'Bandit raid'),
    rain && 'Rain',
    blizzard && 'Blizzard',
    `Next · ${upcoming}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function oaths(info: Senses, pace?: Pace) {
  const ours = count(info.seats, 'player'),
    theirs = count(info.seats, 'enemy');
  const courts = info.seats.map((seat, index) => {
    const mark = politics.rivals[seat.id] ? `<i class="rivalry">⚔</i>` : '';
    const label = info.villages ? `${benefits[seat.id][1]} · ${rivalry(seat)}` : stand(seat);
    const badge = info.villages ? `${mark}<small>${benefits[seat.id][0]}</small>` : '';
    return `<button data-court="${seat.id}" class="${seat.oath}" title="${title(seat.oath)} · ${label}"><svg viewBox="0 0 64 56" aria-hidden="true"><path d="M10 5H54V26Q53 41 32 53Q11 41 10 26Z" fill="currentColor"/><path d="${crests[index]}" fill="#173134"/></svg>${seat.name}${badge}</button>`;
  });
  const rival = `<strong class="enemy">${(info.villages ? theirs > ours : theirs >= 3) ? '♛ ' : ''}Veyra · ${pace ?? theirs}</strong>`;
  const { truce, share } = info.parley ?? {};
  const offer = info.parley?.open.find((item) => item.side === 'enemy');
  const active = [
    offer && `Offer ${offer.expires - info.tick}s · V`,
    truce && `Truce ${truce.until - info.tick}s`,
    share && `Share ${share.until - info.tick}s`,
  ].filter(Boolean);
  const button = `<button data-act="parley" title="Parley with Veyra (V)" aria-keyshortcuts="V">${rival}<small>${theirs} ${theirs === 1 ? 'oath' : 'oaths'} · ${active.join('<br>') || 'Parley · V'}</small></button>`;
  return `<strong class="player">${(info.villages ? ours > theirs : ours >= 3) ? '♛ ' : ''}You · ${ours}</strong>${courts.join('')}${info.parley ? button : rival}`;
}
export function progress(leader: Captain) {
  const { xp, specialty } = leader;
  const next = xp < veteran ? `/${veteran}` : fieldXP(leader) < lord ? `/${lord}` : '';
  return `${rank(xp)} · ${fieldXP(leader)}${next} XP${specialty ? ` · ${specialty}` : ''}`;
}
export function role(kind: Troop, base: boolean) {
  const stats = troops[kind];
  if (kind === 'ram') return base ? 'Gates & keeps only' : 'Keeps only · ×4';
  if (kind === 'scout') return 'Extra sight · No attack';
  if (!stats.beats) return '60% damage';
  return `Beat ${troops[stats.beats].name}${base && 'also' in stats ? ` & ${troops[stats.also].name}` : ''}`;
}
export function roster(info: Senses, army: number, selected: string[]) {
  return captains
    .map((captain, index) => {
      const group = info.own.filter((unit) => unit.army === index);
      const stopped = group.find((unit) => unit.caution === -1);
      const waiting = stopped
        ? `Outnumbered. Repeat ${stopped.stance === 'hold' ? 'H' : 'P'} to go on.`
        : group.some((unit) => unit.repeat)
          ? 'Press F again to retreat.'
          : '';
      const hurt = group.some((unit) => unit.hit >= info.tick - 2);
      const trait =
        index === 2 && info.trained ? 'Learned to fall back on one order.' : captain.trait;
      const leader = info.realm.captains?.[index];
      const growth = leader
        ? `<small class="rank" title="${leader.lastDeed || 'No deed yet'}">${progress(leader)}</small>`
        : '';
      const benefit = leader?.specialty
        ? traits[leader.specialty]
        : `At ${veteran} XP, deeds decide a second trait.`;
      const detail = leader
        ? `title="${trait} ${benefit} ${leader.inherited ? `XP starts fresh. Hunter and Shield take ${veteran} XP this war. ` : ''}At ${lord} XP the army deals 10% more damage, resists routs and keeps its Lord next year."`
        : '';
      const status = leader && unavailable(leader, info.tick);
      const card = `<button data-army="${index}" ${detail} aria-pressed="${army === index}" class="${waiting || hurt || status ? 'clash' : ''}">${effigy(6 + index, waiting || hurt || !group.length ? -1 : army === index ? 1 : 0)}<small>${index + 1} · ${captain.nature}</small><b>${captain.name} <em>${group.length}</em></b>${growth}<span>${status || (group.length ? waiting || trait : 'Recruit at Dawn Keep.')}</span><div class="vitals">${group.map((unit) => `<i style="--life:${healthPercent(unit)}%" class="${selected.includes(unit.id) ? 'chosen' : ''}"></i>`).join('')}</div></button>`;
      if (!leader) return card;
      const { max, min, loyal, reward } = loyaltyRules;
      const word =
        leader.loyalty === min ? 'refusing' : leader.loyalty >= loyal ? 'loyal' : mood(leader);
      const wait = leader.rewardAt - info.tick;
      const disabled =
        wait > 0 ||
        leader.loyalty === max ||
        leader.asideUntil > info.tick ||
        info.realm.gold < reward.gold;
      return `<section class="captain-card">${card}
        <div class="resolve ${leader.loyalty <= loyaltyRules.wavering ? 'enemy' : 'player'}"><meter aria-label="${leader.name} loyalty" min="${min}" max="${max}" value="${leader.loyalty}"></meter>${word}</div>
        <div class="cause">${leader.reason}</div>
        <button data-reward="${index}" title="Reward ${leader.name} · +${loyaltyRules.change} loyalty every ${reward.cooldown}s" ${disabled ? 'disabled' : ''}>Reward · ${reward.gold} gold${wait > 0 ? ` · ${wait}s` : ''}</button></section>`;
    })
    .join('');
}
export function commands(info: Senses, army: number, selected: string[], raising: boolean) {
  const units = info.own.filter((unit) => unit.army === army);
  const chosen = units.filter((unit) => selected.includes(unit.id));
  const post = !raising && guardPost(info, selected);
  const find = chosen.length ? `${captains[army].name} · ${chosen.length}` : 'Dawn Keep';
  const recruit = (kind: Troop) => {
    const cost = troops[kind];
    const extra = (['timber', 'stone'] as const)
      .filter((key) => cost[key])
      .map((key) => `${cost[key]} ${key}`)
      .join(' + ');
    const lock = recruitReason(info.realm, info.tick, kind);
    const reason = info.villages && raiseReason(info.realm, info.own, info.tick, kind);
    const price = info.villages
      ? `<small>${cost.gold} gold · ${cost.food} food</small>${extra ? `<small>${extra}</small>` : ''}`
      : '';
    const icon = info.villages ? `<i style="--column:${baseKinds.indexOf(kind)}"></i>` : '';
    return `<button data-raise="${kind}" ${reason ? `disabled title="${reason}"` : ''}>${icon}${cost.name}${price}<small>${role(kind, !!info.villages)}</small>${lock ? `<small>${lock.split('.')[0]} · K</small>` : ''}</button>`;
  };
  return `<header><button data-act="locate" title="Find ${find} on the map">${find} ↗</button>${post ? `<button data-act="guard" title="Keep one squad at ${post.seat.name} and select the rest">Leave one guard</button>` : ''}<button data-act="raise">${raising ? 'Orders' : `Recruit · ${info.own.length}/12`}</button></header>${
    raising
      ? `${info.villages ? '' : '<p>40 gold and 20 food per squad at your keep.</p>'}<div class="raise">${(info.villages ? baseKinds : kinds).map(recruit).join('')}</div>`
      : `<div class="squads">${units.map((unit) => `<button data-unit="${unit.id}" title="${role(unit.kind, !!info.villages)}" aria-pressed="${selected.includes(unit.id)}">${troops[unit.kind].name} ${Math.ceil(unit.hp)}</button>`).join('') || 'Recruit to rebuild this army.'}</div><div class="stances">${(['hold', 'press', 'back'] as const).map((stance, index) => `<button data-stance="${stance}" ${chosen.length ? '' : 'disabled'} aria-pressed="${!!chosen.length && chosen.every((unit) => unit.stance === stance)}" title="${['Shoot without chasing', 'Chase foes in sight', 'Fight on the way home'][index]}">${['H · Hold', 'P · Press', 'F · Fall back'][index]}</button>`).join('')}</div>`
  }`;
}
export function villageCard(info: Senses, site: Village, selected: string[], army = -1) {
  const court = info.seats.find((seat) => seat.id === site.region)!;
  const reason = improveReason(site, info.realm, info.tick, 'player');
  const burned = site.burnedUntil > info.tick;
  const steward = stewardAt(site, info.own, info.realm);
  const raider = info.own.some(
    (unit) => selected.includes(unit.id) && info.realm.captains![unit.army].specialty === 'Raider',
  );
  const levy =
    army < 0 ? 'Pick a captain first.' : raiseReason(info.realm, info.own, info.tick, 'levy');
  const yieldLine = seasons
    .map((name) => {
      const text = `${name} ${Math.floor(villageYield(site, name, steward) * courtYield(site, info.seats))}`;
      return name === season(info.tick) ? `<b>${text}</b>` : text;
    })
    .join(' · ');
  const progress = site.raidSeconds
    ? `Raiding · ${site.raidSeconds}/${site.raidLimit}s`
    : site.seconds
      ? `Claiming · ${site.seconds}/${claimTime(site)}s`
      : '';
  const instructions = burned
    ? 'No yield or claims until the fires die.'
    : site.owner === 'player'
      ? 'Leave a squad here to prevent raids.'
      : `Hold alone for ${claimTime(site)}s to claim. A rival resets the count.`;
  return `<button class="dismiss" data-act="close" aria-label="Close village">×</button>
    <small>${court.name} · ${site.kind} · Level ${site.level}</small><h2>${site.name}</h2>
    <strong class="${site.owner}">Owner: ${title(site.owner)}</strong>
    <p>${production[site.kind].resource} every 15s${steward ? ' · Steward +20%' : ''}<br>${yieldLine}</p>
    <div>${instructions} ${progress ? `<b class="${site.taking}">${progress}</b>` : ''}</div>
    <button data-act="send" ${selected.length ? '' : 'disabled'}>Send to hold <small>${selected.length ? `${selected.length} selected` : 'Pick an army'}</small></button>
    ${site.owner === 'enemy' ? `<button data-act="raid" ${selected.length ? '' : 'disabled'}>Raid on Press <small>Burn in ${raider ? fastRaid : raidTime}s if undefended</small></button>` : ''}
    ${site.owner === 'player' && site.level === 2 ? `<button data-raise="levy" data-place="${site.id}" ${levy ? 'disabled' : ''}>Raise Levies here <small>${troops.levy.gold} gold · ${troops.levy.food} food · ${levy ?? captains[army].name}</small></button>` : ''}
    <button data-act="improve" ${reason ? 'disabled' : ''}>Improve <small>${improvement.timber} timber · ${improvement.stone} stone</small></button>
    <footer>${reason ?? 'Level 2 produces 50% more.'}</footer>`;
}
export function audience(
  info: Senses,
  seat: Seat,
  selected: string[],
  event?: EventView,
  spoken?: string,
) {
  const index = info.seats.indexOf(seat);
  const realm = info.realm;
  const ready = Math.max(0, realm.ready - info.tick);
  const local = event?.running && event.place === seat.id ? event.kind : undefined;
  const bonus = (info.fear === 'player' ? 2 : 1) * (local === 'fair' ? 1.5 : 1);
  const relief =
    local === 'famine'
      ? `<button data-deal="send_food" data-post="${seat.id}" ${realm.food < 80 || seat.favor >= 16 ? 'disabled' : ''}>Send 80 food <small>${seat.favor >= 16 ? 'Full favor' : realm.food < 80 ? `Need ${Math.ceil(80 - realm.food)} more food` : `+${Math.min(5, 16 - seat.favor)} favor`}</small></button>`
      : '';
  const opens = assembly(info.tick, info.seats, seat, 'player');
  const hearing = seat.hearings.player;
  const march = {
    redreach: 'Patrol the road',
    elderfen: 'Defend Elderfen',
    glasscourt: 'March to Glasscourt',
    saltmere: 'Drill at the gates',
    highmere: 'Guard the stores',
  }[seat.id];
  const promise = {
    redreach: 'Feed the patrol',
    elderfen: 'Deliver mill grain',
    glasscourt: hearing.pledges ? 'Keep a second promise' : 'Pledge grain to Sava',
    saltmere: 'Feed the wounded',
    highmere: 'Pledge winter grain',
  }[seat.id];
  const pledge = `<button data-deal="pledge" ${realm.promise || info.tick > 1410 ? 'disabled' : ''}>${promise}<small>30 food in 30s · +2 Word</small></button>`;
  const vote = decisionAt(info.tick, info.seats, seat, 'player');
  const status = disposition(seat, 'player');
  const stages = ['Cold', 'Listening', 'Leaning', 'Sworn'];
  const steps = stages
    .map(
      (label, number) =>
        `<span class="${number <= stages.indexOf(status) ? 'reached' : ''}" ${label === status ? 'aria-current="step"' : ''}>${label}</span>`,
    )
    .join('');
  const verdict =
    seat.guard === 'player'
      ? seat.willing === 'player'
        ? 'My oath will stand if your guard leaves.'
        : 'Leave a guard here to keep this oath.'
      : seat.oath === 'player'
        ? 'This oath holds without a guard.'
        : seat.guard === 'enemy'
          ? 'Drive Veyra’s guard out first.'
          : vote === null
            ? `Earn a deed and +${OATH_FAVOR} favor for a free oath.`
            : seat.favor < OATH_FAVOR
              ? `Deed done. Earn ${OATH_FAVOR - seat.favor} more favor.`
              : `Free oath in ${Math.max(1, vote - info.tick)}s if favor stays at +${OATH_FAVOR} or more.`;
  const favor =
    realm.gold < 30
      ? 'bread'
      : realm.word >= 4 && realm.gold >= 50 && seat.favor < 0
        ? 'feast'
        : 'gift';
  const offer = { gift: 'Gift · 30 gold', bread: 'Bread · 15 gold', feast: 'Feast · 50 gold' }[
    favor
  ];
  const gain = { gift: 4, bread: 2, feast: 8 }[favor];
  const duty =
    seat.id === 'highmere' && info.tick < 960 && realm.reserve < 180 && !hearing.proof
      ? '<button data-deal="store">Store 40 food <small>60 in winter</small></button>'
      : seat.id === 'elderfen' && realm.mill < 100
        ? '<button data-deal="mill">Rebuild the mill <small>45 gold</small></button>'
        : seat.id === 'redreach' && escort(info.own, seat) && realm.tower !== seat.id
          ? '<button data-deal="tower">Watch the road <small>60 gold</small></button>'
          : pledge;
  const pitch =
    seat.id === 'highmere' && !hearing.proof && duty !== pledge
      ? pledge
      : seat.oath === 'enemy' && hearing.proof && realm.word && !realm.lied
        ? `<button data-deal="lie">Tell a great lie <small>Spend ${realm.word} Word once</small></button>`
        : `<button data-deal="${favor}" ${ready || realm.gold < 15 || seat.favor >= 16 ? 'disabled' : ''}>${offer}<small>${ready ? `Wait ${ready}s` : `+${gain * bonus} favor`}</small></button>`;
  return `<button class="dismiss" data-act="close" aria-label="Close court">×</button>
    <header>${effigy(index, forced(seat) ? -1 : seat.favor)}<div><small>${seat.name} · ${seat.favor > 0 ? '+' : ''}${seat.favor} favor</small><h2>${seat.ruler}</h2><strong class="${seat.oath}">${seat.oath === 'neutral' ? 'No oath yet' : `Oath: ${title(seat.oath)}${forced(seat) ? ' by force' : ' by choice'}`}</strong></div></header>
    <div class="hearing">${steps}</div>
    ${info.knowledge ? spyCard(info, seat.id) : ''}
    ${info.villages ? politicsCard(info, seat, selected) : ''}
    ${info.houses ? houseCard(info, seat) : ''}
    <p>${spoken ? `<small class="spoken">spoken</small> ${spoken.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}` : stand(seat)}</p>
    <button data-act="send" ${selected.length ? '' : 'disabled'}>${march} <small>${selected.length ? `${selected.length} ${selected.length === 1 ? 'squad' : 'squads'}` : 'Pick an army'}</small></button>
    ${relief}${duty}${pitch}
    <footer>${opens > info.tick ? `Vote at ${clock(opens)}. ` : ''}${verdict}${seat.oath === 'neutral' && vote === null ? ` Or hold alone for ${guardTime(info.tick)}s to take it by force.` : ''}</footer>`;
}
export function supplies(info: Senses, court: string, event?: EventView) {
  const { realm, bridge, tick } = info;
  const warning = event?.kind === 'flood' && !event.running;
  const nearby = info.seats.filter((seat) => escort(info.own, seat) && realm.tower !== seat.id);
  const post = nearby.find((seat) => seat.id === court) ?? nearby[0];
  return `<button class="dismiss" data-act="close" aria-label="Close supplies">×</button><h2>Supplies</h2>
    <p>Mill · ${realm.mill}% health<br>Winter food · ${Math.floor(realm.reserve)} in store${realm.keep ? `<br>Food · ${Math.floor(realm.food)}/${capacity(realm, 'food')} · ${upkeep(info.own.length, tick >= 960)} eaten every 5s` : ''}</p>
    ${realm.keep ? '<button data-act="keep">Dawn Keep <small>K · Buildings and prices</small></button>' : ''}
    <button data-deal="grain">Buy 35 food <small>25 gold</small></button>
    ${
      realm.food >= 80
        ? `<footer>Share the harvest · 80 food for 3 favor</footer><div class="relief">${info.seats
            .filter((seat) => seat.favor < 16)
            .map(
              (seat) => `<button data-deal="relief" data-post="${seat.id}">${seat.name}</button>`,
            )
            .join('')}</div>`
        : ''
    }
    ${tick < 960 && realm.reserve < 180 ? '<button data-deal="store">Store 40 food <small>60 in winter</small></button>' : ''}
    ${realm.mill < 100 ? '<button data-deal="mill">Rebuild the mill <small>45 gold</small></button>' : ''}
    ${post ? `<button data-deal="tower" data-post="${post.id}">Watch ${post.name} <small>60 gold</small></button>` : '<p>Send a squad to a town to post a watchtower.</p>'}
    ${
      tick < 470
        ? `<footer>Bring a squad to a bridge to close it for a minute or repair it.</footer>${[
            -14, 14,
          ]
            .filter((crossing) => !bridge || bridge.crossing === crossing)
            .map(
              (crossing) =>
                `<button data-bridge="${crossing}"${warning ? ' disabled' : ''}>${bridge ? 'Mend' : 'Burn'} ${crossing < 0 ? 'north' : 'south'} bridge <small>${warning ? 'Wait for the flood' : `${bridge ? 25 : 45} gold`}</small></button>`,
            )
            .join('')}`
        : ''
    }`;
}
export function callText(info: Senses, call: Senses['calls'][number]) {
  const nearby = escort(
    info.own,
    info.seats.find((seat) => seat.id === call.place)!,
  );
  return {
    gold: 'Send 15 gold for 3 favor',
    food: 'Send 15 food for 3 favor',
    escort: nearby ? 'Show a guard for 4 favor' : 'Hire a guard · 20 gold for 2 favor',
    trade: 'Sell 15 food for 25 gold',
  }[call.need];
}
export function requests(info: Senses, fight: ReturnType<typeof fightReport>) {
  const { realm, seats, tick } = info;
  const name = (place: string) => seats.find((seat) => seat.id === place)!.name;
  const items: string[] = [];
  const { gold, word, duration } = loyaltyRules.sway;
  const offered = new Set<number>();
  for (const { captain } of info.foes) {
    if (!captain || captain.aside || captain.mood !== 'wavering' || offered.has(captain.army))
      continue;
    offered.add(captain.army);
    items.push(
      `<button data-sway="${captain.army}" ${realm.gold < gold || realm.word < word ? 'disabled' : ''}>Sway ${captain.name} · wavering<small>${gold} gold · ${word} Word<br>Stands aside for ${duration}s</small></button>`,
    );
  }
  if (realm.aid) {
    const space = realm.gold > 445 || realm.food > 345;
    items.push(
      `<button data-aid="${realm.aid}">${name(realm.aid)} offers aid <small>Take 55 gold and 55 food${space ? '. Spend first to make room.' : ''}</small></button>`,
    );
  }
  if (realm.promise)
    items.push(
      `<button data-court="${realm.promise.place}">30 food due · ${realm.promise.due - tick}s <small>${name(realm.promise.place)} · Keep enough food</small></button>`,
    );
  if (fight)
    items.push(
      `<button class="clash" data-act="fight">Find the fight ↗<small>${fight.label}</small></button>`,
    );
  for (const call of info.appeals ?? [])
    items.push(
      `<button data-court="${call.place}">${appealText(call, tick)}<small>${name(call.place)} · ${call.need === 'defend' ? 'Drive them off or retake it' : 'Burn a village Veyra holds'}</small></button>`,
    );
  for (const call of info.calls) {
    const text = callText(info, call);
    items.push(
      `<button data-answer="${call.id}">${name(call.place)} · ${call.expires - tick}s<small>${text}</small></button>`,
    );
  }
  return items.slice(0, 3).join('');
}
export function ceremony(
  info: Senses,
  stage: number,
  spoil: Spoil | null,
  record: ReturnType<typeof finalCouncil>,
  memory?: Senses,
  story?: Ending,
  lesson = '',
) {
  const seat = info.seats[stage];
  const won =
    info.winner === 'player'
      ? 'The crown is yours'
      : info.winner === 'enemy'
        ? 'Veyra takes the crown'
        : 'The crown lies empty';
  const moment = stage >= info.seats.length && !spoil && record.moment;
  let ending = '';
  if (!seat && story) {
    const note = info.villages
      ? 'From the council record'
      : !story.lines.length
        ? 'No clear turning point found.'
        : story.verified
          ? 'Checked without each order and again 20 seconds late. Impossible orders were skipped.'
          : 'Likely turning points · not replay-checked';
    ending = `<div><h2>What decided it</h2><small>${note}</small>${story.lines.map((line) => `<div>${line}</div>`).join('')}</div>`;
  }
  let comparison = '';
  if (moment && memory) {
    const town = memory.seats.find((site) => site.name === moment.place);
    const result = town
      ? town.oath === 'neutral'
        ? 'No oath'
        : `${title(town.oath)} · ${forced(town) ? 'By force' : 'By choice'}`
      : memory.end === 'keep'
        ? 'Keep fallen'
        : 'Keep standing';
    const earlier = memory.tick < moment.tick;
    comparison = `<button class="moment" data-act="compare">${moment.place} · ${season(memory.tick)} ${clock(memory.tick)}<small>${result} · You ${count(memory.seats, 'player')} · Veyra ${count(memory.seats, 'enemy')}</small><span>${earlier ? 'See what changed →' : '← One second earlier'}</span></button>`;
  }
  return `<section class="${seat ? 'witness' : 'coronation'}"><small>${record.cause} · You ${count(info.seats, 'player')} · Veyra ${count(info.seats, 'enemy')}</small>
    ${seat ? `<div class="rising">${effigy(stage, forced(seat) ? -1 : seat.favor)}</div>` : `<div class="royal">♛</div><h1>${won}</h1>${!spoil && record.moment ? `<p class="memory">${record.moment.text}</p>` : ''}`}
    ${comparison}
    ${seat ? '' : lesson}
    ${
      seat
        ? `<h2>${seat.ruler}</h2><small class="${seat.oath}">${stage + 1} of 5 · ${seat.name} · ${title(seat.oath)}</small><p>${record.speeches[stage]}</p><button data-act="next">${stage === 4 ? 'Give the crown' : 'Hear the next ruler'}</button>`
        : spoil
          ? `<h2>They will remember</h2>${record.lines.map((line) => `<p>${line}</p>`).join('')}${ending}<button data-act="again">Next year · ${spoils[spoil]}</button>`
          : `${ending}<p>Choose what to carry into next year.</p><div class="spoils">${record.offers
              .map(({ id, text }) => {
                const portrait =
                  id === 'training'
                    ? 8
                    : id === 'seal'
                      ? 5
                      : info.seats.findIndex((seat) => seat.id === id);
                return `<button data-spoil="${id}">${effigy(portrait, id === 'seal' ? -1 : 1)}${spoils[id]}<span>${text}</span></button>`;
              })
              .join('')}</div>`
    }
    <footer>${info.villages && seat ? '<button data-act="report">War’s chronicle</button>' : ''}<button data-act="save">Save replay</button><button data-act="title">Title screen</button></footer></section>`;
}
export const guide = (
  shake: boolean,
  base = false,
) => `<button class="dismiss" data-act="close">×</button><h2>The next war</h2>
  <button data-act="shake" aria-pressed="${shake}">Camera shake: ${shake ? 'on' : 'off'}</button>
  <p>${base ? warGoal : 'Win three oaths at the thaw or take Veyra’s keep.'}</p>
  ${base ? `<p>${patientPace}</p>` : ''}
  ${
    base
      ? `<h2>Keys & panels</h2><p>Any key skips the crossing. Space pauses or resumes; hold Tab for slow time. ? opens or closes help. Escape closes the panel first, then a card or lesson. Scroll help and ledgers with ↑ ↓ or Page Up / Page Down.</p>
  <p>R Realm · A Army · C Courts · L Relics · K Dawn Keep (Buildings and Market) · V Parley (Truce, Trade, Share) · I What we know.</p>
  <p>Search ruins for three shards. From 16:00, hold all three for 60 seconds to win. Both sides see shard armies. Rout a bearer to stop the count.</p>
  <p>1 Bran · 2 Nessa · 3 Tove. Select a captain for Orders, Recruit and Reward. H Hold · P Press · F Fall back. Click a squad to select it alone.</p>
  <p>Click stores for Supplies, the clock for the whole map, a village for improvements or a town for its audience and spy. Requests, aid and sways appear on the left. Read the full news in Realm. Hover or focus a captain’s card for the latest deed. ♪ toggles sound.</p>
  <p>Read the war’s chronicle at the end. Hover or Tab through its marks, save a replay, hear the council and choose what to carry. Open a saved replay in the title Chronicle or choose which war the realm remembers.</p>`
      : ''
  }
  ${
    base
      ? `<p>Press I for What we know. Scouts see half again as far but cannot fight. Rumours arrive every ${spyRules.interval / 60} minutes. Send one spy from Dawn Keep or a court. Travel takes ${spyRules.travel}s; reports last ${spyRules.duration}s. Capture costs ${spyRules.word} Word and reveals your stores once. Risk: ${spyRules.watch.base}% plus ${spyRules.watch.walls}% for walls, ${spyRules.watch.market}% for a market and ${spyRules.watch.redreach}% for Redreach’s oath.</p>
  <p>At ${loyaltyRules.wavering} loyalty or less, orders take ${loyaltyRules.delay}s longer. At zero, captains refuse Press. Reward them before Veyra can sway them. Bold hates waiting in sight of rivals; Careful hates pressing outnumbered; Proud hates being passed over twice.</p><p>Lose half an army (at least ${spyRules.rout.losses} squads) in ${loyaltyRules.rout.window}s at ${spyRules.rout.loyalty} loyalty or less and it flees for ${loyaltyRules.rout.duration}s unless near home or led by a Lord with ${lord} XP this war. Returning Lords need that XP to renew their title for next year, too. Sway a visible wavering rival to send them home for ${loyaltyRules.sway.duration}s.</p>`
      : ''
  }
  ${base ? `<p>Press K to build workshops or a market. Raise cheap Levies here or in your level 2 villages. A Fletcher trains Archers against Moths and Levies. Lancers beat Archers. A Siege yard builds up to two Rams. Escort them: they break gates but cannot fight squads. Fit ladders to Levies to climb past a gate.</p><p>Earn 1 XP for kills, claims and cleansing villages; 2 for raids, guarding, sealing barrows, relics and winning a feud you joined; 3 for oaths at a court you hold, shards and duels won. At ${veteran} XP your deeds choose a trait. Claims and raids weigh more than kills. At ${lord} your army deals 10% more damage.</p><p>Each squad eats 1 food every 5s, half again as much in winter (rounded down together). At zero, squads lose health and deal 25% less damage.</p>` : ''}
  ${base ? '<p>Click a village to send squads. Hold alone for 15s to claim it, or 25s to take it from Veyra. Farms, woods and quarries pay every 15s. Improve them for half as much again.</p><p>Press for 10s at an undefended enemy village to steal up to 20 gold and 10 supplies. The village burns for a minute.</p>' : ''}
  ${base ? `<p>Press V or click Veyra to offer a truce, trade or split the courts. Keeping terms earns Word. Press breaks a truce; entering the other court’s ring breaks a share.</p><p>Guard the village named in a raid warning. Deal the most damage to a raiding party for 20 gold. Clear the hold for 60 gold, 1 Word and four minutes without new raids.</p><p>Follow a wagon on Hold. Outnumber Veyra within 6 for over half the trip to earn 30 gold, guard XP and 2 favor at its destination. Plunder for 60 gold: Press within ${parleyRules.plunder.range} for at least ${parleyRules.plunder.seconds}s and defeat its guards. They strike back. Lose ${parleyRules.plunder.favor} favor at both courts and ${parleyRules.plunder.word} Word.</p><p>Inside the rain band, marches slow by 15% and Archers lose 3 range. A blizzard cuts all sight by 4 for 45s.</p>` : ''}
  <p>The spring flood limits damage to each keep to one point a second until summer.</p>
  <p>Pick a captain or a squad. Click ground to march. Right-click a town to guard it. Hold alone for 95 seconds in spring or 35 later. Leave and the guard loses its claim.</p>
  <p>A ruler listens, weighs a deed and swears at +4 favor. Keep a promise for 5 favor and 2 Word. Break it and lose 7 favor and 4 Word.</p>
  <p>The third oath waits for summer. ${base ? '' : 'At the thaw most oaths wins. '}Ties go to Word, keep health, total favor, then lots.</p>
  <p>Mills feed armies every 5s. Raid one to stop its harvest. Fires at home and sworn towns heal you.</p>
  <p>When a town asks for a guard, send a squad close by for twice the favor at no cost.</p>
  <p>Hills add sight and reach. Stand still in woods to hide. Moths see farthest. Fords slow you.</p>
  <p>H holds. P chases. F fights on the way home. Space pauses. Hold Tab for slow time. Drag to pan. Scroll to zoom.</p>
  <button data-act="title">Title screen</button>`;
