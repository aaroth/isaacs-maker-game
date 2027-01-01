// The controls for playing: keyboard, mouse, trackpad and touchscreen, all at once.
//   Arrow keys walk and turn, W A S D walk, Space jumps (twice to fly), Shift goes down,
//   F or click hits, G or right click puts a block, E gets on things, V changes the view,
//   R and C look up and down, 1 to 9 or Tab pick what to hold, B opens the bag, P pauses.

import { h } from './ui.js?v=15';

const KEYS = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
  Space: 'jump', ShiftLeft: 'down', ShiftRight: 'down', KeyF: 'hit', KeyG: 'put', KeyE: 'use', KeyV: 'view', KeyR: 'lookUp', KeyC: 'lookDown',
  KeyB: 'bag', KeyH: 'book', KeyP: 'pause', Escape: 'pause', Tab: 'next', KeyQ: 'last', Enter: 'hit',
};
const { min, max, hypot } = Math;

/** Keeps hearing from a finger when it slides off. */
const follow = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* the finger is gone already */ } };

export class Pad {
  /** onLock(on): the mouse was caught or let go. lock: whether clicking catches the mouse. clicks: what the left and right mouse buttons do. */
  constructor({ lock = true, buttons = true, clicks = ['hit', 'put'], onLock = null, onTap = null } = {}) {
    this.held = new Set();                    // what is being held down
    this.taps = new Set();                    // what was pressed since the last look
    this.look = { x: 0, y: 0 };
    this.stick = { x: 0, y: 0 };
    this.fingers = new Map();
    this.lock = lock; this.clicks = clicks; this.onLock = onLock; this.onTap = onTap;
    this.canvas = document.getElementById('view');
    this.on = false;
    this.buttons = buttons;
    this.element = h('div.pad', { hidden: !buttons || !matchMedia('(pointer: coarse)').matches });
    this.knob = h('i');
    this.ring = h('div.pad-stick', {}, this.knob);
    const button = (name, icon, label) => {
      const b = h('button.pad-btn.' + name, { 'aria-label': label, title: label }, icon);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); follow(b, e); this.press(name); b.classList.add('on'); });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(end, () => { this.held.delete(name); b.classList.remove('on'); });
      return b;
    };
    this.element.append(this.ring, h('div.pad-buttons', {}, button('use', '✋', 'Get on or open'), button('put', '🧱', 'Put a block'), button('down', '⬇️', 'Down'), button('hit', '⚔️', 'Hit'), button('jump', '⬆️', 'Jump')));
    this.spots = [
      [window, 'keydown', (e) => this.key(e, true)], [window, 'keyup', (e) => this.key(e, false)], [window, 'blur', () => this.letGo()],
      [this.canvas, 'pointerdown', (e) => this.touch(e)], [this.canvas, 'pointermove', (e) => this.drag(e)], [this.canvas, 'pointerup', (e) => this.lift(e)], [this.canvas, 'pointercancel', (e) => this.lift(e)],
      [this.canvas, 'contextmenu', (e) => e.preventDefault()], [this.canvas, 'wheel', (e) => { if (this.on) { e.preventDefault(); this.taps.add(e.deltaY > 0 ? 'next' : 'last'); } }, { passive: false }],
      [document, 'mousemove', (e) => { if (this.locked && this.on) { this.look.x += max(-90, min(90, e.movementX)); this.look.y += max(-90, min(90, e.movementY)); } }],
      [document, 'mousedown', (e) => { if (this.locked && this.on) this.press(clicks[e.button === 2 ? 1 : 0]); }], [document, 'mouseup', (e) => { if (this.on) this.held.delete(clicks[e.button === 2 ? 1 : 0]); }],
      [document, 'pointerlockchange', () => { this.locked = document.pointerLockElement === this.canvas; if (this.locked) this.fails = 0; for (const c of clicks) this.held.delete(c); this.onLock?.(this.locked); }],
      // Right after Esc the browser says no for a second, so one no does not count.
      [document, 'pointerlockerror', () => { this.fails = (this.fails || 0) + 1; if (this.fails > 2) this.lock = false; }],
    ];
    for (const [who, what, fn, more] of this.spots) who.addEventListener(what, fn, more);
  }

  /** The buttons on the screen come when somebody touches it, and go when they use the keys again. */
  useTouch(on) { if (this.buttons && this.element.hidden === on) { this.element.hidden = !on; this.onTouch?.(on); } }

  press(name) { this.held.add(name); this.taps.add(name); }
  letGo() { this.held.clear(); this.stick.x = this.stick.y = 0; this.fingers.clear(); this.ring.classList.remove('on'); }

  key(e, down) {
    if (!this.on || e.target.closest?.('input, .dialog')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const digit = /^Digit([1-9])$/.exec(e.code), name = digit ? 'slot' + digit[1] : KEYS[e.code];
    if (!name) return;
    e.preventDefault();
    this.useTouch(false);
    if (!down) { this.held.delete(name); return; }
    if (!e.repeat) this.press(name);
  }

  /** Catches the mouse, so moving it looks around. */
  grab() { try { this.canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* then dragging looks around */ } }
  release() { if (document.pointerLockElement) document.exitPointerLock(); }

  touch(e) {
    if (!this.on) return;
    if (e.pointerType === 'mouse') {
      if (this.locked) return;
      if (this.lock) { this.grab(); this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, far: 0, look: true, first: true, button: e.button }); return; }
    } else this.useTouch(true);
    follow(this.canvas, e);
    const left = e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3 && ![...this.fingers.values()].some((f) => f.stick);
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, at: performance.now(), stick: left, look: !left, button: e.button });
    if (left) { Object.assign(this.ring.style, { left: e.clientX + 'px', top: e.clientY + 'px' }); this.ring.classList.add('on'); }
  }

  drag(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f || this.locked) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    f.x = e.clientX; f.y = e.clientY; f.far += hypot(dx, dy);
    if (f.stick) {
      let x = (f.x - f.x0) / 55, y = (f.y - f.y0) / 55;
      const far = hypot(x, y);
      if (far > 1) { x /= far; y /= far; }
      this.stick.x = x; this.stick.y = y;
      this.knob.style.transform = `translate(${x * 38}px, ${y * 38}px)`;
    } else { this.look.x += dx * 1.6; this.look.y += dy * 1.6; }
  }

  lift(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.stick) { this.stick.x = this.stick.y = 0; this.ring.classList.remove('on'); this.knob.style.transform = ''; return; }
    // A quick touch is a hit, where it touched.
    if (f.far < 12 && !f.first) { if (this.onTap) this.onTap(e.clientX, e.clientY, f.button); else this.taps.add(this.clicks[f.button === 2 ? 1 : 0]); }
  }

  /** What the player wants right now. Pressed things are handed over once. */
  read() {
    const is = (n) => this.held.has(n), out = {
      x: max(-1, min(1, (is('right') ? 1 : 0) - (is('left') ? 1 : 0) + this.stick.x)), y: max(-1, min(1, (is('forward') ? 1 : 0) - (is('back') ? 1 : 0) - this.stick.y)),
      turn: (is('turnRight') ? 1 : 0) - (is('turnLeft') ? 1 : 0), tilt: (is('lookUp') ? 1 : 0) - (is('lookDown') ? 1 : 0),
      up: (is('jump') ? 1 : 0) - (is('down') ? 1 : 0), jump: is('jump'), hit: is('hit') || this.taps.has('hit'), put: is('put') || this.taps.has('put'), click: is('click') || this.taps.has('click'), other: is('other') || this.taps.has('other'),
      taps: this.taps, look: this.look,
    };
    this.taps = new Set(); this.look = { x: 0, y: 0 };
    return out;
  }

  close() { this.release(); for (const [who, what, fn, more] of this.spots) who.removeEventListener(what, fn, more); }
}
