// Words on the screen: titles for opening scenes, "The End" with everybody's
// names rolling by, and the red curtain. They are drawn on a see-through picture
// that lies over the 3D one.
//
// A scene's words are saved as:
//   { text, small, style: a name from STYLES, color, curtain, credits, music: a name from TUNES }

export const STYLES = {
  pop: { icon: '🎈', label: 'Pop' }, drop: { icon: '🪂', label: 'Drop' }, zoom: { icon: '🚀', label: 'Zoom' },
  sparkle: { icon: '✨', label: 'Sparkle' }, rainbow: { icon: '🌈', label: 'Rainbow' }, crawl: { icon: '🌌', label: 'Far away' },
};
export const openingWords = (title) => ({ text: title, small: 'A movie by Isaac', style: 'pop', color: '#ffc93c', curtain: true, credits: false, music: 'fanfare' });
export const endingWords = () => ({ text: 'The End', small: 'Thanks for watching!', style: 'drop', color: '#ffc93c', curtain: true, credits: true, music: 'happy' });
export const plainWords = () => ({ text: 'Once upon a time…', small: '', style: 'pop', color: '#ffffff', curtain: false, credits: false, music: '' });
/** How long the credits need, for a cast of n. */
export const creditsLength = (n) => Math.min(60, 8 + n * 1.5);

const W = 1280, H = 720, INK = '#1d2350', BIG = "'Luckiest Guy', 'Fredoka', sans-serif", SMALL = "'Fredoka', sans-serif";
const { min, max, sin, cos, PI, ceil } = Math;
const clamp = (v) => max(0, min(1, v));
const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
/** Goes a bit too far, and comes back. */
const spring = (u) => { u = clamp(u); const k = u - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
const bounce = (u) => { u = clamp(u); for (let a = 0, b = 1; ; a += b, b /= 2) if (u >= (7 - 4 * a) / 11) return -(((11 - 6 * a - 11 * u) / 4) ** 2) + b * b; };

/** Pictures of the cast, for the credits. */
export async function loadFaces(cast) {
  return new Map(await Promise.all(cast.map(async (c) => [c.id, c.picture ? await createImageBitmap(c.picture).catch(() => null) : null])));
}

export class WordsArt {
  constructor(canvas) { this.canvas = canvas; this.x = canvas.getContext('2d'); this.fits = new Map(); }

  resize(w, h) { const k = min(window.devicePixelRatio || 1, 1.5); this.canvas.width = ceil(w * k); this.canvas.height = ceil(h * k); this.last = null; }

  /** Draws the words of a scene, t seconds after it starts. t = null: when they have all arrived. */
  draw(scene, t, length, cast = [], faces = new Map()) {
    const words = scene?.words, x = this.x, key = words ? JSON.stringify([words, scene.kind, t, length, cast.length]) : '';
    if (key === this.last) return;
    this.last = key;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.canvas.width, this.canvas.height);
    x.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0);
    if (!words) return;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (words.style === 'crawl' && !words.credits) this.crawl(words, t == null ? length * 0.42 : t, length);
    else {
      let up = 0;
      if (words.credits && t != null) {
        // Once the big words have been read, everything rolls up, and stops at the small words.
        const long = this.credits(words, cast, faces, null), start = 3.8, stop = max(start + 1, length - 1.6);
        up = ease((t - start) / 0.6) * clamp((t - start) / (stop - start)) * long;
        if (up > 0) this.credits(words, cast, faces, up);
      }
      if (up < H) this.title(words, t, up);
    }
    if (words.curtain) this.curtain(t == null ? 1 : scene.kind === 'end' ? 1 - ease((t - length + 1.3) / 1.1) : ease((t - 0.35) / 1.5));
  }

  /** The biggest way to write something in a space: { size, lines }. */
  fit(text, wide, high, most) {
    const key = [text, wide, high, most, document.fonts.check(`40px ${BIG}`)].join('|');
    if (this.fits.has(key)) return this.fits.get(key);
    const x = this.x, parts = text.trim().split(/\s+/);
    let best = { size: 0, lines: [text] };
    x.font = `100px ${BIG}`;
    for (let n = 1; n <= min(4, parts.length); n++) {
      // Share the words over n lines, so the longest line is as short as it can be.
      const width = (i, j) => x.measureText(parts.slice(i, j).join(' ')).width, memo = new Map();
      const split = (i, left) => {
        const k = i + ',' + left;
        if (memo.has(k)) return memo.get(k);
        let out = { w: width(i), cuts: [parts.length] };
        if (left > 1) { out = { w: Infinity, cuts: [] }; for (let j = i + 1; j <= parts.length - left + 1; j++) { const rest = split(j, left - 1), w = max(width(i, j), rest.w); if (w < out.w) out = { w, cuts: [j, ...rest.cuts] }; } }
        memo.set(k, out);
        return out;
      };
      const { w, cuts } = split(0, n), size = min(most, wide / max(1, w) * 100, high / n / 1.05);
      if (size > best.size * 1.08) best = { size, lines: cuts.map((c, i) => parts.slice(i ? cuts[i - 1] : 0, c).join(' ')) };
    }
    if (this.fits.size > 40) this.fits.clear();
    this.fits.set(key, best);
    return best;
  }

  /** Every letter with its place: [{ c, x, y, n }]. */
  letters(lines, size, midY) {
    const x = this.x, out = [];
    x.font = `${size}px ${BIG}`;
    lines.forEach((line, i) => {
      const all = x.measureText(line).width, y = midY + (i - (lines.length - 1) / 2) * size * 1.05 + size * 0.06;
      let before = 0;
      const chars = [...line];
      chars.forEach((c, k) => { const to = x.measureText(chars.slice(0, k + 1).join('')).width; if (c.trim()) out.push({ c, x: W / 2 - all / 2 + (before + to) / 2, y, n: out.length }); before = to; });
    });
    return out;
  }

  title(words, t, up) {
    const x = this.x, late = t ?? 99, small = words.small?.trim(), text = words.text?.trim();
    if (text) {
      const { size, lines } = this.fit(text, W * 0.84, small ? H * 0.52 : H * 0.62, 190), all = this.letters(lines, size, (small ? H * 0.42 : H * 0.48) - up);
      const start = words.curtain ? 0.9 : 0.2, each = min(0.09, 1.4 / all.length);
      const moves = all.map((l) => {
        const u = late - start - l.n * each;
        if (words.style === 'drop') return { ...l, y: l.y - (1 - bounce(u / 0.8)) * (l.y + size), s: 1, r: 0, show: u > 0 };
        if (words.style === 'zoom') { const k = clamp((late - start) / 1.1), z = k >= 1 ? 1 : max(0.001, spring(k)); return { ...l, x: W / 2 + (l.x - W / 2) * z, y: H * 0.42 + (l.y - H * 0.42) * z, s: z, r: (1 - ease(k)) * -1.2, show: k > 0 }; }
        if (words.style === 'sparkle') return { ...l, s: 1 + 0.03 * sin(late * 3 + l.n), r: 0, a: ease(u / 0.6), show: u > 0 };
        if (words.style === 'rainbow') return { ...l, y: l.y + sin(late * 4 - l.n * 0.55) * size * 0.09, s: max(0.001, spring(u / 0.5)), r: sin(late * 4 - l.n * 0.55 + 1) * 0.07, color: `hsl(${(l.n * 27 + late * 60) % 360} 95% 60%)`, show: u > 0 };
        return { ...l, s: max(0.001, spring(u / 0.45)), r: (1 - clamp(u / 0.45)) * 0.7, show: u > 0 };
      });
      x.font = `${size}px ${BIG}`;
      for (const pass of ['stroke', 'fill']) for (const l of moves) {
        if (!l.show) continue;
        x.save();
        x.globalAlpha = l.a ?? 1;
        x.translate(l.x, l.y); x.rotate(l.r); x.scale(l.s, l.s);
        if (pass === 'stroke') { x.strokeStyle = INK; x.lineWidth = size * 0.17; x.strokeText(l.c, 0, size * 0.045); x.strokeText(l.c, 0, 0); } else { x.fillStyle = l.color || words.color; x.fillText(l.c, 0, 0); }
        x.restore();
      }
      if (words.style === 'sparkle') for (let i = 0; i < 26; i++) {
        const l = all[(i * 7) % all.length], on = sin(late * 2.6 + i * 1.9);
        if (on > 0.2 && late > start + l.n * each) star(x, l.x + sin(i * 12.9) * size * 0.55, l.y + cos(i * 7.3) * size * 0.55, on * size * 0.15, i % 3 ? '#ffffff' : '#fff3b0');
      }
      const done = start + (words.style === 'zoom' ? 1 : all.length * each + 0.35);
      if (small && !words.credits) this.line(small, H * 0.42 + lines.length * size * 0.53 + 46 - up, 44, ease((late - done) / 0.5));
    } else if (small && !words.credits) this.line(small, H * 0.5 - up, 52, ease((late - 0.4) / 0.5));
  }

  line(text, y, size, a = 1, font = SMALL) {
    const x = this.x;
    if (a <= 0) return;
    x.save();
    x.globalAlpha = a;
    x.font = `600 ${size}px ${font}`;
    const k = min(1, W * 0.88 / x.measureText(text).width);
    x.translate(W / 2, y); x.scale(k, k);
    x.strokeStyle = INK; x.lineWidth = size * 0.24; x.strokeText(text, 0, 0);
    x.fillStyle = '#fff'; x.fillText(text, 0, 0);
    x.restore();
  }

  /** Everybody's name. up: how far it has rolled. Gives back how far it can roll (up = null only measures). */
  credits(words, cast, faces, up) {
    const row = 190, x = this.x, top = H + 60;
    const end = top + 90 + cast.length * row + 60;
    if (up == null) return end - H * 0.5;
    if (cast.length) this.line('Who was in it', top - up, 60, 1, BIG);
    cast.forEach((c, i) => {
      const y = top + 90 + (i + 0.5) * row - up, face = faces.get(c.id), name = c.name?.trim();
      if (y < -row || y > H + row) return;
      x.font = `600 56px ${SMALL}`;
      const wide = name ? min(520, x.measureText(name).width) : 0, left = W / 2 - (170 + (name ? 30 + wide : 0)) / 2;
      if (face) x.drawImage(face, left, y - 85, 170, 170);
      if (name) { x.textAlign = 'left'; x.strokeStyle = INK; x.lineWidth = 13; x.strokeText(name, left + 200, y, 520); x.fillStyle = '#fff'; x.fillText(name, left + 200, y, 520); x.textAlign = 'center'; }
    });
    if (words.small?.trim()) this.line(words.small.trim(), end - up, 60);
    return end - H * 0.5;
  }

  /** Words lying on their back, sliding away into space. */
  crawl(words, t, length) {
    const page = this.page = this.page || document.createElement('canvas'), key = JSON.stringify([words.text, words.small, words.color, document.fonts.check(`40px ${BIG}`)]);
    if (this.pageKey !== key) {
      this.pageKey = key;
      const { size, lines } = this.fit(words.text || ' ', 900, 900, 210);
      page.width = 1000; page.height = max(200, lines.length * size * 1.08 + (words.small ? 130 : 40));
      const p = page.getContext('2d');
      p.textAlign = 'center'; p.textBaseline = 'middle'; p.lineJoin = 'round'; p.fillStyle = words.color; p.strokeStyle = INK;
      const write = (text, y, s, font) => { p.font = `${s}px ${font}`; p.lineWidth = s * 0.13; p.strokeText(text, 500, y, 980); p.fillText(text, 500, y, 980); };
      lines.forEach((l, i) => write(l, (i + 0.6) * size * 1.08, size, BIG));
      if (words.small) write(words.small, page.height - 60, 64, SMALL);
    }
    const x = this.x, horizon = H * 0.2, deep = (page.height + 1500), rolled = t / max(3, length) * deep;
    for (let y = H; y > horizon + 24; y -= 3) {
      const z = (H - horizon) / (y - horizon);            // 1 at the bottom, more further away
      const at = rolled - (z - 1) * 420, wide = W * 0.86 / z;
      if (at < 0 || at >= page.height) continue;
      x.globalAlpha = clamp((y - horizon - 24) / 90);
      const thick = max(1, 3 * 420 * z * z / (H - horizon));
      x.drawImage(page, 0, max(0, at - thick), page.width, min(thick, page.height), W / 2 - wide / 2, y - 3, wide, 3.6);
    }
    x.globalAlpha = 1;
  }

  /** The red curtain. open: 0 (shut) to 1. */
  curtain(open) {
    const x = this.x, wide = W / 2 * (1 - open * 0.88) + 14, folds = 9;
    for (const side of [0, 1]) {
      x.save();
      if (side) { x.translate(W, 0); x.scale(-1, 1); }
      x.beginPath(); x.moveTo(0, 0); x.lineTo(wide, 0);
      x.quadraticCurveTo(wide * (1 - 0.35 * open), H * 0.5, wide * (1 - 0.12 * open), H + 4); x.lineTo(0, H + 4); x.closePath();
      x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 26;
      x.fillStyle = '#b3131f'; x.fill();
      x.shadowBlur = 0; x.clip();
      for (let i = 0; i < folds; i++) {
        const w = wide / folds, g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0);
        g.addColorStop(0, '#7d0b15'); g.addColorStop(0.45, '#d4202e'); g.addColorStop(0.62, '#e23644'); g.addColorStop(1, '#850d17');
        x.fillStyle = g; x.fillRect(i * w, 0, w + 1, H + 4);
      }
      x.fillStyle = '#ffc53a'; x.fillRect(0, H - 34, W, 10); x.fillRect(0, H - 18, W, 4);
      x.restore();
    }
    // The part along the top never moves.
    for (let i = 0; i < 8; i++) {
      const w = W / 8, g = x.createLinearGradient(0, 0, 0, 74);
      g.addColorStop(0, '#8f0f1a'); g.addColorStop(1, '#d4202e');
      x.fillStyle = g; x.strokeStyle = '#ffc53a'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(i * w, -8); x.lineTo(i * w, 26); x.quadraticCurveTo((i + 0.5) * w, 104, (i + 1) * w, 26); x.lineTo((i + 1) * w, -8); x.closePath(); x.fill(); x.stroke();
    }
  }
}

function star(x, cx, cy, r, color) {
  x.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * PI / 4, k = i % 2 ? r * 0.26 : r; x.lineTo(cx + cos(a) * k, cy + sin(a) * k); }
  x.closePath(); x.fillStyle = color; x.fill();
}
