// Source: Legal Tender's candidatefundingapi and candidateevidence DTOs.
// Numeric JSON tokens are decoded as strings to preserve original source lexemes.
export type Fields = Record<string, unknown>
export interface EntityName {
  entity_id: string
  entity_kind: string
  state: string
  assertions: { fact_id: string; occurrence_id: string; raw_name: string }[] | null
}
export interface CatalogEntry {
  candidate_id: string
  cycle: string
  view_id: string
  candidate_name: EntityName
  funding_path: string
}
export interface Catalog { catalog_id: string; entries: CatalogEntry[] }
export interface Measures {
  rows: string
  known_amount_rows?: string
  unknown_amount_rows?: string
  signed_minor_units: string
  positive_minor_units: string
  negative_minor_units: string
}
export interface DirectResult {
  state: string
  authorized_committee_ids: string[]
  authorized_committee_scope: Measures
  included_nonmemo_scope: Measures
  direct: Measures
  explicitly_earmarked: Measures
  unresolved: Measures
  excluded_memo_subtotal: Measures
  unresolved_reasons: { reason: string; measures: Measures }[] | null
}
export interface OutsideView {
  candidate_role: string
  financial_use: string
  additive_with_other_views: boolean
  measures: { total: Measures; supporting: Measures; opposing: Measures }
}
export interface RecordAccess { state: string; source_id?: string; coverage_scope: string }
export interface ReceiptPath { committee_id: string; path: string; search_path?: string }
export interface FundingOrientation {
  schema_version: string
  view_id: string
  candidate_id: string
  cycle: string
  candidate_name: EntityName
  inputs: Record<string, string>
  fec_reported_candidate_gross_receipts: {
    state: string
    source: string
    reported_minor_units?: string | null
    coverage_through?: string | null
    observation_state?: string
    raw_value?: string
    meaning: string
  }
  direct_source_appearance_attribution: DirectResult | null
  direct_source_appearance_state: string
  candidate_linked_receipt_state: string
  candidate_linked_receipt_overview: Record<string, string> | null
  candidate_linked_receipt_limitations: string[] | null
  independent_expenditure_state: string
  independent_expenditure_views: OutsideView[] | null
  evidence_collections: { kind: string; rows: string; coverage_scope: string }[]
  evidence_paths: { kind: string; path: string }[]
  receipt_paths: ReceiptPath[]
  receipt_record_access?: RecordAccess & { committee_ids: string[] }
  outside_spending_record_access?: RecordAccess & { records: string }
  terminal_attribution_eligible: boolean
  limitations: string[] | null
}
export interface ReceiptSummary {
  appearance_id: string
  source_row_ordinal: string
  committee_id: string
  reported_name: string | null
  reported_date: string | null
  reported_amount_minor_units: string | null
  reported_amount_state: string
  reported_conduit_committee_id: string | null
  reported_conduit_committee_name: string | null
  reported_receipt_type: string | null
  reported_employer: string | null
  reported_occupation: string | null
  memoed_subtotal: boolean
  memo_text: string | null
  file_number: string | null
  transaction_id: string | null
  attribution_membership: { disposition: string; reason?: string }
  record_path: string
}
export interface ReceiptPage {
  view_id: string
  committee_id: string
  items: ReceiptSummary[]
  has_more: boolean
  next_path: string | null
  after_source_row_ordinal: string
  limitations: string[] | null
  name?: string
  match_policy?: string
  scanned_rows?: string
  scan_scope?: string
  search_complete?: boolean
}
export interface ReceiptRecord {
  view_id: string
  candidate_id: string
  cycle: string
  source_id: string
  summary: ReceiptSummary
  fact_set_id: string
  source_shard_sha256: string
  source_fields: Fields
  limitations: string[] | null
  references_path?: string | null
}
export interface NavigationEvidence {
  source_row_ordinal: string
  reference?: { state: string; source_key_multiplicity: string | null; target_key_multiplicity: string | null; target_source_row_ordinal: string | null }
  topology?: { distinct_exact_reference_peers: string; unsafe_reference_reason_bits: string }
  conduit?: { state: string; amount_comparison: string; reported_conduit_committee_id: string | null }
}
export interface ReceiptReferences {
  view_id: string
  state: string
  root: ReceiptRecord
  evidence: NavigationEvidence
  related: ReceiptRecord | null
  related_evidence: NavigationEvidence | null
  related_record_path: string | null
  root_record_path: string | null
  additional_amount_minor_units: string
  identity_resolved: boolean
  terminal_attribution_eligible: boolean
  neighborhood_scope: string
  limitations: string[] | null
}
export interface OutsideEvidence {
  candidate_roles: string[]
  interpretation: {
    interpretation_id: string
    spender_committee_id: string
    support_oppose: string
    amount_minor_units: string
    reported_candidate: { candidate_id: string; name: string | null }
    state: string
    reported_endpoint_state: string
    alternative_endpoint_state: string
    alternative_candidate_id: string | null
    safe_default_candidate_id: string | null
    evidence_codes: string[] | null
  }
  record_path: string | null
}
export interface CommitteeEvidence {
  committee_id: string
  candidate_authorization: string
  reported_receipt_population: Fields
  coverage_limits: string[] | null
}
export interface ConnectionEvidence {
  from_committee_id: string
  authorized_committee_id: string
  hops: {
    source_row_ordinal: string
    sub_id: string
    sender_committee_id: string
    reported_recipient_committee_id: string
    signed_amount_minor_units: string
    flow_role: string
    transaction_type: string
    reporting_role: string
    date_days: string | null
  }[]
  has_missing_reported_dates: boolean
  has_decreasing_reported_dates: boolean
  has_same_day_hops: boolean
  has_nonpositive_amount: boolean
  allocated_amount_minor_units: string | null
}
export interface EvidencePage<T> {
  kind: string
  view_id: string
  items: T[]
  has_more: boolean
  next_path: string | null
  total_rows: string
  offset: string
  coverage_scope: string
}
export interface OutsideRecord {
  view_id: string
  candidate_id: string
  cycle: string
  source_id: string
  evidence: OutsideEvidence
  source_fact: {
    fact_id: string
    source_release_id: string
    source_fields: Fields
    typed_fields: {
      spender: Fields
      payee: Fields
      candidate: Fields
      expenditure: Fields & { amount: { reported_minor_units: string | null; observation_state: string } }
      filing: Fields
    }
  }
  inputs: Record<string, string>
  limitations: string[] | null
}
