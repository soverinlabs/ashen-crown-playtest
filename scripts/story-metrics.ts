type Trial = { positive: boolean };

function metrics(hits: number, picks: number, positives: number, wars: number) {
  return { hits, picks, precision: hits / (3 * wars), recall: hits / Math.max(1, positives) };
}

export function score<Row extends Trial>(range: Row[][], choose: (group: Row[]) => Row[]) {
  let hits = 0,
    positives = 0,
    picks = 0;
  for (const group of range) {
    const chosen = choose(group);
    hits += chosen.filter((row) => row.positive).length;
    picks += chosen.length;
    positives += group.filter((row) => row.positive).length;
  }
  return metrics(hits, picks, positives, range.length);
}

export function randomBaselines(range: Trial[][], draws = 10000) {
  let state = 2026;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  }
  let expected = 0,
    simulated = 0,
    positives = 0,
    picks = 0;
  for (const group of range) {
    const count = Math.min(3, group.length);
    const hits = group.filter((row) => row.positive).length;
    expected += (count * hits) / group.length;
    positives += hits;
    picks += count;
    const pool = group.slice();
    for (let draw = 0; draw < draws; draw++) {
      for (let index = 0; index < count; index++) {
        const swap = index + Math.floor(random() * (pool.length - index));
        [pool[swap], pool[index]] = [pool[index], pool[swap]];
        simulated += Number(pool[index].positive);
      }
    }
  }
  return {
    'Random (expected)': metrics(expected, picks, positives, range.length),
    'Random (simulated)': metrics(simulated / draws, picks, positives, range.length),
  };
}
