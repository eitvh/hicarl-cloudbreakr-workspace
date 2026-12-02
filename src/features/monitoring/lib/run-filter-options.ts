import {displayTime, startedDay} from './display-time';

type Run = Record<string, string | number | null>;
const live = (run: Run) => run.status === 'running' && !run.finished_at;
const selectJobFirst = {value: '', label: 'Select a job first', disabled: true};
export const approachOptions = [{value: 'lambda', label: 'Lambda'}, {value: 'manual', label: 'Manual'}];

export function jobOptions(runs: Run[], zone: string, busy: boolean) {
  const jobs = new Map<string, {value: string; label: string; description: string; live: boolean}>();
  for (const run of runs) {
    if (run.job_id == null) continue;
    const id = String(run.job_id);
    const existing = jobs.get(id);
    if (existing) {
      existing.live ||= live(run);
    } else {
      jobs.set(id, {value: id, description: id, live: live(run),
        label: displayTime(run.source_date_from, zone) + ' - ' + displayTime(run.source_date_until, zone)});
    }
  }
  return [{value: '', label: busy ? 'Loading jobs...' : 'Select job', disabled: true}, ...jobs.values()];
}

export function startOptions(runs: Run[], zone: string, selected: string) {
  if (!selected) return [selectJobFirst];
  const days = new Map<string, boolean>();
  for (const run of runs) {
    const day = startedDay(run.started_at, zone);
    if (day) days.set(day, Boolean(days.get(day)) || live(run));
  }
  return [selectJobFirst, {value: 'all', label: 'All start dates'}, ...Array.from(days.keys()).sort().reverse()
    .map(value => ({value, label: displayTime(value, zone), live: days.get(value)}))];
}

export function attemptOptions(runs: Run[], zone: string, day: string, selected: string) {
  if (!selected) return [selectJobFirst];
  return [selectJobFirst, {value: 'all', label: 'All attempts'}, ...runs
    .filter(run => day === 'all' || startedDay(run.started_at, zone) === day)
    .map(run => ({value: String(run.attempt_no), label: 'Attempt ' + run.attempt_no + ' | ' + String(run.status).replaceAll('_', ' '),
      description: 'Started ' + displayTime(run.started_at, zone), live: live(run)}))];
}
