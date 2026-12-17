// ============================================================
//  logs.js — Activity Logs page
//
//  Standalone admin-only view over the same `auditLog` collection
//  firebase-init.js already writes to via withAudit()/restoreBackup().
//  Reuses window.fb (onAuthChange/signIn/signOutUser/checkIsAdmin/
//  getAuditLog) exactly as map.js does — this page adds no new
//  Firestore access of its own, it's a second front end over the
//  same bridge. Real access control is enforced server-side by
//  firestore.rules, same as everywhere else in the app; the
//  sign-in/isAdmin check here is just so the page shows the right
//  screen instead of an empty table.
// ============================================================

// firebase-init.js is a module script (deferred) while this is a
// classic script, so wait for its explicit ready signal rather than
// assuming load order — same pattern as whenFbReady() in map.js.
function whenFbReady() {
  return new Promise(resolve => {
    if (window.fb) resolve();
    else window.addEventListener('fb-ready', () => resolve(), { once: true });
  });
}

// ---- Theme (light/dark) ----------------------------------------------
//
// Same localStorage key and same default (light unless explicitly set
// to dark) as the rail-theme toggle in map.js, so switching the theme
// on either page carries over to the other. This page's classic
// <script> tag sits at the end of <body> just like map.js's does, so
// setting data-theme here — before first paint of anything below it —
// avoids the same dark-mode flash map.js's early call already avoids.
let currentTheme = localStorage.getItem('smcm_theme') === 'dark' ? 'dark' : 'light';
document.documentElement.setAttribute('data-theme', currentTheme === 'light' ? 'light' : '');
// Shared by the initial-load sync below and the toggle handler, so the
// sun/moon icon can never drift out of sync with currentTheme — same
// helper shape as setThemeIcon() in map.js.
function setThemeIcon(theme) {
  const icon = document.getElementById('theme-icon');
  if (!icon) return;
  icon.innerHTML = theme === 'light'
    ? '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>'
    : '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>';
}
setThemeIcon(currentTheme);
document.getElementById('lg-theme-toggle').addEventListener('click', () => {
  currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('smcm_theme', currentTheme);
  document.documentElement.setAttribute('data-theme', currentTheme === 'light' ? 'light' : '');
  setThemeIcon(currentTheme);
});

const LOG_FETCH_COUNT = 200; // entries per tab — see meta row for the note shown to the admin
const DEFAULT_DATE_RANGE_DAYS = 30; // default From/To window so the table doesn't render all 1000 rows at once

// Each tab is one fetched batch of up to LOG_FETCH_COUNT entries, newest
// first: pages[0] is the most recent 1000, pages[1] the next 1000, etc.
// lastDoc is the Firestore cursor to fetch the batch after this one.
let pages = [];         // { entries, lastDoc }[]
let activeTabIndex = 0;
let hasMore = false;    // whether another batch exists beyond the last page fetched
let adminUser = null;
let isAdminUser = false;

// ---- Toasts (mirrors showToast() in map.js, self-contained since this
// page has its own inline styles rather than style.css) -----------------

const LG_TOAST_ICONS = {
  success: '<polyline points="20 6 9 17 4 12"/>',
  error:   '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17.01"/>',
  info:    '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="8.5"/><line x1="12" y1="11" x2="12" y2="16"/>'
};
function showToast(message, opts = {}) {
  const container = document.getElementById('lg-toast-container');
  if (!container) return;
  const { type = 'info', title = '', duration = 4000 } = opts;
  const d = LG_TOAST_ICONS[type] || LG_TOAST_ICONS.info;
  const toast = document.createElement('div');
  toast.className = `lg-toast lg-toast-${type}`;
  toast.innerHTML = `<span class="lg-toast-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg></span><span class="lg-toast-msg">${title ? `<div class="lg-toast-title">${title}</div>` : ''}${message}</span>`;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('visible'));
  let dismissed = false;
  function dismiss() {
    if (dismissed) return;
    dismissed = true;
    toast.classList.remove('visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }
  toast.addEventListener('click', dismiss);
  setTimeout(dismiss, duration);
}

// ---- Small helpers ---------------------------------------------------

function formatTimestamp(ts) {
  return ts && ts.toDate ? ts.toDate().toLocaleString() : '(just now)';
}

// ---- Date filtering (keeps the table from rendering all 1000 fetched
// rows at once — defaults to the last 30 days on first load) -----------

function ymd(date) {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD, matches <input type="date">
}
// Only fills the fields when they're both empty (first load), so a
// Refresh click never silently resets a range the admin picked by hand.
function setDefaultDateRangeIfEmpty() {
  const fromEl = document.getElementById('lg-date-from');
  const toEl = document.getElementById('lg-date-to');
  if (!fromEl || !toEl) return;
  if (fromEl.value || toEl.value) return;
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - DEFAULT_DATE_RANGE_DAYS);
  toEl.value = ymd(today);
  fromEl.value = ymd(from);
}
// Entries with no ts yet (a write mid-flight, before serverTimestamp()
// resolves) have nothing to filter on — always keep those visible
// rather than silently dropping the newest row.
function withinDateRange(entry, fromEl, toEl) {
  if (!entry.ts || !entry.ts.toDate) return true;
  const entryDate = entry.ts.toDate();
  if (fromEl.value) {
    const from = new Date(fromEl.value + 'T00:00:00');
    if (entryDate < from) return false;
  }
  if (toEl.value) {
    const to = new Date(toEl.value + 'T23:59:59.999');
    if (entryDate > to) return false;
  }
  return true;
}

function summaryFor(entry) {
  return entry.summary || `${entry.action} \u2192 ${entry.collectionName}/${entry.docId}`;
}

function csvEscape(val) {
  return '"' + String(val ?? '').replace(/"/g, '""') + '"';
}

// Shared by the Excel and PDF exports below, since both build HTML
// from entry values that may contain characters like < or & (e.g. a
// summary mentioning a doc ID with special characters).
function escapeHtml(val) {
  return String(val ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function toExportable(entries) {
  return entries.map(e => ({
    timestamp: formatTimestamp(e.ts),
    adminEmail: e.adminEmail || 'unknown',
    action: e.action || '',
    collection: e.collectionName || '',
    docId: e.docId || '',
    summary: summaryFor(e)
  }));
}

function entriesToCSV(entries) {
  const rows = toExportable(entries);
  const headers = ['Timestamp', 'Admin Email', 'Action', 'Collection', 'Document ID', 'Summary'];
  const lines = [headers.map(csvEscape).join(',')];
  rows.forEach(r => {
    lines.push([r.timestamp, r.adminEmail, r.action, r.collection, r.docId, r.summary].map(csvEscape).join(','));
  });
  return lines.join('\r\n');
}

// Excel opens an HTML table saved with an .xls extension as a regular
// worksheet — no library needed for a straightforward export like this.
function entriesToExcelHTML(entries) {
  const rows = toExportable(entries);
  const headers = ['Timestamp', 'Admin Email', 'Action', 'Collection', 'Document ID', 'Summary'];
  const headerRow = `<tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  const bodyRows = rows.map(r => `<tr>${[r.timestamp, r.adminEmail, r.action, r.collection, r.docId, r.summary]
    .map(v => `<td>${escapeHtml(v)}</td>`).join('')}</tr>`).join('');
  return `<html><head><meta charset="UTF-8"></head><body><table border="1">${headerRow}${bodyRows}</table></body></html>`;
}

// Describes the filters currently applied, for both the Excel/PDF
// exports (out of scope for XLS row data, but shown in the PDF header)
// and the print header — same values applyFilters() reads.
function getActiveFilterDescriptions() {
  const search = document.getElementById('lg-search').value.trim();
  const actionFilter = document.getElementById('lg-action-filter').value;
  const fromVal = document.getElementById('lg-date-from').value;
  const toVal = document.getElementById('lg-date-to').value;
  const parts = [];
  if (search) parts.push(`Search: "${search}"`);
  if (actionFilter) parts.push(`Action: ${actionFilter}`);
  if (fromVal || toVal) parts.push(`Date range: ${fromVal || 'earliest'} to ${toVal || 'latest'}`);
  return parts;
}

// PDF export: opens a plain print-ready window with the "Daang Marian:
// Activity Logs" header, the active filters (or "None"), and the
// filtered table, then hands off to the browser's own print dialog —
// "Save as PDF" there produces the PDF, with no extra library needed.
function exportPDF(entries) {
  const rows = toExportable(entries);
  const filters = getActiveFilterDescriptions();
  const filterLine = filters.length ? filters.map(escapeHtml).join(' &middot; ') : 'None';
  const headers = ['Timestamp', 'Admin Email', 'Action', 'Collection', 'Document ID', 'Summary'];
  const headerRow = headers.map(h => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows = rows.length
    ? rows.map(r => `<tr>${[r.timestamp, r.adminEmail, r.action, r.collection, r.docId, r.summary]
        .map(v => `<td>${escapeHtml(v)}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${headers.length}">No matching activity.</td></tr>`;

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Daang Marian: Activity Logs</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #12213f; padding: 24px; }
  h1 { font-size: 19px; margin: 0 0 4px; }
  .pdf-meta { font-size: 11px; color: #555; margin-bottom: 10px; }
  .pdf-filters { font-size: 12px; margin: 0 0 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #999; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #dbe6f7; }
</style>
</head><body>
  <h1>Daang Marian: Activity Logs</h1>
  <div class="pdf-meta">Generated ${escapeHtml(new Date().toLocaleString())} &middot; ${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}</div>
  <p class="pdf-filters"><strong>Filters applied:</strong> ${filterLine}</p>
  <table><thead><tr>${headerRow}</tr></thead><tbody>${bodyRows}</tbody></table>
</body></html>`;

  const printWin = window.open('', '_blank');
  if (!printWin) {
    showToast('Pop-up blocked — allow pop-ups to export as PDF.', { type: 'error', title: 'Export Failed' });
    return;
  }
  printWin.document.write(html);
  printWin.document.close();
  printWin.focus();
  printWin.addEventListener('load', () => printWin.print());
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Password show/hide toggle (mirrors setupPasswordToggle in map.js) ----

const EYE_ICON     = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

function setupPasswordToggle(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!input || !btn) return;
  btn.innerHTML = EYE_ICON;
  btn.title = btn.ariaLabel = 'Show password';
  btn.addEventListener('click', () => {
    const nowShowing = input.type === 'password';
    input.type = nowShowing ? 'text' : 'password';
    btn.innerHTML = nowShowing ? EYE_OFF_ICON : EYE_ICON;
    btn.title = btn.ariaLabel = nowShowing ? 'Hide password' : 'Show password';
  });
}
setupPasswordToggle('lg-password', 'lg-password-toggle');

// Clears the sign-in form so no email/password is left sitting in the
// DOM once it's no longer relevant — same rule as the Admin Sign In
// form on map.html: nothing survives a sign-out or a completed sign-in.
function clearSigninForm() {
  const emailEl = document.getElementById('lg-email');
  const passEl = document.getElementById('lg-password');
  const toggleBtn = document.getElementById('lg-password-toggle');
  const errEl = document.getElementById('lg-signin-error');
  if (emailEl) emailEl.value = '';
  if (passEl) { passEl.value = ''; passEl.type = 'password'; }
  if (toggleBtn) { toggleBtn.innerHTML = EYE_ICON; toggleBtn.title = toggleBtn.ariaLabel = 'Show password'; }
  if (errEl) errEl.textContent = '';
}

// ---- Screen switching ---------------------------------------------------

function renderScreen() {
  const signinWrap = document.getElementById('lg-signin-wrap');
  const deniedWrap = document.getElementById('lg-denied-wrap');
  const dashWrap   = document.getElementById('lg-dash-wrap');
  const topbarWhoami = document.getElementById('lg-topbar-whoami');

  if (!adminUser) {
    signinWrap.classList.remove('hidden');
    deniedWrap.classList.add('hidden');
    dashWrap.classList.add('hidden');
    topbarWhoami.classList.add('hidden');
    return;
  }
  if (!isAdminUser) {
    signinWrap.classList.add('hidden');
    deniedWrap.classList.remove('hidden');
    dashWrap.classList.add('hidden');
    topbarWhoami.classList.add('hidden');
    document.getElementById('lg-denied-email').textContent = adminUser.email;
    return;
  }
  signinWrap.classList.add('hidden');
  deniedWrap.classList.add('hidden');
  dashWrap.classList.remove('hidden');
  topbarWhoami.classList.remove('hidden');
  document.getElementById('lg-whoami-email').textContent = adminUser.email;
  loadLogs();
}

// ---- Log loading + filtering + rendering ---------------------------------

// Fresh load: resets every tab and fetches just the first (most recent)
// batch. Used on first sign-in and on Refresh — a refresh should always
// snap back to the newest entries, not silently keep stale later tabs.
async function loadLogs() {
  const tbody = document.getElementById('lg-table-body');
  const metaText = document.getElementById('lg-meta-text');
  tbody.innerHTML = '<tr class="lg-empty-row"><td colspan="5">Loading…</td></tr>';
  metaText.textContent = '';
  setDefaultDateRangeIfEmpty();
  try {
    const page = await window.fb.getAuditLog(LOG_FETCH_COUNT);
    pages = [{ entries: page.entries, lastDoc: page.lastDoc }];
    hasMore = page.hasMore;
    activeTabIndex = 0;
  } catch (err) {
    tbody.innerHTML = `<tr class="lg-empty-row"><td colspan="5">Failed to load log: ${err.message}</td></tr>`;
    return;
  }
  renderTabs();
  applyFilters();
}

// Fetches the next LOG_FETCH_COUNT entries after the last page's cursor, adds a
// tab for it, and switches to it. Only called when hasMore is true.
async function loadNextPage() {
  const tbody = document.getElementById('lg-table-body');
  tbody.innerHTML = '<tr class="lg-empty-row"><td colspan="5">Loading…</td></tr>';
  const afterDoc = pages[pages.length - 1].lastDoc;
  try {
    const page = await window.fb.getAuditLog(LOG_FETCH_COUNT, afterDoc);
    pages.push({ entries: page.entries, lastDoc: page.lastDoc });
    hasMore = page.hasMore;
    activeTabIndex = pages.length - 1;
  } catch (err) {
    showToast(`Failed to load the next batch: ${err.message}`, { type: 'error', title: 'Load Failed' });
    renderTabs();
    applyFilters();
    return;
  }
  renderTabs();
  applyFilters();
}

function switchTab(index) {
  if (index === activeTabIndex || index < 0 || index >= pages.length) return;
  activeTabIndex = index;
  renderTabs();
  applyFilters();
}

// Renders a compact prev/next control instead of one button per batch —
// keeps the row to a fixed, small height regardless of how many
// batches have been loaded. Hidden entirely when there's only one
// batch and nothing more to load (nothing to navigate between).
function renderTabs() {
  const tabsEl = document.getElementById('lg-tabs');
  if (!tabsEl) return;
  if (pages.length <= 1 && !hasMore) {
    tabsEl.innerHTML = '';
    return;
  }
  const start = activeTabIndex * LOG_FETCH_COUNT + 1;
  const end = start + pages[activeTabIndex].entries.length - 1;
  const canGoPrev = activeTabIndex > 0;
  const onLastLoadedTab = activeTabIndex === pages.length - 1;
  const canGoNext = !onLastLoadedTab || hasMore;
  const nextTitle = onLastLoadedTab && hasMore ? `Load next ${LOG_FETCH_COUNT}` : 'Next batch';
  tabsEl.innerHTML = `
    <button type="button" class="lg-tab-nav" id="lg-tab-prev" title="Previous batch" aria-label="Previous batch"${canGoPrev ? '' : ' disabled'}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
    <span class="lg-tab-label">${start}\u2013${end} <span class="lg-tab-batch">(batch ${activeTabIndex + 1} of ${pages.length}${hasMore ? '+' : ''})</span></span>
    <button type="button" class="lg-tab-nav" id="lg-tab-next" title="${nextTitle}" aria-label="${nextTitle}"${canGoNext ? '' : ' disabled'}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
    </button>
  `;
}

function applyFilters() {
  const search = document.getElementById('lg-search').value.trim().toLowerCase();
  const actionFilter = document.getElementById('lg-action-filter').value;
  const fromEl = document.getElementById('lg-date-from');
  const toEl = document.getElementById('lg-date-to');
  const activeEntries = pages.length ? pages[activeTabIndex].entries : [];

  const filtered = activeEntries.filter(e => {
    if (actionFilter && e.action !== actionFilter) return false;
    if (!withinDateRange(e, fromEl, toEl)) return false;
    if (!search) return true;
    const haystack = [
      e.adminEmail, e.action, e.collectionName, e.docId, summaryFor(e)
    ].join(' ').toLowerCase();
    return haystack.includes(search);
  });

  updateMetaRow(filtered.length, activeEntries.length);
  renderTable(filtered);
  return filtered;
}
// Reports how many of the active tab's entries are actually being
// rendered, so filtering something down to 12 of 1000 rows is visible
// at a glance rather than looking like a near-empty log. Also names
// which tab is active when there's more than one, since search/date
// filters only apply within the active tab, not across all of them.
function updateMetaRow(shownCount, pageCount) {
  const metaText = document.getElementById('lg-meta-text');
  if (!metaText) return;
  const tabNote = pages.length > 1
    ? ` in tab ${activeTabIndex + 1} of ${pages.length}${hasMore ? '+' : ''} (filters apply within this tab only)`
    : '';
  metaText.textContent = `Showing ${shownCount} of ${pageCount} entries fetched${tabNote}.`;
}

function renderTable(entries) {
  const tbody = document.getElementById('lg-table-body');
  if (!entries.length) {
    tbody.innerHTML = '<tr class="lg-empty-row"><td colspan="5">No matching activity.</td></tr>';
    return;
  }
  tbody.innerHTML = entries.map(e => {
    const action = e.action || '';
    return `<tr>
      <td class="lg-col-when">${formatTimestamp(e.ts)}</td>
      <td>${e.adminEmail || 'unknown'}</td>
      <td><span class="lg-action-tag lg-action-${action}">${action}</span></td>
      <td>${e.collectionName || ''}${e.docId ? '/' + e.docId : ''}</td>
      <td>${e.summary || ''}</td>
    </tr>`;
  }).join('');
}

// ---- Wire up events -------------------------------------------------------

whenFbReady().then(() => {
  window.fb.onAuthChange(async (user) => {
    const hadUser = !!adminUser;
    adminUser = user;
    isAdminUser = user ? await window.fb.checkIsAdmin(user.uid) : false;
    clearSigninForm();
    renderScreen();

    if (authWatcherReady) {
      if (user && !hadUser) {
        if (isAdminUser) showToast(`Signed in as ${user.email}`, { type: 'success', title: 'Signed In' });
        else showToast(`${user.email} doesn't have admin access.`, { type: 'error', title: 'No Admin Access' });
      } else if (!user && hadUser) {
        showToast('You have been signed out.', { type: 'info', title: 'Signed Out' });
      }
    }
    authWatcherReady = true;
  });
});
// See authWatcherReady's twin in map.js: only real transitions (an
// explicit sign-in/sign-out) get a toast, not the initial page-load
// session check.
let authWatcherReady = false;

document.getElementById('lg-signin-form').addEventListener('submit', async (e) => {
  e.preventDefault(); // real <form> now, for autofill isolation — see logs.html
  const email = document.getElementById('lg-email').value.trim();
  const password = document.getElementById('lg-password').value;
  const errEl = document.getElementById('lg-signin-error');
  errEl.textContent = '';
  try {
    await window.fb.signIn(email, password);
  } catch (err) {
    errEl.textContent = 'Sign-in failed — check your email and password.';
    showToast('Sign-in failed — check your email and password.', { type: 'error', title: 'Sign In Failed' });
  }
});

document.getElementById('lg-signout-btn').addEventListener('click', () => window.fb.signOutUser());
document.getElementById('lg-denied-signout-btn').addEventListener('click', () => window.fb.signOutUser());

document.getElementById('lg-refresh-btn').addEventListener('click', loadLogs);
document.getElementById('lg-tabs').addEventListener('click', (e) => {
  const prevBtn = e.target.closest('#lg-tab-prev');
  if (prevBtn) {
    if (!prevBtn.disabled) switchTab(activeTabIndex - 1);
    return;
  }
  const nextBtn = e.target.closest('#lg-tab-next');
  if (nextBtn && !nextBtn.disabled) {
    if (activeTabIndex < pages.length - 1) switchTab(activeTabIndex + 1);
    else if (hasMore) loadNextPage();
  }
});
document.getElementById('lg-search').addEventListener('input', applyFilters);
document.getElementById('lg-action-filter').addEventListener('change', applyFilters);
document.getElementById('lg-date-from').addEventListener('change', applyFilters);
document.getElementById('lg-date-to').addEventListener('change', applyFilters);
document.getElementById('lg-date-clear-btn').addEventListener('click', () => {
  document.getElementById('lg-date-from').value = '';
  document.getElementById('lg-date-to').value = '';
  applyFilters();
});

(function setupExportMenu() {
  const exportBtn = document.getElementById('lg-export-btn');
  const exportMenu = document.getElementById('lg-export-menu');

  function closeMenu() {
    exportMenu.classList.add('hidden');
    exportBtn.setAttribute('aria-expanded', 'false');
  }
  function openMenu() {
    exportMenu.classList.remove('hidden');
    exportBtn.setAttribute('aria-expanded', 'true');
  }

  exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (exportMenu.classList.contains('hidden')) openMenu();
    else closeMenu();
  });
  // Click-away closes the menu, same idea as any dropdown.
  document.addEventListener('click', (e) => {
    if (!exportMenu.classList.contains('hidden') && !exportMenu.contains(e.target) && e.target !== exportBtn) {
      closeMenu();
    }
  });

  exportMenu.addEventListener('click', (e) => {
    const item = e.target.closest('.lg-export-menu-item');
    if (!item) return;
    closeMenu();
    const filtered = applyFilters();
    const stamp = Date.now();
    switch (item.dataset.format) {
      case 'csv':
        downloadBlob(entriesToCSV(filtered), `daangmarian-activity-log-${stamp}.csv`, 'text/csv');
        break;
      case 'excel':
        downloadBlob(entriesToExcelHTML(filtered), `daangmarian-activity-log-${stamp}.xls`, 'application/vnd.ms-excel');
        break;
      case 'json':
        downloadBlob(JSON.stringify(toExportable(filtered), null, 2), `daangmarian-activity-log-${stamp}.json`, 'application/json');
        break;
      case 'pdf':
        exportPDF(filtered);
        break;
    }
  });
})();

// ---- Back to top popup for the log table (same idea as
//      setupPanelBackToTop() in map.js, scoped to the one scroll
//      region this page has) ----
(function setupBackToTop() {
  const wrap = document.getElementById('lg-table-wrap');
  const btn = document.getElementById('lg-back-to-top');
  const SHOW_AFTER = 240;
  wrap.addEventListener('scroll', () => {
    btn.classList.toggle('visible', wrap.scrollTop > SHOW_AFTER);
  });
  btn.addEventListener('click', () => wrap.scrollTo({ top: 0, behavior: 'smooth' }));
})();


// ---- Log / Analytics tab switch ---------------------------------------------
document.querySelectorAll('.lg-view-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    document.querySelectorAll('.lg-view-btn').forEach(b => b.classList.toggle('active', b === btn));
    document.getElementById('lg-log-view').classList.toggle('hidden', view !== 'log');
    document.getElementById('lg-analytics-view').classList.toggle('hidden', view !== 'analytics');
    if (view === 'analytics') loadDirectionsAnalytics();
  });
});

// ---- Analytics: "Get Directions" usage ----------------------------------------
//
// map.js writes one `visitEvents` document of type 'directions' each time a
// route is actually drawn (see recordDirectionsUse() there). The counted
// location is the DESTINATION. Reads through the existing
// window.fb.getVisitEvents() — one range query on `ts`, filtered to
// type 'directions' here, so no extra Firestore index is needed. If the
// cap is hit the page says so instead of silently under-counting.
const AN_MAX_EVENTS = 5000;

// Local calendar day (the visitors are on local time too); ymd() above
// is UTC and would shift evenings into the next day in Manila.
function localDayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function loadDirectionsAnalytics() {
  const days = Number(document.getElementById('lg-an-range').value);
  const meta = document.getElementById('lg-an-meta');
  const kpis = document.getElementById('lg-dir-kpis');
  const chart = document.getElementById('lg-dir-chart');
  const table = document.getElementById('lg-dir-table');
  meta.textContent = 'Loading…';
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));
  let result;
  try {
    result = await window.fb.getVisitEvents(since, AN_MAX_EVENTS);
  } catch (err) {
    meta.textContent = '';
    kpis.innerHTML = '';
    chart.innerHTML = table.innerHTML = `<div class="lg-an-empty">Failed to load analytics: ${escapeHtml(err.message)}</div>`;
    return;
  }
  const dirs = result.events.filter(e => e.type === 'directions' && e.ts && e.ts.toDate);
  meta.textContent = `${dirs.length} direction request${dirs.length === 1 ? '' : 's'} in the last ${days} days` +
    (result.truncated ? ` — only the newest ${AN_MAX_EVENTS} events of all types were fetched, so the oldest days may be undercounted` : '') +
    '. Admin sessions are not counted.';
  renderDirectionsKpis(dirs, kpis);
  renderDirectionsChart(dirs, days, since, chart);
  renderDirectionsTable(dirs, table);
}

// Destination groups, most requested first. The name comes from the newest
// event (events arrive newest-first), so a renamed location shows its
// current name.
function groupByDestination(dirs) {
  const groups = new Map();
  dirs.forEach(e => {
    const g = groups.get(e.locationId) || { name: e.locationName, count: 0 };
    g.count++;
    groups.set(e.locationId, g);
  });
  return [...groups.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function renderDirectionsKpis(dirs, el) {
  const ranked = groupByDestination(dirs);
  const visitors = new Set(dirs.map(e => e.visitorId)).size;
  const top = ranked[0];
  el.innerHTML = `
    <div class="lg-kpi"><div class="lg-kpi-value">${dirs.length}</div><div class="lg-kpi-label">Directions requested</div></div>
    <div class="lg-kpi"><div class="lg-kpi-value">${visitors}</div><div class="lg-kpi-label">Unique visitors</div></div>
    <div class="lg-kpi"><div class="lg-kpi-value" style="font-size:${top ? 18 : 28}px">${top ? escapeHtml(top.name) : '—'}</div><div class="lg-kpi-label">Most requested${top ? ` (${top.count})` : ''}</div></div>`;
}

function renderDirectionsChart(dirs, days, since, el) {
  const counts = new Map();
  dirs.forEach(e => {
    const key = localDayKey(e.ts.toDate());
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const series = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    series.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, count: counts.get(localDayKey(d)) || 0 });
  }
  const max = Math.max(...series.map(s => s.count));
  if (max === 0) {
    el.innerHTML = '<div class="lg-an-empty">No directions requested in this period yet.</div>';
    return;
  }
  const labelEvery = days <= 7 ? 1 : days <= 30 ? 5 : 15;
  el.innerHTML = `<div class="lg-bars">${series.map((s, i) => `
    <div class="lg-bar-col" title="${s.label}: ${s.count}">
      <div class="lg-bar-val">${s.count || ''}</div>
      <div class="lg-bar-track"><div class="lg-bar${s.count === max ? ' lg-bar-peak' : ''}" style="height:${s.count ? Math.max(2, s.count / max * 100) : 0}%"></div></div>
      <div class="lg-bar-label">${i % labelEvery === 0 ? s.label : ''}</div>
    </div>`).join('')}</div>`;
}

function renderDirectionsTable(dirs, el) {
  const ranked = groupByDestination(dirs);
  if (!ranked.length) {
    el.innerHTML = '<div class="lg-an-empty">No directions requested in this period yet.</div>';
    return;
  }
  const max = ranked[0].count;
  el.innerHTML = `<table class="lg-an-table">
    <thead><tr><th>#</th><th>Location</th><th class="lg-num">Requests</th><th class="lg-num">Share</th></tr></thead>
    <tbody>${ranked.map((g, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${escapeHtml(g.name)}<div class="lg-hbar-track"><div class="lg-hbar" style="width:${g.count / max * 100}%;background:var(--blue-light)"></div></div></td>
        <td class="lg-num">${g.count}</td>
        <td class="lg-num">${Math.round(g.count / dirs.length * 100)}%</td>
      </tr>`).join('')}</tbody></table>`;
}

document.getElementById('lg-an-range').addEventListener('change', loadDirectionsAnalytics);
document.getElementById('lg-an-refresh-btn').addEventListener('click', loadDirectionsAnalytics);
