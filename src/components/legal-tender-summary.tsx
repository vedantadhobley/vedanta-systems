import type { FundingOrientation, Measures } from '@/types/legal-tender'
import { formatMoney, stateText } from '@/lib/legal-tender-display'
import { Limitations, panelClass, Value } from './legal-tender-common'

function AmountMeasures({ label, measures }: { label: string; measures: Measures }) {
  return <div className="space-y-1"><h4 className="text-corpo-text/70">{label}</h4><p className="text-lg tabular-nums">{formatMoney(measures.signed_minor_units)}</p>
    <p className="text-sm text-corpo-text/60">{measures.rows} source appearances{measures.unknown_amount_rows !== undefined ? `; ${measures.unknown_amount_rows} with unknown amounts` : ''}</p>
    <details className="text-sm"><summary className="cursor-pointer py-1">Signed amount components</summary><p>Positive: {formatMoney(measures.positive_minor_units)}</p><p>Negative: {formatMoney(measures.negative_minor_units)}</p></details>
  </div>
}

export function LegalTenderSummary({ data }: { data: FundingOrientation }) {
  const gross = data.fec_reported_candidate_gross_receipts
  const direct = data.direct_source_appearance_attribution
  return <div className="space-y-4">
    <p className="text-sm leading-relaxed text-corpo-text/70">These financial domains remain separate. Source appearances are reported records; they do not resolve donor identities. Connection paths do not allocate pooled money.</p>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={panelClass} aria-labelledby="lt-gross"><h3 id="lt-gross" className="text-lg">FEC reported gross receipts</h3>
        <p className="text-2xl tabular-nums">{formatMoney(gross.reported_minor_units)}</p>
        <dl className="space-y-2"><Value label="Availability">{stateText(gross.state)}</Value><Value label="Reported coverage through">{gross.coverage_through ?? 'Not reported'}</Value><Value label="Meaning">{gross.meaning}</Value></dl>
        {gross.raw_value && <p className="text-sm break-words">Reported raw value: {gross.raw_value}</p>}
      </section>
      <section className={panelClass} aria-labelledby="lt-direct"><h3 id="lt-direct" className="text-lg">Direct source appearances</h3>
        <p className="text-sm">Availability: {stateText(data.direct_source_appearance_state)}</p>
        {direct ? <><p className="text-sm text-corpo-text/70">{stateText(direct.state)}</p><div className="grid gap-4 sm:grid-cols-2">
          <AmountMeasures label="Direct" measures={direct.direct} />
          <AmountMeasures label="Explicitly earmarked" measures={direct.explicitly_earmarked} />
          <AmountMeasures label="Unresolved" measures={direct.unresolved} />
          <AmountMeasures label="Memo subtotals (excluded)" measures={direct.excluded_memo_subtotal} />
        </div><p className="text-sm">Memo subtotals add no second payment. Unresolved amounts remain unresolved.</p>
        <Limitations title="Unresolved reasons" items={direct.unresolved_reasons?.map(item => `${item.reason}: ${formatMoney(item.measures.signed_minor_units)} (${item.measures.rows} appearances)`)} /></> : <p>Direct attribution unavailable for this candidate in the selected result.</p>}
      </section>
    </div>
    <section className={panelClass} aria-labelledby="lt-outside-summary"><h3 id="lt-outside-summary" className="text-lg">Outside spending</h3>
      <p>Availability: {stateText(data.independent_expenditure_state)}</p><p className="text-sm text-corpo-text/70">Independent expenditures are separate from campaign receipts. Endpoint views overlap and must not be added.</p>
      {data.independent_expenditure_views?.length ? <div className="grid gap-4 sm:grid-cols-2">{data.independent_expenditure_views.map(view => <div key={view.candidate_role} className="border-t border-corpo-border pt-3 space-y-2">
        <h4>{stateText(view.candidate_role)}</h4><p className="text-sm text-corpo-text/60">{stateText(view.financial_use)}</p>
        <dl className="grid gap-3"><Value label="Signed amount in this endpoint view">{formatMoney(view.measures.total.signed_minor_units)} · {view.measures.total.rows} appearances</Value><Value label="Supporting">{formatMoney(view.measures.supporting.signed_minor_units)}</Value><Value label="Opposing">{formatMoney(view.measures.opposing.signed_minor_units)}</Value></dl>
      </div>)}</div> : <p>No outside spending rows in the selected interpretations.</p>}
    </section>
    <Limitations items={data.limitations} />
    <details><summary className="cursor-pointer py-2">Pinned view and source releases</summary><dl className="grid gap-3 sm:grid-cols-2"><Value label="View ID">{data.view_id}</Value>{Object.entries(data.inputs).map(([key, value]) => <Value key={key} label={stateText(key)}>{value || 'Not reported'}</Value>)}</dl></details>
  </div>
}
