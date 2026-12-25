// Accounts: create one, sign in, change password, sign out, and the owner's list of members.
(function () {
'use strict';
const { get, put, token } = window.HARE_NET, $ = i => document.getElementById(i), NS = window.HARE_NS || '';
async function ask(what, body) { try { const r = await fetch('auth/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ token: get('token') || undefined }, body)) }), o = await r.json().catch(() => ({})); return r.ok ? o : { error: o.error || 'Something went wrong. Try again in a moment.' }; } catch { return { error: 'The server did not answer. Check your signal and try again.' }; } }
const busy = (b, on) => { b.disabled = on; if (on) { b.dataset.t = b.textContent; b.textContent = 'One moment\u2026'; } else if (b.dataset.t) b.textContent = b.dataset.t; };
const local = (k, v) => { try { v === null ? localStorage.removeItem(NS + 'hare.' + k) : localStorage.setItem(NS + 'hare.' + k, JSON.stringify(v)); } catch {} };
const setName = n => { let o = {}; try { o = JSON.parse(localStorage.getItem(NS + 'hare.opt')) || {}; } catch {} o.nick = n; local('opt', o); };

/* sign in or create an account */
let mode = get('known') ? 'login' : 'register';
function face() { const reg = mode === 'register'; document.querySelectorAll('#aTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === mode)); $('aGo').textContent = reg ? 'Create account' : 'Sign in'; $('aPass').autocomplete = reg ? 'new-password' : 'current-password'; $('aHint').textContent = reg ? 'Your username is what other players see. Use at least 6 characters for the password, and not one you use anywhere else.' : 'Forgotten your password? Ask whoever runs the game to reset it.'; $('aErr').textContent = ''; }
document.querySelectorAll('#aTabs button').forEach(b => b.onclick = () => { mode = b.dataset.a; face(); });
$('aShow').onclick = () => { const p = $('aPass'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; $('aShow').textContent = on ? 'Hide' : 'Show'; };
$('auth').onsubmit = async e => { e.preventDefault(); const name = $('aName').value.trim(), pass = $('aPass').value; if (!name || !pass) { $('aErr').textContent = 'Fill in a username and a password.'; return; } busy($('aGo'), true); const o = await ask(mode, { name, pass, key: mode === 'register' ? get('key') : undefined }); busy($('aGo'), false);
  if (o.error) { $('aErr').textContent = o.error; return; } $('aPass').value = ''; put('token', o.token); put('known', '1'); setName(o.name); location.reload(); };
$('menu').classList.toggle('out', !token); if (!token) face();

/* my account */
const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
$('bAcc').onclick = () => { $('accN').textContent = $('nick').value; $('pMsg').textContent = ''; $('own').hidden = !get('pin'); $('dAcc').showModal(); if (get('pin')) members(); };
$('pForm').onsubmit = async e => { e.preventDefault(); const b = $('pGo'); busy(b, true); const o = await ask('password', { old: $('pOld').value, pass: $('pNew').value }); busy(b, false); $('pMsg').textContent = o.error || 'Password changed. Any other phones are signed out.'; if (!o.error) $('pOld').value = $('pNew').value = ''; };
$('bOut').onclick = async () => { await ask('logout', {}); for (const k of ['token', 'league', 'folk', 'seeded']) put(k, ''); for (const k of ['net', 'save', 'pend']) local(k, null); setName(''); location.reload(); };

/* the owner's list */
async function members() { const box = $('mem'), msg = $('memMsg'); msg.textContent = 'Loading\u2026'; const o = await ask('members', { pin: get('pin') }); if (o.error) { msg.textContent = o.error; box.textContent = ''; return; } msg.textContent = o.members.length + ' registered.'; box.textContent = '';
  for (const m of o.members) { const li = document.createElement('li'), t = document.createElement('span'), b = document.createElement('b'), s = document.createElement('small'); b.textContent = m.name; s.textContent = 'Joined ' + day(m.created) + ', last on ' + day(m.seen); t.append(b, s); li.append(t);
    for (const [label, what, sure] of [['Reset password', 'reset', 'Tap again to reset'], ['Remove', 'remove', 'Tap again to remove']]) { const x = document.createElement('button'); x.textContent = label; let armed = 0; x.onclick = async () => { if (!armed) { armed = 1; x.textContent = sure; setTimeout(() => { if (armed) { armed = 0; x.textContent = label; } }, 5000); return; } armed = 0; x.textContent = label; const r = await ask(what, { pin: get('pin'), id: m.id }); if (!r.error && what === 'remove') await members(); msg.textContent = r.error || (what === 'reset' ? 'New password for ' + m.name + ': ' + r.temp + '. Pass it on, and ask them to change it.' : m.name + ' has been removed.'); }; li.append(x); } box.append(li); } }
})();
