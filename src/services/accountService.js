import { authConfig } from '../auth-config.js';
import { onStudyWrite, read, setStorageAccount, write } from './storageService.js';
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
  const batch = read(key, []);
  if (!batch.length) return;
  flushing = true;
  try {
    const { error } = await client.from('study_state').upsert(batch.map(({ key, value }) => ({ user_id: id, key, value })));
    if (error) throw error;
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
  const outbox = queueKey(id);
  write(outbox, [...read(outbox, []).filter((row) => row.key !== key), { key, value, token: crypto.randomUUID() }]);
  scheduleFlush();
});

async function restore(session, retry = false) {
  const next = session?.user ?? null;
  if (!retry && next?.id && user?.id === next.id) return;
  const run = ++generation;
  user = next;
  setStorageAccount(next?.id ?? null);
  state = next ? 'syncing' : 'guest';
  announce();
  if (!next) return;
  refreshProfile(next);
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
    const queued = new Set(read(queueKey(next.id), []).map((entry) => entry.key));
    for (const row of rows) {
      if (!queued.has(row.key)) write(row.key, row.value, { notify: false });
    }
    state = 'ready';
    scheduleFlush();
  } catch {
    if (generation !== run) return;
    state = 'offline';
  }
  announce();
}

async function refreshProfile(previousUser) {
  try {
    const { data } = await client.auth.getUser();
    if (user === previousUser && data?.user?.id === previousUser.id &&
      JSON.stringify(data.user.user_metadata) !== JSON.stringify(previousUser.user_metadata)) {
      user = data.user;
      announce();
    }
  } catch { /* Keep the current session data if the profile request fails. */ }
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
      if (state !== 'offline') return scheduleFlush();
      const { data } = await client.auth.getSession();
      if (data?.session) restore(data.session, true);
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
  if (!user) throw new Error('Sign-in required');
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
