// ---- profiles: several people can share one device, each with their own stats (stored on this device only) ----
let profiles = store.get('ot.profiles', []), me = null, authMode = 'pick', target = null;
const saveProfiles = () => store.set('ot.profiles', profiles);
function note(id, text, kind) { const n = $(id); n.textContent = text || ''; n.className = 'note' + (kind ? ' ' + kind : ''); }
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function hashPin(pin, salt) {
  const s = salt || hex(crypto.getRandomValues(new Uint8Array(16)));
  try { return { salt: s, hash: hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s + ':' + pin))) }; }
  catch (e) { let h = 0; for (const c of s + ':' + pin) h = (h * 31 + c.charCodeAt(0)) | 0; return { salt: s, hash: 'x' + h }; }
}
const validPin = p => /^\d{4,8}$/.test(p);
const LOCK = '<svg width="14" height="14" viewBox="0 0 24 24" aria-label="PIN"><path d="M7 10V7a5 5 0 0110 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor"/></svg>';

const AUTH = {
  pick: { t: 'Who\'s practicing?', l: 'Pick your name.', list: 1, alt: '+ Add a person' },
  create: { t: 'Add a person', l: 'Each person gets their own sessions, history and stats. A PIN is optional and keeps others out of your profile.', name: 1, pin: 1, go: 'Create profile', alt: 'Back' },
  first: { t: 'Welcome', l: 'What\'s your name? Anyone else who uses this device can add their own profile later. A PIN is optional.', name: 1, pin: 1, go: 'Start' },
  pin: { t: '', l: 'Enter your PIN.', pin: 1, go: 'Unlock', alt: 'Back' }
};
function setAuth(mode, msg, kind) {
  authMode = mode; const m = AUTH[mode];
  $('acctBtn').hidden = true;
  $('auT').textContent = mode === 'pin' ? target.name : m.t; $('auL').textContent = m.l;
  $('pList').hidden = !m.list; $('fName').hidden = !m.name; $('fPin').hidden = !m.pin;
  $('auPinL').textContent = mode === 'pin' ? 'PIN' : 'PIN (optional, 4 to 8 digits)';
  $('auGo').hidden = !m.go; $('auGo').textContent = m.go || ''; $('auGo').disabled = false;
  $('auAlt').hidden = !m.alt || (mode === 'create' && !profiles.length); $('auAlt').textContent = m.alt || '';
  $('auName').value = ''; $('auPin').value = '';
  if (m.list) $('pList').innerHTML = profiles.map(p => `<button type="button" class="pbtn" data-id="${esc(p.id)}"><span class="av">${esc((p.name || '?')[0].toUpperCase())}</span><span class="pn">${esc(p.name)}</span>${p.pin ? LOCK : ''}</button>`).join('');
  note('auMsg', msg, kind);
  go('auth');
  setTimeout(() => (m.name ? $('auName') : m.pin ? $('auPin') : $('auGo')).focus(), 50);
}
$('pList').addEventListener('click', e => {
  const b = e.target.closest('[data-id]'); if (!b) return;
  const p = profiles.find(x => x.id === b.dataset.id); if (!p) return;
  if (p.pin) { target = p; setAuth('pin'); } else enter(p);
});
$('auAlt').onclick = () => authMode === 'pick' ? setAuth('create') : setAuth('pick');
let fails = 0, lockedUntil = 0;
$('auForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('auName').value.trim(), pin = $('auPin').value.trim();
  if (authMode === 'create' || authMode === 'first') {
    if (!name) return note('auMsg', 'Enter a name.', 'err');
    if (profiles.some(p => p.name.toLowerCase() === name.toLowerCase())) return note('auMsg', 'That name is already taken on this device.', 'err');
    if (pin && !validPin(pin)) return note('auMsg', 'A PIN is 4 to 8 digits.', 'err');
    const p = { id: uid(), name, created: Date.now() };
    if (pin) p.pin = await hashPin(pin);
    profiles.push(p); saveProfiles(); enter(p);
  } else if (authMode === 'pin') {
    if (Date.now() < lockedUntil) return note('auMsg', `Too many tries. Wait ${Math.ceil((lockedUntil - Date.now()) / 1000)} seconds.`, 'err');
    const h = await hashPin(pin, target.pin.salt);
    if (h.hash !== target.pin.hash) {
      fails++; if (fails >= 5) { lockedUntil = Date.now() + 30000; fails = 0; }
      $('auPin').value = ''; return note('auMsg', 'That PIN isn\'t right.', 'err');
    }
    fails = 0; enter(target);
  }
});

function enter(p) {
  me = p; store.set('ot.lastProfile', p.id);
  adoptLocal(); loadData('p.' + p.id + '.');
  $('acctBtn').textContent = p.name; $('acctBtn').hidden = false;
  startApp();
}
// the first profile takes over stats recorded before profiles existed
function adoptLocal() {
  if (store.get('ot.adopted', null)) return;
  store.set('ot.adopted', me.id);
  if (!(store.get('ot.v2.sessions', null) || store.get('ot.history', null) || store.get('ot.session', null))) return;
  loadData(''); const s = sessions, a = active;
  loadData('p.' + me.id + '.');
  if (!sessions.length && !active) { sessions = s; active = a; saveAll(); }
  try { for (const k of ['ot.v2.sessions', 'ot.v2.active', 'ot.session', 'ot.history']) localStorage.removeItem(k); } catch (e) {}
}
function leave() {
  clearTimeout(timer); busy = true; me = null; sessions = []; active = null; NS = 'none.';
  setAuth('pick');
}
$('switchP').onclick = leave;
$('acctBtn').onclick = () => { if (me) go('account'); };

// ---- profile page ----
function drawAccount() {
  if (!me) return;
  $('acName').textContent = me.name; $('acRename').value = me.name; $('acPin').value = '';
  $('pinState').textContent = me.pin ? 'On. Your PIN is needed to open your profile.' : 'Off. Anyone using this device can open your profile.';
  $('acPinGo').textContent = me.pin ? 'Change PIN' : 'Set PIN'; $('acPinOff').hidden = !me.pin;
  $('delP').textContent = 'Delete this profile';
  for (const id of ['acRenameMsg', 'acPinMsg', 'delMsg']) note(id, '');
}
$('acRenameGo').onclick = () => {
  const n = $('acRename').value.trim();
  if (!n) return note('acRenameMsg', 'Enter a name.', 'err');
  if (profiles.some(p => p !== me && p.name.toLowerCase() === n.toLowerCase())) return note('acRenameMsg', 'That name is already taken on this device.', 'err');
  me.name = n; saveProfiles(); $('acctBtn').textContent = n; drawAccount(); note('acRenameMsg', 'Name saved.', 'ok');
};
$('acPinGo').onclick = async () => {
  const pin = $('acPin').value.trim();
  if (!validPin(pin)) return note('acPinMsg', 'A PIN is 4 to 8 digits.', 'err');
  me.pin = await hashPin(pin); saveProfiles(); drawAccount(); note('acPinMsg', 'PIN saved.', 'ok');
};
$('acPinOff').onclick = () => { delete me.pin; saveProfiles(); drawAccount(); note('acPinMsg', 'PIN removed.', 'ok'); };
let delArmed = 0;
$('delP').onclick = () => {
  if (Date.now() - delArmed > 5000) { delArmed = Date.now(); $('delP').textContent = 'Tap again to delete'; note('delMsg', `This permanently deletes ${me.name}'s profile and all of its sessions on this device.`, 'err'); return; }
  const id = me.id;
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('ot.p.' + id + '.')) localStorage.removeItem(k); } catch (e) {}
  profiles = profiles.filter(p => p.id !== id); saveProfiles();
  if (store.get('ot.lastProfile', null) === id) store.set('ot.lastProfile', null);
  me = null; sessions = []; active = null; NS = 'none.';
  profiles.length ? setAuth('pick', 'Profile deleted.', 'ok') : setAuth('first');
};

function boot() {
  if (!profiles.length) return setAuth('first');
  const last = profiles.find(p => p.id === store.get('ot.lastProfile', null));
  if (last && !last.pin && profiles.length === 1) return enter(last);
  setAuth('pick');
}
