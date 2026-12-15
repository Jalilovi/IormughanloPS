import { authConfig } from '../auth-config.js';
import {mergeGuest,validProfile,validRecord} from '../logic/records.js';
import {pending,enqueue,acknowledge} from './answerQueue.js';
import {guestRecords, onStudyWrite, read, setStorageAccount, write } from './storageService.js';
import { invalidateContentCache } from './contentService.js';

export const accountEnabled = Boolean(authConfig.url && authConfig.publishableKey);
export const emailUsesCode = authConfig.emailMode !== 'link';
export let googleEnabled = authConfig.googleEnabled !== 'auto' && authConfig.googleEnabled !== false;
const listeners = new Set();
const queueKey = (id) => `sync-outbox:${id}`;
let client;
let user = null;
let state = accountEnabled ? 'loading' : 'guest';
let generation = 0;
let flushTimer;
let flushing = false;

export function accountState() { return { user, state }; }
export function onAccountChange(listener) { listeners.add(listener); return () => {listeners.delete(listener);}; }
function announce(reason) { listeners.forEach((listener) => listener(reason)); }

export async function isContentAdmin() {
  if (!user || !client) return false;
  const id = user.id;
  try {
    const { data, error } = await client.rpc('ips_is_admin');
    return user?.id === id && !error && data === true;
  } catch {
    return false;
  }
}

export async function getContentVersions(dataset) {
  const { data, error } = await client.from('ips_content_overrides')
    .select('state,document,updated_at').eq('dataset', dataset);
  if (error) throw error;
  return Object.fromEntries(data.map((row) => [row.state, row]));
}

export async function saveContentVersion(dataset, state, document) {
  const { error } = await client.from('ips_content_overrides').upsert({ dataset, state, document });
  if (error) throw error;
  if (state === 'published') invalidateContentCache();
}

async function loadGoogleAvailability() {
  if (authConfig.googleEnabled !== 'auto') return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const settingsUrl = new URL('/auth/v1/settings', authConfig.url);
    const response = await fetch(settingsUrl, { headers: { apikey: authConfig.publishableKey }, signal: controller.signal });
    if (response.ok) googleEnabled = (await response.json()).external?.google === true;
  } catch {
    // An unavailable settings request leaves Google sign-in inactive for this page load.
  } finally {
    clearTimeout(timeout);
  }
}

async function flush() {
  if (flushing || !client || !user || state === 'syncing') return;
  const id = user.id;
  const key = queueKey(id);
  const batch = read(key, []).filter(row=>validRecord(row.key,row.value));
  if (!batch.length) return;
  flushing = true;
  try {
    const { error } = await client.from('study_state').upsert(batch.map(({ key, value }) => ({ user_id: id, key, value })));
    if (error) throw error;
    await Promise.all(batch.filter(row=>row.session).map(row=>acknowledge(row).catch(()=>{})));
    const sent = new Set(batch.map((item) => item.token));
    write(key, read(key, []).filter((item) => !sent.has(item.token)));
    if (user?.id === id && state === 'offline') { state = 'ready'; announce(); }
  } catch {
    if (user?.id === id) { state = 'offline'; announce(); }
  } finally {
    flushing = false;
    if (user && (state !== 'offline' || user.id !== id) && read(queueKey(user.id), []).length) scheduleFlush();
  }
}

function scheduleFlush() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, 450);
}

onStudyWrite((id, key, value) => {
  if(!validRecord(key,value)){state='offline';announce();return;}
  const outbox = queueKey(id);
  const item={owner:id,session:key,key,value,token:crypto.randomUUID()};
  if(key.startsWith('practice:'))void enqueue(item).catch(()=>{ /* localStorage retains the outbox */ });
  write(outbox, [...read(outbox, []).filter((row) => row.key !== key), item]);
  scheduleFlush();
});

async function restore(session, retry = false) {
  const identity=session?.user?.id;
  if (!retry && identity && user?.id === identity && state!=='offline') return;
  const run = ++generation;
  // Never select an account cache using unverified persisted user metadata.
  if(!identity || user?.id!==identity){
    user=null;
    setStorageAccount(null);
    state=identity?'loading':'guest';
    announce();
  }
  if(!identity)return;
  let next;
  try{
    const {data,error}=await client.auth.getUser(session.access_token);
    if(generation!==run)return;
    if(error||data.user?.id!==identity){
      if(error && ![400,401,403,404].includes(error.status))throw error;
      user=null;
      setStorageAccount(null);
      state='guest';
      announce();
      return;
    }
    next=data.user;
  }catch{
    if(generation!==run)return;
    state=user?'offline':'unavailable';
    announce();
    return;
  }
  user=next;
  setStorageAccount(next.id);
  state='syncing';
  announce();
  try {
    const rows = [];
    for (let start = 0; ; start += 250) {
      const { data, error } = await client.from('study_state').select('key,value').eq('user_id', next.id)
        .order('key').range(start, start + 249);
      if (error) throw error;
      if (generation !== run) return;
      rows.push(...data);
      if (data.length < 250) break;
    }
    const durable=await pending(next.id).catch(()=>[]);
    if(generation!==run)return;
    const outbox=read(queueKey(next.id),[]);
    for(const row of durable){
      if(!row.key || row.owner!==next.id || !validRecord(row.key,row.value))continue;
      if(!outbox.some(item=>item.key===row.key))outbox.push(row);
    }
    write(queueKey(next.id),outbox);
    const queued = new Set(read(queueKey(next.id), []).map((entry) => entry.key));
    for (const row of rows) {
      if (validRecord(row.key,row.value) && !queued.has(row.key)) write(row.key, row.value, { notify: false });
    }
    state = 'ready';
    scheduleFlush();
  } catch {
    if (generation !== run) return;
    state = 'offline';
  }
  announce();
}

export function needsSession(route){
  if(!accountEnabled)return false;
  if(/^(account|admin|assignment)(\/|$)/.test(route))return true;
  try{
    const project=new URL(authConfig.url).hostname.split('.')[0];
    return Boolean(localStorage.getItem('sb-'+project+'-auth-token'));
  }catch{return true;}
}
let initialized;
export function initAccounts() { return initialized ??= bootstrap(); }
async function bootstrap() {
  if (!accountEnabled) return;
  try {
    const [{ createClient }] = await Promise.all([
      import('@supabase/supabase-js'),
      loadGoogleAvailability(),
    ]);
    client = createClient(authConfig.url, authConfig.publishableKey, {
      auth: { flowType: 'pkce', detectSessionInUrl: true },
    });
    client.auth.onAuthStateChange((_event, session) => { setTimeout(() => restore(session), 0); });
    addEventListener('online', async () => {
      if (state !== 'offline' && state !== 'unavailable') return scheduleFlush();
      const { data } = await client.auth.getSession();
      restore(data?.session, true);
    });
  } catch {
    state = 'unavailable';
    announce();
  }
}

function service() {
  if (!client) throw new Error('Authentication service unavailable');
  return client.auth;
}

export async function saveProfile(profile) {
  if (!user || !validProfile(profile)) throw new Error('Invalid profile');
  const id = user.id;
  const { data, error } = await service().updateUser({ data: { ips_profile: profile } });
  if (error) throw error;
  if (user?.id === id) {
    user = data.user;
    announce('profile-saved');
  }
}

export async function signInGoogle() {
  const redirectTo = location.origin + '/IormughanloPS/';
  const { error } = await service().signInWithOAuth({ provider: 'google', options: { redirectTo } });
  if (error) throw error;
}

export async function sendEmailCode(email) {
  const emailRedirectTo = location.origin + '/IormughanloPS/';
  const { error } = await service().signInWithOtp({ email, options: { emailRedirectTo } });
  if (error) throw error;
}

export async function verifyEmailCode(email, token) {
  const { error } = await service().verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

export async function signOut() {
  await flush();
  const { error } = await service().signOut({ scope: 'local' });
  if (error) throw error;
}

export async function pdfHeaders(){
  const token=user && (await client.auth.getSession()).data.session?.access_token;
  return {apikey:authConfig.publishableKey,...(token?{Authorization:'Bearer '+token}:{})};
}

export function canImportGuest(){
  return !!user && state==='ready' && !read('guest-transfer-owner') && guestRecords().size>0;
}
export function importGuest(){
  if(!canImportGuest())return false;
  const guest=guestRecords();
  const server=new Map();
  for(const key of guest.keys()){
    const saved=read(key);
    if(saved!=null)server.set(key,saved);
  }
  const {merged,conflicts}=mergeGuest(server,guest);
  if(!write('guest-transfer-owner',user.id))return false;
  for(const [key,value] of merged){
    if(JSON.stringify(server.get(key))!==JSON.stringify(value))write(key,value);
  }
  write('guest-transfer-conflicts:'+user.id,conflicts);
  return true;
}

export async function examRequest(owner,exam,action,item){
  if(!client || !owner || user?.id!==owner)throw Error('Account changed');
  const payload=item ? {operation:item.token,expected:item.expected,response:item.response}:{};
  const {data,error}=await client.rpc('ips_exam',{exam,action,...payload});
  if(error||user?.id!==owner)throw Error('Exam unavailable');
  return data;
}
