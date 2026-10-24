import { useState } from 'react'
import { useLegalTenderResource } from '@/lib/legal-tender-resource'
import { fieldText, formatMoney, stateText } from '@/lib/legal-tender-display'
import type { CommitteeEvidence, ConnectionEvidence, EvidencePage, FundingOrientation, OutsideEvidence } from '@/types/legal-tender'
import { buttonClass, Limitations, panelClass, RequestState, Value } from './legal-tender-common'

const names: Record<string, string> = {
  'outside-spending': 'outside spending',
  'candidate-committees': 'candidate committees',
  'committee-connections': 'committee connections',
}

function OutsideCard({ item, onOpen }: { item: OutsideEvidence; onOpen: (path: string) => void }) {
  const interpretation = item.interpretation
  return <article data-testid="outside-record" className="border-t border-corpo-border pt-4 space-y-3">
    <h4 className="break-words">{interpretation.spender_committee_id} · {formatMoney(interpretation.amount_minor_units)}</h4>
    <dl className="grid gap-3 sm:grid-cols-2"><Value label="Support / oppose">{fieldText(interpretation.support_oppose)}</Value><Value label="Candidate roles in this view">{item.candidate_roles.map(stateText).join(', ')}</Value>
      <Value label="Reported candidate">{interpretation.reported_candidate.candidate_id} / {fieldText(interpretation.reported_candidate.name)}</Value><Value label="Interpretation">{stateText(interpretation.state)}</Value>
      <Value label="Reported endpoint state">{stateText(interpretation.reported_endpoint_state)}</Value><Value label="Alternative endpoint state">{stateText(interpretation.alternative_endpoint_state)}</Value>
      <Value label="Alternative candidate">{fieldText(interpretation.alternative_candidate_id)}</Value><Value label="Safe default candidate">{fieldText(interpretation.safe_default_candidate_id)}</Value>
    </dl><Limitations title="Interpretation evidence codes" items={interpretation.evidence_codes} />
    {item.record_path ? <button className={`${buttonClass} max-w-full break-all`} onClick={() => onOpen(item.record_path!)}>Open Schedule E record {interpretation.interpretation_id}</button> : <p>Original Schedule E record unavailable in this serving configuration.</p>}
  </article>
}

export function LegalTenderConnection({ connection }: { connection: ConnectionEvidence }) {
  return <article className="border-t border-corpo-border pt-3 space-y-2">
    <h4 className="break-words">{connection.from_committee_id} → {connection.authorized_committee_id}</h4>
    <p>Selected connection example. No pooled money allocation is established.</p>
    <dl className="grid gap-3 sm:grid-cols-2" aria-label="Published connection qualifications">
      <Value label="Missing reported dates">{connection.has_missing_reported_dates ? 'Yes' : 'No'}</Value>
      <Value label="Decreasing known dates along the path">{connection.has_decreasing_reported_dates ? 'Yes' : 'No'}</Value>
      <Value label="Same-day hops">{connection.has_same_day_hops ? 'Yes' : 'No'}</Value>
      <Value label="Zero or negative hop amounts">{connection.has_nonpositive_amount ? 'Yes' : 'No'}</Value>
    </dl>
    <p className="text-sm text-corpo-text/60">These are published path qualifications. Reported dates are calendar dates, not shared transaction timestamps; path order does not establish chronology. Source day counts days since 1970-01-01.</p>
    <ol className="space-y-2">{connection.hops.map((hop, hopIndex) => <li key={hopIndex} className="break-words space-y-1">
      <p>{hop.sender_committee_id} → {hop.reported_recipient_committee_id}: {formatMoney(hop.signed_amount_minor_units)} ({stateText(hop.flow_role)})</p>
      <p className="text-sm">Reported date, source day: {fieldText(hop.date_days)} · source row {hop.source_row_ordinal}</p>
    </li>)}</ol>
  </article>
}

function EvidenceCollection({ initialPath, kind, onOpen, onIntent }: { initialPath: string; kind: string; onOpen: (path: string) => void; onIntent: () => void }) {
  const [path, setPath] = useState(initialPath)
  const resource = useLegalTenderResource<EvidencePage<OutsideEvidence | CommitteeEvidence | ConnectionEvidence>>(path)
  const data = resource.data
  return <div className="space-y-3"><RequestState {...resource} label={`Loading ${names[kind] ?? 'evidence'}…`} />
    {data && <><p role="status">{data.has_more ? 'Evidence page incomplete' : 'Evidence collection complete'} · {data.items.length} on this page of {data.total_rows} selected rows.</p><p className="text-sm text-corpo-text/60">Scope: {stateText(data.coverage_scope)}</p>
      {!data.items.length && <p>No {names[kind] ?? 'evidence'} rows in the selected view.</p>}
      {data.items.map((item, index) => {
        if (kind === 'outside-spending') return <OutsideCard key={(item as OutsideEvidence).interpretation.interpretation_id} item={item as OutsideEvidence} onOpen={onOpen} />
        if (kind === 'candidate-committees') {
          const committee = item as CommitteeEvidence
          return <article key={committee.committee_id} className="border-t border-corpo-border pt-3 space-y-2"><h4>{committee.committee_id}</h4><p>Authorization: {stateText(committee.candidate_authorization)}</p><Limitations items={committee.coverage_limits} /><details><summary className="cursor-pointer py-2">Reported receipt population</summary><pre className="text-xs whitespace-pre-wrap break-all">{JSON.stringify(committee.reported_receipt_population, null, 2)}</pre></details></article>
        }
        const connection = item as ConnectionEvidence
        return <LegalTenderConnection key={`${connection.from_committee_id}-${index}`} connection={connection} />
      })}
      {data.has_more && data.next_path && <button className={buttonClass} onClick={() => { onIntent(); setPath(data.next_path!) }}>Next evidence page</button>}
      {data.has_more && !data.next_path && <p role="alert">Evidence remains incomplete; no continuation path was provided.</p>}
    </>}
  </div>
}

export function LegalTenderEvidence({ data, onOpen, onIntent }: { data: FundingOrientation; onOpen: (path: string) => void; onIntent: () => void }) {
  const [kind, setKind] = useState<string | null>(null)
  const selected = data.evidence_paths.find(entry => entry.kind === kind)
  return <section className={panelClass} aria-labelledby="lt-evidence"><h3 id="lt-evidence" className="text-lg">Retained evidence</h3><p className="text-sm">Open one bounded collection. Continuation requires an explicit action.</p>
    <div className="flex flex-wrap gap-2">{data.evidence_paths.map(entry => <button className={buttonClass} key={entry.kind} aria-pressed={kind === entry.kind} onClick={() => { onIntent(); setKind(entry.kind) }}>Browse {names[entry.kind] ?? entry.kind}</button>)}</div>
    {selected && <EvidenceCollection key={selected.path} initialPath={selected.path} kind={selected.kind} onOpen={onOpen} onIntent={onIntent} />}
  </section>
}
