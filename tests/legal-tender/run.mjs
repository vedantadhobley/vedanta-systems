// Bounded presentation acceptance against the existing dev portal and fixed
// eight-candidate reader. Backend source-oracle gates remain separate evidence.
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const { chromium, webkit } = createRequire('/opt/browser/package.json')('playwright')
const target = new URL(process.env.LEGAL_TENDER_BROWSER_URL || 'http://vedanta-systems-dev:3000/workspace/legal-tender')
if (target.pathname !== '/workspace/legal-tender') throw new Error('Expected the existing Legal Tender workspace route')
const artifactRoot = process.env.LEGAL_TENDER_BROWSER_ARTIFACT_DIR || '/artifacts'
const api = '/api/legal-tender'
const pins = {
  catalog: '29c08c21b0212b69d5a2a7494cdea4759fd1539a55576a0f4ffc4767dbe51e70',
  search: '1b662144faf6a28ce99978ea9d825c3ad55e353ba278ca7dfd86a9811d263f53',
  navigation: '71447b6d752d2d28766080ad64e28d19948657d2b86d5d0fe5acfdfa59636186',
}
const expectedViews = {
  H0AK00105: '9d2f1f19f1c131f9c3cd7b16d38a98c36f2533bcbcdd690d4b377b46645ea672',
  H0CA07095: '1c3798e4962239aa9cfd5aa53da130c527807e9344fa752af30c7a845ccfa57f',
  H2TX08158: '24c301716ca7fc6e5d27b49549a886fc05c91e52914d9af29fb5bb61ff59680e',
  H4NH02399: 'fc73b010541ab82a0d298d78d392932700bece24819f1db0fceaa5b2c3ade28c',
  H4TX02181: 'b620a8de1a71ee25083ded3a62bb6a8f13646e95e40a7bd82f77b163be7fcfa7',
  H4WI07129: '7e0aaed8fe28a6e6fc06c072d1ccfbe74dbb5b7a0909076320ddb8c540c317ee',
  P40010761: '5db08dedaabf8d0d0a4089a4068c31ec7dda53a705b80977a7ed8f9e6dd83773',
  S6OH00163: 'ab7d632f601225112692f57053d70d2a131fb7a91edb3a8bf1080178678ef05c',
}
const report = {
  schema_version: 'vedanta-systems.legal-tender-browser-acceptance.v1',
  state: 'started', started_at: new Date().toISOString(),
  target_path: target.pathname, pins, action_limit: 72, actions: 0,
  scenarios: [], limits: ['fixed eight-candidate 2024 catalog', 'no physical-device acceptance', 'backend source-oracle gates are separate', 'incomplete-empty continuation uses a browser-local fixture', 'screenshots show the current viewport'],
}
await mkdir(artifactRoot, { recursive: true })
const save = () => writeFile(`${artifactRoot}/acceptance.json`, `${JSON.stringify(report, null, 2)}\n`)
await save()
console.log('LEGAL_TENDER_BROWSER_ACCEPTANCE_STARTED')
const check = (condition, code) => {
  if (!condition) { const error = new Error(code); error.acceptanceCode = code; throw error }
}
const act = async operation => {
  check(++report.actions <= report.action_limit, 'browser_action_limit_exceeded')
  return operation()
}
const exactMoney = value => {
  if (value === null) return null
  check(typeof value === 'string' && /^-?\d+$/.test(value), 'invalid_minor_unit_string')
  const minor = BigInt(value)
  const absolute = minor < 0n ? -minor : minor
  const whole = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${minor < 0n ? '-' : ''}$${whole}.${(absolute % 100n).toString().padStart(2, '0')}`
}
const digest = value => createHash('sha256').update(value).digest('hex')

let scenarios = [
  ['chromium-desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['webkit-mobile', webkit, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
]
if (process.env.LEGAL_TENDER_BROWSER_ENGINE) {
  check(['chromium', 'webkit'].includes(process.env.LEGAL_TENDER_BROWSER_ENGINE), 'unsupported_browser_engine')
  scenarios = scenarios.filter(([name]) => name.startsWith(process.env.LEGAL_TENDER_BROWSER_ENGINE))
}
for (const [name, engine, options] of scenarios) {
  const scenarioStarted = Date.now()
  const result = { name, viewport: options.viewport, state: 'started', checks: [], screenshots: [], screenshot_scope: 'viewport', response_header_times_ms: [] }
  report.scenarios.push(result)
  await save()
  let browser
  let page
  let stage = 'browser_startup'
  const consoleErrors = []
  const pageErrors = []
  const legalRequests = []
  const legalFailures = []
  let injected = false
  let injectedConsoleErrors = 0
  try {
    browser = await engine.launch({ headless: true })
    const context = await browser.newContext(options)
    page = await context.newPage()
    page.setDefaultTimeout(20_000)
    const losslessBodies = new WeakMap()
    const rawBodies = new WeakMap()
    page.on('pageerror', error => pageErrors.push(digest(error.message)))
    page.on('console', message => {
      if (message.type() !== 'error') return
      if (injected && message.location().url.endsWith(`${api}/v1/candidates`) && /503|Failed to load resource/.test(message.text())) injectedConsoleErrors++
      else consoleErrors.push(digest(message.text()))
    })
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (path.startsWith(`${api}/`)) legalRequests.push(path)
    })
    page.on('response', response => {
      const path = new URL(response.url()).pathname
      if (path.startsWith(`${api}/`)) {
        const elapsed = response.request().timing().responseStart
        if (elapsed >= 0 && !injected && stage !== 'catalog_loading' && stage !== 'fixture_incomplete_empty_continuation') result.response_header_times_ms.push(Math.round(elapsed))
        if (response.status() >= 400 && !injected) legalFailures.push({ path, status: response.status() })
      }
    })
    const responseFor = predicate => {
      const pending = page.waitForResponse(response => {
        const url = new URL(response.url())
        return url.origin === target.origin && predicate(url.pathname, url.searchParams)
      })
      // A failed click can leave its pre-registered wait unused. Its rejection
      // must not interrupt the terminal report while the browser is closing.
      pending.catch(() => {})
      return pending
    }
    const body = async response => {
      check(response.ok(), 'unexpected_api_failure')
      check((response.headers()['content-type'] || '').includes('application/json'), 'unexpected_api_content_type')
      const raw = await response.text()
      const parsed = JSON.parse(raw)
      // Independently retain JSON number lexemes for original-field checks.
      // Ordinary parse remains useful for response control counts and flags.
      const quotedNumbers = raw.replace(/"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
        token => token.startsWith('"') ? token : JSON.stringify(token))
      rawBodies.set(parsed, raw)
      losslessBodies.set(parsed, JSON.parse(quotedNumbers))
      return parsed
    }
    const recordFields = async (record, kind) => {
      const lossless = losslessBodies.get(record)
      const fields = kind === 'A' ? lossless?.source_fields : lossless?.source_fact?.source_fields
      check(fields && typeof fields === 'object' && !Array.isArray(fields), 'source_fields_missing')
      const panel = page.getByTestId('source-record')
      await panel.getByRole('heading', { name: kind === 'A' ? 'Schedule A source record' : 'Schedule E source record', exact: true }).waitFor()
      await act(() => panel.getByText('All original source fields', { exact: true }).click())
      const match = await panel.getByTestId('source-fields').evaluate((element, fields) => {
        const entries = Object.entries(fields)
        const rows = [...element.querySelectorAll('[data-source-field]')]
        return {
          field_count: entries.length,
          null_count: entries.filter(([, value]) => value === null).length,
          empty_count: entries.filter(([, value]) => value === '').length,
          matches: rows.length === entries.length && entries.every(([key, value]) => {
            const row = rows.find(row => row.dataset.sourceField === key)
            const rendered = row?.querySelector('dd')?.textContent
            if (!row || rendered === undefined || row.dataset.sourceNull !== String(value === null)) return false
            if (value === null) return /null|not reported/i.test(rendered)
            if (value === '') return /empty|^""$/i.test(rendered)
            return rendered === (typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value))
          }),
        }
      }, fields)
      check(match.matches, 'source_field_presentation_mismatch')
      check(match.field_count > 0, 'source_field_presentation_empty')
      if (kind === 'E') check(match.field_count === 80, 'schedule_e_original_field_count_mismatch')
      const minorUnits = kind === 'A' ? record.summary?.reported_amount_minor_units : record.source_fact?.typed_fields?.expenditure?.amount?.reported_minor_units
      const money = exactMoney(minorUnits)
      const panelText = await panel.innerText()
      check(money === null ? /Not reported/.test(panelText) : panelText.includes(money), 'original_exact_money_presentation_mismatch')
      result.checks.push({ check: `schedule_${kind.toLowerCase()}_original_fields`, ...match })
    }
    const fit = async label => {
      const dimensions = await page.evaluate(() => {
        const content = document.querySelector('[aria-label="Page content"]')
        const root = document.querySelector('main[aria-label="Legal Tender investigator"]')
        return {
          viewport: innerWidth, document: document.documentElement.scrollWidth,
          content_width: content?.clientWidth, content_scroll: content?.scrollWidth,
          route_width: root?.clientWidth, route_scroll: root?.scrollWidth,
        }
      })
      check(dimensions.document <= dimensions.viewport + 1, `${label}_document_overflow`)
      if (dimensions.content_width) check(dimensions.content_scroll <= dimensions.content_width + 1, `${label}_content_overflow`)
      if (dimensions.route_width) check(dimensions.route_scroll <= dimensions.route_width + 1, `${label}_route_overflow`)
      result.checks.push({ check: `${label}_viewport_fit`, ...dimensions })
    }
    const screenshot = async (label, anchor) => {
      if (anchor) await anchor.evaluate(element => element.scrollIntoView({ block: 'start' }))
      const file = `${name}-${label}.png`
      await page.screenshot({ path: `${artifactRoot}/${file}` })
      result.screenshots.push(file)
    }

    stage = 'existing_route_smoke'
    const smoke = { state: 'started' }
    try {
      await act(() => page.goto(new URL('/', target).href, { waitUntil: 'domcontentloaded' }))
      await page.locator('.site-header').waitFor()
      await act(() => page.getByRole('button', { name: /^workspace\// }).click())
      await page.waitForURL('**/workspace')
      const footyRequest = page.waitForRequest(request => new URL(request.url()).pathname.startsWith('/api/found-footy/'), { timeout: 5_000 })
      footyRequest.catch(() => {})
      await act(() => page.getByRole('button', { name: /^found-footy\// }).click())
      await page.getByRole('button', { name: 'Search', exact: true }).waitFor({ timeout: 5_000 })
      await footyRequest
      await act(() => page.goBack())
      await page.waitForURL('**/workspace')
      await act(() => page.getByRole('button', { name: /^vedanta-systems\// }).click())
      await page.locator('[data-btop-node="luv"]').waitFor({ timeout: 5_000 })
      await page.locator('[data-btop-node="joi"]').waitFor({ timeout: 5_000 })
      // Node availability is an independent diagnostic, not a Legal Tender gate.
      smoke.btop_cells = await page.evaluate(() => Object.fromEntries(['luv', 'joi'].map(node => [node, document.querySelectorAll(`[data-btop-node="${node}"] .btop-cell`).length])))
      await act(() => page.goBack())
      await page.waitForURL('**/workspace')
      smoke.state = 'passed'
    } catch (error) {
      smoke.state = 'failed'
      smoke.error_digest = digest(error.message || String(error))
      await act(() => page.goto(new URL('/workspace', target).href, { waitUntil: 'domcontentloaded' }))
    }
    smoke.console_error_digests = consoleErrors.splice(0)
    smoke.page_error_digests = pageErrors.splice(0)
    result.unrelated_route_smoke = smoke
    check(legalRequests.length === 0, 'legal_tender_requested_before_route_selection')
    result.checks.push({ check: 'lazy_legal_tender_route', passed: true })

    stage = 'catalog_loading'
    let releaseCatalog
    const catalogGate = new Promise(resolve => { releaseCatalog = resolve })
    const holdCatalog = async route => { await catalogGate; await route.continue() }
    await page.route(`**${api}/v1/candidates`, holdCatalog)
    const catalogResponse = responseFor(path => path === `${api}/v1/candidates`)
    await act(() => page.getByRole('button', { name: /^legal-tender\// }).click())
    await page.getByRole('heading', { name: 'Legal Tender', exact: true }).waitFor()
    await page.getByRole('status').filter({ hasText: 'Loading candidate catalog' }).waitFor()
    releaseCatalog()
    const catalog = await body(await catalogResponse)
    await page.unroute(`**${api}/v1/candidates`, holdCatalog)
    check(catalog.catalog_id === pins.catalog, 'catalog_pin_mismatch')
    check(Array.isArray(catalog.entries) && catalog.entries.length === 8, 'catalog_roster_size_mismatch')
    check(catalog.entries.every(entry => entry.cycle === '2024' && expectedViews[entry.candidate_id] === entry.view_id), 'catalog_view_pin_mismatch')
    check(new Set(catalog.entries.map(entry => entry.candidate_id)).size === 8, 'catalog_duplicate_candidate')
    const entries = new Map(catalog.entries.map(entry => [entry.candidate_id, entry]))
    const selectCandidate = async candidate => {
      const entry = entries.get(candidate)
      check(entry && typeof entry.funding_path === 'string', 'candidate_funding_path_missing')
      const pending = responseFor(path => path === `${api}${entry.funding_path}`)
      await act(() => page.getByRole('combobox', { name: 'Candidate', exact: true }).selectOption(candidate))
      const orientation = await body(await pending)
      check(orientation.candidate_id === candidate && orientation.cycle === '2024' && orientation.view_id === expectedViews[candidate], 'orientation_identity_mismatch')
      return orientation
    }
    await page.getByRole('combobox', { name: 'Candidate', exact: true }).waitFor()
    await screenshot('catalog-controls', page.getByRole('heading', { name: 'Legal Tender', exact: true }))
    result.checks.push({ check: 'catalog_loading_and_exact_input_pins', passed: true })

    stage = 'citibank_complete_search'
    const brown = await selectCandidate('S6OH00163')
    await act(() => page.getByRole('combobox', { name: 'Cycle', exact: true }).selectOption('2024'))
    check(brown.receipt_record_access?.search_snapshot_sha256 === pins.search, 'orientation_search_pin_mismatch')
    check(brown.receipt_record_access?.navigation_sha256 === pins.navigation, 'orientation_navigation_pin_mismatch')
    await page.getByRole('button', { name: 'Search receipts', exact: true }).waitFor()
    await page.getByRole('status').filter({ hasText: 'Loading receipt records' }).waitFor({ state: 'hidden' })
    await act(() => page.getByRole('textbox', { name: 'Reported name', exact: true }).fill('CITIBANK'))
    const searchResponse = responseFor((path, params) => path.includes('/S6OH00163/') && path.endsWith('/search') && params.get('name') === 'CITIBANK')
    await act(() => page.getByRole('button', { name: 'Search receipts', exact: true }).click())
    const search = await body(await searchResponse)
    check(search.name === 'CITIBANK' && search.view_id === brown.view_id && search.source_id === brown.receipt_record_access.source_id, 'search_identity_mismatch')
    check(search.search_snapshot_sha256 === pins.search && search.scan_scope === 'selected_snapshot_entries', 'search_scope_pin_mismatch')
    check(search.search_complete === true && search.has_more === false && search.next_path === null, 'citibank_search_not_complete')
    check(search.match_policy === 'fec/reported-contributor-name-substring@1.0.0', 'search_policy_mismatch')
    check(search.items?.length === 8, 'citibank_occurrence_count_mismatch')
    const ordinals = search.items.map(item => item.source_row_ordinal)
    check(ordinals.every((ordinal, i) => Number.isSafeInteger(ordinal) && ordinal > 0 && (!i || ordinal > ordinals[i - 1])), 'citibank_occurrence_order_mismatch')
    check([19089147, 19089160, 24785021].every(ordinal => ordinals.includes(ordinal)), 'citibank_prior_witness_missing')
    check(search.items.every(item => typeof item.reported_name === 'string' && item.reported_name.toUpperCase().includes('CITIBANK')), 'citibank_predicate_mismatch')
    await page.getByRole('status').filter({ hasText: /^Search complete for/ }).waitFor()
    check(await page.getByTestId('receipt-record').count() === 8, 'citibank_visible_occurrence_count_mismatch')
    for (const item of search.items) {
      const card = page.getByTestId('receipt-record').filter({ has: page.getByRole('button', { name: `Open receipt ${item.source_row_ordinal}`, exact: true }) })
      const text = await card.innerText()
      const amount = exactMoney(item.reported_amount_minor_units)
      check(amount === null ? /null|not reported|unknown/i.test(text) : text.includes(amount), 'receipt_exact_money_presentation_mismatch')
      check(await card.getByTestId('reported-amount').getAttribute('data-minor-units') === (item.reported_amount_minor_units ?? ''), 'receipt_minor_units_presentation_mismatch')
    }
    const beforeIdle = legalRequests.length
    await page.waitForTimeout(1100)
    check(legalRequests.length === beforeIdle, 'legal_tender_automatic_request_observed')
    result.checks.push({ check: 'citibank_complete_search', occurrences: 8, known_ordinals_present: true, search_complete: true, automatic_requests_during_1100ms: 0 })
    await fit('search')
    await screenshot('citibank-complete', page.getByRole('status').filter({ hasText: /^Search complete for/ }))

    stage = 'schedule_a_original'
    const receipt = search.items.find(item => item.source_row_ordinal === 19089147)
    const originalResponse = responseFor(path => path === `${api}${receipt.record_path}`)
    await act(() => page.getByRole('button', { name: `Open receipt ${receipt.source_row_ordinal}`, exact: true }).click())
    const original = await body(await originalResponse)
    check(original.summary?.source_row_ordinal === receipt.source_row_ordinal && original.view_id === expectedViews.S6OH00163, 'schedule_a_original_identity_mismatch')
    check(original.source_id === search.source_id && original.summary?.appearance_id === receipt.appearance_id, 'schedule_a_original_source_identity_mismatch')
    check(/^[0-9a-f]{64}$/.test(original.source_shard_sha256), 'schedule_a_source_shard_pin_missing')
    await recordFields(original, 'A')
    await fit('schedule_a_original')
    await screenshot('schedule-a-original', page.getByTestId('source-record'))
    await screenshot('schedule-a-original-fields', page.getByTestId('source-fields'))
    check(typeof original.references_path === 'string', 'receipt_reference_path_missing')
    const referenceResponse = responseFor(path => path === `${api}${original.references_path}`)
    await act(() => page.getByRole('button', { name: 'Inspect references', exact: true }).click())
    const references = await body(await referenceResponse)
    check(references.navigation_sha256 === pins.navigation, 'receipt_reference_pin_mismatch')
    check(references.additional_amount_minor_units === '0' && references.identity_resolved === false && references.terminal_attribution_eligible === false, 'receipt_reference_semantics_mismatch')
    await page.getByRole('region', { name: 'Receipt reference context', exact: true }).getByText(/Associations add \$0\.00\. Identity resolved: No\. Terminal attribution eligible: No\./).waitFor()
    result.checks.push({ check: 'reported_reference_boundaries', additional_minor_units: '0', identity_resolved: false, terminal_attribution_eligible: false })
    await act(() => page.getByRole('button', { name: 'Hide references', exact: true }).click())
    check(await page.getByRole('region', { name: 'Receipt reference context', exact: true }).count() === 0, 'reference_hide_did_not_close_context')
    await act(() => page.getByRole('button', { name: 'Close source record', exact: true }).click())
    check(await page.getByRole('button', { name: `Open receipt ${receipt.source_row_ordinal}`, exact: true }).evaluate(element => element === document.activeElement), 'source_record_close_did_not_restore_focus')
    result.checks.push({ check: 'reference_hide_and_source_record_focus_restore', passed: true })

    stage = 'fixture_incomplete_empty_continuation'
    const searchPath = brown.receipt_paths.find(entry => entry.committee_id === search.committee_id)?.search_path
      ?? brown.receipt_paths.find(entry => typeof entry.search_path === 'string')?.search_path
    check(typeof searchPath === 'string', 'fixture_search_path_missing')
    const continuationPath = `${searchPath}?name=CITIBANK&cursor=browser_acceptance_empty_continuation`
    const emptyFixture = { ...search, items: [], scanned_rows: 0, has_more: true, search_complete: false, next_path: continuationPath }
    const fixtureRoute = async route => {
      const url = new URL(route.request().url())
      if (url.pathname !== `${api}${searchPath}` || url.searchParams.get('name') !== 'CITIBANK') return route.continue()
      await route.fulfill({ status: 200, contentType: 'application/json', body: url.searchParams.get('cursor') === 'browser_acceptance_empty_continuation' ? rawBodies.get(search) : JSON.stringify(emptyFixture) })
    }
    await act(() => page.getByRole('button', { name: 'Browse receipts', exact: true }).click())
    await page.getByRole('status').filter({ hasText: 'Loading receipt records' }).waitFor({ state: 'hidden' })
    await page.route(`**${api}${searchPath}?*`, fixtureRoute)
    await act(() => page.getByRole('button', { name: 'Search receipts', exact: true }).click())
    await page.getByRole('status').filter({ hasText: /^Search incomplete for/ }).waitFor()
    check(await page.getByTestId('receipt-record').count() === 0, 'fixture_incomplete_empty_page_contains_receipts')
    await page.getByText('No matching occurrences on this page. Search is still incomplete.', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Continue search', exact: true }).waitFor()
    await fit('fixture_incomplete_empty')
    await screenshot('fixture-incomplete-empty', page.getByRole('status').filter({ hasText: /^Search incomplete for/ }))
    const continuationResponse = responseFor((path, params) => path === `${api}${searchPath}` && params.get('cursor') === 'browser_acceptance_empty_continuation')
    await act(() => page.getByRole('button', { name: 'Continue search', exact: true }).click())
    const continued = await body(await continuationResponse)
    check(continued.search_snapshot_sha256 === pins.search && continued.search_complete === true && continued.items?.length === 8, 'fixture_continuation_replay_mismatch')
    await page.getByRole('status').filter({ hasText: /^Search complete for/ }).waitFor()
    check(await page.getByTestId('receipt-record').count() === 8, 'fixture_continuation_visible_occurrence_count_mismatch')
    await page.unroute(`**${api}${searchPath}?*`, fixtureRoute)
    result.checks.push({ check: 'fixture_incomplete_empty_continuation', evidence_kind: 'browser_local_fixture_with_real_complete_response_replay', empty_is_incomplete: true, explicit_continuation: true, replayed_occurrences: 8 })

    stage = 'outside_only_candidate'
    const outside = await selectCandidate('H0CA07095')
    check(outside.receipt_record_access?.state !== 'available' && outside.candidate_linked_receipt_state !== 'available', 'outside_only_receipts_must_be_unavailable')
    check(outside.outside_spending_record_access?.state === 'available' && outside.outside_spending_record_access.records === 2, 'outside_original_scope_mismatch')
    await page.getByText(/receipt.*unavailable|unavailable.*receipt/i).first().waitFor()
    const outsideResponse = responseFor(path => path.includes('/H0CA07095/') && path.endsWith('/evidence/outside-spending'))
    await act(() => page.getByRole('button', { name: 'Browse outside spending', exact: true }).click())
    const spending = await body(await outsideResponse)
    check(spending.items?.length === 2 && spending.total_rows === 2 && spending.has_more === false, 'outside_only_occurrence_count_mismatch')
    await page.getByTestId('outside-record').nth(1).waitFor()
    check(await page.getByTestId('outside-record').count() === 2, 'outside_only_visible_count_mismatch')
    for (let index = 0; index < spending.items.length; index++) {
      const item = spending.items[index]
      check(typeof item.record_path === 'string', 'outside_original_path_missing')
      const amount = exactMoney(item.interpretation.amount_minor_units)
      const cardText = await page.getByTestId('outside-record').nth(index).innerText()
      check(amount === null ? /Not reported/.test(cardText) : cardText.includes(amount), 'outside_exact_money_presentation_mismatch')
      const pending = responseFor(path => path === `${api}${item.record_path}`)
      await act(() => page.getByRole('button', { name: `Open Schedule E record ${item.interpretation.interpretation_id}`, exact: true }).click())
      const source = await body(await pending)
      check(source.candidate_id === 'H0CA07095' && source.view_id === expectedViews.H0CA07095, 'schedule_e_original_identity_mismatch')
      check(source.evidence?.interpretation?.interpretation_id === item.interpretation.interpretation_id, 'schedule_e_original_membership_mismatch')
      await recordFields(source, 'E')
      await fit('schedule_e_original')
      await screenshot(`schedule-e-original-${index + 1}`, page.getByTestId('source-record'))
      await screenshot(`schedule-e-original-fields-${index + 1}`, page.getByTestId('source-fields'))
      await act(() => page.getByRole('button', { name: 'Close source record', exact: true }).click())
    }
    result.checks.push({ check: 'outside_only_candidate', originals_opened: 2, receipts_unavailable: true })

    stage = 'available_empty_receipts'
    const emptyResponse = responseFor(path => path.includes('/H0AK00105/') && /\/receipts\/[^/]+$/.test(path))
    const empty = await selectCandidate('H0AK00105')
    check(empty.receipt_record_access?.state === 'available', 'empty_scope_incorrectly_unavailable')
    const emptyPage = await body(await emptyResponse)
    check(emptyPage.items?.length === 0 && emptyPage.has_more === false && emptyPage.next_path === null, 'empty_scope_response_mismatch')
    await page.getByText(/No receipt (records|occurrences)/i).waitFor()
    check(await page.getByTestId('receipt-record').count() === 0, 'empty_scope_contains_visible_receipts')
    await fit('empty_scope')
    await screenshot('available-empty-receipts', page.getByRole('heading', { name: 'Reported receipt occurrences', exact: true }))
    result.checks.push({ check: 'available_empty_receipts', available: true, occurrences: 0 })

    stage = 'explicit_failure_and_retry'
    injected = true
    const failCatalog = route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'browser_acceptance_injected_failure' }) })
    await page.route(`**${api}/v1/candidates`, failCatalog)
    await act(() => page.goto(target.href, { waitUntil: 'domcontentloaded' }))
    await page.getByRole('alert').waitFor()
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor()
    await screenshot('explicit-load-error')
    await page.unroute(`**${api}/v1/candidates`, failCatalog)
    injected = false
    const retryResponse = responseFor(path => path === `${api}/v1/candidates`)
    await act(() => page.getByRole('button', { name: 'Retry', exact: true }).click())
    check((await body(await retryResponse)).catalog_id === pins.catalog, 'catalog_retry_pin_mismatch')
    await page.getByRole('combobox', { name: 'Candidate', exact: true }).waitFor()
    check(await page.getByRole('alert').count() === 0, 'retry_did_not_clear_failure')
    result.checks.push({ check: 'explicit_load_error_and_manual_retry', passed: true })

    stage = 'terminal_checks'
    check(consoleErrors.length === 0, 'unexpected_console_error')
    check(pageErrors.length === 0, 'unexpected_page_error')
    check(legalFailures.length === 0, 'unexpected_legal_tender_response_error')
    result.state = 'passed'
    result.legal_tender_requests = legalRequests.length
    result.unexpected_console_errors = consoleErrors.length
    result.page_errors = pageErrors.length
    result.injected_transport_console_errors = injectedConsoleErrors
    console.log(`PASS ${name}: fixed catalog, complete search, originals, unavailable/empty, loading/error, viewport and lazy-route checks`)
  } catch (error) {
    result.state = 'failed'
    result.failure_stage = stage
    result.failure_code = error.acceptanceCode || 'browser_operation_failed'
    result.error_digest = digest(error.message || String(error))
    result.console_error_digests = consoleErrors
    result.page_error_digests = pageErrors
    result.unexpected_legal_tender_response_errors = legalFailures
    if (page) await page.screenshot({ path: `${artifactRoot}/${name}-failure.png` }).catch(() => {})
    // Browser errors and rendered source text can contain personal data. Keep
    // diagnostics to stage/codes and private screenshots; do not dump bodies.
    console.error(`FAIL ${name}: ${result.failure_stage}: ${result.failure_code}`)
    process.exitCode = 1
  } finally {
    await browser?.close()
    result.elapsed_ms = Date.now() - scenarioStarted
    await save()
  }
  if (process.exitCode) break
}
report.state = process.exitCode ? 'failed' : 'passed'
report.completed_at = new Date().toISOString()
await save()
console.log(process.exitCode ? 'LEGAL_TENDER_BROWSER_ACCEPTANCE_FAIL' : 'LEGAL_TENDER_BROWSER_ACCEPTANCE_PASS')
