import { useEffect, useId, useState, type ReactNode } from 'react';
import type { ReportingSelection, ReportingSelectionPatch, ReportingPeriod, ReportingView, ReportingComparison } from '@/lib/reportingSelection';
import { requestedReportingRange, reportingLondonToday, validReportingDate } from '@/lib/reportingRange';
import './shared-reporting-controls.css';

type Props = {
  selection: ReportingSelection;
  onChange: (patch: ReportingSelectionPatch) => void;
  contextLabel?: string;
  disabled?: boolean;
  className?: string;
  includeNoComparison?: boolean;
  sharedAcrossPages?: boolean;
  children?: ReactNode;
  presentation?: 'segments' | 'dropdowns';
  comparisonMonths?: readonly { from: string; label: string; disabled?: boolean }[];
  unavailable?: {
    period?: readonly ReportingPeriod[];
    view?: readonly ReportingView[];
    comparison?: readonly ReportingComparison[];
    amount?: readonly ('total' | 'per-order')[];
  };
  availabilityNote?: string;
};

/** Shared display preferences; every page independently checks its own source evidence. */
export function SharedReportingControls({ selection, onChange, contextLabel, disabled = false, className = '', includeNoComparison = false, sharedAcrossPages = false, unavailable, availabilityNote, presentation = 'segments', comparisonMonths = [], children }: Props) {
  const noteId = useId();
  const [draftFrom, setDraftFrom] = useState(selection.customFrom);
  const [draftTo, setDraftTo] = useState(selection.customTo);
  const [dateError, setDateError] = useState('');
  useEffect(() => { setDraftFrom(selection.customFrom); setDraftTo(selection.customTo); setDateError(''); }, [selection.customFrom, selection.customTo]);
  const today = reportingLondonToday();
  const choosePeriod = (period: ReportingPeriod) => {
    setDateError('');
    if (period === 'custom' && selection.period !== 'custom') {
      const range = requestedReportingRange(selection);
      onChange({ period, customFrom: range?.from ?? selection.customFrom, customTo: range?.to ?? selection.customTo });
    } else onChange({ period });
  };
  const applyDates = () => {
    if (!validReportingDate(draftFrom) || !validReportingDate(draftTo) || draftFrom > draftTo || draftTo > today) {
      setDateError('Choose valid dates, with the start on or before the end and neither date in the future.');
      return;
    }
    setDateError(''); onChange({ period: 'custom', customFrom: draftFrom, customTo: draftTo });
  };
  const periods: readonly { value: ReportingPeriod; label: string }[] = [
    { value: 'last-week', label: 'Last week' }, { value: 'last-month', label: 'Last month' },
    { value: 3, label: '3 months' },
    { value: 6, label: '6 months' },
    { value: 12, label: '12 months' },
    { value: 'custom', label: 'Custom dates' },
  ];
  const comparisonValue = selection.comparison === 'custom' && selection.comparisonMonth ? `month:${selection.comparisonMonth}` : selection.comparison;
  const selectComparison = (value: string) => {
    if (value.startsWith('month:')) onChange({ comparison: 'custom', comparisonMonth: value.slice(6) });
    else if (value === 'last-year' || value === 'rolling' || value === 'none') onChange({ comparison: value });
  };
  return <section className={`shared-reporting-controls ${className}`} aria-label="Reporting controls" aria-describedby={availabilityNote ? noteId : undefined}>
    <div className="src-control-row src-primary-row">
      {presentation === 'dropdowns' ? <label className="src-select-control src-period-select"><span>Period</span><select aria-label="Reporting period" value={String(selection.period)} disabled={disabled} onChange={event => { const value = event.target.value; choosePeriod(value === '3' || value === '6' || value === '12' ? Number(value) as ReportingPeriod : value as ReportingPeriod); }}>{periods.map(option => <option key={String(option.value)} value={String(option.value)} disabled={unavailable?.period?.includes(option.value)}>{option.label}</option>)}</select></label> : <fieldset className="src-control-group src-period" disabled={disabled}><legend>Period</legend><div className="src-segments">
        {(['last-week', 'last-month', 3, 6, 12, 'custom'] as const).map(period => <button type="button" key={period} aria-pressed={selection.period === period} disabled={unavailable?.period?.includes(period)} onClick={() => choosePeriod(period)}>{period === 'last-week' ? 'Last week' : period === 'last-month' ? 'Last month' : period === 'custom' ? 'Custom' : `${period} months`}</button>)}
      </div></fieldset>}
    </div>
    {selection.period === 'custom' && <div className="src-custom-dates">
      <label>From<input type="date" aria-label="Custom start date" value={draftFrom} max={today} disabled={disabled} onChange={event => { setDraftFrom(event.target.value); setDateError(''); }}/></label>
      <label>To<input type="date" aria-label="Custom end date" value={draftTo} max={today} disabled={disabled} onChange={event => { setDraftTo(event.target.value); setDateError(''); }}/></label>
      <button type="button" className="src-apply-dates" disabled={disabled} onClick={applyDates}>Apply dates</button>
      {dateError && <p className="src-date-error" role="alert">{dateError}</p>}
    </div>}
    <div className="src-control-row src-secondary-row">
      <fieldset className="src-control-group src-amounts" disabled={disabled}><legend>Amounts</legend><div className="src-segments">
        <button type="button" aria-pressed={!selection.perOrder} disabled={unavailable?.amount?.includes('total')} onClick={() => onChange({ perOrder: false })}>Total</button>
        <button type="button" aria-pressed={selection.perOrder} disabled={unavailable?.amount?.includes('per-order')} onClick={() => onChange({ perOrder: true })}>Per order</button>
      </div></fieldset>
      {presentation === 'dropdowns' ? <label className="src-select-control"><span>View</span><select aria-label="Reporting view" value={selection.view} disabled={disabled} onChange={event => onChange({ view: event.target.value as ReportingView })}><option value="weekly" disabled={unavailable?.view?.includes('weekly')}>Weekly</option><option value="monthly" disabled={unavailable?.view?.includes('monthly')}>Monthly</option></select></label> : <fieldset className="src-control-group" disabled={disabled}><legend>View</legend><div className="src-segments">
        {(['weekly', 'monthly'] as const).map(view => <button type="button" key={view} aria-pressed={selection.view === view} disabled={unavailable?.view?.includes(view)} onClick={() => onChange({ view })}>{view === 'weekly' ? 'Weekly' : 'Monthly'}</button>)}
      </div></fieldset>}
      {presentation === 'dropdowns' ? <label className="src-select-control src-comparison-select"><span>Compare</span><select aria-label="Comparison period" value={comparisonValue} disabled={disabled} onChange={event => selectComparison(event.target.value)}>
        <option value="last-year" disabled={unavailable?.comparison?.includes('last-year')}>Same period last year</option>
        <option value="rolling" disabled={unavailable?.comparison?.includes('rolling')}>{selection.view === 'weekly' ? 'Previous 12-week average' : 'Previous 3-month average'}</option>
        {(includeNoComparison || selection.comparison === 'none') && <option value="none" disabled={unavailable?.comparison?.includes('none')}>No comparison</option>}
        <optgroup label="Choose an earlier period">
          {comparisonMonths.map(month => <option key={month.from} value={`month:${month.from}`} disabled={month.disabled}>{month.label}</option>)}
          {selection.comparison === 'custom' && selection.comparisonMonth && !comparisonMonths.some(month => month.from === selection.comparisonMonth) && <option value={`month:${selection.comparisonMonth}`}>{new Date(`${selection.comparisonMonth}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</option>}
        </optgroup>
      </select></label> : <fieldset className="src-control-group src-compare" disabled={disabled}><legend>Compare</legend><div className="src-segments">
        <button type="button" aria-pressed={selection.comparison === 'last-year'} disabled={unavailable?.comparison?.includes('last-year')} onClick={() => onChange({ comparison: 'last-year' })}>Last year</button>
        <button type="button" aria-pressed={selection.comparison === 'rolling'} disabled={unavailable?.comparison?.includes('rolling')} onClick={() => onChange({ comparison: 'rolling' })}>{selection.view === 'weekly' ? 'Previous 12-week average' : 'Previous 3-month average'}</button>
        {(includeNoComparison || selection.comparison === 'none') && <button type="button" aria-pressed={selection.comparison === 'none'} disabled={unavailable?.comparison?.includes('none')} onClick={() => onChange({ comparison: 'none' })}>None</button>}
        {selection.comparison === 'custom' && <button type="button" aria-pressed disabled={unavailable?.comparison?.includes('custom')} onClick={() => onChange({ comparison: 'custom' })}>Selected month</button>}
      </div></fieldset>}
    </div>
    {(contextLabel || sharedAcrossPages) && <div className="src-summary" aria-live="polite">{contextLabel && <p className="src-context">{contextLabel}</p>}{sharedAcrossPages && <span>Used across all five pages</span>}</div>}
    {children}
    {availabilityNote && <p id={noteId} className="src-context src-availability">{availabilityNote}</p>}
  </section>;
}
