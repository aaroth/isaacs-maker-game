// Painting right on a 3D character.
//
// Every body part has its own flat paint picture. To paint, the part is drawn
// into its picture "unrolled", and each pixel asks how far its place on the body
// is from the brush. So strokes stay round and never break where the picture's
// squares meet. Pictures are only made for parts that get painted.

import * as THREE from 'three';
import { paintSize } from './shapes.js?v=12';
import { blankPaint } from './puppet.js?v=12';

export const hexToRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

export const PATTERNS = { stripes: 1, spots: 2, zigzag: 3, checks: 4, camo: 5, rainbow: 6, scales: 7, stars: 8 };

const vertexShader = `
  uniform mat4 place; uniform vec3 shrink;
  varying vec3 spot; varying vec3 facing;
  void main() {
    spot = (place * vec4(position, 1.0)).xyz;
    facing = normalize(normal * shrink);
    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  }`;

const brushShader = `
  uniform vec3 from, to, out_, color; uniform float radius;
  varying vec3 spot; varying vec3 facing;
  void main() {
    vec3 line = to - from;
    float along = clamp(dot(spot - from, line) / max(dot(line, line), 1e-9), 0.0, 1.0);
    float d = distance(spot, from + line * along);
    float soft = max(fwidth(d), radius * 0.04);
    float a = 1.0 - smoothstep(radius - soft, radius + soft * 0.3, d);
    if (dot(normalize(facing), out_) < -0.15) a = 0.0;
    if (a <= 0.0) discard;
    gl_FragColor = vec4(color * a, a);
  }`;

const stampShader = `
  uniform vec3 centre, right, up, out_; uniform float size; uniform sampler2D picture;
  varying vec3 spot; varying vec3 facing;
  void main() {
    vec3 d = spot - centre;
    vec2 p = vec2(dot(d, right), dot(d, up)) / size + 0.5;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || abs(dot(d, out_)) > size * 0.75 || dot(normalize(facing), out_) < 0.05) discard;
    gl_FragColor = texture2D(picture, p);
  }`;

const patternShader = `
  uniform vec3 color; uniform float kind, size;
  varying vec3 spot; varying vec3 facing;
  float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float edge(float v) { float w = max(fwidth(v), 1e-4) * 0.8; return smoothstep(-w, w, v); }
  void main() {
    vec3 p = spot / size;
    float around = atan(spot.x, spot.z) / 6.28318;
    float a = 0.0; vec3 c = color;
    if (kind < 1.5) a = edge(abs(fract(p.y) - 0.5) - 0.25);
    else if (kind < 2.5) {
      vec3 cell = floor(p * 0.8); float best = 9.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 q = cell + vec3(x, y, z);
        vec3 at = q + 0.5 + 0.35 * (vec3(hash(q), hash(q + 7.1), hash(q + 13.7)) * 2.0 - 1.0);
        best = min(best, distance(p * 0.8, at) - 0.16 - 0.18 * hash(q + 3.3));
      }
      a = edge(-best);
    }
    else if (kind < 3.5) { float zig = abs(fract(around * 12.0) - 0.5) * 0.9; a = edge(abs(fract(p.y * 0.8 + zig) - 0.5) - 0.25); }
    else if (kind < 4.5) { float u = abs(fract(around * 6.0) - 0.5) - 0.25, v = abs(fract(p.y * 0.55) - 0.5) - 0.25; float s = edge(u), t = edge(v); a = s * (1.0 - t) + t * (1.0 - s); }
    else if (kind < 5.5) { float n = noise(p * 0.75) * 0.65 + noise(p * 1.7 + 9.0) * 0.35; a = edge(n - 0.53); c = mix(c, c * 0.55, edge(noise(p * 0.9 + 31.0) - 0.62)); }
    else if (kind < 6.5) { a = 1.0; float h = fract(-p.y * 0.17 + 0.05); c = clamp(abs(fract(h + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, 0.0, 1.0); c = mix(vec3(1.0), c, 0.8); }
    else if (kind < 7.5) { vec2 g = vec2(around * 14.0, p.y * 1.5); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5; vec2 f = fract(g) - vec2(0.5, 1.0); f.y *= 0.95; float r = length(f); a = edge(r - 0.82) + edge(0.07 - abs(r - 0.78)); a = min(a, 1.0); }
    else { vec2 g = vec2(around * 8.0, p.y * 0.75); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5; vec2 f = (fract(g) - 0.5) * vec2(1.0, 1.0); float ang = atan(f.x, f.y); float r = length(f); float star = 0.17 + 0.13 * cos(ang * 5.0); a = edge(star * 1.1 - r); }
    gl_FragColor = vec4(c * a, a);
  }`;

export class Painter {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.BufferGeometry());
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const shared = { place: { value: new THREE.Matrix4() }, shrink: { value: new THREE.Vector3(1, 1, 1) } };
    const make = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: { ...shared, ...uniforms }, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, ...extra,
    });
    const v = () => ({ value: new THREE.Vector3() });
    this.shared = shared;
    const brush = { from: v(), to: v(), out_: v(), color: v(), radius: { value: 0.05 } };
    this.brush = make(brushShader, brush);
    this.eraser = make(brushShader, brush, { blendSrc: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor });
    this.stamper = make(stampShader, { centre: v(), right: v(), up: v(), out_: v(), size: { value: 0.2 }, picture: { value: null } });
    this.patterner = make(patternShader, { color: v(), kind: { value: 1 }, size: { value: 0.16 } });
    // Copies a picture as it is.
    this.copier = new THREE.ShaderMaterial({
      uniforms: { picture: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D picture; varying vec2 at; void main() { gl_FragColor = texture2D(picture, at); }',
    });
    this.full = new THREE.PlaneGeometry(1, 1);
  }

  /** Draws into a paint picture without disturbing the screen. */
  draw(target, geometry, material, clear = false) {
    const r = this.renderer, was = r.getRenderTarget(), auto = r.autoClear;
    const color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    r.setRenderTarget(target);
    if (clear) { r.setClearColor(0, 0); r.clear(true, false, false); }
    if (geometry) { this.quad.geometry = geometry; this.quad.material = material; r.render(this.scene, this.camera); }
    r.setRenderTarget(was);
    r.setClearColor(color, alpha);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }

  newTarget(part) {
    const { w, h } = paintSize(part.spec.paint);
    return new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  }

  /** Gives a part a paint picture that can be painted on, keeping what it already shows. */
  ensure(part) {
    if (part.canvas) return part.canvas;
    const old = part.mesh.material.map;
    const t = this.newTarget(part);
    this.draw(t, null, null, true);
    if (old && old !== blankPaint) this.copy(old, t);
    if (old && old !== blankPaint) old.dispose();
    part.canvas = t;
    part.mesh.material.map = t.texture;
    return t;
  }
  copy(texture, target) { this.copier.uniforms.picture.value = texture; this.draw(target, this.full, this.copier); }

  prepare(part) {
    this.ensure(part);
    part.mesh.updateMatrix();
    this.shared.place.value.copy(part.mesh.matrix);
    this.shared.shrink.value.set(1 / part.mesh.scale.x, 1 / part.mesh.scale.y, 1 / part.mesh.scale.z);
  }

  /** One dab of the brush, from one spot to the next. Spots are in the part's joint. */
  dab(part, from, to, out, radius, color) {
    this.prepare(part);
    const m = color ? this.brush : this.eraser, u = m.uniforms;
    u.from.value.copy(from); u.to.value.copy(to); u.out_.value.copy(out); u.radius.value = radius;
    if (color) u.color.value.copy(color);
    this.draw(part.canvas, part.mesh.geometry, m);
  }

  stamp(part, frame, size, texture) {
    this.prepare(part);
    const u = this.stamper.uniforms;
    u.centre.value.copy(frame.p); u.right.value.copy(frame.x); u.up.value.copy(frame.y); u.out_.value.copy(frame.z);
    u.size.value = size; u.picture.value = texture;
    this.draw(part.canvas, part.mesh.geometry, this.stamper);
  }

  pattern(part, name, color, size = 0.16) {
    this.prepare(part);
    const u = this.patterner.uniforms;
    u.color.value.copy(color); u.kind.value = PATTERNS[name]; u.size.value = size;
    this.draw(part.canvas, part.mesh.geometry, this.patterner);
  }

  clear(part) { if (part.canvas) this.draw(part.canvas, null, null, true); else if (part.mesh.material.map !== blankPaint) { this.ensure(part); this.draw(part.canvas, null, null, true); } }

  /** A copy of a part's painting for undo, or null when it has none. */
  snapshot(part) {
    if (!part.canvas && part.mesh.material.map === blankPaint) return null;
    this.ensure(part);
    const t = this.newTarget(part);
    this.copy(part.canvas.texture, t);
    return t;
  }
  restore(part, snap) {
    if (!snap) { this.clear(part); return; }
    this.ensure(part);
    this.copy(snap.texture, part.canvas);
  }

  /** The painting as a PNG, or null when there is nothing on it. */
  async toBlob(part) {
    if (!part.canvas) return null;
    const { width: w, height: h } = part.canvas;
    const px = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(part.canvas, 0, 0, w, h, px);
    const img = new ImageData(w, h), d = img.data;
    let any = false;
    for (let y = 0; y < h; y++) {
      let i = y * w * 4, o = (h - 1 - y) * w * 4;
      for (let x = 0; x < w; x++, i += 4, o += 4) {
        const a = px[i + 3];
        if (!a) continue;
        any = true;
        d[o] = px[i] * 255 / a; d[o + 1] = px[i + 1] * 255 / a; d[o + 2] = px[i + 2] * 255 / a; d[o + 3] = a;
      }
    }
    if (!any) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').putImageData(img, 0, 0);
    return new Promise((done) => c.toBlob(done, 'image/png'));
  }
}

// ---------- stamps ----------

export const STAMPS = ['⭐', '❤️', '⚡', '🔥', '💀', '👑', '🐾', '🌈', '🌸', '🍕', '⚽', '🕷️', '🦖', '🚀', '👻', '💎'];
const stampCache = new Map();
/** A stamp as a picture, drawn with the computer's own emoji. */
export function stampTexture(emoji) {
  if (!stampCache.has(emoji)) {
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    const x = c.getContext('2d');
    x.font = '150px "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(emoji, 96, 104);
    const t = new THREE.CanvasTexture(c);
    t.premultiplyAlpha = true;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    stampCache.set(emoji, t);
  }
  return stampCache.get(emoji);
}
