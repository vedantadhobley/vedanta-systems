import type { ReactNode } from 'react'
import { fieldText, stateText } from '@/lib/legal-tender-display'
import type { Fields } from '@/types/legal-tender'

export const controlClass = 'min-h-11 rounded border border-corpo-border bg-black px-3 py-2 text-corpo-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-lavender disabled:opacity-40'
export const buttonClass = `${controlClass} text-left hover:text-corpo-light`
export const panelClass = 'min-w-0 border border-corpo-border p-4 space-y-3'

export function RequestState({ loading, error, label, retry }: { loading: boolean; error: string | null; label: string; retry: () => void }) {
  if (loading) return <p role="status">{label}</p>
  if (error) return <div role="alert" className="space-y-2"><p>{error}</p><button className={buttonClass} onClick={retry}>Retry</button></div>
  return null
}

export function Value({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-corpo-text/60">{label}</dt><dd className="break-words [overflow-wrap:anywhere]">{children}</dd></div>
}

export function SourceFields({ fields }: { fields: Fields }) {
  return <details className="space-y-3"><summary className="cursor-pointer py-2">All original source fields</summary>
    <dl data-testid="source-fields" className="grid min-w-0 gap-3 sm:grid-cols-2">
      {Object.entries(fields).map(([key, value]) => <div key={key} className="min-w-0" data-source-field={key} data-source-null={value === null ? 'true' : 'false'}>
        <dt className="text-sm text-corpo-text/60 break-all">{key}</dt>
        <dd className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{fieldText(value)}</dd>
      </div>)}
    </dl>
  </details>
}

export function Limitations({ items, title = 'Evidence limits' }: { items: string[] | null | undefined; title?: string }) {
  if (!items?.length) return null
  return <details><summary className="cursor-pointer py-2">{title}</summary><ul className="list-disc pl-5 space-y-2 text-sm text-corpo-text/70">{items.map(item => <li key={item} className="break-words">{stateText(item)}</li>)}</ul></details>
}
