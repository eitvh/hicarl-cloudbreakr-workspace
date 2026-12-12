import {approachOptions, jobOptions, startOptions, attemptOptions} from '../lib/run-filter-options';
import {comparisonPng} from '../lib/comparison-png';
import {Checkbox} from '@base-ui/react/checkbox';
import {Check, Download, Share2, SlidersHorizontal} from 'lucide-react';
import {Dialog, DialogTrigger, DialogClose, DialogContent, DialogTitle} from '@/components/ui/dialog';
import styles from './comparison-dialog.module.css';
import Image from 'next/image';
import {useEffect, useRef, useState} from 'react';
import {DashboardSelect} from '@/components/dashboard-select';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {displayTime, startedDay} from '../lib/display-time';

type Run = Record<string, string | number | null>;
type Country = {value: string; label: string; icon: string; disabled?: boolean};
const blank = (source: string, region: string) => ({source, region, job: '', day: 'all', attempt: 'all'});
type Selection = ReturnType<typeof blank>;
const usd = (value: number) => '$' + value.toFixed(6);

const extras = {
  'Posts fetched': 'posts_synced',
  'Embeddings completed': 'embeddings_completed',
  'Embeddings reused': 'embeddings_reused',
  'Extractions completed': 'extractions_completed',
  'Embedding API calls': 'embedding_api_calls',
  'Extraction API calls': 'extraction_api_calls',
} as const;
type Extra = keyof typeof extras;
const extraNames = Object.keys(extras) as Extra[];
const preferenceKey = 'monitor-comparison-extra-metrics';

function comparisonCells({runs, busy, countries, zone, index, selection, enabled, change}: {
  runs: Run[]; busy: boolean; countries: Country[]; zone: string; index: number; enabled: Extra[]; selection: Selection; change: (value: Selection) => void;
}) {
  const {source, region, job, day, attempt} = selection;
  const sourceRuns = runs.filter(run => run.region_key === region && run.approach === source && run.job_id != null);
  const jobRuns = sourceRuns.filter(run => String(run.job_id) === job);
  const dated = jobRuns.filter(run => day === 'all' || startedDay(run.started_at, zone) === day);
  const matched = dated.filter(run => attempt === 'all' || String(run.attempt_no) === attempt);
  const sum = (field: string) => matched.reduce((total, run) => total + Number(run[field] || 0), 0);
  const embedding = sum('embedding_estimated_cost_usd');
  const extraction = sum('extraction_estimated_cost_usd');
  const unknown = sum('embedding_unknown_cost_calls') + sum('extraction_unknown_cost_calls');
  const label = (field: string) => field + ' for comparison column ' + (index + 1);

  const published = sum('posts_published');
  const total = embedding + extraction;
  const jobs = jobOptions(sourceRuns, zone, busy);
  const country = countries.find(option => option.value === region);
  const firstRun = jobRuns[0];
  const jobWindow = firstRun && firstRun.approach !== 'manual' && firstRun.source_date_from === firstRun.source_date_until
    ? displayTime(firstRun.source_date_from, zone)
    : jobs.find(option => option.value === job)?.label ?? job;
  const filters = {
    Country: <DashboardSelect label={label('Country')} value={region} options={countries} onChange={value => change(blank(source, value))}/>,
    'Approach': <DashboardSelect label={label('Approach')} value={source} options={approachOptions} onChange={value => change(blank(value, region))}/>,
    'Source job': <DashboardSelect label={label('Source job')} value={job} options={jobs} onChange={job => change({...blank(source, region), job})}/>,
    'Started on': <DashboardSelect label={label('Started on')} value={job ? day : ''} options={startOptions(jobRuns, zone, job)} onChange={day => change({...selection, day, attempt:'all'})}/>,
    'Run attempt': <DashboardSelect label={label('Run attempt')} value={job ? attempt : ''} options={attemptOptions(jobRuns, zone, day, job)} onChange={attempt => change({...selection, attempt})}/>,
  };
  return {
    Selection: <Dialog disablePointerDismissal>
      <DialogTrigger className="group grid w-full min-w-36 gap-1 rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-2" aria-label={label('Edit filters')}>
        <span className="flex items-center gap-2">
          {country && <Image src={country.icon} alt={country.label} width={20} height={14}/>}
          <strong>{region} &middot; <span className="capitalize">{source}</span></strong>
          <SlidersHorizontal aria-hidden="true" size={14} className="ml-auto text-muted-foreground"/>
        </span>
        <span className="text-xs" title={job}>
          {job ? jobWindow : 'Select job'}
        </span>
        {job && <span className="whitespace-normal text-xs text-muted-foreground">
          {day === 'all' ? 'All start dates' : 'Started ' + displayTime(day, zone)} &middot; {attempt === 'all' ? 'All attempts' : 'Attempt ' + attempt}
        </span>}
      </DialogTrigger>
      <DialogContent className={styles.panel}>
        <DialogTitle className={styles.title}>Comparison {index + 1} filters</DialogTitle>
        <div className={styles.group}>{Object.entries(filters).map(([name, control]) => <div key={name} className={styles.row}>
          <span className="block text-xs text-muted-foreground">{name}</span>{control}
        </div>)}</div>
        <footer className={styles.actions}><DialogClose data-slot="button" render={<Button className="min-w-[112px]"/>}>Done</DialogClose></footer>
      </DialogContent>
    </Dialog>,
    'Attempts matched': matched.length || '—',
    'Posts published': matched.length ? published.toLocaleString() : '—',
    ...Object.fromEntries(enabled.map(name => [name, matched.length ? sum(extras[name]).toLocaleString() : '\u2014'])),
    'Embedding': matched.length ? usd(embedding) : '—',
    'Extraction': matched.length ? usd(extraction) : '—',
    'Price per published post': published > 0 ? usd(total / published) : '\u2014',
    'Total cost': <><strong>{matched.length ? usd(total) : '—'}</strong>{unknown > 0 && <small className="block">{unknown} unpriced calls</small>}</>,
  };
}

export function RunComparison({runs, busy, countries, region, source, zone, limited}: {runs: Run[]; busy: boolean; countries: Country[]; region: string; source: string; zone: string; limited: boolean}) {
  const [selections, setSelections] = useState(() => [blank(source, region), blank(source, region)]);
  const [columnMotion,setColumnMotion] = useState<'add'|'remove'|null>(null);
  function resizeColumns(action: 'add'|'remove') {
    if (columnMotion || (action === 'add' ? selections.length >= 4 : selections.length <= 2)) return;
    if (action === 'add') setSelections(current => [...current, blank(source, region)]);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (action === 'remove') setSelections(current => current.slice(0,-1));
    } else {
      setColumnMotion(action);
    }
  }
  useEffect(() => {
    if (!columnMotion) return;
    const timer = window.setTimeout(() => {
      if (columnMotion === 'remove') setSelections(current => current.slice(0,-1));
      setColumnMotion(null);
    }, columnMotion === 'add' ? 260 : 200);
    return () => window.clearTimeout(timer);
  }, [columnMotion]);
  const [enabled, setEnabled] = useState<Extra[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? '[]');
      if (Array.isArray(saved)) setEnabled(extraNames.filter(name => saved.includes(name)));
    } catch { /* Storage is optional. */ }
  }, []);
  function toggleMetric(name: Extra) {
    const next = extraNames.filter(metric => metric === name ? !enabled.includes(metric) : enabled.includes(metric));
    setEnabled(next);
    try { localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch { /* Keep session preferences. */ }
  }
  const columns = selections.map((selection, index) => comparisonCells({
    runs, busy, countries, zone, index, selection, enabled,
    change: value => setSelections(current => current.map((item, i) => i === index ? value : item)),
  }));
  const tableRef = useRef<HTMLTableElement>(null);
  const [exportStatus, setExportStatus] = useState('');
  async function exportImage(copy: boolean) {
    if (!tableRef.current) return;
    try {
      if (copy) {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          setExportStatus('Image copying is unavailable here. Use Download PNG.');
          return;
        }
        await navigator.clipboard.write([new ClipboardItem({'image/png': comparisonPng(tableRef.current, zone)})]);
        setExportStatus('Comparison image copied. Paste it to share.');
      } else {
        const url = URL.createObjectURL(await comparisonPng(tableRef.current, zone));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'job-comparison.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setExportStatus('PNG download started.');
      }
    } catch {
      setExportStatus(copy ? 'Could not copy the image. Use Download PNG.' : 'Could not create the PNG. Please try again.');
    }
  }
  const fields = Object.keys(columns[0]) as (keyof typeof columns[number])[];
  return <Card className={`dash-panel min-w-0 ${styles.comparison}`}>
    <header className={styles.toolbar}><h2>Job comparison</h2>
      <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => void exportImage(true)} title="Copy table as a PNG image"><Share2 size={15}/> Share</Button>
      <Button variant="outline" size="sm" onClick={() => void exportImage(false)}><Download size={15}/> Download PNG</Button>
      <Dialog disablePointerDismissal>
        <DialogTrigger render={<Button variant="outline" size="sm"/>}><SlidersHorizontal size={15}/> Comparison settings</DialogTrigger>
        <DialogContent className={styles.panel}>
          <DialogTitle className={styles.title}>Additional metrics</DialogTitle>
          <div className={styles.group}>{extraNames.map(name => <Checkbox.Root className={styles.option} key={name} checked={enabled.includes(name)} onCheckedChange={() => toggleMetric(name)}>
            <span>{name}</span><span className={styles.checkBox} aria-hidden="true">
              <Checkbox.Indicator><Check size={14} strokeWidth={3}/></Checkbox.Indicator>
            </span>
          </Checkbox.Root>)}</div>
          <footer className={styles.actions}><DialogClose data-slot="button" render={<Button className="min-w-[112px]"/>}>Done</DialogClose></footer>
        </DialogContent>
      </Dialog>
      </div>
    </header>
    {exportStatus && <span role="status" className="text-xs text-muted-foreground">{exportStatus}</span>}
    <p>Compare recorded attempts by start date in {zone}. Total cost combines known embedding and extraction estimates in USD.</p>
    {limited && <p role="status">Only the latest 1,000 attempts across all regions are available. Older jobs and attempts may be missing from totals.</p>}
    <Table ref={tableRef} data-column-motion={columnMotion ?? undefined}>
      <TableHeader><TableRow>
        <TableHead scope="col" className="sticky left-0 z-10 bg-card">Field</TableHead>
        {columns.map((_, index) => <TableHead scope="col" key={index}>Comparison {index + 1}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{fields.map(field => <TableRow key={field} data-extra={Object.hasOwn(extras, field) || undefined} data-total={field === 'Total cost' || undefined}>
        <TableHead scope="row" className="sticky left-0 z-10 bg-card">{field}</TableHead>
        {columns.map((column, index) => <TableCell key={index}>{column[field]}</TableCell>)}
      </TableRow>)}</TableBody>
    </Table>
    <div className={styles.columnActions}>
      {(selections.length < 4 || columnMotion === 'add') && <Button variant="outline" data-pressed={columnMotion === 'add' || undefined} aria-disabled={!!columnMotion} onClick={() => resizeColumns('add')}>Add column</Button>}
      {selections.length > 2 && <Button variant="outline" data-pressed={columnMotion === 'remove' || undefined} aria-disabled={!!columnMotion} onClick={() => resizeColumns('remove')}>Remove last column</Button>}
    </div>
  </Card>;
}
