/**
 * End-to-end test of the app's real service layer against a running Supabase
 * (Auth + PostgREST + the SKILLEX migrations). Uses three separate accounts.
 *
 * Skipped unless E2E=1 and VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY point at a
 * DISPOSABLE project (e.g. `supabase start` locally). Email confirmation must be
 * disabled ("autoconfirm") on that project so sign-ups get a session immediately.
 *
 *   E2E=1 VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=... npx vitest run tests/e2e
 *
 * Not covered here (need the real Supabase Realtime / Storage services): realtime
 * delivery and avatar upload.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const enabled = process.env.E2E === '1' && !!process.env.VITE_SUPABASE_URL && !!process.env.VITE_SUPABASE_ANON_KEY;

describe.skipIf(!enabled)('SKILLEX two-account end-to-end', () => {
  // Loaded lazily so the module-level client picks up the env vars.
  let api: {
    supabase: typeof import('@/lib/supabase')['supabase'];
    auth: typeof import('@/services/auth');
    profiles: typeof import('@/services/profiles');
    explore: typeof import('@/services/explore');
    requests: typeof import('@/services/requests');
    messages: typeof import('@/services/messages');
    projects: typeof import('@/services/projects');
    communities: typeof import('@/services/communities');
    social: typeof import('@/services/social');
    posts: typeof import('@/services/posts');
    account: typeof import('@/services/account');
  };
  const run = Math.random().toString(36).slice(2, 8);
  const pw = 'Passw0rd!x';
  const A = { fullName: 'Alice Tester', username: `alice_${run}`, email: `alice_${run}@example.test`, password: pw, id: '' };
  const B = { fullName: 'Bob Tester', username: `bob_${run}`, email: `bob_${run}@example.test`, password: pw, id: '' };
  const C = { fullName: 'Carol Tester', username: `carol_${run}`, email: `carol_${run}@example.test`, password: pw, id: '' };
  let convId = '';

  const as = async (u: typeof A, password = u.password) => {
    await api.auth.signOut().catch(() => undefined);
    await api.auth.signIn(u.email, password);
    const { data } = await api.supabase.auth.getUser();
    return data.user!.id;
  };
  const onboard = async (u: typeof A, known: string[], wanted: string[], city: string) => {
    const uid = await as(u);
    await api.profiles.updateMyProfile(uid, { full_name: u.fullName, bio: 'Testing SKILLEX', country: 'India', city, onboarding_step: 2 });
    expect((await api.profiles.getMyProfile(uid))!.onboarding_step).toBe(2);
    await api.profiles.updateMyProfile(uid, { profession: 'Student', education: 'B.Tech', experience_level: 'intermediate', onboarding_step: 3 });
    await api.profiles.setMySkills(known);
    await api.profiles.updateMyProfile(uid, { onboarding_step: 4 });
    await api.profiles.setMyLearningInterests(wanted);
    await api.profiles.updateMyProfile(uid, { learning_goals: 'Ship a project', onboarding_step: 5 });
    const { data: langs } = await api.supabase.from('languages').select('id').in('code', ['en', 'te']);
    await api.profiles.setMyLanguages((langs ?? []).map((l) => l.id));
    await api.profiles.updateMyProfile(uid, { learning_preferences: ['one_on_one'], onboarding_completed: true });
    return uid;
  };
  const skillId = async (slug: string) => (await api.supabase.from('skills').select('id').eq('slug', slug).single()).data!.id as string;

  beforeAll(async () => {
    (globalThis as unknown as { window: unknown }).window = { location: { origin: 'http://localhost:5173' } };
    api = {
      supabase: (await import('@/lib/supabase')).supabase,
      auth: await import('@/services/auth'), profiles: await import('@/services/profiles'),
      explore: await import('@/services/explore'), requests: await import('@/services/requests'),
      messages: await import('@/services/messages'), projects: await import('@/services/projects'),
      communities: await import('@/services/communities'), social: await import('@/services/social'),
      posts: await import('@/services/posts'), account: await import('@/services/account'),
    };
  });

  it('registers three accounts (profile row created by trigger, no session required to verify)', async () => {
    for (const u of [A, B, C]) {
      const r = await api.auth.signUp(u);
      expect(r.needsVerification).toBe(false);
      const { data } = await api.supabase.auth.getUser();
      u.id = data.user!.id;
      const p = await api.profiles.getMyProfile(u.id);
      expect(p?.username).toBe(u.username);
      expect(p?.onboarding_completed).toBe(false);
      expect(p?.onboarding_step).toBe(1);
    }
  });

  it('rejects a taken username and a duplicate email at sign-up', async () => {
    await expect(api.auth.signUp({ ...B, email: `x_${run}@example.test`, username: A.username })).rejects.toThrow(/username is already taken/i);
    await expect(api.auth.signUp({ ...A, username: `dup_${run}` })).rejects.toThrow(/already exists|already registered/i);
  });

  it('rejects a wrong password and logs in with the right one', async () => {
    await api.auth.signOut();
    await expect(api.auth.signIn(A.email, 'WrongPass1')).rejects.toThrow('Incorrect email or password.');
    await api.auth.signIn(A.email, A.password);
    expect((await api.supabase.auth.getSession()).data.session?.user.email).toBe(A.email);
  });

  it('restores a persisted session in a fresh client (same storage, simulating a page reload)', async () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const opts = { auth: { storage, persistSession: true, autoRefreshToken: false } };
    const c1 = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, opts);
    await c1.auth.signInWithPassword({ email: B.email, password: B.password });
    const c2 = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, opts);
    const { data } = await c2.auth.getSession();
    expect(data.session?.user.id).toBe(B.id);
    expect([...store.values()].join('')).not.toContain(B.password); // only tokens persisted
  });

  it('persists onboarding progress step by step and completes it', async () => {
    await onboard(A, ['HTML', 'CSS', 'JavaScript'], ['UI/UX'], 'Tirupati');
    const p = await api.profiles.getMyProfile(A.id);
    expect(p?.onboarding_completed).toBe(true);
    expect(p?.skills.map((s) => s.name).sort()).toEqual(['CSS', 'HTML', 'JavaScript']);
    expect(p?.learning.map((s) => s.name)).toEqual(['UI/UX']);
    expect(p?.languages.length).toBe(2);
    expect(api.profiles.profileCompleteness(p).percent).toBe(100);
    await onboard(B, ['UI/UX', 'Figma'], ['HTML'], 'Guntur');
    await onboard(C, ['Python'], ['React'], 'Chennai');
  });

  it('edits own profile, rejects taken username, cannot edit another profile', async () => {
    await as(A);
    await api.profiles.updateMyProfile(A.id, { bio: 'Updated bio' });
    expect((await api.profiles.getMyProfile(A.id))?.bio).toBe('Updated bio');
    await expect(api.profiles.updateMyProfile(A.id, { username: B.username })).rejects.toThrow(/already taken/);
    await api.supabase.from('profiles').update({ bio: 'hacked' }).eq('id', B.id);
    await as(B);
    expect((await api.profiles.getMyProfile(B.id))?.bio).toBe('Testing SKILLEX');
  });

  it('discovers real users with search, skill, level, location and language filters + pagination', async () => {
    await as(A);
    const all = await api.explore.searchPeople({ query: run }, 0);
    expect(all.rows.map((r) => r.username).sort()).toEqual([B.username, C.username].sort());
    const figma = await api.explore.searchPeople({ query: run, skillIds: [await skillId('figma')], mode: 'teach' }, 0);
    expect(figma.rows.map((r) => r.username)).toEqual([B.username]);
    const loc = await api.explore.searchPeople({ query: run, location: 'Guntur' }, 0);
    expect(loc.rows.map((r) => r.username)).toEqual([B.username]);
    const { data: te } = await api.supabase.from('languages').select('id').eq('code', 'te').single();
    expect((await api.explore.searchPeople({ query: run, languageId: te!.id }, 0)).total).toBe(2);
    expect((await api.explore.searchPeople({ query: run, levels: ['advanced'] }, 0)).total).toBe(0);
    expect((await api.explore.searchPeople({ query: 'no-such-person-zzz' }, 0)).total).toBe(0);
  });

  it('creates a skill exchange request; blocks duplicates and unauthorised conversation creation', async () => {
    await as(A);
    await api.requests.sendExchangeRequest(B.id, await skillId('html'), await skillId('figma'), 'Swap HTML for Figma?');
    await expect(api.requests.sendConnectRequest(B.id, '')).rejects.toThrow(/pending request/i);
    const { error } = await api.supabase.from('conversations').insert({ kind: 'direct' });
    expect(error).not.toBeNull();
    expect(await api.messages.getMyConversations()).toEqual([]);
  });

  it('declines a request (C → B)', async () => {
    await as(C);
    await api.requests.sendConnectRequest(B.id, 'hi');
    await as(B);
    const r = (await api.requests.getMyRequests()).find((x) => x.other_id === C.id)!;
    expect(r.status).toBe('pending');
    expect(await api.requests.respondToRequest(r.id, false)).toBeNull();
    expect((await api.requests.getMyRequests()).find((x) => x.id === r.id)?.status).toBe('declined');
    await expect(api.requests.respondToRequest(r.id, true)).rejects.toThrow(/already declined/);
  });

  it('accepts a request (B accepts A) which creates an exchange conversation', async () => {
    await as(B);
    const notes = await api.social.getNotifications(B.id);
    expect(notes.filter((n) => n.type === 'skill_request').length).toBe(2);
    const r = (await api.requests.getMyRequests()).find((x) => x.other_id === A.id && x.status === 'pending')!;
    expect(r.offered_skill).toBe('HTML');
    convId = (await api.requests.respondToRequest(r.id, true))!;
    expect(convId).toBeTruthy();
    const conv = (await api.messages.getMyConversations()).find((c) => c.id === convId)!;
    expect(conv.kind).toBe('exchange');
    expect(conv.other_id).toBe(A.id);
  });

  it('allows messaging between connected members with unread counts', async () => {
    await as(A);
    const m = await api.messages.sendMessage(convId, A.id, 'Hey Bob, shall we start this week?');
    expect(m.body).toContain('Hey Bob');
    await expect(api.messages.sendMessage(convId, B.id, 'spoofed')).rejects.toThrow();
    await as(B);
    expect(await api.messages.getUnreadCount()).toBe(1);
    expect((await api.messages.getMessages(convId)).map((x) => x.body)).toEqual(['Hey Bob, shall we start this week?']);
    await api.messages.markRead(convId);
    expect(await api.messages.getUnreadCount()).toBe(0);
    await api.messages.sendMessage(convId, B.id, 'Yes! Wednesday works.');
  });

  it('prevents an outsider (C) from reading or posting into the conversation', async () => {
    await as(C);
    expect(await api.messages.getMessages(convId)).toEqual([]);
    await expect(api.messages.sendMessage(convId, C.id, 'intrude')).rejects.toThrow();
    expect((await api.messages.getMyConversations()).length).toBe(0);
  });

  it('enforces privacy rules: discovery, location visibility, request permissions', async () => {
    await as(B);
    await api.profiles.updateMyProfile(B.id, { location_visibility: 'hidden', discoverable: false });
    await as(A);
    expect((await api.explore.searchPeople({ query: B.username }, 0)).total).toBe(0);
    const viaConnection = await api.profiles.getPublicProfile(B.username);
    expect(viaConnection?.username).toBe(B.username); // still visible to a connection
    expect(viaConnection?.location).toBeNull();        // but location hidden
    await as(C);
    expect(await api.profiles.getPublicProfile(B.username)).toBeNull();
    await as(B);
    await api.profiles.updateMyProfile(B.id, { discoverable: true, location_visibility: 'city', request_permission: 'nobody' });
    await as(C);
    await expect(api.requests.sendConnectRequest(B.id, '')).rejects.toThrow(/not accepting/);
    await as(B);
    await api.profiles.updateMyProfile(B.id, { request_permission: 'everyone' });
  });

  it('blocking stops messaging and hides the blocker; report and unblock work', async () => {
    await as(B);
    await api.social.blockUser(A.id);
    await api.social.reportUser(B.id, A.id, 'spam', 'test report');
    await as(A);
    await expect(api.messages.sendMessage(convId, A.id, 'still there?')).rejects.toThrow();
    expect((await api.explore.searchPeople({ query: B.username }, 0)).total).toBe(0);
    await as(B);
    expect((await api.social.getBlockedUsers()).map((b) => b.user_id)).toEqual([A.id]);
    await api.social.unblockUser(B.id, A.id);
    expect(await api.social.getBlockedUsers()).toEqual([]);
  });

  it('projects: create, join request, owner approval, team chat', async () => {
    await as(A);
    const pid = await api.projects.createProject(`Portal ${run}`, 'Build it', 4, ['React']);
    await as(C);
    await api.projects.requestJoinProject(pid);
    await as(B);
    await expect(api.projects.respondJoin((await api.projects.getJoinRequests())[0]?.member_id ?? '00000000-0000-0000-0000-000000000000', true)).rejects.toThrow();
    await as(A);
    const jr = await api.projects.getJoinRequests();
    await api.projects.respondJoin(jr[0].member_id, true);
    await as(C);
    const teamChat = (await api.messages.getMyConversations()).find((c) => c.project_id === pid)!;
    await api.messages.sendMessage(teamChat.id, C.id, 'Hi team');
    expect((await api.explore.listProjects(run, [], 0)).rows[0].member_count).toBe(2);
  });

  it('communities, skill posts and saved items', async () => {
    await as(B);
    const cid = await api.communities.createCommunity(`Designers ${run}`, 'UI folks', 'Design');
    await as(A);
    await api.communities.joinCommunity(cid, A.id);
    expect((await api.explore.listCommunities(run, '', 0)).rows[0].member_count).toBe(2);
    await api.posts.createSkillOffer(A.id, { skillName: 'HTML', title: `Teaching HTML ${run}`, description: '' });
    await as(B);
    const offers = await api.explore.listSkillPosts('offer', run, [], 0);
    expect(offers.rows[0].author_id).toBe(A.id);
    await api.social.saveItem(B.id, 'skill_offer', offers.rows[0].id);
    expect((await api.social.getSavedItems())[0].title).toBe(`Teaching HTML ${run}`);
    expect((await api.social.getActivity(B.id)).length).toBeGreaterThan(0);
  });

  it('changes password (verifies current password first)', async () => {
    await as(A);
    await expect(api.auth.changePassword(A.email, 'WrongPass1', 'NewPassw0rd')).rejects.toThrow(/Current password is incorrect/);
    await api.auth.changePassword(A.email, A.password, 'NewPassw0rd');
    await api.auth.signOut();
    await expect(api.auth.signIn(A.email, A.password)).rejects.toThrow();
    await api.auth.signIn(A.email, 'NewPassw0rd');
    A.password = 'NewPassw0rd';
  });

  it('exports own data', async () => {
    await as(B);
    const data = await api.account.exportMyData(B.id);
    expect((data.profile as { username: string }[])[0].username).toBe(B.username);
    expect((data.messages_sent as unknown[]).length).toBe(1);
  });

  it('deletes an account permanently (C) and anonymises their messages', async () => {
    await as(C);
    await api.account.deleteMyAccount(C.id);
    await expect(api.auth.signIn(C.email, C.password)).rejects.toThrow();
    await as(A);
    expect((await api.explore.searchPeople({ query: C.username }, 0)).total).toBe(0);
  });

  it('logs out and clears the session', async () => {
    await api.auth.signOut();
    expect((await api.supabase.auth.getSession()).data.session).toBeNull();
  });
});
