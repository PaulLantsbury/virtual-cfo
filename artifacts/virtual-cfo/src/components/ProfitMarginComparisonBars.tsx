import './profit-margin-comparison-bars.css';

type Item = { label: string; current: number | null; comparison: number | null };
const pct = (value: number | null) => value === null ? '—' : `${(value * 100).toFixed(1)}%`;

/** Paired, per-metric scales keep small margin differences visible; values remain explicit. */
export function ProfitMarginComparisonBars({ items, comparisonLabel }: { items: readonly Item[]; comparisonLabel: string }) {
  return <div className="np-margin-comparison" aria-label={`Current and ${comparisonLabel} margin comparisons`}>
    {items.map(item => {
      const magnitude = Math.max(Math.abs(item.current ?? 0), Math.abs(item.comparison ?? 0), 0.0001);
      const bar = (value: number | null, klass: string) => value === null ? <span className="np-margin-missing">—</span> : <div className="np-margin-barline"><i className={klass} style={{ width: `${Math.max(2, Math.abs(value) / magnitude * 100)}%` }}/><span>{pct(value)}</span></div>;
      return <div className="np-margin-item" key={item.label}>
        <strong>{item.label}</strong>
        <div><span className="np-margin-period">Current</span>{bar(item.current, 'current')}</div>
        <div><span className="np-margin-period">{comparisonLabel}</span>{bar(item.comparison, 'comparison')}</div>
      </div>;
    })}
    <p>Each pair is scaled to its own largest absolute margin so the two periods are easy to compare. The percentage labels are the exact checked rates rounded for display.</p>
  </div>;
}
