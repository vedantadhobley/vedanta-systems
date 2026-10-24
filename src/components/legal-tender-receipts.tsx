import { useState, type FormEvent } from 'react'
import { useLegalTenderResource } from '@/lib/legal-tender-resource'
import { stateText } from '@/lib/legal-tender-display'
import type { FundingOrientation, ReceiptPage, ReceiptPath } from '@/types/legal-tender'
import { buttonClass, controlClass, Limitations, panelClass, RequestState } from './legal-tender-common'
import { ReceiptSummaryFields } from './legal-tender-record'

function ReceiptCommittee({ entry, onOpen, onIntent }: { entry: ReceiptPath; onOpen: (path: string) => void; onIntent: () => void }) {
  const [input, setInput] = useState('')
  const [intent, setIntent] = useState({ path: entry.path, search: false, name: '' })
  const resource = useLegalTenderResource<ReceiptPage>(intent.path)
  const data = resource.data
  const search = (event: FormEvent) => {
    event.preventDefault()
    if (!entry.search_path) return
    onIntent()
    setIntent({ path: `${entry.search_path}?name=${encodeURIComponent(input.trim())}`, search: true, name: input.trim() })
  }
  return <div className="space-y-4">
    {entry.search_path ? <form onSubmit={search} className="space-y-2">
      <label className="block space-y-1"><span>Reported name</span><input className={`${controlClass} w-full`} value={input} onChange={event => setInput(event.target.value)} minLength={2} maxLength={128} required placeholder="Literal name fragment" /></label>
      <p className="text-sm text-corpo-text/60">Case-insensitive literal substring in this committee's reported names. Punctuation and internal spaces are preserved. Matches are source occurrences.</p>
      <div className="flex flex-wrap gap-2"><button className={buttonClass} type="submit">Search receipts</button><button className={buttonClass} type="button" onClick={() => { onIntent(); setIntent({ path: entry.path, search: false, name: '' }) }}>Browse receipts</button></div>
    </form> : <p>Name search unavailable for this source reader.</p>}
    <RequestState {...resource} label="Loading receipt records…" />
    {data && <>
      <div role="status" className="space-y-1"><p>{intent.search ? `${data.search_complete ? 'Search complete' : 'Search incomplete'} for “${data.name ?? intent.name}”.` : data.has_more ? 'Receipt browse incomplete.' : 'Receipt browse complete.'}</p>
        <p className="text-sm text-corpo-text/70">{data.items.length} source occurrences on this page. Showing the current page only.{intent.search ? ` ${data.scanned_rows ?? 'Not reported'} source rows examined in this request.` : ''}</p>
        {intent.search && !data.search_complete && <p className="text-sm">Unexamined source remains, even when this page has no matches. Continue explicitly to complete the search.</p>}
      </div>
      {!data.items.length && <p>{intent.search ? data.search_complete ? 'No matching occurrences on this page. Source scan complete.' : 'No matching occurrences on this page. Search is still incomplete.' : 'No receipt occurrences on this page.'}</p>}
      <div className="space-y-4">{data.items.map(item => <article data-testid="receipt-record" key={item.appearance_id || item.source_row_ordinal} className="border-t border-corpo-border pt-4 space-y-3">
        <h4 className="break-words">Receipt occurrence · source row {item.source_row_ordinal}</h4><ReceiptSummaryFields summary={item} />
        <button className={buttonClass} onClick={() => onOpen(item.record_path)}>Open receipt {item.source_row_ordinal}</button>
      </article>)}</div>
      {data.has_more && data.next_path && <button className={buttonClass} onClick={() => { onIntent(); setIntent(current => ({ ...current, path: data.next_path! })) }}>{intent.search ? 'Continue search' : 'Next receipts'}</button>}
      {data.has_more && !data.next_path && <p role="alert">Source reports more rows but provides no continuation. This result remains incomplete.</p>}
      <Limitations items={data.limitations} />
      {intent.search && <details><summary className="cursor-pointer py-2">Search scope and policy</summary><p className="text-sm">{stateText(data.scan_scope)} · {stateText(data.match_policy)}</p></details>}
    </>}
  </div>
}

export function LegalTenderReceipts({ data, onOpen, onIntent }: { data: FundingOrientation; onOpen: (path: string) => void; onIntent: () => void }) {
  const [committee, setCommittee] = useState('')
  const selected = data.receipt_paths.find(entry => entry.committee_id === committee) ?? data.receipt_paths[0]
  return <section className={panelClass} aria-labelledby="lt-receipts"><h3 id="lt-receipts" className="text-lg">Reported receipt occurrences</h3>
    <p className="text-sm">Availability: {stateText(data.receipt_record_access?.state ?? data.candidate_linked_receipt_state)}</p>
    {selected ? <><label className="block space-y-1"><span>Receipt committee</span><select style={{ colorScheme: 'dark' }} className={`${controlClass} w-full`} value={selected.committee_id} onChange={event => { onIntent(); setCommittee(event.target.value) }}>{data.receipt_paths.map(entry => <option key={entry.committee_id} value={entry.committee_id}>{entry.committee_id}</option>)}</select></label>
      <ReceiptCommittee key={selected.path} entry={selected} onOpen={onOpen} onIntent={onIntent} /></> : <p>Receipt records unavailable for this candidate in the selected view. This does not mean zero receipts.</p>}
    <Limitations items={data.candidate_linked_receipt_limitations} title="Receipt evidence limits" />
  </section>
}
