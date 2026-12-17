// ============================================================
//  SMCM Campus Map — map.js  (v7 — Full Docx Integration)
//  All building/room data sourced from Capro1 - Group 67
// ============================================================

// ============================================================
//  STATIC APP CONFIG (not user data — stays hardcoded, unlike the
//  building/room/location/graph data below, which now comes from
//  Firestore — see firebase-init.js and boot() further down)
// ============================================================
const CATEGORY = {
  academic:  { color: '#cb9a4d', bg: 'rgba(203,154,77,0.15)',  label: 'Academic'       },
  facility:  { color: '#518bb2', bg: 'rgba(81,139,178,0.15)', label: 'Facility'        },
  religious: { color: '#b35656', bg: 'rgba(179,86,86,0.15)',  label: 'Religious'       },
  admin:     { color: '#44a46d', bg: 'rgba(68,164,109,0.15)', label: 'Administration'  },
  gate:      { color: '#9568a7', bg: 'rgba(149,104,167,0.15)', label: 'Gate'            }
};

// Building/room/location/pathfinding data now lives in Firestore, not
// here. These start empty and are filled once by boot() below, before
// anything that reads them (map markers, the sidebar list, search,
// directions) is allowed to run.
let FLOOR_PLANS = {}, LOCATIONS = [], GRAPH_NODES = [], GRAPH_EDGES = [];

// About/Links page content — admin-editable directly on the About view
// itself (see the inline edit mode further down), persisted to Firestore
// via window.fb.saveAboutContent/loadAboutContent (siteContent/about).
//
// `links` is an open-ended list so admins can add more clickable blocks
// beyond the original Website/Facebook pair — each entry is just
// { label, url, icon }. `icon` is one of the ABOUT_LINK_ICONS keys below;
// anything else (or missing) falls back to a generic link/chain icon.
let ABOUT_CONTENT = {
  links: [
    { label: 'Our Website',  url: 'https://smcm.edu.ph',       icon: 'globe' },
    { label: 'Our Facebook', url: 'https://facebook.com/smcm', icon: 'facebook' }
  ],
  contact: '(044) 840-1916'
};

// Older saved data (from before custom links existed) is shaped like
// { website, facebook, contact } instead of { links, contact }. Convert
// it on load so existing Firestore content keeps working without an
// admin having to re-enter anything.
function normalizeAboutContent(raw) {
  if (!raw) return null;
  if (Array.isArray(raw.links)) {
    return {
      links: raw.links.map(l => ({ label: l.label || '', url: l.url || '', icon: l.icon || 'link' })),
      contact: raw.contact || ''
    };
  }
  const links = [];
  if (raw.website)  links.push({ label: 'Our Website',  url: raw.website,  icon: 'globe' });
  if (raw.facebook) links.push({ label: 'Our Facebook', url: raw.facebook, icon: 'facebook' });
  return { links, contact: raw.contact || '' };
}

const ABOUT_LINK_ICONS = {
  globe:     '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M5 6.5c1.9 1.3 4.4 2 7 2s5.1-.7 7-2"/><path d="M5 17.5c1.9-1.3 4.4-2 7-2s5.1.7 7 2"/>',
  facebook:  '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M14 21v-7h2.4l.4-3H14V9c0-.83.28-1.4 1.56-1.4H17V4.9c-.35-.05-1.28-.13-2.28-.13-2.26 0-3.72 1.34-3.72 3.8V11H8.5v3H11v7"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" stroke="none"/>',
  twitter:   '<path d="M4 4l16 16M20 4L4 20"/>',
  youtube:   '<rect x="2" y="6" width="20" height="12" rx="4"/><polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none"/>',
  tiktok:    '<path d="M14 4v10.5a3.5 3.5 0 1 1-3-3.46"/><path d="M14 4c0 2.5 2 4.5 4.5 4.5"/>',
  phone:     '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.902.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.908.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mail:      '<rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="2 7 12 13 22 7"/>',
  link:      '<path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" y1="12" x2="16" y2="12"/>'
};
function aboutLinkIconSvg(key) {
  const d = ABOUT_LINK_ICONS[key] || ABOUT_LINK_ICONS.link;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">${d}</svg>`;
}

// Picks an icon key for a link automatically from its URL, so an admin
// adding a link never has to choose one themselves. Matched against
// the domain/scheme for a handful of common platforms; anything on a
// recognized http(s) domain that isn't one of those falls back to the
// generic "globe" (it's still a website), and an empty/unparseable
// value falls back to the neutral "link" placeholder.
function detectIconFromUrl(url) {
  const u = (url || '').trim().toLowerCase();
  if (!u) return 'link';
  if (u.startsWith('tel:')) return 'phone';
  if (u.startsWith('mailto:')) return 'mail';
  if (u.includes('facebook.com') || u.includes('fb.com')) return 'facebook';
  if (u.includes('instagram.com')) return 'instagram';
  if (u.includes('twitter.com') || u.includes('x.com')) return 'twitter';
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  if (u.includes('tiktok.com')) return 'tiktok';
  return 'globe';
}

// Minimal escaping — About/Links content is admin-entered, but it still
// ends up in href attributes and innerHTML, so it's escaped like any
// other rendered text/URL in the app.
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function renderAboutView() {
  const listEl = document.getElementById('about-links-view');
  const contactVal = document.getElementById('about-contact-val');
  if (listEl) {
    listEl.innerHTML = (ABOUT_CONTENT.links || []).map(l => `
      <a class="about-link-btn" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">
        <span class="about-link-icon">${aboutLinkIconSvg(l.icon)}</span>
        <span>${escapeHtml(l.label)}</span>
      </a>
    `).join('');
  }
  if (contactVal) contactVal.textContent = ABOUT_CONTENT.contact || '';
}

// ---- About / Links: inline edit mode (admin-only, right on the About
// view itself — no trip to the Settings/Admin panel needed) -----------
let aboutEditing = false;
let aboutDraft = null; // { links: [{label,url,icon}], contact }

function renderAboutEditRows() {
  const wrap = document.getElementById('about-links-edit-list');
  if (!wrap || !aboutDraft) return;
  wrap.innerHTML = aboutDraft.links.map((l, i) => `
    <div class="admin-edit-form about-link-edit-row">
      <div class="about-link-edit-header">
        <span class="about-link-icon about-link-edit-icon" data-idx="${i}">${aboutLinkIconSvg(l.icon)}</span>
        <input type="text" class="admin-input about-edit-label" data-idx="${i}" placeholder="Label (e.g. Our Website)" value="${escapeHtml(l.label)}" />
      </div>
      <div class="admin-row-2">
        <input type="text" class="admin-input about-edit-url" data-idx="${i}" placeholder="https://..." value="${escapeHtml(l.url)}" />
        <button type="button" class="admin-item-btn admin-add-btn-danger about-edit-remove" data-idx="${i}" title="Remove this link">${icon('trash',13)}</button>
      </div>
    </div>
  `).join('');
  wrap.querySelectorAll('.about-edit-label').forEach(inp => inp.addEventListener('input', e => {
    aboutDraft.links[+e.target.dataset.idx].label = e.target.value;
  }));
  wrap.querySelectorAll('.about-edit-url').forEach(inp => inp.addEventListener('input', e => {
    const idx = +e.target.dataset.idx;
    aboutDraft.links[idx].url = e.target.value;
    aboutDraft.links[idx].icon = detectIconFromUrl(e.target.value);
    const iconEl = wrap.querySelector(`.about-link-edit-icon[data-idx="${idx}"]`);
    if (iconEl) iconEl.innerHTML = aboutLinkIconSvg(aboutDraft.links[idx].icon);
  }));
  wrap.querySelectorAll('.about-edit-remove').forEach(btn => btn.addEventListener('click', e => {
    aboutDraft.links.splice(+e.currentTarget.dataset.idx, 1);
    renderAboutEditRows();
  }));
}
function enterAboutEditMode() {
  if (!isAdminUser) return;
  aboutDraft = {
    links: (ABOUT_CONTENT.links || []).map(l => ({ ...l })),
    contact: ABOUT_CONTENT.contact || ''
  };
  aboutEditing = true;
  document.getElementById('about-view-mode').classList.add('hidden');
  document.getElementById('about-edit-mode').classList.remove('hidden');
  document.getElementById('about-edit-contact').value = aboutDraft.contact;
  document.getElementById('about-edit-msg').textContent = '';
  renderAboutEditRows();
}
function exitAboutEditMode() {
  aboutEditing = false;
  aboutDraft = null;
  document.getElementById('about-view-mode').classList.remove('hidden');
  document.getElementById('about-edit-mode').classList.add('hidden');
}
document.getElementById('about-edit-btn').addEventListener('click', () => {
  if (aboutEditing) exitAboutEditMode(); else enterAboutEditMode();
});
document.getElementById('about-add-link-btn').addEventListener('click', () => {
  if (!aboutDraft) return;
  aboutDraft.links.push({ label: '', url: '', icon: 'link' });
  renderAboutEditRows();
});
document.getElementById('about-edit-contact').addEventListener('input', e => {
  if (aboutDraft) aboutDraft.contact = e.target.value;
});
document.getElementById('about-cancel-btn').addEventListener('click', exitAboutEditMode);
document.getElementById('about-save-btn').addEventListener('click', async () => {
  if (!aboutDraft) return;
  const msgEl = document.getElementById('about-edit-msg');
  const content = {
    links: aboutDraft.links
      .map(l => ({ label: l.label.trim(), url: l.url.trim(), icon: l.icon || 'link' }))
      .filter(l => l.label && l.url),
    contact: aboutDraft.contact.trim()
  };
  try {
    await window.fb.saveAboutContent(content);
    ABOUT_CONTENT = content;
    renderAboutView();
    exitAboutEditMode();
  } catch (err) { msgEl.textContent = 'Save failed: ' + err.message; }
});

// ============================================================
//  UI ICONS — inline line-art (stroke="currentColor"), one shared
//  set instead of emoji. currentColor means every icon automatically
//  follows whatever --text-*/--glass-text* the surrounding element
//  already resolves to, so these adapt to light/dark for free —
//  no separate light/dark icon assets needed.
//  NOTE: this only covers fixed app chrome (buttons, badges, hints).
//  Per-location/room `icon` values are free-text admin-entered data
//  from Firestore (see the admin edit forms below) and are left as
//  whatever the admin typed — there's no fixed set to draw line art
//  for there.
// ============================================================
const ICON_PATHS = {
  close:    '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  edit:     '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  check:    '<polyline points="20 6 9 17 4 12"/>',
  camera:   '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/>',
  trash:    '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  pin:      '<path d="M21 10c0 6.5-9 12-9 12s-9-5.5-9-12a9 9 0 0 1 18 0Z"/><circle cx="12" cy="10" r="3"/>',
  home:     '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10.2V20h14v-9.8"/><path d="M9.5 20v-6h5v6"/>',
  building: '<rect x="5" y="2" width="14" height="20" rx="1"/><line x1="9" y1="6" x2="9" y2="6.01"/><line x1="15" y1="6" x2="15" y2="6.01"/><line x1="9" y1="10.5" x2="9" y2="10.51"/><line x1="15" y1="10.5" x2="15" y2="10.51"/><line x1="9" y1="15" x2="9" y2="15.01"/><line x1="15" y1="15" x2="15" y2="15.01"/><path d="M10 22v-4h4v4"/>',
  clock:    '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  swap:     '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  refresh:  '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload:   '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  map:      '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  book:     '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
  grid:     '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  church:   '<path d="M12 2v5"/><path d="M9.5 4.5h5"/><path d="M5 22V11l7-5 7 5v11"/><path d="M9 22v-6h6v6"/>',
  gateDoor: '<path d="M3 21h18"/><path d="M5 21V5a1 1 0 0 1 1-1h4v17"/><path d="M10 4l8 2v15"/><line x1="8.3" y1="12" x2="8.3" y2="12.01"/>',
  warning:  '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12" y2="17.01"/>',
  info:     '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="8.5"/><line x1="12" y1="11" x2="12" y2="16"/>',
  eye:      '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:   '<path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
};
// icon('name', 18) -> ready-to-inject <svg> markup. Every caller relies
// on the parent element's `color` for the actual stroke color.
function icon(name, size = 16) {
  const d = ICON_PATHS[name] || '';
  return `<svg class="ui-icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
}

// ============================================================
//  APP MODAL — replaces the browser's native alert()/confirm() so
//  dialogs (delete confirmations, upload errors, the restore-backup
//  warning) look like part of Daang Marian instead of stock browser
//  chrome. Both helpers return a Promise: customAlert() resolves
//  once dismissed, customConfirm() resolves true/false depending on
//  which button (or Escape/backdrop) was used — same semantics as
//  the native confirm() it replaces.
// ============================================================
function showAppModal({ title = '', message = '', iconName = 'info', danger = false, confirmText = 'OK', cancelText = null }) {
  return new Promise(resolve => {
    const overlay    = document.getElementById('app-modal-overlay');
    const box        = document.getElementById('app-modal');
    const titleEl    = document.getElementById('app-modal-title');
    const messageEl  = document.getElementById('app-modal-message');
    const confirmBtn = document.getElementById('app-modal-confirm');
    const cancelBtn  = document.getElementById('app-modal-cancel');

    box.classList.toggle('cm-danger', danger);
    document.getElementById('app-modal-icon').innerHTML = icon(iconName, 22);
    titleEl.textContent = title;
    titleEl.classList.toggle('hidden', !title);
    messageEl.textContent = message;
    confirmBtn.textContent = confirmText;
    confirmBtn.className = 'cm-btn ' + (danger ? 'cm-btn-danger' : 'cm-btn-primary');
    cancelBtn.textContent = cancelText || 'Cancel';
    cancelBtn.classList.toggle('hidden', !cancelText);

    function cleanup(result) {
      overlay.classList.remove('visible');
      document.removeEventListener('keydown', onKey);
      confirmBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      overlay.removeEventListener('click', onOverlay);
      resolve(result);
    }
    function onConfirm() { cleanup(true); }
    function onCancel()  { cleanup(false); }
    function onOverlay(e) { if (e.target === overlay) cleanup(false); }
    function onKey(e) {
      if (e.key === 'Escape') cleanup(false);
      else if (e.key === 'Enter') cleanup(true);
    }
    confirmBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    overlay.addEventListener('click', onOverlay);
    document.addEventListener('keydown', onKey);
    overlay.classList.add('visible');
    confirmBtn.focus();
  });
}
// Drop-in replacement for alert() — single OK button.
function customAlert(message, opts = {}) {
  return showAppModal({ title: opts.title || '', message, iconName: opts.iconName || (opts.danger ? 'warning' : 'info'), danger: !!opts.danger, confirmText: opts.confirmText || 'OK', cancelText: null });
}
// Drop-in replacement for confirm() — resolves true/false.
function customConfirm(message, opts = {}) {
  return showAppModal({ title: opts.title || '', message, iconName: opts.iconName || 'warning', danger: opts.danger !== false, confirmText: opts.confirmText || 'Confirm', cancelText: opts.cancelText || 'Cancel' });
}

// ============================================================
//  TOASTS — brief, auto-dismissing notifications for background
//  events (sign-in success/failure, sign-out) that don't warrant a
//  blocking dialog the way customAlert()/customConfirm() do. Stack
//  in the top-right corner; click one, or wait, to dismiss it.
// ============================================================
// One plain-language reason for a failed save/upload/delete, so people get
// what to do next instead of a raw error string. The real error is still
// logged to the console by each caller.
function friendlyError(err) {
  const code = err && err.code ? err.code : '';
  if (code === 'permission-denied' || code === 'unauthenticated') return 'You don’t have permission to do that. Try signing in again.';
  if (code === 'unavailable' || code === 'auth/network-request-failed' || !navigator.onLine) return 'Couldn’t reach the server. Check your internet connection and try again.';
  return 'Something went wrong on our side. Please try again in a moment.';
}
function showToast(message, opts = {}) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const { type = 'info', title = '', duration = 4000 } = opts;
  const iconName = type === 'success' ? 'check' : type === 'error' ? 'warning' : 'info';
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icon(iconName, 16)}</span><span class="toast-msg">${title ? `<div class="toast-title">${title}</div>` : ''}${message}</span>`;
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

// ============================================================
//  CAMPUS BOUNDARY
// ============================================================
const CAMPUS_POLYGON = [
  [120.959974,14.740374],[120.960180,14.739674],[120.959879,14.739371],
  [120.959805,14.739454],[120.959659,14.739410],[120.959661,14.739372],
  [120.959296,14.738999],[120.959130,14.739126],[120.959235,14.739236],
  [120.958925,14.740203],[120.959663,14.740458],[120.959727,14.740301],
  [120.959974,14.740374]
];

const SCHOOL_CENTER   = [120.959620, 14.739850];
const DEFAULT_ZOOM    = 18.2;
const DEFAULT_PITCH   = 50;
const DEFAULT_BEARING = 15;

// Shared camera easing for every flyTo() call — MapLibre's default is
// linear (t => t), which makes the camera start/stop abruptly. This
// ease-in-out curve gives every fly-to (location select, recenter) a
// smooth, consistent accelerate/decelerate feel instead.
const CAMERA_EASE = t => t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;

// ============================================================
//  3D / TOP VIEW
//  One switch (rail button #rail-view3d) controls everything that
//  costs GPU time: camera tilt, the building .glb models and the 3D
//  route tube. "Top view" keeps the map flat (pitch locked to 0 with
//  maxPitch, so every flyTo() in this file is clamped automatically)
//  and never downloads or renders the models at all.
//
//  First visit: the device is checked and low-end ones start in top
//  view. As soon as the person presses the button, their choice is
//  saved and wins over detection from then on.
//  navigator.deviceMemory is Chromium-only (undefined on Safari and
//  Firefox) and hardwareConcurrency is the cross-browser signal, so
//  both are used; saveData is the browser's own "data saver" flag.
// ============================================================
const VIEW3D_KEY = 'smcm_view3d';           // '1' = 3D, '0' = top view
const VIEW3D_NOTICE_KEY = 'smcm_view3d_notice';
const MAX_PITCH_3D = 60;                    // MapLibre's default maxPitch
function detectLowEndDevice() {
  const mem = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency;
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  return saveData || (mem !== undefined && mem <= 4) || (cores !== undefined && cores <= 2);
}
const savedView3D = localStorage.getItem(VIEW3D_KEY);
const view3DAutoDetected = savedView3D === null;
let view3D = view3DAutoDetected ? !detectLowEndDevice() : savedView3D === '1';

// CARTO now requires an API key on every basemap tile request (as of
// August 2026) — requests without one get watermarked "API KEY
// REQUIRED" instead of served cleanly. Keys are free (5M requests/month,
// no approval queue): request one at https://carto.com/basemaps/apikey
// and paste it in here.
const CARTO_API_KEY = 'cb1_29lc_1_a7eec27d3427e49dd8547ac8';

const TILE_SETS = {
  dark:  ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key='+CARTO_API_KEY,'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key='+CARTO_API_KEY],
  light: ['https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png?key='+CARTO_API_KEY,'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png?key='+CARTO_API_KEY]
};
let currentTheme = localStorage.getItem('smcm_theme') === 'dark' ? 'dark' : 'light';
// Applied immediately (see below) so the very first paint already
// matches the remembered/default theme instead of flashing dark-mode
// styling for a moment before the toggle handler would otherwise
// correct it.
document.documentElement.setAttribute('data-theme', currentTheme === 'light' ? 'light' : '');
// Shared by the initial-load sync below and the rail-theme toggle
// handler, so the sun/moon icon can never drift out of sync with
// currentTheme in either place.
function setThemeIcon(theme) {
  const icon = document.getElementById('theme-icon');
  if (!icon) return;
  icon.innerHTML = theme === 'light'
    ? '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>'
    : '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>';
}
setThemeIcon(currentTheme);

// Map-label colors need to flip with the theme too — previously only
// the label halo was updated on toggle, so in light mode the label
// text itself stayed a warm off-white (#f5f0e8), which is nearly
// invisible against the light basemap and its light halo.
const LABEL_COLORS = {
  dark:  { text: '#f5f0e8', halo: '#0d1b2a' },
  light: { text: '#12213f', halo: '#f0ece3' }
};
// Same problem for the marker ring: a white stroke ('#fff') around a
// non-3D pin reads fine on the dark basemap but nearly disappears on
// the light one, since the tiles themselves go pale.
const MARKER_STROKE = { dark: '#ffffff', light: '#1a3a6b' };

// 3D building models (see add3DModelsLayer below) were lit with fixed
// white lights regardless of theme, so a model that looked right at
// night looked flat/washed-out floating on the bright daytime tiles
// and vice versa. These two presets give the models a cool, dim
// "night" light to match the dark basemap and a brighter, warm
// "daylight" look to match the light one — applied in apply3DModelLighting().
const MODEL_LIGHTING = {
  dark:  { ambient: 0x8fb0e0, ambientI: 0.55, sun: 0xbcd4ff, sunI: 1.15, fill: 0x3f5f95, fillI: 0.45 },
  light: { ambient: 0xd8e2f0, ambientI: 0.85, sun: 0xf3f6fb, sunI: 1.35, fill: 0xb9cbe8, fillI: 0.5 }
};

function buildStyle(theme) {
  return {
    version:8,
    sources:{ carto:{ type:'raster', tiles:TILE_SETS[theme], tileSize:256, attribution:'© CartoDB © OpenStreetMap contributors' } },
    layers:[{ id:'carto-layer', type:'raster', source:'carto' }]
  };
}

// ============================================================
//  MOBILE: sidebar closed by default
//  #main-panel becomes a fixed full-screen overlay under 700px (see
//  style.css). Starting it open there would cover the whole map the
//  instant the page loads, so on phones we close it immediately —
//  synchronously, before boot()'s async Firestore fetch — instead of
//  letting it flash open and then snap closed once data arrives.
//  Desktop is unaffected: the panel there is a sidebar, not an
//  overlay, so it stays open by default as before.
// ============================================================
const MOBILE_PANEL_BREAKPOINT = 700; // matches style.css's #main-panel breakpoint
if (window.innerWidth <= MOBILE_PANEL_BREAKPOINT) {
  const p = document.getElementById('main-panel');
  if (p) p.classList.add('closed');
}

// ============================================================
//  MAP INIT
// ============================================================
let map = null;
try {
  map = new maplibregl.Map({
    container:'map', center:SCHOOL_CENTER, zoom:DEFAULT_ZOOM,
    pitch:view3D ? DEFAULT_PITCH : 0, maxPitch:view3D ? MAX_PITCH_3D : 0, bearing:DEFAULT_BEARING, style:buildStyle(currentTheme),
    minZoom:15.5, maxZoom:21 // minZoom caps how far out people can zoom — keeps the view anchored on campus instead of the whole city
  });
} catch (err) {
  // maplibre-gl (and the 3D models) require WebGL. Some browsers/devices
  // have it disabled — via hardware-acceleration settings, a sandboxed/
  // remote session, or a GPU driver issue (Chrome's own error message
  // usually says so directly, e.g. "GL_VENDOR = Disabled"). There's no
  // code-level fallback for a map library that fundamentally needs
  // WebGL to render, so we fail cleanly with an explanation instead of
  // an uncaught error and a blank page.
  console.error('Failed to initialize the map — WebGL appears to be unavailable:', err);
  document.getElementById('map').innerHTML =
    '<div class="webgl-fallback-msg" style="padding:60px 24px;text-align:center;font-family:\'DM Sans\',sans-serif;max-width:420px;margin:0 auto">' +
    'This browser/device can\'t render the map because WebGL is unavailable.<br><br>' +
    'Try enabling hardware acceleration in your browser\'s settings, updating your graphics driver, or opening this page in a different browser.' +
    '</div>';
  // #map's own innerHTML (including #map-loading-overlay) was just
  // replaced above, so there's nothing left to hide here — this is
  // just documenting why hideMapLoadingOverlay() isn't called in this
  // branch.
}
if (map) {
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  map.addControl(new maplibregl.ScaleControl(), 'bottom-right');
  map.on('load', () => { addCampusLayers(); boot(); });
}

// firebase-init.js is a module script (deferred by the browser) while
// this is a classic script, so don't assume which one finishes first —
// wait for the explicit ready signal (or window.fb already being set,
// if this happens to run after it).
function whenFbReady() {
  return new Promise(resolve => {
    if (window.fb) resolve();
    else window.addEventListener('fb-ready', () => resolve(), { once: true });
  });
}

// Loads map data from Firestore (via window.fb, set up in
// firebase-init.js), then runs everything that depends on it. Nothing
// that reads LOCATIONS/FLOOR_PLANS/GRAPH_NODES/GRAPH_EDGES runs before
// this resolves.
// Hides the full-screen map-loading overlay (see the markup in
// map.html) once boot() has actually finished — or, on failure,
// swaps its spinner for an inline error instead of leaving the user
// staring at a spinner that will never resolve.
function hideMapLoadingOverlay(errorMsg) {
  const overlay = document.getElementById('map-loading-overlay');
  if (!overlay) return;
  if (errorMsg) {
    overlay.querySelector('.map-loading-spinner')?.remove();
    const textEl = overlay.querySelector('.map-loading-text');
    if (textEl) textEl.textContent = errorMsg;
    return; // leave the overlay up so the error is actually seen
  }
  overlay.classList.add('map-loading-done');
}

async function boot() {
  await whenFbReady();
  try {
    const [data, about] = await Promise.all([window.fb.loadMapData(), window.fb.loadAboutContent()]);
    FLOOR_PLANS = data.FLOOR_PLANS;
    LOCATIONS   = data.LOCATIONS;
    GRAPH_NODES = data.GRAPH_NODES;
    GRAPH_EDGES = data.GRAPH_EDGES;
    if (about) ABOUT_CONTENT = normalizeAboutContent(about) || ABOUT_CONTENT;
    renderAboutView();
    if (!LOCATIONS.length) {
      console.warn('Firestore returned 0 locations. Has scripts/seed-firestore.js been run yet? (Deploying firestore.rules only sets permissions — it does not add data.)');
    }
    addMarkerLayers();
    if (view3D) add3DModels();
    buildList();
    applySharedRouteFromURL();
    applySharedBuildingFromURL();
    hideMapLoadingOverlay();
    if (view3DAutoDetected && !view3D && !localStorage.getItem(VIEW3D_NOTICE_KEY)) {
      localStorage.setItem(VIEW3D_NOTICE_KEY, '1');
      showToast('Your device started in the lighter top view to keep the map smooth. Tap the 3D button on the left bar to switch.', { title: 'Top View', duration: 8000 });
    }
  } catch (err) {
    console.error('Failed to load map data from Firestore:', err);
    hideMapLoadingOverlay('Failed to load the map. Please refresh the page.');
  }
}

// ============================================================
//  ADMIN: refresh live map data without a full page reload
//  Re-pulls LOCATIONS/FLOOR_PLANS/GRAPH_NODES/GRAPH_EDGES from
//  Firestore and pushes them onto the already-running map — this is
//  what the refresh-map rail button (admin-only) calls, so tweaking a
//  3D model's position/rotation/scale/altitude in the admin panel can
//  be checked in a few seconds instead of a full page reload each time.
// ============================================================
async function refreshMapData() {
  if (!map || !isAdminUser) return;
  const btn = document.getElementById('rail-refresh-map');
  if (btn) { btn.disabled = true; btn.classList.add('spinning'); }
  try {
    const data = await window.fb.loadMapData();
    FLOOR_PLANS = data.FLOOR_PLANS;
    LOCATIONS   = data.LOCATIONS;
    GRAPH_NODES = data.GRAPH_NODES;
    GRAPH_EDGES = data.GRAPH_EDGES;

    // Marker layer/source already exist — point them at fresh data
    // instead of re-adding (maplibre throws if you addSource/addLayer
    // with an id that's already in use).
    const locSrc = map.getSource('locations');
    if (locSrc) {
      locSrc.setData({
        type: 'FeatureCollection',
        features: LOCATIONS.map(loc => ({
          type: 'Feature', geometry: { type: 'Point', coordinates: loc.coords },
          properties: { id: loc.id, name: loc.name, color: CATEGORY[loc.category].color, has3d: !!loc.model3d }
        }))
      });
    } else {
      addMarkerLayers();
    }

    // 3D models are static, baked-matrix meshes in a shared Three.js
    // scene — there's no cheap way to "update" one in place, so tear
    // the whole custom layer down (onRemove() disposes the renderer
    // and every mesh) and rebuild it from the fresh LOCATIONS. This is
    // exactly the step that used to require a full page reload.
    if (map.getLayer('models-3d')) map.removeLayer('models-3d');
    if (view3D) add3DModels();

    buildList();
    renderAdminBuildings();
    renderAdminRoomBldOptions();
    renderAdminNodes();
    renderAdminEdges();
    renderAdminGraphOverlay();
    renderAdminEdgeOverlay();
  } catch (err) {
    console.error('Failed to refresh map data:', err);
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove('spinning'); }
  }
}
document.getElementById('rail-refresh-map').addEventListener('click', refreshMapData);

function addCampusLayers() {
  map.addSource('campus', { type:'geojson', data:{ type:'Feature', geometry:{ type:'Polygon', coordinates:[CAMPUS_POLYGON] } } });
  map.addLayer({ id:'campus-fill',    type:'fill', source:'campus', paint:{ 'fill-color':'#c9933a','fill-opacity':0.07 } });
  map.addLayer({ id:'campus-outline', type:'line', source:'campus', paint:{ 'line-color':'#c9933a','line-width':2.5,'line-dasharray':[3,2],'line-opacity':0.7 } });
}

function addMarkerLayers() {
  const features = LOCATIONS.map(loc => ({
    type:'Feature', geometry:{ type:'Point', coordinates:loc.coords },
    properties:{ id:loc.id, name:loc.name, color:CATEGORY[loc.category].color, has3d:!!loc.model3d }
  }));
  map.addSource('locations', { type:'geojson', data:{ type:'FeatureCollection', features } });
  map.addLayer({ id:'loc-glow', type:'circle', source:'locations', paint:{ 'circle-radius':18,'circle-color':['get','color'],'circle-opacity':0.15 } });
  map.addLayer({ id:'loc-dots', type:'circle', source:'locations', paint:{
    'circle-radius':['case',['get','has3d'],11,9], 'circle-color':['get','color'],
    'circle-stroke-width':['case',['get','has3d'],3,2.5],
    'circle-stroke-color':['case',['get','has3d'],'#7ec8e8',MARKER_STROKE[currentTheme]], 'circle-opacity':0.95
  }});
  map.addLayer({ id:'loc-labels', type:'symbol', source:'locations',
    layout:{ 'text-field':['get','name'],'text-size':11,'text-offset':[0,1.4],'text-anchor':'top','text-max-width':10,'text-font':['Open Sans Semibold','Arial Unicode MS Bold'] },
    paint:{ 'text-color':LABEL_COLORS[currentTheme].text,'text-halo-color':LABEL_COLORS[currentTheme].halo,'text-halo-width':1.5,'text-opacity':0.9 }
  });
  ['loc-dots','loc-glow'].forEach(layer => {
    map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
  });
  map.on('click','loc-dots', e => { const loc = LOCATIONS.find(l => l.id === e.features[0].properties.id); if (loc) smartOpenInfo(loc); });
  map.on('click','loc-glow',  e => { const loc = LOCATIONS.find(l => l.id === e.features[0].properties.id); if (loc) smartOpenInfo(loc); });
}

// ============================================================
//  3D MODELS
//  One shared Three.js scene/camera/renderer for ALL buildings — far
//  cheaper than a separate WebGLRenderer per building once there are
//  more than one or two models. Each building just gets its own
//  position/scale/rotation as a child of the same shared scene.
// ============================================================
function getGLTFLoader(THREE) {
  if (THREE.GLTFLoader) return new THREE.GLTFLoader();
  if (window.GLTFLoader) return new window.GLTFLoader();
  return null;
}
function add3DModels() {
  const THREE = window.THREE;
  if (!THREE) return;
  if (!window._gltfLoaderReady) {
    let attempts = 0;
    const poll = setInterval(() => {
      attempts++;
      if (window._gltfLoaderReady || attempts > 20) {
        clearInterval(poll);
        if (window._gltfLoaderReady) { const l = getGLTFLoader(THREE); if (l) add3DModelsLayer(THREE, l); }
      }
    }, 200);
    return;
  }
  const loader = getGLTFLoader(THREE);
  if (!loader) return;
  add3DModelsLayer(THREE, loader);
}
// Holds the live custom-layer object once added, so the theme toggle
// can reach into its lights and update them (see apply3DModelLighting)
// without tearing the layer down and reloading every .glb again.
let models3DLayer = null;

// ============================================================
//  FLOOR-LEVEL 3D MODELS
//  A building's shell (the model3d on the LOCATIONS entry itself)
//  stays the default view. Individual floors inside FLOOR_PLANS can
//  ALSO carry their own model3d + placement (same field set as a
//  building — model3d/modelCoords/modelAltitude/modelOffsetX-Z/
//  modelRotationX-Z/modelScale/modelFlipX-Z — any field a floor
//  doesn't set falls back to the parent building's, so an admin
//  usually only has to set the floor's model path and altitude, not
//  re-pick an anchor point for every floor).
//
//  building3DObjects[bldId] / floor3DObjects[bldId][floorIdx] hold
//  each model's loaded THREE.Object3D once its .glb lands.
//  desiredFloors records what SHOULD currently be
//  showing; applyDesiredFloorState() is the one place that turns that
//  into actual .visible flags, and it's re-run every time a new model
//  finishes loading (not just when the desired state changes) — so a
//  room click that lands before that floor's model has downloaded
//  still ends up showing the right thing once it arrives.
// ============================================================
let building3DObjects = {};   // bldId -> THREE.Object3D
let floor3DObjects = {};      // bldId -> { floorIdx -> THREE.Object3D }
// What SHOULD currently be showing, per building: bldId -> { upTo, only }.
// A listed building hides its shell and shows floors 0..upTo (or just
// floor `upTo` when `only`). Several buildings can be listed at once —
// a route between two rooms slices BOTH ends. Unlisted buildings show
// their plain shell.
let desiredFloors = {};
let routeFloorsActive = false; // true while the current state was set by a drawn route (see setRouteFloorLayers)
let routeSlicesWanted = false; // a route is drawn and owns the floor slicing (re-evaluated as models finish loading)
let routeEndpointSlices = [];  // [{ bldId, floorIdx }] for the route's from/to rooms

function applyDesiredFloorState() {
  Object.entries(building3DObjects).forEach(([bldId, obj]) => { obj.visible = !desiredFloors[bldId]; });
  Object.entries(floor3DObjects).forEach(([bldId, floors]) => {
    const want = desiredFloors[bldId];
    Object.entries(floors).forEach(([idx, obj]) => {
      const i = +idx;
      obj.visible = !!want && (want.only ? i === want.upTo : i <= want.upTo);
    });
  });
  if (map) map.triggerRepaint();
}
// Collapses every building back to its plain shell with no floor
// interiors visible — called whenever a building view is (re)opened,
// so opening a building always starts at the shell, exactly like
// before any room was picked.
function resetAllFloorLayers() {
  desiredFloors = {};
  routeFloorsActive = false;
  routeSlicesWanted = false;
  applyDesiredFloorState();
}
// Called when a room on floorIdx is opened: hides that building's
// shell and reveals every floor from the ground up through floorIdx,
// so picking a 2nd-floor room shows the 1st AND 2nd floor models
// stacked — demonstrating the flight of stairs someone would actually
// walk up to get there.
function setFloorLayerState(bldId, floorIdx) {
  desiredFloors = { [bldId]: { upTo: floorIdx, only: false } };
  routeFloorsActive = false;
  routeSlicesWanted = false;
  applyDesiredFloorState();
}
// Admin-only: isolates a single floor's model — hides the building
// shell AND every other floor, showing just floorIdx on its own. Used
// by the floor editor's "Preview This Floor" button so an admin tuning
// a newly uploaded floor model (scale/rotation/offset) can see exactly
// that floor without the ones below it in the way.
function previewFloorOnly(bldId, floorIdx) {
  desiredFloors = { [bldId]: { upTo: floorIdx, only: true } };
  routeFloorsActive = false;
  routeSlicesWanted = false;
  applyDesiredFloorState();
}
// A drawn route between rooms: slice the building at each end, up to the
// room's floor, same look as opening that room. entries = [{ bldId,
// floorIdx }]. A building whose floors have no models of their own is
// left as its shell (hiding it would leave a hole, nothing to show
// instead); two rooms in one building use the higher floor.
function setRouteFloorLayers(entries) {
  const next = {};
  entries.forEach(({ bldId, floorIdx }) => {
    const plan = FLOOR_PLANS[bldId];
    if (!plan || !(plan.floors || []).some(f => f.model3d)) return;
    next[bldId] = { upTo: Math.max(floorIdx, next[bldId] ? next[bldId].upTo : -1), only: false };
  });
  desiredFloors = next;
  routeFloorsActive = Object.keys(next).length > 0;
  applyDesiredFloorState();
}

// The buildings the route walks THROUGH (not just starts/ends in), sliced
// to the highest floor the route reaches inside each. A node's building is
// found by testing its position against each sliceable building's bounding
// box in the model layer's own coordinate frame (metres from the layer's
// reference point, the same frame the models are placed in), so it needs the
// models to be loaded — recomputeRouteSlices() is re-run as each one lands.
// Only raised nodes count: a ground-level node inside a building's box is
// usually the courtyard or walkway of an L-shaped footprint, and slicing
// for it would swap the building's shell for an empty ground slab. The floor
// picked for a node is the one whose model altitude is at or just below the
// node's altitude. Top view has no model layer, so this returns nothing.
function slicesAlongPath(path) {
  const layer = models3DLayer;
  if (!layer || !layer.refMerc || !window.THREE) return [];
  const THREE = window.THREE;
  const boxes = {};
  Object.entries(FLOOR_PLANS).forEach(([bldId, plan]) => {
    if (!(plan.floors || []).some(f => f.model3d)) return;
    const obj = building3DObjects[bldId] || Object.values(floor3DObjects[bldId] || {})[0];
    if (obj) boxes[bldId] = new THREE.Box3().setFromObject(obj);
  });
  const MARGIN = 1.5; // metres
  const found = [];
  path.forEach(id => {
    const node = GRAPH_NODES.find(n => n.id === id);
    if (!node || (node.altitude || 0) < 0.5) return;
    const m = maplibregl.MercatorCoordinate.fromLngLat({ lng: node.coords[0], lat: node.coords[1] }, 0);
    const x = (m.x - layer.refMerc.x) / layer.refScale;
    const y = (m.y - layer.refMerc.y) / layer.refScale;
    let best = null;
    Object.entries(boxes).forEach(([bldId, box]) => {
      if (x < box.min.x - MARGIN || x > box.max.x + MARGIN || y < box.min.y - MARGIN || y > box.max.y + MARGIN) return;
      const d = Math.hypot(x - (box.min.x + box.max.x) / 2, y - (box.min.y + box.max.y) / 2);
      if (!best || d < best.d) best = { bldId, d };
    });
    if (!best) return;
    let pick = null;
    FLOOR_PLANS[best.bldId].floors.forEach((f, i) => {
      const alt = f.modelAltitude != null ? f.modelAltitude : 0;
      if (f.model3d && alt <= node.altitude + 0.5 && (!pick || alt >= pick.alt)) pick = { i, alt };
    });
    if (pick) found.push({ bldId: best.bldId, floorIdx: pick.i });
  });
  return found;
}
function recomputeRouteSlices() {
  if (!currentRoutePath) return;
  setRouteFloorLayers([...routeEndpointSlices, ...slicesAlongPath(currentRoutePath)]);
}

function add3DModelsLayer(THREE, loader) {
  const buildingEntries = LOCATIONS.filter(loc => loc.model3d)
    .map(loc => ({ ...loc, kind:'building', bldId: loc.id }));
  const floorEntries = [];
  Object.entries(FLOOR_PLANS).forEach(([bldId, plan]) => {
    const bldLoc = LOCATIONS.find(l => l.id === bldId);
    (plan.floors || []).forEach((floor, floorIdx) => {
      if (!floor.model3d) return;
      floorEntries.push({
        model3d: floor.model3d,
        modelCoords: floor.modelCoords || (bldLoc && bldLoc.modelCoords) || (bldLoc && bldLoc.coords),
        modelAltitude: floor.modelAltitude != null ? floor.modelAltitude : 0,
        modelOffsetX: floor.modelOffsetX != null ? floor.modelOffsetX : (bldLoc ? bldLoc.modelOffsetX : 0),
        modelOffsetY: floor.modelOffsetY != null ? floor.modelOffsetY : (bldLoc ? bldLoc.modelOffsetY : 0),
        modelOffsetZ: floor.modelOffsetZ || 0,
        modelRotationX: floor.modelRotationX != null ? floor.modelRotationX : (bldLoc ? bldLoc.modelRotationX : 0),
        modelRotationY: floor.modelRotationY != null ? floor.modelRotationY : (bldLoc ? bldLoc.modelRotationY : 0),
        modelRotationZ: floor.modelRotationZ != null ? floor.modelRotationZ : (bldLoc ? (bldLoc.modelRotationZ != null ? bldLoc.modelRotationZ : bldLoc.modelRotation) : 0),
        modelScale: floor.modelScale != null ? floor.modelScale : (bldLoc ? bldLoc.modelScale : 1),
        modelFlipX: floor.modelFlipX != null ? floor.modelFlipX : !!(bldLoc && bldLoc.modelFlipX),
        modelFlipY: floor.modelFlipY != null ? floor.modelFlipY : !!(bldLoc && bldLoc.modelFlipY),
        modelFlipZ: floor.modelFlipZ != null ? floor.modelFlipZ : !!(bldLoc && bldLoc.modelFlipZ),
        kind: 'floor', bldId, floorIdx
      });
    });
  });
  const modelLocs = [...buildingEntries, ...floorEntries].filter(e => e.modelCoords);
  if (!modelLocs.length) return;
  const layerId = 'models-3d';
  if (map.getLayer(layerId)) return; // already added

  // ── Why a shared reference point ──
  // WebGL does its vertex math in float32. Mercator coordinates are tiny
  // fractions (0..1) that need ~9 significant digits to stay accurate at
  // building scale, but float32 only holds ~7 — so baking a building's
  // full Mercator position into numbers that get combined with the map's
  // own (also large, constantly-changing) projection matrix loses just
  // enough precision to show up as visible shimmer/jitter while panning,
  // zooming, or rotating. Every model here is instead placed as a small
  // metre-scale offset from ONE shared reference point; that reference's
  // own (large) Mercator placement gets folded into the camera's
  // projection matrix once per frame, in double precision, on the CPU —
  // so the only thing that ever reaches the GPU as float32 is small,
  // well-behaved numbers.
  const refLngLat = modelLocs[0].modelCoords;
  const refMerc = maplibregl.MercatorCoordinate.fromLngLat({ lng:refLngLat[0], lat:refLngLat[1] }, 0);
  const refScale = refMerc.meterInMercatorCoordinateUnits();

  const layerDef = { id:layerId, type:'custom', renderingMode:'3d',
    onAdd(map, gl) {
      try {
        this.camera = new THREE.Camera(); this.scene = new THREE.Scene();
        this.renderer = new THREE.WebGLRenderer({ canvas:map.getCanvas(), context:gl, antialias:true });
      } catch (err) {
        console.error('3D models disabled — WebGL renderer could not be created:', err);
        this.failed = true;
        return;
      }
      this.renderer.autoClear = false;
      // Lit per the current theme (dark = cool/dim "night" look, light =
      // warm/bright "daylight" look) instead of a fixed white — see
      // MODEL_LIGHTING above and apply3DModelLighting() for the toggle.
      const lighting = MODEL_LIGHTING[currentTheme] || MODEL_LIGHTING.dark;
      this.ambientLight = new THREE.AmbientLight(lighting.ambient, lighting.ambientI);
      this.scene.add(this.ambientLight);
      this.sunLight = new THREE.DirectionalLight(lighting.sun, lighting.sunI);
      this.sunLight.position.set(50,-70,100).normalize(); this.scene.add(this.sunLight);
      this.fillLight = new THREE.DirectionalLight(lighting.fill, lighting.fillI);
      this.fillLight.position.set(-50,70,30).normalize(); this.scene.add(this.fillLight);

      // Places the shared reference point in Mercator space. Recombined
      // with the map's own matrix fresh every frame in render() — this is
      // the one place the "large" numbers live.
      this.refPlacement = new THREE.Matrix4()
        .makeTranslation(refMerc.x, refMerc.y, refMerc.z)
        .scale(new THREE.Vector3(refScale, refScale, refScale));

      // Every building's model loads into this SAME shared scene, each
      // with its own small, reference-relative transform.
      modelLocs.forEach(loc => {
        const merc = maplibregl.MercatorCoordinate.fromLngLat({ lng:loc.modelCoords[0], lat:loc.modelCoords[1] }, loc.modelAltitude || 0);
        // Offset from the shared reference, in metres — stays small no
        // matter how deep the map is zoomed in. modelOffsetX/Y/Z are an
        // additional admin-editable metre-level nudge on top of the
        // lng/lat/altitude anchor, for fine alignment without having to
        // re-pick the anchor point.
        const offsetX = (merc.x - refMerc.x) / refScale + (loc.modelOffsetX || 0);
        const offsetY = (merc.y - refMerc.y) / refScale + (loc.modelOffsetY || 0);
        const offsetZ = (merc.z - refMerc.z) / refScale + (loc.modelOffsetZ || 0);

        loader.load(loc.model3d, gltf => {
          const model = gltf.scene;

          // A single global mirror can't fix winding for a whole model:
          // when a .glb is assembled from multiple objects (typical for
          // a Blender/asset-pipeline export), different sub-meshes can
          // carry their own baked-in transforms and end up with
          // inconsistent winding relative to each other. Mirroring the
          // root then "fixes" some faces and breaks others — which is
          // why some walls/roof panels render and others show as holes
          // straight through to the background, rather than a
          // uniformly hollow interior.
          // The robust fix is to stop depending on winding order at
          // all: render both sides of every triangle. THREE flips the
          // normal automatically for back-facing triangles on
          // MeshStandard/PhysicalMaterial, so lighting still looks
          // correct — this just removes culling as a source of holes.
          model.traverse(node => {
            if (!node.isMesh || !node.material) return;
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            mats.forEach(mat => {
              mat.side = THREE.DoubleSide;
              // A mesh with no material assigned in the source .glb falls
              // back to glTF's spec-mandated default material — untextured,
              // white, but ALSO fully metallic (metalness 1, roughness 1).
              // With no environment map for a metal surface to reflect,
              // that reads as almost black everywhere except a couple of
              // small specular glints from the two directional lights —
              // so the exact same "colorless" part looks solid dark from
              // one angle and blown-out bright from another as the admin
              // orbits the map. That's the "sometimes dark, sometimes
              // light" flicker: it's a lighting-angle artifact on
              // unassigned material, not the day/night tile theme (the
              // lights DO now follow currentTheme — see
              // apply3DModelLighting — this flicker just isn't that).
              // This exact signature (no texture + metalness 1 + roughness
              // 1) is only ever produced by that fallback; a modeler who
              // actually wants a brushed-metal look always tunes roughness
              // down from the default. Flattening just this case to a
              // plain, non-metallic matte grey makes "no color" render as
              // a consistent flat surface instead of a lighting lottery,
              // without touching any material an artist actually set.
              if (!mat.map && mat.metalness === 1 && mat.roughness === 1) {
                mat.metalness = 0;
                mat.roughness = 0.85;
              }
            });
          });

          const box = new THREE.Box3().setFromObject(model);
          const center = box.getCenter(new THREE.Vector3());

          // Independent X / Y / Z rotation (degrees, admin-editable).
          // modelRotationZ falls back to the older single-axis modelRotation
          // field so buildings saved before this change keep working.
          //
          // Y is the "turntable" axis: because upAxisFix (below) sends
          // +Z_gltf -> map-north and leaves +X_gltf -> map-east, a positive
          // Y rotation carries +X toward -Z, i.e. east toward south — which
          // reads as CLOCKWISE when looking straight down at the map
          // (negative Y = counterclockwise). X and Z are tilt/roll, not
          // spin, so cw/ccw doesn't apply to them the same way. See the
          // "Rotate Y° (turn)" admin field label (hover it for the cw/ccw note).
          const rotX = ((loc.modelRotationX || 0) * Math.PI) / 180;
          const rotY = ((loc.modelRotationY || 0) * Math.PI) / 180;
          const rotZDeg = loc.modelRotationZ != null ? loc.modelRotationZ : (loc.modelRotation || 0);
          const rotZ = (rotZDeg * Math.PI) / 180;
          const rotation = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'XYZ'));

          const s = loc.modelScale || 1;

          // A model that comes out mirrored (e.g. a left/right-reversed
          // building, or lettering that reads backwards) can't be fixed
          // by rotation alone — rotation only ever produces proper
          // (determinant +1) transforms, never a true mirror image.
          // These are admin-editable per-building booleans (modelFlipX/
          // Y/Z) that negate one of the model's OWN glTF-space axes
          // before the up-axis conversion below, so "flip" always means
          // "mirror the source model" regardless of whatever world
          // rotation is separately dialed in with modelRotationX/Y/Z.
          const flipX = loc.modelFlipX ? -1 : 1;
          const flipY = loc.modelFlipY ? -1 : 1;
          const flipZ = loc.modelFlipZ ? -1 : 1;
          const mirror = new THREE.Matrix4().makeScale(flipX, flipY, flipZ);

          // glTF is Y-up (height along Y, footprint in the X/Z plane), but
          // Mercator/maplibre's custom-layer world is Z-up (height along Z,
          // footprint in the X/Y plane — this is exactly the axis
          // modelAltitude/modelOffsetZ translate along). Previously this
          // only sign-flipped Y for Mercator's Y-down convention and
          // centered on box.min.z, which silently assumed Z-up geometry —
          // so raising/lowering altitude actually shoved the model
          // sideways along its own depth axis instead of up/down.
          // upAxisFix performs the real conversion: Y (glTF up) -> Z
          // (Mercator up), Z (glTF depth) -> -Y.
          const upAxisFix = new THREE.Matrix4().makeRotationX(Math.PI / 2);
          // Footprint centered in X/Z, based at the model's true lowest
          // point (Y), before the axis conversion above.
          const centerOffset = new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z);

          const localMat = new THREE.Matrix4()
            .makeTranslation(offsetX, offsetY, offsetZ)
            .multiply(new THREE.Matrix4().makeScale(s, s, s))
            .multiply(rotation)
            .multiply(upAxisFix)
            .multiply(mirror)
            .multiply(centerOffset);

    model.matrix.copy(localMat);
          model.matrixAutoUpdate = false; // static placement — never needs recomputing from position/rotation/scale
          // Starts hidden — applyDesiredFloorState() right below sets the
          // real visibility (shell visible / floors hidden by default, or
          // whatever a room click already asked for while this was still
          // downloading).
          model.visible = false;
          this.scene.add(model);
          if (loc.kind === 'floor') { (floor3DObjects[loc.bldId] = floor3DObjects[loc.bldId] || {})[loc.floorIdx] = model; }
          else { building3DObjects[loc.bldId] = model; }
          // A drawn route also slices the buildings it passes through, which
          // needs each model's bounds — so re-evaluate as every model lands.
          if (routeSlicesWanted) recomputeRouteSlices(); else applyDesiredFloorState();
          map.triggerRepaint();
        }, null, err => console.error(`3D model error (${loc.kind === 'floor' ? loc.bldId + ' floor ' + loc.floorIdx : loc.bldId}):`, err));
      });
    },
    render(gl, matrix) {
      if (this.failed) return;
      const mapMatrix = new THREE.Matrix4().fromArray(matrix);
      this.camera.projectionMatrix = mapMatrix.multiply(this.refPlacement);
      this.renderer.resetState(); this.renderer.render(this.scene, this.camera); map.triggerRepaint();
    },
    // Called by maplibre on map.removeLayer(layerId) — refreshMapData()
    // removes and rebuilds this layer from scratch every time an admin
    // hits the refresh button, so without this the old WebGLRenderer
    // (and every loaded model's geometry/textures) would just leak.
    onRemove() {
      if (this.renderer) this.renderer.dispose();
      if (this.scene) {
        this.scene.traverse(node => {
          if (node.geometry) node.geometry.dispose();
          if (node.material) {
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            mats.forEach(mat => mat.dispose && mat.dispose());
          }
        });
      }
      if (models3DLayer === this) models3DLayer = null;
      // Every loaded model belonged to this scene — drop the tracking
      // maps too, or refreshMapData() rebuilding the layer would leave
      // applyDesiredFloorState() toggling .visible on disposed objects.
      building3DObjects = {};
      floor3DObjects = {};
    }
  };
  layerDef.refMerc = refMerc;     // read by slicesAlongPath()
  layerDef.refScale = refScale;
  models3DLayer = layerDef;
  // Insert the models BELOW the route layers instead of on top. A plain
  // addLayer() puts the new layer last, i.e. drawn over everything — so
  // rebuilding this layer mid-route (3D toggled off/on, admin refresh)
  // buried the route line under the buildings. 'route-3d' (the tube) sits
  // under the flat route line, so it is the lower anchor when present.
  const routeAnchor = ['route-3d', ROUTE_LINE_LAYER_ID].find(id => map.getLayer(id));
  map.addLayer(layerDef, routeAnchor);
  // Apply whatever the admin toggle is currently set to — this layer
  // can be (re)built well after the toggle button already reads "Off"
  // (refreshMapData() and the rail 3D button both re-add it), so
  // without this it would silently pop back to visible each time.
  setModels3DVisible(models3DVisible);
}

// ============================================================
//  ADMIN: 3D model visibility toggle
//  Separate from the rail 3D button: that one switches the whole map
//  between 3D and top view (camera tilt + loading the models at all);
//  this one only hides/shows the already-loaded models while the camera
//  stays tilted, so graph nodes/edges and 3D-model gizmos underneath
//  can be seen while editing. A plain maplibre layout property, same
//  mechanism as the Nodes/Edges overlay toggles. In top view there is
//  no model layer, so it has no visible effect until 3D is switched on.
// ============================================================
let models3DVisible = true;
function setModels3DVisible(visible) {
  if (!map || !map.getLayer('models-3d')) return;
  map.setLayoutProperty('models-3d', 'visibility', visible ? 'visible' : 'none');
}
document.getElementById('admin-3d-toggle-btn').addEventListener('click', () => {
  models3DVisible = !models3DVisible;
  setModels3DVisible(models3DVisible);
  const btn = document.getElementById('admin-3d-toggle-btn');
  btn.classList.toggle('active', models3DVisible);
  btn.innerHTML = icon('building',13) + (models3DVisible ? ' 3D Models: On' : ' 3D Models: Off');
});

// Re-tints the 3D models' lights to match the current theme, without
// reloading any .glb — called from the rail-theme toggle alongside the
// basemap/label/marker theme flips. No-op if no model3d buildings are
// loaded (models3DLayer stays null in that case).
function apply3DModelLighting(theme) {
  if (!models3DLayer || !models3DLayer.ambientLight) return;
  const lighting = MODEL_LIGHTING[theme] || MODEL_LIGHTING.dark;
  models3DLayer.ambientLight.color.setHex(lighting.ambient);
  models3DLayer.ambientLight.intensity = lighting.ambientI;
  models3DLayer.sunLight.color.setHex(lighting.sun);
  models3DLayer.sunLight.intensity = lighting.sunI;
  models3DLayer.fillLight.color.setHex(lighting.fill);
  models3DLayer.fillLight.intensity = lighting.fillI;
  map.triggerRepaint();
}

// ============================================================
//  INFO PANEL
// ============================================================
let currentPhotoIndex = 0, currentPhotos = [], currentInfoLoc = null;

function smartOpenInfo(loc) {
  if (FLOOR_PLANS[loc.id]) { document.getElementById('info-panel').classList.remove('visible'); showBuildingView(loc); }
  else openInfo(loc);
}
function openInfo(loc) {
  activeLocationId = loc.id;
  currentInfoLoc = loc;
  recordVisit(loc.id); // showBuildingView() already does this for locations with a floor plan
  updateActiveListItem();
  const cat = CATEGORY[loc.category] || CATEGORY.admin;
  const badge = document.getElementById('info-cat-badge');
  badge.textContent = cat.label; badge.style.background = cat.color;
  document.getElementById('info-title').textContent = loc.name;
  document.getElementById('info-hours').textContent = loc.hours || '';
  document.getElementById('info-desc').textContent  = loc.desc;
  document.getElementById('info-3d-badge').style.display = (isAdminUser && loc.model3d) ? 'inline-flex' : 'none';
  // No floor-plan button here: openInfo() only ever runs for locations
  // without a floor plan — smartOpenInfo() already routes any location
  // that DOES have one straight into showBuildingView() instead, further
  // up. A "Floor Plan" button in this popup would be permanently
  // unreachable, so it isn't offered.
  currentPhotos = [...(loc.photos||[])]; currentPhotoIndex = 0; renderGallery(loc);
  document.getElementById('info-amenities').innerHTML = (loc.amenities||[]).map(a=>`<span class="amenity-chip">${escapeHtml(a)}</span>`).join('');
  document.getElementById('info-navigate').onclick = () => flyTo(loc);
  const dirBtn = document.getElementById('info-directions-btn');
  if (dirBtn) dirBtn.onclick = () => openDirectionsFor(loc);
  const shareBtn = document.getElementById('info-share-btn');
  if (shareBtn) shareBtn.onclick = () => shareLink({ bld: loc.id }, 'this location');
  const editBtn = document.getElementById('info-edit-btn');
  if (editBtn) {
    editBtn.classList.toggle('hidden', !isAdminUser);
    editBtn.onclick = () => jumpToAdminEditBuilding(loc.id);
  }
  document.getElementById('info-panel').classList.add('visible');
  document.body.classList.add('info-open');
}
function renderGallery(loc) {
  const wrap = document.getElementById('gallery-wrap'), thumbs = document.getElementById('gallery-thumbs'), ctr = document.getElementById('gallery-counter');
  const adminControls = document.getElementById('gallery-admin-controls'), deleteBtn = document.getElementById('gallery-delete-photo-btn');
  const repoBtn = document.getElementById('gallery-reposition-btn');
  if (adminControls) adminControls.classList.toggle('hidden', !isAdminUser);
  if (deleteBtn) deleteBtn.classList.toggle('hidden', !currentPhotos.length);
  if (repoBtn) repoBtn.classList.toggle('hidden', !currentPhotos.length);
  wrap.classList.remove('repositioning');
  if (!currentPhotos.length) {
    wrap.innerHTML = `<div class="gallery-placeholder"><div style="font-size:11px;opacity:.4">No photos available</div></div>`;
    thumbs.innerHTML = ''; ctr.textContent = ''; return;
  }
  const pos0 = (loc.photoPositions && loc.photoPositions[0]) || '50% 50%';
  wrap.innerHTML = `<img id="gal-main" src="${currentPhotos[0]}" alt="${escapeHtml(loc.name)}" style="object-position:${pos0}" /><button class="gal-nav gal-prev" id="gal-prev">‹</button><button class="gal-nav gal-next" id="gal-next">›</button>`;
  ctr.textContent = `1 / ${currentPhotos.length}`;
  document.getElementById('gal-prev').onclick = () => { currentPhotoIndex = (currentPhotoIndex-1+currentPhotos.length)%currentPhotos.length; updateGalPhoto(); };
  document.getElementById('gal-next').onclick = () => { currentPhotoIndex = (currentPhotoIndex+1)%currentPhotos.length; updateGalPhoto(); };
  thumbs.innerHTML = '';
  currentPhotos.forEach((src,i) => { const t = document.createElement('img'); t.src = src; t.className = 'gallery-thumb'+(i===0?' active':''); t.onclick = () => { currentPhotoIndex = i; updateGalPhoto(); }; thumbs.appendChild(t); });
}
function updateGalPhoto() {
  document.getElementById('gallery-wrap').classList.remove('repositioning');
  const img = document.getElementById('gal-main');
  if (img) {
    img.src = currentPhotos[currentPhotoIndex];
    img.style.objectPosition = (currentInfoLoc && currentInfoLoc.photoPositions && currentInfoLoc.photoPositions[currentPhotoIndex]) || '50% 50%';
  }
  document.getElementById('gallery-counter').textContent = `${currentPhotoIndex+1} / ${currentPhotos.length}`;
  document.querySelectorAll('.gallery-thumb').forEach((el,i) => el.classList.toggle('active', i===currentPhotoIndex));
}
async function addGalleryPhotoFor(loc, file) {
  const dataUrl = await compressImageFile(file);
  const approxBytes = Math.ceil(dataUrl.length * 0.75);
  if (approxBytes > MAX_PHOTO_BYTES) {
    await customAlert('That photo is still too large after compression — try a smaller or simpler image.', { title: 'Photo Too Large', danger: true });
    return;
  }
  // Firestore documents max out at 1 MiB, and photos live inside the location doc.
  const usedBytes = (loc.photos||[]).reduce((n, p) => n + Math.ceil(p.length * 0.75), 0);
  if (usedBytes + approxBytes > 900 * 1024) {
    await customAlert('This location\u2019s photos would exceed the storage limit for one record. Delete a photo or use a smaller one.', { title: 'Photo Limit Reached', danger: true });
    return;
  }
  loc.photos = [...(loc.photos||[]), dataUrl];
  await window.fb.saveLocation(loc);
  currentPhotos = [...loc.photos]; currentPhotoIndex = currentPhotos.length - 1;
  renderGallery(loc); updateGalPhoto();
}
async function deleteGalleryPhotoFor(loc) {
  if (!currentPhotos.length) return;
  if (!await customConfirm('Delete this picture?', { title: 'Delete Picture', iconName: 'trash' })) return;
  loc.photos = (loc.photos||[]).filter((_,i) => i !== currentPhotoIndex);
  await window.fb.saveLocation(loc);
  currentPhotos = [...loc.photos]; currentPhotoIndex = Math.max(0, Math.min(currentPhotoIndex, currentPhotos.length-1));
  renderGallery(loc); if (currentPhotos.length) updateGalPhoto();
}
document.getElementById('gallery-add-photo-btn').addEventListener('click', () => {
  if (!isAdminUser || !currentInfoLoc) return;
  document.getElementById('gallery-photo-file-input').click();
});
document.getElementById('gallery-photo-file-input').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !currentInfoLoc) return;
  try { await addGalleryPhotoFor(currentInfoLoc, file); }
  catch (err) { console.error('Photo upload failed:', err); await customAlert('We couldn’t upload that photo. ' + friendlyError(err), { title: 'Upload Failed', danger: true }); }
});
document.getElementById('gallery-delete-photo-btn').addEventListener('click', () => {
  if (!isAdminUser || !currentInfoLoc) return;
  deleteGalleryPhotoFor(currentInfoLoc);
});
function flyTo(loc) {
  map.flyTo({ center:loc.coords, zoom:loc.model3d?20:19.2, pitch:loc.model3d?65:60, bearing:DEFAULT_BEARING, duration:1400, essential:true, easing:CAMERA_EASE });
}

// ============================================================
//  SIDEBAR — location list
// ============================================================
let activeLocationId = null, activeCategory = 'all';
const catLabels = {
  academic:  `${icon('book',13)} Academic`,
  facility:  `${icon('grid',13)} Facilities`,
  religious: `${icon('church',13)} Religious`,
  admin:     `${icon('building',13)} Administration`,
  gate:      `${icon('gateDoor',13)} Gates`
};

// Ranks a candidate string against a lowercased query: 0 = starts with the
// query (initial-letter match, e.g. "sc" -> "Science Building"), 1 = some
// word inside it starts with the query (e.g. "bui" -> "Science Building"),
// 2 = the query appears anywhere else in the string, -1 = no match at all.
function matchRank(text, q) {
  if (!q) return 2;
  const t = (text||'').toLowerCase();
  if (t.startsWith(q)) return 0;
  if (t.split(/\s+/).some(w => w.startsWith(q))) return 1;
  if (t.includes(q)) return 2;
  return -1;
}

// Filters the left panel list by category only. The search bar has its
// own popup (search-results) for text matches, so this deliberately does
// NOT take a search term — typing in the search bar must not also filter
// this list, only the category tabs do.
// Moves the highlight without rebuilding the whole list (keeps scroll position).
function updateActiveListItem() {
  document.querySelectorAll('#location-list .loc-item').forEach(el => el.classList.toggle('active', el.dataset.id === activeLocationId));
}
function buildList() {
  const list = document.getElementById('location-list');
  list.innerHTML = '';
  const groups = { academic:[], facility:[], religious:[], admin:[], gate:[] };
  LOCATIONS.forEach(loc => {
    const matchesCat = activeCategory === 'all' || activeCategory === loc.category;
    if (matchesCat && groups[loc.category]) groups[loc.category].push(loc);
  });
  let hasAny = false;
  Object.entries(groups).forEach(([cat,locs]) => {
    if (!locs.length) return; hasAny = true;
    const label = document.createElement('div'); label.className = 'section-label'; label.innerHTML = catLabels[cat]; list.appendChild(label);
    locs.forEach(loc => {
      const ci = CATEGORY[cat], hasFloor = !!FLOOR_PLANS[loc.id];
      const item = document.createElement('div');
      item.className = 'loc-item'+(loc.id===activeLocationId?' active':'')+(loc.model3d?' has-model':'')+(hasFloor?' has-floor':'');
      item.dataset.id = loc.id;
      item.innerHTML = `
        <div class="loc-info">
          <div class="loc-name">${escapeHtml(loc.name)}</div>
          <div class="loc-sub" style="color:${ci.color}">${ci.label}</div>
          <div class="loc-badge-row">
            ${isAdminUser && loc.model3d?'<span class="loc-badge badge-3d">3D</span>':''}
            ${isAdminUser && hasFloor?'<span class="loc-badge badge-fp">Floor Plan</span>':''}
          </div>
        </div>
        ${isAdminUser?`<button type="button" class="admin-edit-shortcut" data-edit-loc="${loc.id}" title="Edit in Admin">${icon('edit',13)}</button>`:''}
        <div class="loc-arrow" style="color:${ci.color}">›</div>`;
      item.addEventListener('click', (e) => { if (e.target.closest('.admin-edit-shortcut')) return; smartOpenInfo(loc); flyTo(loc); showLocationPin(loc); });
      const editBtn = item.querySelector('.admin-edit-shortcut');
      if (editBtn) editBtn.addEventListener('click', (e) => { e.stopPropagation(); jumpToAdminEditBuilding(loc.id); });
      list.appendChild(item);
    });
  });
  if (!hasAny) list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-faint);font-size:13px">No results found</div>';
}
// Initial render happens inside boot(), once Firestore data has loaded.

// ============================================================
//  ADMIN QUICK-EDIT SHORTCUTS
//  Jump straight from a building/room encountered anywhere in the
//  normal browsing UI into its admin edit form, instead of making an
//  admin hunt for it again inside the Admin panel.
// ============================================================
function jumpToAdminEditBuilding(locId) {
  if (!isAdminUser) return;
  document.getElementById('main-panel').classList.remove('closed');
  showView('view-admin');
  editingBuildingId = locId;
  renderAdminBuildings();
  requestAnimationFrame(() => {
    const el = document.getElementById('admin-buildings-list');
    if (el) { expandAncestorAccordion(el); el.scrollIntoView({ behavior:'smooth', block:'start' }); }
  });
}
function jumpToAdminEditRoom(bldId, floorIdx, roomIdx) {
  if (!isAdminUser) return;
  document.getElementById('main-panel').classList.remove('closed');
  showView('view-admin');
  const bldSel = document.getElementById('admin-room-bld-select');
  bldSel.value = bldId;
  renderAdminFloorOptions();
  const floorSel = document.getElementById('admin-room-floor-select');
  floorSel.value = String(floorIdx);
  editingRoomIdx = roomIdx;
  renderAdminRooms();
  requestAnimationFrame(() => {
    const el = document.getElementById('admin-rooms-list');
    if (el) { expandAncestorAccordion(el); el.scrollIntoView({ behavior:'smooth', block:'start' }); }
  });
}

// ============================================================
//  ADMIN PANEL ACCORDION — Buildings / Rooms / Graph Nodes / Graph
//  Edges / 3D Models / Backup / Activity Log each collapse behind a
//  header so the whole category list isn't dumped on screen at once.
//  One delegated listener (sections are static markup, never
//  re-rendered as a whole) toggles aria-expanded + the CSS-grid body
//  height; expandAncestorAccordion() is reused by every "jump from
//  elsewhere into this admin field" shortcut below so a collapsed
//  section auto-opens before scrollIntoView runs on it.
// ============================================================
document.getElementById('admin-editor').addEventListener('click', (e) => {
  const toggle = e.target.closest('.admin-acc-toggle');
  if (!toggle) return;
  const body = document.getElementById(toggle.getAttribute('aria-controls'));
  if (!body) return;
  const expanded = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!expanded));
  body.classList.toggle('expanded', !expanded);
});
function expandAncestorAccordion(el) {
  const body = el && el.closest ? el.closest('.admin-acc-body') : null;
  if (!body) return;
  body.classList.add('expanded');
  const toggle = document.querySelector(`.admin-acc-toggle[aria-controls="${body.id}"]`);
  if (toggle) toggle.setAttribute('aria-expanded', 'true');
}

document.querySelectorAll('.cat-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    activeCategory = tab.dataset.cat;
    document.querySelectorAll('.cat-tab').forEach(t => t.classList.toggle('active', t===tab));
    buildList();
  });
});

// ============================================================
//  DEEP SEARCH
// ============================================================
function getAllRoomEntries() {
  const entries = [];
  Object.entries(FLOOR_PLANS).forEach(([bldId,plan]) => {
    plan.floors.forEach((floor, floorIdx) => floor.rooms.forEach((room, roomIdx) => {
      if (room.accessible === false) return;
      entries.push({
        label:room.label, desc:room.desc||'',
        buildingId:bldId, buildingName:plan.name, floor:floor.label, floorIdx, roomIdx,
        amenities:room.amenities||[], personnel:room.personnel||[]
      });
    }));
  });
  return entries;
}
function getGlobalSearchableItems() {
  return [
    ...LOCATIONS.map(loc => ({ label:loc.name, desc:loc.desc||'', id:loc.id, type:'location', loc, category:loc.category, amenities:loc.amenities||[] })),
    ...getAllRoomEntries().map(r => ({ ...r, type:'room' }))
  ];
}

const searchInput = document.getElementById('search-input'), searchResults = document.getElementById('search-results');
const searchClearBtn = document.getElementById('search-clear-btn');
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  searchClearBtn.classList.toggle('hidden', !searchInput.value.length);
  if (q.length < 2) { searchResults.style.display = 'none'; return; }
  const matches = getGlobalSearchableItems()
    .map(item => {
      const labelRank = matchRank(item.label, q);
      if (labelRank >= 0) return { item, rank: labelRank };
      const descHit = item.desc && item.desc.toLowerCase().includes(q);
      const amenHit = item.amenities && item.amenities.some(a => a.toLowerCase().includes(q));
      if (descHit || amenHit) return { item, rank: 3 }; // still shown, but ranked below any name match
      return null;
    })
    .filter(Boolean)
    .sort((a,b) => a.rank - b.rank)
    .slice(0, 8)
    .map(m => m.item);
  if (!matches.length) { searchResults.style.display = 'none'; return; }
  searchResults.innerHTML = matches.map(m => {
    const displayName = m.type==='room'
      ? `<span class="sr-item-name">${escapeHtml(m.label)}</span><div class="sr-item-cat" style="color:var(--glass-text-faint);font-size:10px">${escapeHtml(m.buildingName)} · ${escapeHtml(m.floor)}</div>`
      : `<span class="sr-item-name">${escapeHtml(m.label)}</span><div class="sr-item-cat" style="color:${CATEGORY[m.category].color}">${CATEGORY[m.category].label}</div>`;
    const dirBtn = m.type==='room'
      ? `<button type="button" class="sr-dir-btn" title="Directions to ${escapeHtml(m.label)}" aria-label="Directions to ${escapeHtml(m.label)}">${icon('map',14)}</button>`
      : '';
    return `<div class="sr-item" data-id="${m.type==='location'?m.id:''}" data-bldid="${m.buildingId||''}" data-floor-idx="${m.floorIdx!=null?m.floorIdx:''}" data-room-idx="${m.roomIdx!=null?m.roomIdx:''}"><div>${displayName}</div>${dirBtn}</div>`;
  }).join('');
  searchResults.style.display = 'block';
  const clearSearch = () => {
    searchResults.style.display = 'none';
    searchInput.value = '';
    searchClearBtn.classList.add('hidden');
  };
  searchResults.querySelectorAll('.sr-item').forEach(el => {
    const dirBtnEl = el.querySelector('.sr-dir-btn');
    if (dirBtnEl) dirBtnEl.addEventListener('click', e => {
      e.stopPropagation();
      clearSearch();
      document.getElementById('main-panel').classList.remove('closed');
      openDirectionsToRoom(el.dataset.bldid, +el.dataset.floorIdx, +el.dataset.roomIdx);
    });
    el.addEventListener('click', () => {
      const bldId = el.dataset.bldid;
      if (bldId) {
        const bldLoc = LOCATIONS.find(l => l.id===bldId);
        if (bldLoc) {
          showBuildingView(bldLoc);
          const plan = FLOOR_PLANS[bldId];
          const floorIdx = +el.dataset.floorIdx, roomIdx = +el.dataset.roomIdx;
          const floor = plan && plan.floors[floorIdx];
          const room = floor && floor.rooms[roomIdx];
          if (room) openRoomDetail(room, floor.label, bldId, floorIdx, roomIdx);
        }
      } else {
        const loc = LOCATIONS.find(l => l.id===el.dataset.id);
        if (loc) { smartOpenInfo(loc); flyTo(loc); }
      }
      clearSearch();
    });
  });
});
document.addEventListener('click', e => { if (!e.target.closest('.panel-search-wrap')) searchResults.style.display = 'none'; });
searchClearBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchClearBtn.classList.add('hidden');
  searchResults.style.display = 'none';
  buildList();
  searchInput.focus();
});

// ============================================================
//  WALKING ROUTES — Dijkstra
// ============================================================
// GRAPH_NODES / GRAPH_EDGES are declared above with the rest of the
// Firestore-backed data and populated by boot().

// Great-circle distance between two [lng,lat] points, in meters. Used to
// auto-suggest an edge's weight (see buildEdgeForm) so admins don't have
// to eyeball a meter figure by hand for every path segment — walking
// distance over these short campus spans is close enough to straight-
// line distance that this is a fine starting point, and it's still just
// a suggestion: the weight field stays editable either way.
function haversineMeters([lng1, lat1], [lng2, lat2]) {
  const R = 6371000;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// Dijkstra's algorithm — finds the minimum-weight walking path between two
// nodes in GRAPH_NODES/GRAPH_EDGES. Edge weights are walking distances in
// meters, all non-negative, which is what Dijkstra requires to be correct.
function dijkstra(edges, startId, endId) {
  // Adjacency list + binary min-heap: O((V+E) log V) instead of rescanning
  // every node and every edge on each step.
  const adj = new Map();
  for (const [a, b, w] of edges) {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a).push([b, w]);
  }
  const dist = new Map([[startId, 0]]), prev = new Map();
  const heap = [[0, startId]];
  const push = item => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist.get(u)) continue; // stale heap entry
    if (u === endId) break;
    for (const [v, w] of adj.get(u) || []) {
      const alt = d + w;
      if (alt < (dist.has(v) ? dist.get(v) : Infinity)) { dist.set(v, alt); prev.set(v, u); push([alt, v]); }
    }
  }
  // Walk prev[] back from the destination.
  const path = []; let cur = endId;
  while (cur !== undefined) { path.unshift(cur); cur = prev.get(cur); }
  return path[0] === startId ? path : null;
}
// Nodes flagged pathOnly are pure walkway waypoints (intersections, mid-
// path junctions) rather than destinations — dijkstra() still routes
// through them freely via GRAPH_EDGES, but they're left out of the
// From/To pickers below so the list only shows places someone would
// actually want to walk *to*.
function selectableGraphNodes() {
  return GRAPH_NODES.filter(n => !n.pathOnly);
}
// A building/facility entrance node declares which LOCATIONS / FLOOR_PLANS
// id it is the entrance of via node.locationId (set in the node form, or
// in bulk with "Link Nodes to Buildings"). This is the single link between
// the walkway graph and the building data: the From/To room pickers, the
// room "Get Directions" button and the facility popup all resolve through it.
function nodeForLocation(locId) {
  return selectableGraphNodes().find(n => n.locationId === locId) || null;
}
function locationIdForNode(nodeId) {
  const node = GRAPH_NODES.find(n => n.id === nodeId);
  return node && node.locationId ? node.locationId : null;
}
function populateDirectionSelects() {
  const fromSel = document.getElementById('dir-from-select'), toSel = document.getElementById('dir-to-select');
  if (!fromSel||!toSel) return;
  const opts = selectableGraphNodes().map(n=>`<option value="${n.id}">${escapeHtml(n.label)}${n.level&&n.level!=='Ground'?` (${escapeHtml(n.level)})`:''}</option>`).join('');
  fromSel.innerHTML = opts; toSel.innerHTML = opts;
  if (currentBldLoc) {
    const node = nodeForLocation(currentBldLoc.id);
    if (node) toSel.value = node.id;
  }
  fromSel.value = 'macarthur';
  // Every fresh open of the Directions view starts unlocked, with both
  // room sub-pickers re-synced to whatever building each side landed
  // on — room-path-btn below re-locks/re-selects the To side right
  // after calling this, for the "directions to this exact room" case.
  setToLocked(false);
  refreshRoomSubPicker('from');
  refreshRoomSubPicker('to');
}
// Flattens a building's FLOOR_PLANS into {value:"floorIdx_roomIdx", label}
// options for the From/To room sub-pickers. Rooms never appear in the
// main dir-from-select/dir-to-select lists (those only ever list
// GRAPH_NODES, i.e. buildings/facilities) — this is a separate,
// optional refinement layered on top of a building choice, not a
// replacement for it. Rooms whose admin form hasn't set an Indoor
// Entry Node yet are labeled "building-level only" so it's clear up
// front that picking them won't produce a real indoor route (see
// roomEntryNodeId() below) — just the old building-to-building one
// with a name attached.
function roomOptionsFor(nodeId) {
  const plan = FLOOR_PLANS[locationIdForNode(nodeId)];
  if (!plan) return [];
  const opts = [];
  plan.floors.forEach((floor, fi) => {
    (floor.rooms || []).forEach((room, ri) => {
      if (room.accessible === false) return; // restricted rooms aren't destinations (same rule as search); ri still counts them so indexes stay valid
      const routed = roomRouteStatus(room) === 'ok';
      opts.push({ value: `${fi}_${ri}`, label: escapeHtml(`${room.label} (${floor.label})${routed ? '' : ' · building-level only'}`) });
    });
  });
  return opts;
}
// 'ok'          - the room has an Indoor Entry Node that exists and has
//                 edges both in and out, so an indoor route can reach it
// 'unconnected' - the node exists but isn't wired into the path network
// 'no-node'     - no Indoor Entry Node set (or it was deleted)
function roomRouteStatus(room) {
  if (!room.entryNodeId || !GRAPH_NODES.some(n => n.id === room.entryNodeId)) return 'no-node';
  const hasOut = GRAPH_EDGES.some(e => e[0] === room.entryNodeId);
  const hasIn  = GRAPH_EDGES.some(e => e[1] === room.entryNodeId);
  return hasOut && hasIn ? 'ok' : 'unconnected';
}
// Resolves a From/To sub-picker value ("floorIdx_roomIdx") on a given
// building node to { room, floor, plan }, or null.
function roomAt(nodeId, val) {
  if (!val) return null;
  const [fi, ri] = val.split('_').map(Number);
  const plan = FLOOR_PLANS[locationIdForNode(nodeId)];
  const floor = plan && plan.floors[fi];
  const room = floor && floor.rooms[ri];
  return room ? { room, floor, plan } : null;
}
// Resolves a From/To room sub-picker's value ("floorIdx_roomIdx") to
// the GRAPH_NODES id that room is physically wired to for indoor
// routing (set via that room's admin form — "Indoor Entry Node", see
// buildRoomForm). Returns null when no room is selected, the room has
// none set, or the referenced node no longer exists (e.g. an admin
// deleted it) — callers treat null as "fall back to the building's
// own node", the old building-to-building behavior this app always
// had, so an unconfigured room degrades gracefully rather than
// producing a broken route.
function roomEntryNodeId(nodeId, val) {
  const hit = roomAt(nodeId, val);
  if (!hit || !hit.room.entryNodeId) return null;
  return GRAPH_NODES.some(n => n.id === hit.room.entryNodeId) ? hit.room.entryNodeId : null;
}
// Shows/hides and (re)populates the optional room sub-picker next to
// the From/To building select for `side` ('from'|'to') — only appears
// once that side's selected building actually has rooms. Preserves the
// current room selection across a refresh if it's still valid for
// whatever building is now selected, otherwise falls back to "Anywhere
// in the building" rather than silently keeping a stale value.
function refreshRoomSubPicker(side) {
  const bldSel = document.getElementById(`dir-${side}-select`);
  const wrap = document.getElementById(`dir-${side}-room-wrap`);
  const roomSel = document.getElementById(`dir-${side}-room-select`);
  if (!bldSel || !wrap || !roomSel) return;
  const opts = roomOptionsFor(bldSel.value);
  if (!opts.length) { wrap.style.display = 'none'; roomSel.innerHTML = ''; return; }
  const prevVal = roomSel.value;
  roomSel.innerHTML = '<option value="">Anywhere in the building</option>' +
    opts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
  roomSel.value = opts.some(o => o.value === prevVal) ? prevVal : '';
  if (typeof updateRoomClearButtons === 'function') updateRoomClearButtons();
  wrap.style.display = '';
}
// "× Clear" next to each room picker: resets that side to "Anywhere in the
// building" so directions go to/from the building entrance only. Clearing a
// locked To room (opened via a room's Get Directions) also unlocks the To side.
function updateRoomClearButtons() {
  ['from', 'to'].forEach(side => {
    const sel = document.getElementById(`dir-${side}-room-select`);
    const btn = document.getElementById(`dir-${side}-room-clear`);
    if (btn && sel) btn.classList.toggle('hidden', !sel.value);
  });
}
['from', 'to'].forEach(side => {
  const sel = document.getElementById(`dir-${side}-room-select`);
  const btn = document.getElementById(`dir-${side}-room-clear`);
  if (!sel || !btn) return;
  sel.addEventListener('change', updateRoomClearButtons);
  btn.addEventListener('click', () => {
    sel.value = '';
    if (side === 'to') setToLocked(false);
    updateRoomClearButtons();
    if (currentRouteFrom && currentRouteTo) {
      calculateAndDrawRoute(document.getElementById('dir-from-select').value, document.getElementById('dir-to-select').value);
    }
  });
});
document.getElementById('dir-from-select').addEventListener('change', () => refreshRoomSubPicker('from'));
document.getElementById('dir-to-select').addEventListener('change', () => refreshRoomSubPicker('to'));
// Locking the To side is what makes a room's own "Get Directions"
// button (room-path-btn) actually mean "take me to THIS room" instead
// of just whatever building it's in — the From side stays fully open
// so someone can still say they're coming from a specific room in a
// *different* building via dir-from-room-select. Swap is disabled
// alongside it: flipping From/To would otherwise let someone drag that
// exact-room lock over onto the From side (or silently drop it), which
// defeats the point of "directions to THIS room" being a fixed target.
function setToLocked(locked) {
  const toSel = document.getElementById('dir-to-select');
  const toRoomSel = document.getElementById('dir-to-room-select');
  const swapBtn = document.getElementById('dir-swap-btn');
  if (toSel) toSel.disabled = locked;
  if (toRoomSel) toRoomSel.disabled = locked;
  if (swapBtn) swapBtn.disabled = locked;
}

// ---- Route line rendering (source + thick line + directional arrows) ----
const ROUTE_SOURCE_ID = 'route-line';
const ROUTE_LINE_LAYER_ID = 'route-line';
const ROUTE_ARROW_LAYER_ID = 'route-line-arrows';
const ROUTE_STAIRS_SOURCE_ID = 'route-stairs';
const ROUTE_STAIRS_LAYER_ID = 'route-stairs';

// Pin at the end of the route naming the destination (room + floor +
// building when routed to a room). A DOM marker rather than a map layer so
// it can carry a readable label without font/glyph setup.
let routeDestMarker = null;
let routeStartMarker = null; // same name box, at the route's starting point
let locationPinMarker = null;
// Meters above ground -> screen pixels at the current camera, so a pin can
// float above the 3D models. Vertical extent scales with cos(pitch).
function pinLiftPx(meters) {
  if (!meters || !view3D) return 0; // nothing floats above ground in top view
  const lngLat = map.getCenter();
  const pxPerMeter = 512 * Math.pow(2, map.getZoom()) *
    maplibregl.MercatorCoordinate.fromLngLat(lngLat, 0).meterInMercatorCoordinateUnits();
  return meters * pxPerMeter * Math.cos(map.getPitch() * Math.PI / 180);
}
function createLabelPin(lngLat, label, sublabel, heightMeters, variantClass = '') {
  const el = document.createElement('div');
  el.className = 'route-dest-pin' + (variantClass ? ' ' + variantClass : '');
  el.innerHTML = `<div class="route-dest-pin-label">${escapeHtml(label)}${sublabel ? sublabel.split(' · ').map(part => `<span>${escapeHtml(part)}</span>`).join('') : ''}</div><div class="route-dest-pin-tip"></div>`;
  const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(lngLat).addTo(map);
  const applyLift = () => marker.setOffset([0, -pinLiftPx(heightMeters)]);
  applyLift();
  map.on('move', applyLift);
  const remove = marker.remove.bind(marker);
  marker.remove = () => { map.off('move', applyLift); return remove(); };
  return marker;
}
// How far above the ground a node's name box floats: the node's own
// altitude, so the pin tip lands where the person actually is (a 4th-floor
// room's pin sits at 4th-floor height). labelHeight stays an admin override
// for raising the box further, e.g. above a tall 3D model; the larger of
// the two wins.
function nodeHeight(node) { return node ? Math.max(node.altitude || 0, node.labelHeight || 0) : 0; }
function clearRouteDestinationPin() {
  if (routeDestMarker) { routeDestMarker.remove(); routeDestMarker = null; }
}
function drawRouteDestinationPin(lngLat, label, sublabel, heightMeters) {
  clearRouteDestinationPin();
  routeDestMarker = createLabelPin(lngLat, label, sublabel, heightMeters);
}
function clearRouteStartPin() {
  if (routeStartMarker) { routeStartMarker.remove(); routeStartMarker = null; }
}
function drawRouteStartPin(lngLat, label, sublabel, heightMeters) {
  clearRouteStartPin();
  routeStartMarker = createLabelPin(lngLat, label, sublabel, heightMeters, 'route-start-pin');
}
// Name box shown on the map when a location is picked from the sidebar list.
function clearLocationPin() {
  if (locationPinMarker) { locationPinMarker.remove(); locationPinMarker = null; }
}
function showLocationPin(loc) {
  clearLocationPin();
  const node = nodeForLocation(loc.id);
  locationPinMarker = createLabelPin(node ? node.coords : loc.coords, loc.name, '', nodeHeight(node));
}

function clearRoute() {
  clearTimeout(routeZoomTimer);
  if (map.getLayer(ROUTE_ARROW_LAYER_ID)) map.removeLayer(ROUTE_ARROW_LAYER_ID);
  if (map.getLayer(ROUTE_LINE_LAYER_ID)) map.removeLayer(ROUTE_LINE_LAYER_ID);
  if (map.getSource(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
  if (map.getLayer(ROUTE_STAIRS_LAYER_ID)) map.removeLayer(ROUTE_STAIRS_LAYER_ID);
  if (map.getSource(ROUTE_STAIRS_SOURCE_ID)) map.removeSource(ROUTE_STAIRS_SOURCE_ID);
  clear3DRouteTube();
  clearRouteDestinationPin();
  clearRouteStartPin();
  clearDirError();
  currentRoutePath = null;
  routeSlicesWanted = false;
  routeEndpointSlices = [];
  if (routeFloorsActive) resetAllFloorLayers(); // buildings go back to their shells
  const distEl = document.getElementById('dir-distance');
  if (distEl) distEl.textContent = '— meters';
  const cancelBtn = document.getElementById('dir-cancel-btn');
  if (cancelBtn) cancelBtn.classList.add('hidden');
  const shareBtn = document.getElementById('dir-share-btn');
  if (shareBtn) shareBtn.classList.add('hidden');
  currentRouteFrom = null; currentRouteTo = null;
}
// Labels every point along a route where altitude changes between
// consecutive nodes (a stairway/ramp edge) with a small "Stairs ↑/↓"
// marker. The 3D tube (draw3DRouteTube()) already rises to show this,
// and gets a matching ring marker there, but that's only visible once
// the camera is pitched — this flat, always-billboarded text layer
// makes the transition itself obvious from directly overhead too.
function drawRouteStairMarkers(path) {
  const nodes = path.map(id => GRAPH_NODES.find(n => n.id === id)).filter(Boolean);
  const features = [];
  for (let i = 1; i < nodes.length; i++) {
    const rise = (nodes[i].altitude || 0) - (nodes[i - 1].altitude || 0);
    if (Math.abs(rise) < 0.5) continue; // ignore rounding noise / near-flat edges
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: nodes[i].coords },
      properties: { label: rise > 0 ? '▲ Stairs Up' : '▼ Stairs Down' }
    });
  }
  if (!features.length) return;
  map.addSource(ROUTE_STAIRS_SOURCE_ID, { type: 'geojson', data: { type: 'FeatureCollection', features } });
  map.addLayer({
    id: ROUTE_STAIRS_LAYER_ID, type: 'symbol', source: ROUTE_STAIRS_SOURCE_ID,
    layout: {
      'text-field': ['get', 'label'], 'text-size': 12,
      'text-font': ['Open Sans Semibold', 'Arial Unicode MS Bold'],
      'text-offset': [0, -1.7], 'text-anchor': 'bottom', 'text-allow-overlap': true
    },
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#e8544a', 'text-halo-width': 1.6 }
  });
}

// ============================================================
//  3D WALKING ROUTE (altitude / stairs)
//  drawRoute() above draws the flat, always-on-top 2D line used for
//  overview + direction arrows. This adds a second, genuinely 3D tube
//  through the same GRAPH_NODES path using each node's altitude, so a
//  route that climbs a flight of stairs visibly rises instead of
//  looking identical to a flat ground-floor walk once the camera is
//  pitched. Reuses the same metre-scale-offset-from-one-reference-
//  point technique as the building 3D models (see add3DModelsLayer
//  for why that matters) so it doesn't pick up float32 jitter either.
//  Silently does nothing if THREE/WebGL isn't available — the flat 2D
//  line still covers wayfinding either way.
// ============================================================
let route3DLayer = null;
function ensureRoute3DLayer() {
  const THREE = window.THREE;
  if (!THREE || !map) return null;
  if (route3DLayer) return route3DLayer;
  const layerId = 'route-3d';
  if (map.getLayer(layerId)) return route3DLayer;
  const layerDef = {
    id: layerId, type: 'custom', renderingMode: '3d',
    onAdd(mapInst, gl) {
      try {
        this.camera = new THREE.Camera();
        this.scene = new THREE.Scene();
        this.renderer = new THREE.WebGLRenderer({ canvas: mapInst.getCanvas(), context: gl, antialias: true });
      } catch (err) {
        console.error('3D route disabled — WebGL renderer could not be created:', err);
        this.failed = true;
        return;
      }
      this.renderer.autoClear = false;
      this.mesh = null;
      this.refMerc = null;
      this.refScale = null;
    },
    render(gl, matrix) {
      if (this.failed || !this.refMerc) return; // nothing placed yet
      const refPlacement = new THREE.Matrix4()
        .makeTranslation(this.refMerc.x, this.refMerc.y, this.refMerc.z)
        .scale(new THREE.Vector3(this.refScale, this.refScale, this.refScale));
      this.camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix).multiply(refPlacement);
      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);
      // The tube/rings above are still meant to be properly occluded by
      // the building models (drawn just before this layer) — that's
      // real, wanted depth. But without clearing the depth buffer here,
      // that same leftover depth keeps being tested against every layer
      // painted AFTER this one, including the flat 2D route line/arrow
      // layers — so a route drawn near or through a building was
      // silently getting clipped by it too. This resets the slate right
      // after this layer's own 3D content is placed, so nothing later
      // in the stack inherits an occlusion test it was never meant to be
      // part of.
      gl.clear(gl.DEPTH_BUFFER_BIT);
      map.triggerRepaint();
    },
    onRemove() {
      if (this.renderer) this.renderer.dispose();
      if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
      if (route3DLayer === this) route3DLayer = null;
    }
  };
  route3DLayer = layerDef;
  map.addLayer(layerDef);
  return route3DLayer;
}
// Replaces whatever tube was previously drawn with one following
// `path` (an ordered array of GRAPH_NODES ids, as returned by
// dijkstra()). Nodes with no altitude set default to 0 (ground), so a
// route with no stairs in it just renders as a flat tube at ground
// level — no different from the 2D line underneath it.
function disposeRoute3DObjects(layer) {
  if (layer.mesh) { layer.scene.remove(layer.mesh); layer.mesh.geometry.dispose(); layer.mesh.material.dispose(); layer.mesh = null; }
  if (layer.stairMarkers) {
    layer.stairMarkers.forEach(m => { layer.scene.remove(m); m.geometry.dispose(); });
    if (layer.stairMaterial) layer.stairMaterial.dispose();
    layer.stairMarkers = null; layer.stairMaterial = null;
  }
  if (layer.dropLines) {
    layer.scene.remove(layer.dropLines);
    layer.dropLines.geometry.dispose(); layer.dropLines.material.dispose();
    layer.dropLines = null;
  }
}
function draw3DRouteTube(path) {
  const layer = ensureRoute3DLayer();
  if (!layer || layer.failed || !layer.scene) return;
  const THREE = window.THREE;
  const nodes = path.map(id => GRAPH_NODES.find(n => n.id === id)).filter(Boolean);
  disposeRoute3DObjects(layer);
  if (nodes.length < 2) { map.triggerRepaint(); return; }

  // First route drawn establishes the shared reference point (same
  // trick as add3DModelsLayer) — every later route just re-anchors to
  // it, which keeps everything on small, well-behaved float32 numbers.
  if (!layer.refMerc) {
    layer.refMerc = maplibregl.MercatorCoordinate.fromLngLat({ lng: nodes[0].coords[0], lat: nodes[0].coords[1] }, 0);
    layer.refScale = layer.refMerc.meterInMercatorCoordinateUnits();
  }
  const points = nodes.map(n => {
    const merc = maplibregl.MercatorCoordinate.fromLngLat({ lng: n.coords[0], lat: n.coords[1] }, n.altitude || 0);
    return new THREE.Vector3(
      (merc.x - layer.refMerc.x) / layer.refScale,
      (merc.y - layer.refMerc.y) / layer.refScale,
      (merc.z - layer.refMerc.z) / layer.refScale
    );
  });
  // A straight-segment path, not a smoothed spline — this needs to be
  // the exact same shape as the flat 2D line (drawRoute(), built directly
  // from these node coordinates), or the tube visibly bulges away from
  // the real pathway on anything but a dead-straight corridor. A
  // CatmullRomCurve3 was tried here before: it interpolates smoothly
  // *through* every node, which sounds right but actually overshoots
  // outward between them on anything sharper than a gentle bend —
  // exactly the "curves away from the path" look this replaces.
  const curve = new THREE.CurvePath();
  for (let i = 0; i < points.length - 1; i++) curve.add(new THREE.LineCurve3(points[i], points[i + 1]));
  const tubeSegments = Math.max(8, points.length * 6);
  const TUBE_RADIUS = 0.6;
  const geometry = new THREE.TubeGeometry(curve, tubeSegments, TUBE_RADIUS, 8, false);
  // depthTest:false -> the tube is drawn over the building models instead
  // of being hidden inside them, so the climb up a stairwell stays visible.
  const material = new THREE.MeshBasicMaterial({ color: 0xf5a623, depthTest: false });
  layer.mesh = new THREE.Mesh(geometry, material);
  layer.mesh.renderOrder = 1;
  layer.scene.add(layer.mesh);

  // Vertical drop lines from every raised waypoint down to the ground, so
  // the height reads clearly even when the camera is looking at it from
  // a distance. Pairs of points (ground, raised) for LineSegments.
  const dropPts = [];
  nodes.forEach((n, i) => {
    if ((n.altitude || 0) < 0.5) return;
    dropPts.push(new THREE.Vector3(points[i].x, points[i].y, (maplibregl.MercatorCoordinate.fromLngLat({ lng: n.coords[0], lat: n.coords[1] }, 0).z - layer.refMerc.z) / layer.refScale), points[i]);
  });
  if (dropPts.length) {
    layer.dropLines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(dropPts),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthTest: false })
    );
    layer.dropLines.renderOrder = 1;
    layer.scene.add(layer.dropLines);
  }

  // Direction is now shown the same way Google Maps shows it: repeating
  // chevrons along the flat 2D line (drawRoute()'s route-line-arrows
  // layer below), which MapLibre spaces evenly by pixel distance and
  // handles correctly through turns on its own. This tube used to also
  // carry its own set of manually-placed 3D cones, but computing "even"
  // spacing along a curving 3D tube — and then patching around the
  // clumping that produced at sharp turns — was a second, fragile
  // implementation of the exact same idea. One arrow mechanism, not two.

  // Stairway / elevation-change markers — a ring "collar" wrapped around
  // the tube at every waypoint where altitude actually changes between
  // it and the previous one. The tube already rises to show this once
  // the camera is pitched, but that's easy to miss at a glance; a
  // distinct ring color plus the "Stairs ↑/↓" label from
  // drawRouteStairMarkers() (the 2D layer, visible at any pitch) make
  // the transition itself, not just the slope, obvious.
  layer.stairMaterial = new THREE.MeshBasicMaterial({ color: 0xe8544a, depthTest: false });
  layer.stairMarkers = [];
  for (let i = 1; i < nodes.length; i++) {
    const rise = (nodes[i].altitude || 0) - (nodes[i - 1].altitude || 0);
    if (Math.abs(rise) < 0.5) continue;
    const dir = (i < points.length - 1 ? points[i + 1] : points[i]).clone().sub(points[i - 1]).normalize();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(TUBE_RADIUS + 0.5, 0.22, 8, 20), layer.stairMaterial);
    ring.renderOrder = 2;
    ring.position.copy(points[i]);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    layer.scene.add(ring);
    layer.stairMarkers.push(ring);
  }

  map.triggerRepaint();
}
function clear3DRouteTube() {
  if (!route3DLayer) return;
  disposeRoute3DObjects(route3DLayer);
  if (map) map.triggerRepaint();
}
// The flat 2D line sits on the ground, so it is only correct for edges where
// both ends are at ground level. Anything raised (stairs, upper-floor
// hallways) is drawn by the 3D tube instead. Returns runs of consecutive
// ground-level coordinates, for a MultiLineString.
function groundRunsOf(path) {
  const nodes = path.map(id => GRAPH_NODES.find(n => n.id === id)).filter(Boolean);
  const runs = [];
  let run = null;
  for (let i = 1; i < nodes.length; i++) {
    const flat = (nodes[i - 1].altitude || 0) < 0.5 && (nodes[i].altitude || 0) < 0.5;
    if (!flat) { run = null; continue; }
    if (!run) { run = [nodes[i - 1].coords]; runs.push(run); }
    run.push(nodes[i].coords);
  }
  return runs;
}
// Runs of coordinates for the flat route line. 3D view: ground-level runs
// only, since stairs/upper-floor hallways are drawn by the 3D tube. Top
// view has no tube, so the whole path is drawn flat — otherwise anything
// above ground would simply be missing from the line.
function routeRunsFor(path) {
  if (view3D) return groundRunsOf(path);
  return [path.map(id => GRAPH_NODES.find(n => n.id === id).coords)];
}
function drawRoute(runs) {
  clearRoute();
  map.addSource(ROUTE_SOURCE_ID, { type:'geojson', data:{ type:'Feature', geometry:{ type:'MultiLineString', coordinates:runs } } });
  // Thicker than before (4 -> 7) so the walking path reads clearly
  // against both the light and dark basemaps.
  map.addLayer({ id: ROUTE_LINE_LAYER_ID, type:'line', source: ROUTE_SOURCE_ID,
    layout: { 'line-cap':'round', 'line-join':'round' },
    paint: { 'line-color':'#f5a623', 'line-width':7, 'line-dasharray':[1,0] } });
  // Direction chevrons repeated along the line — the same technique
  // Google Maps uses for walking directions: 'symbol-placement: line'
  // spaces them evenly by pixel distance and follows the line's actual
  // turns on its own, so there's no manual math to get wrong and no
  // clumping at corners.
  map.addLayer({
    id: ROUTE_ARROW_LAYER_ID, type: 'symbol', source: ROUTE_SOURCE_ID,
    layout: {
      'symbol-placement': 'line', 'symbol-spacing': 40,
      'text-field': '➤', 'text-size': 16,
      'text-font': ['Open Sans Semibold', 'Arial Unicode MS Bold'], // without an explicit font here, the glyph silently fails to render
      'text-rotation-alignment': 'map', 'text-keep-upright': false,
      'text-allow-overlap': true, 'text-ignore-placement': true
    },
    paint: { 'text-color': '#ffffff', 'text-halo-color': '#1a3a6b', 'text-halo-width': 1.4 }
  });
  // Always render on top of the 3D building models and the route tube,
  // whichever order those layers happened to be added in — a route
  // that walks past or through a building should stay visible the
  // whole way, not just where nothing 3D is in front of it.
  map.moveLayer(ROUTE_LINE_LAYER_ID);
  map.moveLayer(ROUTE_ARROW_LAYER_ID);
  const cancelBtn = document.getElementById('dir-cancel-btn');
  if (cancelBtn) cancelBtn.classList.remove('hidden');
}
// Shared by the "Show Route" button and the shared-link flow below
// (applySharedRouteFromURL()) so both paths compute/draw a route —
// and reveal the Share button — the same way instead of duplicating
// this logic in two places.
let currentRouteFrom = null, currentRouteTo = null;
let currentRoutePath = null; // node-id path of the drawn route, kept so the 3D tube can be redrawn when switching back to 3D
// Handle for the pending "zoom to start" step below, so a route that's
// recalculated (or cancelled) while that timer is still pending doesn't
// end up with two competing camera moves firing on top of each other.
let routeZoomTimer = null;
function showDirError(message) {
  const el = document.getElementById('dir-error');
  el.textContent = message;
  el.classList.remove('hidden');
}
function clearDirError() {
  document.getElementById('dir-error').classList.add('hidden');
}
async function calculateAndDrawRoute(fromId, toId) {
  clearDirError();
  const fromSel = document.getElementById('dir-from-select'), toSel = document.getElementById('dir-to-select');
  if (fromSel) fromSel.value = fromId;
  if (toSel) toSel.value = toId;

  // If either side has a room picked AND that room has an Indoor Entry
  // Node wired up (see roomEntryNodeId()), route from/to that exact
  // node instead of the building's own node — GRAPH_NODES/GRAPH_EDGES
  // already cover indoor waypoints (hallway junctions, stairs) the
  // same way they cover outdoor ones, so a single dijkstra() call over
  // the whole graph naturally produces a real room-to-room path:
  // indoor legs, the outdoor walk between buildings, and indoor legs
  // again at the far end, all in one route. A room with no entry node
  // configured falls back to its building's node, same as before.
  const fromRoomSel = document.getElementById('dir-from-room-select');
  const toRoomSel = document.getElementById('dir-to-room-select');
  const fromRoomVal = fromRoomSel ? fromRoomSel.value : '';
  const toRoomVal = toRoomSel ? toRoomSel.value : '';
  const fromEntryNode = roomEntryNodeId(fromId, fromRoomVal);
  const toEntryNode = roomEntryNodeId(toId, toRoomVal);
  const routeFromId = fromEntryNode || fromId;
  const routeToId = toEntryNode || toId;

  if (routeFromId===routeToId) { clearRoute(); document.getElementById('dir-distance').textContent='~ 0 m (same location)'; return; }
  const path = dijkstra(GRAPH_EDGES, routeFromId, routeToId);
  if (!path||path.length<2) {
    showDirError((fromEntryNode || toEntryNode)
      ? 'We couldn’t find an indoor path to or from that room. Try picking a different room, or choose the building without a room.'
      : 'We couldn’t find a walkway between these two places. Try a different starting point or destination.');
    return;
  }
  const coords = path.map(id => GRAPH_NODES.find(n=>n.id===id).coords);
  drawRoute(routeRunsFor(path));
  currentRoutePath = path; // after drawRoute(), which clears the previous route
  if (view3D) draw3DRouteTube(path);
  drawRouteStairMarkers(path);
  let totalDist=0;
  for (let i=0;i<path.length-1;i++) { const edge=GRAPH_EDGES.find(e=>e[0]===path[i]&&e[1]===path[i+1]); if (edge) totalDist+=edge[2]; }
  totalDist = Math.round(totalDist);
  // Room labels for the distance readout. When a room's leg was
  // actually routed through (fromEntryNode/toEntryNode), totalDist
  // above already includes it in full — no caveat needed. When it
  // wasn't (no Indoor Entry Node set for that room), keep the old
  // "once inside" wording so it's clear that leg isn't reflected in
  // the distance.
  let distanceText = `~${totalDist} m walking`;
  const roomLabel = (nodeId, val) => {
    const hit = roomAt(nodeId, val);
    return hit ? `${hit.room.label} (${hit.floor.label})` : null;
  };
  const fromRoomText = roomLabel(fromId, fromRoomVal);
  const toRoomText = roomLabel(toId, toRoomVal);
  const noteParts = [];
  if (fromRoomText) noteParts.push(`from ${fromRoomText}${fromEntryNode ? '' : ' (once inside)'}`);
  if (toRoomText) noteParts.push(`to ${toRoomText}${toEntryNode ? '' : ' (once inside)'}`);
  if (noteParts.length) distanceText += ' — ' + noteParts.join(', ');
  document.getElementById('dir-distance').textContent = distanceText;
  // Pin the destination: the exact room when its leg was routed, else the building.
  const toHit = toEntryNode ? roomAt(toId, toRoomVal) : null;
  drawRouteDestinationPin(
    coords[coords.length - 1],
    toHit ? toHit.room.label : GRAPH_NODES.find(n => n.id === toId).label,
    toHit ? `${toHit.floor.label} · ${toHit.plan.name}` : '',
    nodeHeight(GRAPH_NODES.find(n => n.id === routeToId))
  );
  // Name box at the start too, so the route reads From -> To on the map.
  const fromHit = fromEntryNode ? roomAt(fromId, fromRoomVal) : null;
  drawRouteStartPin(
    coords[0],
    fromHit ? fromHit.room.label : GRAPH_NODES.find(n => n.id === fromId).label,
    fromHit ? `${fromHit.floor.label} · ${fromHit.plan.name}` : '',
    nodeHeight(GRAPH_NODES.find(n => n.id === routeFromId))
  );
  // Slice the 3D building at each end down to the room's floor.
  const slices = [];
  if (fromHit) slices.push({ bldId: locationIdForNode(fromId), floorIdx: Number(fromRoomVal.split('_')[0]) });
  if (toHit)   slices.push({ bldId: locationIdForNode(toId),   floorIdx: Number(toRoomVal.split('_')[0]) });
  routeEndpointSlices = slices;
  routeSlicesWanted = true;
  recomputeRouteSlices();
  clearLocationPin();
  recordDirectionsUse(fromId, toId, fromRoomText, toRoomText);
  // Two-step camera move: first frame the whole route so they can see
  // where it goes, then — after a brief pause to actually look at it —
  // zoom in on the starting point at a walking-appropriate scale, since
  // that's the more useful view for actually following it step by step.
  clearTimeout(routeZoomTimer);
  const bounds = new maplibregl.LngLatBounds(); coords.forEach(c=>bounds.extend(c));
  const OVERVIEW_DURATION = 1000, OVERVIEW_PAUSE = 900;
  map.fitBounds(bounds, { padding: 80, duration: OVERVIEW_DURATION, essential: true });
  routeZoomTimer = setTimeout(() => {
    map.flyTo({ center: coords[0], zoom: 19.5, pitch: 60, bearing: DEFAULT_BEARING, duration: 1200, essential: true, easing: CAMERA_EASE });
  }, OVERVIEW_DURATION + OVERVIEW_PAUSE);
  currentRouteFrom = fromId; currentRouteTo = toId;
  const shareBtn = document.getElementById('dir-share-btn');
  if (shareBtn) shareBtn.classList.remove('hidden');
}
document.getElementById('dir-calc-btn').addEventListener('click', () => {
  const fromId = document.getElementById('dir-from-select').value, toId = document.getElementById('dir-to-select').value;
  calculateAndDrawRoute(fromId, toId);
});
// Swap button — flips From/To so a mis-picked direction doesn't require
// re-opening both dropdowns. If a route is already on screen, redraw it
// reversed right away rather than leaving the old (now-backwards) route
// drawn under the swapped fields.
document.getElementById('dir-swap-btn').addEventListener('click', () => {
  const fromSel = document.getElementById('dir-from-select'), toSel = document.getElementById('dir-to-select');
  const fromRoomSel = document.getElementById('dir-from-room-select'), toRoomSel = document.getElementById('dir-to-room-select');
  const swappedId = toSel.value;
  const swappedFromRoom = toRoomSel ? toRoomSel.value : '';
  const swappedToRoom = fromRoomSel ? fromRoomSel.value : '';
  toSel.value = fromSel.value;
  fromSel.value = swappedId;
  setToLocked(false); // whatever was locked as a destination is now the origin — no longer locked
  refreshRoomSubPicker('from'); refreshRoomSubPicker('to');
  if (fromRoomSel) fromRoomSel.value = swappedFromRoom;
  if (toRoomSel) toRoomSel.value = swappedToRoom;
  updateRoomClearButtons();
  if (currentRouteFrom && currentRouteTo) calculateAndDrawRoute(fromSel.value, toSel.value);
});
// Cancel button — removes the drawn route/arrows without leaving the
// directions view, so someone can pick a different From/To right away.
document.getElementById('dir-cancel-btn').addEventListener('click', clearRoute);
// Share button — copies a link that pre-fills From/To and draws the
// route automatically when opened (see applySharedRouteFromURL()
// below), so a route can be handed to someone else instead of them
// having to re-pick the same two locations themselves.
document.getElementById('dir-share-btn').addEventListener('click', async () => {
  if (!currentRouteFrom || !currentRouteTo) return;
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('from', currentRouteFrom);
  url.searchParams.set('to', currentRouteTo);
  const fromRoomSel = document.getElementById('dir-from-room-select'), toRoomSel = document.getElementById('dir-to-room-select');
  if (fromRoomSel && fromRoomSel.value) url.searchParams.set('fromRoom', fromRoomSel.value);
  if (toRoomSel && toRoomSel.value) url.searchParams.set('toRoom', toRoomSel.value);
  const link = url.toString();
  try {
    await navigator.clipboard.writeText(link);
    showToast('Paste it anywhere to share this route.', { type: 'success', title: 'Link Copied' });
  } catch (err) {
    // Clipboard API can be blocked (permissions, insecure context, older
    // browsers) — fall back to a copyable prompt so the link isn't lost.
    window.prompt('Copy this link to share the route:', link);
  }
});
// ============================================================
//  SHARED ROUTE LINKS — the other half of the Share button above.
//  If the page was opened via a route link (?from=...&to=...), jump
//  straight into the directions view with that route already drawn
//  instead of making the recipient re-pick the same two locations.
//  Silently does nothing if the params are missing/unrecognized, so a
//  stale or hand-edited link just opens the map normally.
//
//  On phones #main-panel becomes a fixed full-screen overlay (see the
//  max-width:700px rules in style.css), and closing it isn't obvious
//  to a first-time visitor who just tapped a shared link — they'd land
//  on a wall of UI hiding the very map/route the link was meant to
//  show them. So on narrow viewports we still draw the route and fit
//  the camera to it, but leave the panel closed; the route is visible
//  on the map immediately, and the rail's menu icon still opens the
//  panel for the From/To detail if they want it. Desktop keeps the
//  previous behavior since the panel there is a sidebar, not an
//  overlay, and doesn't cover the map.
// ============================================================
function applySharedRouteFromURL() {
  const params = new URLSearchParams(location.search);
  const fromId = params.get('from'), toId = params.get('to');
  if (!fromId || !toId) return;
  const validIds = new Set(selectableGraphNodes().map(n => n.id));
  if (!validIds.has(fromId) || !validIds.has(toId)) return;
  const isMobileOverlay = window.innerWidth <= MOBILE_PANEL_BREAKPOINT;
  showView('view-directions');
  populateDirectionSelects();
  document.getElementById('main-panel').classList.toggle('closed', isMobileOverlay);
  // Building selects have to be set before the room sub-pickers are
  // refreshed (refreshRoomSubPicker reads whichever building is
  // currently selected), so this sets them directly rather than
  // waiting for calculateAndDrawRoute() below to do it.
  document.getElementById('dir-from-select').value = fromId;
  document.getElementById('dir-to-select').value = toId;
  refreshRoomSubPicker('from');
  refreshRoomSubPicker('to');
  const fromRoomParam = params.get('fromRoom'), toRoomParam = params.get('toRoom');
  if (fromRoomParam) { const sel = document.getElementById('dir-from-room-select'); if (sel) sel.value = fromRoomParam; }
  if (toRoomParam)   { const sel = document.getElementById('dir-to-room-select');   if (sel) sel.value = toRoomParam; }
  updateRoomClearButtons();
  calculateAndDrawRoute(fromId, toId);
}
// ============================================================
//  SHARED BUILDING / ROOM LINKS — same idea as the route Share
//  button above, for bld-share-btn (building view) and room-share-btn
//  (room detail view). A building link is `?bld=<locId>`; a room link
//  adds `&floor=<floorIdx>&room=<roomIdx>`, the same floor/room-index
//  pair jumpToAdminEditRoom() already uses to address a room inside
//  FLOOR_PLANS, so this reuses that one addressing scheme rather than
//  inventing a second one.
// ============================================================

// Builds a link with the given query params (replacing whatever's
// already in the URL), copies it to the clipboard, and falls back to
// a copyable prompt if the Clipboard API is blocked. Shared by
// bld-share-btn and room-share-btn below.
async function shareLink(params, whatLabel) {
  const url = new URL(location.href);
  url.search = '';
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const link = url.toString();
  try {
    await navigator.clipboard.writeText(link);
    showToast(`Paste it anywhere to share ${whatLabel}.`, { type: 'success', title: 'Link Copied' });
  } catch (err) {
    window.prompt(`Copy this link to share ${whatLabel}:`, link);
  }
}

// If the page was opened via a building/room link (?bld=...[&floor=...&room=...]),
// jump straight into that building's view — and, if a room was also
// specified, straight into that room's detail view — instead of making
// the recipient find it themselves. Silently does nothing if the
// building id is missing/unrecognized or has no floor plan, so a stale
// or hand-edited link just opens the map normally. Mirrors
// applySharedRouteFromURL()'s mobile handling: #main-panel is closed
// on phones so the shared building isn't hidden behind a full-screen
// panel, but the destination is still fully rendered underneath it.
function applySharedBuildingFromURL() {
  const params = new URLSearchParams(location.search);
  const bldId = params.get('bld');
  if (!bldId) return;
  const loc = LOCATIONS.find(l => l.id === bldId);
  if (!loc) return;
  const isMobileOverlay = window.innerWidth <= MOBILE_PANEL_BREAKPOINT;
  // Locations without a floor plan use the facility popup (info-panel)
  // rather than the building view — same routing smartOpenInfo() uses
  // elsewhere, so a shared link to one of these opens the right thing.
  if (!FLOOR_PLANS[loc.id]) {
    openInfo(loc);
    flyTo(loc);
    document.getElementById('main-panel').classList.toggle('closed', isMobileOverlay);
    return;
  }
  showBuildingView(loc);
  flyTo(loc);
  const floorIdx = params.get('floor'), roomIdx = params.get('room');
  if (floorIdx !== null && roomIdx !== null) {
    const floor = FLOOR_PLANS[loc.id].floors[+floorIdx];
    const room = floor && floor.rooms[+roomIdx];
    if (room) openRoomDetail(room, floor.label, loc.id, +floorIdx, +roomIdx);
  }
  document.getElementById('main-panel').classList.toggle('closed', isMobileOverlay);
}
// Opens Directions with "To" locked to one exact room - used by the room
// detail's Get Directions button and by the Directions button on room
// search results, so there is one way to say "take me to THIS room".
// From stays open: whoever is directed here may be starting from a
// specific room in a different building.
function openDirectionsToRoom(bldId, floorIdx, roomIdx) {
  const node = nodeForLocation(bldId);
  if (!node) {
    showToast('This place isn’t connected to the walkway map yet, so we can’t give directions to it.' + (isAdminUser ? ' Link it under Graph Nodes.' : ''), { type: 'error', title: 'No Route Available' });
    return;
  }
  showView('view-directions'); populateDirectionSelects();
  document.getElementById('dir-to-select').value = node.id;
  refreshRoomSubPicker('to');
  document.getElementById('dir-to-room-select').value = `${floorIdx}_${roomIdx}`;
  updateRoomClearButtons();
  setToLocked(true);
}
document.getElementById('room-path-btn').addEventListener('click', () => {
  if (currentRoomBldId==null || currentRoomFloorIdx==null || currentRoomIdx==null) {
    // amenity pseudo-rows have no floor/room index - populateDirectionSelects() already preselects the current building
    showView('view-directions'); populateDirectionSelects();
    return;
  }
  openDirectionsToRoom(currentRoomBldId, currentRoomFloorIdx, currentRoomIdx);
});
// Facility popup's "Get Directions" button (for locations without a
// floor plan - see openInfo() below, which wires this up per-location).
function openDirectionsFor(loc) {
  const node = nodeForLocation(loc.id);
  if (!node) {
    showToast('This place isn’t connected to the walkway map yet, so we can’t give directions to it.' + (isAdminUser ? ' Link it under Graph Nodes.' : ''), { type: 'error', title: 'No Route Available' });
    return;
  }
  // The Directions view lives inside #main-panel, which may be collapsed
  // (always on mobile, and whenever the sidebar was toggled shut) —
  // without opening it the view switches but nothing visible happens.
  document.getElementById('main-panel').classList.remove('closed');
  document.getElementById('rail-menu').classList.add('active');
  showView('view-directions'); populateDirectionSelects();
  document.getElementById('dir-to-select').value = node.id;
}

// ============================================================
//  VIEW STATISTICS (localStorage)
//  Counts one "view" per area per visit — not one per click/render —
//  and throttles repeats of the same area so refresh-spamming or a
//  double-click storm can't inflate the numbers.
//  NOTE: this is a client-side mitigation only (it stops one browser
//  from spamming its own counts). Real protection against a
//  distributed flood of fake views has to happen server-side, in the
//  Firestore security rules / a Cloud Function that owns the counters
//  — this file has no access to that layer.
// ============================================================
const VIEW_THROTTLE_MS = 30 * 1000; // ignore repeat views of the same area within this window
function recordVisit(locId, roomKey) {
  const key = roomKey ? `${locId}::${roomKey}` : locId;
  try {
    const stats = JSON.parse(localStorage.getItem('smcm_stats')||'{}');
    if (!stats[key]) stats[key] = {};
    if (!stats[key].views) stats[key].views = [];
    const now = Date.now();
    const lastIso = stats[key].views[stats[key].views.length-1];
    if (lastIso && (now - new Date(lastIso).getTime()) < VIEW_THROTTLE_MS) return stats[key]; // throttled — spam/refresh guard
    stats[key].views.push(new Date(now).toISOString());
    // Server-side copy for the admin analytics dashboard (logs.html).
    // Sits after the throttle above so refresh-spam isn't counted, and
    // skips admins so editing the map doesn't inflate visitor numbers.
    // Deliberately not awaited: analytics must never slow down or block
    // opening a location — a failed write still surfaces as an
    // unhandled-rejection error in the console.
    if (!isAdminUser) {
      const loc = LOCATIONS.find(l => l.id === locId);
      if (!loc) return stats[key]; // stale link to a deleted location — nothing to log
      window.fb.logVisitEvent({
        type: 'view', locationId: locId, locationName: loc.name, category: loc.category,
        ...(roomKey ? { room: String(roomKey) } : {})
      });
    }
    const ago = new Date(); ago.setDate(ago.getDate()-30);
    stats[key].views = stats[key].views.filter(d=>new Date(d)>=ago);
    localStorage.setItem('smcm_stats', JSON.stringify(stats));
    return stats[key];
  } catch(e) { return {}; }
}
// One 'directions' event per route that was actually drawn (a failed
// lookup — "No Route Found" — never reaches this). Powers the
// "Directions requested" section of the Analytics tab in logs.html.
// Same rules as recordVisit(): admins are skipped, and the same
// from/to pair repeated within VIEW_THROTTLE_MS counts once. The
// counted location is the DESTINATION (locationId/locationName, the
// same field names 'view' events use); fromId/fromName say where the
// person started. Not awaited, so analytics can never delay a route.
let lastDirectionsLog = { key: null, at: 0 };
function recordDirectionsUse(fromNodeId, toNodeId, fromRoomText, toRoomText) {
  if (isAdminUser) return;
  const key = `${fromNodeId}>${toNodeId}>${fromRoomText || ''}>${toRoomText || ''}`;
  const now = Date.now();
  if (lastDirectionsLog.key === key && now - lastDirectionsLog.at < VIEW_THROTTLE_MS) return;
  lastDirectionsLog = { key, at: now };
  const nameOf = nodeId => {
    const loc = LOCATIONS.find(l => l.id === locationIdForNode(nodeId));
    const node = GRAPH_NODES.find(n => n.id === nodeId);
    return { loc, name: loc ? loc.name : node.label };
  };
  const to = nameOf(toNodeId), from = nameOf(fromNodeId);
  window.fb.logVisitEvent({
    type: 'directions',
    locationId: to.loc ? to.loc.id : toNodeId,
    locationName: to.name,
    ...(to.loc ? { category: to.loc.category } : {}),
    fromId: from.loc ? from.loc.id : fromNodeId,
    fromName: from.name,
    ...(toRoomText ? { room: toRoomText } : {})
  });
}
function getVisitCounts(locId) {
  try {
    const stats = JSON.parse(localStorage.getItem('smcm_stats')||'{}');
    const ls = stats[locId];
    if (!ls||!ls.views) return {today:0,week:0,month:0,total:0};
    const now=new Date();
    const sDay=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
    const sWeek=new Date(now.setDate(now.getDate()-now.getDay())).setHours(0,0,0,0);
    const sMon=new Date(now.getFullYear(),now.getMonth(),1).getTime();
    const views=ls.views.map(d=>new Date(d).getTime());
    return {today:views.filter(v=>v>=sDay).length,week:views.filter(v=>v>=sWeek).length,month:views.filter(v=>v>=sMon).length,total:views.length};
  } catch(e) { return {today:0,week:0,month:0,total:0}; }
}
// Real per-room "most accessed areas this week" — replaces the old
// random placeholder bars with actual recorded room views.
function getMostAccessedAreasThisWeek(locId, limit=5) {
  try {
    const stats = JSON.parse(localStorage.getItem('smcm_stats')||'{}');
    const now = new Date();
    const sWeek = new Date(now.getFullYear(),now.getMonth(),now.getDate()-now.getDay()).getTime();
    const prefix = `${locId}::`;
    const rows = Object.keys(stats)
      .filter(k => k.startsWith(prefix) && stats[k].views)
      .map(k => ({ roomKey: k.slice(prefix.length), count: stats[k].views.filter(d=>new Date(d).getTime()>=sWeek).length }))
      .filter(r => r.count > 0)
      .sort((a,b) => b.count - a.count)
      .slice(0, limit);
    return rows;
  } catch(e) { return []; }
}

// ============================================================
//  BUILDING DETAIL VIEW
// ============================================================
let currentBldLoc=null, currentRoomData=null;
let currentRoomBldId=null, currentRoomFloorIdx=null, currentRoomIdx=null; // where currentRoomData lives in FLOOR_PLANS, for the admin "Edit in Admin" shortcut

function renderBuildingPhoto(loc) {
  const placeholder = document.getElementById('bld-photo-placeholder');
  const img          = document.getElementById('bld-photo-img');
  const controls     = document.getElementById('bld-photo-admin-controls');
  const deleteBtn    = document.getElementById('bld-photo-delete-btn');
  const repoBtn      = document.getElementById('bld-photo-reposition-btn');

  if (loc.photo) {
    img.src = loc.photo; img.alt = loc.name;
    img.style.objectPosition = loc.photoPos || '50% 50%';
    img.classList.remove('hidden');
    placeholder.classList.add('hidden');
  } else {
    img.classList.add('hidden');
    placeholder.classList.remove('hidden');
    document.getElementById('bld-photo-wrap').classList.remove('repositioning');
  }

  controls.classList.toggle('hidden', !isAdminUser);
  deleteBtn.classList.toggle('hidden', !loc.photo);
  repoBtn.classList.toggle('hidden', !loc.photo);
}

// Firestore documents cap out at 1 MiB, and the photo shares that doc with
// everything else about the location — so downscale + recompress client-side
// before it ever gets stored, instead of uploading the original file.
function compressImageFile(file, maxDim = 1000, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not read that image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxDim) { height = Math.round(height * maxDim / width); width = maxDim; }
        else if (height > maxDim) { width = Math.round(width * maxDim / height); height = maxDim; }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const MAX_PHOTO_BYTES = 700 * 1024; // leaves headroom under Firestore's 1 MiB doc limit

async function uploadBuildingPhotoFor(loc, file) {
  const dataUrl = await compressImageFile(file);
  const approxBytes = Math.ceil(dataUrl.length * 0.75); // base64 is ~4/3 the size of the raw bytes
  if (approxBytes > MAX_PHOTO_BYTES) {
    await customAlert('That photo is still too large after compression — try a smaller or simpler image.', { title: 'Photo Too Large', danger: true });
    return;
  }
  loc.photo = dataUrl;
  await window.fb.saveLocation(loc);
  renderBuildingPhoto(loc);
}

async function deleteBuildingPhotoFor(loc) {
  if (!loc.photo) return;
  if (!await customConfirm('Delete this picture?', { title: 'Delete Picture', iconName: 'trash' })) return;
  delete loc.photo;
  await window.fb.saveLocation(loc);
  renderBuildingPhoto(loc);
}

document.getElementById('bld-photo-upload-btn').addEventListener('click', () => {
  if (!isAdminUser || !currentBldLoc) return;
  document.getElementById('bld-photo-file-input').click();
});
document.getElementById('bld-photo-file-input').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !currentBldLoc) return;
  try { await uploadBuildingPhotoFor(currentBldLoc, file); }
  catch (err) { console.error('Photo upload failed:', err); await customAlert('We couldn’t upload that photo. ' + friendlyError(err), { title: 'Upload Failed', danger: true }); }
});
document.getElementById('bld-photo-delete-btn').addEventListener('click', () => {
  if (!isAdminUser || !currentBldLoc) return;
  deleteBuildingPhotoFor(currentBldLoc);
});

function showBuildingView(loc) {
  currentBldLoc=loc; recordVisit(loc.id);
  // Opening (or re-opening, e.g. via the room view's "Go Back") a
  // building view always starts at the plain shell — any floor
  // models left showing from a previously-viewed room collapse back
  // down here.
  resetAllFloorLayers();
  const plan=FLOOR_PLANS[loc.id];
  renderBuildingPhoto(loc);
  document.getElementById('bld-name-label').textContent = loc.name;
  const dirBtn = document.getElementById('bld-directions-btn');
  if (dirBtn) dirBtn.onclick = () => openDirectionsFor(loc);
  const shareBldBtn = document.getElementById('bld-share-btn');
  if (shareBldBtn) shareBldBtn.onclick = () => shareLink({ bld: loc.id }, 'this building');
  const bldEditBtn = document.getElementById('bld-detail-edit-btn');
  if (bldEditBtn) {
    bldEditBtn.classList.toggle('hidden', !isAdminUser);
    bldEditBtn.onclick = () => jumpToAdminEditBuilding(loc.id);
  }
  const roomListEl=document.getElementById('bld-room-list'); roomListEl.innerHTML='';
  if (plan) {
    plan.floors.forEach(floor => {
      const fh=document.createElement('div'); fh.className='room-floor-header'; fh.textContent=floor.label; roomListEl.appendChild(fh);
      floor.rooms.forEach((room,roomIdx) => {
        const restricted = room.accessible===false;
        const div=document.createElement('div'); div.className='room-list-item'+(restricted?' restricted':'');
        const editBtnHtml = isAdminUser ? `<button type="button" class="admin-edit-shortcut" title="Edit in Admin">${icon('edit',13)}</button>` : '';
        div.innerHTML=`<div class="room-list-item-body"><div class="room-list-item-name">${escapeHtml(room.label)}</div><div class="room-list-item-floor">${escapeHtml(floor.label)}</div></div>${editBtnHtml}${restricted?'':'<div class="room-list-item-arrow">›</div>'}`;
        if (!restricted) div.addEventListener('click', (e) => { if (e.target.closest('.admin-edit-shortcut')) return; openRoomDetail(room,floor.label,loc.id,plan.floors.indexOf(floor),roomIdx); });
        const editBtn = div.querySelector('.admin-edit-shortcut');
        if (editBtn) editBtn.addEventListener('click', (e) => { e.stopPropagation(); jumpToAdminEditRoom(loc.id, plan.floors.indexOf(floor), roomIdx); });
        roomListEl.appendChild(div);
      });
    });
  } else {
    const h=document.createElement('div'); h.className='room-floor-header'; h.textContent='Features & Amenities'; roomListEl.appendChild(h);
    loc.amenities.forEach(a => { const d=document.createElement('div'); d.className='room-list-item'; d.innerHTML=`<div class="room-list-item-body"><div class="room-list-item-name">${a.replace(/^[^\s]+\s/,'')}</div><div class="room-list-item-floor">Ground Floor</div></div>`; roomListEl.appendChild(d); });
  }
  const counts=getVisitCounts(loc.id);
  document.getElementById('stat-today').textContent=counts.today;
  document.getElementById('stat-week').textContent=counts.week;
  document.getElementById('stat-month').textContent=counts.month;
  document.querySelector('.bld-stats-label-row span').textContent=`Total Views: ${counts.total}`;
  const chart=document.getElementById('bld-chart');
  const allRooms = plan ? plan.floors.flatMap(f=>f.rooms) : [];
  const accessed = getMostAccessedAreasThisWeek(loc.id, 5);
  let areas;
  if (accessed.length) {
    const maxCount = Math.max(...accessed.map(a=>a.count));
    areas = accessed.map(a => {
      const room = allRooms.find(r => (r.id||r.label) === a.roomKey);
      const label = room ? room.label.split(' ')[0] : a.roomKey.split(' ')[0];
      return { label, h: Math.max(12, (a.count/maxCount)*100) };
    });
  } else {
    areas = [];
  }
  chart.innerHTML = areas.length
    ? areas.map(a=>`<div class="bc-bar-group"><div class="bc-bar" style="height:${a.h}%"></div><div class="bc-label">${a.label}</div></div>`).join('')
    : `<div style="width:100%;text-align:center;font-size:11px;color:var(--text-faint);align-self:center">No room views recorded this week yet</div>`;
  showView('view-building');
  document.getElementById('main-panel').classList.remove('closed');
}

// ============================================================
//  ROOM DETAIL VIEW
// ============================================================
// bldId/floorIdx/roomIdx locate this room inside FLOOR_PLANS so the
// admin "Edit in Admin" shortcut (panel-back-row, admin-only) knows
// exactly which admin form to jump into — see room-detail-edit-btn
// below and jumpToAdminEditRoom().
function openRoomDetail(room, floorLabel, bldId, floorIdx, roomIdx) {
  currentRoomData=room;
  currentRoomBldId = bldId!=null ? bldId : (currentBldLoc?currentBldLoc.id:null);
  currentRoomFloorIdx = floorIdx!=null ? floorIdx : null;
  currentRoomIdx = roomIdx!=null ? roomIdx : null;
  // Rooms with a real floorIdx (as opposed to the amenities pseudo-
  // rows, which pass floorIdx null) hide the building shell and stack
  // every floor model from the ground up through this one — the
  // flight-of-stairs effect. bldId falls back to currentBldLoc the
  // same way currentRoomBldId does just above, so this still works
  // from entry points that don't pass bldId explicitly.
  const floorLayerBldId = bldId!=null ? bldId : (currentBldLoc?currentBldLoc.id:null);
  if (floorLayerBldId!=null && floorIdx!=null) setFloorLayerState(floorLayerBldId, floorIdx);
  const roomEditBtn = document.getElementById('room-detail-edit-btn');
  if (roomEditBtn) {
    roomEditBtn.classList.toggle('hidden', !isAdminUser);
    roomEditBtn.onclick = () => {
      if (currentRoomBldId!=null && currentRoomFloorIdx!=null && currentRoomIdx!=null) {
        jumpToAdminEditRoom(currentRoomBldId, currentRoomFloorIdx, currentRoomIdx);
      }
    };
  }
  const roomShareBtn = document.getElementById('room-share-btn');
  if (roomShareBtn) {
    roomShareBtn.onclick = () => {
      if (currentRoomBldId==null || currentRoomFloorIdx==null || currentRoomIdx==null) return;
      shareLink({ bld: currentRoomBldId, floor: currentRoomFloorIdx, room: currentRoomIdx }, 'this room');
    };
  }
  if (currentBldLoc) recordVisit(currentBldLoc.id, room.id||room.label);
  document.getElementById('room-detail-name').textContent     = room.label;
  document.getElementById('room-detail-desc').textContent     = room.desc||'No description available.';
  document.getElementById('room-detail-schedule').textContent = room.schedule||'Schedule varies.';
  const amenEl=document.getElementById('room-detail-amenities');
  if (amenEl) amenEl.innerHTML=(room.amenities||[]).map(a=>`<span class="amenity-chip">${escapeHtml(a)}</span>`).join('');
  const pg=document.getElementById('room-personnel');
  if (room.personnel&&room.personnel.length) {
    pg.innerHTML=room.personnel.map(p=>`<div class="room-person"><div class="room-person-avatar">${(p.name||'?').charAt(0)}</div><div class="room-person-info">${p.name||''}${p.email?'<br/><span style="font-size:10px;opacity:.7">'+p.email+'</span>':''}</div></div>`).join('');
  } else {
    pg.innerHTML='<div style="font-size:11px;color:var(--text-faint);padding:6px 0">No personnel listed.</div>';
  }
  renderRoomPhoto(room);
  showView('view-room');
}

// Same upload/compress/save pattern as renderBuildingPhoto/uploadBuildingPhotoFor
// (see compressImageFile / MAX_PHOTO_BYTES above), reused here for the room slot.
function renderRoomPhoto(room) {
  const placeholder = document.getElementById('room-photo-placeholder');
  const img          = document.getElementById('room-photo-img');
  const controls     = document.getElementById('room-photo-admin-controls');
  const deleteBtn    = document.getElementById('room-photo-delete-btn');
  const repoBtn      = document.getElementById('room-photo-reposition-btn');
  if (room.photo) {
    img.src = room.photo; img.alt = room.label;
    img.style.objectPosition = room.photoPos || '50% 50%';
    img.classList.remove('hidden');
    placeholder.classList.add('hidden');
  } else {
    img.classList.add('hidden');
    placeholder.classList.remove('hidden');
    document.getElementById('room-photo-wrap').classList.remove('repositioning');
  }
  controls.classList.toggle('hidden', !isAdminUser);
  deleteBtn.classList.toggle('hidden', !room.photo);
  repoBtn.classList.toggle('hidden', !room.photo);
}
async function saveCurrentRoom() {
  // currentRoomData is a live reference into FLOOR_PLANS[bldId].floors[i].rooms[j],
  // so mutating it in place and re-saving the whole building document keeps
  // everything (including this photo) consistent with the admin room editor.
  if (!currentBldLoc) return;
  const plan = FLOOR_PLANS[currentBldLoc.id];
  if (!plan) return;
  await window.fb.saveBuilding(currentBldLoc.id, plan);
}
async function uploadRoomPhotoFor(room, file) {
  const dataUrl = await compressImageFile(file);
  const approxBytes = Math.ceil(dataUrl.length * 0.75);
  if (approxBytes > MAX_PHOTO_BYTES) {
    await customAlert('That photo is still too large after compression — try a smaller or simpler image.', { title: 'Photo Too Large', danger: true });
    return;
  }
  room.photo = dataUrl;
  await saveCurrentRoom();
  renderRoomPhoto(room);
}
async function deleteRoomPhotoFor(room) {
  if (!room.photo) return;
  if (!await customConfirm('Delete this picture?', { title: 'Delete Picture', iconName: 'trash' })) return;
  delete room.photo;
  await saveCurrentRoom();
  renderRoomPhoto(room);
}
document.getElementById('room-photo-upload-btn').addEventListener('click', () => {
  if (!isAdminUser || !currentRoomData) return;
  document.getElementById('room-photo-file-input').click();
});
document.getElementById('room-photo-file-input').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || !currentRoomData) return;
  try { await uploadRoomPhotoFor(currentRoomData, file); }
  catch (err) { console.error('Photo upload failed:', err); await customAlert('We couldn’t upload that photo. ' + friendlyError(err), { title: 'Upload Failed', danger: true }); }
});
document.getElementById('room-photo-delete-btn').addEventListener('click', () => {
  if (!isAdminUser || !currentRoomData) return;
  deleteRoomPhotoFor(currentRoomData);
});

// ============================================================
//  PHOTO REPOSITION — admin-only. Every photo box (building, room,
//  gallery) is a fixed 16:9 frame with object-fit:cover, so upload
//  alone leaves the browser's automatic center-crop as the only
//  option. This lets an admin drag on the photo to choose which
//  part of it stays visible, then persists that as CSS
//  object-position. One shared implementation instead of three,
//  since the drag math and edit-mode toggle are identical for all
//  three boxes — only where the position gets saved differs.
//  Delegated to the wrap element (not bound to the <img> directly)
//  because the gallery's <img id="gal-main"> is torn down and
//  recreated by renderGallery() on every photo change.
// ============================================================
function initPhotoReposition(wrapId, imgSelector, editBtnId, persist) {
  const wrap = document.getElementById(wrapId);
  const editBtn = document.getElementById(editBtnId);
  if (!wrap || !editBtn) return;
  let dragging = false;
  const getImg = () => wrap.querySelector(imgSelector);
  function percentFromEvent(e, img) {
    const r = img.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    return `${x.toFixed(1)}% ${y.toFixed(1)}%`;
  }
  editBtn.addEventListener('click', () => {
    if (!isAdminUser) return;
    const img = getImg();
    if (!img || img.classList.contains('hidden')) return;
    const active = wrap.classList.toggle('repositioning');
    editBtn.classList.toggle('active', active);
  });
  wrap.addEventListener('pointerdown', e => {
    const img = getImg();
    if (!img || !wrap.classList.contains('repositioning') || !e.target.closest(imgSelector)) return;
    dragging = true;
    img.setPointerCapture(e.pointerId);
    img.style.objectPosition = percentFromEvent(e, img);
  });
  wrap.addEventListener('pointermove', e => {
    if (!dragging) return;
    const img = getImg(); if (!img) return;
    img.style.objectPosition = percentFromEvent(e, img);
  });
  wrap.addEventListener('pointerup', e => {
    if (!dragging) return;
    dragging = false;
    const img = getImg();
    if (!img) return;
    img.releasePointerCapture(e.pointerId);
    persist(img.style.objectPosition);
  });
}
initPhotoReposition('bld-photo-wrap', '#bld-photo-img', 'bld-photo-reposition-btn', pos => {
  if (!currentBldLoc) return;
  currentBldLoc.photoPos = pos;
  window.fb.saveLocation(currentBldLoc);
});
initPhotoReposition('room-photo-wrap', '#room-photo-img', 'room-photo-reposition-btn', pos => {
  if (!currentRoomData) return;
  currentRoomData.photoPos = pos;
  saveCurrentRoom();
});
initPhotoReposition('gallery-wrap', '#gal-main', 'gallery-reposition-btn', pos => {
  if (!currentInfoLoc || !currentPhotos.length) return;
  const positions = [...(currentInfoLoc.photoPositions || [])];
  positions[currentPhotoIndex] = pos;
  currentInfoLoc.photoPositions = positions;
  window.fb.saveLocation(currentInfoLoc);
});

// ============================================================
//  (The on-map 2D floor-plan overlay editor was removed here —
//  room browsing/editing now happens entirely through the
//  sidebar list and the admin room form, see #bld-room-list
//  and buildRoomForm() below.)
// ============================================================

// ============================================================
//  UI CONTROLLER
// ============================================================
let activePanelView='view-list', prevView='view-list';
function showView(id, savePrev=true) {
  // Re-entering the view that's already active (e.g. clicking the "About"
  // or "Admin" rail button again while already on that view) must be a
  // no-op. Without this guard, prevView gets overwritten with the current
  // view's own id, so the in-panel "Go Back" button (which navigates to
  // prevView) ends up pointing at itself and stops working.
  if (id === activePanelView) return;
  if (savePrev) prevView=activePanelView;
  document.querySelectorAll('.panel-view').forEach(v=>v.classList.remove('active'));
  const el=document.getElementById(id); if(el) el.classList.add('active');
  activePanelView=id;
  // The back-to-top popup tracks scroll position in the *previous*
  // view's scroll region, which is no longer visible — hide it rather
  // than let it point at a target the new view doesn't share.
  const backToTopBtn = document.getElementById('panel-back-to-top');
  if (backToTopBtn) backToTopBtn.classList.remove('visible');
}

document.getElementById('rail-menu').addEventListener('click', () => {
  const panel=document.getElementById('main-panel'); panel.classList.toggle('closed');
  document.getElementById('rail-menu').classList.toggle('active',!panel.classList.contains('closed'));
});

// ── Sidebar resize (mouse + touch) ──
(function setupPanelResizer() {
  const resizer = document.getElementById('panel-resizer');
  const panel = document.getElementById('main-panel');
  // Adapt the allowed range to the viewport instead of a fixed desktop-only
  // range, so the handle stays usable (and never lets the panel swallow the
  // whole screen) on narrower/tablet-sized windows too.
  const MIN_W = 300;
  const getMaxW = () => Math.max(MIN_W, Math.min(560, Math.round(window.innerWidth * 0.85)));
  const clampW = w => Math.min(getMaxW(), Math.max(MIN_W, w));

  const saved = parseInt(localStorage.getItem('smcm_panel_w'), 10);
  if (saved) document.documentElement.style.setProperty('--panel-w', clampW(saved)+'px');

  let dragging = false;
  function startDrag(e) {
    if (panel.classList.contains('closed')) return;
    dragging = true;
    panel.classList.add('resizing');
    resizer.classList.add('dragging');
    if (e.cancelable) e.preventDefault();
  }
  function moveDrag(clientX) {
    if (!dragging) return;
    const railW = document.getElementById('icon-rail').offsetWidth;
    document.documentElement.style.setProperty('--panel-w', clampW(clientX - railW)+'px');
  }
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    panel.classList.remove('resizing');
    resizer.classList.remove('dragging');
    localStorage.setItem('smcm_panel_w', getComputedStyle(document.documentElement).getPropertyValue('--panel-w').trim());
  }

  resizer.addEventListener('mousedown', startDrag);
  window.addEventListener('mousemove', e => moveDrag(e.clientX));
  window.addEventListener('mouseup', endDrag);

  resizer.addEventListener('touchstart', e => startDrag(e), { passive:false });
  window.addEventListener('touchmove', e => { if (dragging && e.touches[0]) moveDrag(e.touches[0].clientX); }, { passive:true });
  window.addEventListener('touchend', endDrag);
  window.addEventListener('touchcancel', endDrag);

  // Re-clamp on rotate/resize so a saved width from a wide window doesn't
  // overflow a viewport that's since gotten much narrower.
  window.addEventListener('resize', () => {
    const current = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--panel-w'), 10);
    if (current) document.documentElement.style.setProperty('--panel-w', clampW(current)+'px');
  });
})();
// "Home" icon rail button — flies back to the campus's default
// center/zoom/pitch/bearing, same as a first page load.
document.getElementById('rail-reset').addEventListener('click', () => {
  map.flyTo({center:SCHOOL_CENTER,zoom:DEFAULT_ZOOM,pitch:DEFAULT_PITCH,bearing:DEFAULT_BEARING,duration:1200,essential:true,easing:CAMERA_EASE});
});
// 3D / top view toggle (left rail). Turning 3D off removes the model
// layer entirely (its onRemove() frees the renderer and every mesh) and
// clears the route tube; turning it on rebuilds them. The pitch lock is
// applied after the tilt-down animation finishes, because setMaxPitch()
// snaps the camera instantly if the current pitch is above the new max.
const VIEW3D_ICON_ON  = '<path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M3 7l9 5 9-5"/><line x1="12" y1="12" x2="12" y2="22"/>';
const VIEW3D_ICON_OFF = '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>';
function syncView3DButton() {
  const btn = document.getElementById('rail-view3d');
  btn.classList.toggle('active', view3D);
  btn.title = view3D ? 'Switch to top view (lighter on your device)' : 'Switch to 3D view';
  document.getElementById('view3d-icon').innerHTML = view3D ? VIEW3D_ICON_ON : VIEW3D_ICON_OFF;
}
function setView3D(on) {
  view3D = on;
  localStorage.setItem(VIEW3D_KEY, on ? '1' : '0');
  syncView3DButton();
  const routeSrc = map.getSource(ROUTE_SOURCE_ID);
  if (routeSrc && currentRoutePath) {
    routeSrc.setData({ type: 'Feature', geometry: { type: 'MultiLineString', coordinates: routeRunsFor(currentRoutePath) } });
  }
  if (on) {
    map.setMaxPitch(MAX_PITCH_3D);
    add3DModels();
    if (currentRoutePath) draw3DRouteTube(currentRoutePath);
    map.easeTo({ pitch: DEFAULT_PITCH, duration: 800, essential: true, easing: CAMERA_EASE });
  } else {
    if (map.getLayer('models-3d')) map.removeLayer('models-3d');
    clear3DRouteTube();
    map.once('moveend', () => { if (!view3D) map.setMaxPitch(0); });
    map.easeTo({ pitch: 0, duration: 800, essential: true, easing: CAMERA_EASE });
  }
  map.triggerRepaint();
}
document.getElementById('rail-view3d').addEventListener('click', () => setView3D(!view3D));
syncView3DButton();
document.getElementById('rail-info').addEventListener('click', () => { showView('view-about'); document.getElementById('main-panel').classList.remove('closed'); });
document.getElementById('rail-theme').addEventListener('click', () => {
  currentTheme = currentTheme==='dark'?'light':'dark';
  // Remembered across visits — read back into currentTheme's initial
  // value above, so the next page load starts in whichever theme was
  // last chosen instead of resetting to the light-mode default.
  localStorage.setItem('smcm_theme', currentTheme);
  document.documentElement.setAttribute('data-theme', currentTheme==='light'?'light':'');
  setThemeIcon(currentTheme);
  if (map.getLayer('carto-layer')) map.removeLayer('carto-layer');
  if (map.getSource('carto'))      map.removeSource('carto');
  map.addSource('carto',{type:'raster',tiles:TILE_SETS[currentTheme],tileSize:256,attribution:'© CartoDB © OpenStreetMap contributors'});
  const first=map.getStyle().layers.find(l=>l.id!=='carto-layer');
  map.addLayer({id:'carto-layer',type:'raster',source:'carto'},first?first.id:undefined);
  if (map.getLayer('loc-labels')) {
    map.setPaintProperty('loc-labels','text-color',LABEL_COLORS[currentTheme].text);
    map.setPaintProperty('loc-labels','text-halo-color',LABEL_COLORS[currentTheme].halo);
  }
  // Non-3D marker ring also needs to flip — a white ring nearly
  // disappears against the pale light-mode basemap.
  if (map.getLayer('loc-dots')) {
    map.setPaintProperty('loc-dots','circle-stroke-color',['case',['get','has3d'],'#7ec8e8',MARKER_STROKE[currentTheme]]);
  }
  // 3D building models get re-lit to match — cool/dim for dark, warm/
  // bright for light — instead of staying a fixed white regardless of
  // theme (see MODEL_LIGHTING / apply3DModelLighting above).
  apply3DModelLighting(currentTheme);
});
document.getElementById('info-close').addEventListener('click', () => {
  // Closing the 2D popup only changes the popup itself — it must never
  // call map.flyTo/jumpTo or otherwise move the camera.
  document.getElementById('info-panel').classList.remove('visible');
  document.body.classList.remove('info-open');
  activeLocationId = null;
  currentInfoLoc = null;
  clearLocationPin();
  currentPhotos = []; currentPhotoIndex = 0; // clear so a stale gallery can't flash before the next popup renders
  document.getElementById('gallery-wrap').innerHTML = '';
  document.getElementById('gallery-thumbs').innerHTML = '';
  document.getElementById('gallery-counter').textContent = '';
  updateActiveListItem();
});
document.getElementById('back-to-list').addEventListener('click', () => { showView('view-list'); });
document.getElementById('back-to-building').addEventListener('click', () => { if(currentBldLoc) showBuildingView(currentBldLoc); else showView('view-list'); });
document.getElementById('back-from-dir').addEventListener('click', () => { showView(prevView); clearRoute(); });
document.getElementById('about-close').addEventListener('click', () => { exitAboutEditMode(); showView(prevView); });

map.once('idle', () => {
  map.off('click','loc-dots'); map.off('click','loc-glow');
  map.on('click','loc-dots', e => { const loc=LOCATIONS.find(l=>l.id===e.features[0].properties.id); if(loc) smartOpenInfo(loc); });
  map.on('click','loc-glow',  e => { const loc=LOCATIONS.find(l=>l.id===e.features[0].properties.id); if(loc) smartOpenInfo(loc); });
});


// ============================================================
//  ADMIN PANEL — sign-in + CRUD editing for buildings, rooms, and
//  the pathfinding graph. All writes go straight to Firestore via
//  window.fb (see firebase-init.js); on success we also patch the
//  in-memory LOCATIONS/FLOOR_PLANS/GRAPH_NODES/GRAPH_EDGES so the
//  admin panel's own lists update immediately. The live map/sidebar
//  were rendered before the edit, so a page refresh (which re-runs
//  boot() against Firestore) is what shows the change there too.
// ============================================================

let adminUser = null, isAdminUser = false;
// Set once the first onAuthChange callback (the initial session check on
// page load) has run, so that callback itself never pops a toast — only
// *transitions* after that (an explicit sign-in or sign-out) do. Without
// this, an admin who's already signed in would get a "Signed in" toast
// on every page refresh even though they didn't just do anything.
let authWatcherReady = false;
whenFbReady().then(() => {
  window.fb.onAuthChange(async (user) => {
    const hadUser = !!adminUser;
    adminUser = user;
    isAdminUser = user ? await window.fb.checkIsAdmin(user.uid) : false;
    // Runs on every auth transition — signing in *and* signing out — so
    // the email/password fields never carry stale info: a signed-in
    // admin doesn't leave their password sitting in the (now hidden)
    // login form, and a signed-out admin doesn't see the previous
    // session's info pre-filled if they land back on this view.
    clearAdminLoginForm();
    renderAdminPanel();

    if (authWatcherReady) {
      if (user && !hadUser) {
        if (isAdminUser) showToast(`Signed in as ${user.email}`, { type: 'success', title: 'Signed In' });
        else showToast(`${user.email} doesn't have admin access.`, { type: 'error', title: 'No Admin Access' });
      } else if (!user && hadUser) {
        showToast('You have been signed out.', { type: 'info', title: 'Signed Out' });
      }
    }
    // First callback = initial session check, so isAdminUser is now
    // known: count this page load as a visitor session (unless it's an
    // admin). logSessionStart() itself only fires once per tab session.
    if (!authWatcherReady && !isAdminUser) window.fb.logSessionStart();
    authWatcherReady = true;
  });
});

// Resets the Admin Sign In form: clears both fields, re-hides the
// password, and clears any leftover error message. See onAuthChange
// above for when this runs.
function clearAdminLoginForm() {
  const emailEl = document.getElementById('admin-email');
  const passEl  = document.getElementById('admin-password');
  const toggleBtn = document.getElementById('admin-password-toggle');
  const errEl   = document.getElementById('admin-login-error');
  if (emailEl) emailEl.value = '';
  if (passEl)  { passEl.value = ''; passEl.type = 'password'; }
  if (toggleBtn) { toggleBtn.innerHTML = icon('eye', 15); toggleBtn.title = toggleBtn.ariaLabel = 'Show password'; }
  if (errEl)   errEl.textContent = '';
}

// Show/hide toggle for a password field — swaps the input's type
// between 'password' and 'text' and updates the eye/eye-off icon to
// match. Reusable so any password field on the site (just this one
// today) can opt in with a single call.
function setupPasswordToggle(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn   = document.getElementById(btnId);
  if (!input || !btn) return;
  btn.innerHTML = icon('eye', 15);
  btn.title = btn.ariaLabel = 'Show password';
  btn.addEventListener('click', () => {
    const nowShowing = input.type === 'password';
    input.type = nowShowing ? 'text' : 'password';
    btn.innerHTML = icon(nowShowing ? 'eyeOff' : 'eye', 15);
    btn.title = btn.ariaLabel = nowShowing ? 'Hide password' : 'Show password';
  });
}
setupPasswordToggle('admin-password', 'admin-password-toggle');

// ── "Back to top" popup for the side panel ──
// #main-panel is the shared ancestor of every scrollable region inside
// it (.location-list's own scroll, and each .panel-view's own scroll
// for views that don't have an inner flex:1 scroller). A single
// capture-phase listener here catches scroll events from whichever one
// is actually scrolling — scroll events don't bubble, but capture-phase
// listeners still fire on ancestors — so one mechanism covers every view
// instead of wiring up a listener per view.
(function setupPanelBackToTop() {
  const mainPanel = document.getElementById('main-panel');
  const btn = document.getElementById('panel-back-to-top');
  if (!mainPanel || !btn) return;
  const SHOW_AFTER = 240;
  let scrollTarget = null;

  mainPanel.addEventListener('scroll', (e) => {
    const el = e.target;
    if (el === mainPanel) return; // main-panel itself never scrolls (overflow:hidden)
    if (el.scrollTop > SHOW_AFTER) {
      scrollTarget = el;
      btn.classList.add('visible');
    } else if (el === scrollTarget) {
      btn.classList.remove('visible');
    }
  }, true);

  btn.addEventListener('click', () => {
    if (scrollTarget) scrollTarget.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();

function renderAdminPanel() {
  const loginView   = document.getElementById('admin-login-view');
  const dashView    = document.getElementById('admin-dashboard-view');
  const notAdminMsg = document.getElementById('admin-not-admin-msg');
  const editor      = document.getElementById('admin-editor');

  if (currentBldLoc) renderBuildingPhoto(currentBldLoc);
  if (currentRoomData) {
    renderRoomPhoto(currentRoomData);
    const roomEditBtn = document.getElementById('room-detail-edit-btn');
    if (roomEditBtn) roomEditBtn.classList.toggle('hidden', !isAdminUser);
  }
  if (currentInfoLoc) {
    renderGallery(currentInfoLoc);
    const infoEditBtn = document.getElementById('info-edit-btn');
    if (infoEditBtn) infoEditBtn.classList.toggle('hidden', !isAdminUser);
    const info3dBadge = document.getElementById('info-3d-badge');
    if (info3dBadge) info3dBadge.style.display = (isAdminUser && currentInfoLoc.model3d) ? 'inline-flex' : 'none';
  }
  const aboutEditBtn = document.getElementById('about-edit-btn');
  if (aboutEditBtn) aboutEditBtn.classList.toggle('hidden', !isAdminUser);
  if (!isAdminUser && aboutEditing) exitAboutEditMode();
  buildList();
  // Room-list edit-shortcut buttons in the building view pick up the new
  // isAdminUser state next time that list is rendered (opening/reopening
  // the building) rather than here, so signing in doesn't yank the camera
  // back to the floor-plan flyTo inside showBuildingView().

  if (!isAdminUser) {
    pickTarget = null;
    nodePickTarget = null;
    document.getElementById('admin-pick-banner').classList.add('hidden');
    document.getElementById('admin-coord-readout').classList.add('hidden');
    setAdminGraphOverlayVisible(false);
    setAdminEdgeOverlayVisible(false);
    // Unlike the node/edge overlays above (admin-only editing aids), 3D
    // models are a public-facing feature — the toggle in the admin panel
    // is just a "declutter while I edit" convenience for whoever's signed
    // in, so it shouldn't leak into what a signed-out visitor sees.
    setModels3DVisible(true);
  }
  document.getElementById('rail-refresh-map').classList.toggle('hidden', !isAdminUser);

  if (!adminUser) {
    loginView.classList.remove('hidden');
    dashView.classList.add('hidden');
    return;
  }
  loginView.classList.add('hidden');
  dashView.classList.remove('hidden');
  document.getElementById('admin-email-label').textContent = adminUser.email;

  if (!isAdminUser) {
    notAdminMsg.classList.remove('hidden');
    editor.classList.add('hidden');
    return;
  }
  notAdminMsg.classList.add('hidden');
  editor.classList.remove('hidden');
  renderAdminBuildings();
  renderAdminRoomBldOptions();
  renderAdminNodes();
  renderAdminEdges();
  renderAdminLog();
  renderAdminGraphOverlay();
  renderAdminEdgeOverlay();
  // Respect whatever the admin last set with the Nodes/Edges toggle
  // buttons, rather than forcing the overlays on every time the panel
  // re-renders (e.g. after every save).
  setAdminGraphOverlayVisible(adminGraphOverlayVisible);
  setAdminEdgeOverlayVisible(adminEdgeOverlayVisible);
}

document.getElementById('rail-admin').addEventListener('click', () => { showView('view-admin'); document.getElementById('main-panel').classList.remove('closed'); });
document.getElementById('back-from-admin').addEventListener('click', () => { showView('view-list'); });

document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
  e.preventDefault(); // this is a real <form> now (for autofill isolation — see map.html), not a page submit
  const email    = document.getElementById('admin-email').value.trim();
  const password = document.getElementById('admin-password').value;
  const errEl    = document.getElementById('admin-login-error');
  errEl.textContent = '';
  try { await window.fb.signIn(email, password); }
  catch (err) {
    const SIGNIN_ERRORS = {
      'auth/invalid-email': 'That doesn’t look like an email address. Check it and try again.',
      'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
      'auth/network-request-failed': 'Couldn’t reach the server. Check your internet connection and try again.'
    };
    errEl.textContent = SIGNIN_ERRORS[err.code] || 'Sign-in failed — check your email and password.';
  }
});
document.getElementById('admin-signout-btn').addEventListener('click', () => window.fb.signOutUser());

// Brief inline "Saved" confirmation shown in a form's error/status slot
// after a successful save, so admins get feedback without the form
// collapsing back to the list. Reuses whatever <div class="admin-error">
// element is passed in; clears itself after a couple seconds.
function flashSaved(el) {
  if (!el) return;
  el.classList.add('admin-saved-msg');
  el.innerHTML = icon('check',12) + ' Saved';
  clearTimeout(el._flashTimer);
  el._flashTimer = setTimeout(() => {
    el.textContent = '';
    el.classList.remove('admin-saved-msg');
  }, 2000);
}

// ---- Buildings (LOCATIONS) --------------------------------------------

let editingBuildingId = null; // a location id, 'new', or null
function renderAdminBuildings() {
  const container = document.getElementById('admin-buildings-list');
  container.innerHTML = '';
  LOCATIONS.forEach(loc => {
    if (editingBuildingId === loc.id) { container.appendChild(buildBuildingForm(loc)); return; }
    const row = document.createElement('div'); row.className = 'admin-item-row';
    row.innerHTML = `<span class="admin-item-row-label">${loc.name} (${loc.id})</span>
      <span class="admin-item-actions">
        <button class="admin-item-btn" data-act="edit">Edit</button>
        <button class="admin-item-btn" data-act="del">Delete</button>
      </span>`;
    row.querySelector('[data-act=edit]').addEventListener('click', () => { editingBuildingId = loc.id; renderAdminBuildings(); });
    row.querySelector('[data-act=del]').addEventListener('click', async () => {
      if (!await customConfirm(`Delete building "${loc.name}"? This does not delete its floor/room data.`, { title: 'Delete Building', iconName: 'trash' })) return;
      await window.fb.deleteLocation(loc.id);
      LOCATIONS = LOCATIONS.filter(l => l.id !== loc.id);
      renderAdminBuildings();
    });
    container.appendChild(row);
  });
  if (editingBuildingId === 'new') container.appendChild(buildBuildingForm(null));
}

function buildBuildingForm(loc) {
  const isNew = !loc;
  const wrap = document.createElement('div'); wrap.className = 'admin-edit-form';
  wrap.innerHTML = `
    ${isNew ? `<label class="admin-field-label" for="f-id">ID</label><input class="admin-input" id="f-id" placeholder="id (e.g. new-building)" />` : ''}
    <label class="admin-field-label" for="f-name">Name</label>
    <input class="admin-input" id="f-name" placeholder="Name" value="${loc?loc.name:''}" />
    <label class="admin-field-label" for="f-category">Type of Building</label>
    <select class="admin-input dir-select" id="f-category">
      ${Object.keys(CATEGORY).map(c => `<option value="${c}" ${loc&&loc.category===c?'selected':''}>${CATEGORY[c].label}</option>`).join('')}
    </select>
    <div class="admin-row-2">
      <div style="flex:1"><label class="admin-field-label" for="f-lng">Longitude</label><input class="admin-input" id="f-lng" type="number" step="any" placeholder="Longitude" value="${loc?loc.coords[0]:''}" /></div>
      <div style="flex:1"><label class="admin-field-label" for="f-lat">Latitude</label><input class="admin-input" id="f-lat" type="number" step="any" placeholder="Latitude" value="${loc?loc.coords[1]:''}" /></div>
    </div>
    <div class="admin-row-2">
      <button type="button" class="admin-item-btn" id="f-pick" style="flex:1">${icon('pin',13)} Pick on Map</button>
      <button type="button" class="admin-item-btn" id="f-view" style="flex:1">${icon('eye',13)} View</button>
    </div>
    <label class="admin-field-label" for="f-desc">Description</label>
    <textarea class="admin-textarea" id="f-desc" placeholder="Description">${loc?loc.desc||'':''}</textarea>
    <label class="admin-field-label" for="f-hours">Hours</label>
    <input class="admin-input" id="f-hours" placeholder="Hours" value="${loc?loc.hours||'':''}" />
    <label class="admin-field-label" for="f-amenities">Amenities</label>
    <textarea class="admin-textarea" id="f-amenities" placeholder="Amenities, one per line">${loc?(loc.amenities||[]).join('\n'):''}</textarea>
    <div class="admin-section-title" style="margin-top:8px;font-size:12px">3D Model</div>
    <label class="admin-field-label" for="f-model3d">Model Path</label>
    <input class="admin-input" id="f-model3d" placeholder="Model path (e.g. models/ab.glb) — leave blank for none" value="${loc?loc.model3d||'':''}" />
    <div class="admin-row-2">
      <div style="flex:1"><label class="admin-field-label" for="f-model-lng">Model Longitude</label><input class="admin-input" id="f-model-lng" type="number" step="any" placeholder="Model longitude" value="${loc&&loc.modelCoords?loc.modelCoords[0]:''}" /></div>
      <div style="flex:1"><label class="admin-field-label" for="f-model-lat">Model Latitude</label><input class="admin-input" id="f-model-lat" type="number" step="any" placeholder="Model latitude" value="${loc&&loc.modelCoords?loc.modelCoords[1]:''}" /></div>
    </div>
    <div class="admin-row-2">
      <button type="button" class="admin-item-btn" id="f-model-pick" style="flex:1">${icon('pin',13)} Pick Model Anchor on Map</button>
      <button type="button" class="admin-item-btn" id="f-model-view" style="flex:1">${icon('eye',13)} View</button>
    </div>
    <div class="admin-row-2">
      <div style="flex:1"><label class="admin-field-label" for="f-model-scale">Scale</label><input class="admin-input" id="f-model-scale" type="number" step="any" placeholder="Scale (default 1)" value="${loc&&loc.modelScale!=null?loc.modelScale:''}" /></div>
      <div style="flex:1"><label class="admin-field-label" for="f-model-altitude">Altitude (m)</label><input class="admin-input" id="f-model-altitude" type="number" step="any" placeholder="Altitude in meters (default 0)" value="${loc&&loc.modelAltitude!=null?loc.modelAltitude:''}" /></div>
    </div>
    <div class="admin-row-3">
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="f-model-rotation-x">Rotate X° (tilt)</label><input class="admin-input" id="f-model-rotation-x" type="number" step="any" placeholder="Tilt X°" value="${loc&&loc.modelRotationX!=null?loc.modelRotationX:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="f-model-rotation-y" title="Positive = clockwise, negative = counterclockwise, viewed from directly above">Rotate Y° (turn)</label><input class="admin-input" id="f-model-rotation-y" type="number" step="any" placeholder="Turn Y°" value="${loc&&loc.modelRotationY!=null?loc.modelRotationY:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="f-model-rotation-z">Rotate Z° (roll)</label><input class="admin-input" id="f-model-rotation-z" type="number" step="any" placeholder="Roll Z°" value="${loc&&(loc.modelRotationZ!=null?loc.modelRotationZ:loc.modelRotation)!=null?(loc.modelRotationZ!=null?loc.modelRotationZ:loc.modelRotation):''}" /></div>
    </div>
    <div class="admin-row-3">
      <label class="admin-check-row" style="margin-bottom:0"><input type="checkbox" id="f-model-flip-x" ${loc&&loc.modelFlipX?'checked':''}/> Flip X</label>
      <label class="admin-check-row" style="margin-bottom:0"><input type="checkbox" id="f-model-flip-y" ${loc&&loc.modelFlipY?'checked':''}/> Flip Y</label>
      <label class="admin-check-row" style="margin-bottom:0"><input type="checkbox" id="f-model-flip-z" ${loc&&loc.modelFlipZ?'checked':''}/> Flip Z</label>
    </div>
    <div class="admin-row-3">
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="f-model-offset-x">Offset X (m)</label><input class="admin-input" id="f-model-offset-x" type="number" step="any" placeholder="Offset X (m)" value="${loc&&loc.modelOffsetX!=null?loc.modelOffsetX:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="f-model-offset-y">Offset Y (m)</label><input class="admin-input" id="f-model-offset-y" type="number" step="any" placeholder="Offset Y (m)" value="${loc&&loc.modelOffsetY!=null?loc.modelOffsetY:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="f-model-offset-z">Offset Z (m)</label><input class="admin-input" id="f-model-offset-z" type="number" step="any" placeholder="Offset Z (m)" value="${loc&&loc.modelOffsetZ!=null?loc.modelOffsetZ:''}" /></div>
    </div>
    <div class="admin-row-2">
      <button class="admin-item-btn admin-item-btn-primary" id="f-save" style="flex:1">Save</button>
      <button class="admin-item-btn" id="f-cancel">Cancel</button>
      ${!isNew ? `<button type="button" class="admin-item-btn admin-add-btn-danger" id="f-delete">${icon('trash',13)} Delete</button>` : ''}
    </div>
    <div class="admin-error" id="f-err"></div>`;
  wrap.querySelector('#f-cancel').addEventListener('click', () => { editingBuildingId = null; renderAdminBuildings(); });
  if (!isNew) {
    wrap.querySelector('#f-delete').addEventListener('click', async () => {
      if (!await customConfirm(`Delete building "${loc.name}"? This does not delete its floor/room data.`, { title: 'Delete Building', iconName: 'trash' })) return;
      await window.fb.deleteLocation(loc.id);
      LOCATIONS = LOCATIONS.filter(l => l.id !== loc.id);
      editingBuildingId = null;
      renderAdminBuildings();
    });
  }
  wrap.querySelector('#f-pick').addEventListener('click', () => armCoordPicker('f-lng', 'f-lat'));
  wrap.querySelector('#f-model-pick').addEventListener('click', () => armCoordPicker('f-model-lng', 'f-model-lat'));
  wrap.querySelector('#f-view').addEventListener('click', () => {
    const lng = parseFloat(wrap.querySelector('#f-lng').value);
    const lat = parseFloat(wrap.querySelector('#f-lat').value);
    const cat = wrap.querySelector('#f-category').value;
    const color = CATEGORY[cat] ? CATEGORY[cat].color : '#4a90d9';
    if (!flyToAdminCoords([lng, lat], color)) wrap.querySelector('#f-err').textContent = 'Enter valid coordinates first (or Pick on Map).';
  });
  wrap.querySelector('#f-model-view').addEventListener('click', () => {
    let lng = parseFloat(wrap.querySelector('#f-model-lng').value);
    let lat = parseFloat(wrap.querySelector('#f-model-lat').value);
    // Same fallback as the save logic below: no model anchor set yet
    // just means it inherits the building's own coords.
    if (isNaN(lng) || isNaN(lat)) {
      lng = parseFloat(wrap.querySelector('#f-lng').value);
      lat = parseFloat(wrap.querySelector('#f-lat').value);
    }
    if (!flyToAdminCoords([lng, lat], '#c9933a')) wrap.querySelector('#f-err').textContent = 'Enter valid coordinates first (or Pick Model Anchor on Map).';
  });
  wrap.querySelector('#f-save').addEventListener('click', async () => {
    const errEl = wrap.querySelector('#f-err');
    const id = isNew ? wrap.querySelector('#f-id').value.trim() : loc.id;
    if (!id) { errEl.textContent = 'id is required'; return; }
    const updated = {
      id,
      name: wrap.querySelector('#f-name').value.trim(),
      category: wrap.querySelector('#f-category').value,
      coords: [parseFloat(wrap.querySelector('#f-lng').value), parseFloat(wrap.querySelector('#f-lat').value)],
      desc: wrap.querySelector('#f-desc').value,
      hours: wrap.querySelector('#f-hours').value,
      amenities: wrap.querySelector('#f-amenities').value.split('\n').map(s=>s.trim()).filter(Boolean),
      photos: loc ? (loc.photos||[]) : []
    };
    const modelPath = wrap.querySelector('#f-model3d').value.trim();
    if (modelPath) {
      const mLng = parseFloat(wrap.querySelector('#f-model-lng').value);
      const mLat = parseFloat(wrap.querySelector('#f-model-lat').value);
      updated.model3d = modelPath;
      updated.modelCoords = (!isNaN(mLng) && !isNaN(mLat)) ? [mLng, mLat] : updated.coords;
      const scaleVal = parseFloat(wrap.querySelector('#f-model-scale').value);
      const rotXVal = parseFloat(wrap.querySelector('#f-model-rotation-x').value);
      const rotYVal = parseFloat(wrap.querySelector('#f-model-rotation-y').value);
      const rotZVal = parseFloat(wrap.querySelector('#f-model-rotation-z').value);
      const altVal = parseFloat(wrap.querySelector('#f-model-altitude').value);
      const offXVal = parseFloat(wrap.querySelector('#f-model-offset-x').value);
      const offYVal = parseFloat(wrap.querySelector('#f-model-offset-y').value);
      const offZVal = parseFloat(wrap.querySelector('#f-model-offset-z').value);
      updated.modelScale = isNaN(scaleVal) ? 1 : scaleVal;
      updated.modelRotationX = isNaN(rotXVal) ? 0 : rotXVal;
      updated.modelRotationY = isNaN(rotYVal) ? 0 : rotYVal;
      updated.modelRotationZ = isNaN(rotZVal) ? 0 : rotZVal;
      updated.modelAltitude = isNaN(altVal) ? 0 : altVal;
      // Fine metre-level nudge on top of the modelCoords/modelAltitude
      // anchor — lets you micro-align a model without re-picking the
      // anchor point. X/Y are horizontal, Z is vertical (same axis as
      // modelAltitude, additive to it).
      updated.modelOffsetX = isNaN(offXVal) ? 0 : offXVal;
      updated.modelOffsetY = isNaN(offYVal) ? 0 : offYVal;
      updated.modelOffsetZ = isNaN(offZVal) ? 0 : offZVal;
      // Mirrors the source model on one or more of its own axes — see
      // the mirror-matrix comment in add3DModelsLayer() for why this is
      // a separate control from modelRotationX/Y/Z rather than folded
      // into it.
      updated.modelFlipX = wrap.querySelector('#f-model-flip-x').checked;
      updated.modelFlipY = wrap.querySelector('#f-model-flip-y').checked;
      updated.modelFlipZ = wrap.querySelector('#f-model-flip-z').checked;
    }
    try {
      await window.fb.saveLocation(updated);
      LOCATIONS = isNew ? [...LOCATIONS, updated] : LOCATIONS.map(l => l.id===id ? updated : l);
      // Stay open after an EDIT (re-editing the same building repeatedly
      // — e.g. nudging a 3D model's position — shouldn't require
      // reopening it every time), but a freshly-added building collapses
      // back to the list like every other "+ Add" flow in this panel.
      editingBuildingId = isNew ? null : id;
      renderAdminBuildings();
      flashSaved(document.getElementById('f-err'));
    } catch (err) { errEl.textContent = 'Save failed: ' + err.message; }
  });
  return wrap;
}
document.getElementById('admin-add-building-btn').addEventListener('click', () => { editingBuildingId = 'new'; renderAdminBuildings(); });

// ---- Rooms (nested in FLOOR_PLANS) -------------------------------------

// Every location can be picked here, not just ones that already have a
// floor plan — that's what lets an admin add the very first floor/room
// to a building that doesn't have any yet.
function renderAdminRoomBldOptions() {
  const sel = document.getElementById('admin-room-bld-select');
  const prev = sel.value;
  sel.innerHTML = LOCATIONS.map(loc => `<option value="${loc.id}">${escapeHtml(loc.name)}</option>`).join('');
  if (prev && LOCATIONS.some(l => l.id === prev)) sel.value = prev;
  renderAdminFloorOptions();
}
function renderAdminFloorOptions() {
  const bldId = document.getElementById('admin-room-bld-select').value;
  const sel = document.getElementById('admin-room-floor-select');
  const plan = FLOOR_PLANS[bldId];
  const prev = sel.value;
  sel.innerHTML = plan ? plan.floors.map((f,i) => `<option value="${i}">${f.label}</option>`).join('') : '';
  if (plan && prev !== '' && plan.floors[prev]) sel.value = prev;
  const hasFloor = !!(plan && plan.floors.length && sel.value !== '');
  document.getElementById('admin-add-room-btn').classList.toggle('hidden', !hasFloor);
  document.getElementById('admin-edit-floor-btn').classList.toggle('hidden', !hasFloor);
  document.getElementById('admin-delete-floor-btn').classList.toggle('hidden', !hasFloor);
  document.getElementById('admin-delete-floorplan-btn').classList.toggle('hidden', !plan);
  editingFloor = null;
  renderAdminFloorFormSlot();
  renderAdminRooms();
}
document.getElementById('admin-room-bld-select').addEventListener('change', renderAdminFloorOptions);
// If the floor editor is open when the Floor dropdown changes, follow
// it to the newly selected floor instead of leaving the old floor's
// fields on screen — previously switching from "1st Floor" to "2nd
// Floor" while editing left the 1st Floor's form (and Save target)
// showing, which silently saved changes to the wrong floor.
document.getElementById('admin-room-floor-select').addEventListener('change', () => {
  renderAdminRooms();
  if (typeof editingFloor === 'number') {
    editingFloor = parseInt(document.getElementById('admin-room-floor-select').value, 10);
    resetAllFloorLayers(); // drop any isolated floor preview from the floor we're leaving
    renderAdminFloorFormSlot();
  }
});
document.getElementById('admin-delete-floorplan-btn').addEventListener('click', async () => {
  const bldId = document.getElementById('admin-room-bld-select').value;
  const plan = FLOOR_PLANS[bldId];
  if (!plan) return;
  if (!await customConfirm(
    `Delete the entire floor plan for "${plan.name || bldId}"? This removes all its floors/rooms from Firestore. ` +
    `The location itself (its pin, description, hours) is not affected — it'll just open as a plain popup afterward, ` +
    `like any other facility without a floor plan.`,
    { title: 'Delete Floor Plan', iconName: 'trash' }
  )) return;
  try {
    await window.fb.deleteBuilding(bldId);
    delete FLOOR_PLANS[bldId];
    renderAdminFloorOptions();
    buildList();
  } catch (err) { console.error('Delete failed:', err); await customAlert('We couldn’t delete that. ' + friendlyError(err), { title: 'Delete Failed', danger: true }); }
});

// ---- Floors --------------------------------------------------------------

let editingFloor = null; // true while "add floor" is open, a floor index while editing an existing floor's label/3D model, or null
function renderAdminFloorFormSlot() {
  const slot = document.getElementById('admin-floor-form-wrap');
  slot.innerHTML = '';
  if (editingFloor === true) { slot.appendChild(buildFloorForm(null)); return; }
  if (typeof editingFloor === 'number') {
    const bldId = document.getElementById('admin-room-bld-select').value;
    const plan = FLOOR_PLANS[bldId];
    const floor = plan && plan.floors[editingFloor];
    if (floor) slot.appendChild(buildFloorForm(floor, editingFloor));
  }
}
// floor is null when adding a brand-new floor (label only); passing an
// existing floor object switches this into edit mode, which also
// exposes that floor's own 3D model placement — the same field set as
// a building's model3d block (see buildBuildingForm above), so a
// floor's interior can be modeled and positioned independently of the
// building shell it belongs to.
function buildFloorForm(floor, floorIdx) {
  const bldId = document.getElementById('admin-room-bld-select').value;
  const isNew = !floor;
  const wrap = document.createElement('div'); wrap.className = 'admin-edit-form';
  wrap.innerHTML = `
    <input class="admin-input" id="ff-label" placeholder="Floor name (e.g. 4th Floor)" value="${floor?floor.label:''}" />
    ${!isNew ? `
    <div class="admin-section-title" style="margin-top:8px;font-size:12px">Floor 3D Model</div>
    <label class="admin-field-label" for="ff-model3d">Model Path</label>
    <input class="admin-input" id="ff-model3d" placeholder="Model path (e.g. models/ab-2f.glb) — leave blank to reuse the building shell" value="${floor.model3d||''}" />
    <div class="admin-row-2">
      <div style="flex:1"><label class="admin-field-label" for="ff-model-scale">Scale</label><input class="admin-input" id="ff-model-scale" type="number" step="any" placeholder="Scale (default: building's)" value="${floor.modelScale!=null?floor.modelScale:''}" /></div>
      <div style="flex:1"><label class="admin-field-label" for="ff-model-altitude">Altitude (m)</label><input class="admin-input" id="ff-model-altitude" type="number" step="any" placeholder="Altitude in meters (default 0)" value="${floor.modelAltitude!=null?floor.modelAltitude:''}" /></div>
    </div>
    <div class="admin-row-3">
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="ff-model-rotation-x">Rotate X° (tilt)</label><input class="admin-input" id="ff-model-rotation-x" type="number" step="any" placeholder="default: building's" value="${floor.modelRotationX!=null?floor.modelRotationX:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="ff-model-rotation-y" title="Positive = clockwise, negative = counterclockwise, viewed from directly above">Rotate Y° (turn)</label><input class="admin-input" id="ff-model-rotation-y" type="number" step="any" placeholder="default: building's" value="${floor.modelRotationY!=null?floor.modelRotationY:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="ff-model-rotation-z">Rotate Z° (roll)</label><input class="admin-input" id="ff-model-rotation-z" type="number" step="any" placeholder="default: building's" value="${floor.modelRotationZ!=null?floor.modelRotationZ:''}" /></div>
    </div>
    <div class="admin-row-3">
      <label class="admin-check-row" style="margin-bottom:0"><input type="checkbox" id="ff-model-flip-x" ${floor.modelFlipX?'checked':''}/> Flip X</label>
      <label class="admin-check-row" style="margin-bottom:0"><input type="checkbox" id="ff-model-flip-y" ${floor.modelFlipY?'checked':''}/> Flip Y</label>
      <label class="admin-check-row" style="margin-bottom:0"><input type="checkbox" id="ff-model-flip-z" ${floor.modelFlipZ?'checked':''}/> Flip Z</label>
    </div>
    <div class="admin-row-3">
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="ff-model-offset-x">Offset X (m)</label><input class="admin-input" id="ff-model-offset-x" type="number" step="any" placeholder="default: building's" value="${floor.modelOffsetX!=null?floor.modelOffsetX:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="ff-model-offset-y">Offset Y (m)</label><input class="admin-input" id="ff-model-offset-y" type="number" step="any" placeholder="default: building's" value="${floor.modelOffsetY!=null?floor.modelOffsetY:''}" /></div>
      <div style="flex:1;min-width:0"><label class="admin-field-label" for="ff-model-offset-z">Offset Z (m)</label><input class="admin-input" id="ff-model-offset-z" type="number" step="any" placeholder="Offset Z (m)" value="${floor.modelOffsetZ!=null?floor.modelOffsetZ:''}" /></div>
    </div>
    <div style="font-size:11px;color:var(--text-faint);margin:2px 0 4px">Model anchor (longitude/latitude) reuses the building's own — leave path blank to just fall back to the building shell for this floor.</div>
    ${floor.model3d ? `<button type="button" class="admin-item-btn" id="ff-preview-btn" style="width:100%;margin-bottom:8px">${icon('eye',13)} Preview This Floor on Map</button>` : ''}
    ` : ''}
    <div class="admin-row-2">
      <button class="admin-item-btn admin-item-btn-primary" id="ff-save" style="flex:1">Save</button>
      <button class="admin-item-btn" id="ff-cancel">Cancel</button>
    </div>
    <div class="admin-error" id="ff-err"></div>`;
  // Isolates just this floor's model on the map (shell + every other
  // floor hidden) and flies the camera to it, so an admin can inspect
  // a newly uploaded floor model without walking through the regular
  // room-click flow (which stacks floors from the ground up instead
  // of isolating one). resetAllFloorLayers() on cancel/save below
  // returns to the normal shell view so this doesn't stick around
  // after the admin leaves the floor editor.
  const previewBtn = wrap.querySelector('#ff-preview-btn');
  if (previewBtn) previewBtn.addEventListener('click', () => {
    previewFloorOnly(bldId, floorIdx);
    const bldLoc = LOCATIONS.find(l => l.id === bldId);
    const anchor = floor.modelCoords || (bldLoc && bldLoc.modelCoords) || (bldLoc && bldLoc.coords);
    if (anchor) map.flyTo({ center: anchor, zoom: 19.5, pitch: 60, bearing: DEFAULT_BEARING, duration: 1000, essential: true, easing: CAMERA_EASE });
  });
  wrap.querySelector('#ff-cancel').addEventListener('click', () => { editingFloor = null; resetAllFloorLayers(); renderAdminFloorFormSlot(); });
  wrap.querySelector('#ff-save').addEventListener('click', async () => {
    const errEl = wrap.querySelector('#ff-err');
    const label = wrap.querySelector('#ff-label').value.trim();
    if (!label) { errEl.textContent = 'Floor name is required'; return; }
    const loc = LOCATIONS.find(l => l.id === bldId);
    // Buildings without any floor plan yet don't have a FLOOR_PLANS
    // entry at all — create one on the fly so the first floor has
    // somewhere to live.
    const plan = FLOOR_PLANS[bldId] || (FLOOR_PLANS[bldId] = { name: loc ? loc.name : bldId, floors: [] });
    if (isNew) {
      plan.floors.push({ label, rooms: [] });
    } else {
      const target = plan.floors[floorIdx];
      target.label = label;
      const modelPath = wrap.querySelector('#ff-model3d').value.trim();
      if (modelPath) {
        target.model3d = modelPath;
        const scaleVal = parseFloat(wrap.querySelector('#ff-model-scale').value);
        const altVal = parseFloat(wrap.querySelector('#ff-model-altitude').value);
        const rotXVal = parseFloat(wrap.querySelector('#ff-model-rotation-x').value);
        const rotYVal = parseFloat(wrap.querySelector('#ff-model-rotation-y').value);
        const rotZVal = parseFloat(wrap.querySelector('#ff-model-rotation-z').value);
        const offXVal = parseFloat(wrap.querySelector('#ff-model-offset-x').value);
        const offYVal = parseFloat(wrap.querySelector('#ff-model-offset-y').value);
        const offZVal = parseFloat(wrap.querySelector('#ff-model-offset-z').value);
        // Blank = "inherit the building's" for everything except
        // altitude/offsetZ (default 0) and the flip checkboxes
        // (default off) — model3d/add3DModelsLayer() applies the same
        // building fallback for whichever of these come back NaN/undefined.
        if (!isNaN(scaleVal)) target.modelScale = scaleVal; else delete target.modelScale;
        target.modelAltitude = isNaN(altVal) ? 0 : altVal;
        if (!isNaN(rotXVal)) target.modelRotationX = rotXVal; else delete target.modelRotationX;
        if (!isNaN(rotYVal)) target.modelRotationY = rotYVal; else delete target.modelRotationY;
        if (!isNaN(rotZVal)) target.modelRotationZ = rotZVal; else delete target.modelRotationZ;
        target.modelOffsetX = isNaN(offXVal) ? undefined : offXVal; if (target.modelOffsetX===undefined) delete target.modelOffsetX;
        target.modelOffsetY = isNaN(offYVal) ? undefined : offYVal; if (target.modelOffsetY===undefined) delete target.modelOffsetY;
        target.modelOffsetZ = isNaN(offZVal) ? 0 : offZVal;
        target.modelFlipX = wrap.querySelector('#ff-model-flip-x').checked;
        target.modelFlipY = wrap.querySelector('#ff-model-flip-y').checked;
        target.modelFlipZ = wrap.querySelector('#ff-model-flip-z').checked;
      } else {
        delete target.model3d; delete target.modelScale; delete target.modelAltitude;
        delete target.modelRotationX; delete target.modelRotationY; delete target.modelRotationZ;
        delete target.modelOffsetX; delete target.modelOffsetY; delete target.modelOffsetZ;
        delete target.modelFlipX; delete target.modelFlipY; delete target.modelFlipZ;
      }
    }
    try {
      await window.fb.saveBuilding(bldId, plan);
      const newFloorIdx = isNew ? plan.floors.length - 1 : floorIdx;
      editingFloor = null;
      renderAdminFloorOptions();
      document.getElementById('admin-room-floor-select').value = String(newFloorIdx);
      renderAdminRooms();
      buildList();
      // Floor model paths/placement changed — rebuild the 3D layer so
      // the new/updated floor model actually loads (or the old one is
      // dropped) without needing a full page refresh.
      resetAllFloorLayers();
      refreshMapData();
    } catch (err) { errEl.textContent = 'Save failed: ' + err.message; }
  });
  return wrap;
}
document.getElementById('admin-add-floor-btn').addEventListener('click', () => { editingFloor = true; renderAdminFloorFormSlot(); });
document.getElementById('admin-edit-floor-btn').addEventListener('click', () => {
  const floorIdx = parseInt(document.getElementById('admin-room-floor-select').value, 10);
  if (isNaN(floorIdx)) return;
  editingFloor = floorIdx;
  renderAdminFloorFormSlot();
});
document.getElementById('admin-delete-floor-btn').addEventListener('click', async () => {
  const bldId = document.getElementById('admin-room-bld-select').value;
  const plan = FLOOR_PLANS[bldId];
  const floorIdx = parseInt(document.getElementById('admin-room-floor-select').value, 10);
  if (!plan || isNaN(floorIdx) || !plan.floors[floorIdx]) return;
  const floor = plan.floors[floorIdx];
  if (!await customConfirm(`Delete "${floor.label}" and all ${floor.rooms.length} room(s) on it?`, { title: 'Delete Floor', iconName: 'trash' })) return;
  plan.floors.splice(floorIdx, 1);
  try {
    await window.fb.saveBuilding(bldId, plan);
    renderAdminFloorOptions();
    buildList();
  } catch (err) { console.error('Delete failed:', err); await customAlert('We couldn’t delete that. ' + friendlyError(err), { title: 'Delete Failed', danger: true }); }
});

// Small pill in the admin room list: whether this room can actually be
// routed to, so offices that still need a path node are easy to spot.
function roomRouteTagHtml(room) {
  const s = roomRouteStatus(room);
  const text = s === 'ok' ? 'Routed' : s === 'no-node' ? 'No path node' : 'Node not connected';
  return ` <span class="admin-node-level-tag admin-room-route-tag admin-room-route-${s}">${text}</span>`;
}
let editingRoomIdx = null; // index within the floor's rooms array, 'new', or null
function renderAdminRooms() {
  const container = document.getElementById('admin-rooms-list');
  container.innerHTML = '';
  const bldId = document.getElementById('admin-room-bld-select').value;
  const floorIdx = parseInt(document.getElementById('admin-room-floor-select').value, 10);
  const plan = FLOOR_PLANS[bldId];
  if (!plan || isNaN(floorIdx) || !plan.floors[floorIdx]) return;
  const floor = plan.floors[floorIdx];
  floor.rooms.forEach((room, idx) => {
    if (editingRoomIdx === idx) { container.appendChild(buildRoomForm(bldId, floorIdx, idx, room)); return; }
    const row = document.createElement('div'); row.className = 'admin-item-row';
    const routeTag = room.accessible===false ? '' : roomRouteTagHtml(room);
    row.innerHTML = `<span class="admin-item-row-label">${room.label}${room.accessible===false?' (restricted)':''}${routeTag}</span>
      <span class="admin-item-actions">
        <button class="admin-item-btn" data-act="edit">Edit</button>
        <button class="admin-item-btn" data-act="del">Delete</button>
      </span>`;
    row.querySelector('[data-act=edit]').addEventListener('click', () => { editingRoomIdx = idx; renderAdminRooms(); });
    row.querySelector('[data-act=del]').addEventListener('click', async () => {
      if (!await customConfirm(`Delete room "${room.label}"?`, { title: 'Delete Room', iconName: 'trash' })) return;
      floor.rooms.splice(idx, 1);
      await window.fb.saveBuilding(bldId, plan);
      renderAdminRooms();
    });
    container.appendChild(row);
  });
  if (editingRoomIdx === 'new') container.appendChild(buildRoomForm(bldId, floorIdx, null, null));
}

function buildRoomForm(bldId, floorIdx, idx, room) {
  const isNew = !room;
  const wrap = document.createElement('div'); wrap.className = 'admin-edit-form';
  // Routing link: the room <-> node link is now made from the Graph Nodes
  // tab (add/edit a node, then pick "Room this node serves"). The room
  // form only displays the result, so there is one place to set it.
  const plan = FLOOR_PLANS[bldId];
  const floor = plan && plan.floors[floorIdx];
  const linkedNode = room && room.entryNodeId ? GRAPH_NODES.find(n => n.id === room.entryNodeId) : null;
  const routeStatus = room ? roomRouteStatus(room) : 'no-node';
  const linkInfoHtml = isNew
    ? 'Save this room first, then add a node for it under <strong>Graph Nodes</strong> (pick this room in “Room this node serves”) and connect it with an edge.'
    : linkedNode
      ? `Linked node: <strong>${escapeHtml(linkedNode.label)}</strong> (${escapeHtml(linkedNode.id)}) — ${routeStatus === 'ok' ? 'connected, directions work.' : 'not connected to any edge yet, add one under Graph Edges.'}`
      : 'No node linked yet. Under <strong>Graph Nodes</strong>, add a node and pick this room in “Room this node serves”, then connect it with an edge.';
  wrap.innerHTML = `
    <label class="admin-field-label" for="rf-label">Room Name</label>
    <input class="admin-input" id="rf-label" placeholder="Room name" value="${room?room.label:''}" />
    <label class="admin-field-label" for="rf-color">Color (hex)</label>
    <input class="admin-input" id="rf-color" placeholder="Color (hex)" value="${room?room.color:'#3a8fc9'}" />
    <label class="admin-field-label" for="rf-desc">Description</label>
    <textarea class="admin-textarea" id="rf-desc" placeholder="Description">${room?room.desc||'':''}</textarea>
    <label class="admin-field-label" for="rf-schedule">Hours &amp; Schedule</label>
    <input class="admin-input" id="rf-schedule" placeholder="Hours & schedule" value="${room?room.schedule||'':''}" />
    <label class="admin-field-label" for="rf-amenities">Amenities</label>
    <textarea class="admin-textarea" id="rf-amenities" placeholder="Amenities, one per line">${room?(room.amenities||[]).join('\n'):''}</textarea>
    <label class="admin-check-row"><input type="checkbox" id="rf-accessible" ${!room||room.accessible!==false?'checked':''}/> Accessible (interactable)</label>
    <div class="admin-inline-node-note" id="rf-node-link-info">${linkInfoHtml}</div>
    <div class="admin-row-2">
      <button class="admin-item-btn admin-item-btn-primary" id="rf-save" style="flex:1">Save</button>
      <button class="admin-item-btn" id="rf-cancel">Cancel</button>
      ${!isNew ? `<button type="button" class="admin-item-btn admin-add-btn-danger" id="rf-delete">${icon('trash',13)} Delete</button>` : ''}
    </div>
    <div class="admin-error" id="rf-err"></div>`;
  wrap.querySelector('#rf-cancel').addEventListener('click', () => { editingRoomIdx = null; renderAdminRooms(); });
  if (!isNew) {
    wrap.querySelector('#rf-delete').addEventListener('click', async () => {
      if (!await customConfirm(`Delete room "${room.label}"?`, { title: 'Delete Room', iconName: 'trash' })) return;
      const plan = FLOOR_PLANS[bldId];
      plan.floors[floorIdx].rooms.splice(idx, 1);
      await window.fb.saveBuilding(bldId, plan);
      editingRoomIdx = null;
      renderAdminRooms();
    });
  }
  wrap.querySelector('#rf-save').addEventListener('click', async () => {
    const errEl = wrap.querySelector('#rf-err');
    // Start from the existing room so fields this form doesn't edit
    // (entryNodeId set from Graph Nodes, photo, photoPos...) survive a save.
    const updated = {
      ...(room || {}),
      color: wrap.querySelector('#rf-color').value.trim(),
      label: wrap.querySelector('#rf-label').value.trim(),
      desc: wrap.querySelector('#rf-desc').value,
      schedule: wrap.querySelector('#rf-schedule').value,
      amenities: wrap.querySelector('#rf-amenities').value.split('\n').map(s=>s.trim()).filter(Boolean),
      personnel: room ? (room.personnel||[]) : []
    };
    if (!wrap.querySelector('#rf-accessible').checked) updated.accessible = false; else delete updated.accessible;
    const savePlan = FLOOR_PLANS[bldId];
    const saveFloor = savePlan.floors[floorIdx];
    try {
      if (isNew) saveFloor.rooms.push(updated); else saveFloor.rooms[idx] = updated;
      await window.fb.saveBuilding(bldId, savePlan);
      // Stay open after an EDIT, but a freshly-added room collapses back
      // to the list, like every other "+ Add" flow in this panel.
      editingRoomIdx = isNew ? null : idx;
      renderAdminRooms();
      flashSaved(document.getElementById('rf-err'));
    } catch (err) { errEl.textContent = 'Save failed: ' + err.message; }
  });
  return wrap;
}
document.getElementById('admin-add-room-btn').addEventListener('click', () => { editingRoomIdx = 'new'; renderAdminRooms(); });

// ---- Graph nodes --------------------------------------------------------

let editingNodeId = null; // a node id, 'new', or null

// Shared by both node-deletion entry points below (the list row's Delete
// button and the edit form's Delete button) — deletes the node, and if any
// edges reference it, offers to delete those too so the graph doesn't end
// up with edges pointing at a node that no longer exists.
async function deleteNodeWithEdgesConfirm(node) {
  const served = roomsServedByNode(node.id);
  const servedWarn = served.length ? ` It is the entry point for ${served.join(', ')}, which will fall back to building-level directions.` : '';
  if (!await customConfirm(`Delete node "${node.label}"? Any edges using it will stop working.${servedWarn}`, { title: 'Delete Node', iconName: 'trash' })) return false;
  const connectedEdges = GRAPH_EDGES.filter(e => e[0] === node.id || e[1] === node.id);
  let deleteEdgesToo = false;
  if (connectedEdges.length) {
    const n = connectedEdges.length;
    deleteEdgesToo = await customConfirm(
      `This node has ${n} connected edge${n===1?'':'s'}. Delete ${n===1?'it':'them'} too?`,
      { title: 'Delete Connected Edges?', iconName: 'trash' }
    );
  }
  await window.fb.deleteGraphNode(node.id);
  GRAPH_NODES = GRAPH_NODES.filter(n => n.id !== node.id);
  if (deleteEdgesToo) {
    await Promise.all(connectedEdges.map(([from, to]) => window.fb.deleteGraphEdge(from, to)));
    const deletedKeys = new Set(connectedEdges.map(([from, to]) => `${from}__${to}`));
    GRAPH_EDGES = GRAPH_EDGES.filter(e => !deletedKeys.has(`${e[0]}__${e[1]}`));
  }
  return true;
}
// Labels ("Room (Floor)") of every room whose Indoor Entry Node is this node.
function roomsServedByNode(nodeId) {
  const out = [];
  Object.values(FLOOR_PLANS).forEach(plan => plan.floors.forEach(floor => (floor.rooms || []).forEach(room => {
    if (room.entryNodeId === nodeId) out.push(`${room.label} (${floor.label})`);
  })));
  return out;
}
// Same walk as roomsServedByNode(), but returns where each room lives so
// the node form can pre-select it and save the link back to the building.
function roomRefsServedByNode(nodeId) {
  const out = [];
  Object.entries(FLOOR_PLANS).forEach(([bldId, plan]) => (plan.floors || []).forEach((floor, floorIdx) => (floor.rooms || []).forEach((room, roomIdx) => {
    if (room.entryNodeId === nodeId) out.push({ bldId, floorIdx, roomIdx, room, floor, plan });
  })));
  return out;
}
// <optgroup>s of every room, grouped by building + floor, for the node form's
// "Room this node serves" select. value = "bldId|floorIdx|roomIdx".
function roomPickerOptionsHtml(selectedKey) {
  return Object.entries(FLOOR_PLANS).map(([bldId, plan]) =>
    (plan.floors || []).map((floor, floorIdx) => {
      const rooms = (floor.rooms || []).map((room, roomIdx) => {
        const key = `${bldId}|${floorIdx}|${roomIdx}`;
        const other = room.entryNodeId ? GRAPH_NODES.find(n => n.id === room.entryNodeId) : null;
        const note = other ? ` · linked to ${other.label}` : '';
        return `<option value="${escapeHtml(key)}" ${key===selectedKey?'selected':''}>${escapeHtml(room.label)}${escapeHtml(note)}</option>`;
      }).join('');
      return rooms ? `<optgroup label="${escapeHtml(plan.name || bldId)} — ${escapeHtml(floor.label)}">${rooms}</optgroup>` : '';
    }).join('')
  ).join('');
}
// Renders one node's row (used for every group below).
function renderNodeRow(container, node) {
  if (editingNodeId === node.id) { container.appendChild(buildNodeForm(node)); return; }
  const row = document.createElement('div'); row.className = 'admin-item-row';
  const served = roomsServedByNode(node.id);
  const linkedLoc = node.locationId ? LOCATIONS.find(l => l.id === node.locationId) : null;
  const locTag = node.locationId ? ` <span class="admin-node-level-tag admin-node-location-tag" title="Entrance node for this building/facility">${escapeHtml(linkedLoc ? linkedLoc.name : node.locationId + ' (missing)')}</span>` : '';
  const roomTag = served.length ? ` <span class="admin-node-level-tag admin-node-room-tag" title="${escapeHtml(served.join(', '))}">${escapeHtml(served.length === 1 ? served[0] : served.length + ' rooms')}</span>` : '';
  row.innerHTML = `<span class="admin-item-row-label">${node.label} (${node.id})${node.level&&node.level!=='Ground'?` <span class="admin-node-level-tag">${node.level}</span>`:''}${node.pathOnly?` <span class="admin-node-level-tag admin-node-pathonly-tag">Path Only</span>`:''}${locTag}${roomTag}</span>
    <span class="admin-item-actions">
      <button class="admin-item-btn" data-act="view" title="Move camera to this node">${icon('eye',12)} View</button>
      <button class="admin-item-btn" data-act="edit">Edit</button>
      <button class="admin-item-btn" data-act="del">Delete</button>
    </span>`;
  row.querySelector('[data-act=view]').addEventListener('click', () => flyToAdminNode(node));
  row.querySelector('[data-act=edit]').addEventListener('click', () => { editingNodeId = node.id; renderAdminNodes(); });
  row.querySelector('[data-act=del]').addEventListener('click', async () => {
    if (!await deleteNodeWithEdgesConfirm(node)) return;
    renderAdminNodes();
    renderAdminGraphOverlay();
    renderAdminEdgeOverlay();
  });
  container.appendChild(row);
}
// Building/entrance nodes and pure walkway waypoints (pathOnly:true)
// used to render interleaved in whatever order Firestore returned
// them, which made it hard to scan either set on its own — split them
// into two labeled groups instead. Nodes flagged pathOnly are pure
// walkway waypoints — see the comment above selectableGraphNodes().
// Text typed into the nodes filter box (see admin-nodes-filter in
// map.html) — matched case-insensitively against label and id.
let nodeFilterText = '';
function nodeMatchesFilter(n) {
  if (!nodeFilterText) return true;
  if (editingNodeId === n.id) return true; // never hide the row currently open for editing
  const f = nodeFilterText.trim().toLowerCase();
  return n.label.toLowerCase().includes(f) || n.id.toLowerCase().includes(f);
}
function renderAdminNodes() {
  const container = document.getElementById('admin-nodes-list');
  container.innerHTML = '';
  const isRoomNode = n => n.pathOnly && roomsServedByNode(n.id).length > 0;
  const buildingNodes = GRAPH_NODES.filter(n => !n.pathOnly).filter(nodeMatchesFilter);
  const roomNodes = GRAPH_NODES.filter(isRoomNode).filter(nodeMatchesFilter);
  const pathNodes = GRAPH_NODES.filter(n => n.pathOnly && !isRoomNode(n)).filter(nodeMatchesFilter);
  if (buildingNodes.length) {
    const label = document.createElement('div'); label.className = 'admin-node-group-label';
    label.textContent = 'Building / Entrance Nodes';
    container.appendChild(label);
    buildingNodes.forEach(node => renderNodeRow(container, node));
  }
  if (roomNodes.length) {
    const label = document.createElement('div'); label.className = 'admin-node-group-label';
    label.textContent = 'Room / Office Entry Nodes';
    container.appendChild(label);
    roomNodes.forEach(node => renderNodeRow(container, node));
  }
  if (pathNodes.length) {
    const label = document.createElement('div'); label.className = 'admin-node-group-label';
    label.textContent = 'Path-Only Nodes (walkway waypoints)';
    container.appendChild(label);
    pathNodes.forEach(node => renderNodeRow(container, node));
  }
  if (editingNodeId === 'new') container.appendChild(buildNodeForm(null));
}
function buildNodeForm(node) {
  const isNew = !node;
  const wrap = document.createElement('div'); wrap.className = 'admin-edit-form';
  // Stable id so a map-marker click can scroll straight to this exact
  // node's form (see highlightNodeForm()) instead of just the list.
  wrap.id = `node-form-${isNew ? 'new' : node.id}`;
  // Existing level names, offered as a datalist so admins reuse the same
  // spelling ("Underpass" vs "underpass") instead of accidentally
  // splitting one level into two because of a typo.
  const knownLevels = [...new Set(GRAPH_NODES.map(n => n.level || 'Ground'))];
  const servedRefs = node ? roomRefsServedByNode(node.id) : [];
  const selectedRoomKey = servedRefs.length ? `${servedRefs[0].bldId}|${servedRefs[0].floorIdx}|${servedRefs[0].roomIdx}` : '';
  wrap.innerHTML = `
    ${isNew ? `<label class="admin-field-label" for="nf-id">ID</label><input class="admin-input" id="nf-id" placeholder="id (e.g. new-node)" />` : ''}
    <label class="admin-field-label" for="nf-label">Label</label>
    <input class="admin-input" id="nf-label" placeholder="Label" value="${node?node.label:''}" />
    <label class="admin-field-label" for="nf-level">Level</label>
    <input class="admin-input" id="nf-level" list="nf-level-options" placeholder="Level (e.g. Ground, Underpass, 2nd Floor Bridge)" value="${node&&node.level?node.level:'Ground'}" />
    <datalist id="nf-level-options">${knownLevels.map(l => `<option value="${l}"></option>`).join('')}</datalist>
    <div class="admin-row-2">
      <div style="flex:1"><label class="admin-field-label" for="nf-lng">Longitude</label><input class="admin-input" id="nf-lng" type="number" step="any" placeholder="Longitude" value="${node?node.coords[0]:''}" /></div>
      <div style="flex:1"><label class="admin-field-label" for="nf-lat">Latitude</label><input class="admin-input" id="nf-lat" type="number" step="any" placeholder="Latitude" value="${node?node.coords[1]:''}" /></div>
    </div>
    <label class="admin-field-label" for="nf-altitude">Altitude (m)</label>
    <input class="admin-input" id="nf-altitude" type="number" step="any" placeholder="Altitude in meters (default 0) — e.g. one flight of stairs ≈ 4m" value="${node&&node.altitude!=null?node.altitude:''}" />
    <label class="admin-field-label" for="nf-labelheight">Name box height (m)</label>
    <input class="admin-input" id="nf-labelheight" type="number" step="any" min="0" placeholder="Meters the name box floats above ground (default 0) — raise it above the 3D model" value="${node&&node.labelHeight!=null?node.labelHeight:''}" />
    <label class="admin-field-label" for="nf-location">Building / Facility <span style="font-weight:400;text-transform:none;letter-spacing:0">(the entrance this node represents)</span></label>
    <select class="admin-input dir-select" id="nf-location"><option value="">— None (walkway or room node) —</option>${LOCATIONS.map(l => `<option value="${l.id}" ${node&&node.locationId===l.id?'selected':''}>${escapeHtml(l.name)}</option>`).join('')}</select>
    <label class="admin-field-label" for="nf-room">Room this node serves <span style="font-weight:400;text-transform:none;letter-spacing:0">(the room's entry point for room-to-room directions)</span></label>
    <select class="admin-input dir-select" id="nf-room"><option value="">— None (not a room node) —</option>${roomPickerOptionsHtml(selectedRoomKey)}</select>
    <div class="admin-inline-node-note" id="nf-room-note" style="display:none">Picking a room sets Level and Altitude from that floor, and makes this a path-only node. Connect it to a hallway, stairs or entrance node under Graph Edges.</div>
    <label class="admin-check-row"><input type="checkbox" id="nf-pathonly" ${node&&node.pathOnly?'checked':''}/> Path-only node (a walkway waypoint — hide it from the Get Directions From/To lists)</label>
    <div class="admin-row-2">
      <button type="button" class="admin-item-btn" id="nf-pick" style="flex:1">${icon('pin',13)} Pick on Map</button>
      <button type="button" class="admin-item-btn" id="nf-view" style="flex:1">${icon('eye',13)} View</button>
    </div>
    <div class="admin-row-2">
      <button class="admin-item-btn admin-item-btn-primary" id="nf-save" style="flex:1">Save</button>
      <button class="admin-item-btn" id="nf-cancel">Cancel</button>
      ${!isNew ? `<button type="button" class="admin-item-btn admin-add-btn-danger" id="nf-delete">${icon('trash',13)} Delete</button>` : ''}
    </div>
    <div class="admin-error" id="nf-err"></div>`;
  wrap.querySelector('#nf-cancel').addEventListener('click', () => { editingNodeId = null; renderAdminNodes(); });
  if (!isNew) {
    wrap.querySelector('#nf-delete').addEventListener('click', async () => {
      if (!await deleteNodeWithEdgesConfirm(node)) return;
      editingNodeId = null;
      renderAdminNodes();
      renderAdminGraphOverlay();
      renderAdminEdgeOverlay();
    });
  }
  // Room picker: choosing a room fills Level/Altitude from its floor and
  // locks the node to path-only (it is that room's entry point, not a
  // selectable destination of its own). The building-entrance select is
  // cleared because a node is either a building entrance or a room node.
  const roomSelEl = wrap.querySelector('#nf-room');
  const roomNoteEl = wrap.querySelector('#nf-room-note');
  const pathOnlyEl = wrap.querySelector('#nf-pathonly');
  const locSelEl = wrap.querySelector('#nf-location');
  const parseRoomKey = key => {
    if (!key) return null;
    const [bldId, fi, ri] = key.split('|');
    const plan = FLOOR_PLANS[bldId]; const floor = plan && plan.floors[+fi]; const room = floor && floor.rooms[+ri];
    return room ? { bldId, floorIdx: +fi, roomIdx: +ri, plan, floor, room } : null;
  };
  const syncRoomUi = (fillFromFloor) => {
    const hit = parseRoomKey(roomSelEl.value);
    roomNoteEl.style.display = hit ? '' : 'none';
    pathOnlyEl.disabled = !!hit;
    locSelEl.disabled = !!hit;
    if (hit) {
      pathOnlyEl.checked = true;
      locSelEl.value = '';
      if (fillFromFloor) {
        wrap.querySelector('#nf-level').value = hit.floor.label || 'Ground';
        if (hit.floor.modelAltitude != null) wrap.querySelector('#nf-altitude').value = hit.floor.modelAltitude;
        const lbl = wrap.querySelector('#nf-label');
        if (!lbl.value.trim()) lbl.value = `${hit.room.label} Entry`;
      }
    }
  };
  roomSelEl.addEventListener('change', () => syncRoomUi(true));
  syncRoomUi(false);
  wrap.querySelector('#nf-pick').addEventListener('click', () => armCoordPicker('nf-lng', 'nf-lat'));
  wrap.querySelector('#nf-view').addEventListener('click', () => {
    const lng = parseFloat(wrap.querySelector('#nf-lng').value);
    const lat = parseFloat(wrap.querySelector('#nf-lat').value);
    const pathOnly = wrap.querySelector('#nf-pathonly').checked;
    const level = wrap.querySelector('#nf-level').value.trim() || 'Ground';
    ensureAdminGraphOverlayOn();
    if (!flyToAdminCoords([lng, lat], pathOnly ? '#c9933a' : levelColor(level))) wrap.querySelector('#nf-err').textContent = 'Enter valid coordinates first (or Pick on Map).';
  });
  wrap.querySelector('#nf-save').addEventListener('click', async () => {
    const errEl = wrap.querySelector('#nf-err');
    const id = isNew ? wrap.querySelector('#nf-id').value.trim() : node.id;
    if (!id) { errEl.textContent = 'id is required'; return; }
    const updated = {
      id,
      label: wrap.querySelector('#nf-label').value.trim() || id, // blank label = plain pathway waypoint, just use the id
      level: wrap.querySelector('#nf-level').value.trim() || 'Ground',
      coords: [parseFloat(wrap.querySelector('#nf-lng').value), parseFloat(wrap.querySelector('#nf-lat').value)],
      // Meters above ground — lets the walking route climb/descend
      // visually (see draw3DRouteTube()) instead of just tagging a
      // node with a text "level" name. Defaults to 0 (ground).
      altitude: (() => { const a = parseFloat(wrap.querySelector('#nf-altitude').value); return isNaN(a) ? 0 : a; })(),
      labelHeight: (() => { const h = parseFloat(wrap.querySelector('#nf-labelheight').value); return isNaN(h) ? 0 : h; })(),
      pathOnly: wrap.querySelector('#nf-pathonly').checked
    };
    const roomHit = parseRoomKey(roomSelEl.value);
    if (roomHit) updated.pathOnly = true;
    const locationId = roomHit ? '' : wrap.querySelector('#nf-location').value;
    if (locationId) {
      if (updated.pathOnly) { errEl.textContent = 'A node linked to a building can’t be path-only'; return; }
      const other = GRAPH_NODES.find(n => n.locationId === locationId && n.id !== id);
      if (other) { errEl.textContent = `"${other.label}" is already linked to that building`; return; }
      updated.locationId = locationId; // omitted when None, so saving clears any previous link
    }
    try {
      await window.fb.saveGraphNode(updated);
      GRAPH_NODES = isNew ? [...GRAPH_NODES, updated] : GRAPH_NODES.map(n => n.id===id ? updated : n);
      // Sync the room <-> node link. The link itself lives on the room
      // (room.entryNodeId), which is what directions already read.
      // Only the previously linked room that is no longer selected is
      // unlinked; any other legacy rooms sharing this node are untouched.
      const touched = new Map(); // bldId -> plan
      const prev = servedRefs[0] || null;
      if (prev && !(roomHit && roomHit.bldId === prev.bldId && roomHit.floorIdx === prev.floorIdx && roomHit.roomIdx === prev.roomIdx)) {
        delete prev.room.entryNodeId;
        touched.set(prev.bldId, prev.plan);
      }
      if (roomHit && roomHit.room.entryNodeId !== id) {
        roomHit.room.entryNodeId = id;
        touched.set(roomHit.bldId, roomHit.plan);
      }
      for (const [bId, bPlan] of touched) await window.fb.saveBuilding(bId, bPlan);
      // Stay open after an EDIT, but a freshly-added node collapses back
      // to the list, like every other "+ Add" flow in this panel.
      editingNodeId = isNew ? null : id;
      renderAdminNodes();
      if (touched.size) renderAdminRooms();
      renderAdminGraphOverlay();
      // A node's edges are drawn from its coordinates, so moving a node
      // (or renaming/relabeling it) needs the edge lines redrawn too.
      renderAdminEdgeOverlay();
      flashSaved(document.getElementById('nf-err'));
    } catch (err) { errEl.textContent = 'Save failed: ' + err.message; }
  });
  return wrap;
}
document.getElementById('admin-add-node-btn').addEventListener('click', () => { editingNodeId = 'new'; renderAdminNodes(); });
document.getElementById('admin-nodes-filter').addEventListener('input', e => { nodeFilterText = e.target.value; renderAdminNodes(); });

// One-time bulk link: proposes locationId for every unlinked building node
// by matching it to the closest building/facility within AUTOLINK_MAX_METERS
// (entrance nodes sit on or just outside their building's coordinates).
// Every node/location pair is ranked by distance and the closest pairs are
// claimed first, so an exact match can't be stolen by a looser one. Nothing
// is saved until the admin has seen and confirmed the exact pairs.
const AUTOLINK_MAX_METERS = 25;
document.getElementById('admin-autolink-nodes-btn').addEventListener('click', async () => {
  const takenLocs = new Set(GRAPH_NODES.map(n => n.locationId).filter(Boolean));
  const candidates = [];
  selectableGraphNodes().filter(n => !n.locationId).forEach(node => {
    LOCATIONS.forEach(loc => {
      if (takenLocs.has(loc.id)) return;
      const dist = haversineMeters(node.coords, loc.coords);
      if (dist <= AUTOLINK_MAX_METERS) candidates.push({ node, loc, dist });
    });
  });
  candidates.sort((a, b) => a.dist - b.dist);
  const usedNodes = new Set(), usedLocs = new Set(), proposals = [];
  candidates.forEach(c => {
    if (usedNodes.has(c.node.id) || usedLocs.has(c.loc.id)) return;
    usedNodes.add(c.node.id); usedLocs.add(c.loc.id);
    proposals.push(c);
  });
  if (!proposals.length) {
    await customAlert(`No unlinked building nodes sit within ${AUTOLINK_MAX_METERS} m of a building or facility. Link the rest by editing each node.`, { title: 'Nothing to Link' });
    return;
  }
  const list = proposals.map(p => `• ${p.node.label} → ${p.loc.name} (${Math.round(p.dist)} m)`).join('\n');
  if (!await customConfirm(`Link these nodes to the building they sit on?\n\n${list}`, { title: 'Link Nodes to Buildings', iconName: 'pin', danger: false, confirmText: 'Link' })) return;
  try {
    for (const { node, loc } of proposals) {
      const updated = { ...node, locationId: loc.id };
      await window.fb.saveGraphNode(updated);
      GRAPH_NODES = GRAPH_NODES.map(n => n.id === node.id ? updated : n);
    }
    renderAdminNodes();
    showToast(`Linked ${proposals.length} node${proposals.length === 1 ? '' : 's'}.`, { type: 'success', title: 'Nodes Linked' });
  } catch (err) {
    renderAdminNodes();
    console.error('Linking failed:', err);
    await customAlert('We couldn’t link those nodes. ' + friendlyError(err), { title: 'Linking Failed', danger: true });
  }
});

// ---- Graph edges ---------------------------------------------------------
//
// Edges are stored one-way in Firestore, one doc per direction (id
// `${from}__${to}`). A "two-way" path is just two of those docs, forward
// and reverse, sharing the same weight. The checkbox in buildEdgeForm()
// is only a convenience over that: it adds/removes the reverse doc
// alongside the one being edited so admins don't have to open a second
// form to hand-create the mirror edge. Nothing below changes how edges
// are stored or how dijkstra() walks them — an edge with no reverse doc
// is still (and remains) one-way.

let editingEdgeKey = null; // `${from}__${to}`, 'new', or null

// The reverse edge (to -> from), if one currently exists.
function findReverseEdge(from, to) {
  return GRAPH_EDGES.find(e => e[0] === to && e[1] === from);
}

// Shared by both the edge row's Delete button and the edge edit
// form's Delete button — deletes the edge, and if it was one half of
// a two-way path, offers to delete the reverse edge too.
async function deleteGraphEdgeWithReverseConfirm(from, to) {
  const reverse = findReverseEdge(from, to);
  if (!await customConfirm(`Delete edge ${from} → ${to}?`, { title: 'Delete Edge', iconName: 'trash' })) return false;
  await window.fb.deleteGraphEdge(from, to);
  GRAPH_EDGES = GRAPH_EDGES.filter(e => !(e[0]===from && e[1]===to));
  if (reverse && await customConfirm(`This was two-way — also delete the reverse edge ${to} → ${from}?`, { title: 'Delete Reverse Edge Too?', iconName: 'trash' })) {
    await window.fb.deleteGraphEdge(to, from);
    GRAPH_EDGES = GRAPH_EDGES.filter(e => !(e[0]===to && e[1]===from));
  }
  return true;
}

// Text typed into the edges filter box (see admin-edges-filter in
// map.html) — matched case-insensitively against "from", "to", and the
// combined "from → to" string, so typing part of either node's id finds
// the edge either way round.
let edgeFilterText = '';
function renderAdminEdges() {
  const container = document.getElementById('admin-edges-list');
  container.innerHTML = '';
  // Every two-way edge is stored as two separate Firestore docs (A→B and
  // B→A, see buildEdgeForm's "Two-way" checkbox) so GRAPH_EDGES literally
  // contains both — that used to mean two full rows per two-way edge,
  // which is most of what was making this list long. Since editing or
  // deleting either row already updates/removes both docs together (see
  // buildEdgeForm/deleteGraphEdgeWithReverseConfirm), the reverse doc
  // doesn't need its own row: track which pairs have already been shown
  // and skip a doc whose reverse we already rendered as one "↔" row.
  const shown = new Set();
  const filter = edgeFilterText.trim().toLowerCase();
  GRAPH_EDGES.forEach(([from, to, weight]) => {
    const key = `${from}__${to}`;
    if (shown.has(key)) return;
    const reverse = findReverseEdge(from, to);
    const isTwoWay = reverse && reverse[2] === weight;
    const reverseKey = `${to}__${from}`;
    // A click on the map overlay (see admin-graph-edges-layer's click
    // handler) can land on either direction's overlapping line feature,
    // so editingEdgeKey may hold either key of a two-way pair — treat
    // both as "this row" rather than only the exact key match.
    const editingThis = editingEdgeKey === key || (isTwoWay && editingEdgeKey === reverseKey);
    if (filter && !editingThis && !from.toLowerCase().includes(filter) && !to.toLowerCase().includes(filter)) return;
    if (isTwoWay) shown.add(reverseKey);
    if (editingThis) { container.appendChild(buildEdgeForm(from, to, weight)); return; }
    const row = document.createElement('div'); row.className = 'admin-item-row';
    row.innerHTML = `<span class="admin-item-row-label">${from} ${isTwoWay ? '↔' : '→'} ${to} (${weight}m)</span>
      <span class="admin-item-actions">
        <button class="admin-item-btn" data-act="view" title="Move camera to this edge">${icon('eye',12)} View</button>
        <button class="admin-item-btn" data-act="edit">Edit</button>
        <button class="admin-item-btn" data-act="del">Delete</button>
      </span>`;
    row.querySelector('[data-act=view]').addEventListener('click', () => flyToAdminEdge(from, to));
    row.querySelector('[data-act=edit]').addEventListener('click', () => { editingEdgeKey = key; renderAdminEdges(); });
    row.querySelector('[data-act=del]').addEventListener('click', async () => {
      if (!await deleteGraphEdgeWithReverseConfirm(from, to)) return;
      renderAdminEdges();
      renderAdminEdgeOverlay();
    });
    container.appendChild(row);
  });
  if (editingEdgeKey === 'new') container.appendChild(buildEdgeForm(null, null, null));
}
function buildEdgeForm(from, to, weight) {
  const isNew = from === null;
  const existingReverse = !isNew ? findReverseEdge(from, to) : null;
  const wrap = document.createElement('div'); wrap.className = 'admin-edit-form';
  const nodeOptions = GRAPH_NODES.map(n => `<option value="${n.id}">${n.label}</option>`).join('');
  wrap.innerHTML = `
    <label class="dir-field-label">From:</label>
    <div class="admin-row-2">
      <select class="admin-input dir-select" id="ef-from">${nodeOptions}</select>
      <button type="button" class="admin-item-btn admin-pick-node-btn" id="ef-from-pick" title="Pick this node on the map">${icon('pin',13)}</button>
      <button type="button" class="admin-item-btn admin-pick-node-btn" id="ef-from-view" title="View this node on the map">${icon('eye',13)}</button>
    </div>
    <label class="dir-field-label">To:</label>
    <div class="admin-row-2">
      <select class="admin-input dir-select" id="ef-to">${nodeOptions}</select>
      <button type="button" class="admin-item-btn admin-pick-node-btn" id="ef-to-pick" title="Pick this node on the map">${icon('pin',13)}</button>
      <button type="button" class="admin-item-btn admin-pick-node-btn" id="ef-to-view" title="View this node on the map">${icon('eye',13)}</button>
    </div>
    <label class="admin-field-label" for="ef-weight">Weight (meters)</label>
    <input class="admin-input" id="ef-weight" type="number" placeholder="Weight (meters)" value="${weight!=null?weight:''}" />
    <label class="admin-check-row"><input type="checkbox" id="ef-twoway" ${existingReverse ? 'checked' : ''}/> Two-way (also add/update the reverse edge)</label>
    <div class="admin-row-2">
      <button class="admin-item-btn admin-item-btn-primary" id="ef-save" style="flex:1">Save</button>
      <button class="admin-item-btn" id="ef-cancel">Cancel</button>
      ${!isNew ? `<button type="button" class="admin-item-btn admin-add-btn-danger" id="ef-delete">${icon('trash',13)} Delete</button>` : ''}
    </div>
    <div class="admin-error" id="ef-err"></div>
    <div style="font-size:11px;color:var(--text-faint);margin-top:4px">Two-way saves both directions with this same weight. Leave unchecked for a one-way edge.</div>`;
  if (!isNew) { wrap.querySelector('#ef-from').value = from; wrap.querySelector('#ef-to').value = to; }
  // Auto-suggest a weight from the two nodes' coordinates whenever both
  // ends are picked and the field is still empty, so a new edge doesn't
  // require measuring the distance by hand first. Only fires while the
  // field is empty, so it never overwrites a weight someone already
  // typed (or an existing edge's saved weight).
  const suggestWeight = () => {
    const weightInput = wrap.querySelector('#ef-weight');
    if (weightInput.value.trim() !== '') return;
    const fromNode = GRAPH_NODES.find(n => n.id === wrap.querySelector('#ef-from').value);
    const toNode = GRAPH_NODES.find(n => n.id === wrap.querySelector('#ef-to').value);
    if (!fromNode || !toNode) return;
    weightInput.value = Math.round(haversineMeters(fromNode.coords, toNode.coords));
  };
  wrap.querySelector('#ef-from').addEventListener('change', suggestWeight);
  wrap.querySelector('#ef-to').addEventListener('change', suggestWeight);
  if (isNew) suggestWeight();
  wrap.querySelector('#ef-from-pick').addEventListener('click', () => armNodePicker('ef-from'));
  wrap.querySelector('#ef-to-pick').addEventListener('click', () => armNodePicker('ef-to'));
  wrap.querySelector('#ef-from-view').addEventListener('click', () => {
    const node = GRAPH_NODES.find(n => n.id === wrap.querySelector('#ef-from').value);
    if (node) flyToAdminNode(node);
  });
  wrap.querySelector('#ef-to-view').addEventListener('click', () => {
    const node = GRAPH_NODES.find(n => n.id === wrap.querySelector('#ef-to').value);
    if (node) flyToAdminNode(node);
  });
  wrap.querySelector('#ef-cancel').addEventListener('click', () => { editingEdgeKey = null; renderAdminEdges(); });
  if (!isNew) {
    wrap.querySelector('#ef-delete').addEventListener('click', async () => {
      if (!await deleteGraphEdgeWithReverseConfirm(from, to)) return;
      editingEdgeKey = null;
      renderAdminEdges();
      renderAdminEdgeOverlay();
    });
  }
  wrap.querySelector('#ef-save').addEventListener('click', async () => {
    const errEl = wrap.querySelector('#ef-err');
    const newFrom = wrap.querySelector('#ef-from').value;
    const newTo = wrap.querySelector('#ef-to').value;
    const newWeight = parseFloat(wrap.querySelector('#ef-weight').value);
    const twoWay = wrap.querySelector('#ef-twoway').checked;
    if (newFrom === newTo) { errEl.textContent = 'From and To must be different'; return; }
    if (isNaN(newWeight) || newWeight <= 0) { errEl.textContent = 'Weight must be a positive number'; return; }
    try {
      // Diff the set of Firestore docs this edge should occupy before
      // vs. after, rather than deleting/saving in a fixed order —
      // that keeps this correct even when From/To are swapped or
      // changed while two-way is on, where the "old reverse" and "new
      // forward" can end up being the very same doc.
      const oldPairs = [[from, to]];
      if (existingReverse) oldPairs.push([to, from]);
      const newPairs = [[newFrom, newTo]];
      if (twoWay) newPairs.push([newTo, newFrom]);
      const samePair = (a, b) => a[0] === b[0] && a[1] === b[1];

      for (const pair of oldPairs) {
        if (!newPairs.some(p => samePair(p, pair))) {
          await window.fb.deleteGraphEdge(pair[0], pair[1]);
          GRAPH_EDGES = GRAPH_EDGES.filter(e => !(e[0]===pair[0] && e[1]===pair[1]));
        }
      }
      for (const pair of newPairs) {
        await window.fb.saveGraphEdge(pair[0], pair[1], newWeight);
        GRAPH_EDGES = GRAPH_EDGES.filter(e => !(e[0]===pair[0] && e[1]===pair[1]));
        GRAPH_EDGES.push([pair[0], pair[1], newWeight]);
      }

      // Stay open on this edge after an EDIT so nudging From/To/weight
      // repeatedly doesn't require reopening it every time — but a
      // freshly-added edge collapses back to the list, same as every
      // other "+ Add" flow in this panel.
      editingEdgeKey = isNew ? null : `${newFrom}__${newTo}`;
      renderAdminEdges();
      renderAdminEdgeOverlay();
      flashSaved(document.getElementById('ef-err'));
    } catch (err) { errEl.textContent = 'Save failed: ' + err.message; }
  });
  return wrap;
}
document.getElementById('admin-add-edge-btn').addEventListener('click', () => { editingEdgeKey = 'new'; renderAdminEdges(); });
document.getElementById('admin-edges-filter').addEventListener('input', e => { edgeFilterText = e.target.value; renderAdminEdges(); });

// ---- Backup export / restore --------------------------------------------

document.getElementById('admin-export-btn').addEventListener('click', async () => {
  const msgEl = document.getElementById('admin-backup-msg');
  msgEl.textContent = '';
  try {
    const backup = await window.fb.exportBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daangmarian-backup-${backup.exportedAt.replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    msgEl.textContent = 'Export failed: ' + err.message;
  }
});

document.getElementById('admin-restore-btn').addEventListener('click', () => {
  document.getElementById('admin-restore-file').click();
});
document.getElementById('admin-restore-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  const msgEl = document.getElementById('admin-backup-msg');
  msgEl.textContent = '';
  e.target.value = ''; // allow re-selecting the same file later
  if (!file) return;
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch (err) {
    msgEl.textContent = 'That file is not valid JSON.';
    return;
  }
  if (!backup.LOCATIONS || !backup.FLOOR_PLANS || !backup.GRAPH_NODES || !backup.GRAPH_EDGES) {
    msgEl.textContent = 'That file doesn\'t look like a Daang Marian backup.';
    return;
  }
  const ok = await customConfirm(
    `Restore backup from ${backup.exportedAt}?\n\n` +
    `This overwrites the CURRENT live data with ${backup.LOCATIONS.length} locations, ` +
    `${Object.keys(backup.FLOOR_PLANS).length} buildings, ${backup.GRAPH_NODES.length} graph nodes, ` +
    `and ${backup.GRAPH_EDGES.length} graph edges from that file. This can't be undone except by restoring ` +
    `a different backup. Continue?`,
    { title: 'Restore From Backup', confirmText: 'Restore', iconName: 'upload' }
  );
  if (!ok) return;
  try {
    await window.fb.restoreBackup(backup);
    await customAlert('Restore complete. The page will now reload to reflect the restored data.', { title: 'Restore Complete', iconName: 'check' });
    location.reload();
  } catch (err) {
    msgEl.textContent = 'Restore failed: ' + err.message;
  }
});

// ---- Activity log ---------------------------------------------------------

// Just a quick glance now that the full history lives on its own page
// (see "Open Full Activity Log Viewer" above, which links to logs.html).
const ADMIN_LOG_PREVIEW_COUNT = 5;

async function renderAdminLog() {
  const container = document.getElementById('admin-log-list');
  container.innerHTML = '<div class="admin-log-entry">Loading…</div>';
  let entries;
  try {
    ({ entries } = await window.fb.getAuditLog(ADMIN_LOG_PREVIEW_COUNT));
  } catch (err) {
    container.innerHTML = `<div class="admin-log-entry">Failed to load log: ${err.message}</div>`;
    return;
  }
  if (!entries.length) {
    container.innerHTML = '<div class="admin-log-entry">No activity yet.</div>';
    return;
  }
  container.innerHTML = '';
  entries.forEach(entry => {
    const when = entry.ts && entry.ts.toDate ? entry.ts.toDate().toLocaleString() : '(just now)';
    const what = entry.summary
      ? entry.summary
      : `${entry.action} → ${entry.collectionName}/${entry.docId}`;
    const div = document.createElement('div'); div.className = 'admin-log-entry';
    div.innerHTML = `<div class="admin-log-when">${when} — ${entry.adminEmail||'unknown'}</div><div class="admin-log-what">${what}</div>`;
    container.appendChild(div);
  });
}
document.getElementById('admin-refresh-log-btn').addEventListener('click', renderAdminLog);

// ============================================================
//  ADMIN MAP TOOLS
//  - Live lng/lat readout under the cursor (admin-only)
//  - "Pick on Map" — arms the next map click to fill a form's
//    lng/lat fields instead of typing coordinates by hand
//  - A visual overlay of GRAPH_NODES so admins can see existing
//    pathway waypoints while placing new ones. These are never
//    rendered for regular visitors — routing nodes are otherwise
//    invisible on the live map, which is exactly what makes a plain
//    "pathway-only" node (blank label) possible: it's already
//    excluded from the location markers/search everywhere else.
// ============================================================

let pickTarget = null; // { lngInputId, latInputId } while a coordinate pick is armed, else null
let nodePickTarget = null; // a <select> element id while a "pick an existing node" pick is armed, else null

function armCoordPicker(lngInputId, latInputId) {
  nodePickTarget = null; // a coord-pick supersedes any in-progress node-pick
  pickTarget = { lngInputId, latInputId };
  document.getElementById('admin-pick-banner-text').textContent = 'Click anywhere on the map to set this coordinate';
  document.getElementById('admin-pick-banner').classList.remove('hidden');
}

// Same idea as armCoordPicker above, but instead of reading a raw
// lng/lat off the map click, it reads the id property off an existing
// graph-node marker — used by the edge editor's From/To "pick on map"
// buttons so an admin can point at a node instead of hunting for its
// label in the dropdown. Requires the node overlay to actually be
// visible to have something to click, hence ensureAdminGraphOverlayOn().
function armNodePicker(selectId) {
  pickTarget = null; // a node-pick supersedes any in-progress coord-pick
  nodePickTarget = selectId;
  ensureAdminGraphOverlayOn();
  document.getElementById('admin-pick-banner-text').textContent = 'Click a node marker on the map to select it';
  document.getElementById('admin-pick-banner').classList.remove('hidden');
}

if (map) {
  map.on('mousemove', (e) => {
    if (!isAdminUser) return;
    document.getElementById('admin-coord-readout').textContent =
      `lng: ${e.lngLat.lng.toFixed(6)}, lat: ${e.lngLat.lat.toFixed(6)}`;
  });
  map.on('mouseover', () => { if (isAdminUser) document.getElementById('admin-coord-readout').classList.remove('hidden'); });
  map.on('mouseout',  () => { document.getElementById('admin-coord-readout').classList.add('hidden'); });

  map.on('click', (e) => {
    if (!pickTarget) return;
    const lngEl = document.getElementById(pickTarget.lngInputId);
    const latEl = document.getElementById(pickTarget.latInputId);
    if (lngEl && latEl) {
      lngEl.value = e.lngLat.lng.toFixed(6);
      latEl.value = e.lngLat.lat.toFixed(6);
    }
    pickTarget = null;
    document.getElementById('admin-pick-banner').classList.add('hidden');
  });
}

// Shared by node-pin and edge-line click handlers below — jumps to the
// admin panel and scrolls the relevant list into view, so clicking
// something on the map is a real shortcut into editing it instead of
// requiring you to hunt for the same item in the text list.
function focusAdminEditor(scrollToId) {
  showView('view-admin');
  document.getElementById('main-panel').classList.remove('closed');
  const el = document.getElementById(scrollToId);
  if (el) setTimeout(() => { expandAncestorAccordion(el); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
}
// Clicking a node's pin on the map opens its form inline in the nodes
// list (see the admin-graph-nodes-layer click handler above), but that
// form can be buried among dozens of others — this scrolls straight to
// it and gives it a brief highlight glow so it's obvious which one just
// opened, instead of leaving the admin to scan the whole list for it.
function highlightNodeForm(nodeId) {
  const form = document.getElementById(`node-form-${nodeId}`);
  if (!form) return;
  // Runs after focusAdminEditor's own 50ms scroll-into-view so this
  // scroll (to the exact form, not just the list) is the one that wins.
  setTimeout(() => {
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    form.classList.add('admin-edit-form-highlight');
    clearTimeout(form._highlightTimer);
    form._highlightTimer = setTimeout(() => form.classList.remove('admin-edit-form-highlight'), 1600);
  }, 120);
}

// ============================================================
//  ADMIN "VIEW" SHORTCUTS — the reverse of focusAdminEditor() above:
//  instead of jumping from a map marker into the list, these jump
//  from a list row (Graph Nodes / Graph Edges) out onto the map,
//  flying the camera straight to that node/edge. Each one also turns
//  its overlay on if it's currently off, so the thing you asked to
//  view is actually visible once the camera gets there — otherwise
//  "View" on a hidden layer would just fly to an empty patch of map.
// ============================================================
function ensureAdminGraphOverlayOn() {
  if (adminGraphOverlayVisible) return;
  adminGraphOverlayVisible = true;
  setAdminGraphOverlayVisible(true);
  const btn = document.getElementById('admin-graph-toggle-btn');
  if (btn) { btn.classList.add('active'); btn.innerHTML = icon('pin',13) + ' Nodes: On'; }
}
function ensureAdminEdgeOverlayOn() {
  if (adminEdgeOverlayVisible) return;
  adminEdgeOverlayVisible = true;
  setAdminEdgeOverlayVisible(true);
  const btn = document.getElementById('admin-edge-toggle-btn');
  if (btn) { btn.classList.add('active'); btn.innerHTML = icon('swap',13) + ' Edges: On'; }
}
// A flyTo/fitBounds alone can land the camera on a cluster of several
// same-colored dots (or a tangle of overlapping edges) with no way to
// tell which one was actually asked for. This drops a couple of quick
// pulsing rings over the target once the camera settles, so "View"
// actually identifies the thing instead of just pointing the camera
// somewhere near it.
function pulseAtCoords(coords, color) {
  if (!map) return;
  const id = `admin-view-pulse-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  map.addSource(id, { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: coords }, properties: {} } });
  map.addLayer({
    id, type: 'circle', source: id,
    paint: {
      'circle-radius': 6, 'circle-color': color, 'circle-opacity': 0.85,
      'circle-stroke-width': 2, 'circle-stroke-color': color, 'circle-stroke-opacity': 0.85
    }
  });
  const RINGS = 2, RING_MS = 550, MAX_R = 34;
  const start = performance.now();
  function frame(now) {
    if (!map.getLayer(id)) return; // already cleaned up
    const elapsed = now - start;
    if (elapsed >= RINGS * RING_MS) { map.removeLayer(id); map.removeSource(id); return; }
    const t = (elapsed % RING_MS) / RING_MS; // 0..1 within the current ring
    map.setPaintProperty(id, 'circle-radius', 6 + t * MAX_R);
    map.setPaintProperty(id, 'circle-opacity', 0.85 * (1 - t));
    map.setPaintProperty(id, 'circle-stroke-opacity', 0.85 * (1 - t));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
// Generic version of the flyTo+pulse "View" animation used for
// Graph Nodes, reused by the Pick-on-Map "View" buttons in the
// Building/Model-Anchor/Node/Edge edit forms below — those don't have
// a saved node/location object to hand (the coords may be freshly
// typed/picked and not saved yet), just raw form field values, so
// this takes coords directly instead of an object. Returns false
// (and flies nowhere) if the coords aren't valid numbers yet, so
// callers can show a "enter coordinates first" message.
function flyToAdminCoords(coords, color) {
  if (!map || !coords || coords.length !== 2 || isNaN(coords[0]) || isNaN(coords[1])) return false;
  map.flyTo({ center: coords, zoom: 20, pitch: 55, bearing: DEFAULT_BEARING, duration: 1400, essential: true, easing: CAMERA_EASE });
  map.once('moveend', () => pulseAtCoords(coords, color));
  return true;
}
function flyToAdminNode(node) {
  if (!map || !node) return;
  ensureAdminGraphOverlayOn();
  map.flyTo({ center: node.coords, zoom: 20, pitch: 55, bearing: DEFAULT_BEARING, duration: 1400, essential: true, easing: CAMERA_EASE });
  map.once('moveend', () => pulseAtCoords(node.coords, node.pathOnly ? '#c9933a' : levelColor(node.level || 'Ground')));
}
function flyToAdminEdge(from, to) {
  if (!map) return;
  const a = GRAPH_NODES.find(n => n.id === from), b = GRAPH_NODES.find(n => n.id === to);
  if (!a || !b) return;
  ensureAdminGraphOverlayOn();
  ensureAdminEdgeOverlayOn();
  // Both endpoints framed together (rather than a flyTo on one point)
  // since an edge is a line, not a single spot — fitBounds keeps From
  // and To both on screen regardless of how far apart they are.
  map.fitBounds([a.coords, b.coords], { padding: 120, maxZoom: 20, pitch: 55, bearing: DEFAULT_BEARING, duration: 1400, essential: true, easing: CAMERA_EASE });
  map.once('moveend', () => {
    // Pulse both endpoints plus the midpoint so the whole edge reads as
    // "this one", not just one end of it.
    pulseAtCoords(a.coords, '#7ec8e8');
    pulseAtCoords(b.coords, '#7ec8e8');
    pulseAtCoords([(a.coords[0] + b.coords[0]) / 2, (a.coords[1] + b.coords[1]) / 2], '#f5a623');
  });
}

function renderAdminGraphOverlay() {
  if (!map) return;
  // If the map's style/tiles are still loading (e.g. right after sign-in,
  // or right after a theme switch), addSource/addLayer can silently no-op
  // or the layer can end up in a state the toggle button never finds —
  // so instead of giving up, wait for the map to go idle and retry once.
  // This is the fix for "the toggle is there but no pins ever show up".
  if (!map.isStyleLoaded()) { map.once('idle', renderAdminGraphOverlay); return; }
  const visibleNodes = GRAPH_NODES.filter(n => !adminHiddenLevels.has(n.level || 'Ground'));
  const features = visibleNodes.map(n => {
    const level = n.level || 'Ground';
    return {
      type: 'Feature', geometry: { type: 'Point', coordinates: n.coords },
      // Non-ground nodes get their level appended to the on-map label —
      // otherwise a stairway-connected underpass node sitting directly
      // under a ground node (same lng/lat) would show an identical dot
      // and label, with no way to tell them apart while placing edges.
      // Path-only nodes (pure walkway waypoints, no building/entrance
      // behind them) get a fixed gold — the same accent already used
      // for the "Path Only" tag in the admin list — instead of the
      // per-level palette color, so they read as one consistent kind
      // of dot on the map no matter which level they're on, and don't
      // get mistaken for a building/entrance node that just happens to
      // share that level's color.
      properties: { id: n.id, label: level === 'Ground' ? n.label : `${n.label} (${level})`, color: n.pathOnly ? '#c9933a' : levelColor(level) }
    };
  });
  const geojson = { type: 'FeatureCollection', features };
  const src = map.getSource('admin-graph-nodes');
  if (src) {
    src.setData(geojson);
  } else {
    map.addSource('admin-graph-nodes', { type: 'geojson', data: geojson });
    // Starts at the CURRENT adminGraphOverlayVisible state, not the
    // maplibre default of visible. This layer is created lazily (often
    // deferred to map.once('idle', ...) above if the style isn't ready
    // yet — e.g. right after sign-in on a fresh page load) — so by the
    // time it actually gets added, the toggle button may already say
    // "Off". Without this, it would briefly (and sometimes
    // persistently, until the toggle was clicked) show anyway, since
    // nothing else re-applies visibility after a deferred creation.
    const initialVis = adminGraphOverlayVisible ? 'visible' : 'none';
    map.addLayer({
      id: 'admin-graph-nodes-layer', type: 'circle', source: 'admin-graph-nodes',
      layout: { visibility: initialVis },
      paint: { 'circle-radius': 7, 'circle-color': ['get', 'color'], 'circle-stroke-width': 2, 'circle-stroke-color': '#0a1628' }
    });
    map.addLayer({
      id: 'admin-graph-nodes-label', type: 'symbol', source: 'admin-graph-nodes',
      layout: { 'text-field': ['get', 'label'], 'text-size': 10, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-allow-overlap': true, visibility: initialVis },
      paint: { 'text-color': ['get', 'color'], 'text-halo-color': '#0a1628', 'text-halo-width': 1.5 }
    });
    // Click a node pin to jump straight into editing it, instead of
    // having to find the matching row in the text list below.
    map.on('mouseenter', 'admin-graph-nodes-layer', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'admin-graph-nodes-layer', () => { map.getCanvas().style.cursor = ''; });
    map.on('click', 'admin-graph-nodes-layer', (e) => {
      // A "pick a node for the edge From/To field" is armed — resolve
      // it against whatever node marker was clicked instead of the
      // normal "jump into editing this node" shortcut below.
      if (nodePickTarget) {
        const sel = document.getElementById(nodePickTarget);
        if (sel) { sel.value = e.features[0].properties.id; sel.dispatchEvent(new Event('change')); }
        nodePickTarget = null;
        document.getElementById('admin-pick-banner').classList.add('hidden');
        return;
      }
      if (!isAdminUser || pickTarget) return; // don't hijack an in-progress "Pick on Map"
      editingNodeId = e.features[0].properties.id;
      renderAdminNodes();
      focusAdminEditor('admin-nodes-list');
      highlightNodeForm(editingNodeId);
    });
  }
  renderAdminLevelFilters();
  renderAdminNodes3D();
}
function setAdminGraphOverlayVisible(visible) {
  if (map && map.getLayer('admin-graph-nodes-layer')) {
    const v = visible ? 'visible' : 'none';
    map.setLayoutProperty('admin-graph-nodes-layer', 'visibility', v);
    map.setLayoutProperty('admin-graph-nodes-label', 'visibility', v);
  }
  // Mirrors the same on/off state onto the floating 3D preview's node
  // group (see renderAdminNodes3D below) — one toggle button, two
  // renderers kept in sync, rather than a separate 3D-only toggle.
  if (adminNodes3DLayer && adminNodes3DLayer.nodesGroup) {
    adminNodes3DLayer.nodesGroup.visible = visible;
    if (map) map.triggerRepaint();
  }
}

// ---- Graph edges: line overlay ------------------------------------------
//
// Draws every GRAPH_EDGES entry as a line between its two nodes' current
// coordinates, with a small arrow marking direction (edges are one-way).
// Same idle-retry precaution as the node overlay above.
function renderAdminEdgeOverlay() {
  if (!map) return;
  if (!map.isStyleLoaded()) { map.once('idle', renderAdminEdgeOverlay); return; }
  const nodeById = Object.fromEntries(GRAPH_NODES.map(n => [n.id, n]));
  const features = GRAPH_EDGES.map(([from, to, weight]) => {
    const a = nodeById[from], b = nodeById[to];
    if (!a || !b) return null; // edge references a node that's since been deleted — skip rather than crash
    return {
      type: 'Feature', geometry: { type: 'LineString', coordinates: [a.coords, b.coords] },
      properties: { from, to, weight }
    };
  }).filter(Boolean);
  const geojson = { type: 'FeatureCollection', features };
  const src = map.getSource('admin-graph-edges');
  if (src) {
    src.setData(geojson);
  } else {
    map.addSource('admin-graph-edges', { type: 'geojson', data: geojson });
    // Same reasoning as admin-graph-nodes-layer above: start at the
    // current toggle state instead of maplibre's default-visible, since
    // this layer can be created well after the toggle button already
    // reads "Off" (deferred creation via the idle-retry above).
    const initialVis = adminEdgeOverlayVisible ? 'visible' : 'none';
    map.addLayer({
      id: 'admin-graph-edges-layer', type: 'line', source: 'admin-graph-edges',
      layout: { visibility: initialVis },
      paint: { 'line-color': '#7ec8e8', 'line-width': 2.5, 'line-opacity': 0.8 }
    });
    // Arrow glyph at the midpoint of each line, rotated to the line's
    // bearing — makes the one-way direction visible at a glance instead
    // of having to click every edge to check From/To.
    map.addLayer({
      id: 'admin-graph-edges-arrows', type: 'symbol', source: 'admin-graph-edges',
      layout: {
        'symbol-placement': 'line-center', 'text-field': '➤', 'text-size': 14,
        'text-rotation-alignment': 'map', 'text-keep-upright': false, 'text-allow-overlap': true,
        visibility: initialVis
      },
      paint: { 'text-color': '#7ec8e8', 'text-halo-color': '#0a1628', 'text-halo-width': 1 }
    });
    map.on('mouseenter', 'admin-graph-edges-layer', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'admin-graph-edges-layer', () => { map.getCanvas().style.cursor = ''; });
    map.on('click', 'admin-graph-edges-layer', (e) => {
      if (!isAdminUser || pickTarget || nodePickTarget) return;
      const { from, to } = e.features[0].properties;
      editingEdgeKey = `${from}__${to}`;
      renderAdminEdges();
      focusAdminEditor('admin-edges-list');
    });
  }
  renderAdminNodes3D();
}
function setAdminEdgeOverlayVisible(visible) {
  if (map && map.getLayer('admin-graph-edges-layer')) {
    const v = visible ? 'visible' : 'none';
    map.setLayoutProperty('admin-graph-edges-layer', 'visibility', v);
    map.setLayoutProperty('admin-graph-edges-arrows', 'visibility', v);
  }
  // Same pairing as setAdminGraphOverlayVisible above, for the lifted
  // (stairway) edge lines in the 3D preview.
  if (adminNodes3DLayer && adminNodes3DLayer.edgesGroup) {
    adminNodes3DLayer.edgesGroup.visible = visible;
    if (map) map.triggerRepaint();
  }
}

// ============================================================
//  ADMIN: FLOATING 3D NODE/EDGE PREVIEW
//  admin-graph-nodes-layer/admin-graph-edges-layer above are the real
//  editing surface (click-to-edit, hover cursor, "Pick on Map"
//  targeting) and stay flat/top-down on purpose. This is a purely
//  visual companion: any node with a nonzero altitude gets a small
//  sphere floating above its lng/lat at that real height, with a thin
//  stem down to the ground so it reads as "floating over its spot"
//  rather than an ambiguous free-floating dot — and any edge touching
//  a nonzero-altitude node gets a matching lifted line, so a stairway
//  edge visibly ramps between floors. Ground-level (altitude 0)
//  nodes/edges are skipped entirely here since the flat 2D overlay
//  already shows those perfectly well.
//  Visibility mirrors the existing Nodes/Edges toggle buttons exactly
//  (see setAdminGraphOverlayVisible/setAdminEdgeOverlayVisible above)
//  rather than adding a third, separate toggle to remember.
// ============================================================
let adminNodes3DLayer = null;
function ensureAdminNodes3DLayer() {
  const THREE = window.THREE;
  if (!THREE || !map) return null;
  if (adminNodes3DLayer) return adminNodes3DLayer;
  const layerId = 'admin-nodes-3d';
  if (map.getLayer(layerId)) return adminNodes3DLayer;
  const layerDef = {
    id: layerId, type: 'custom', renderingMode: '3d',
    onAdd(mapInst, gl) {
      try {
        this.camera = new THREE.Camera();
        this.scene = new THREE.Scene();
        this.renderer = new THREE.WebGLRenderer({ canvas: mapInst.getCanvas(), context: gl, antialias: true });
      } catch (err) {
        console.error('Admin 3D node preview disabled — WebGL renderer could not be created:', err);
        this.failed = true;
        return;
      }
      this.renderer.autoClear = false;
      this.nodesGroup = new THREE.Group();
      this.edgesGroup = new THREE.Group();
      // Start at whatever the toggle buttons currently say, same
      // reasoning as the flat overlay's initialVis above — this layer
      // can be created well after the admin panel (and its toggles)
      // are already up.
      this.nodesGroup.visible = adminGraphOverlayVisible;
      this.edgesGroup.visible = adminEdgeOverlayVisible;
      this.scene.add(this.nodesGroup);
      this.scene.add(this.edgesGroup);
      this.refMerc = null;
      this.refScale = null;
    },
    render(gl, matrix) {
      if (this.failed || !this.refMerc) return; // nothing placed yet
      const refPlacement = new THREE.Matrix4()
        .makeTranslation(this.refMerc.x, this.refMerc.y, this.refMerc.z)
        .scale(new THREE.Vector3(this.refScale, this.refScale, this.refScale));
      this.camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix).multiply(refPlacement);
      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);
      map.triggerRepaint();
    },
    onRemove() {
      if (this.renderer) this.renderer.dispose();
      if (adminNodes3DLayer === this) adminNodes3DLayer = null;
    }
  };
  adminNodes3DLayer = layerDef;
  map.addLayer(layerDef);
  return adminNodes3DLayer;
}
// Disposes every mesh/line currently in a group without removing the
// (still visibility-toggleable) group itself.
function clearThreeGroup(group) {
  if (!group) return;
  [...group.children].forEach(child => {
    group.remove(child);
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  });
}
// Rebuilds the floating markers/lifted edges from the current
// GRAPH_NODES/GRAPH_EDGES — called from renderAdminGraphOverlay() and
// renderAdminEdgeOverlay() so it always mirrors whatever the flat 2D
// overlay is currently showing (including the level filter chips).
function renderAdminNodes3D() {
  const layer = ensureAdminNodes3DLayer();
  if (!layer || layer.failed || !layer.scene) return;
  const THREE = window.THREE;
  clearThreeGroup(layer.nodesGroup);
  clearThreeGroup(layer.edgesGroup);

  const visibleNodes = GRAPH_NODES.filter(n => !adminHiddenLevels.has(n.level || 'Ground'));
  const liftedNodes = visibleNodes.filter(n => n.altitude);
  if (!liftedNodes.length) { map.triggerRepaint(); return; } // nothing above ground to draw

  // First call establishes the shared reference point (same trick as
  // add3DModelsLayer/draw3DRouteTube) — kept fixed afterward so
  // repeated rebuilds don't drift.
  if (!layer.refMerc) {
    layer.refMerc = maplibregl.MercatorCoordinate.fromLngLat({ lng: liftedNodes[0].coords[0], lat: liftedNodes[0].coords[1] }, 0);
    layer.refScale = layer.refMerc.meterInMercatorCoordinateUnits();
  }
  const toScene = (lng, lat, alt) => {
    const merc = maplibregl.MercatorCoordinate.fromLngLat({ lng, lat }, alt);
    return new THREE.Vector3(
      (merc.x - layer.refMerc.x) / layer.refScale,
      (merc.y - layer.refMerc.y) / layer.refScale,
      (merc.z - layer.refMerc.z) / layer.refScale
    );
  };

  liftedNodes.forEach(n => {
    const color = new THREE.Color(n.pathOnly ? '#c9933a' : levelColor(n.level || 'Ground'));
    const top = toScene(n.coords[0], n.coords[1], n.altitude);
    const base = toScene(n.coords[0], n.coords[1], 0);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), new THREE.MeshBasicMaterial({ color }));
    sphere.position.copy(top);
    layer.nodesGroup.add(sphere);
    const stem = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([base, top]),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 })
    );
    layer.nodesGroup.add(stem);
  });

  const nodeById = Object.fromEntries(visibleNodes.map(n => [n.id, n]));
  GRAPH_EDGES.forEach(([from, to]) => {
    const a = nodeById[from], b = nodeById[to];
    if (!a || !b) return;
    if (!a.altitude && !b.altitude) return; // both ground-level — the flat 2D edge line already covers this one
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([toScene(a.coords[0], a.coords[1], a.altitude || 0), toScene(b.coords[0], b.coords[1], b.altitude || 0)]),
      new THREE.LineBasicMaterial({ color: 0x7ec8e8 })
    );
    layer.edgesGroup.add(line);
  });

  map.triggerRepaint();
}

// ---- Node levels (ground / underpass / elevated walkway / etc.) --------
//
// Routing itself needs no awareness of levels — Dijkstra only ever
// follows explicit edges, never proximity, so an underpass path and the
// walkway above it are already two disconnected node/edge sets unless
// you deliberately add a bridging edge (e.g. a stairway) between them.
// This section exists purely so admins can tell overlapping nodes on
// different levels apart while placing them, and can declutter the
// overlay to one level at a time.
const LEVEL_COLOR_PALETTE = ['#2de6c8', '#e8a030', '#c94040', '#9b59b6', '#3a8fc9', '#2dbb6a'];
function levelColor(level) {
  const levels = [...new Set(GRAPH_NODES.map(n => n.level || 'Ground'))].sort();
  const idx = levels.indexOf(level || 'Ground');
  return LEVEL_COLOR_PALETTE[Math.max(idx, 0) % LEVEL_COLOR_PALETTE.length];
}
let adminHiddenLevels = new Set(); // level names currently filtered out of the map overlay
function renderAdminLevelFilters() {
  const container = document.getElementById('admin-level-filters');
  if (!container) return;
  const levels = [...new Set(GRAPH_NODES.map(n => n.level || 'Ground'))];
  if (levels.length <= 1) { container.innerHTML = ''; return; } // nothing to filter with a single level in use
  container.innerHTML = levels.map(l => {
    const hidden = adminHiddenLevels.has(l);
    return `<button type="button" class="admin-level-chip ${hidden?'':'active'}" data-level="${l}" style="--chip-color:${levelColor(l)}">${l}</button>`;
  }).join('');
  container.querySelectorAll('.admin-level-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const level = chip.dataset.level;
      if (adminHiddenLevels.has(level)) adminHiddenLevels.delete(level); else adminHiddenLevels.add(level);
      renderAdminGraphOverlay();
    });
  });
}

// Defaults to off so opening the admin panel doesn't immediately clutter
// the map with every node/edge marker — admins opt in per session with
// the toggle buttons. renderAdminPanel() re-applies both on every
// re-render, so toggling mid-edit (e.g. right before clicking "Pick on
// Map" for a new node) survives the form re-renders that happen along
// the way.
let adminGraphOverlayVisible = false;
document.getElementById('admin-graph-toggle-btn').addEventListener('click', () => {
  adminGraphOverlayVisible = !adminGraphOverlayVisible;
  setAdminGraphOverlayVisible(adminGraphOverlayVisible);
  const btn = document.getElementById('admin-graph-toggle-btn');
  btn.classList.toggle('active', adminGraphOverlayVisible);
  btn.innerHTML = icon('pin',13) + (adminGraphOverlayVisible ? ' Nodes: On' : ' Nodes: Off');
});
let adminEdgeOverlayVisible = false;
document.getElementById('admin-edge-toggle-btn').addEventListener('click', () => {
  adminEdgeOverlayVisible = !adminEdgeOverlayVisible;
  setAdminEdgeOverlayVisible(adminEdgeOverlayVisible);
  const btn = document.getElementById('admin-edge-toggle-btn');
  btn.classList.toggle('active', adminEdgeOverlayVisible);
  btn.innerHTML = icon('swap',13) + (adminEdgeOverlayVisible ? ' Edges: On' : ' Edges: Off');
});


// ---- One-time: apply the uploaded 3D model set -------------------------
//
// Merges model3d/modelCoords/modelScale/modelRotation/modelAltitude onto
// each matching existing building (preserving everything else about that
// building — name, desc, hours, amenities, whatever's already there), and
// adds two new placeholder locations for models with no existing building
// entry (Dormitory, Covered Court & Parking). This goes through
// window.fb.saveLocation() like any other admin edit, so it's safe to run
// even after live edits — unlike re-running scripts/seed-firestore.js,
// which would overwrite everything back to the original snapshot.

const MODEL_3D_ASSIGNMENTS = {
  'ab':               'models/ab.glb',
  'sti-building':     'models/sib.glb',
  'sto-nino-building':'models/snb.glb',
  'mib':              'models/mib.glb',
  'ollb':             'models/ollb.glb',
  'sjb':              'models/sjb.glb',
  'slaz':             'models/slb.glb',
  'gym':              'models/gym_oldcan.glb', // replaces the old models/Gym.glb — keeps this location's already-tuned modelCoords/modelScale/modelRotation/modelAltitude
  'quadrangle':       'models/quadrangle.glb',
  'centennial-stage': 'models/stage_path.glb',
  'marian-cafe':      'models/cafe.glb'
};

const NEW_MODEL_LOCATIONS = [
  { id:'dormitory', name:'Student Dormitory', category:'facility', icon:'🏠',
    coords:[120.959350,14.740140],
    desc:'PLACEHOLDER location — reposition using the Pick on Map tool. Added automatically when its 3D model was uploaded; the exact spot on campus hasn\u2019t been confirmed yet.',
    hours:'', amenities:[], photos:[],
    model3d:'models/dorm.glb', modelCoords:[120.959350,14.740140], modelScale:1, modelRotation:0, modelAltitude:0,
    modelOffsetX:0, modelOffsetY:0, modelOffsetZ:0 },
  { id:'covered-court-parking', name:'Covered Court & Parking', category:'facility', icon:'🅿️',
    coords:[120.959500,14.740100],
    desc:'PLACEHOLDER location — reposition using the Pick on Map tool. Added automatically when its 3D model was uploaded; the exact spot on campus hasn\u2019t been confirmed yet.',
    hours:'', amenities:[], photos:[],
    model3d:'models/colcourt_park.glb', modelCoords:[120.959500,14.740100], modelScale:1, modelRotation:0, modelAltitude:0,
    modelOffsetX:0, modelOffsetY:0, modelOffsetZ:0 }
];

document.getElementById('admin-apply-models-btn').addEventListener('click', async () => {
  const msgEl = document.getElementById('admin-backup-msg');
  msgEl.textContent = 'Applying…';
  try {
    for (const [id, modelPath] of Object.entries(MODEL_3D_ASSIGNMENTS)) {
      const existing = LOCATIONS.find(l => l.id === id);
      if (!existing) { console.warn(`Apply 3D Models: no location found for id "${id}" — skipped.`); continue; }
      const updated = {
        ...existing,
        model3d: modelPath,
        modelCoords: existing.modelCoords || existing.coords,
        modelScale: existing.modelScale || 1,
        modelRotation: existing.modelRotation || 0,
        modelAltitude: existing.modelAltitude || 0,
        modelOffsetX: existing.modelOffsetX || 0,
        modelOffsetY: existing.modelOffsetY || 0,
        modelOffsetZ: existing.modelOffsetZ || 0
      };
      await window.fb.saveLocation(updated);
      LOCATIONS = LOCATIONS.map(l => l.id === id ? updated : l);
    }
    for (const loc of NEW_MODEL_LOCATIONS) {
      if (LOCATIONS.some(l => l.id === loc.id)) continue; // already added — don't duplicate on a second click
      await window.fb.saveLocation(loc);
      LOCATIONS = [...LOCATIONS, loc];
    }
    msgEl.textContent = 'Done — refresh the page to see the 3D models on the map.';
    renderAdminBuildings();
  } catch (err) {
    msgEl.textContent = 'Failed: ' + err.message;
  }
});
