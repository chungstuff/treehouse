// Secret Paws progress (2026-12-20).
//
// Saved on this device first (localStorage), so it ALWAYS works. Also mirrored
// to Firestore doc codes/{kid} so it can follow a kid across devices -- that
// part needs one Firestore security rule Chris adds once (see
// secret-paws-PRD.md, "Human tasks"). Until then every Firestore call fails
// soft and the game simply keeps using this device's copy.
import { firebaseConfig, isPlaceholder } from '../shared/firebase-config.js';

const LOCAL_KEY = (kid) => `secretpaws:${kid}`;

function readLocal(kid) {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY(kid))) || { solved: {}, fills: {}, mail: {} }; }
  catch (e) { return { solved: {}, fills: {}, mail: {} }; }
}
function writeLocal(kid, data) {
  try { localStorage.setItem(LOCAL_KEY(kid), JSON.stringify(data)); } catch (e) { /* best effort */ }
}

let remote = null; // { db, doc, getDoc, setDoc } once loaded
async function loadRemote() {
  if (remote !== null || isPlaceholder) return remote;
  try {
    const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
    const { getFirestore, doc, getDoc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    remote = { db: getFirestore(app), doc, getDoc, setDoc };
  } catch (e) {
    remote = false;
  }
  return remote;
}

export async function loadProgress(kid) {
  const local = readLocal(kid);
  const r = await loadRemote();
  if (r) {
    try {
      const snap = await r.getDoc(r.doc(r.db, 'codes', kid));
      if (snap.exists()) {
        // Merge: a note solved on ANY device counts as solved.
        Object.assign(local.solved, snap.data().solved || {});
        writeLocal(kid, local);
      }
    } catch (e) { /* rule not added yet, or offline: keep the local copy */ }
  }
  return local;
}

export function saveProgress(kid, data) {
  writeLocal(kid, data);
  loadRemote().then(r => {
    if (!r) return;
    r.setDoc(r.doc(r.db, 'codes', kid), { solved: data.solved, updatedAt: new Date().toISOString() })
      .catch(() => { /* fails soft until the Firestore rule exists */ });
  });
}
