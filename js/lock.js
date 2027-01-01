// The secret password. It is set on each computer, and only a scrambled
// (hashed) copy is kept, in this browser. It keeps brothers and friends out;
// it is not strong security, because the movies on the disk aren't encrypted.
//
// A grown-up picks a second code when the password is made. If the password is
// forgotten, that code clears it, and every movie stays.

import { h, openDialog, checkIcon } from './ui.js?v=13';
import { nope, unlock, pop } from './sound.js?v=13';

const KEY = 'isaacs-maker-game.lock';
const OPEN_KEY = 'isaacs-maker-game.unlocked';

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const hasPassword = () => !!read();

const wasOpened = () => { try { return sessionStorage.getItem(OPEN_KEY) === 'yes'; } catch { return false; } };
const setOpened = (yes) => { try { yes ? sessionStorage.setItem(OPEN_KEY, 'yes') : sessionStorage.removeItem(OPEN_KEY); } catch { /* ignore */ } };

/** True when the password still has to be typed in this tab. */
export const isLocked = () => hasPassword() && !wasOpened();
export const lockNow = () => setOpened(false);

const tidy = (s) => s.trim().toLowerCase();       // capitals and stray spaces don't matter
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((x) => parseInt(x, 16)));

async function scramble(text, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(tidy(text)), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: 120000 }, key, 256));
}

export async function setPassword(password, grownUp) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  localStorage.setItem(KEY, JSON.stringify({ v: 1, salt, pass: await scramble(password, salt), grownUp: await scramble(grownUp, salt) }));
  setOpened(true);
}
export function clearPassword() { localStorage.removeItem(KEY); setOpened(false); }

async function matches(which, text) {
  const saved = read();
  return !!saved && await scramble(text, saved.salt) === saved[which];
}

// A box for secret words. It isn't a real password field, because then Chrome
// would offer to remember the password and fill it in for anybody.
function secretInput(label, onEnter) {
  const input = h('input.secret', {
    type: 'text', maxLength: 40, autocomplete: 'off', autocapitalize: 'off', spellcheck: false,
    'aria-label': label, placeholder: label, onkeydown: (e) => { if (e.key === 'Enter') onEnter(); },
  });
  const eye = h('button.eye', {
    type: 'button', 'aria-label': 'Show or hide the letters',
    onclick: () => { eye.textContent = input.classList.toggle('shown') ? '🙈' : '👁️'; input.focus(); },
  }, '👁️');
  return { row: h('div.secret-row', {}, input, eye), input };
}

const shake = (el) => { nope(); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); };

/** The locked front door. Calls onOpen() once the right password is typed. */
export function lockScreen(onOpen) {
  let busy = false;
  const message = h('p.lock-message', { 'aria-live': 'polite' }, 'What is the secret password?');
  const go = async () => {
    if (busy || !tidy(input.value)) return;
    busy = true;
    const ok = await matches('pass', input.value);
    busy = false;
    if (!ok) { message.textContent = 'Not quite! Try again.'; input.select(); shake(box); return; }
    setOpened(true);
    unlock();
    box.classList.add('opened');
    setTimeout(onOpen, 650);
  };
  const { row, input } = secretInput('Secret password', go);
  const box = h('div.lock-box', {},
    h('div.padlock', { 'aria-hidden': 'true' }, h('div.shackle'), h('div.lock-body', {}, h('div.keyhole'))),
    message, row,
    h('button.btn.btn-go.btn-big', { onclick: go }, 'Open'),
    h('button.link', { onclick: () => forgot().then((cleared) => { if (cleared) onOpen(); }) }, 'I forgot it'),
  );
  setTimeout(() => input.focus(), 80);
  return h('div.lock-screen', {}, box);
}

function forgot() {
  return openDialog((close) => {
    const note = h('p.form-note', { 'aria-live': 'polite' }, 'This takes the password off. All the movies stay.');
    const go = async () => {
      if (!tidy(input.value)) return;
      if (!await matches('grownUp', input.value)) { note.textContent = 'That is not the grown-up code.'; input.select(); shake(form); return; }
      clearPassword();
      unlock();
      close(true);
    };
    const { row, input } = secretInput('Grown-up code', go);
    const form = h('div.form', {}, h('h2', {}, 'Ask a grown-up'), h('p', {}, 'Grown-up: type the code you chose when the password was made.'),
      row, note, h('div.confirm-buttons', {},
        h('button.btn.btn-soft', { onclick: () => close(false) }, 'Go back'),
        h('button.btn.btn-go', { onclick: go }, 'Take it off')));
    return form;
  });
}

/** Makes or changes the password: first Isaac's word, then a grown-up's code. */
export function makePasswordDialog() {
  return openDialog((close) => {
    const form = h('div.form');
    const step1 = () => {
      const note = h('p.form-note', { 'aria-live': 'polite' }, 'Pick a word you will remember.');
      const next = () => {
        if (tidy(input.value).length < 2) { note.textContent = 'Make it a little longer.'; shake(form); return; }
        pop();
        step2(input.value);
      };
      const { row, input } = secretInput('Secret password', next);
      form.replaceChildren(h('h2', {}, 'Make a secret password'), row, note,
        h('div.confirm-buttons', {},
          h('button.btn.btn-soft', { onclick: () => close(false) }, 'Not now'),
          h('button.btn.btn-go', { onclick: next }, 'Next')));
      setTimeout(() => input.focus(), 60);
    };
    const step2 = (password) => {
      const note = h('p.form-note', { 'aria-live': 'polite' }, 'Write it down somewhere safe.');
      const done = async () => {
        const code = tidy(input.value);
        if (code.length < 4) { note.textContent = 'Use at least 4 letters or numbers.'; shake(form); return; }
        if (code === tidy(password)) { note.textContent = 'Choose something different from the password.'; shake(form); return; }
        await setPassword(password, code);
        unlock();
        close(true);
      };
      const { row, input } = secretInput('Grown-up code', done);
      form.replaceChildren(h('h2', {}, 'Now hand it to a grown-up'),
        h('p', {}, 'Grown-up: choose a code of your own. If the password is forgotten, your code takes it off and keeps every movie.'),
        row, note,
        h('div.confirm-buttons', {},
          h('button.btn.btn-soft', { onclick: step1 }, 'Back'),
          h('button.btn.btn-go', { onclick: done }, checkIcon(), 'Lock it')));
      setTimeout(() => input.focus(), 60);
    };
    step1();
    return form;
  }, { dismissable: false });
}

/** The password button on the front page. Resolves true if anything changed. */
export async function passwordSettings() {
  if (!hasPassword()) return makePasswordDialog();
  const choice = await openDialog((close) => h('div.form', {}, h('h2', {}, 'Secret password'),
    h('div.stack', {},
      h('button.btn.btn-go', { onclick: () => close('lock') }, '🔒 Lock the game now'),
      h('button.btn.btn-soft', { onclick: () => close('change') }, 'Change the password'),
      h('button.btn.btn-soft', { onclick: () => close('off') }, 'Take the password off'),
      h('button.link', { onclick: () => close() }, 'Go back'))));
  if (choice === 'lock') { lockNow(); return true; }
  if (choice === 'change' || choice === 'off') {
    const sure = await askCurrent();
    if (!sure) return false;
    if (choice === 'off') { clearPassword(); return true; }
    return makePasswordDialog();
  }
  return false;
}

function askCurrent() {
  return openDialog((close) => {
    const note = h('p.form-note', { 'aria-live': 'polite' }, '');
    const go = async () => {
      if (await matches('pass', input.value) || await matches('grownUp', input.value)) { close(true); return; }
      note.textContent = 'That is not it.';
      input.select();
      shake(form);
    };
    const { row, input } = secretInput('Password now', go);
    const form = h('div.form', {}, h('h2', {}, 'First, type the password you have now'), row, note,
      h('div.confirm-buttons', {},
        h('button.btn.btn-soft', { onclick: () => close(false) }, 'Go back'),
        h('button.btn.btn-go', { onclick: go }, 'Next')));
    return form;
  }).then((v) => v === true);
}
