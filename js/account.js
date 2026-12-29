// Аккаунт и установка: только в отдельной версии приложения, внутри claude.ai не показывается
import { S, $, esc, toast, dialog, closeDlg, confirmDlg } from './core.js';
import { t } from './i18n.js';
import { ic } from './art.js';
let Sy = null, ask = null, redraw = () => {}, mode = 'in';
const installed = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /mac/i.test(navigator.platform));

export function panel() {
  const u = S.store.kind === 'sync' && Sy?.user(), out = S.store.kind === 'sync' && !u;
  return `<section class="panel"><h2>${t('ac')}</h2>${u ? `<p><b>${esc(u.email)}</b><br><span class="sm" id="acst">${t('sy_' + S.store.a.status)}</span></p><div class="row"><button class="btn ghost" data-a="acout"><span>${t('ac_out')}</span></button><button class="btn danger" data-a="acdel"><span>${t('ac_del')}</span></button></div>`
    : `<p>${out ? t('ac_need') + '. ' : ''}${t('ac_off')}</p><div class="row"><button class="btn" data-a="acin"><span>${t('ac_in')}</span></button><button class="btn ghost" data-a="acup"><span>${t('ac_up')}</span></button></div>`}</section>
<section class="panel"><h2>${t('in_t')}</h2>${installed() ? `<p>${t('in_ok')}</p>` : `<p>${t('in_b')}</p>${ask ? `<div class="row"><button class="btn" data-a="install">${ic('down')}<span>${t('in_go')}</span></button></div>` : `<p>${ios() ? t('in_ios') : /mac/i.test(navigator.platform) ? t('in_mac') : t('in_oth')}</p>`}`}</section>
<section class="panel"><h2>${t('sh_t')}</h2><p>${t('sh_b')}</p><div class="row"><button class="btn yel" data-a="share">${ic('up')}<span>${t('sh_go')}</span></button><a class="btn ghost" href="privacy.html"><span>${t('priv')}</span></a></div></section>`;
}
function form(m) {
  mode = m; const pw = m !== 'rec', nw = m === 'up' || m === 'set';
  dialog(`<form id="acf"><h2>${t(m === 'in' ? 'ac_in' : m === 'up' ? 'ac_up' : m === 'rec' ? 'ac_forgot' : 'ac_new')}</h2>${m === 'set' ? '' : `<label>${t('ac_mail')}<input type="email" id="acm" name="email" autocomplete="username" required></label>`}${pw ? `<label>${t(m === 'set' ? 'ac_new' : 'ac_pw')}<input type="password" id="acp" name="password" minlength="8" maxlength="72" autocomplete="${nw ? 'new-password' : 'current-password'}" required></label>` : ''}<p class="warnp" id="ace" role="alert" hidden></p>
<button class="btn wide" id="acb">${t(m === 'in' ? 'ac_in' : m === 'up' ? 'ac_up' : m === 'set' ? 'save' : 'send')}</button>${m === 'set' ? '' : `<div class="row between"><button type="button" class="link" data-a="${m === 'in' ? 'acup' : 'acin'}">${t(m === 'in' ? 'ac_up' : 'ac_have')}</button>${m === 'in' ? `<button type="button" class="link" data-a="acrec">${t('ac_forgot')}</button>` : ''}</div>`}</form>`);
}
const err = e => t(({ invalid_credentials: 'ae_cred', email_not_confirmed: 'ae_conf', weak_password: 'ae_weak', over_email_send_rate_limit: 'ae_rate', over_request_rate_limit: 'ae_rate', email_address_not_authorized: 'ae_mail', email_address_invalid: 'ae_mail', net: 'ae_net' })[e?.code] || 'e_gen');
export async function submit() {
  const m = $('#acm')?.value.trim(), p = $('#acp')?.value, b = $('#acb'), show = x => { const e = $('#ace'); if (e) { e.textContent = x; e.hidden = false; } }; b.disabled = true;
  try {
    if (mode === 'in' || (mode === 'up' && await Sy.signUp(m, p))) { if (mode === 'in') await Sy.signIn(m, p); await S.store.flush(); location.reload(); return; }
    if (mode === 'up') { form('in'); $('#acm').value = m; show(t('ac_sent')); return; }
    if (mode === 'rec') { await Sy.recover(m); form('in'); $('#acm').value = m; show(t('ac_rec')); return; }
    await Sy.setPassword(p); closeDlg(); toast(t('saved'));
  } catch (e) { show(err(e)); } if ($('#acb')) $('#acb').disabled = false;
}
export const actions = {
  acin: () => form('in'), acup: () => form('up'), acrec: () => form('rec'),
  async acout() {
    if (!await confirmDlg(t('ac_outT'), t('ac_outB'), t('ac_out'), 1)) return;
    const a = S.store.a; try { await S.store.flush(); await a.push(); if (await a.pending()) throw 0; } catch { return toast(t('ac_wait'), 'warn', 5000); }
    a.close(); await Sy.signOut(); await a.l.wipe(); try { localStorage.removeItem('ent-session'); } catch { /* */ } location.reload();
  },
  async acdel() {
    if (!await confirmDlg(t('ac_delT'), t('ac_delB'), t('ac_del'), 1)) return; const a = S.store.a;
    try { await Sy.removeAccount(); } catch (e) { return toast(err(e), 'warn'); } a.close(); await a.l.wipe(); try { localStorage.removeItem('ent-session'); } catch { /* */ } location.reload();
  },
  async share() {
    const url = location.origin + location.pathname; try { if (navigator.share) return await navigator.share({ title: 'Akoquiz', text: t('sh_x'), url }); } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(t('sh_x') + ' ' + url); toast(t('sh_ok')); } catch { toast(url, 'check', 8000); }
  },
  async install() { if (!ask) return; ask.prompt(); await ask.userChoice; ask = null; redraw(); },
  update: () => location.reload()
};
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; if (location.hash === '#options') redraw(); });
export async function init(link, draw) {
  if (window.claude) return; redraw = draw; Sy = await import('./sync.js'); if (location.hash === '#options') draw();
  if (link === 'expired') toast(t('ae_exp'), 'warn', 6000); else if (link === 'recovery') form('set'); else if (link) toast(t('ac_hi'));
  if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) {
    const had = navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
    navigator.serviceWorker.addEventListener('controllerchange', () => had && toast(t('in_new'), 'check', 6000));
  }
}
