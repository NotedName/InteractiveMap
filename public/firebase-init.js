// ============================================================
//  firebase-init.js
//
//  This project has no bundler (no webpack/vite/etc — firebase.json
//  only configures static Hosting), so instead of the npm "firebase"
//  package, we load the modular SDK straight from Google's CDN as
//  native ES modules. That's why this file is loaded with
//  <script type="module"> in map.html: only module scripts can use
//  `import` in a plain browser with no build step.
//
//  map.js is a classic (non-module) script, so it can't `import` this
//  file directly. Instead, everything map.js and the future admin
//  panel need is attached to `window.fb` here, once, as the single
//  bridge between the two.
// ============================================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js';
import {
  getFirestore, collection, getDocs, doc, setDoc, deleteDoc, getDoc,
  addDoc, serverTimestamp, query, orderBy, limit, writeBatch, startAfter, where
} from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from 'https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js';

// Safe to expose client-side — this is not a secret. Real access
// control is enforced by firestore.rules on the server, not by
// hiding this object.
const firebaseConfig = {
  apiKey: "AIzaSyA0S8qigp4zYXrq-qDNTPpv2zcTxayo_j4",
  authDomain: "capro2-daangmarian.firebaseapp.com",
  projectId: "capro2-daangmarian",
  storageBucket: "capro2-daangmarian.firebasestorage.app",
  messagingSenderId: "575839664412",
  appId: "1:575839664412:web:89b30b63ecac941b1be2d9"
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);

// ---- Map data: read --------------------------------------------------
// One-time fetch of everything the map needs, shaped to match what
// map.js expects (LOCATIONS array, FLOOR_PLANS keyed by building id,
// GRAPH_EDGES as [from,to,weight] triples for the Dijkstra function).

async function loadMapData() {
  const [locSnap, bldSnap, nodeSnap, edgeSnap] = await Promise.all([
    getDocs(collection(db, 'locations')),
    getDocs(collection(db, 'buildings')),
    getDocs(collection(db, 'graphNodes')),
    getDocs(collection(db, 'graphEdges'))
  ]);

  const LOCATIONS = locSnap.docs.map(d => d.data());

  const FLOOR_PLANS = {};
  bldSnap.docs.forEach(d => { FLOOR_PLANS[d.id] = d.data(); });

  const GRAPH_NODES = nodeSnap.docs.map(d => d.data());

  const GRAPH_EDGES = edgeSnap.docs.map(d => {
    const e = d.data();
    return [e.from, e.to, e.weight];
  });

  return { LOCATIONS, FLOOR_PLANS, GRAPH_NODES, GRAPH_EDGES };
}

// ---- Map data: write (for the admin edit panel) -----------------------
//
// Every write goes through withAudit(), which records a before/after
// snapshot to the `auditLog` collection first — one shared mechanism,
// so no individual save/delete function has to remember to log itself.

// Photos are stored as base64 data URLs inside documents. Copying them into
// the audit log would double (before + after) an already-large document and
// can push the log entry past Firestore's 1 MiB limit, so they're replaced
// with a placeholder in the snapshot. Only plain objects are walked, so
// Firestore Timestamps etc. pass through untouched.
function stripImageData(value) {
  if (typeof value === 'string') return value.startsWith('data:') ? '[image data omitted]' : value;
  if (Array.isArray(value)) return value.map(stripImageData);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stripImageData(v)]));
  }
  return value;
}

async function withAudit(action, collectionName, docId, ref, performWrite) {
  const beforeSnap = await getDoc(ref);
  const before = beforeSnap.exists() ? stripImageData(beforeSnap.data()) : null;
  await performWrite();
  let after = null;
  if (action !== 'delete') {
    const afterSnap = await getDoc(ref);
    after = afterSnap.exists() ? stripImageData(afterSnap.data()) : null;
  }
  await addDoc(collection(db, 'auditLog'), {
    ts: serverTimestamp(),
    adminEmail: auth.currentUser ? auth.currentUser.email : 'unknown',
    action, collectionName, docId, before, after
  });
}

function saveLocation(loc) {
  const ref = doc(db, 'locations', loc.id);
  return withAudit('save', 'locations', loc.id, ref, () => setDoc(ref, loc));
}
function deleteLocation(id) {
  const ref = doc(db, 'locations', id);
  return withAudit('delete', 'locations', id, ref, () => deleteDoc(ref));
}
function saveBuilding(bldId, plan) {
  const ref = doc(db, 'buildings', bldId);
  return withAudit('save', 'buildings', bldId, ref, () => setDoc(ref, plan));
}
function deleteBuilding(bldId) {
  const ref = doc(db, 'buildings', bldId);
  return withAudit('delete', 'buildings', bldId, ref, () => deleteDoc(ref));
}
function saveGraphNode(node) {
  const ref = doc(db, 'graphNodes', node.id);
  return withAudit('save', 'graphNodes', node.id, ref, () => setDoc(ref, node));
}
function deleteGraphNode(id) {
  const ref = doc(db, 'graphNodes', id);
  return withAudit('delete', 'graphNodes', id, ref, () => deleteDoc(ref));
}
function saveGraphEdge(from, to, weight) {
  const edgeId = `${from}__${to}`;
  const ref = doc(db, 'graphEdges', edgeId);
  return withAudit('save', 'graphEdges', edgeId, ref, () => setDoc(ref, { from, to, weight }));
}
function deleteGraphEdge(from, to) {
  const edgeId = `${from}__${to}`;
  const ref = doc(db, 'graphEdges', edgeId);
  return withAudit('delete', 'graphEdges', edgeId, ref, () => deleteDoc(ref));
}

// ---- Backup: export / restore -----------------------------------------

// Reuses loadMapData() so export can never drift from what the live
// site actually reads — one source of truth for the data shape.
async function exportBackup() {
  const data = await loadMapData();
  return { exportedAt: new Date().toISOString(), ...data };
}

// Bulk-writes a previously exported snapshot back into Firestore in a
// single batch, and records ONE summary audit entry (not one per
// document — a restore is one deliberate action, not N separate edits).
async function restoreBackup(backup) {
  const { LOCATIONS, FLOOR_PLANS, GRAPH_NODES, GRAPH_EDGES } = backup;
  // Firestore allows at most 500 writes per batch, so the restore is split
  // into chunks. Documents in the backup are written (merged over what is
  // there); documents that exist now but not in the backup are left alone.
  const writes = [
    ...LOCATIONS.map(loc => [doc(db, 'locations', loc.id), loc]),
    ...Object.entries(FLOOR_PLANS).map(([bldId, plan]) => [doc(db, 'buildings', bldId), plan]),
    ...GRAPH_NODES.map(node => [doc(db, 'graphNodes', node.id), node]),
    ...GRAPH_EDGES.map(([from, to, weight]) => [doc(db, 'graphEdges', `${from}__${to}`), { from, to, weight }])
  ];
  const CHUNK = 400;
  for (let i = 0; i < writes.length; i += CHUNK) {
    const batch = writeBatch(db);
    writes.slice(i, i + CHUNK).forEach(([ref, data]) => batch.set(ref, data));
    await batch.commit();
  }
  await addDoc(collection(db, 'auditLog'), {
    ts: serverTimestamp(),
    adminEmail: auth.currentUser ? auth.currentUser.email : 'unknown',
    action: 'restore',
    summary: `Restored ${LOCATIONS.length} locations, ${Object.keys(FLOOR_PLANS).length} buildings, ` +
             `${GRAPH_NODES.length} graph nodes, ${GRAPH_EDGES.length} graph edges from a backup dated ${backup.exportedAt}`
  });
}

// ---- About / Links page content (admin-editable) -----------------------

async function loadAboutContent() {
  const snap = await getDoc(doc(db, 'siteContent', 'about'));
  return snap.exists() ? snap.data() : null;
}
function saveAboutContent(content) {
  const ref = doc(db, 'siteContent', 'about');
  return withAudit('save', 'siteContent', 'about', ref, () => setDoc(ref, content));
}

// ---- Activity log (read) -----------------------------------------------
//
// Cursor-based (not offset) pagination: pass the previous page's
// lastDoc snapshot as `after` to fetch the next `count` entries older
// than it, following Firestore's own startAfter(DocumentSnapshot)
// pattern. hasMore tells the caller whether a full page came back
// (there may be more beyond it) or not (this was the last page).
async function getAuditLog(count = 100, after = null) {
  const constraints = [orderBy('ts', 'desc'), limit(count)];
  if (after) constraints.push(startAfter(after));
  const q = query(collection(db, 'auditLog'), ...constraints);
  const snap = await getDocs(q);
  return {
    entries: snap.docs.map(d => ({ id: d.id, ...d.data() })),
    lastDoc: snap.docs.length ? snap.docs[snap.docs.length - 1] : null,
    hasMore: snap.docs.length === count
  };
}

// ---- Visitor analytics (write from the public map, read by admins) ------
//
// One document per event in `visitEvents`:
//   type 'session' — the map was opened (once per browser tab session)
//   type 'view'    — a location (or a room in it) was opened
// visitorId is a random UUID kept in this browser's localStorage: it lets
// the dashboard count *unique* visitors without collecting any personal
// data (no name, email or IP). Server timestamp, so a visitor's own
// clock can't skew the "access time" statistics.

function getVisitorId() {
  let id = localStorage.getItem('smcm_vid');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('smcm_vid', id);
  }
  return id;
}
function logVisitEvent(event) {
  return addDoc(collection(db, 'visitEvents'), {
    ts: serverTimestamp(),
    visitorId: getVisitorId(),
    ...event
  });
}
function logSessionStart() {
  if (sessionStorage.getItem('smcm_session_logged')) return;
  sessionStorage.setItem('smcm_session_logged', '1');
  return logVisitEvent({ type: 'session' });
}
// Every event from `since` (a Date) onward, newest first. `truncated`
// tells the dashboard the cap was hit, so it can say the oldest events
// in the range are missing instead of silently under-counting.
async function getVisitEvents(since, maxCount) {
  const q = query(collection(db, 'visitEvents'), where('ts', '>=', since), orderBy('ts', 'desc'), limit(maxCount));
  const snap = await getDocs(q);
  return {
    events: snap.docs.map(d => d.data()),
    truncated: snap.docs.length === maxCount
  };
}

// ---- Auth (for the admin login/edit panel) ----------------------------

function onAuthChange(callback) {
  onAuthStateChanged(auth, user => callback(user));
}
// Login/logout go into the same `auditLog` collection as edits, so they
// show up in the Activity Log with no extra plumbing. Only admin
// accounts are logged: firestore.rules only lets admins write auditLog,
// and a non-admin's sign-in isn't an admin activity anyway.
function logAuthEvent(action) {
  const user = auth.currentUser;
  return addDoc(collection(db, 'auditLog'), {
    ts: serverTimestamp(),
    adminEmail: user.email,
    uid: user.uid,
    action,
    summary: action === 'login' ? 'Signed in' : 'Signed out'
  });
}
// Called only from the sign-in form, so a returning session restored
// on page load (onAuthStateChanged) is correctly NOT logged as a login.
async function signIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  if (await checkIsAdmin(cred.user.uid)) await logAuthEvent('login');
  return cred;
}
// The logout entry has to be written BEFORE signOut(): once signed
// out there is no auth token, so the write would be denied. `finally`
// guarantees the sign-out still happens if the audit write fails
// (the error is still thrown afterwards) — a logging problem must
// never leave someone unable to sign out.
async function signOutUser() {
  try {
    if (auth.currentUser && await checkIsAdmin(auth.currentUser.uid)) await logAuthEvent('logout');
  } finally {
    await signOut(auth);
  }
}
// Matches firestore.rules: a user is admin only if a doc with their
// UID exists in /admins — that doc can only be created from the
// Firebase Console, never from client code.
async function checkIsAdmin(uid) {
  if (!uid) return false;
  const snap = await getDoc(doc(db, 'admins', uid));
  return snap.exists();
}

window.fb = {
  loadMapData,
  saveLocation, deleteLocation,
  saveBuilding, deleteBuilding,
  saveGraphNode, deleteGraphNode,
  saveGraphEdge, deleteGraphEdge,
  onAuthChange, signIn, signOutUser, checkIsAdmin,
  exportBackup, restoreBackup, getAuditLog,
  loadAboutContent, saveAboutContent,
  logVisitEvent, logSessionStart, getVisitEvents
};

// map.js (a classic script) is deferred by attribute and runs after
// this module, but if that ever changes, this event gives map.js a
// safe way to wait for window.fb instead of assuming load order.
window.dispatchEvent(new Event('fb-ready'));
