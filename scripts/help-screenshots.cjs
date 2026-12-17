#!/usr/bin/env node
/**
 * Help centre screenshots (Sprint 25).
 *
 * Captures every screenshot referenced by garage-api/src/help/content/pages and writes
 * them to garage-api/src/help/content/images. Run it against a CLEAN demo tenant before
 * a release so the pictures match the screens.
 *
 *   HELP_BASE_URL=https://localhost:5174 \
 *   HELP_ADMIN_EMAIL=admin@demo.com HELP_ADMIN_PASSWORD=... \
 *   HELP_FIELD_EMAIL=tony.smith@demo.com HELP_FIELD_PASSWORD=... \
 *   npm run help:screenshots
 *
 * Optional: HELP_ONLY=jobs-list,schedule  (comma list of image names to refresh)
 *           HELP_OUT=/path/to/images
 *
 * Uses puppeteer from garage-api/node_modules (the UI has no puppeteer dependency).
 * Record IDs below are the demo tenant's; change them if the seed changes.
 */
const path = require('path')
const fs = require('fs')

const BASE = process.env.HELP_BASE_URL || 'https://localhost:5174'
const OUT = process.env.HELP_OUT || path.resolve(__dirname, '../../garage-api/src/help/content/images')
const ADMIN = { email: process.env.HELP_ADMIN_EMAIL || 'admin@demo.com', password: process.env.HELP_ADMIN_PASSWORD || 'Admin@12345' }
const FIELD = { email: process.env.HELP_FIELD_EMAIL || 'tony.smith@demo.com', password: process.env.HELP_FIELD_PASSWORD || 'Staff@12345' }
const STAFF = { email: process.env.HELP_STAFF_EMAIL || 'christian.jay@demo.com', password: process.env.HELP_STAFF_PASSWORD || 'Staff@12345' }
const ONLY = process.env.HELP_ONLY ? new Set(process.env.HELP_ONLY.split(',').map((s) => s.trim())) : null

// Demo record ids used for detail pages
const IDS = {
  jobInRepair: '4208c5a4-6fde-42cf-910f-f29db8d21579',
  jobComplete: '4e800db6-0058-4043-a0b6-80f4ad4255ba',
  customer: '165dec48-1f49-4a02-a8ea-8c34e148edff',
  vehicle: '20d2e035-d47a-4be8-8e8b-8efe39d590d4',
  jobNoQuote: 'f07a1856-60a2-4fd9-8d16-8fa429a6b9be', // JOB-00001 — no quote needed, work-to-invoice lines (seed:price-list)
  technician: '1b12ba07-69ff-4b55-ad82-8c5774ee3c5c',
  invoice: '46810daf-59fb-41a9-a3ac-ae406d25e67c',
  timesheet: 'ac928f06-27f9-4894-b561-cd6c9bf5a31c',
  user: '3fdcc027-a106-4ed8-abdd-70a86efcd6d4',
  // Sprint 29 — customer portal (seed:portal)
  customerPortal: '9f4b2472-58ff-4297-81c7-1bfa705d3a46', // James Mitchell — portal contact + message thread
  jobPortalThread: '8651121e-fe01-4cd1-bfb8-07241b0504c9', // JOB-00009 — customer message + office reply
  jobSharedPhoto: 'ff211075-6745-481f-8c86-e7c97376a16f', // JOB-00010 — a photo shared with the customer
  // Sprint 30
  jobOnlineQuote: 'ff211075-6745-481f-8c86-e7c97376a16f', // JOB-00010 — quote answered online with a signature
  invoiceClaim: 'f6c1435d-9fa1-4e10-bd60-c15ffe21390e', // INV-00013 — "Customer says paid" (seed:portal)
  // Sprint 31 — looked up at run time: newest open booking (seed:portal) and a job with a check-in
}
const PORTAL_CONTACT_EMAIL = process.env.HELP_PORTAL_EMAIL || 'james.mitchell@example.com'
// Demo data lives in these weeks; list screens are stepped back to them
const DEMO_WEEKS_BACK = { schedule: 14, attendance: ['2026-09-24', '2026-09-25'], timesheets: 2, myWeek: 3 }

function loadPuppeteer() {
  for (const p of [path.resolve(__dirname, '../../garage-api/node_modules/puppeteer'), 'puppeteer']) {
    try { return require(p) } catch { /* next */ }
  }
  throw new Error('puppeteer not found — install it in garage-api or garage-ui')
}

/** Sprint 29 — a portal sign-in link without sending an email: insert the hashed token straight into the DB (garage-api .env) */
async function mintPortalToken(email) {
  const apiDir = path.resolve(__dirname, '../../garage-api')
  require(path.join(apiDir, 'node_modules/dotenv')).config({ path: path.join(apiDir, '.env') })
  const { Client } = require(path.join(apiDir, 'node_modules/pg'))
  const crypto = require('crypto')
  const c = new Client({ host: process.env.DB_HOST, port: +(process.env.DB_PORT || 5432), user: process.env.DB_USERNAME || process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE || process.env.DB_NAME, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined })
  await c.connect()
  const { rows } = await c.query(`SELECT pc.id, pc.company_id FROM portal_contacts pc JOIN companies co ON co.id = pc.company_id WHERE co.subdomain = $1 AND LOWER(pc.email) = LOWER($2) AND pc.deleted_at IS NULL LIMIT 1`, [process.env.HELP_TENANT || 'demo', email])
  if (!rows.length) { await c.end(); return null }
  const token = crypto.randomBytes(32).toString('hex')
  await c.query(`INSERT INTO portal_access_tokens (contact_id, company_id, token_hash, purpose, expires_at) VALUES ($1, $2, $3, 'magic_link', NOW() + interval '15 minutes')`, [rows[0].id, rows[0].company_id, crypto.createHash('sha256').update(token).digest('hex')])
  await c.end()
  return token
}
/** Sprint 30 — the newest quote still waiting for approval on the contact's account, or null */
async function latestSentQuote(email) {
  const apiDir = path.resolve(__dirname, '../../garage-api')
  require(path.join(apiDir, 'node_modules/dotenv')).config({ path: path.join(apiDir, '.env') })
  const { Client } = require(path.join(apiDir, 'node_modules/pg'))
  const c = new Client({ host: process.env.DB_HOST, port: +(process.env.DB_PORT || 5432), user: process.env.DB_USERNAME || process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE || process.env.DB_NAME, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined })
  await c.connect()
  const { rows } = await c.query(`SELECT q.id FROM quotes q JOIN jobs j ON j.id = q.job_id JOIN portal_contacts pc ON pc.customer_id = j.customer_id AND pc.company_id = q.company_id
     JOIN companies co ON co.id = q.company_id WHERE co.subdomain = $1 AND LOWER(pc.email) = LOWER($2) AND q.status = 'sent' AND q.responded_at IS NULL AND j.deleted_at IS NULL ORDER BY q.sent_at DESC NULLS LAST LIMIT 1`, [process.env.HELP_TENANT || 'demo', email])
  await c.end()
  return rows[0]?.id ?? null
}
/** Element screenshot of the card whose <h2> text matches, grown to fit */
async function cardShot(page, heading, name, max = 2400) {
  if (ONLY && !ONLY.has(name)) return
  const card = await page.evaluateHandle((heading) => {
    const h2 = Array.from(document.querySelectorAll('main h2')).find((h) => h.textContent.replace(/\s+/g, ' ').trim().startsWith(heading))
    let n = h2
    while (n && !n.classList.contains('card')) n = n.parentElement
    return n || null
  }, heading)
  if (!card || !card.asElement()) return log(name, 'MISS')
  await card.asElement().evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await sleep(500)
  const h = await card.asElement().evaluate((el) => Math.ceil(el.getBoundingClientRect().height))
  await page.setViewport({ width: 1440, height: Math.max(900, Math.min(max, h + 160)) }); await sleep(600)
  await card.asElement().evaluate((el) => el.scrollIntoView({ block: 'start' })); await sleep(300)
  await card.asElement().screenshot({ path: path.join(OUT, `${name}.png`) }); log('shot', name)
  await page.setViewport({ width: 1440, height: 900 })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

async function go(page, p, wait = 2200) {
  await page.goto(BASE + p, { waitUntil: 'networkidle2', timeout: 60000 }).catch((e) => log('goto warn', p, e.message))
  await sleep(wait)
}
async function login(page, who, p = '/auth/login') {
  await go(page, p, 800)
  await page.waitForSelector('input[type=email]', { timeout: 20000 })
  await page.type('input[type=email]', who.email)
  await page.type('input[type=password]', who.password)
  await page.click('button[type=submit]')
  await sleep(2500)
}
async function shot(page, name) {
  if (ONLY && !ONLY.has(name)) return
  await page.screenshot({ path: path.join(OUT, `${name}.png`) })
  log('shot', name)
}
/** Office pages scroll inside <main>; grow the viewport to capture the whole page */
async function tall(page, name, max = 3500) {
  if (ONLY && !ONLY.has(name)) return
  await page.setViewport({ width: 1440, height: 900 })
  await sleep(300)
  const h = await page.evaluate(() => (document.querySelector('main')?.scrollHeight || 900) + 64)
  await page.setViewport({ width: 1440, height: Math.max(900, Math.min(max, h)) })
  await sleep(900)
  await shot(page, name)
  await page.setViewport({ width: 1440, height: 900 })
}
async function clickText(page, text, selector = 'main button') {
  const ok = await page.evaluate((text, selector) => {
    const n = (e) => e.textContent.replace(/\s+/g, ' ').trim()
    const els = Array.from(document.querySelectorAll(selector))
    const el = els.find((e) => n(e) === text) || els.find((e) => n(e).includes(text))
    if (!el) return false
    el.click()
    return true
  }, text, selector)
  if (!ok) log('clickText MISS:', text)
  await sleep(1400)
  return ok
}
async function prevWeek(page, n) {
  for (let i = 0; i < n; i++) {
    await page.evaluate(() => { const b = Array.from(document.querySelectorAll('main button')).find((b) => b.querySelector('svg.lucide-chevron-left')); b && b.click() })
    await sleep(300)
  }
  await sleep(2200)
}
async function setDate(page, idx, val) {
  await page.evaluate((idx, val) => {
    const el = document.querySelectorAll('main input[type=date]')[idx]
    if (!el) return
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, idx, val)
  await sleep(600)
}
async function removeToasts(page) {
  await page.evaluate(() => document.querySelectorAll('[role=alert], [class*="toast"]').forEach((e) => e.remove()))
}

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const puppeteer = loadPuppeteer()
  const browser = await puppeteer.launch({ headless: true, acceptInsecureCerts: true, args: ['--ignore-certificate-errors', '--no-sandbox'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 1440, height: 900 })

  // ---- Office app as admin (sees every menu)
  await go(page, '/auth/login', 1200); await shot(page, 'login')
  await login(page, ADMIN)
  await go(page, '/dashboard', 3500); await shot(page, 'dashboard')
  if (await clickText(page, 'Customise')) {
    await shot(page, 'dashboard-customise')
    if (await clickText(page, 'Add widget')) await shot(page, 'dashboard-add-widget')
    await page.keyboard.press('Escape'); await sleep(400); await clickText(page, 'Done')
  }
  await go(page, '/jobs'); await shot(page, 'jobs-list')
  await go(page, `/jobs/${IDS.jobInRepair}`, 2800); await tall(page, 'job-detail')
  await go(page, `/jobs/${IDS.jobComplete}`, 2800); await tall(page, 'job-detail-complete')
  await go(page, '/schedule', 2500); await prevWeek(page, DEMO_WEEKS_BACK.schedule); await tall(page, 'schedule', 3000)
  await go(page, '/workshop/assignments', 3000); await tall(page, 'assignments-planner', 2400) // Sprint 27
  await go(page, '/inventory'); await shot(page, 'job-parts')
  await go(page, '/customers'); await shot(page, 'customers-list')
  await go(page, `/customers/${IDS.customer}`, 2500); await tall(page, 'customer-detail')
  // Sprint 29 — customer portal card, message thread and share toggle
  await go(page, `/customers/${IDS.customerPortal}`, 2500); await cardShot(page, 'Customer portal', 'customers-portal')
  await go(page, `/jobs/${IDS.jobPortalThread}`, 2800); await cardShot(page, 'Job notes', 'job-customer-messages')
  await go(page, `/jobs/${IDS.jobSharedPhoto}`, 2800); await cardShot(page, 'Photos & Files', 'job-share-customer')
  // Sprint 30 — quote answered online, invoice the customer says is paid
  await go(page, `/jobs/${IDS.jobOnlineQuote}`, 2800); await cardShot(page, 'Quotes', 'job-quote-online')
  // Sprint 31 — bookings inbox + detail, check-in form with the body map
  await go(page, '/workshop/bookings', 2800); await shot(page, 'bookings-inbox')
  if (!ONLY || ONLY.has('booking-detail')) {
    const opened = await page.evaluate(() => { const row = Array.from(document.querySelectorAll('main tbody tr')).find((r) => /New|Dates offered/.test(r.textContent)); row?.click(); return !!row })
    if (opened) { await sleep(2500); await page.setViewport({ width: 1440, height: 1400 }); await sleep(600); await shot(page, 'booking-detail'); await page.setViewport({ width: 1440, height: 900 }); await page.keyboard.press('Escape'); await sleep(400) } else log('booking-detail MISS')
  }
  if (!ONLY || ONLY.has('form-checkin-bodymap')) {
    await go(page, `/jobs/${IDS.jobSharedPhoto}`, 2500) // JOB-00010 is still Booked, so the Check In Vehicle button is there
    const ok = await page.evaluate(() => { const b = Array.from(document.querySelectorAll('main button')).find((e) => /Check in vehicle|Edit check-in/i.test(e.textContent)); b?.click(); return !!b })
    if (ok) { await sleep(1200)
      // mark two panels so the drawing is not empty (the modal is closed without saving)
      for (const zone of ['bonnet', 'front_bumper']) { await page.evaluate((z) => { const g = Array.from(document.querySelectorAll('svg g[data-zone]')).find((e) => e.getAttribute('data-zone') === z); g?.dispatchEvent(new MouseEvent('click', { bubbles: true })) }, zone); await sleep(400); await clickText(page, 'Add mark', 'button'); await sleep(400) } await page.setViewport({ width: 1440, height: 1500 }); await sleep(600); await shot(page, 'form-checkin-bodymap'); await page.setViewport({ width: 1440, height: 900 }); await page.keyboard.press('Escape'); await sleep(400) } else log('form-checkin-bodymap MISS (no check-in button)')
  }
  await go(page, `/invoices/${IDS.invoiceClaim}`, 2800); await tall(page, 'invoice-customer-paid', 1800)
  await go(page, '/vehicles'); await shot(page, 'vehicles-list')
  await go(page, `/vehicles/${IDS.vehicle}`, 2500); await tall(page, 'vehicle-detail')
  await go(page, '/technicians'); await shot(page, 'technicians-list')
  await go(page, `/technicians/${IDS.technician}`, 2500); await tall(page, 'technician-detail')
  await go(page, '/invoices'); await shot(page, 'invoices-list')
  await go(page, `/invoices/${IDS.invoice}`, 2500); await tall(page, 'invoice-detail')
  await go(page, '/invoices?tab=credit-notes', 2500); await shot(page, 'credit-notes')
  await go(page, '/invoices'); if (await clickText(page, 'Statements')) await shot(page, 'statements')
  await go(page, '/invoices'); if (await clickText(page, 'Supplier invoices')) await shot(page, 'supplier-invoices-tab')
  await go(page, '/procurement/orders'); await shot(page, 'purchase-orders')
  await go(page, '/procurement/orders/new', 2500); await tall(page, 'purchase-order-new')
  await go(page, '/procurement/bills'); await shot(page, 'supplier-bills')
  await go(page, '/procurement/stock'); await shot(page, 'stock')
  await go(page, '/procurement/suppliers'); await shot(page, 'suppliers')
  // Sprint 32 — price list, customer prices on an item, and a job invoiced without a quote
  await go(page, '/finance/price-list'); await shot(page, 'price-list')
  if (!ONLY || ONLY.has('price-list-customer-prices')) {
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll('main tr')).find((r) => r.textContent.includes('ADAS - 360'))
      const btn = row && Array.from(row.querySelectorAll('button')).find((b) => b.querySelector('svg.lucide-users'))
      btn && btn.click()
    })
    await sleep(2500); await shot(page, 'price-list-customer-prices')
  }
  await go(page, `/jobs/${IDS.jobNoQuote}`, 2800); await tall(page, 'job-detail-no-quote')
  await go(page, '/procurement/reports', 3000); await tall(page, 'purchasing-reports')
  await go(page, '/assets'); await shot(page, 'assets')
  await go(page, '/hr/timesheets'); await prevWeek(page, DEMO_WEEKS_BACK.timesheets); await shot(page, 'timesheets')
  await go(page, `/hr/timesheets/${IDS.timesheet}`, 2500); await tall(page, 'timesheet-detail')
  await go(page, '/notifications'); await shot(page, 'notifications')
  await go(page, '/profile', 2500); await tall(page, 'profile')
  await go(page, '/admin/users'); await shot(page, 'admin-users')
  await go(page, `/admin/users/${IDS.user}/edit`, 2500); await tall(page, 'admin-user-edit')
  await go(page, '/admin/roles', 2500); await tall(page, 'admin-roles')
  await go(page, '/admin/notification-templates'); await shot(page, 'email-templates')
  await go(page, '/admin/numbering'); await shot(page, 'numbering')
  await go(page, '/admin/master-data'); await shot(page, 'master-data')
  await go(page, '/admin/audit-logs'); await shot(page, 'audit-logs')
  await go(page, '/admin/settings', 2500); await tall(page, 'settings-business')
  // Sprint 28 — the Branding card on the Business tab, on its own
  if (!ONLY || ONLY.has('settings-branding')) {
    await page.setViewport({ width: 1440, height: 900 })
    const card = await page.evaluateHandle(() => {
      const h2 = Array.from(document.querySelectorAll('main h2')).find((h) => h.textContent.trim() === 'Branding')
      return h2 ? h2.parentElement : null
    })
    if (card && card.asElement()) {
      // the card is taller than a screen: grow the viewport so the element screenshot is not clipped
      const h = await card.asElement().evaluate((el) => Math.ceil(el.getBoundingClientRect().height))
      await page.setViewport({ width: 1440, height: Math.min(3200, h + 160) }); await sleep(800)
      await card.asElement().screenshot({ path: path.join(OUT, 'settings-branding.png') }); log('shot', 'settings-branding')
      await page.setViewport({ width: 1440, height: 900 })
    } else log('settings-branding MISS')
  }
  const tabs = [
    ['Billing / VAT', 'settings-billing'], ['Workshop', 'settings-workshop'], ['Working time', 'settings-working-time'], ['Purchasing', 'settings-purchasing'],
    ['Portal', 'settings-portal'], ['Dashboard', 'settings-dashboard'], ['Notifications', 'settings-notifications'], ['Security & Data', 'settings-security'],
  ]
  for (const [label, name] of tabs) {
    if (await clickText(page, label, 'main nav button')) { await sleep(800); await removeToasts(page); await tall(page, name) }
  }
  // Integrations tab deliberately not captured: it shows credential fragments.
  await go(page, '/help', 3000); await tall(page, 'help-centre', 2200)

  // ---- Create / edit forms (modals) — one image per "Add" button
  const MODALS = [
    ['/jobs', 'New Job', 'form-new-job'],
    [`/jobs/${IDS.jobInRepair}`, 'AI insight', 'job-ai-insight'],
    ['/customers', 'New Customer', 'form-new-customer'],
    [`/customers/${IDS.customer}`, 'Merge duplicate into this', 'form-customer-merge'],
    ['/vehicles', 'Add Vehicle', 'form-new-vehicle'],
    ['/invoices?tab=credit-notes', 'New credit note', 'form-new-credit-note'],
    ['/procurement/suppliers', 'New supplier', 'form-new-supplier'],
    ['/finance/price-list', 'New item', 'form-new-price-list-item'],
    ['/procurement/stock', 'New stock item', 'form-new-stock-item'],
    ['/procurement/bills', 'Add supplier invoice', 'form-new-supplier-invoice'],
    ['/assets', 'Add item', 'form-new-asset'],
    ['/assets', 'Workshop areas', 'form-workshop-areas'],
    ['/admin/users', 'Add User', 'form-new-user'],
    ['/admin/roles', 'Add Role', 'form-new-role'],
    ['/admin/roles', 'Permissions', 'form-role-permissions'],
    ['/admin/master-data', 'Add', 'form-master-data-add'],
    ['/hr/attendance', 'Kiosk PINs', 'form-kiosk-pins'],
    [`/jobs/${IDS.jobInRepair}`, 'New Quote', 'form-new-quote'],
    [`/jobs/${IDS.jobInRepair}`, 'Assign', 'form-assign-technician'],
    [`/jobs/${IDS.jobInRepair}`, 'Log time', 'form-log-time'],
    [`/jobs/${IDS.jobInRepair}`, 'Record Payment', 'form-record-payment'],
    [`/jobs/${IDS.jobComplete}`, 'Hand over', 'form-job-handover'], // Sprint 27
    [`/jobs/${IDS.jobInRepair}`, 'Edit', 'form-job-notes'],
    ['/admin/notification-templates', 'Edit', 'form-email-template-edit'],
  ]
  await page.setViewport({ width: 1440, height: 1060 })
  for (const [p, label, name] of MODALS) {
    if (ONLY && !ONLY.has(name)) continue
    await go(page, p, 2500)
    if (await clickText(page, label, 'main button, main a')) {
      if (name === 'form-role-permissions') await tall(page, name, 2200)
      else await shot(page, name)
    }
    await page.keyboard.press('Escape'); await sleep(400)
  }
  // Trade customer variant of the New Customer form
  if (!ONLY || ONLY.has('form-new-customer-b2b')) {
    await go(page, '/customers', 2500)
    if (await clickText(page, 'New Customer')) {
      await page.evaluate(() => {
        const sel = Array.from(document.querySelectorAll('.fixed select, [role=dialog] select')).find((s) => Array.from(s.options).some((o) => /Private/i.test(o.text)))
        if (!sel) return
        sel.value = Array.from(sel.options).find((o) => /Business|B2B/i.test(o.text)).value
        sel.dispatchEvent(new Event('change', { bubbles: true })); sel.dispatchEvent(new Event('input', { bubbles: true }))
      })
      await sleep(1200); await shot(page, 'form-new-customer-b2b')
    }
    await page.keyboard.press('Escape'); await sleep(400)
  }
  await page.setViewport({ width: 1440, height: 900 })

  // ---- My Week / Attendance as a staff member who is on the timesheet run
  await login(page, STAFF)
  await go(page, '/hr/my-week', 2500); await prevWeek(page, DEMO_WEEKS_BACK.myWeek); await tall(page, 'my-week')
  await go(page, '/hr/attendance', 2000)
  await setDate(page, 0, DEMO_WEEKS_BACK.attendance[0]); await setDate(page, 1, DEMO_WEEKS_BACK.attendance[1]); await sleep(2500)
  await tall(page, 'attendance')

  // ---- Kiosk (public page)
  await go(page, '/kiosk', 2500); await shot(page, 'kiosk')

  // ---- Field app on a phone
  const ctx = await browser.createBrowserContext()
  const m = await ctx.newPage()
  await m.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const mshot = async (name) => { if (ONLY && !ONLY.has(name)) return; await m.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }); log('shot', name) }
  await go(m, '/field/login', 1200); await mshot('field-login')
  await login(m, FIELD, '/field/login')
  await go(m, '/field', 3000); await mshot('field-jobs')
  await m.evaluate(() => {
    const el = Array.from(document.querySelectorAll('main *')).find((e) => /JOB-\d+/.test(e.textContent) && e.children.length === 0)
    let n = el
    while (n && n !== document.body) { if (n.classList.contains('cursor-pointer') || n.getAttribute('role') === 'button') break; n = n.parentElement }
    ;(n && n !== document.body ? n : el)?.click()
  })
  await sleep(3000)
  if (m.url().includes('/field/jobs/')) await mshot('field-job-detail'); else log('no field job to open for', FIELD.email)
  await go(m, '/field/route', 2500); await mshot('field-route') // Sprint 26
  await go(m, '/field/timesheet', 2500); await prevWeek(m, DEMO_WEEKS_BACK.myWeek); await mshot('field-my-week')
  await go(m, '/field/kit', 2500); await mshot('field-find-kit')

  // ---- Customer portal on a phone (Sprint 29) — own browser context, no staff session
  const pctx = await browser.createBrowserContext()
  const pp = await pctx.newPage()
  await pp.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const pshot = async (name) => { if (ONLY && !ONLY.has(name)) return; await pp.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }); log('shot', name) }
  await go(pp, '/portal', 1500); await pshot('portal-signin')
  const ptoken = await mintPortalToken(PORTAL_CONTACT_EMAIL).catch((e) => { log('portal token failed', e.message); return null })
  if (ptoken) {
    await go(pp, `/portal/link/${ptoken}`, 3500); await pshot('portal-home')
    await go(pp, `/portal/jobs/${IDS.jobPortalThread}`, 3000); await pshot('portal-job')
    // Sprint 30
    const sentQuote = await latestSentQuote(process.env.HELP_PORTAL_QUOTE_EMAIL || 'sarah.johnson@example.com').catch(() => null)
    if (sentQuote) {
      const ptoken2 = await mintPortalToken(process.env.HELP_PORTAL_QUOTE_EMAIL || 'sarah.johnson@example.com').catch(() => null)
      if (ptoken2) { await go(pp, `/portal/link/${ptoken2}`, 3000); await go(pp, `/portal/quotes/${sentQuote}`, 3000); await pshot('portal-quote') }
    } else log('portal-quote skipped: no quote waiting for approval')
    await go(pp, `/portal/invoices/${IDS.invoiceClaim}`, 3000); await pshot('portal-invoice')
    // Sprint 31 — back as the main portal contact (the quote step above signed in as another contact)
    const ptoken3 = await mintPortalToken(PORTAL_CONTACT_EMAIL).catch(() => null)
    if (ptoken3) await go(pp, `/portal/link/${ptoken3}`, 3000)
    await go(pp, '/portal/book', 3000); await pshot('portal-book')
    await go(pp, '/portal/home', 2500)
    const bk = await pp.waitForSelector('a[href*="/portal/bookings/"]', { timeout: 8000 }).then((el) => el.evaluate((a) => a.getAttribute('href'))).catch(() => null)
    if (bk) { await go(pp, bk, 2500); await pshot('portal-booking') } else log('portal-booking skipped: no booking on the home page')
  } else log('portal-home / portal-job skipped: no portal contact for', PORTAL_CONTACT_EMAIL)

  await browser.close()
  log('done ->', OUT)
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
