// Films a movie while it plays in the theater, and saves it as a video file.
// It takes as long as watching the movie, because browsers film in real time.

import { h, openDialog, toast } from './ui.js?v=12';
import { getRenderer } from './studio.js?v=12';
import { machine, soundOn, tada } from './sound.js?v=12';

const KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/** Puts the 3D picture, the words and the fading together, and films that. */
class Camcorder {
  constructor() {
    const slow = getRenderer().getPixelRatio() < 0.9;                // a slower computer films a smaller picture
    this.canvas = h('canvas', { width: slow ? 960 : 1280, height: slow ? 540 : 720 });
    this.x = this.canvas.getContext('2d', { alpha: false });
    const m = machine(), stream = this.canvas.captureStream(30);
    if (m) {
      this.mix = m.audio.createMediaStreamDestination(); this.bus = m.bus; m.bus.connect(this.mix);
      // Silence that never stops. Without it the sound track would stand still whenever it is quiet, and later voices would come too early.
      this.hush = m.audio.createConstantSource(); this.hush.offset.value = 0; this.hush.connect(this.mix); this.hush.start();
      stream.addTrack(this.mix.stream.getAudioTracks()[0]);
    }
    this.kind = KINDS.find((k) => MediaRecorder.isTypeSupported(k)) || '';
    this.chunks = [];
    this.recorder = new MediaRecorder(stream, { ...(this.kind && { mimeType: this.kind }), videoBitsPerSecond: slow ? 3.5e6 : 6e6, audioBitsPerSecond: 128e3 });
    this.recorder.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.stream = stream;
  }

  shoot(picture, words, dark) {
    const { x, canvas: { width: w, height: hgt } } = this;
    x.drawImage(picture, 0, 0, w, hgt);
    x.drawImage(words, 0, 0, w, hgt);
    if (dark > 0) { x.globalAlpha = dark; x.fillStyle = '#141838'; x.fillRect(0, 0, w, hgt); x.globalAlpha = 1; }
  }

  start() { this.recorder.start(1000); }
  pause(on) { if (on && this.recorder.state === 'recording') this.recorder.pause(); if (!on && this.recorder.state === 'paused') this.recorder.resume(); }

  /** Stops filming. Gives back the video. */
  finish() {
    return new Promise((done) => {
      const end = () => { this.stream.getTracks().forEach((t) => t.stop()); if (this.mix) { this.hush.stop(); this.bus.disconnect(this.mix); } done(new Blob(this.chunks, { type: (this.recorder.mimeType || this.kind || 'video/webm').split(';')[0] })); };
      if (this.recorder.state === 'inactive') { end(); return; }
      this.recorder.onstop = end;
      this.recorder.stop();
    });
  }
}

export async function film(show) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { toast("This browser can't save movies. Try Chrome!"); return; }
  let cam, whole;
  try { cam = show.camcorder = new Camcorder(); } catch (e) { console.error(e); toast('Filming did not work on this computer.'); return; }
  if (!soundOn()) toast('The sound is off, so only the talking will be in your movie.');
  const over = new Promise((r) => { show.filming = { done: () => r(true), stop: () => r(false) }; });
  try {
    const started = show.start();
    cam.start();
    await started;
    whole = await over;
  } finally {
    show.camcorder = null;
    cam.video = await cam.finish();
    show.filmNote.hidden = true;
  }
  if (!whole || !cam.video.size || !show.element.isConnected) return;
  const url = URL.createObjectURL(cam.video), type = cam.video.type.includes('mp4') ? 'mp4' : 'webm';
  const name = (show.movie.title.replace(/[^\p{L}\p{N} _'-]/gu, '').trim() || 'My movie') + '.' + type;
  tada();
  await openDialog((close) => h('div.form', {}, h('h2', {}, '🎉 Your movie is ready!'), h('video.film-video', { src: url, controls: true, playsInline: true }),
    h('div.confirm-buttons', {}, h('button.btn.btn-soft', { onclick: () => close() }, 'Go back'),
      h('a.btn.btn-go', { href: url, download: name, onclick: () => setTimeout(() => toast('Saved! Look in Downloads.'), 400) }, '💾 Save it'))), { className: 'wide', dismissable: false });
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
