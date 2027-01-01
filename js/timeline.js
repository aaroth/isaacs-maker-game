// The timeline under the picture: who does what, and when. Each person or thing
// has a row, with a block for everything they do. Blocks can be dragged to
// another time, or pulled at the end to last longer.

import { h } from './ui.js?v=11';
import { MOVES, endOf, lengthOf } from './acting.js?v=11';

const FACE = 48, LANE = 32;                         // the picture at the start of a row, and how high a block is
const { min, max, round, floor } = Math;

export class Timeline {
  /** on: { seek(t), play(), pick(item, act), change(item, act, how, value), done(item, act), longer(t) } */
  constructor(on, faceOf) {
    Object.assign(this, { on, faceOf });
    this.playBtn = h('button.tl-play', { title: 'Play this scene', 'aria-label': 'Play this scene', onclick: () => on.play() }, '▶');
    this.clock = h('div.tl-clock', {}, '0');
    this.head = h('div.tl-head', {}, h('i'));
    this.ruler = h('div.tl-ruler');
    this.rows = h('div.tl-rows');
    this.flag = h('div.tl-flag', { title: 'The end of the scene. Drag it to make the scene longer.' }, '🏁');
    this.inner = h('div.tl-inner', {}, this.ruler, this.rows, this.flag, this.head);
    this.scroller = h('div.tl-scroll', {}, this.inner);
    this.element = h('div.timeline', {}, h('div.tl-side', {}, this.playBtn, this.clock), this.scroller);
    this.scroller.addEventListener('pointerdown', (e) => this.down(e));
    this.scroller.addEventListener('pointermove', (e) => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) this.scroller.addEventListener(k, (e) => this.up(e));
  }

  /** Shows a scene. item and act are the picked ones. */
  show(scene, item, act) {
    this.scene = scene;
    const all = this.length = lengthOf(scene), room = max(120, (this.scroller.clientWidth || 700) - FACE - 26);
    this.per = max(34, min(110, room / (all + 1.5)));                 // dots for a second
    const wide = FACE + max(room, (all + 3) * this.per);
    this.inner.style.width = wide + 'px';
    this.ruler.replaceChildren(...Array.from({ length: floor((wide - FACE) / this.per) + 1 }, (_, i) => h('span', { style: { left: FACE + i * this.per + 'px' } }, String(i))));
    const busy = scene.items.filter((i) => i.acts?.length || i === item);
    this.rows.replaceChildren(...busy.map((i) => this.row(i, i === item, act)), !busy.length && h('p.tl-tip', {}, 'Drag someone in the picture to make them go!') || '');
    this.flag.style.left = FACE + all * this.per + 'px';
    this.setTime(this.t || 0);
  }

  row(item, on, act) {
    // Things that happen at the same time go on lanes above each other.
    const ends = [], blocks = [...(item.acts || [])].sort((a, b) => a.t - b.t).map((a) => {
      let lane = ends.findIndex((e) => e <= a.t + 0.01);
      if (lane < 0) lane = ends.length;
      ends[lane] = endOf(a);
      const icon = a.kind === 'go' ? '👣' : a.kind === 'say' ? '📣' : MOVES[a.move]?.icon;
      const label = a.kind === 'go' ? 'Go' : a.kind === 'say' ? 'Talk' : MOVES[a.move]?.label;
      return h(`button.tl-block.${a.kind}` + (a === act ? '.on' : ''), { title: label, 'aria-label': label, 'data-act': a.id, style: { left: FACE + a.t * this.per + 'px', width: max(20, a.dur * this.per - 2) + 'px', top: lane * LANE + 'px' } }, h('span', {}, icon), h('em', {}, label), h('b'));
    });
    return h('div.tl-row' + (on ? '.on' : ''), { 'data-item': item.id, style: { height: max(1, ends.length) * LANE + 4 + 'px' } }, h('div.tl-face', {}, this.faceOf(item)), blocks);
  }

  setTime(t) {
    this.t = t;
    const x = FACE + t * this.per;
    this.head.style.transform = `translateX(${x}px)`;
    const text = String(floor(t + 0.001));
    if (this.clock.textContent !== text) this.clock.textContent = text;
    if (this.playing) { const s = this.scroller, w = s.clientWidth; if (x > s.scrollLeft + w - 40 || x < s.scrollLeft + FACE) s.scrollLeft = x - FACE - 30; }
  }

  setPlaying(on) {
    if (this.playing === on) return;
    this.playing = on;
    this.playBtn.textContent = on ? '⏸' : '▶';
    this.playBtn.setAttribute('aria-label', on ? 'Stop' : 'Play this scene');
    this.playBtn.classList.toggle('on', on);
  }

  timeAt(e) { return max(0, (e.clientX - this.inner.getBoundingClientRect().left - FACE) / this.per); }

  down(e) {
    if (e.button > 0 || this.drag || !this.scene) return;
    const block = e.target.closest('.tl-block'), row = e.target.closest('.tl-row'), t = this.timeAt(e);
    const item = row && this.scene.items.find((i) => i.id === row.dataset.item), act = block && item.acts.find((a) => a.id === block.dataset.act);
    try { this.scroller.setPointerCapture(e.pointerId); } catch { /* not a real finger */ }
    if (act) {
      const end = block.getBoundingClientRect().right;
      this.drag = { item, act, how: block.classList.contains('on') && e.clientX > end - 18 ? 'dur' : 't', from: t, was: { t: act.t, dur: act.dur }, moved: false };
      this.on.pick(item, act);
    } else if (e.target.closest('.tl-flag')) this.drag = { how: 'flag' };
    else if (e.target.closest('.tl-face')) this.on.pick(item, null);
    else { if (item) this.on.pick(item, null); this.drag = { how: 'seek' }; this.on.seek(t); }
  }

  move(e) {
    const d = this.drag;
    if (!d) return;
    const t = this.timeAt(e);
    if (d.how === 'seek') { this.on.seek(min(t, this.length)); return; }
    if (d.how === 'flag') { this.on.longer(max(1, min(90, round(t * 2) / 2))); return; }
    if (!d.moved && Math.abs(t - d.from) * this.per < 5) return;
    d.moved = true;
    const snap = (v) => round(v * 10) / 10;
    this.on.change(d.item, d.act, d.how, d.how === 't' ? max(0, min(88, snap(d.was.t + t - d.from))) : max(0.4, min(60, snap(d.was.dur + t - d.from))));
  }

  up() {
    const d = this.drag;
    this.drag = null;
    if (d?.moved || d?.how === 'flag') this.on.done(d.item, d.act);
  }
}
