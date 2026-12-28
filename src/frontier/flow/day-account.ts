import { cityClose, dayEnd, dayReading, lastCall } from '../../sim/ardea-day';
import type { OperationSave } from './operation-save';

export function dayAccount(run?: OperationSave, escaped = false) {
  const port = run?.harbor;
  const cargo = run?.route?.result;
  return [
    port ? 'Port held by the ' + port.city + '.' : 'The army kept the port.',
    port?.message,
    escaped ? 'Marcus is free.' : port?.personal || (run?.state.freed ? 'Marcus is free.' : 'Marcus remains in custody.'),
    !port && 'The families stayed ashore.',
    cargo === 'watch'
      ? 'The Watch took the weapons.'
      : cargo === 'merchant'
        ? 'The merchants took the weapons.'
        : cargo === 'army'
          ? 'The army took the weapons.'
          : 'No delivery reached the port.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function dayNotice(seconds: number, chart: boolean, atPort: boolean) {
  if (seconds >= dayEnd) return '';
  const clock = dayReading(seconds);
  if (seconds >= cityClose) return clock + ' · Enter to finish';
  if (seconds >= lastCall && (chart || seconds < lastCall + 10 || seconds >= cityClose - 60))
    return (
      clock +
      (atPort
        ? ' · Hold your ground. Only arrivals count.'
        : ' · Reach the port. Orders still on the road won’t count.')
    );
  return chart ? clock : '';
}
