// Small shared UI pieces: an element builder, dialogs and little messages.

// h('div.cls1.cls2', {attrs/props/on*}, ...children)
export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, sv);
        else el.style[sk] = sv;
      }
    } else if (k === 'class') el.className += ' ' + v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Opens a dialog. build(close) returns the dialog's content element.
// Resolves with whatever is passed to close().
export function openDialog(build, { className = '', dismissable = true } = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('dialog-root');
    let closed = false;
    const close = (value) => {
      if (closed) return;
      closed = true;
      backdrop.classList.add('leaving');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => backdrop.remove(), 180);
      resolve(value);
    };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) close(undefined); };
    const box = h('div.dialog' + (className ? '.' + className : ''), { role: 'dialog' }, build(close));
    const backdrop = h('div.backdrop', {
      onpointerdown: (e) => { if (e.target === backdrop && dismissable) close(undefined); },
    }, box);
    document.addEventListener('keydown', onKey);
    root.append(backdrop);
    const first = box.querySelector('input');
    if (first) setTimeout(() => first.focus(), 60);
  });
}

export function confirmDialog({ icon = '🤔', text, yes = 'Yes', no = 'No', danger = false }) {
  return openDialog((close) => h('div.confirm', {},
    h('div.confirm-icon', {}, icon),
    h('p.confirm-text', {}, text),
    h('div.confirm-buttons', {},
      h('button.btn.btn-soft', { onclick: () => close(false) }, no),
      h('button.btn' + (danger ? '.btn-danger' : '.btn-go'), { onclick: () => close(true) }, yes),
    ),
  )).then((v) => v === true);
}

let toastTimer = 0;
export function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = h('div.toast', { role: 'status' }, text);
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2600);
}

// The green check mark Isaac asked for.
export const checkIcon = () => {
  const box = h('span.check-icon', { 'aria-hidden': 'true' });
  box.innerHTML = '<svg viewBox="0 0 48 48"><path d="M10 25 L20 35 L38 13" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return box;
};

// Plain arrow pictures, because the emoji ones come out as blue boxes.
const ARROWS = {
  undo: 'M16 14 L6 24 L16 34 M7 24 H28 A11 11 0 0 1 28 42 H20',
  redo: 'M32 14 L42 24 L32 34 M41 24 H20 A11 11 0 0 0 20 42 H28',
  left: 'M14 8 V20 H26 M15 19 A16 16 0 1 1 10 32',
  right: 'M34 8 V20 H22 M33 19 A16 16 0 1 0 38 32',
  back: 'M30 9 L15 24 L30 39',
};
export const arrow = (name) => {
  const box = h('span.arrow-icon', { 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 48 48"><path d="${ARROWS[name]}" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return box;
};
