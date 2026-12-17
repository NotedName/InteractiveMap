// One-time migration: pushes the current map-data.js content into
// Firestore, so the live site can switch from hardcoded data to
// Firestore as its source of truth.
//
// Setup (once):
//   1. npm install firebase-admin --save-dev
//   2. Firebase Console → Project Settings → Service Accounts →
//      "Generate new private key" → save the file as
//      scripts/serviceAccountKey.json (keep this file private —
//      it is NOT the same as the public web config, and must never
//      be committed or shipped to the browser).
//   3. Run: node scripts/seed-firestore.js
//
// Safe to re-run: it overwrites each document with the current
// map-data.js content (last write wins), it does not duplicate data.

const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { LOCATIONS, FLOOR_PLANS, GRAPH_NODES, GRAPH_EDGES } = require('../map-data.js');

initializeApp({
  credential: cert(require(path.join(__dirname, 'serviceAccountKey.json')))
});
const db = getFirestore();

async function seed() {
  const batch = db.batch();

  LOCATIONS.forEach(loc => {
    batch.set(db.collection('locations').doc(loc.id), loc);
  });

  Object.entries(FLOOR_PLANS).forEach(([bldId, plan]) => {
    batch.set(db.collection('buildings').doc(bldId), plan);
  });

  GRAPH_NODES.forEach(node => {
    batch.set(db.collection('graphNodes').doc(node.id), node);
  });

  GRAPH_EDGES.forEach(([from, to, weight]) => {
    // Edges are already listed in both directions in GRAPH_EDGES,
    // so each direction gets its own doc.
    batch.set(db.collection('graphEdges').doc(`${from}__${to}`), { from, to, weight });
  });

  await batch.commit();
  console.log(
    `Seeded ${LOCATIONS.length} locations, ${Object.keys(FLOOR_PLANS).length} buildings, ` +
    `${GRAPH_NODES.length} graph nodes, ${GRAPH_EDGES.length} graph edges.`
  );
  console.log('CATEGORY is app config (colors/labels), not migrated — it stays in map-data.js.');
}

seed().catch(err => { console.error('Seed failed:', err); process.exit(1); });
