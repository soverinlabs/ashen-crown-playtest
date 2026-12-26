import './year.css';
import './year-ledgers.css';
// Heroes
import {
  heroCards,
  heroClick,
  heroCommands,
  heroDock,
  heroGuide,
  heroHistory,
  heroKeep,
  heroTerms,
  mountHeroes,
} from './year-heroes';
// Ashen
import {
  ashMarker,
  ashPanel,
  ashRequests,
  ashTerms,
  ashVillage,
  confirmAsh,
  mountAshen,
} from './year-ashen';
import { ledgerPage, ledgers as baseLedgers } from './year-ledgers';
// Relics: live ledger, dispatch, equipment and crown timer.
import { relicDestination, relicDock, relicPanel } from './year-relics';
// siege
import { mountSiege, siegeKeepNote, siegeMarker, siegePanel, siegeTerms } from './year-siege';
import { siegeRules, type SiegePay } from '../sim/siege';
import type { Region } from '../sim/courts';
import { teach } from './year-lessons';
import { inspectTimeline, reportPage } from './year-report';
import { archive, selectedLegacy, selectedPace, showMemories, warGoal } from './year-chronicle';
import type { Legacy } from '../sim/legacy';
import { answerAlarm, memory, playTurn, replyToOffer, senses } from '../brain';
import { parleyPanel } from './year-parley';
import { completedProfile, guessEnabled, witness } from '../brain/guess/policy';
import { blankProfile } from '../brain/guess/learning';
import type { Ending } from '../brain/story/story';
import { distance } from '../sim/data';
// Land: context orders for Kilns and summer bridge work.
import { onEdge, woodNames } from '../sim/land';
import { inRain } from '../sim/world';
import { unavailable } from '../sim/loyalty';
import { marketRate } from '../sim/politics';
import {
  capacity,
  design,
  lot,
  quote,
  wallHealth,
  type Building,
  type Resource,
} from '../sim/keep';
import { keepPanel } from './year-keep';
import { knowledgePanel } from './year-intelligence';
import { spyRules, type SpyTarget } from '../sim/spies';
import {
  BASE_VERSION,
  captains,
  finalCouncil,
  clock,
  issue,
  keeps,
  mills,
  newYear,
  point,
  recallYear,
  recordYear,
  replayYear,
  season,
  SEASON,
  spoils,
  stepYear,
  THAW,
  troops,
  WALL,
  woods,
  YEAR_VERSION,
  type Deal,
  type Spoil,
  type Stance,
  type YearOrder,
} from '../sim/year';
import type { Pos } from '../sim/types';
import type { Troop } from '../sim/troops';
import { YearField } from '../view/year-field';
import { Horn, Valley } from '../view/year-sound';
import { Weather } from '../view/year-weather';
import { Life } from '../view/year-life';
import { Opening, openingBeats } from './year-opening';
import {
  fieldAdvice,
  fightReport,
  guardPost,
  headlines,
  springAdvice,
  townProgress,
  travel,
  veyraLine,
  voteNews,
} from './year-advice';
import { effigy } from './year-faces';
import { yearSpeech } from './year-speech';
import { demoBrain } from './demo-brain';
import { nameHerPlan, noticeRead } from './year-name';
import { learned, opening, readProfile, theory, writeProfile } from './year-guess';
import { eventNews, eventResult, eventView } from './year-events';
import {
  audience,
  ceremony,
  commands,
  guide,
  oaths,
  worldLine,
  role,
  requests,
  roster,
  supplies,
  villageCard,
} from './year-cards';

const stash = 'ashen.next.spoil';
const ledgers = { ...baseLedgers, l: 'Relics' } as const;
type CourtDeal = Deal | 'send_food';
function inheritance() {
  try {
    const id = localStorage.getItem(stash);
    localStorage.removeItem(stash);
    if (id && Object.hasOwn(spoils, id)) return id as Spoil;
  } catch {}
  return null;
}
export function startYear(
  app: HTMLElement,
  flags: URLSearchParams,
  mountPlans?: typeof import('./say').mountPlans,
  clicked = false,
) {
  app.innerHTML = `<div class="year">
    <canvas aria-label="Valley of the five rulers"></canvas><div class="shade"></div><div id="towns"></div>
    <header class="year-bar"><button data-act="map" id="calendar" title="See the whole valley"></button><div id="oaths"></div><button data-act="supplies" id="stores" aria-label="Open supplies"></button>
    <div class="tools"><button data-act="pause" aria-label="Pause or resume">Ⅱ</button><button data-act="sound" aria-label="Toggle sound">♪</button><button data-act="help" aria-label="How to play">?</button></div></header>
    <div id="year-hint" role="status"></div><aside id="requests"></aside><section id="court" hidden></section>
    <div id="scout-note" role="tooltip" hidden></div>
    <aside id="rival-word" role="status" hidden></aside>
    <div id="controls"><div id="armies"></div><section id="orders" hidden></section></div>
    <div id="thaw" hidden></div></div>`;
  const root = app.querySelector<HTMLElement>('.year')!;
  const get = (query: string) => root.querySelector<HTMLElement>(query)!;
  const canvas = root.querySelector('canvas')!;
  const sound = new Horn();
  const valley = new Valley();
  // Test switches for the parts that are off by default: ?events=rule|trained, ?guess=1.
  const demo = flags.get('demo') === '1';
  const brain = demo ? demoBrain(root, clicked) : undefined;
  const speech =
    flags.get('speech') === '1' ? yearSpeech(root, showSpeech, brain?.audio) : undefined;
  const eventMode = (['rule', 'trained'] as const).find((mode) => mode === flags.get('events'));
  const guessing = flags.get('guess') === '1' || guessEnabled;
  let profile = demo && guessing ? readProfile() : undefined;
  let forgotten = false;
  let saved = false;
  const begin = (seed: number, spoil: Parameters<typeof newYear>[1], legacy?: Legacy) =>
    newYear(seed, spoil, demo ? YEAR_VERSION : BASE_VERSION, {
      events: eventMode,
      demo,
      legacy,
      pace: selectedPace(),
    });
  const { legacy, useSpoil } = selectedLegacy();
  const spoil = inheritance();
  let year = begin(17, demo || useSpoil ? spoil : null, legacy),
    book = memory(undefined, guessing, profile);
  let info = senses(year, 'player');
  const parley = year.parley ? parleyPanel(root, () => year, submit) : undefined;
  root.classList.toggle('base-war', !!info.villages);
  if (info.villages) {
    const dock = get('#controls');
    new ResizeObserver(() => {
      root.style.setProperty('--dock-height', `${dock.offsetHeight}px`);
    }).observe(dock);
  }
  const teacher = info.villages ? teach(root) : undefined;
  if (teacher) {
    get('.year-bar').insertAdjacentHTML(
      'beforeend',
      `<nav id="ledger-tabs" aria-label="Ledgers">${Object.entries(ledgers)
        .map(
          ([key, name]) =>
            `<button data-ledger="${name}" aria-label="${name}" title="${name} (${key.toUpperCase()})" aria-keyshortcuts="${key.toUpperCase()}">${key === 'l' ? 'L · Relics' : name}</button>`,
        )
        .join('')}</nav><div id="reforging" role="status" hidden></div>`,
    );
    inspectTimeline(get('#thaw'));
  }
  if (info.world)
    get('.year-bar').insertAdjacentHTML(
      'beforeend',
      '<div id="world-line"><strong></strong><span id="world-news" role="status"></span><span id="rumour" role="status"></span></div>',
    );
  if (info.ashen) mountAshen(root);
  if (info.heroes) mountHeroes(root);
  // siege
  if (info.siege) mountSiege(root);
  let currentEvent = eventView(year, info);
  if (eventMode)
    get('.year-bar').insertAdjacentHTML('beforeend', '<div id="event-strip" hidden></div>');
  const plans = mountPlans?.(root, () => year, demo, brain);
  const field = new YearField(canvas, info);
  const sky = new Weather(canvas);
  const life = new Life(canvas);
  if (info.villages) root.style.setProperty('--recruits', `url(${field.icons()})`);
  let army = -1,
    selected: string[] = [],
    court = '',
    works = false,
    raising = false,
    help = false;
  let slow = false,
    paused = false,
    ceremonyStep = 0,
    chosen: Spoil | null = null;
  // The first war of the base game opens with a crossing of the valley. It ends paused, so the
  // first Space (or any key, or a click) skips it and the war still waits for the first order.
  const prologue =
    info.villages && !demo
      ? new Opening(
          root,
          openingBeats(info),
          (pos, zoom) => field.focus(pos, zoom),
          () => field.reset(),
          () => {
            say('The war waits for you. Press Space or ▶ to begin.', 6);
            if (year.legacy) showMemories(root, year, render);
            render();
          },
        )
      : undefined;
  if (prologue) paused = true;
  root.addEventListener(
    'pointerdown',
    (event) => {
      if (!prologue?.active || (event.target as HTMLElement).closest('#opening button')) return;
      prologue.skip();
      event.stopPropagation();
    },
    true,
  );
  let now = performance.now(),
    elapsed = 0,
    freeze = 0,
    message = '',
    until = 0,
    courtReply = false,
    firstOrder = false;
  let drag: { x: number; y: number; moved: boolean } | null = null;
  let hover: { x: number; y: number } | undefined;
  let previewVillage = '';
  let lastNews = '';
  let readNews = 0;
  let report = '';
  let lastVoice = -60;
  let voiceUntil = 0;
  const rival = get('#rival-word');
  const naming =
    brain &&
    nameHerPlan(root, brain, (prediction) => {
      if (!book.aim) playTurn(year, 'enemy', book);
      if (!book.aim) return 'Wait for Veyra to move.';
      const order = { type: 'name', prediction } as const;
      const error = issue(year, 'player', order, {
        aim: book.aim,
        ...(book.focus && { focus: book.focus }),
      });
      if (error) return error;
      const result = year.council!.last!;
      if (result.verdict === 'right' && book.guess) noticeRead(book.guess.learning.profile);
      close();
      refresh(false, order);
      say(result.text, 10);
      return null;
    });
  const forget = app.querySelector<HTMLButtonElement>('#forget-veyra');
  if (forget)
    forget.onclick = () => {
      brain?.audio.clear();
      profile = undefined;
      forgotten = true;
      if (book.guess) {
        book.guess.learning.profile = blankProfile();
        book.guess.learning.samples = [];
      }
      say(
        writeProfile()
          ? 'Veyra forgot you. This war won’t be saved.'
          : 'Memory reset here, but device storage is unavailable.',
        5,
      );
      render();
    };
  const scout = get('#scout-note');
  let council: ReturnType<typeof finalCouncil> | undefined;
  let story: Ending | undefined;
  function tellStory() {
    const finished = year;
    if (finished.villages) {
      report = reportPage(finished, council!).replace(
        '<footer>',
        `${heroHistory(finished)}<footer>`,
      );
      return;
    }
    const record = recordYear(finished);
    function show(ending: Ending) {
      if (year !== finished) return;
      story = ending;
      if (brain || ceremonyStep >= 5) render();
    }
    async function fallback() {
      const { rank, preview } = await import('../brain/story/story');
      try {
        show(preview(rank(record)));
      } catch {
        show({ lines: [], verified: false });
      }
    }
    try {
      const worker = new Worker(new URL('../brain/story/worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = ({ data }: MessageEvent<Ending>) => {
        worker.terminate();
        show(data);
      };
      worker.onerror = () => {
        worker.terminate();
        void fallback();
      };
      worker.postMessage(record);
    } catch {
      void fallback();
    }
  }
  let memoryView: typeof info | undefined;
  const pins = info.seats.map((seat) => {
    const pin = document.createElement('button');
    pin.dataset.court = seat.id;
    get('#towns').append(pin);
    return pin;
  });
  const houses = [keeps.player, keeps.enemy, mills.player, mills.enemy].map((pos, index) => {
    const home = !index && info.realm.keep;
    const pin = document.createElement(home ? 'button' : 'span');
    if (home) pin.dataset.act = 'keep';
    pin.textContent = ['Dawn Keep', 'Dusk Keep', 'West mill', 'East mill'][index];
    pin.className = index % 2 ? 'enemy' : 'player';
    get('#towns').append(pin);
    return { pin, pos };
  });
  function put(selector: string, content: string) {
    const node = get(selector);
    if (node.dataset.content !== content) {
      node.innerHTML = content;
      node.dataset.content = content;
    }
  }
  function hint(fight: ReturnType<typeof fightReport>) {
    root.querySelector('.beckon')?.classList.remove('beckon');
    if (performance.now() < until) return message;
    if (help) return 'The war waits while you read.';
    if (court === 'knowledge') return 'Older reports fade. Send a spy from a court or Dawn Keep.';
    if (court === 'Relics')
      return 'View a ruin or send selected squads. Pale beams mark shard armies.';
    if (works)
      return info.tick >= 960
        ? 'Share spare food with a town or keep it for recruits.'
        : 'Save food for winter or spend it on a squad now.';
    if (court === 'keep')
      return 'Build one at a time. Hold woods for timber and quarries for stone.';
    if (court === 'market')
      return 'Both sides trade at the same prices. Each lot changes the next offer.';
    if (court === 'ashen')
      return 'Pick a captain, then send squads to hold a barrow. Kilns burn wraiths twice as fast.';
    if (info.ashen?.blight[court])
      return 'Clear the wraiths and hold alone for 20 seconds to cleanse this village.';
    if (info.villages?.some((site) => site.id === court))
      return 'Hold to claim. Press to burn an enemy village and take supplies.';
    if (raising) return 'New squads join you at Dawn Keep.';
    if (fight && !court && info.tick < THAW - 30 && !(info.realm.promise && info.realm.food < 30))
      return fight.text;
    if (!court && teacher?.topic && info.tick < 120)
      return paused ? 'The war waits for you. Press Space or ▶ to begin.' : warGoal;
    const advice =
      info.tick < 300 ? springAdvice(info, army, court, firstOrder) : fieldAdvice(info);
    if (advice.target && (!court || info.tick < 300))
      root.querySelector(advice.target)?.classList.add('beckon');
    return advice.text;
  }
  function showSpeech() {
    if (courtReply) until = performance.now() + 6000;
    render();
  }
  function say(text: string, seconds = 3, source?: (typeof info.news)[number] | YearOrder) {
    courtReply = !!source && 'type' in source && source.type === 'court';
    message = text;
    until = performance.now() + (courtReply ? Math.max(6, seconds) : seconds) * 1000;
    get('#year-hint').textContent = text;
    speech?.say(info, source, text);
  }
  function render() {
    const { realm, tick } = info;
    parley?.render();
    if (info.heroes) put('#hero-terms', heroTerms(info));
    if (info.ashen) {
      put('#ash-marker', ashMarker(info));
      put('#ash-terms', ashTerms(info));
    }
    // siege
    if (info.siege) {
      put('#siege-marker', siegeMarker(info));
      put('#siege-terms', siegeTerms(info));
    }
    teacher?.update(
      info,
      parley?.open ? 'parley' : court,
      army,
      !!prologue?.active || help || !!root.querySelector('.war-book[open]'),
      !!year.legacy,
    );
    if (info.world) {
      const flood = info.land?.floods[0];
      const river = flood
        ? tick < flood.start
          ? `Flood in ${flood.start - tick}s`
          : `Bridges only · ${flood.end - tick}s`
        : '';
      get('#world-line strong').textContent = [river, worldLine(info)].filter(Boolean).join(' · ');
      const reports = headlines(info, year.news);
      const lines = reports
        .filter((item) => !item.rumour)
        .map((item) => {
          const line = document.createElement('span');
          line.textContent = item.text;
          return line;
        });
      get('#world-news').replaceChildren(...lines);
      get('#rumour').textContent = reports.find((item) => item.rumour)?.text ?? '';
    }
    brain?.update(book.guess?.voiced, profile, currentEvent, !!info.winner, story);
    if (eventMode) {
      get('#event-strip').hidden = !currentEvent;
      if (currentEvent) {
        const { label, countdown, action, compact } = currentEvent;
        put(
          '#event-strip',
          `<strong>${label}</strong><b>${countdown}</b><span>${action}</span><span>${compact}</span>`,
        );
      } else put('#event-strip', '');
    }
    const end = get('#thaw');
    end.hidden = !info.winner;
    root.classList.toggle('ended', !!info.winner);
    root.classList.toggle('winter', (memoryView?.tick ?? tick) >= 960);
    if (info.winner) {
      if (info.villages && ceremonyStep === 0) return put('#thaw', report);
      const lesson = book.guess ? learned(book.guess, !!profile, saved) : '';
      put('#thaw', ceremony(info, ceremonyStep, chosen, council!, memoryView, story, lesson));
      speech?.crown(info, ceremonyStep);
      return;
    }
    const status =
      paused || help ? 'Paused' : slow ? 'Slow · 1/5' : `${clock(THAW - tick)} to thaw`;
    put('#calendar', `<small>${season(tick)} · ${clock(tick)}</small>${status}`);
    put('#oaths', oaths(info, year.pace));
    const store = (name: string, amount: number, cap: number) =>
      `<div><b>${Math.floor(amount)}</b>${name}${amount >= cap ? ' · Full' : ''}</div>`;
    const buildingStores = info.villages
      ? store('Timber', realm.timber!, 300) + store('Stone', realm.stone!, 300)
      : '';
    put(
      '#stores',
      `${store('Gold', realm.gold, 500)}${store(realm.keep?.hungry ? '<i>Hungry −25%</i>' : 'Food', realm.food, capacity(realm, 'food'))}${buildingStores}<div><b class="player">${realm.word}</b>Your Word</div><div><b class="enemy">${info.word}</b>Her Word</div><small>Supplies ↗</small>`,
    );
    get('[data-act=pause]').textContent = paused ? '▶' : 'Ⅱ';
    get('[data-act=sound]').textContent = sound.muted ? '×' : '♪';
    const homeMax = WALL + (realm.keep?.built.includes('walls') ? wallHealth : 0);
    const rivalMax = WALL + (realm.keep?.seen.walls?.complete ? wallHealth : 0);
    houses[0].pin.textContent = `Dawn Keep · ${Math.ceil((info.home / homeMax) * 100)}%${realm.keep ? ' · K' : ''}${siegeKeepNote(info)}`;
    houses[1].pin.textContent =
      info.rivalKeep === null
        ? 'Dusk Keep'
        : `Dusk Keep · ${Math.ceil((info.rivalKeep / rivalMax) * 100)}%${
            info.siege
              ? ` · Gate ${Math.ceil((info.siege.rival.gate.hp / info.siege.rival.gate.max) * 100)}%`
              : ''
          }`;
    info.seats.forEach((seat, index) => {
      pins[index].className = seat.oath;
      const progress = townProgress(info, seat);
      pins[index].innerHTML =
        `${seat.guard === 'neutral' ? '◆' : '⚑'} ${seat.name}${progress ? `<small>${progress}</small>` : ''}`;
    });
    put('#armies', roster(info, army, selected));
    if (info.relics) relicDock(root, info.relics, tick);
    get('#orders').hidden = army < 0;
    if (army >= 0) {
      let extra = raising ? '' : heroCommands(info, army, selected);
      if (!raising && info.land && tick >= SEASON && tick < 2 * SEASON) {
        for (const [index, wood] of woods.entries()) {
          const kiln = info.own.find(
            (unit) =>
              selected.includes(unit.id) &&
              unit.kind === 'kiln' &&
              onEdge(unit, wood) &&
              !unavailable(info.realm.captains![unit.army], tick),
          );
          if (kiln && !info.land.fires[index] && !inRain(info.world?.rain, wood, tick))
            extra += `<button data-ignite="${index}" data-kiln="${kiln.id}">Set ${woodNames[index]} alight</button>`;
        }
      }
      put('#orders', commands(info, army, selected, raising) + extra);
    }
    const seat = info.seats.find((site) => site.id === court);
    const village = info.villages?.find((site) => site.id === (court || previewVillage));
    speech?.audience(help || works ? undefined : seat);
    const atKeep = !!realm.keep && (court === 'keep' || court === 'market') && !works && !help;
    const intelligence = court === 'knowledge' && !works && !help;
    const ledger =
      !works &&
      !help &&
      (court === 'ashen' ||
        court === 'siege' ||
        Object.values(ledgers).some((name) => name === court));
    for (const button of root.querySelectorAll<HTMLElement>('[data-ledger]'))
      button.setAttribute('aria-pressed', String(ledger && button.dataset.ledger === court));
    get('#court').classList.toggle('ledger', ledger);
    get('#court').hidden =
      !ledger && !seat && !village && !help && !works && !atKeep && !intelligence;
    get('#court').classList.toggle('keep-panel', atKeep || intelligence);
    get('#court').classList.toggle(
      'west',
      !!village && !works && !help && field.screen(village).x > innerWidth - 400,
    );
    if (help) {
      const page = guide(field.shake, !!info.villages);
      put(
        '#court',
        (info.relics
          ? page.replace(
              'Stand still in woods to hide.',
              'Stand still in unburned woods to hide. In summer, select Kilns at a wood’s edge to set it alight. Rain stops the flames. Burned woods give speed instead of cover. When the river rises, use bridges. In winter, six squads together for 5s crack the ice. You have 5s to get off.',
            )
          : page) + (info.heroes ? heroGuide : ''),
      );
    } else if (ledger && court === 'ashen') put('#court', ashPanel(info, selected));
    else if (ledger && court === 'siege') put('#court', siegePanel(info, selected));
    else if (ledger && court === 'Relics')
      put('#court', relicPanel(info.relics!, tick, !!selected.length));
    else if (ledger) put('#court', ledgerPage(court, info, year.facts!, year.legacy, year.news));
    else if (works) {
      const bridges =
        info.land && tick >= SEASON && (tick < 2 * SEASON - 10 || info.bridge)
          ? '<footer>Bring a squad nearby. Floods break damaged bridges until repaired.</footer>' +
            (info.bridge ? [info.bridge.crossing] : [-14, 14])
              .map(
                (crossing) =>
                  `<button data-bridge="${crossing}">${info.bridge ? 'Mend' : 'Burn'} ${crossing < 0 ? 'north' : 'south'} bridge <small>${info.bridge ? 25 : 45} gold</small></button>`,
              )
              .join('')
          : '';
      put('#court', supplies(info, court, currentEvent) + bridges);
    } else if (intelligence) put('#court', knowledgePanel(info));
    else if (atKeep) put('#court', heroKeep(info) + keepPanel(info, court === 'market'));
    else if (village)
      put(
        '#court',
        ashVillage(info, village.id, selected) ?? villageCard(info, village, selected, army),
      );
    else if (seat)
      put(
        '#court',
        audience(info, seat, selected, currentEvent, until ? speech?.court(court) : undefined),
      );
    const fight = fightReport(info, selected);
    put('#requests', heroCards(info, selected) + ashRequests(info) + requests(info, fight));
    heroDock(root, info, army);
    const quiet = performance.now() >= voiceUntil || tick - lastVoice >= 11;
    naming?.render(rival, year);
    rival.hidden =
      help ||
      !!court ||
      !!village ||
      works ||
      !!parley?.open ||
      (quiet && !book.guess?.voiced && !naming);
    rival.classList.toggle('quiet', quiet);
    get('#year-hint').textContent = hint(fight);
    speech?.paint(info, performance.now() < until);
  }
  function refresh(snap = false, order?: YearOrder) {
    const announce = (...args: Parameters<typeof say>) => {
      if (!courtReply || performance.now() >= until) say(...args);
    };
    const before = info;
    info = senses(year, 'player');
    const previousEvent = currentEvent;
    currentEvent = eventView(year, info);
    const result = previousEvent && !currentEvent ? eventResult(year) : undefined;
    selected = selected.filter((id) => info.own.some((unit) => unit.id === id));
    if (army >= 0 && !selected.length) {
      raising = !info.own.some((unit) => unit.army === army);
    }
    field.update(info, snap ? undefined : before);
    if (!snap) valley.notice(before, info);
    if (!before.winner && info.winner) {
      if (year.bequest) archive(year.bequest, year.tick);
      if (book.guess && !forgotten) {
        profile = completedProfile(book.guess);
        saved = demo && writeProfile(profile);
      }
      ceremonyStep = 0;
      council = finalCouncil(year);
      story = undefined;
      tellStory();
      field.focus(info.seats[0], 2.45);
      sound.play('oath');
    }
    if (before.tick !== info.tick && !snap) {
      if (info.realm.lost > before.realm.lost || info.shots.some((shot) => shot.fell)) {
        sound.play('hit');
        sound.play('loss');
        freeze = 0.095;
      } else if (info.shots.length) sound.play('hit');
      if (info.seats.some((site, index) => site.oath !== before.seats[index].oath)) {
        sound.play('oath');
        freeze = 0.075;
      }
      if (info.tick === 480)
        announce(
          info.villages
            ? 'Summer opens the river. Mills double their harvest and farms yield more.'
            : 'Summer opens the river and doubles food.',
          6,
        );
      if (info.tick === 960) announce('The river froze. Find a fire or lose health.', 6);
    }
    speech?.observe(before, info, order, council);
    const { notice: news } = eventNews(year, info, currentEvent);
    const votes = voteNews(before, info);
    if (
      news &&
      !news.rumour &&
      !news.promotion &&
      !news.world &&
      `${news.tick}:${news.text}` !== lastNews
    ) {
      lastNews = `${news.tick}:${news.text}`;
      if (!result) {
        const source = order ? undefined : news;
        if (news.text.includes('three oaths')) announce(news.text, 6, source);
        else if (
          firstOrder ||
          (info.realm.keep && news.side === 'player') ||
          info.tick >= 60 ||
          info.villages?.some((site) => news.text.includes(site.name))
        )
          announce(news.text, 4, source);
      }
    }
    const voiced = book.guess?.voiced;
    const moment = book.guess?.moment;
    const outcome = moment && moment.tick > before.tick && moment.text;
    const guess = voiced && voiced.tick >= before.tick && before.tick !== info.tick && voiced.text;
    if (outcome && !result) announce(outcome, 7);
    if (votes && !news?.text.includes('three oaths')) announce(votes, 5, order ? undefined : news);
    if (info.villages) {
      const recent = year.news.slice(readNews).filter((item) => item.side !== 'enemy');
      const ranks = recent.filter((item) => item.promotion);
      const notices = recent.filter(
        (item) => item.politics && item.politics !== 'call' && item.tick === info.tick,
      );
      if (notices.length && !order)
        announce(
          notices
            .slice(-2)
            .map((item) => item.text)
            .join(' '),
          6,
        );
      readNews = year.news.length;
      if (ranks.length)
        announce(
          ranks
            .slice(-2)
            .map((item) => item.text)
            .join(' '),
          8,
        );
      const finds = recent.filter((item) => item.relic && item.tick === info.tick);
      if (finds.length)
        announce(
          finds
            .slice(-2)
            .map((item) => item.text)
            .join(' '),
          6,
        );
    }
    if (result) announce(result, 6);
    const reply = order?.type === 'name' && year.council?.last?.reply;
    if (!info.winner && (reply || outcome || guess || (before.tick !== info.tick && !snap))) {
      const voice = reply || outcome || guess || veyraLine(before, info, lastVoice);
      if (voice) {
        lastVoice = info.tick;
        voiceUntil = performance.now() + 10000;
        const mood = info.fear === 'player' ? 1 : info.realm.broken > before.realm.broken ? -1 : 0;
        rival.innerHTML = `${effigy(5, mood)}<div><span class="rival-line">${guess || outcome ? '' : '<small>Queen Veyra</small>'}</span>${voiced ? `<small id="veyra-theory">${theory(voiced)}</small>` : ''}</div>`;
        const line = rival.querySelector<HTMLElement>('.rival-line')!;
        rival.classList.toggle('verdict', !!outcome);
        if (guess) line.classList.add('enemy');
        line.append(voice);
        if (reply) brain?.audio.say({ speaker: 'veyra', text: reply });
        else if (outcome) brain?.audio.say({ speaker: 'narrator', text: outcome });
        else if (guess) brain?.audio.say({ speaker: 'veyra', text: guess.replace(/^Veyra: /, '') });
        else speech?.rival(line, voice);
      }
    }
    render();
    return result;
  }
  function submit(order: YearOrder, text: string | (() => string), pos?: Pos, confirmed = false) {
    if (
      !confirmed &&
      parley &&
      confirmAsh(year, order, parley.confirm, () => submit(order, text, pos, true))
    )
      return;
    if (!confirmed && parley?.check(order, () => submit(order, text, pos, true))) return;
    const fear = info.fear;
    const start = year.news.length;
    const error = issue(year, 'player', order);
    let result: string | undefined;
    if (!error) {
      teacher?.order(order);
      if (order.type === 'parley' || order.type === 'ashen') replyToOffer(year, 'enemy', book);
      if (pos) field.mark(pos);
      if (order.type === 'field') {
        if (order.pos) firstOrder = true;
        court = '';
        works = false;
      }
      const previous = info.own;
      result = refresh(false, order);
      if (order.type === 'raise') {
        const recruit = info.own.find((unit) => !previous.some((known) => known.id === unit.id));
        if (recruit) selected.push(recruit.id);
        raising = false;
      }
    }
    const news =
      info.fear !== 'neutral' && info.fear !== fear
        ? info.news.at(-1)?.text
        : year.news.slice(start).find((item) => item.politics || item.morale)?.text;
    if (!error && !result && order.type === 'court') {
      const reply = typeof text === 'string' ? text : text();
      say(news ? `${reply} ${news}` : reply, 6, order);
    } else if (!result)
      say(
        error ?? news ?? (typeof text === 'string' ? text : text()),
        3,
        error ? undefined : news ? info.news.at(-1) : order,
      );
    sound.play(error ? 'error' : 'order');
  }
  function pick(index: number, id?: string) {
    army = index;
    selected = info.own
      .filter((unit) => unit.army === index && (!id || unit.id === id))
      .map((unit) => unit.id);
    if (!info.villages?.some((site) => site.id === court)) court = '';
    works = false;
    help = false;
    raising = !selected.length;
    sound.play('order');
    until = 0;
    render();
  }
  function move(pos: Pos, stance?: Stance) {
    const lead = info.own.find((unit) => selected.includes(unit.id));
    if (!lead) {
      say('Choose an army first.');
      return;
    }
    const mode = stance ?? (lead.stance === 'press' ? 'press' : 'hold');
    submit(
      { type: 'field', ids: selected, stance: mode, pos: point(pos) },
      () => {
        const seconds = field.travelTime(selected);
        const town =
          info.seats.find((seat) => distance(seat, pos) < 2) ??
          info.villages?.find((site) => distance(site, pos) < 2);
        const reply = seconds
          ? `${town?.name ?? 'That ground'} is ${travel(seconds)} away.`
          : mode === 'press'
            ? 'We will press ahead.'
            : 'We will hold that ground.';
        return `${info.realm.captains?.[army].name ?? captains[army].name}: ${reply}`;
      },
      pos,
    );
  }
  function stand(stance: Stance) {
    if (army < 0 || !selected.length) {
      say('Pick a captain first.');
      return;
    }
    const lead = info.own.find((unit) => selected.includes(unit.id));
    const stopped = info.own.filter(
      (unit) => selected.includes(unit.id) && unit.caution === -1 && unit.stance === stance,
    );
    if (stopped.length) {
      submit(
        { type: 'field', ids: stopped.map((unit) => unit.id), stance },
        `${info.realm.captains?.[army].name ?? 'Nessa'}: We go on.`,
        stopped[0].goal,
      );
      return;
    }
    const leader = info.realm.captains?.[army];
    const waiting =
      !leader?.away &&
      (leader?.temper ?? army) === 2 &&
      !info.trained &&
      lead &&
      !lead.repeat &&
      lead.stance !== 'back';
    const dest = stance === 'back' && !waiting ? keeps.player : lead;
    const words = {
      hold: 'We hold here.',
      press: 'We will give chase.',
      back: waiting ? 'Leave now? Order Fall back again.' : 'We fight our way home.',
    };
    submit(
      { type: 'field', ids: selected, stance },
      `${leader?.name ?? captains[army].name}: ${words[stance]}`,
      dest,
    );
  }
  function deal(place: string, deal: CourtDeal, call?: number) {
    const seat = info.seats.find((item) => item.id === place)!;
    const replies: Record<CourtDeal, string> = {
      bread: 'The bread arrived.',
      tower: 'Our watchtower can see the road.',
      store: '60 food set aside for winter.',
      mill: 'The mill is running again.',
      gift: 'The gift arrived. A deed must earn the oath.',
      pledge: info.villages
        ? `${seat.name} expects your grain at ${clock(info.tick + 30)}. Keep 30 food for the promise or lose Word and favor.`
        : 'Keep 30 food for the promise.',
      feast: 'The hall is full.',
      grain: 'We bought 35 food.',
      relief: `Our harvest fed ${seat.name}.`,
      send_food: `We sent 80 food to ${seat.name}.`,
      aid: 'The supplies arrived.',
      lie: 'The court believes your lie.',
      answer: 'The court thanks you.',
      // houses
      join_feud: `You joined ${seat.name} in the feud.`,
      call_banners: `${seat.name}’s banners march with you.`,
      marriage: `A marriage pact binds ${seat.name} to you.`,
      assassinate: `An assassin rides for ${seat.name}.`,
    };
    submit({ type: 'court', place, deal, call }, replies[deal], seat);
  }
  function save() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(recordYear(year))], { type: 'application/json' }),
    );
    link.download = `next-war-${year.seed}-${year.tick}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function closePanel() {
    parley?.close();
    court = '';
    previewVillage = '';
    works = false;
    help = false;
    get('#court').scrollTop = 0;
  }
  function close() {
    closePanel();
    raising = false;
  }
  function showMoment(tick: number) {
    memoryView = senses(recallYear(year, tick), 'player');
    field.update(memoryView);
  }
  function toggleLedger(name: string) {
    const showing = court === name && !works && !help;
    closePanel();
    if (!showing) court = name;
  }
  function action(name: string) {
    const village = info.villages?.find((site) => site.id === (court || previewVillage));
    switch (name) {
      case 'parley':
        court = previewVillage = '';
        works = help = false;
        parley?.toggle();
        break;
      case 'pause':
        paused = !paused;
        if (paused && teacher?.topic === 'weather') teacher.dismiss();
        if (!paused && !info.tick) until = 0;
        break;
      case 'sound':
        sound.muted = !sound.muted;
        valley.mute(sound.muted);
        brain?.audio.mute(sound.muted);
        break;
      case 'shake':
        field.shake = !field.shake;
        break;
      case 'map':
        field.focus();
        close();
        break;
      case 'knowledge':
      case 'market':
      case 'keep':
        closePanel();
        court = name;
        until = 0;
        break;
      case 'supplies':
        parley?.close();
        previewVillage = '';
        if (!info.seats.some((seat) => seat.id === court)) court = '';
        works = !works;
        help = false;
        break;
      case 'close':
        closePanel();
        break;
      case 'help':
        parley?.close();
        previewVillage = '';
        get('#court').scrollTop = 0;
        help = !help;
        works = false;
        court = '';
        break;
      case 'raise':
        raising = !raising;
        break;
      case 'locate': {
        const lead = info.own.find((unit) => selected.includes(unit.id));
        field.focus(lead ?? keeps.player, 1.65);
        close();
        break;
      }
      case 'guard': {
        const post = guardPost(info, selected);
        if (!post) break;
        const { seat, guard } = post;
        submit(
          { type: 'field', ids: [guard.id], stance: 'hold', pos: point(seat) },
          `${troops[guard.kind].name} will guard ${seat.name}. Send the rest ahead.`,
          seat,
        );
        selected = selected.filter((id) => id !== guard.id);
        break;
      }
      case 'improve':
        if (village)
          submit(
            { type: 'build', work: 'improve', place: village.id },
            `${village.name} now produces 50% more.`,
          );
        break;
      case 'raid':
      case 'send':
        if (village) {
          move(village, name === 'raid' ? 'press' : 'hold');
          court = village.id;
          break;
        }
        move(
          info.seats.find((seat) => seat.id === court)!,
          court === 'redreach' || court === 'saltmere' ? 'hold' : undefined,
        );
        break;
      case 'fight': {
        const fight = fightReport(info, selected);
        if (!fight) break;
        close();
        field.focus(fight.pos, 2.3);
        say(fight.text, 2);
        break;
      }
      case 'save':
        if (info.winner) save();
        break;
      case 'title':
        if (flags.get('demo') === '1') {
          const title = new URL(location.href);
          title.searchParams.delete('demo');
          history.replaceState(null, '', title);
        }
        location.reload();
        break;
      case 'report':
        ceremonyStep = 0;
        break;
      case 'next':
        ceremonyStep++;
        if (ceremonyStep < 5) field.focus(info.seats[ceremonyStep], 2.45);
        else if (council?.moment) {
          showMoment(council.moment.tick);
          field.focus(council.moment.pos, 1.55);
        } else field.focus();
        sound.play(ceremonyStep === 5 ? 'crown' : 'oath');
        break;
      case 'compare':
        if (memoryView && council?.moment) {
          const tick = council.moment.tick;
          showMoment(memoryView.tick === tick ? tick - 1 : tick);
        }
        break;
      case 'again': {
        brain?.reset();
        story = undefined;
        year = begin(crypto.getRandomValues(new Uint32Array(1))[0], chosen, year.bequest);
        plans?.reset();
        try {
          localStorage.removeItem(stash);
        } catch {}
        book = memory(undefined, guessing, profile);
        forgotten = false;
        rival.replaceChildren();
        chosen = null;
        council = undefined;
        memoryView = undefined;
        lastVoice = -60;
        voiceUntil = 0;
        lastNews = '';
        readNews = 0;
        army = -1;
        selected = [];
        elapsed = 0;
        firstOrder = false;
        paused = !!year.legacy;
        slow = false;
        until = 0;
        close();
        field.reset();
        if (year.legacy) showMemories(root, year, render);
        refresh(true);
        if (profile) say(opening(profile), 7);
        break;
      }
    }
  }
  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    sound.wake();
    valley.wake();
    const data = button.dataset;
    if (data.rescue === 'gate') return move(keeps.enemy, 'hold');
    if (info.heroes && heroClick(data, info, submit, (pos) => field.focus(pos, 2.1))) return;
    if (info.ashen) {
      const ash = info.ashen;
      if (data.ash === 'offer' || data.ash === 'accept' || data.ash === 'decline')
        submit({ type: 'ashen', action: data.ash }, () => info.news.at(-1)?.text ?? 'Terms sent.');
      if (data.tomb) field.focus(ash.barrows[Number(data.tomb)], 1.85);
      if (data.seal) move(ash.barrows[Number(data.seal)], 'hold');
      if (data.ashSite) {
        court = data.ashSite;
        field.focus(
          info.villages!.find((site) => site.id === court),
          1.85,
        );
      }
      if (data.plea) {
        const place = ash.pleas[Number(data.plea)];
        field.focus(place, 1.85);
        move(place, 'hold');
      }
    }
    // siege
    if (info.siege) {
      if (data.siege === 'sally')
        submit(
          { type: 'siege', action: 'sally' },
          () => info.news.at(-1)?.text ?? 'Sally ordered.',
        );
      if (data.siege === 'accept' || data.siege === 'decline')
        submit(
          { type: 'siege', action: data.siege },
          () => info.news.at(-1)?.text ?? 'Siege terms answered.',
        );
      if (data.siegeOffer) {
        const pay: SiegePay | null =
          data.siegeOffer === 'gold'
            ? { kind: 'gold', amount: siegeRules.termsGold }
            : data.siegeOffer === 'village' && data.village
              ? { kind: 'village', id: data.village }
              : data.siegeOffer === 'oath' && data.court
                ? { kind: 'oath', court: data.court as Region }
                : null;
        if (pay)
          submit(
            { type: 'siege', action: 'offer', pay },
            () => info.news.at(-1)?.text ?? 'Siege terms offered.',
          );
      }
      if (data.siegeLadder)
        submit(
          { type: 'siege', action: 'ladder', id: data.siegeLadder },
          () => info.news.at(-1)?.text ?? 'Ladders fitted.',
        );
      if (data.siegeRebuild)
        submit(
          { type: 'siege', action: 'rebuild', tower: Number(data.siegeRebuild) },
          () => info.news.at(-1)?.text ?? 'Tower rebuilding.',
        );
      if (data.siegeTower) {
        const tower = info.siege.home.towers.find((item) => item.id === Number(data.siegeTower));
        if (tower) field.focus(tower, 1.85);
      }
    }
    if (data.ledger) toggleLedger(data.ledger);
    if (info.relics && (data.ruin || data.search)) {
      const pos = relicDestination(info.relics, (data.ruin ?? data.search)!);
      if (pos) {
        field.focus(pos, 1.85);
        if (data.search) move(pos, 'hold');
        else closePanel();
      }
    }
    if (data.use === 'horn' || data.use === 'veil')
      submit(
        { type: 'relic', use: data.use },
        data.use === 'horn' ? 'Loyalty holds for 60s.' : 'Hidden for 45s.',
      );
    if (!button.closest('#parley') && (data.court || data.army || data.act === 'keep'))
      parley?.close();
    if (data.act === 'dismiss-lesson') return teacher?.dismiss();
    if (data.act) action(data.act);
    if (data.spy)
      submit(
        { type: 'spy', target: data.spy as SpyTarget },
        `Spy sent · ${spyRules.travel}s to arrive.`,
      );
    if (data.army) pick(Number(data.army));
    if (data.reward)
      submit(
        { type: 'reward', army: Number(data.reward) },
        `${info.realm.captains![Number(data.reward)].name} rewarded.`,
      );
    if (data.sway)
      submit({ type: 'sway', army: Number(data.sway) }, 'The rival army stands aside.');
    if (data.unit) pick(army, data.unit);
    if (data.stance) stand(data.stance as Stance);
    if (data.build) {
      const work = data.build as Building;
      submit(
        { type: 'build', place: 'keep', work },
        `${design(work).name} started · ${design(work).seconds}s.`,
      );
    }
    if (data.give && data.get) {
      const give = data.give as Resource,
        get = data.get as Resource;
      const amount = quote(info.prices!, give, get, marketRate(info.seats, info.side));
      submit({ type: 'trade', give, get }, `Traded ${lot} ${give} for ${amount} ${get}.`);
    }
    if (data.raise) {
      const kind = data.raise as Troop;
      const site = info.villages?.find((village) => village.id === data.place);
      submit(
        { type: 'raise', army, kind, ...(site && { place: site.id }) },
        `${troops[kind].name} joined ${info.realm.captains?.[army].name ?? captains[army].name} at ${site?.name ?? 'Dawn Keep'}.`,
        site ?? keeps.player,
      );
    }
    if (data.court) {
      court = data.court;
      until = 0;
      help = false;
      works = false;
    }
    if (data.defend) {
      const site = info.villages?.find((site) => site.id === data.defend);
      if (site) move(site, 'hold');
    }
    if (data.deal)
      deal(
        data.post ?? info.seats.find((seat) => seat.id === court)?.id ?? 'elderfen',
        data.deal as CourtDeal,
      );
    if (data.ignite && data.kiln)
      submit(
        { type: 'ignite', id: data.kiln, wood: Number(data.ignite) },
        'Fire lit. Move clear of the trees.',
      );
    if (data.bridge) {
      const crossing = Number(data.bridge) as -14 | 14;
      submit(
        { type: 'bridge', crossing, repair: !!info.bridge },
        info.bridge ? 'The road is open.' : 'The bridge burns in 10 seconds.',
        { x: 0, z: crossing },
      );
    }
    if (data.aid) deal(data.aid, 'aid');
    if (data.answer) {
      const call = info.calls.find((item) => item.id === Number(data.answer));
      if (call) {
        deal(call.place, 'answer', call.id);
      }
    }
    if (data.spoil && !chosen) {
      chosen = data.spoil as Spoil;
      memoryView = undefined;
      field.update(info);
      field.focus({ x: 0, z: 0 }, 0.88);
      try {
        localStorage.setItem(stash, chosen);
      } catch {}
      sound.play('oath');
    }
    render();
  });
  root.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-court]')?.dataset.court;
    if (id && !info.winner && !help)
      move(
        info.seats.find((seat) => seat.id === id)!,
        'hold',
      );
  });
  canvas.onwheel = (event) => field.wheel(event.deltaY);
  canvas.onpointerdown = (event) => {
    if (info.winner || help) return;
    sound.wake();
    valley.wake();
    hover = undefined;
    previewVillage = '';
    canvas.setPointerCapture(event.pointerId);
    drag = { x: event.offsetX, y: event.offsetY, moved: false };
  };
  canvas.onpointermove = (event) => {
    if (!drag) {
      if (!info.winner && !help && event.pointerType === 'mouse') {
        hover = { x: event.offsetX, y: event.offsetY };
        const preview =
          !court &&
          !works &&
          !parley?.open &&
          info.villages?.find((site) => field.onVillage(site, event.offsetX, event.offsetY));
        const id = preview ? preview.id : '';
        if (previewVillage !== id) {
          previewVillage = id;
          render();
        }
        scout.style.setProperty('--pointer', `${hover.x}px`);
        scout.style.top = `${hover.y}px`;
      }
      return;
    }
    const dx = event.offsetX - drag.x,
      dy = event.offsetY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    field.pan(dx, dy);
    drag = { x: event.offsetX, y: event.offsetY, moved: true };
  };
  canvas.onpointerleave = (event) => {
    hover = undefined;
    if (
      previewVillage &&
      !(event.relatedTarget instanceof Node && get('#court').contains(event.relatedTarget))
    ) {
      previewVillage = '';
      render();
    }
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onpointerup = (event) => {
    const tap = drag && !drag.moved;
    drag = null;
    if (!tap || info.winner) return;
    const pos = field.at(event.offsetX, event.offsetY);
    const tomb = info.ashen?.barrows.find((site) =>
      field.onTown(site, event.offsetX, event.offsetY),
    );
    const neutral = currentEvent?.neutral;
    const found = field.pick<(typeof info.own)[number] | (typeof info.foes)[number]>(
      neutral && selected.length ? [neutral, ...info.own] : info.own,
      event.offsetX,
      event.offsetY,
    );
    const town = info.seats.find((seat) => field.onTown(seat, event.offsetX, event.offsetY));
    const village = info.villages?.find((site) =>
      field.onVillage(site, event.offsetX, event.offsetY),
    );
    if (
      info.realm.keep &&
      event.button === 0 &&
      field.onTown(keeps.player, event.offsetX, event.offsetY)
    ) {
      action('keep');
    } else if (tomb && event.button === 0 && !found) {
      closePanel();
      court = 'ashen';
    } else if (tomb && event.button !== 0 && selected.length) move(tomb);
    else if (village && event.button === 0) {
      parley?.close();
      court = village.id;
      works = false;
      until = 0;
    } else if (village && selected.length) move(village);
    else if (found && !('army' in found)) move(found);
    else if (event.button === 0 && found) pick(found.army, found.id);
    else if (event.button === 0 && town) pins[info.seats.indexOf(town)].click();
    else if (town && selected.length) move(town, 'hold');
    else if (selected.length) move(pos);
    else close();
    render();
  };
  window.addEventListener('keydown', (event) => {
    if (naming?.dialog.open || parley?.confirm.open || root.querySelector('.war-book[open]'))
      return;
    if (prologue?.active) {
      event.preventDefault();
      if (!event.repeat) prologue.skip();
      return;
    }
    if (
      brain &&
      ['b', 'n'].includes(event.key.toLowerCase()) &&
      !event.altKey &&
      !event.metaKey &&
      !event.ctrlKey
    ) {
      event.preventDefault();
      if (!event.repeat && event.key.toLowerCase() === 'b') brain.toggle();
      else if (!event.repeat && !info.winner) naming?.open();
      return;
    }
    if (info.winner) return;
    const key = event.key.toLowerCase();
    if (teacher && (event.ctrlKey || event.metaKey || event.altKey)) return;
    if (
      teacher &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !(
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLTextAreaElement
      )
    ) {
      if (key === '?' || (!help && Object.hasOwn(ledgers, key))) {
        event.preventDefault();
        if (event.repeat) return;
        if (key === '?') action('help');
        else toggleLedger(ledgers[key as keyof typeof ledgers]);
        render();
        return;
      }
      const panel = get('#court');
      if (help || panel.classList.contains('ledger')) {
        const scroll = {
          arrowup: -42,
          arrowdown: 42,
          pageup: -panel.clientHeight * 0.8,
          pagedown: panel.clientHeight * 0.8,
        };
        if (Object.hasOwn(scroll, key)) {
          event.preventDefault();
          panel.scrollTop += scroll[key as keyof typeof scroll];
          return;
        }
      }
    }
    if (!help && parley && key === 'v' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (!event.repeat) action('parley');
      render();
      return;
    }
    if (
      key !== 'escape' &&
      (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement)
    )
      return;
    if (key === 'tab' || key === ' ') event.preventDefault();
    if (event.repeat) return;
    if (key === 'tab') slow = true;
    if (key === 'escape') {
      if (help || court || works || previewVillage || parley?.open) closePanel();
      else if (!parley?.dismissOffer()) {
        if (raising) raising = false;
        else return teacher?.dismiss();
      }
      render();
      return;
    }
    if (!help) {
      if (key === ' ') action('pause');
      if (key === 'i' && info.knowledge && !event.ctrlKey && !event.metaKey && !event.altKey)
        action(court === 'knowledge' ? 'close' : 'knowledge');
      if (key === 'k' && info.realm.keep && !event.ctrlKey && !event.metaKey && !event.altKey)
        action('keep');
      if (/^[123]$/.test(key)) pick(Number(key) - 1);
      if (key === 'h' || key === 'p' || key === 'f')
        stand(({ h: 'hold', p: 'press', f: 'back' } as const)[key]);
    }
    render();
  });
  window.addEventListener('keyup', (event) => {
    if (event.key === 'Tab') {
      slow = false;
      render();
    }
  });
  window.addEventListener('blur', () => {
    slow = false;
  });
  window.addEventListener('resize', () => field.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      paused = true;
      render();
    }
  });
  function advance(seconds: number) {
    for (let index = 0; index < seconds && !year.winner; index++) {
      if (plans?.step()) firstOrder = true;
      if (year.tick % 15 === 0 && (year.tick || !book.turn)) playTurn(year, 'enemy', book);
      stepYear(year);
      if (year.politics) answerAlarm(year, 'enemy', book);
      if (book.guess) witness(senses(year, 'enemy'), book.guess);
    }
    refresh(seconds > 1);
    if (paused && seconds > 0) elapsed = 0.24;
  }
  function frame(time: number) {
    const dt = Math.max(0, Math.min(0.2, (time - now) / 1000));
    now = time;
    prologue?.step();
    if (freeze > 0) freeze -= dt;
    else if (!paused && !help && !naming?.dialog.open && !parley?.confirm.open && !info.winner) {
      elapsed += dt * (slow ? 0.2 : 1);
      if (elapsed >= 1) {
        elapsed--;
        advance(1);
      }
    }
    const weather = memoryView ?? info;
    const intensity = (event?: { start: number; end: number } | null) =>
      event ? Math.min(1, (weather.tick - event.start + 1) / 5, (event.end - weather.tick) / 5) : 0;
    const rain = intensity(weather.world?.rain);
    const blizzard = intensity(weather.world?.blizzard);
    valley.listen({
      rain,
      blizzard,
      season: Math.min(2, Math.floor(info.tick / 480)) as 0 | 1 | 2,
      dusk: info.tick % 480 >= 420,
      fighting: info.own.filter((unit) => info.tick - unit.fired <= 2).length + info.shots.length,
      burning: (info.villages ?? []).filter((site) => info.tick < site.burnedUntil).length,
      paused: paused || !!help || !!info.winner,
    });
    life.draw(info, time, field.look(), paused || !!help || !!info.winner);
    sky.draw(
      {
        season: Math.min(2, Math.floor(info.tick / 480)) as 0 | 1 | 2,
        dusk: info.tick % 480 >= 420,
        rain,
        blizzard,
        paused: paused || !!help || !!info.winner,
      },
      time,
      field.look(),
    );
    field.draw(
      memoryView ?? info,
      info.winner ? [] : selected,
      time,
      dt,
      elapsed,
      !!info.winner,
      currentEvent,
    );
    if (!info.winner) {
      const neutral = currentEvent?.neutral;
      const unit =
        !help &&
        !previewVillage &&
        hover &&
        field.pick(
          neutral ? [neutral, ...info.own, ...info.foes] : [...info.own, ...info.foes],
          hover.x,
          hover.y,
        );
      if (unit) {
        const troop = troops[unit.kind];
        const ally = info.own.find((friend) => friend.id === unit.id);
        const rival = info.foes.find((foe) => foe.id === unit.id)?.captain;
        const leader =
          unit === neutral
            ? currentEvent?.kind === 'bandits'
              ? 'Bandit camp'
              : 'Deserters'
            : ally
              ? (info.realm.captains?.[ally.army].name ?? captains[ally.army].name)
              : rival
                ? `Veyra’s ${rival.name} · ${rival.nature} · ${rival.mood}`
                : 'Veyra';
        const text = `${leader} · ${troop.name} · ${Math.ceil(unit.hp)} health · ${role(unit.kind, !!info.villages)}`;
        if (scout.textContent !== text) {
          scout.textContent = text;
          scout.className = unit === neutral ? 'neutral' : ally ? 'player' : 'enemy';
        }
      }
      if (scout.hidden === !!unit) scout.hidden = !unit;
      const place = (pin: HTMLElement, pos: Pos) => {
        const { x, y } = field.screen(pos);
        const outside = x < 52 || x > innerWidth - 52 || y < 55 || y > innerHeight - 54;
        if (pin.hidden !== outside) pin.hidden = outside;
        if (outside) return;
        const campBelow = neutral && pin.dataset.court === currentEvent?.place && neutral.z > pos.z;
        const wagon = info.world?.wagon;
        const cartBelow = pin.dataset.court && wagon && distance(pos, wagon) < 7;
        const offset = field.labelOffset(pos, !!campBelow || !!cartBelow || y > innerHeight - 221);
        const transform = `translate(${Math.round(x)}px,${Math.round(y + offset)}px) translateX(-50%)`;
        if (pin.style.transform !== transform) pin.style.transform = transform;
      };
      info.seats.forEach((seat, index) => place(pins[index], seat));
      for (const house of houses) place(house.pin, house.pos);
      teacher?.place(field, info, army);
      if (until && time >= until) {
        until = 0;
        render();
      }
      if (!rival.hidden && time >= voiceUntil && !rival.classList.contains('quiet')) render();
    }
    requestAnimationFrame(frame);
  }
  if (import.meta.env.DEV)
    Reflect.set(window, '__NEXT_WAR__', {
      // Heroes: inspect real, referee-validated replay moments in the browser tests.
      ...(import.meta.env.MODE === 'test' && {
        replayMoment(data: ReturnType<typeof recordYear>, pos: Pos) {
          year = replayYear(data);
          paused = true;
          army = -1;
          selected = [];
          refresh(true);
          field.focus(pos, 2.1);
        },
      }),
      snapshot: () => structuredClone(info),
      advance: (seconds: number) => advance(Math.min(THAW, Math.max(0, Math.floor(seconds)))),
      paused: () => paused,
      slow: () => slow,
      selected: () => [...selected],
      screen: (pos: Pos) => field.screen(pos),
      squadScreen: (id: string) => field.squadScreen(id),
    });
  if (profile) say(opening(profile), 7);
  render();
  frame(performance.now());
}
