// Taking a picture with the computer's camera (or picking one that is already
// on the computer) to use as the background of a scene.

import { h, openDialog } from './ui.js?v=11';
import { shutter, tick } from './sound.js?v=11';

const WIDE = 1280, HIGH = 720;

/** Fills a movie-shaped picture with an image, cutting off what sticks out. */
function fill(source, w, h) {
  const c = document.createElement('canvas');
  c.width = WIDE; c.height = HIGH;
  const x = c.getContext('2d'), k = Math.max(WIDE / w, HIGH / h);
  x.imageSmoothingQuality = 'high';
  x.drawImage(source, (WIDE - w * k) / 2, (HIGH - h * k) / 2, w * k, h * k);
  return c;
}
const toBlob = (canvas) => new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.86));

const sorry = (text) => openDialog((close) => h('div.confirm', {}, h('div.confirm-icon', {}, '📷'), h('p.confirm-text', {}, text),
  h('div.confirm-buttons', {}, h('button.btn.btn-go', { onclick: () => close() }, 'OK'))));

/** Opens the camera. Gives back a JPEG Blob, or null. */
export async function takePhoto() {
  const ask = (video) => navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...video }, audio: false });
  let stream;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
    stream = await ask({ facingMode: 'environment' });
  } catch (err) {
    console.warn(err);
    await sorry(err?.name === 'NotAllowedError' ? 'The camera is turned off for this page. A grown-up can allow it in the browser.' : "I couldn't find a camera. You can pick a picture instead.");
    return null;
  }
  const cameras = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'videoinput');
  const stop = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const shot = await openDialog((close) => {
      const video = h('video.camera-video', { autoplay: true, muted: true, playsInline: true }), count = h('div.camera-count'), flash = h('div.camera-flash');
      const view = h('div.camera-view', {}, video, count, flash);
      let picture = null;
      // Not like a mirror, so words in the room can still be read.
      const plug = () => { video.srcObject = stream; };
      plug();
      const button = h('button.camera-shutter', { 'aria-label': 'Take the picture', onclick: async () => {
        button.disabled = true;
        for (const n of ['3', '2', '1']) { count.textContent = n; tick(); await new Promise((r) => setTimeout(r, 700)); if (!view.isConnected) return; }
        count.textContent = '';
        button.disabled = false;
        if (!video.videoWidth) return;
        picture = fill(video, video.videoWidth, video.videoHeight);
        picture.className = 'camera-shot';
        shutter();
        flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
        view.append(picture);
        controls.replaceChildren(again, use);
      } });
      const again = h('button.btn.btn-soft.btn-big', { onclick: () => { picture?.remove(); picture = null; controls.replaceChildren(...first); } }, 'Try again');
      const use = h('button.btn.btn-go.btn-big', { onclick: () => close(picture) }, 'Use it');
      const swap = cameras.length > 1 && h('button.btn.btn-soft', { onclick: async () => {
        const now = stream.getVideoTracks()[0].getSettings().deviceId, next = cameras[(cameras.findIndex((c) => c.deviceId === now) + 1) % cameras.length];
        stop();
        try { stream = await ask({ deviceId: { exact: next.deviceId } }); } catch { stream = await ask({}); }
        if (view.isConnected) plug(); else stop();
      } }, '🔄 Other camera');
      const first = [h('button.btn.btn-soft', { onclick: () => close(null) }, 'Go back'), button, swap].filter(Boolean);
      const controls = h('div.camera-controls', {}, first);
      return h('div.camera', {}, view, controls);
    }, { className: 'wide' });
    return shot ? await toBlob(shot) : null;
  } finally { stop(); }
}

/** Lets you pick a picture from the computer. Gives back a JPEG Blob, or null. */
export async function pickPhoto() {
  const file = await new Promise((done) => {
    const input = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    input.addEventListener('change', () => { done(input.files[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { done(null); input.remove(); });
    document.body.append(input);
    input.click();
  });
  if (!file) return null;
  try {
    const img = await createImageBitmap(file);
    return await toBlob(fill(img, img.width, img.height));
  } catch (err) {
    console.warn(err);
    await sorry("I can't open that one. Try another picture.");
    return null;
  }
}
