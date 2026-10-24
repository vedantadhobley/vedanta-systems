import { useRef, useState } from 'react'
import { candidateName } from '@/lib/legal-tender-display'
import { useLegalTenderResource } from '@/lib/legal-tender-resource'
import type { Catalog, CatalogEntry, FundingOrientation } from '@/types/legal-tender'
import { controlClass, RequestState } from '@/components/legal-tender-common'
import { LegalTenderSummary } from '@/components/legal-tender-summary'
import { LegalTenderReceipts } from '@/components/legal-tender-receipts'
import { LegalTenderEvidence } from '@/components/legal-tender-evidence'
import { LegalTenderRecord } from '@/components/legal-tender-record'

function FundingView({ entry }: { entry: CatalogEntry }) {
  const resource = useLegalTenderResource<FundingOrientation>(entry.funding_path)
  const [record, setRecord] = useState<{ path: string; kind: 'receipt' | 'outside' } | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const onOpen = (path: string, kind: 'receipt' | 'outside') => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setRecord({ path, kind })
  }
  return <div className="space-y-5"><RequestState {...resource} label="Loading funding evidence…" />
    {resource.data && <>
      <h2 className="text-lg break-words">{candidateName(resource.data.candidate_name)} · {entry.cycle}</h2>
      <LegalTenderSummary data={resource.data} />
      <LegalTenderReceipts data={resource.data} onOpen={path => onOpen(path, 'receipt')} onIntent={() => setRecord(null)} />
      <LegalTenderEvidence data={resource.data} onOpen={path => onOpen(path, 'outside')} onIntent={() => setRecord(null)} />
      {record && <LegalTenderRecord key={record.path} path={record.path} kind={record.kind} onClose={() => { setRecord(null); opener.current?.focus({ preventScroll: true }) }} onOpen={path => setRecord({ path, kind: 'receipt' })} />}
    </>}
  </div>
}

export default function LegalTenderRoute() {
  const catalog = useLegalTenderResource<Catalog>('/v1/candidates')
  const [candidate, setCandidate] = useState('')
  const [cycle, setCycle] = useState('')
  const entries = catalog.data?.entries ?? []
  const candidateIDs = [...new Set(entries.map(entry => entry.candidate_id))]
  const candidateID = candidateIDs.includes(candidate) ? candidate : candidateIDs[0] ?? ''
  const candidateEntries = entries.filter(entry => entry.candidate_id === candidateID)
  const selected = candidateEntries.find(entry => entry.cycle === cycle) ?? candidateEntries[0]
  return <main className="min-w-0 font-mono text-corpo-text space-y-5" aria-label="Legal Tender investigator">
    <div className="space-y-2"><h1 className="text-xl">Legal Tender</h1><p className="text-sm text-corpo-text/70">Candidate funding investigator · private debug preview</p><p className="text-sm leading-relaxed">Browse the published candidate and cycle catalog. Coverage is bounded to these views; an unavailable domain is not a zero-dollar result.</p></div>
    <RequestState {...catalog} label="Loading candidate catalog…" />
    {catalog.data && !entries.length && <p>No published candidate views are available.</p>}
    {selected && <><div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
      <label className="block min-w-0 space-y-1"><span>Candidate</span><select style={{ colorScheme: 'dark' }} className={`${controlClass} w-full min-w-0`} value={candidateID} onChange={event => { setCandidate(event.target.value); setCycle('') }}>{candidateIDs.map(id => {
        const entry = entries.find(value => value.candidate_id === id)!
        return <option key={id} value={id}>{id} · {candidateName(entry.candidate_name)}</option>
      })}</select></label>
      <label className="block min-w-0 space-y-1"><span>Cycle</span><select style={{ colorScheme: 'dark' }} className={`${controlClass} w-full`} value={selected.cycle} onChange={event => setCycle(event.target.value)}>{candidateEntries.map(entry => <option key={entry.cycle} value={entry.cycle}>{entry.cycle}</option>)}</select></label>
    </div><FundingView key={selected.funding_path} entry={selected} /></>}
  </main>
}
