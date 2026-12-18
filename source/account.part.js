// ---- accounts (Supabase). Without config.js filled in, the app runs as a single local profile. ----
const CFG = window.OT_CONFIG || {};
const sb = CFG.url && CFG.key && window.supabase ? window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null;
const HOME = location.origin + location.pathname;
let user = null, pendingUser = null, recovering = new URLSearchParams(location.search).has('reset'), authMode = 'signin';
let syncing = false, syncErr = '', syncTimer = 0, enrollId = null;

function note(id, text, kind) { const n = $(id); n.textContent = text || ''; n.className = 'note' + (kind ? ' ' + kind : ''); }
const errText = e => (e && (e.message || e.error_description)) || 'Something went wrong. Please try again.';

const AUTH = {
  signin: { t: 'Sign in', l: 'Welcome back. Sign in to practice and keep your stats.', email: 1, pass: 1, go: 'Sign in', google: 1, alt: 'Create an account', forgot: 1 },
  signup: { t: 'Create account', l: 'Use your email and a password of at least 8 characters, or continue with Google.', email: 1, pass: 1, go: 'Create account', google: 1, alt: 'I already have an account' },
  forgot: { t: 'Reset password', l: 'Enter your email and we\'ll send you a link to set a new password.', email: 1, go: 'Send reset link', alt: 'Back to sign in' },
  newpass: { t: 'Set a new password', l: 'Choose a new password of at least 8 characters.', pass: 1, go: 'Save new password' },
  mfa: { t: 'Two-step verification', l: 'Open your authenticator app and enter the current code.', code: 1, go: 'Verify', alt: 'Sign out' }
};
function setAuth(mode, msg, kind) {
  authMode = mode; const m = AUTH[mode];
  $('auT').textContent = m.t; $('auL').textContent = m.l;
  $('fEmail').hidden = !m.email; $('fPass').hidden = !m.pass; $('fCode').hidden = !m.code;
  $('auPass').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
  $('auPassL').textContent = mode === 'signin' ? 'Password' : 'New password';
  $('auGo').textContent = m.go; $('auGo').disabled = false;
  $('gWrap').hidden = !m.google; $('auAlt').hidden = !m.alt; $('auAlt').textContent = m.alt || ''; $('auForgot').hidden = !m.forgot;
  $('auPass').value = ''; $('auCode').value = '';
  note('auMsg', msg, kind);
  go('auth');
  setTimeout(() => (m.code ? $('auCode') : m.email && !$('auEmail').value ? $('auEmail') : m.pass ? $('auPass') : $('auEmail')).focus(), 50);
}
$('auAlt').onclick = () => authMode === 'mfa' ? signOut() : setAuth(authMode === 'signin' ? 'signup' : 'signin');
$('auForgot').onclick = () => setAuth('forgot');
$('auGoogle').onclick = async () => {
  note('auMsg', 'Opening Google…');
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: HOME } });
  if (error) note('auMsg', errText(error), 'err');
};
$('auForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('auEmail').value.trim(), pass = $('auPass').value, code = $('auCode').value.replace(/\D/g, '');
  if (!navigator.onLine) return note('auMsg', 'You\'re offline. Connect to the internet to sign in.', 'err');
  const btn = $('auGo'); btn.disabled = true; note('auMsg', 'Please wait…');
  try {
    if (authMode === 'signin') {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) throw error;
      await enter(data.user);
    } else if (authMode === 'signup') {
      if (pass.length < 8) throw new Error('Use at least 8 characters for your password.');
      const { data, error } = await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: HOME } });
      if (error) throw error;
      if (data.session) await enter(data.user);
      else setAuth('signin', 'Check your email for a link to confirm your account, then sign in.', 'ok');
    } else if (authMode === 'forgot') {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: HOME + '?reset=1' });
      if (error) throw error;
      setAuth('signin', 'If that email has an account, a reset link is on its way.', 'ok');
    } else if (authMode === 'newpass') {
      if (pass.length < 8) throw new Error('Use at least 8 characters for your password.');
      const { data, error } = await sb.auth.updateUser({ password: pass });
      if (error) throw error;
      recovering = false; await enter(data.user, false, 'Your password has been changed.');
    } else if (authMode === 'mfa') {
      const f = (await sb.auth.mfa.listFactors()).data?.totp?.[0];
      if (!f) throw new Error('No authenticator is set up for this account.');
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code });
      if (error) throw new Error('That code didn\'t work. Check the time on your device and try the newest code.');
      await enter(pendingUser);
    }
  } catch (err) { note('auMsg', errText(err), 'err'); }
  btn.disabled = false;
});

async function enter(u, offline, msg) {
  if (!u) return setAuth('signin');
  if (!offline) {
    try {
      const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') { pendingUser = u; return setAuth('mfa'); }
    } catch (e) {}
    if (recovering) { pendingUser = u; return setAuth('newpass'); }
  }
  user = { id: u.id, email: u.email }; store.set('ot.lastUser', user);
  if (location.search) history.replaceState(null, '', HOME);
  adoptLocal(); loadData('u.' + user.id + '.');
  $('acctBtn').textContent = user.email ? user.email.split('@')[0] : 'Account';
  startApp();
  if (msg) say(msg, 'ok', '');
  sync();
}
// the first person to sign in on this device takes over stats recorded before accounts existed
function adoptLocal() {
  if (store.get('ot.adopted', null)) return;
  const had = store.get('ot.v2.sessions', null) || store.get('ot.history', null) || store.get('ot.session', null);
  store.set('ot.adopted', user.id);
  if (!had) return;
  loadData(''); const s = sessions, a = active;
  loadData('u.' + user.id + '.');
  if (!sessions.length && !active) { sessions = s; active = a; saveAll(); }
  try { for (const k of ['ot.v2.sessions', 'ot.v2.active', 'ot.session', 'ot.history']) localStorage.removeItem(k); } catch (e) {}
}
async function signOut() {
  clearTimeout(timer); busy = true;
  try { await sb.auth.signOut({ scope: navigator.onLine ? 'global' : 'local' }); } catch (e) {}
  user = null; pendingUser = null; store.set('ot.lastUser', null); $('acctBtn').textContent = 'Account';
  sessions = []; active = null; NS = '\u0000';
  setAuth('signin', 'You\'re signed out.', 'ok');
}
$('signOut').onclick = signOut;
$('acctBtn').onclick = () => { if (user) go('account'); };

// ---- account page: two-step verification, password, sync ----
async function drawAccount() {
  if (!sb || !user) return;
  $('acEmail').textContent = 'Signed in as ' + user.email;
  drawSync(); note('mfaMsg', ''); note('acPassMsg', '');
  $('mfaEnroll').hidden = true; $('mfaVerify').hidden = true; enrollId = null;
  if (!navigator.onLine) { $('mfaState').textContent = 'Connect to the internet to manage two-step verification.'; $('mfaOn').hidden = $('mfaOff').hidden = true; return; }
  const { data } = await sb.auth.mfa.listFactors();
  const on = !!(data && data.totp && data.totp.length);
  $('mfaState').textContent = on ? 'On. You\'ll enter a code from your authenticator app each time you sign in.' : 'Off. Turn it on so a stolen password isn\'t enough to get into your account.';
  $('mfaOn').hidden = on; $('mfaOff').hidden = !on; $('mfaOff').textContent = 'Turn off';
}
$('mfaOn').onclick = async () => {
  note('mfaMsg', 'Setting up…');
  const { data: list } = await sb.auth.mfa.listFactors();
  for (const f of (list && list.all) || []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Opening trainer ' + new Date().toISOString().slice(0, 10) });
  if (error) return note('mfaMsg', errText(error), 'err');
  enrollId = data.id; $('mfaQR').src = data.totp.qr_code; $('mfaSecret').textContent = data.totp.secret;
  $('mfaEnroll').hidden = false; $('mfaOn').hidden = true; $('mfaVerify').hidden = false; note('mfaMsg', ''); $('mfaCode').focus();
};
$('mfaVerify').onclick = async () => {
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enrollId, code: $('mfaCode').value.replace(/\D/g, '') });
  if (error) return note('mfaMsg', 'That code didn\'t work. Try the newest code from your app.', 'err');
  await drawAccount(); note('mfaMsg', 'Two-step verification is on.', 'ok');
};
let offArmed = 0;
$('mfaOff').onclick = async () => {
  if (Date.now() - offArmed > 4000) { offArmed = Date.now(); $('mfaOff').textContent = 'Tap again to turn off'; return; }
  const { data } = await sb.auth.mfa.listFactors();
  for (const f of (data && data.totp) || []) { const { error } = await sb.auth.mfa.unenroll({ factorId: f.id }); if (error) return note('mfaMsg', errText(error), 'err'); }
  await sb.auth.refreshSession().catch(() => {});
  await drawAccount(); note('mfaMsg', 'Two-step verification is off.', 'ok');
};
$('acPassGo').onclick = async () => {
  const p = $('acPass').value;
  if (p.length < 8) return note('acPassMsg', 'Use at least 8 characters.', 'err');
  const { error } = await sb.auth.updateUser({ password: p });
  if (error) return note('acPassMsg', errText(error), 'err');
  $('acPass').value = ''; note('acPassMsg', 'Password changed.', 'ok');
};

// ---- sync: finished sessions go up to the account; sessions from other devices come down ----
function drawSync() {
  if (!$('v-account').classList.contains('on')) return;
  const last = store.get(K('lastSync'), 0);
  $('syncState').textContent = syncing ? 'Syncing…' : !navigator.onLine ? 'Offline. Your practice is saved on this device and will sync when you\'re back online.' : syncErr ? 'Last sync failed: ' + syncErr : last ? 'Synced ' + fmtDate(last) + '.' : 'Not synced yet.';
}
async function sync() {
  if (!sb || !user || syncing || !navigator.onLine) return drawSync();
  const uid0 = user.id; syncing = true; drawSync();
  try {
    const pend = sessions.filter(s => !s.synced);
    if (pend.length) {
      const { error } = await sb.from('sessions').upsert(pend.map(s => ({ user_id: uid0, id: s.id, started_at: new Date(s.start).toISOString(), data: s })), { onConflict: 'user_id,id' });
      if (error) throw error;
      for (const s of pend) s.synced = true;
    }
    const { data, error } = await sb.from('sessions').select('id,data').order('started_at');
    if (error) throw error;
    if (!user || user.id !== uid0) return;
    const have = new Set(sessions.map(s => s.id));
    for (const r of data) if (!have.has(r.id)) sessions.push({ ...r.data, id: r.id, synced: true });
    sessions.sort((a, b) => a.start - b.start);
    saveAll(); store.set(K('lastSync'), Date.now()); syncErr = '';
    if ($('v-history').classList.contains('on')) drawHistory();
    if ($('v-dashboard').classList.contains('on')) drawDash();
  } catch (e) { syncErr = errText(e); }
  finally { syncing = false; drawSync(); }
}
syncSoon = () => { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 300); };
$('syncNow').onclick = sync;
addEventListener('online', () => { syncSoon(); drawSync(); });
addEventListener('offline', drawSync);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(); });

async function boot() {
  if (!sb) { loadData(''); startApp(); return; }
  $('acctBtn').hidden = false;
  sb.auth.onAuthStateChange((ev, session) => setTimeout(() => {
    if (ev === 'PASSWORD_RECOVERY') { recovering = true; if (session) enter(session.user); }
    if (ev === 'SIGNED_OUT' && user) { user = null; setAuth('signin'); }
  }, 0));
  let session = null;
  try { session = (await sb.auth.getSession()).data.session; } catch (e) {}
  if (session) return enter(session.user);
  const last = store.get('ot.lastUser', null);
  if (last && !navigator.onLine) return enter(last, true);
  setAuth(recovering ? 'forgot' : 'signin', recovering ? 'That reset link has expired. Request a new one.' : '', recovering ? 'err' : '');
}
