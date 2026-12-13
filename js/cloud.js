// WorkShift online (2026-12-02, the user: "să le apară și la restul colegilor când trimit o solicitare de schimb de tură",
// "și să apară și pozele de profil"). Supabase: sign-in with a code by e-mail, one team per person, shared rosters for the
// next weeks, swap requests with accept/decline, profile photos. Everything else stays on the phone.
import { SUPABASE_URL, SUPABASE_ANON } from './cloud-config.js';
import { S, save, typeById, audit } from './store.js';
import { addDays, todayKey } from './dates.js';
import { nameScore } from './parse.js';
import { canonical } from './people.js';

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
  if (me) { subscribe(); syncUp().catch(() => {}); startTeam().catch(() => {}); }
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
  const row = { id: me.id, display_name: display, grade: (p.grad || '').trim(), phone: (p.telefon || '').trim().slice(0, 30), updated_at: new Date().toISOString() };
  if (avatar_url) row.avatar_url = avatar_url;
  const { data: cur } = await c.from('profiles').select('id, team_id').eq('id', me.id).maybeSingle();
  if (cur) await c.from('profiles').update(row).eq('id', me.id); else await c.from('profiles').upsert(row);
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

export async function createTeam(name) { const c = await client(); const { data, error } = await c.rpc('create_team', { team_name: name }); if (error) throw error; await syncUp(); await startTeam(); try { localStorage.setItem('ws:team', '1'); } catch { /* */ } return data; }
export async function joinTeam(code) { const c = await client(); const { data, error } = await c.rpc('join_team', { team_code: code }); if (error) throw error; await syncUp(); await startTeam(); try { localStorage.setItem('ws:team', '1'); } catch { /* */ } return data; }
export async function renameTeam(name) { const c = await client(); const { data, error } = await c.rpc('rename_team', { new_name: name }); if (error) throw error; return data; }
export async function removeMember(id) { const c = await client(); const { error } = await c.rpc('remove_member', { member: id }); if (error) throw error; }
export async function leaveTeam() { const c = await client(); const { error } = await c.rpc('leave_team'); if (error) throw error; }

/** Team members with their shifts. */
export async function team() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return { prof, members: [] };
  const [{ data: ps }, { data: rs }] = await Promise.all([c.from('profiles').select('*').eq('team_id', prof.team_id), c.from('rosters').select('*').eq('team_id', prof.team_id)]);
  const roster = Object.fromEntries((rs || []).map(r => [r.user_id, r.shifts || {}]));
  const faces = {}; for (const p of ps || []) if (p.avatar_url) { if (p.roster_name) faces[p.roster_name] = p.avatar_url; if (p.display_name) faces[p.display_name] = p.avatar_url; } S.teamFaces = faces; S.teamGrades = Object.fromEntries((ps || []).filter(p => p.grade).flatMap(p => [[p.roster_name || p.display_name, p.grade], [p.display_name, p.grade]])); save();
  return { prof, members: (ps || []).map(p => ({ ...p, shifts: roster[p.id] || {}, me: p.id === me.id })).sort((a, b) => (b.me - a.me) || a.display_name.localeCompare(b.display_name, 'ro')) };
}

export async function requests() {
  const c = await client(); if (!me) return [];
  const { data } = await c.from('swap_requests').select('*').or(`from_user.eq.${me.id},to_user.eq.${me.id}`).order('created_at', { ascending: false }).limit(60);
  return data || [];
}
export async function sendRequest({ to, day, give, take, note }) {
  const c = await client(); const prof = await myProfile();
  const { data, error } = await c.from('swap_requests').insert({ team_id: prof.team_id, from_user: me.id, to_user: to, day, give, take, note: note || '' }).select().single();
  if (error) throw error;
  // a notification on the colleague's phone, also with the app closed
  try { await c.functions.invoke('push', { body: { action: 'swap', request_id: data.id } }); } catch { /* the request is there anyway */ }
  return data;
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

/* ═════════════ 2026-12-02: one planning for the whole team, patrol alarm, patrol location ═════════════ */
const codeOf = id => typeById(id)?.code ?? null;
/** The local shift type for a code from the team planning (made from the team's definition when missing). */
function localType(code, defs) {
  if (!code) return null;
  let t = S.types.find(x => x.code === code);
  if (!t) { const d = (defs || []).find(x => x.code === code); if (!d) return null; t = { id: 'T' + Math.random().toString(36).slice(2, 8), code: d.code, name: d.name || d.code, start: d.start || '', end: d.end || '', color: d.color || '#94A3B8', work: !!d.work }; S.types.push(t); }
  return t.id;
}
/** After importing a planning: the whole table goes to the team, so colleagues don't have to import it. */
export async function pushTeamRoster(myName) {
  const c = await client(); if (!me) return false;
  const prof = await myProfile(); if (!prof?.team_id) return false;
  const people = {}; const days = new Set();
  const mine = {}; for (const [k, id] of Object.entries(S.shifts)) { mine[k] = codeOf(id); days.add(k.slice(0, 7)); }
  const name = (myName || prof.roster_name || prof.display_name || 'Eu').trim();
  people[name] = mine;
  // the colleagues as I have them saved (my corrections applied), the same person once
  for (const [raw, row] of Object.entries(S.roster || {})) { const nm = canonical(raw); people[nm] ||= {}; for (const [k, id] of Object.entries(row)) if (people[nm][k] == null || nm === raw) people[nm][k] = codeOf(id); }
  const types = S.types.map(t => ({ code: t.code, name: t.name, start: t.start || '', end: t.end || '', color: t.color, work: !!t.work }));
  const { data: cur } = await c.from('team_rosters').select('data').eq('team_id', prof.team_id).maybeSingle();
  // keep months that this upload doesn't cover
  const old = cur?.data?.people || {};
  for (const [nm, row] of Object.entries(old)) { people[nm] ||= {}; for (const [k, v] of Object.entries(row)) if (!days.has(k.slice(0, 7)) && people[nm][k] === undefined) people[nm][k] = v; }
  const data = { types, people, months: [...new Set([...(cur?.data?.months || []), ...days])].sort() };
  const { error } = await c.from('team_rosters').upsert({ team_id: prof.team_id, data, updated_by: me.id, updated_at: new Date().toISOString() });
  if (error) throw error;
  if (!prof.roster_name) await c.from('profiles').update({ roster_name: name }).eq('id', me.id);
  return true;
}
/** My row in the planning from a typed name ("Bet", "Beteringhe Andrei"): the one clear best match, else null. */
export function bestName(names, typed) {
  const q = (typed || S.cloudTypedName || [S.profile?.nume, S.profile?.prenume].filter(Boolean).join(' ')).trim(); if (!q) return null;
  const sc = names.map(n => ({ n, s: nameScore(n, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  if (!sc.length) return null; if (sc.length > 1 && sc[1].s >= sc[0].s - .5) return null; return sc[0].n;
}
export function rankNames(names, typed) { const q = (typed || '').trim(); if (!q) return names; return names.map(n => ({ n, s: nameScore(n, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.n); }
/** Names in the team planning (to pick who I am). */
export async function rosterNames() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return [];
  const { data } = await c.from('team_rosters').select('data').eq('team_id', prof.team_id).maybeSingle();
  return Object.keys(data?.data?.people || {}).sort((a, b) => a.localeCompare(b, 'ro'));
}
export async function setRosterName(name) { const c = await client(); await c.from('profiles').update({ roster_name: name }).eq('id', me.id); S.cloudRosterAt = null; save(); await pullTeamRoster(); }
/** The team planning → my calendar (my row) and the colleagues' rows. */
export async function pullTeamRoster() {
  const c = await client(); if (!me) return false;
  const prof = await myProfile(); if (!prof?.team_id) return false;
  const { data } = await c.from('team_rosters').select('data, updated_at').eq('team_id', prof.team_id).maybeSingle();
  if (!data?.data?.people) return false;
  if (S.cloudRosterAt === data.updated_at && prof.roster_name === S.cloudName) return false;
  const { people, types } = data.data; let myName = prof.roster_name; const before = { ...S.shifts }; const hadPlan = !!S.cloudRosterAt || Object.keys(before).length > 0;
  // not chosen yet: find me in the planning by the name I typed (or my profile name), if it's clear who I am
  if (!myName) { const m = bestName(Object.keys(people)); if (m) { myName = m; await c.from('profiles').update({ roster_name: m }).eq('id', me.id); } }
  if (myName && people[myName]) for (const [k, code] of Object.entries(people[myName])) { const id = localType(code, types); if (id) S.shifts[k] = id; else delete S.shifts[k]; }
  S.roster = {};
  for (const [nm, row] of Object.entries(people)) { if (nm === myName) continue; S.roster[nm] = {}; for (const [k, code] of Object.entries(row)) { const id = localType(code, types); if (id) S.roster[nm][k] = id; } }
  S.swapMarks = data.data.swaps || {};
  S.cloudRosterAt = data.updated_at; S.cloudName = myName; save();
  if (hadPlan) import('./views/hub.js').then(h => h.noteScheduleChange(before, data.updated_at)).catch(() => {});
  emit({ type: 'roster' }); return true;
}

// ── sleep mode, alarm, responses ──
export async function setSleeping(on) { const c = await client(); await c.from('profiles').update({ sleeping: !!on }).eq('id', me.id); S.settings.sleeping = !!on; save(); }
const here = () => new Promise(res => { if (!navigator.geolocation) return res(null); navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 20000 }); });
export async function sendAlarm(kind, note) {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) throw new Error('Intră întâi într-o echipă');
  const pos = await here();
  const { data, error } = await c.from('alarms').insert({ team_id: prof.team_id, from_user: me.id, kind: kind || 'Alarmă', note: note || '', lat: pos?.lat ?? null, lng: pos?.lng ?? null, acc: pos?.acc ?? null }).select().single();
  if (error) throw error;
  let push = null; try { const r = await c.functions.invoke('push', { body: { action: 'alarm', alarm_id: data.id } }); push = r.data; } catch { /* the in-app alarm still reaches whoever has the app open */ }
  return { alarm: data, push, pos };
}
export async function activeAlarms() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return [];
  const since = new Date(Date.now() - 6 * 3600e3).toISOString();
  const { data } = await c.from('alarms').select('*').eq('team_id', prof.team_id).is('resolved_at', null).gte('created_at', since).order('created_at', { ascending: false });
  const ids = (data || []).map(a => a.id);
  const { data: resp } = ids.length ? await c.from('alarm_responses').select('*').in('alarm_id', ids) : { data: [] };
  return (data || []).map(a => ({ ...a, responses: (resp || []).filter(r => r.alarm_id === a.id), mine: a.from_user === me.id }));
}
export async function respondAlarm(id, accept) { const c = await client(); const prof = await myProfile(); const { error } = await c.from('alarm_responses').upsert({ alarm_id: id, user_id: me.id, team_id: prof.team_id, accept }); if (error) throw error; }
export async function resolveAlarm(id) { const c = await client(); await c.from('alarms').update({ resolved_at: new Date().toISOString() }).eq('id', id); }

// ── location of the patrol (only while someone shares it; latest point only, expires) ──
let watch = null, lastSent = 0, wake = null;
/** Resume sharing after the app comes back (the location stops while the phone is locked). */
export function resumeLocation() { if (S.locUntil && new Date(S.locUntil) > new Date() && watch == null && me) shareLocation(new Date(S.locUntil).getTime()).catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { resumeLocation(); if (watch != null && !wake) navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {}); } });
export const sharing = () => watch != null;
export async function shareLocation(untilMs) {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) throw new Error('Intră întâi într-o echipă');
  if (!navigator.geolocation) throw new Error('Telefonul nu dă locația');
  const until = new Date(Math.min(untilMs || Date.now() + 3600e3, Date.now() + 12.9 * 3600e3)).toISOString(); S.locUntil = until; save();
  const send = async p => { if (Date.now() - lastSent < 3000) return; lastSent = Date.now(); if (new Date(S.locUntil) < new Date()) { stopLocation(); return; }
    await c.from('locations').upsert({ user_id: me.id, team_id: prof.team_id, lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, updated_at: new Date().toISOString(), expires_at: S.locUntil }); };
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition(p => send(p).catch(() => {}), () => {}, { enableHighAccuracy: true, maximumAge: 2000 });
  // keep the screen on while sharing (the browser stops the location when the phone locks)
  try { wake = await navigator.wakeLock?.request('screen'); } catch { /* */ }
}
export async function stopLocation() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; try { await wake?.release(); } catch { /* */ } wake = null; S.locUntil = null; save(); try { const c = await client(); await c.from('locations').delete().eq('user_id', me.id); } catch { /* */ } }
export async function teamLocations() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return [];
  const [{ data: locs }, { data: ps }] = await Promise.all([c.from('locations').select('*').eq('team_id', prof.team_id), c.from('profiles').select('id, display_name, avatar_url').eq('team_id', prof.team_id)]);
  return (locs || []).map(l => ({ ...l, who: ps?.find(p => p.id === l.user_id) || {}, me: l.user_id === me.id }));
}

// ── push (alarm with the phone locked) ──
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, ch => ch.charCodeAt(0)); };
export async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Pe iPhone: pune aplicația pe ecranul principal (Partajează → Adaugă pe ecranul principal) și deschide-o de acolo.');
  const perm = await Notification.requestPermission(); if (perm !== 'granted') throw new Error('Ai refuzat notificările. Le pornești din Setări → Notificări → WorkShift.');
  const c = await client(); const reg = await navigator.serviceWorker.ready;
  const { data } = await c.functions.invoke('push', { method: 'GET' });
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data.publicKey) });
  const j = sub.toJSON(); const { error } = await c.from('push_subs').upsert({ endpoint: j.endpoint, user_id: me.id, sub: j });
  if (error) throw error; S.settings.push = true; save();
}
export async function pushEnabled() { try { const reg = await navigator.serviceWorker?.ready; return !!(await reg?.pushManager?.getSubscription()); } catch { return false; } }

// live: alarms, responses, team planning
let chan2 = null;
export function subscribeTeam(teamId) {
  if (chan2 || !sb || !teamId) return;
  chan2 = sb.channel('team-' + teamId)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alarms', filter: `team_id=eq.${teamId}` }, p => { if (p.new.from_user !== me?.id) emit({ type: 'alarm', row: p.new }); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'alarm_responses', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'alarm-response', row: p.new }))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'planning_offers', filter: `team_id=eq.${teamId}` }, p => { if (p.new.from_user !== me?.id) emit({ type: 'offer', row: p.new }); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'locations', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'loc', row: p.new, old: p.old }))
    // everything a colleague changes shows up here at once: name, photo, sleep, own shifts, the team's name
    .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'team', row: p.new }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rosters', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'team', row: p.new }))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'teams', filter: `id=eq.${teamId}` }, p => emit({ type: 'team', row: p.new }))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'alarms', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'alarm-update', row: p.new }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'team_messages', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'chat', row: p.new, mine: p.new?.from_user === me?.id, isNew: p.eventType === 'INSERT' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'stories', filter: `team_id=eq.${teamId}` }, p => emit({ type: 'story', row: p.new }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'team_dispatch', filter: `team_id=eq.${teamId}` }, () => { pullDispatch().catch(() => {}); })
    // messages sent while the connection was still opening (or the phone slept) are fetched again once it is live
    .subscribe(status => { if (status === 'SUBSCRIBED') emit({ type: 'chat-sync' }); });
}
export async function startTeam() { const prof = await myProfile(); if (prof?.team_id) { subscribeTeam(prof.team_id); chatUnread().catch(() => {}); pullDispatch().catch(() => {}); if (!S.cloudRosterAt) await pullTeamRoster().catch(() => {}); resumeLocation(); team().catch(() => {}); pendingOffer().catch(() => {}); } return prof; }
/** The button "Actualizează planificarea": fetch the team planning again, whatever the last sync was. */
export async function refreshPlanning() { await client(); if (!me) return { team: false }; const prof = await myProfile(); if (!prof?.team_id) return { team: false }; S.cloudRosterAt = null; const changed = await pullTeamRoster(); await team().catch(() => {}); await syncUp().catch(() => {}); return { team: true, changed }; }

/* ── planning offers (2026-12-04): one colleague sends the planning; the others get a full-screen message ── */
export async function sendPlanning(month, toUser = null) {
  const c = await client(); if (!me) throw new Error('Intră întâi în echipă'); const prof = await myProfile(); if (!prof?.team_id) throw new Error('Intră întâi în echipă');
  await pushTeamRoster(S.cloudName || prof.roster_name || '');
  const from = [S.profile?.prenume, S.profile?.nume].filter(Boolean).join(' ').trim() || prof.display_name || 'Un coleg';
  const { data, error } = await c.from('planning_offers').insert({ team_id: prof.team_id, from_user: me.id, from_name: from, month, to_user: toUser || null }).select().single();
  if (error) throw error;
  S.offersSeen = [...(S.offersSeen || []), data.id]; save();
  try { await c.functions.invoke('push', { body: { action: 'offer', offer_id: data.id } }); } catch { /* the in-app message still shows */ }
  return data;
}
/** The newest offer I haven't answered yet (shown when the app opens). */
export async function pendingOffer() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return null;
  const { data } = await c.from('planning_offers').select('*').eq('team_id', prof.team_id).neq('from_user', me.id).order('created_at', { ascending: false }).limit(1);
  const o = data?.[0]; if (o && !(S.offersSeen || []).includes(o.id)) emit({ type: 'offer', row: o }); return o || null;
}
export async function acceptOffer(o) { S.offersSeen = [...(S.offersSeen || []), o.id]; S.cloudRosterAt = null; save(); return pullTeamRoster(); }
export function declineOffer(o) { S.offersSeen = [...(S.offersSeen || []), o.id]; save(); }

/* ── team chat (2026-12-07, the user: "un chat cu toată echipa"): one conversation per team, live, with a push to
   the colleagues who are not sleeping. Only the members of the team can read it (RLS on team_messages). ── */
export async function chatMessages(limit = 120) {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) return { prof, list: [] };
  const { data, error } = await c.from('team_messages').select('*').eq('team_id', prof.team_id).order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return { prof, list: (data || []).reverse() };
}
export async function sendMessage(text) {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) throw new Error('Intră întâi într-o echipă');
  const body = String(text || '').trim().slice(0, 2000); if (!body) throw new Error('Scrie un mesaj');
  const { data, error } = await c.from('team_messages').insert({ team_id: prof.team_id, from_user: me.id, body }).select().single();
  if (error) throw error;
  c.functions.invoke('push', { body: { action: 'chat', message_id: data.id } }).catch(() => {});
  return data;
}
export async function deleteMessage(id) { const c = await client(); const { error } = await c.rpc('delete_message', { msg: id }); if (error) throw error; }
/** Messages from colleagues newer than the last time I opened the chat. */
export async function chatUnread() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id || !me) return 0;
  let q = c.from('team_messages').select('id', { count: 'exact', head: true }).eq('team_id', prof.team_id).neq('from_user', me.id).is('deleted_at', null);
  if (S.chatSeen) q = q.gt('created_at', S.chatSeen);
  const { count } = await q; S.chatUnread = count || 0; save(); emit({ type: 'chat-count' }); return S.chatUnread;
}

/* ── stories (2026-12-07, the user: "să poți pune story-uri ... ca pe Instagram, dar să nu poată fi salvat"): 24 h,
   team only. Photos live in a private bucket: they are downloaded as bytes and drawn on a canvas, never given a URL. ── */
export async function liveStories() {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id || !me) return { prof, list: [], seen: [] };
  const { data, error } = await c.from('stories').select('*').eq('team_id', prof.team_id).order('created_at', { ascending: true });
  if (error) throw error;
  const ids = (data || []).map(x => x.id);
  const { data: v } = ids.length ? await c.from('story_views').select('story_id').eq('user_id', me.id).in('story_id', ids) : { data: [] };
  return { prof, list: data || [], seen: (v || []).map(x => x.story_id) };
}
export async function postStory({ blob, caption, bg }) {
  const c = await client(); const prof = await myProfile(); if (!prof?.team_id) throw new Error('Intră întâi într-o echipă');
  let path = null;
  if (blob) {
    path = `${prof.team_id}/${me.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await c.storage.from('stories').upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '0' });
    if (error) throw error;
  }
  const { data, error } = await c.from('stories').insert({ team_id: prof.team_id, from_user: me.id, path, caption: (caption || '').trim().slice(0, 300), bg: bg || '#1452C9' }).select().single();
  if (error) throw error;
  return data;
}
export async function storyImage(path) { const c = await client(); const { data, error } = await c.storage.from('stories').download(path); if (error) throw error; return data; }
export async function storySeen(id) { const c = await client(); if (!me) return; await c.from('story_views').upsert({ story_id: id, user_id: me.id }, { onConflict: 'story_id,user_id', ignoreDuplicates: true }); }
export async function storyViewers(id) { const c = await client(); const { data } = await c.from('story_views').select('user_id, seen_at').eq('story_id', id).neq('user_id', me.id).order('seen_at', { ascending: false }); return data || []; }
export async function deleteStory(id) { const c = await client(); const { error } = await c.rpc('delete_story', { sid: id }); if (error) throw error; }

/* ── dispatchers' planning (2026-12-07, the user: "în calendar și cine e dispecer, iar cel care a creat echipa să
   încarce planificarea dispecerilor pentru toată lumea"). One table per team (team_dispatch): everyone reads it,
   only the team's creator writes it. data = { months: ['2026-12'], people: { name: { 'YYYY-MM-DD': {c, s, e, w} } } } ── */
export async function isTeamOwner() { const prof = await myProfile(); return !!prof?.team_id && prof.team?.created_by === me?.id; }
export async function pullDispatch() {
  const c = await client(); if (!me) return false; const prof = await myProfile(); if (!prof?.team_id) { if (S.dispatch) { S.dispatch = null; save(); } return false; }
  const { data } = await c.from('team_dispatch').select('data, updated_at').eq('team_id', prof.team_id).maybeSingle();
  if ((data?.updated_at || null) === (S.dispatchAt || null)) return false;
  S.dispatch = data?.data || null; S.dispatchAt = data?.updated_at || null; S.dispatchOwner = prof.team?.created_by === me.id; save();
  emit({ type: 'dispatch' }); return true;
}
export async function pushDispatch(people, months) {
  const c = await client(); if (!me) throw new Error('Intră întâi în echipă'); const prof = await myProfile();
  if (!prof?.team_id) throw new Error('Intră întâi în echipă');
  if (prof.team?.created_by !== me.id) throw new Error('Doar cel care a creat echipa încarcă planificarea dispecerilor');
  const { data: cur } = await c.from('team_dispatch').select('data').eq('team_id', prof.team_id).maybeSingle();
  // a new upload replaces its own months and keeps the others
  const merged = {}; const mset = new Set(months);
  for (const [nm, row] of Object.entries(cur?.data?.people || {})) for (const [k, v] of Object.entries(row)) if (!mset.has(k.slice(0, 7))) (merged[nm] ||= {})[k] = v;
  for (const [nm, row] of Object.entries(people)) for (const [k, v] of Object.entries(row)) (merged[nm] ||= {})[k] = v;
  const data = { people: merged, months: [...new Set([...(cur?.data?.months || []), ...months])].sort() };
  const { error } = await c.from('team_dispatch').upsert({ team_id: prof.team_id, data, updated_by: me.id, updated_at: new Date().toISOString() });
  if (error) throw error;
  S.dispatchAt = null; await pullDispatch(); return true;
}
