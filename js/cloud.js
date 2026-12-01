// WorkShift online (2026-12-02, the user: "să le apară și la restul colegilor când trimit o solicitare de schimb de tură",
// "și să apară și pozele de profil"). Supabase: sign-in with a code by e-mail, one team per person, shared rosters for the
// next weeks, swap requests with accept/decline, profile photos. Everything else stays on the phone.
import { SUPABASE_URL, SUPABASE_ANON } from './cloud-config.js';
import { S, save, typeById, audit } from './store.js';
import { addDays, todayKey } from './dates.js';

export const configured = () => !!(SUPABASE_URL && SUPABASE_ANON);
let sb = null, me = null, chan = null;
const listeners = new Set();
export const onCloud = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = ev => listeners.forEach(f => { try { f(ev); } catch { /* */ } });

export async function client() {
  if (!configured()) return null;
  if (sb) return sb;
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.45.4');
  sb = createClient(SUPABASE_URL, SUPABASE_ANON, { auth: { persistSession: true, storageKey: 'ws:auth', detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_e, session) => { me = session?.user || null; emit({ type: 'auth' }); if (me) { subscribe(); syncUp().catch(() => {}); } });
  const { data } = await sb.auth.getSession(); me = data.session?.user || null;
  if (me) { subscribe(); syncUp().catch(() => {}); }
  return sb;
}
export const user = () => me;

export async function sendCode(email) {
  const c = await client();
  const { error } = await c.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
}
export async function verifyCode(email, token) {
  const c = await client();
  const { data, error } = await c.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'email' });
  if (error) throw error;
  me = data.user; emit({ type: 'auth' }); await syncUp(); return me;
}
/** Sign-in without e-mail: an account tied to this phone (the built-in e-mail sender of Supabase only mails the
 *  project's own members, so colleagues could not receive codes). The team code is what keeps strangers out. */
export async function signInPhone() {
  const c = await client();
  const { data, error } = await c.auth.signInAnonymously();
  if (error) throw new Error(/anonymous/i.test(error.message) ? 'Conectarea fără e-mail nu e încă pornită pe server.' : error.message);
  me = data.user; emit({ type: 'auth' }); await syncUp(); return me;
}
export async function signOut() { const c = await client(); await c.auth.signOut(); me = null; emit({ type: 'auth' }); }

/** My profile row (with the team). */
export async function myProfile() {
  const c = await client(); if (!me) return null;
  const { data } = await c.from('profiles').select('*, team:teams(*)').eq('id', me.id).maybeSingle();
  return data;
}

/** Name, grade and photo from the local profile, plus my shifts from yesterday to +75 days. */
export async function syncUp() {
  const c = await client(); if (!me) return;
  const p = S.profile || {};
  const display = [p.prenume, p.nume].filter(Boolean).join(' ').trim() || (me.email || '').split('@')[0];
  let avatar_url;
  if (p.foto && p.foto.startsWith('data:') && S.cloudFoto !== hash(p.foto)) {
    const blob = await (await fetch(p.foto)).blob();
    const path = `${me.id}/avatar.jpg`;
    const { error } = await c.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '60' });
    if (!error) { avatar_url = `${c.storage.from('avatars').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`; S.cloudFoto = hash(p.foto); save(); }
  }
  const row = { id: me.id, display_name: display, grade: (p.grad || '').trim(), updated_at: new Date().toISOString() };
  if (avatar_url) row.avatar_url = avatar_url;
  const { data: cur } = await c.from('profiles').select('id, team_id').eq('id', me.id).maybeSingle();
  if (cur) await c.from('profiles').update(row).eq('id', me.id); else await c.from('profiles').insert(row);
  await pushRoster(cur?.team_id ?? null);
  await applyAccepted();
}
/** My shifts from yesterday to +75 days, for the team. */
async function pushRoster(teamId) {
  const c = await client(); if (!me) return;
  if (teamId === undefined) { const { data } = await c.from('profiles').select('team_id').eq('id', me.id).maybeSingle(); teamId = data?.team_id ?? null; }
  const shifts = {}; const t0 = addDays(todayKey(), -1);
  for (let i = 0; i < 77; i++) { const k = addDays(t0, i); const t = typeById(S.shifts[k]); if (t) shifts[k] = { code: t.code, name: t.name, start: t.start || '', end: t.end || '', color: t.color, work: !!t.work }; }
  await c.from('rosters').upsert({ user_id: me.id, team_id: teamId, shifts, updated_at: new Date().toISOString() });
}
const hash = s => { let h = 0; for (let i = 0; i < s.length; i += 7) h = (h * 31 + s.charCodeAt(i)) | 0; return `${s.length}:${h}`; };

export async function createTeam(name) { const c = await client(); const { data, error } = await c.rpc('create_team', { team_name: name }); if (error) throw error; await syncUp(); return data; }
export async function joinTeam(code) { const c = await client(); const { data, error } = await c.rpc('join_team', { team_code: code }); if (error) throw error; await syncUp(); return data; }
export async function leaveTeam() { const c = await client(); const { error } = await c.rpc('leave_team'); if (error) throw error; }

/** Team members with their shifts. */
export async function team() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return { prof, members: [] };
  const [{ data: ps }, { data: rs }] = await Promise.all([c.from('profiles').select('*').eq('team_id', prof.team_id), c.from('rosters').select('*').eq('team_id', prof.team_id)]);
  const roster = Object.fromEntries((rs || []).map(r => [r.user_id, r.shifts || {}]));
  return { prof, members: (ps || []).map(p => ({ ...p, shifts: roster[p.id] || {}, me: p.id === me.id })).sort((a, b) => (b.me - a.me) || a.display_name.localeCompare(b.display_name, 'ro')) };
}

export async function requests() {
  const c = await client(); if (!me) return [];
  const { data } = await c.from('swap_requests').select('*').or(`from_user.eq.${me.id},to_user.eq.${me.id}`).order('created_at', { ascending: false }).limit(60);
  return data || [];
}
export async function sendRequest({ to, day, give, take, note }) {
  const c = await client(); const prof = await myProfile();
  const { error } = await c.from('swap_requests').insert({ team_id: prof.team_id, from_user: me.id, to_user: to, day, give, take, note: note || '' });
  if (error) throw error;
}
export async function decide(id, accept) { const c = await client(); const { error } = await c.rpc('decide_swap', { req: id, accept }); if (error) throw error; await applyAccepted(); }
export async function cancel(id) { const c = await client(); const { error } = await c.rpc('cancel_swap', { req: id }); if (error) throw error; }

/** An accepted swap changes my day in the local calendar (once). Codes are matched to my own shift types. */
export async function applyAccepted() {
  const list = await requests(); S.cloudApplied ||= []; let n = 0;
  for (const r of list) {
    if (r.status !== 'accepted' || S.cloudApplied.includes(r.id)) continue;
    const mine = r.from_user === me.id ? r.take : r.give;  // what I work that day after the swap
    const t = mine ? S.types.find(x => x.code === mine.code) || S.types.find(x => x.name === mine.name) : null;
    if (t || !mine) { if (t) S.shifts[r.day] = t.id; else delete S.shifts[r.day]; audit(`Schimb de tură acceptat online: ${r.day}`); n++; }
    S.cloudApplied.push(r.id);
  }
  if (n) { save(); emit({ type: 'applied', n }); await pushRoster(); }
}

function subscribe() {
  if (chan || !sb || !me) return;
  chan = sb.channel('swaps-' + me.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'swap_requests', filter: `to_user=eq.${me.id}` }, p => emit({ type: 'incoming', row: p.new }))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'swap_requests', filter: `from_user=eq.${me.id}` }, p => { emit({ type: 'answered', row: p.new }); applyAccepted().catch(() => {}); })
    .subscribe();
}
