export function internetUsage() {
  const hosts = new Map<string, number>();
  let count = 0;
  function record(entries: PerformanceEntry[]) {
    for (const entry of entries) {
      if (!/^https?:\/\//i.test(entry.name)) continue;
      const { hostname } = new URL(entry.name);
      if (hostname === '127.0.0.1' || hostname === 'localhost') continue;
      hosts.set(hostname, (hosts.get(hostname) ?? 0) + 1);
      count++;
    }
  }
  function summary() {
    if (!count) return 'Internet: not used this war';
    const details = [...hosts].map(([host, total]) => `${host} (${total})`);
    return `Internet: ${count} ${count === 1 ? 'request' : 'requests'} · ${details.join(', ')}`;
  }
  return { record, summary };
}

const usage = internetUsage();
const observer =
  typeof PerformanceObserver !== 'undefined' &&
  new PerformanceObserver((list) => usage.record(list.getEntries()));
if (observer) observer.observe({ type: 'resource', buffered: true });

export function internetSummary() {
  if (observer) {
    usage.record(observer.takeRecords());
    return usage.summary();
  }
  const current = internetUsage();
  current.record(performance.getEntriesByType('resource'));
  return current.summary();
}
