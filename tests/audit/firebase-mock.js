// Firebase em memória para auditoria manual: mesmas funções que src/firebase.js exporta,
// persistidas no localStorage do navegador. Nada sai da máquina.
import SEED from 'virtual:audit-seed';

const KEY = 'audit-firestore-v1';
const LATENCY = 40;
const wait = (ms = LATENCY) => new Promise(r => setTimeout(r, ms));

class Timestamp {
  constructor(iso) { this._iso = iso; const ms = Date.parse(iso); this.seconds = Math.floor(ms / 1000); this.nanoseconds = 0; }
  toDate() { return new Date(this._iso); }
  toMillis() { return Date.parse(this._iso); }
  toJSON() { return { __ts: this._iso }; }
}
const revive = v => {
  if (Array.isArray(v)) return v.map(revive);
  if (v && typeof v === 'object') {
    if (v.__ts) return new Timestamp(v.__ts);
    if (v.__serverTimestamp) return new Timestamp(new Date().toISOString());
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]));
  }
  return v;
};
const clone = v => JSON.parse(JSON.stringify(v));

function initialDb() {
  const db = {};
  const base = `users/${SEED.uid}`;
  for (const [col, list] of Object.entries(SEED.collections)) for (const item of list) db[`${base}/${col}/${item.id}`] = clone(item);
  for (const [path, data] of Object.entries(SEED.docs)) db[`${base}/${path}`] = clone(data);
  return db;
}
const params = new URLSearchParams(location.search);
if (params.has('reset')) { localStorage.removeItem(KEY); localStorage.removeItem('dash_session_id'); }
let DB = JSON.parse(localStorage.getItem(KEY) || 'null') || initialDb();
const persist = () => localStorage.setItem(KEY, JSON.stringify(DB));
persist();
window.__auditDB = () => DB;
window.__auditWrites = [];
window.__auditFailWrites = false;

const listeners = new Map(); // path -> Set(cb)
const notify = path => (listeners.get(path) || new Set()).forEach(cb => setTimeout(() => cb(snapDoc(path)), 0));

export const db = { __db: true };
export const provider = {};
export const auth = { currentUser: { uid: SEED.uid, email: 'auditoria@example.invalid', displayName: 'Usuário Auditoria', emailVerified: true, photoURL: '' } };
const authListeners = new Set();

const join = segs => segs.join('/');
let autoId = 0;
export function collection(_db, ...segs) { return { type: 'collection', path: join(segs) }; }
export function doc(first, ...segs) {
  if (first && first.type === 'collection') {
    const id = segs[0] || `auto${Date.now().toString(36)}${(autoId++).toString(36)}`;
    return { type: 'doc', path: `${first.path}/${id}`, id };
  }
  const path = join(segs);
  return { type: 'doc', path, id: segs[segs.length - 1] };
}
export const serverTimestamp = () => ({ __serverTimestamp: true });
export const query = (ref, ...constraints) => ({ ...ref, constraints });
export const orderBy = (field, dir = 'asc') => ({ kind: 'orderBy', field, dir });
export const where = (field, op, value) => ({ kind: 'where', field, op, value });

function snapDoc(path) {
  const data = DB[path];
  const id = path.split('/').pop();
  return { id, ref: { type: 'doc', path, id }, exists: () => data !== undefined, data: () => (data === undefined ? undefined : revive(clone(data))) };
}
const materialize = v => JSON.parse(JSON.stringify(v, (k, x) => (x && x.__serverTimestamp ? { __ts: new Date().toISOString() } : x)));

async function write(op, path, payload) {
  await wait();
  window.__auditWrites.push({ op, path, payload: payload && clone(materialize(payload)) });
  if (window.__auditFailWrites) throw Object.assign(new Error('Falha simulada de rede'), { code: 'unavailable' });
  applyWrite(op, path, payload);
  persist(); notify(path);
}
function setNested(obj, dotted, value) {
  const keys = dotted.split('.'); let o = obj;
  keys.slice(0, -1).forEach(k => { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
  o[keys.at(-1)] = value;
}
function applyWrite(op, path, payload) {
  const data = payload && materialize(payload);
  if (op === 'delete') delete DB[path];
  else if (op === 'set') DB[path] = data;
  else if (op === 'merge') DB[path] = { ...(DB[path] || {}), ...data };
  else if (op === 'update') {
    if (DB[path] === undefined) throw Object.assign(new Error('No document to update: ' + path), { code: 'not-found' });
    const next = clone(DB[path]);
    for (const [k, v] of Object.entries(data)) k.includes('.') ? setNested(next, k, v) : (next[k] = v);
    DB[path] = next;
  }
}

export async function getDoc(ref) { await wait(10); return snapDoc(ref.path); }
export async function getDocs(ref) {
  await wait(10);
  const prefix = ref.path + '/';
  let docs = Object.keys(DB).filter(p => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map(snapDoc);
  for (const c of ref.constraints || []) {
    if (c.kind === 'where' && c.op === '==') docs = docs.filter(d => d.data()[c.field] === c.value);
    if (c.kind === 'orderBy') docs.sort((a, b) => String(a.data()[c.field]?.toMillis?.() ?? a.data()[c.field] ?? '').localeCompare(String(b.data()[c.field]?.toMillis?.() ?? b.data()[c.field] ?? '')) * (c.dir === 'desc' ? -1 : 1));
  }
  return { docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn) };
}
export async function addDoc(colRef, data) { const ref = doc(colRef); await write('set', ref.path, data); return ref; }
export const setDoc = (ref, data, opts) => write(opts?.merge ? 'merge' : 'set', ref.path, data);
export const updateDoc = (ref, data) => write('update', ref.path, data);
export const deleteDoc = ref => write('delete', ref.path);
export function writeBatch() {
  const ops = [];
  return {
    set: (ref, data, opts) => ops.push([opts?.merge ? 'merge' : 'set', ref.path, data]),
    update: (ref, data) => ops.push(['update', ref.path, data]),
    delete: ref => ops.push(['delete', ref.path]),
    commit: async () => {
      await wait();
      window.__auditWrites.push({ op: 'batch', count: ops.length });
      if (window.__auditFailWrites) throw new Error('Falha simulada de rede');
      ops.forEach(o => applyWrite(...o)); persist(); ops.forEach(o => notify(o[1]));
    },
  };
}
export function onSnapshot(ref, cb) {
  if (!listeners.has(ref.path)) listeners.set(ref.path, new Set());
  listeners.get(ref.path).add(cb);
  // Como o Firestore real: o primeiro evento chega do servidor depois de um tempo.
  setTimeout(() => cb(snapDoc(ref.path)), 120);
  return () => listeners.get(ref.path)?.delete(cb);
}
export const enableMultiTabIndexedDbPersistence = async () => {};

// ── Auth ──
export function onAuthStateChanged(_auth, cb) { authListeners.add(cb); setTimeout(() => cb(auth.currentUser), 30); return () => authListeners.delete(cb); }
export async function fbSignOut() { auth.currentUser = null; window.__auditSignedOut = (window.__auditSignedOut || 0) + 1; authListeners.forEach(cb => cb(null)); }
const notAvailable = name => async () => { throw new Error(`${name} indisponível na auditoria`); };
export const signInWithPopup = notAvailable('signInWithPopup');
export const deleteUser = notAvailable('deleteUser');
export const createUserWithEmailAndPassword = notAvailable('createUser');
export const signInWithEmailAndPassword = notAvailable('signIn');
export const sendPasswordResetEmail = notAvailable('sendPasswordResetEmail');
export const updateProfile = async () => {};
export const updatePassword = notAvailable('updatePassword');
export const reauthenticateWithCredential = notAvailable('reauthenticate');
export const EmailAuthProvider = { credential: () => ({}) };
export const fetchSignInMethodsForEmail = async () => [];
