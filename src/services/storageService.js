// All localStorage access lives here. Never store secrets (keys, tokens, passwords).
const PREFIX = 'iph:';
const memory = new Map();
const listeners = new Set();
let account = null;

const isStudyKey = (key) => /^(?:done-topics(?:-v2)?$|topic:|practice:|quiz-history:)/.test(key);
const scoped = (key) => account && (isStudyKey(key) || key.startsWith('simulation:')) ? `account:${account}:${key}` : key;

export function setStorageAccount(id) { account = id; }
export function onStudyWrite(listener) { listeners.add(listener); }

export function studyKeys(prefix) {
  const full = PREFIX + scoped(prefix);
  const keys = new Set([...memory.keys()]);
  try {
    for (let i = 0; i < localStorage.length; i++) keys.add(localStorage.key(i));
  } catch { /* Use the in-memory cache. */ }
  return [...keys].filter((key) => key?.startsWith(full)).map((key) => prefix + key.slice(full.length));
}

export function read(key, fallback = null) {
  try {
    const path = PREFIX + scoped(key);
    const raw = memory.has(path) ? memory.get(path) : localStorage.getItem(path);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback; // storage blocked or data corrupted
  }
}

export function write(key, value, { notify = true } = {}) {
  const path = PREFIX + scoped(key);
  const encoded = JSON.stringify(value);
  memory.set(path, encoded);
  if (notify && account && isStudyKey(key)) listeners.forEach((listener) => listener(account, key, value));
  try {
    localStorage.setItem(path, encoded);
    return true;
  } catch {
    return false;
  }
}

export function guestRecords(){
  const records=new Map();
  try {
    for(let i=0;i<localStorage.length;i++){
      const path=localStorage.key(i);
      if(!path?.startsWith(PREFIX))continue;
      const key=path.slice(PREFIX.length);
      if(!isStudyKey(key))continue;
      try {records.set(key,JSON.parse(localStorage.getItem(path)))} catch { /* Leave unreadable data untouched. */ }
    }
  } catch { /* Storage is optional. */ }
  return records;
}
