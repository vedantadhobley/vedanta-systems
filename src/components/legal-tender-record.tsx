import { useEffect, useRef, useState } from 'react'
import { useLegalTenderResource } from '@/lib/legal-tender-resource'
import { fieldText, formatMoney, stateText } from '@/lib/legal-tender-display'
import type { OutsideRecord, ReceiptRecord, ReceiptReferences, ReceiptSummary } from '@/types/legal-tender'
import { buttonClass, Limitations, panelClass, RequestState, SourceFields, Value } from './legal-tender-common'

export function ReceiptSummaryFields({ summary }: { summary: ReceiptSummary }) {
  return <dl className="grid gap-3 sm:grid-cols-2">
    <Value label="Reported name">{fieldText(summary.reported_name)}</Value><Value label="Reported amount"><span data-testid="reported-amount" data-minor-units={summary.reported_amount_minor_units ?? ''}>{formatMoney(summary.reported_amount_minor_units)}</span></Value>
    <Value label="Reported date">{fieldText(summary.reported_date)}</Value><Value label="Amount state">{stateText(summary.reported_amount_state)}</Value>
    <Value label="Employer / occupation">{fieldText(summary.reported_employer)} / {fieldText(summary.reported_occupation)}</Value>
    <Value label="Attribution disposition">{stateText(summary.attribution_membership.disposition)}{summary.attribution_membership.reason ? `: ${stateText(summary.attribution_membership.reason)}` : ''}</Value>
    <Value label="Memo subtotal">{summary.memoed_subtotal ? 'Yes — adds no second payment' : 'No'}</Value><Value label="Memo text">{fieldText(summary.memo_text)}</Value>
    <Value label="Reported conduit">{fieldText(summary.reported_conduit_committee_id)} / {fieldText(summary.reported_conduit_committee_name)}</Value>
    <Value label="Reported receipt type">{fieldText(summary.reported_receipt_type)}</Value>
    <Value label="Committee / source row">{summary.committee_id} / {summary.source_row_ordinal}</Value><Value label="File / transaction">{fieldText(summary.file_number)} / {fieldText(summary.transaction_id)}</Value>
  </dl>
}

function References({ path, onOpen }: { path: string; onOpen: (path: string) => void }) {
  const resource = useLegalTenderResource<ReceiptReferences>(path)
  const data = resource.data
  return <section className="space-y-3 border-t border-corpo-border pt-3" aria-label="Receipt reference context">
    <h4>Receipt reference context</h4><RequestState {...resource} label="Loading receipt references…" />
    {data && <><p>{stateText(data.state)}</p><p className="text-sm">Associations add {formatMoney(data.additional_amount_minor_units)}. Identity resolved: {data.identity_resolved ? 'Yes' : 'No'}. Terminal attribution eligible: {data.terminal_attribution_eligible ? 'Yes' : 'No'}.</p>
      <dl className="grid gap-3 sm:grid-cols-2"><Value label="Reference decision">{data.evidence.reference ? stateText(data.evidence.reference.state) : 'No outgoing reference decision'}</Value>
        <Value label="Exact peers">{data.evidence.topology?.distinct_exact_reference_peers ?? 'Not established by sparse evidence'}</Value>
        <Value label="Source / target key multiplicity">{data.evidence.reference?.source_key_multiplicity ?? 'Not assessed'} / {data.evidence.reference?.target_key_multiplicity ?? 'Not assessed'}</Value>
        <Value label="Unsafe reference reason bits">{data.evidence.topology?.unsafe_reference_reason_bits ?? 'Not assessed'}</Value>
        <Value label="Conduit decision">{data.evidence.conduit ? stateText(data.evidence.conduit.state) : 'Not assessed'}</Value><Value label="Amount comparison">{stateText(data.evidence.conduit?.amount_comparison)}</Value></dl>
      {data.related && data.related_record_path ? <div className="space-y-3"><p>Sole exact peer: source row {data.related.summary.source_row_ordinal}. This is a source association.</p><ReceiptSummaryFields summary={data.related.summary} /><button className={buttonClass} onClick={() => onOpen(data.related_record_path!)}>Open related source record</button></div> : <p>No sole exact peer is available. Missing, ambiguous, conflicting, and multiple-peer evidence remains unresolved; no peer is inferred.</p>}
      <p className="text-sm text-corpo-text/60">Scope: {stateText(data.neighborhood_scope)}</p><Limitations items={data.limitations} /><details><summary className="cursor-pointer py-2">Published reference evidence</summary><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(data.evidence, null, 2)}</pre></details>
    </>}
  </section>
}

function ReceiptSource({ data, onOpen }: { data: ReceiptRecord; onOpen: (path: string) => void }) {
  const [references, setReferences] = useState(false)
  return <><ReceiptSummaryFields summary={data.summary} /><SourceFields fields={data.source_fields} />
    <Limitations items={data.limitations} />
    {data.references_path ? <><button className={buttonClass} onClick={() => setReferences(value => !value)}>{references ? 'Hide references' : 'Inspect references'}</button>{references && <References path={data.references_path} onOpen={onOpen} />}</> : <p>Reference navigation unavailable for this source.</p>}
    <details><summary className="cursor-pointer py-2">Source ancestry</summary><dl className="space-y-2"><Value label="Source ID">{data.source_id}</Value><Value label="Fact set ID">{data.fact_set_id}</Value><Value label="Shard SHA-256">{data.source_shard_sha256}</Value></dl></details>
  </>
}

function OutsideSource({ data }: { data: OutsideRecord }) {
  const fields = data.source_fact.typed_fields
  return <><dl className="grid gap-3 sm:grid-cols-2">
    <Value label="Reported spender">{fieldText(fields.spender.name)} / {fieldText(fields.spender.committee_id)}</Value>
    <Value label="Reported payee">{fieldText(fields.payee.name)}</Value>
    <Value label="Reported candidate">{fieldText(fields.candidate.name)} / {fieldText(fields.candidate.candidate_id)}</Value>
    <Value label="Reported support / oppose">{fieldText(fields.candidate.support_oppose_code)} / {fieldText(fields.candidate.support_oppose_description)}</Value>
    <Value label="Reported amount">{formatMoney(fields.expenditure.amount.reported_minor_units)}</Value><Value label="Amount state">{stateText(fields.expenditure.amount.observation_state)}</Value>
    <Value label="Expenditure date">{fieldText(fields.expenditure.expenditure_on)}</Value><Value label="Dissemination date">{fieldText(fields.expenditure.disseminated_on)}</Value>
    <Value label="Description">{fieldText(fields.expenditure.description)}</Value><Value label="Memo">{fieldText(fields.expenditure.memo_text)}</Value>
    <Value label="Endpoint interpretation">{stateText(data.evidence.interpretation.state)}</Value><Value label="Candidate roles">{data.evidence.candidate_roles.map(stateText).join(', ')}</Value>
  </dl><SourceFields fields={data.source_fact.source_fields} /><Limitations items={data.limitations} />
  <details><summary className="cursor-pointer py-2">Typed source and ancestry</summary><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify({ typed_fields: fields, fact_id: data.source_fact.fact_id, source_release_id: data.source_fact.source_release_id, inputs: data.inputs }, null, 2)}</pre></details></>
}

export function LegalTenderRecord({ path, kind, onClose, onOpen }: { path: string; kind: 'receipt' | 'outside'; onClose: () => void; onOpen: (path: string) => void }) {
  const resource = useLegalTenderResource<ReceiptRecord | OutsideRecord>(path)
  const section = useRef<HTMLElement>(null)
  useEffect(() => { section.current?.focus() }, [path])
  return <section ref={section} tabIndex={-1} className={panelClass} data-testid="source-record" aria-label={kind === 'receipt' ? 'Schedule A source record' : 'Schedule E source record'}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg">{kind === 'receipt' ? 'Schedule A source record' : 'Schedule E source record'}</h3><button className={buttonClass} onClick={onClose}>Close source record</button></div>
    <RequestState {...resource} label="Loading source record…" />
    {resource.data && (kind === 'receipt' ? <ReceiptSource data={resource.data as ReceiptRecord} onOpen={onOpen} /> : <OutsideSource data={resource.data as OutsideRecord} />)}
  </section>
}
