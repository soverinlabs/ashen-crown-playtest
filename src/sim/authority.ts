import type { Year, YearOrder } from './year';

export function standing(y: Year) {
  const h = y.household!;
  const votes = y.seats.filter((s) => s.oath === 'player').length;
  const trust = y.realms.player.word;
  const work = !!(
    h.done?.length ||
    h.result ||
    h.supplied ||
    (h.localStart && h.freight?.trips === 4)
  );
  const known = work || votes > 0;
  const backed = votes > 0 && trust >= 2;
  const lead = h.fed.some(Boolean);
  const title =
    backed && lead
      ? 'Commander'
      : lead
        ? 'Guard leader'
        : known
          ? 'Local worker'
          : 'Ardea resident';
  return { votes, trust, known, backed, lead, title };
}

export function localOnly(y: Year) {
  if (!y.household?.localStart || y.household.atWar) return false;
  const { known, lead } = standing(y);
  return !(known && lead);
}

export function canDirect(y: Year, unit: Year['units'][number]) {
  return (
    unit.side !== 'player' ||
    y.journal.length < (y.priorOrders ?? 0) ||
    !commandReason(y, unit.army)
  );
}

export function commandReason(y: Year, army: number) {
  if (!y.household) return null;
  if (army < 2)
    return y.household.fed[army]
      ? null
      : y.breakfast === 'waiting'
        ? 'Hire three guards near the market for 6 gold.'
        : 'Hire this squad by the market for 6 gold.';
  const { backed, lead } = standing(y);
  if (!lead) return 'Recruit guards by the market first.';
  return backed ? null : 'The third company needs one town vote and 2 trust.';
}

export function authorityReason(y: Year, o: YearOrder) {
  if (!y.household) return null;
  if (o.type === 'field' && Array.isArray(o.ids)) {
    for (const u of y.units)
      if (u.side === 'player' && o.ids.includes(u.id)) {
        const reason = commandReason(y, u.army);
        if (reason) return reason;
      }
    return null;
  }
  const { known, backed, lead, trust } = standing(y);
  const recruit = 'Recruit guards by the market first.';
  const work = 'Finish a job or win a town vote first.';
  const mandate = 'Win one town vote and reach 2 trust first. Keep a food promise to gain 2 trust.';
  if (o.type === 'household') {
    if (['send', 'fund'].includes(o.action) && !lead) return commandReason(y, 0);
    if (['secure', 'access', 'intercept', 'protector', 'finish'].includes(o.action) && !lead)
      return recruit;
  }
  if (o.type === 'hero' || o.type === 'reward' || o.type === 'raise') {
    const reason = commandReason(y, o.army);
    if (reason) return reason;
    if (o.type === 'raise' && !known) return work;
  }
  if (
    o.type === 'build' ||
    (o.type === 'bridge' && o.repair) ||
    (o.type === 'siege' && o.action === 'rebuild')
  ) {
    if (!known) return work;
    if (trust < 1) return 'Reach 1 trust before directing repairs or construction.';
    if (o.type !== 'bridge') return null;
  }
  if (o.type === 'court' && ['tower', 'call_banners'].includes(o.deal)) {
    const seat = y.seats.find((s) => s.id === o.place);
    if (seat && seat.oath !== 'player' && seat.favor < 2)
      return 'Earn 2 support in ' + seat.name + ' or win its vote first.';
    if (!lead) return recruit;
  }
  if (o.type === 'ignite' || (o.type === 'siege' && o.action === 'ladder')) {
    const unit = y.units.find((u) => u.id === o.id && u.side === 'player');
    if (unit) return commandReason(y, unit.army);
  }
  if (o.type === 'bridge') {
    if (!lead) return recruit;
    if (!o.repair && !backed) return mandate;
  }
  if (!lead && (o.type === 'siege' || o.type === 'ignite' || o.type === 'relic')) return recruit;
  if (
    o.type === 'spy' ||
    o.type === 'sway' ||
    o.type === 'parley' ||
    (o.type === 'answer' && o.accept) ||
    (o.type === 'court' && ['marriage', 'assassinate', 'join_feud'].includes(o.deal))
  )
    if (!backed) return mandate;
  return null;
}
