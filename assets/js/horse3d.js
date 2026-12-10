/* Thoroughbred Chronicle — Horse3D
 * 自作の軽量WebGL1エンジン＋プロシージャル馬モデル（外部ライブラリ不使用）。
 * 座標系は従来のソフトウェア3Dと同一：+x が頭方向、+y が上、+z が左側面。地面は y=0。
 * 見た目は look 遺伝子（10バイト）からのみ導出し、セーブデータには一切触れない。
 */
'use strict';
const H3D = (() => {

/* ================= 数学（最小限の mat4 / vec3） ================= */
const M4 = {
  ident() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); },
  mul(a, b) { // a*b（列優先）
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k];
      o[c*4+r] = s;
    }
    return o;
  },
  persp(fovY, aspect, near, far) {
    const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
    return o;
  },
  lookAt(eye, tgt, up) {
    let zx = eye[0]-tgt[0], zy = eye[1]-tgt[1], zz = eye[2]-tgt[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx/=l; zy/=l; zz/=l;
    let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
    l = Math.hypot(xx, xy, xz) || 1; xx/=l; xy/=l; xz/=l;
    const yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    const o = M4.ident();
    o[0]=xx; o[4]=xy; o[8]=xz; o[1]=yx; o[5]=yy; o[9]=yz; o[2]=zx; o[6]=zy; o[10]=zz;
    o[12] = -(xx*eye[0] + xy*eye[1] + xz*eye[2]);
    o[13] = -(yx*eye[0] + yy*eye[1] + yz*eye[2]);
    o[14] = -(zx*eye[0] + zy*eye[1] + zz*eye[2]);
    return o;
  },
  // 平行移動・Euler回転（Z→Y→Xの順に適用）・拡縮からモデル行列を作る
  compose(px, py, pz, rx, ry, rz, sx, sy, sz) {
    const cx=Math.cos(rx), sxn=Math.sin(rx), cy=Math.cos(ry), syn=Math.sin(ry), cz=Math.cos(rz), szn=Math.sin(rz);
    // R = Rz * Ry * Rx 相当の回転行列（行優先で組み立てて列優先に格納）
    const r00=cy*cz, r01=cz*syn*sxn-cx*szn, r02=cx*cz*syn+sxn*szn;
    const r10=cy*szn, r11=cx*cz+syn*sxn*szn, r12=cx*syn*szn-cz*sxn;
    const r20=-syn,   r21=cy*sxn,          r22=cx*cy;
    const o = new Float32Array(16);
    o[0]=r00*sx; o[1]=r10*sx; o[2]=r20*sx;
    o[4]=r01*sy; o[5]=r11*sy; o[6]=r21*sy;
    o[8]=r02*sz; o[9]=r12*sz; o[10]=r22*sz;
    o[12]=px; o[13]=py; o[14]=pz; o[15]=1;
    return o;
  },
  trans(m, x, y, z) { const t = M4.ident(); t[12]=x; t[13]=y; t[14]=z; return M4.mul(m, t); },
  rotZ(m, a) { const c=Math.cos(a), s=Math.sin(a), r=M4.ident(); r[0]=c; r[1]=s; r[4]=-s; r[5]=c; return M4.mul(m, r); },
  rotY(m, a) { const c=Math.cos(a), s=Math.sin(a), r=M4.ident(); r[0]=c; r[2]=-s; r[8]=s; r[10]=c; return M4.mul(m, r); },
  rotX(m, a) { const c=Math.cos(a), s=Math.sin(a), r=M4.ident(); r[5]=c; r[6]=s; r[9]=-s; r[10]=c; return M4.mul(m, r); },
  scale(m, x, y, z) { const s=M4.ident(); s[0]=x; s[5]=y; s[10]=z; return M4.mul(m, s); },
  // 回転部分のみ（法線変換用・一様でない拡縮は近似として無視する）
  rotPart(m) { const o = new Float32Array(9); for (let c=0;c<3;c++) for (let r=0;r<3;r++) { let v=m[c*4+r]; o[c*3+r]=v; } 
    // 列ベクトルの長さで割って拡縮成分を取り除く
    for (let c=0;c<3;c++){ const l=Math.hypot(o[c*3],o[c*3+1],o[c*3+2])||1; o[c*3]/=l; o[c*3+1]/=l; o[c*3+2]/=l; }
    return o;
  },
  apply(m, x, y, z) {
    return [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]];
  }
};

/* ================= 色ユーティリティ ================= */
function hexRGB(hex) { const n = parseInt(hex.slice(1), 16); return [((n>>16)&255)/255, ((n>>8)&255)/255, (n&255)/255]; }
function shade(hex, f) { const c = hexRGB(hex); return [Math.min(1, c[0]*f), Math.min(1, c[1]*f), Math.min(1, c[2]*f)]; }
function mixRGB(a, b, t) { return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
// 本体スクリプトの coatColor / maneColor と同一の対応（単体でも動くよう複製し、値の正は本体側）
function coatBase(g) { return ['#b57448','#73462f','#393537','#9c9690','#dacfc0'][Math.min(4, Math.floor(g[0]/51))]; }
function maneBase(g) { return g[3] > 185 ? '#a58462' : g[3] > 92 ? '#493831' : '#28262a'; }
// 決定的な疑似乱数（遺伝子＋タグから。個体ごとの表面のムラや瞬き間隔に使う）
function hash01(str) { let h = 2166136261; for (let i=0;i<str.length;i++){ h = Math.imul(h ^ str.charCodeAt(i), 16777619); } h = Math.imul(h ^ (h>>>16), 0x45d9f3b); return ((h ^ (h>>>16)) >>> 0) / 4294967296; }

/* ================= WebGL 可用性 ================= */
let _avail = null;
function available() {
  if (_avail !== null) return _avail;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl', { failIfMajorPerformanceCaveat: false }) || c.getContext('experimental-webgl');
    _avail = !!gl;
    if (gl) { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
  } catch (e) { _avail = false; }
  return _avail;
}

/* ================= シェーダ ================= */
const VSRC = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol; attribute float aGloss;
uniform mat4 uMVP; uniform mat4 uModel; uniform mat3 uNorm;
varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld; varying float vGloss;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz; vNorm = uNorm * aNorm; vCol = aCol; vGloss = aGloss;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;
const FSRC = `
precision mediump float;
uniform vec3 uLightDir; uniform vec3 uCamPos; uniform vec3 uSky; uniform vec3 uGround;
uniform vec3 uFogColor; uniform vec2 uFog; uniform float uFlat;
varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld; varying float vGloss;
void main(){
  vec3 N = normalize(vNorm);
  vec3 base = vCol;
  vec3 col;
  if (uFlat > 0.5) {
    col = base;
  } else {
    float hemi = N.y * 0.5 + 0.5;
    vec3 amb = mix(uGround, uSky, hemi) * 0.62;
    float dif = max(dot(N, uLightDir), 0.0);
    vec3 V = normalize(uCamPos - vWorld);
    vec3 H = normalize(uLightDir + V);
    float spec = pow(max(dot(N, H), 0.0), 26.0 + vGloss * 60.0) * (0.10 + vGloss * 0.55) * step(0.0, dif + 0.2);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16;
    col = base * (amb + dif * vec3(1.0, 0.97, 0.9)) + spec * vec3(1.0, 0.98, 0.94) + rim * uSky;
    col = pow(col, vec3(0.92));
  }
  float fogF = smoothstep(uFog.x, uFog.y, length(uCamPos - vWorld));
  col = mix(col, uFogColor, fogF * (1.0 - uFlat));
  gl_FragColor = vec4(col, 1.0);
}`;
// 影（楕円グラデーション）専用の単純シェーダ
const VSRC_SH = `
attribute vec3 aPos; uniform mat4 uMVP; varying vec2 vUv;
void main(){ vUv = aPos.xz * 0.5 + 0.5; gl_Position = uMVP * vec4(aPos, 1.0); }`;
const FSRC_SH = `
precision mediump float; varying vec2 vUv; uniform float uAlpha;
void main(){
  float d = length(vUv - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.25, d) * uAlpha;
  gl_FragColor = vec4(0.05, 0.09, 0.05, a);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error('shader: ' + log); }
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  return p;
}

/* ================= レンダラ ================= */
class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { alpha: !!opts.alpha, antialias: true, depth: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl unavailable');
    this.gl = gl;
    this.prog = program(gl, VSRC, FSRC);
    this.progSh = program(gl, VSRC_SH, FSRC_SH);
    this.loc = {};
    for (const n of ['uMVP','uModel','uNorm','uLightDir','uCamPos','uSky','uGround','uFogColor','uFog','uFlat']) this.loc[n] = gl.getUniformLocation(this.prog, n);
    this.aPos = gl.getAttribLocation(this.prog, 'aPos');
    this.aNorm = gl.getAttribLocation(this.prog, 'aNorm');
    this.aCol = gl.getAttribLocation(this.prog, 'aCol');
    this.aGloss = gl.getAttribLocation(this.prog, 'aGloss');
    this.locShMVP = gl.getUniformLocation(this.progSh, 'uMVP');
    this.locShAlpha = gl.getUniformLocation(this.progSh, 'uAlpha');
    this.aPosSh = gl.getAttribLocation(this.progSh, 'aPos');
    this.lightDir = norm3([-0.45, 0.78, 0.42]);
    this.sky = [0.62, 0.72, 0.82]; this.ground = [0.36, 0.33, 0.26];
    this.fogColor = [0.78, 0.84, 0.86]; this.fogNear = 90; this.fogFar = 260;
    this.dprCap = opts.dprCap || 2;
    this.shadowTex = null;
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this._shadowGeo = null;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
    return [w, h];
  }
  clear(color) {
    const gl = this.gl;
    if (color) { gl.clearColor(color[0], color[1], color[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  }
  makeMesh(geo) { // geo: {pos,norm,col,gloss,idx}
    const gl = this.gl;
    const mk = (arr, itemSize, type) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); const data = type === gl.ELEMENT_ARRAY_BUFFER ? (arr instanceof Uint16Array ? arr : Uint16Array.from(arr)) : (arr instanceof Float32Array ? arr : Float32Array.from(arr)); gl.bufferData(type, data, gl.STATIC_DRAW); return { b, itemSize }; };
    return {
      pos: mk(geo.pos, 3, gl.ARRAY_BUFFER), norm: mk(geo.norm, 3, gl.ARRAY_BUFFER),
      col: mk(geo.col, 3, gl.ARRAY_BUFFER), gloss: mk(geo.gloss, 1, gl.ARRAY_BUFFER),
      idx: mk(geo.idx, 1, gl.ELEMENT_ARRAY_BUFFER), count: geo.idx.length
    };
  }
  freeMesh(m) {
    if (!m) return; const gl = this.gl;
    for (const k of ['pos','norm','col','gloss','idx']) if (m[k]) gl.deleteBuffer(m[k].b);
  }
  draw(mesh, model, viewProj, camPos, flat = 0) {
    const gl = this.gl;
    gl.useProgram(this.prog);
    const mvp = M4.mul(viewProj, model);
    gl.uniformMatrix4fv(this.loc.uMVP, false, mvp);
    gl.uniformMatrix4fv(this.loc.uModel, false, model);
    gl.uniformMatrix3fv(this.loc.uNorm, false, M4.rotPart(model));
    gl.uniform3fv(this.loc.uLightDir, this.lightDir);
    gl.uniform3fv(this.loc.uCamPos, camPos);
    gl.uniform3fv(this.loc.uSky, this.sky); gl.uniform3fv(this.loc.uGround, this.ground);
    gl.uniform3fv(this.loc.uFogColor, this.fogColor);
    gl.uniform2f(this.loc.uFog, this.fogNear, this.fogFar);
    gl.uniform1f(this.loc.uFlat, flat);
    const bind = (attr, buf) => { if (attr < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf.b); gl.enableVertexAttribArray(attr); gl.vertexAttribPointer(attr, buf.itemSize, gl.FLOAT, false, 0, 0); };
    bind(this.aPos, mesh.pos); bind(this.aNorm, mesh.norm); bind(this.aCol, mesh.col); bind(this.aGloss, mesh.gloss);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx.b);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }
  drawShadow(model, viewProj, alpha = 0.34) {
    const gl = this.gl;
    if (!this._shadowGeo) {
      const g = new Geo();
      g.quad([-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [0, 0, 0], 0); // aPos.xz を UV に流用
      this._shadowGeo = this.makeMesh({ pos: g.pos, norm: g.norm, col: g.col, gloss: g.gloss, idx: g.idx });
    }
    gl.useProgram(this.progSh);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.uniformMatrix4fv(this.locShMVP, false, M4.mul(viewProj, model));
    gl.uniform1f(this.locShAlpha, alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._shadowGeo.pos.b);
    gl.enableVertexAttribArray(this.aPosSh); gl.vertexAttribPointer(this.aPosSh, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._shadowGeo.idx.b);
    gl.drawElements(gl.TRIANGLES, this._shadowGeo.count, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l]; }

/* ================= ジオメトリ生成 ================= */
class Geo {
  constructor() { this.pos = []; this.norm = []; this.col = []; this.gloss = []; this.idx = []; this.n = 0; }
  vert(p, nrm, c, g = 0) { this.pos.push(p[0], p[1], p[2]); this.norm.push(nrm[0], nrm[1], nrm[2]); this.col.push(c[0], c[1], c[2]); this.gloss.push(g); return this.n++; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(p1, p2, p3, p4, c, g = 0) { // 法線は面から計算
    const u = [p2[0]-p1[0], p2[1]-p1[1], p2[2]-p1[2]], v = [p4[0]-p1[0], p4[1]-p1[1], p4[2]-p1[2]];
    let n = norm3([u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]);
    const a = this.vert(p1, n, c, g), b = this.vert(p2, n, c, g), cc = this.vert(p3, n, c, g), d = this.vert(p4, n, c, g);
    this.tri(a, b, cc); this.tri(a, cc, d);
  }
  // ロフト：stations = [{p:[x,y,z], rx, rz}] 断面楕円を繋ぐ。colorFn(ringT, theta, point) -> [r,g,b,gloss?]
  // power: 断面のスーパー楕円指数（2=楕円、大きいほど角が張って量感が出る。胴体用）
  loft(stations, radial, colorFn, capStart = true, capEnd = true, power = 2) {
    const S = stations.length, base = this.n;
    const rings = [];
    for (let i = 0; i < S; i++) {
      const st = stations[i];
      const prev = stations[Math.max(0, i-1)].p, next = stations[Math.min(S-1, i+1)].p;
      let tx = next[0]-prev[0], ty = next[1]-prev[1], tz = next[2]-prev[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx/=tl; ty/=tl; tz/=tl;
      // 接線に直交する2軸
      let ax = Math.abs(ty) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let ux = ax[1]*tz - ax[2]*ty, uy = ax[2]*tx - ax[0]*tz, uz = ax[0]*ty - ax[1]*tx;
      const ul = Math.hypot(ux, uy, uz) || 1; ux/=ul; uy/=ul; uz/=ul;
      const vx = ty*uz - tz*uy, vy = tz*ux - tx*uz, vz = tx*uy - ty*ux;
      const ring = [];
      const pw = power || 2;
      const sa = a => { const s = a < 0 ? -1 : 1; return s * Math.pow(Math.abs(a), 2 / pw); };
      const sn = a => { const s = a < 0 ? -1 : 1; return s * Math.pow(Math.abs(a), pw - 1); };
      for (let j = 0; j < radial; j++) {
        const th = j / radial * Math.PI * 2, co = Math.cos(th), si = Math.sin(th);
        const ca = sa(co), sb = sa(si);
        const ox = ux*ca*st.rx + vx*sb*st.rz, oy = uy*ca*st.rx + vy*sb*st.rz, oz = uz*ca*st.rx + vz*sb*st.rz;
        const p = [st.p[0]+ox, st.p[1]+oy, st.p[2]+oz];
        // 断面の法線：スーパー楕円の勾配（u方向成分 sn(co)/rx、v方向成分 sn(si)/rz の合成）
        const nrm = norm3([ux*sn(co)/st.rx + vx*sn(si)/st.rz, uy*sn(co)/st.rx + vy*sn(si)/st.rz, uz*sn(co)/st.rx + vz*sn(si)/st.rz]);
        const c = colorFn(i/(S-1), th, p);
        ring.push(this.vert(p, nrm, c, c[3] || 0));
      }
      rings.push(ring);
      if (i === 0) this._capN0 = [-tx, -ty, -tz];
      if (i === S-1) this._capN1 = [tx, ty, tz];
    }
    for (let i = 0; i < S-1; i++) for (let j = 0; j < radial; j++) {
      const a = rings[i][j], b = rings[i][(j+1)%radial], c = rings[i+1][(j+1)%radial], d = rings[i+1][j];
      this.tri(a, b, c); this.tri(a, c, d);
    }
    const cap = (ring, center, flip) => {
      const nrm = flip ? (this._capN0 || [0,-1,0]) : (this._capN1 || [0,1,0]);
      const ci = this.vert(center, nrm, colorFn(flip ? 1 : 0, 0, center));
      for (let j = 0; j < radial; j++) { const a = ring[j], b = ring[(j+1)%radial]; if (flip) this.tri(ci, b, a); else this.tri(ci, a, b); }
    };
    if (capStart) cap(rings[0], stations[0].p, true);
    if (capEnd) cap(rings[S-1], stations[S-1].p, false);
    return this;
  }
  sphere(cx, cy, cz, rx, ry, rz, color, gloss = 0, w = 10, h = 8) {
    const base = this.n, grid = [];
    for (let i = 0; i <= h; i++) {
      const lat = i/h * Math.PI - Math.PI/2, row = [];
      for (let j = 0; j <= w; j++) {
        const az = j/w * Math.PI * 2;
        const p = [cx + Math.cos(lat)*Math.cos(az)*rx, cy + Math.sin(lat)*ry, cz + Math.cos(lat)*Math.sin(az)*rz];
        row.push(this.vert(p, norm3([(p[0]-cx)/(rx*rx), (p[1]-cy)/(ry*ry), (p[2]-cz)/(rz*rz)]), color, gloss));
      }
      grid.push(row);
    }
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) {
      const a = grid[i][j], b = grid[i][j+1], c = grid[i+1][j+1], d = grid[i+1][j];
      this.tri(a, d, c); this.tri(a, c, b);
    }
    return this;
  }
  box(cx, cy, cz, sx, sy, sz, color, gloss = 0) {
    const x0=cx-sx/2, x1=cx+sx/2, y0=cy-sy/2, y1=cy+sy/2, z0=cz-sz/2, z1=cz+sz/2;
    this.quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],color,gloss);
    this.quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],color,gloss);
    this.quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],color,gloss);
    this.quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],color,gloss);
    this.quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],color,gloss);
    this.quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],color,gloss);
    return this;
  }
  merge(other, matrix) { // 行列を適用して取り込む（ベイク用）
    const base = this.n, rp = M4.rotPart(matrix);
    for (let i = 0; i < other.n; i++) {
      const p = M4.apply(matrix, other.pos[i*3], other.pos[i*3+1], other.pos[i*3+2]);
      const nx = other.norm[i*3], ny = other.norm[i*3+1], nz = other.norm[i*3+2];
      const nrm = norm3([rp[0]*nx+rp[3]*ny+rp[6]*nz, rp[1]*nx+rp[4]*ny+rp[7]*nz, rp[2]*nx+rp[5]*ny+rp[8]*nz]);
      this.vert(p, nrm, [other.col[i*3], other.col[i*3+1], other.col[i*3+2]], other.gloss[i]);
    }
    for (let i = 0; i < other.idx.length; i++) this.idx.push(other.idx[i] + base);
    return this;
  }
  build() {
    return {
      pos: new Float32Array(this.pos), norm: new Float32Array(this.norm),
      col: new Float32Array(this.col), gloss: new Float32Array(this.gloss),
      idx: new Uint16Array(this.idx), verts: this.n
    };
  }
}

/* ================= 馬モデル =================
 * 遺伝子（本編 horseLook と同じ10バイト）：
 * [0]毛色 [1]星・流星 [2]四肢白斑(2bit×4) [3]たてがみ色 [4]馬格 [5]体長 [6]肢長 [7]頸の傾き [8]たてがみ量 [9]尾量
 */
function geneKey(g, foal) { return g.join('-') + (foal ? '|F' : ''); }

// 毛並みの色：上面は明るく、腹は淡く（既存 belly タイントと同方針）、微細なムラを付ける
function coatShadeFn(g, baseHex, opts = {}) {
  const base = hexRGB(baseHex);
  const pale = mixRGB(base, [0.92, 0.88, 0.80], 0.35);
  const dark = mixRGB(base, [0.16, 0.12, 0.10], 0.25);
  const seed = hash01(g.join('-') + (opts.tag || ''));
  return (t, th, p) => {
    const top = Math.sin(th); // 横向き断面では sin が上方向成分
    let c = mixRGB(base, top > 0 ? mixRGB(base, [1, 0.99, 0.96], 0.10) : pale, Math.abs(top) * (top > 0 ? 0.55 : 0.42));
    if (opts.legGrad) c = mixRGB(c, dark, t * 0.30);
    if (opts.ao && p && p[1] < 1.18) c = mixRGB(c, dark, Math.min(0.30, (1.18 - p[1]) * 0.40)); // 腹下の陰り（量感付け）
    const mottle = 1 + 0.028 * Math.sin(t * 21 + seed * 9.0) + 0.02 * Math.sin(th * 3 + seed * 5.0);
    return [Math.min(1, c[0]*mottle), Math.min(1, c[1]*mottle), Math.min(1, c[2]*mottle), opts.gloss != null ? opts.gloss : 0.50];
  };
}
function flatFn(hex, gloss = 0.2) { const c = hexRGB(hex); return () => [c[0], c[1], c[2], gloss]; }
function stations(rows) { return rows.map(([x, y, w, h]) => ({ p: [x, y, 0], rx: w, rz: h })); }

const rigCache = new Map();
function buildRig(g, foal = false) {
  const key = geneKey(g, foal);
  if (rigCache.has(key)) return rigCache.get(key);
  const coat = coatBase(g), hair = maneBase(g);
  const coatC = hexRGB(coat), hairC = hexRGB(hair);
  const L = 0.93 + g[5] / 1100;                 // 体長
  const mass = 0.86 + g[4] / 840;               // 馬格（横幅）
  const legScale = 0.93 + g[6] / 1500;          // 肢長
  const fs = foal ? 0.94 : 1;                   // 仔馬：胴を細く
  const sx = x => x * L * (foal ? 0.985 : 1);
  const rig = { key, genes: g.slice(), foal, L };

  /* ---- 胴体（ラウンド46作り直し：背線＝き甲→僅かな窪み→丸い腰、断面はスーパー楕円で量感） ---- */
  const torsoRows = [
    [-1.16,1.40,.07,.10],[-1.10,1.42,.17,.21],[-1.00,1.45,.27,.315],[-.88,1.47,.325,.385],
    [-.70,1.465,.365,.415],[-.48,1.45,.345,.385],[-.24,1.43,.34,.38],[.00,1.425,.365,.40],
    [.22,1.44,.37,.435],[.38,1.47,.335,.415],[.52,1.52,.28,.38],[.62,1.58,.21,.30],[.66,1.50,.14,.22]
  ].map(([x, y, w, h]) => [sx(x), y, w * (x < .57 ? mass : 1) * fs, h * (foal ? 0.96 : 1)]);
  const bodyGeo = new Geo();
  bodyGeo.loft(stations(torsoRows), 18, coatShadeFn(g, coat, { tag: 'body', ao: true }), true, true, 2.6);
  // 首の付け根と胸の継ぎ目を消すブレンド量感（平たく・深く埋める。球として飛び出さない寸法）
  bodyGeo.sphere(sx(0.47), 1.45, 0, 0.24, 0.26, 0.22, coatC, 0.5, 12, 10);
  rig.body = bodyGeo;

  /* ---- 頸＋頭（ピボットで回るグループ） ---- */
  const neckPivot = [sx(0.52), 1.56, 0];
  rig.neckPivot = neckPivot;
  const headK = foal ? 1.14 : 1;
  const hp = (x, y) => { // ピボット中心の仔馬頭部拡縮
    const px = neckPivot[0], py = neckPivot[1];
    return [px + (sx(x) - px) * headK, py + (y - py) * headK];
  };
  /* ラウンド46作り直し：中心線をアーチさせ（付け根は胸に深く、クレストが張り、喉が締まる）、
   * 頭部は頬・眼の稜線・鼻梁・口元まで断面プロファイルで造形する。本家寄せ：頭は大きめ、首は太く短め。 */
  const neckRowsRaw = [
    [.30,1.40,.20,.315],[.42,1.52,.185,.30],[.51,1.63,.168,.29],[.61,1.78,.152,.262],
    [.70,1.91,.14,.235],[.79,2.02,.13,.212],[.88,2.12,.122,.192],[.96,2.20,.115,.175],
    [1.03,2.26,.118,.172],[1.10,2.29,.128,.176],[1.20,2.305,.118,.160],[1.32,2.285,.10,.134],
    [1.44,2.245,.086,.114],[1.54,2.185,.08,.104],[1.62,2.14,.076,.094],[1.68,2.10,.060,.074]
  ];
  const neckRows = neckRowsRaw.map(([x, y, w, h]) => { const [X, Y] = hp(x, y); return [X, Y, w * headK * (foal ? 0.97 : 1), h * headK]; });
  const neckGeo = new Geo();
  const coatFnNeck = coatShadeFn(g, coat, { tag: 'neck' });
  neckGeo.loft(stations(neckRows), 16, (t, th, p) => {
    // 口元はやや灰けて暗く
    if (t > 0.88) { const c = coatFnNeck(t, th, p); const m = mixRGB([c[0], c[1], c[2]], [0.36, 0.30, 0.26], (t - 0.88) * 2.6); return [m[0], m[1], m[2], 0.55]; }
    return coatFnNeck(t, th, p);
  }, false, true); // 付け根キャップは胴体内に隠れる前提で描かない（正面で円盤が見える事故防止）
  // 頬・顎の量感（球を頬位置に埋めて輪郭を作る）
  { const [jx, jy] = hp(1.05, 2.21); neckGeo.sphere(jx, jy, 0, 0.090 * headK, 0.082 * headK, 0.108 * headK, coatC, 0.5, 10, 8); }
  // 鼻孔（口元の両側に窪みとして読める暗部）
  for (const s of [-1, 1]) {
    const [nx, ny] = hp(1.615, 2.155);
    neckGeo.loft([{ p: [nx - 0.020, ny + 0.006, s * 0.062], rx: 0.006, rz: 0.010 }, { p: [nx + 0.014, ny - 0.004, s * 0.070], rx: 0.011, rz: 0.017 }, { p: [nx + 0.030, ny - 0.002, s * 0.058], rx: 0.005, rz: 0.008 }], 6, flatFn('#2c2320', 0.6));
  }
  // クレスト（首の背側稜線）：中心線＋背側オフセットで稜線点列を作る
  const crestPts = neckRows.slice(0, 9).map((r, i, arr) => {
    const prev = arr[Math.max(0, i - 1)], next = arr[Math.min(arr.length - 1, i + 1)];
    let tx = next[0] - prev[0], ty = next[1] - prev[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    let vx = -ty, vy = tx; if (vy < 0) { vx = -vx; vy = -vy; }
    return [r[0] + vx * r[3] * 0.94, r[1] + vy * r[3] * 0.94];
  });
  const hairFn = (t, th, p) => { const c = mixRGB(hairC, [0.10, 0.08, 0.07], 0.30 + t * 0.20); return [c[0], c[1], c[2], 0.30]; };
  // クレストの下地（細い稜線ストリップ：首とたてがみの継ぎ目を消す）
  neckGeo.loft(crestPts.slice(1, 8).map(([x, y]) => ({ p: [x, y, 0.006], rx: 0.020, rz: 0.036 })), 6, hairFn);
  // たてがみ：稜線に沿う房（右側に垂れる、量感を持たせる）
  const maneLen = (0.22 + g[8] / 1400) * (foal ? 0.8 : 1);
  for (let i = 0; i < 7; i++) {
    const f = i / 6, fi = f * (crestPts.length - 3) + 1, i0 = Math.floor(fi), fr = fi - i0;
    const a = crestPts[i0], b = crestPts[Math.min(crestPts.length - 1, i0 + 1)];
    const cx = a[0] + (b[0] - a[0]) * fr, cy = a[1] + (b[1] - a[1]) * fr;
    const len = maneLen * (0.88 + 0.28 * hash01(key + 'mane' + i)) * (0.82 + 0.30 * Math.sin(f * Math.PI));
    neckGeo.loft([
      { p: [cx, cy, 0.012], rx: 0.042, rz: 0.075 },
      { p: [cx - 0.022, cy - len * 0.55, 0.060], rx: 0.034, rz: 0.062 },
      { p: [cx - 0.048, cy - len, 0.066], rx: 0.006, rz: 0.012 }
    ], 7, hairFn);
  }
  // 前髪
  { const [fx, fy] = crestPts[crestPts.length - 1];
    neckGeo.loft([{ p: [fx, fy, 0], rx: 0.052, rz: 0.030 }, { p: [fx + 0.045, fy - maneLen * 0.55, 0.016], rx: 0.030, rz: 0.009 }], 6, hairFn); }
  // 星・流星（顔の前面に沿う薄いパッチ）
  if (g[1] >= 64) {
    const blaze = g[1] >= 160;
    const p0 = hp(1.14, 2.41), p1 = hp(1.34, 2.325), p2 = hp(blaze ? 1.58 : 1.38, blaze ? 2.19 : 2.30);
    const white = [0.945, 0.918, 0.855];
    neckGeo.loft([
      { p: [p0[0], p0[1], 0], rx: blaze ? 0.016 : 0.030, rz: 0.006 },
      { p: [p1[0], p1[1], 0], rx: blaze ? 0.034 : 0.020, rz: 0.006 },
      { p: [p2[0], p2[1], 0], rx: blaze ? 0.026 : 0.004, rz: 0.005 }
    ], 6, () => [white[0], white[1], white[2], 0.30]);
  }
  rig.neckHead = neckGeo;

  /* ---- 耳（独立パーツ：瞬きならぬ耳の動き用） ---- */
  rig.earBase = [hp(1.06, 2.385), hp(1.06, 2.385)]; // [左, 右] の付け根（x,y は hp 済み、z は符号で付ける）
  const earGeo = new Geo();
  earGeo.loft([{ p: [0, 0, 0], rx: 0.058, rz: 0.052 }, { p: [0.006, 0.115, 0.010], rx: 0.043, rz: 0.040 }, { p: [0.032, 0.225, 0.024], rx: 0.005, rz: 0.007 }], 8, coatShadeFn(g, coat, { tag: 'ear' }));
  earGeo.loft([{ p: [0.022, 0.02, 0], rx: 0.027, rz: 0.034 }, { p: [0.028, 0.105, 0.008], rx: 0.017, rz: 0.023 }, { p: [0.040, 0.19, 0.02], rx: 0.003, rz: 0.005 }], 6, flatFn('#7a5a4c', 0.25));
  rig.ear = earGeo;
  /* ---- 目（瞬き用に独立・原点中心） ---- */
  const eyeGeo = new Geo();
  eyeGeo.sphere(0, 0, 0, 0.034, 0.037, 0.023, [0.075, 0.055, 0.045], 1.0, 10, 8);
  eyeGeo.sphere(0.010, 0.013, 0.017, 0.0075, 0.0075, 0.0075, [0.96, 0.98, 1.0], 1.0, 6, 5); // 瞳のハイライト（+z側のみ表面に出る）
  rig.eye = eyeGeo;
  rig.eyePos = [hp(1.215, 2.325), hp(1.215, 2.325)];
  rig.eyeZ = 0.128 * headK;

  /* ---- 脚（4本×3節。ラウンド46作り直し：上腕/腿の量感→膝・飛節→細い管→球節→傾いた繋→広い蹄、のメリハリ） ---- */
  rig.legs = [];
  for (let n = 0; n < 4; n++) {
    const rear = n < 2, side = n % 2 ? 1 : -1;
    const ax = sx(rear ? -0.80 : 0.46), ay = rear ? 1.34 : 1.30, az = side * (rear ? 0.225 : 0.215);
    let L1 = (rear ? 0.64 : 0.60) * legScale, L2 = 0.50 * legScale, L3 = 0.20;
    const total = L1 + L2 + L3, k = ay / total; L1 *= k; L2 *= k; L3 *= k; // 接地を保証する正規化（3節とも）
    const thick = foal ? 0.82 : 1;
    const sock = (g[2] >> (2 * n)) & 3;
    const legFn = tag => coatShadeFn(g, coat, { tag, legGrad: true });
    const upper = new Geo();
    if (rear) upper.loft([
      { p: [0, 0, 0], rx: 0.150 * thick, rz: 0.210 * thick },
      { p: [-0.060, -L1 * 0.35, 0], rx: 0.120 * thick, rz: 0.165 * thick },
      { p: [-0.130, -L1 * 0.70, 0], rx: 0.082 * thick, rz: 0.108 * thick },
      { p: [-0.170, -L1, 0], rx: 0.058 * thick, rz: 0.070 * thick }
    ], 12, legFn('leg' + n));
    else upper.loft([
      { p: [0, 0, 0], rx: 0.105 * thick, rz: 0.150 * thick },
      { p: [0.010, -L1 * 0.45, 0], rx: 0.088 * thick, rz: 0.118 * thick },
      { p: [0.020, -L1 * 0.80, 0], rx: 0.068 * thick, rz: 0.088 * thick },
      { p: [0.030, -L1, 0], rx: 0.058 * thick, rz: 0.072 * thick }
    ], 12, legFn('leg' + n));
    const knee = rear ? [-0.170, -L1, 0] : [0.030, -L1, 0];
    const cannon = new Geo();
    const sockFn = (t, th, p) => {
      if (sock && t > 1 - sock * 0.30) return [0.937, 0.906, 0.835, 0.30];
      return legFn('can' + n)(t, th, p);
    };
    if (rear) cannon.loft([
      { p: [0, 0, 0], rx: 0.050 * thick, rz: 0.060 * thick },
      { p: [0.030, -L2 * 0.50, 0], rx: 0.045 * thick, rz: 0.052 * thick },
      { p: [0.055, -L2, 0], rx: 0.046 * thick, rz: 0.055 * thick }
    ], 10, sockFn);
    else cannon.loft([
      { p: [0, 0, 0], rx: 0.052 * thick, rz: 0.062 * thick },
      { p: [0.002, -L2 * 0.50, 0], rx: 0.046 * thick, rz: 0.054 * thick },
      { p: [0.006, -L2, 0], rx: 0.046 * thick, rz: 0.056 * thick }
    ], 10, sockFn);
    const ankle = rear ? [0.055, -L2, 0] : [0.006, -L2, 0];
    const hoofG = new Geo();
    const pasFn = (t, th, p) => sock ? [0.937, 0.906, 0.835, 0.30] : coatShadeFn(g, coat, { tag: 'pas' + n })(t, th, p);
    hoofG.loft([
      { p: [0, 0, 0], rx: 0.044 * thick, rz: 0.052 * thick },
      { p: [0.016, -L3 * 0.42, 0], rx: 0.046 * thick, rz: 0.054 * thick }
    ], 10, pasFn);
    hoofG.loft([
      { p: [0.016, -L3 * 0.42, 0], rx: 0.058 * thick, rz: 0.062 * thick },
      { p: [0.024, -L3 * 0.78, 0], rx: 0.062 * thick, rz: 0.060 * thick },
      { p: [0.026, -L3, 0], rx: 0.058 * thick, rz: 0.052 * thick }
    ], 10, flatFn('#453c34', 0.55));
    rig.legs.push({ rear, side, attach: [ax, ay, az], L1, L2, L3, upper, cannon, hoof: hoofG, knee, ankle });
  }

  /* ---- 尾（3節。ラウンド46作り直し：付け根細→中ほど太→先細りの滑らかな房。旧版は下ほど太くなる団子状だった） ---- */
  rig.tailBase = [sx(-1.13), 1.66, 0];
  const th = (0.78 + g[9] / 320) * (foal ? 0.82 : 1), tl = 0.86 + g[9] / 800;
  rig.tailSegs = [];
  const segLens = [0.40, 0.38, 0.36], segEnds = [-0.10, -0.13, -0.10], segR = [[0.100, 0.128], [0.128, 0.104], [0.104, 0.034]];
  for (let s = 0; s < 3; s++) {
    const tg = new Geo(), sl = segLens[s] * tl, ex = segEnds[s];
    const r0 = segR[s][0] * th, r1 = segR[s][1] * th;
    tg.loft([{ p: [0, 0, 0], rx: r0, rz: r0 * 1.12 }, { p: [ex * 0.5, -sl * 0.52, 0], rx: (r0 + r1) / 2, rz: (r0 + r1) / 2 * 1.15 }, { p: [ex, -sl, 0], rx: r1, rz: r1 * 1.1 }], 10, (t, th2, p) => { const c = mixRGB(hairC, [0, 0, 0], t * 0.18 + s * 0.05); return [c[0], c[1], c[2], 0.30]; });
    rig.tailSegs.push({ geo: tg, len: sl, end: [ex, -sl, 0] });
  }
  rig.neckGenePitch = (g[7] - 128) / 65 * Math.PI / 180 * 2.2;
  if (rigCache.size >= 28) rigCache.delete(rigCache.keys().next().value);
  rigCache.set(key, rig);
  return rig;
}

/* ポーズ計算：関節モデルの各パーツ行列を返す
 * pose = { neckPitch, neckYaw, earL, earR, blink, breath, legs: [{swing, bend, lift} x4], tail: [a1, a2, a3], tailSide }
 */
function rigMatrices(rig, pose) {
  const I = M4.ident();
  const out = [];
  const breathS = 1 + (pose.breath || 0);
  const bodyM = M4.mul(I, M4.compose(0, 1.36, 0, 0, 0, pose.bodyRoll || 0, 1, breathS, 1 + (pose.breath || 0) * 1.6));
  // 胴体は (0,1.36,0) を中心に呼吸拡縮するため、ジオメトリ座標を戻す
  const bodyFull = M4.mul(bodyM, M4.trans(I, 0, -1.36, 0));
  out.push({ geo: rig.body, m: bodyFull });
  // 頸頭グループ
  const [px, py] = [rig.neckPivot[0], rig.neckPivot[1]];
  let neckM = M4.trans(I, px, py, 0);
  neckM = M4.mul(neckM, M4.compose(0, 0, 0, 0, pose.neckYaw || 0, (pose.neckPitch || 0) + rig.neckGenePitch, 1, 1, 1));
  neckM = M4.mul(neckM, M4.trans(I, -px, -py, 0));
  neckM = M4.mul(bodyFull, neckM);
  out.push({ geo: rig.neckHead, m: neckM });
  // 耳
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? -1 : 1, tw = s === 0 ? (pose.earL || 0) : (pose.earR || 0);
    const [ex, ey] = rig.earBase[s];
    let em = M4.trans(I, ex, ey, side * 0.082);
    em = M4.mul(em, M4.compose(0, 0, 0, side * (0.38 + tw * 0.4), 0, -0.10 + tw * 0.3, 1, 1, 1));
    out.push({ geo: rig.ear, m: M4.mul(neckM, em) });
  }
  // 目（瞬きで縦に潰す）
  const blink = pose.blink != null ? pose.blink : 1;
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? -1 : 1;
    const [ex, ey] = rig.eyePos[s];
    const em = M4.mul(M4.trans(I, ex, ey, side * rig.eyeZ), M4.compose(0, 0, 0, 0, 0, 0, 1, Math.max(0.08, blink), 1));
    out.push({ geo: rig.eye, m: M4.mul(neckM, em) });
  }
  // 脚
  for (let n = 0; n < 4; n++) {
    const leg = rig.legs[n], lp = (pose.legs && pose.legs[n]) || { swing: 0, bend: 0, lift: 0 };
    const hipM = M4.mul(bodyFull, M4.trans(I, leg.attach[0], leg.attach[1], leg.attach[2]));
    const upM = M4.mul(hipM, M4.compose(0, 0, 0, 0, 0, lp.swing, 1, 1, 1));
    out.push({ geo: leg.upper, m: upM });
    const kneeLocal = leg.knee || (leg.rear ? [-0.155, -leg.L1, 0] : [0.030, -leg.L1, 0]);
    let canM = M4.mul(upM, M4.trans(I, kneeLocal[0], kneeLocal[1], 0));
    canM = M4.mul(canM, M4.compose(0, 0, 0, 0, 0, lp.bend, 1, 1, 1));
    out.push({ geo: leg.cannon, m: canM });
    let hoofM = M4.mul(canM, M4.trans(I, leg.ankle ? leg.ankle[0] : 0.008, leg.ankle ? leg.ankle[1] : -leg.L2, 0));
    hoofM = M4.mul(hoofM, M4.compose(0, 0, 0, 0, 0, (lp.lift || 0), 1, 1, 1));
    out.push({ geo: leg.hoof, m: hoofM });
  }
  // 尾
  let tailM = M4.mul(bodyFull, M4.trans(I, rig.tailBase[0], rig.tailBase[1], rig.tailBase[2]));
  const tailAngles = pose.tail || [0, 0, 0];
  for (let s = 0; s < 3; s++) {
    tailM = M4.mul(tailM, M4.compose(0, 0, 0, (pose.tailSide || 0) * (s + 1) * 0.4, 0, tailAngles[s], 1, 1, 1));
    out.push({ geo: rig.tailSegs[s].geo, m: tailM });
    tailM = M4.mul(tailM, M4.trans(I, rig.tailSegs[s].end ? rig.tailSegs[s].end[0] : -0.075, rig.tailSegs[s].end ? rig.tailSegs[s].end[1] : -rig.tailSegs[s].len, 0));
  }
  return out;
}

/* ================= ポーズ生成 ================= */
function standingPose(rig) {
  return {
    neckPitch: 0, neckYaw: 0, earL: 0, earR: 0, blink: 1, breath: 0, bodyRoll: 0,
    legs: rig.legs.map((leg, n) => ({ swing: leg.rear ? (n % 2 ? 0.015 : -0.01) : (n % 2 ? -0.012 : 0.018), bend: leg.rear ? -0.02 : 0.015, lift: 0 })),
    tail: [0.06, 0.04, 0.02], tailSide: 0
  };
}
// アイドル：呼吸・頭の漂い・耳の痙り・瞬き・尾の揺れを時間と個体シードで作る
function idlePose(rig, t, seedKey) {
  const p = standingPose(rig);
  const sd = hash01(seedKey || rig.key);
  p.breath = 0.010 * Math.sin(t * 1.55 + sd * 6.0);
  p.neckPitch = 0.045 * Math.sin(t * 0.43 + sd * 4.0) + 0.02 * Math.sin(t * 0.91 + 1.7);
  p.neckYaw = 0.07 * Math.sin(t * 0.31 + sd * 8.0);
  p.bodyRoll = 0.006 * Math.sin(t * 0.23 + sd * 3.0);
  // 耳：数秒に一度どちらかがピクッと動く（決定的スケジュール）
  const cyc = t * 0.55 + sd * 10;
  const ph = cyc % 1, which = Math.floor(cyc) % 2;
  const tw = ph < 0.09 ? Math.sin(ph / 0.09 * Math.PI) : 0;
  if (which === 0) p.earL = tw; else p.earR = tw;
  // 瞬き：約3.4秒周期で0.13秒閉じる
  const bp = (t * 0.29 + sd * 7.0) % 1;
  p.blink = bp < 0.038 ? Math.max(0.08, Math.abs(bp / 0.038 - 0.5) * 2) : 1;
  p.tail = [0.06 + 0.05 * Math.sin(t * 1.15 + sd * 5.0), 0.04 + 0.05 * Math.sin(t * 1.15 - 0.7 + sd * 5.0), 0.02 + 0.04 * Math.sin(t * 1.15 - 1.4 + sd * 5.0)];
  p.tailSide = 0.16 * Math.sin(t * 0.83 + sd * 2.0);
  return p;
}
function walkPose(rig, phase) {
  const p = standingPose(rig);
  // 4ビート歩行：脚位相は 左後→左前→右後→右前
  const offs = [0, Math.PI, Math.PI * 1.5, Math.PI * 0.5];
  p.legs = rig.legs.map((leg, n) => {
    const s = Math.sin(phase + offs[n]);
    return { swing: s * 0.30, bend: (leg.rear ? -1 : 1) * Math.max(0, -Math.cos(phase + offs[n])) * 0.38, lift: Math.max(0, Math.cos(phase + offs[n])) * 0.10 };
  });
  p.neckPitch = 0.10 + 0.03 * Math.sin(phase * 2);
  p.tail = [0.10, 0.08, 0.05]; p.tailSide = 0.10 * Math.sin(phase);
  return p;
}
// 駈歩（ロータリーギャロップ）：位相はラジアン
function gallopPose(rig, phase) {
  const p = standingPose(rig);
  const front = n => n >= 2;
  p.legs = rig.legs.map((leg, n) => {
    const off = front(n) ? (n === 3 ? 0.38 : 0) : (n === 1 ? Math.PI + 0.34 : Math.PI);
    const s = Math.sin(phase + off);
    const bendAmt = Math.max(0, Math.sin(phase + off - 0.9));
    return {
      swing: s * (front(n) ? 0.88 : 0.82),
      bend: (leg.rear ? -1 : 1) * bendAmt * (front(n) ? 1.05 : 0.85),
      lift: bendAmt * 0.35
    };
  });
  return p;
}
function gallopBody(phase) { // 体全体の上下・ピッチ（呼び出し側でモデル行列に合成）
  return { bob: 0.055 * Math.sin(phase - 0.7), pitch: 0.055 * Math.sin(phase - 1.35) };
}

/* ================= ベイク済みジオメトリ（レース用） ================= */
const bakedCache = new Map();
function bakedHorse(g, foal, phaseStep, steps = 10) {
  const key = geneKey(g, foal) + '|B' + steps + '|' + phaseStep;
  if (bakedCache.has(key)) return bakedCache.get(key);
  const rig = buildRig(g, foal);
  const pose = gallopPose(rig, phaseStep / steps * Math.PI * 2);
  pose.neckPitch = -0.16 + 0.05 * Math.sin(phaseStep / steps * Math.PI * 2 - 0.8);
  pose.tail = [0.55, 0.38, 0.22]; pose.tailSide = 0;
  const merged = new Geo();
  for (const item of rigMatrices(rig, pose)) merged.merge(item.geo, item.m);
  const built = merged.build();
  if (bakedCache.size >= 260) bakedCache.delete(bakedCache.keys().next().value);
  bakedCache.set(key, built);
  return built;
}
/* 騎手（ジョッキー）：ローーポリの統合ジオメトリ。silk=勝負服色 */
const jockeyCache = new Map();
function jockeyGeo(silkHex) {
  if (jockeyCache.has(silkHex)) return jockeyCache.get(silkHex);
  const silk = hexRGB(silkHex || '#6f9c91'), white = [0.93, 0.91, 0.86], skin = [0.85, 0.62, 0.47], dark = [0.16, 0.13, 0.11];
  const g = new Geo();
  const col = (c, gl = 0.25) => () => [c[0], c[1], c[2], gl];
  // 胴体（前傾の騎乗姿勢）：骨盤→肩へ前傾するロフト
  g.loft([{ p: [-0.06, 1.62, 0], rx: 0.115, rz: 0.13 }, { p: [0.10, 1.80, 0], rx: 0.105, rz: 0.125 }, { p: [0.26, 1.94, 0], rx: 0.095, rz: 0.11 }], 8, col(silk, 0.3));
  // 頭＋帽子
  g.sphere(0.36, 2.06, 0, 0.088, 0.095, 0.082, skin, 0.35, 8, 7);
  g.loft([{ p: [0.345, 2.115, 0], rx: 0.098, rz: 0.045 }, { p: [0.365, 2.155, 0], rx: 0.07, rz: 0.03 }], 8, col(silk, 0.4));
  g.loft([{ p: [0.40, 2.10, 0], rx: 0.075, rz: 0.012 }, { p: [0.47, 2.095, 0], rx: 0.05, rz: 0.008 }], 6, col(silk, 0.4)); // つば
  for (const s of [-1, 1]) {
    // 腕：肩→手綱へ
    g.loft([{ p: [0.24, 1.92, s * 0.10], rx: 0.038, rz: 0.038 }, { p: [0.38, 1.86, s * 0.085], rx: 0.030, rz: 0.030 }, { p: [0.55, 1.90, s * 0.05], rx: 0.024, rz: 0.024 }], 6, col(silk, 0.3));
    // 脚：鐙にかけた脚（太腿→脹脛）
    g.loft([{ p: [-0.05, 1.60, s * 0.17], rx: 0.052, rz: 0.058 }, { p: [0.10, 1.38, s * 0.20], rx: 0.042, rz: 0.046 }], 6, col(white, 0.2));
    g.loft([{ p: [0.10, 1.38, s * 0.20], rx: 0.034, rz: 0.036 }, { p: [0.05, 1.16, s * 0.185], rx: 0.026, rz: 0.028 }], 6, col(dark, 0.4));
  }
  const built = g.build();
  jockeyCache.set(silkHex, built);
  return built;
}

/* ================= Stage（単体〜少数頭の鑑賞用シーン） ================= */
class Stage {
  constructor(canvas, opts = {}) {
    this.renderer = new Renderer(canvas, { alpha: true, dprCap: opts.dprCap || 2 });
    this.canvas = canvas;
    this.meshes = new Map(); // Geo -> mesh（このレンダラ専用）
    this.horses = [];        // {rig, x, z, yaw, scale, mode:'idle'|'walk'|'gallop'|'still', speed, seed}
    this.yaw = opts.yaw != null ? opts.yaw : -0.52;
    this.pitch = opts.pitch != null ? opts.pitch : 0.10;
    this.dist = opts.dist || 4.6;
    this.target = opts.target || [0.1, 1.25, 0];
    this.autoYaw = opts.autoYaw !== false;
    this.running = false; this.raf = 0; this.t0 = performance.now();
    this.groundY = 0;
    this.onTap = opts.onTap || null;
    this._drag = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', e => { this._drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (!this._drag) return;
      const dx = e.clientX - this._drag.x, dy = e.clientY - this._drag.y;
      this._drag.moved += Math.abs(dx) + Math.abs(dy);
      this.yaw -= dx * 0.008; this.pitch = Math.max(-0.15, Math.min(0.65, this.pitch + dy * 0.005));
      this._drag.x = e.clientX; this._drag.y = e.clientY; this._lastDrag = performance.now();
    });
    const up = e => { if (this._drag && this._drag.moved < 6 && this.onTap) this.onTap(e); this._drag = null; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', () => { this._drag = null; });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stop(); if (this.onError) this.onError(new Error('webgl context lost')); });
    this.onError = null; this.onFirstFrame = null; this._framed = false;
  }
  mesh(geo) {
    let m = this.meshes.get(geo);
    if (!m) { m = this.renderer.makeMesh(geo.build ? geo.build() : geo); this.meshes.set(geo, m); }
    return m;
  }
  addHorse(rig, opts = {}) {
    const h = { rig, x: opts.x || 0, z: opts.z || 0, yaw: opts.yaw || 0, scale: opts.scale || 1, mode: opts.mode || 'idle', speed: opts.speed || 1, seed: opts.seed || rig.key, phase0: opts.phase0 || 0 };
    this.horses.push(h); return h;
  }
  camera() {
    const t = this.target;
    const eye = [t[0] + Math.cos(this.pitch) * Math.sin(this.yaw) * this.dist, t[1] + Math.sin(this.pitch) * this.dist, t[2] + Math.cos(this.pitch) * Math.cos(this.yaw) * this.dist];
    return { eye, view: M4.lookAt(eye, t, [0, 1, 0]) };
  }
  frame(now) {
    if (!this.running) return;
    if (!this.canvas.isConnected) { this.stop(); return; } // 画面遷移で取り外されたら自動停止
    if (document.hidden) { this.raf = requestAnimationFrame(t => this.frame(t)); return; }
    try { this.drawFrame(now); }
    catch (err) { // 描画例外でループを止め、呼び出し側の2Dフォールバックに切り替える（通知を先に確実に届ける）
      if (this.onError) this.onError(err);
      this.stop();
      return;
    }
    if (!this._framed) { this._framed = true; if (this.onFirstFrame) this.onFirstFrame(); }
    this.raf = requestAnimationFrame(t2 => this.frame(t2));
  }
  drawFrame(now) {
    const r = this.renderer;
    r.resize();
    const [w, h] = [this.canvas.width, this.canvas.height];
    const proj = M4.persp(0.72, w / h, 0.1, 120);
    if (this.autoYaw && !this._drag && now - (this._lastDrag || 0) > 2600) this.yaw += 0.0016;
    const { eye, view } = this.camera();
    const vp = M4.mul(proj, view);
    const t = (now - this.t0) / 1000;
    r.clear(null);
    // 地面の大きな柔らかい陰り（接地感。馬が背景に浮いて見えるのを防ぐ）
    r.drawShadow(M4.compose(0, 0.004, 0, 0, 0, 0, 3.3, 1, 2.1), vp, 0.15);
    for (const horse of this.horses) {
      const rig = horse.rig;
      let pose, bob = 0, pitch = 0;
      if (horse.mode === 'gallop') { const ph = t * 6.4 * horse.speed + horse.phase0; pose = gallopPose(rig, ph); pose.neckPitch = -0.16 + 0.05 * Math.sin(ph - 0.8); pose.tail = [0.55, 0.38, 0.22]; const gb = gallopBody(ph); bob = gb.bob; pitch = gb.pitch; }
      else if (horse.mode === 'walk') pose = walkPose(rig, t * 3.4 * horse.speed + horse.phase0);
      else if (horse.mode === 'still') pose = standingPose(rig);
      else pose = idlePose(rig, t * horse.speed, horse.seed);
      const base = M4.compose(horse.x, bob * horse.scale, horse.z, pitch, horse.yaw, 0, horse.scale, horse.scale, horse.scale);
      // 接地影
      r.drawShadow(M4.compose(horse.x, 0.012, horse.z, 0, horse.yaw, 0, 1.55 * horse.scale, 1, 0.62 * horse.scale), vp, 0.30);
      for (const item of rigMatrices(rig, pose)) r.draw(this.mesh(item.geo), M4.mul(base, item.m), vp, eye);
    }
  }
  start() { if (this.running) return; this.running = true; this.t0 = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t)); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  dispose() { this.stop(); for (const m of this.meshes.values()) this.renderer.freeMesh(m); this.meshes.clear(); }
}

/* ================= RaceScene（WebGLレース中継） ================= */
class RaceScene {
  constructor(canvas, coursePointFn) {
    this.renderer = new Renderer(canvas, { alpha: false, dprCap: 1.75 });
    this.renderer.fogNear = 130; this.renderer.fogFar = 780;
    this.renderer.fogColor = [0.80, 0.86, 0.88];
    this.canvas = canvas;
    this.coursePoint = coursePointFn;
    this.meshes = new Map();
    this.scenery = new Map();
    this.courseKey = null; this.sceneryMeshes = [];
    this.camPos = null; this.camTgt = null;
    this._dtEMA = 16; this._frames = 0; this._baseDpr = 1.75;
    this.clothGeo = (() => { const g = new Geo(); g.box(0.02, 1.815, 0, 0.56, 0.055, 0.64, [0.94, 0.93, 0.89], 0.2); return g.build(); })();
  }
  mesh(built) {
    let m = this.meshes.get(built);
    if (!m) { m = this.renderer.makeMesh(built); this.meshes.set(built, m); }
    return m;
  }
  buildScenery(g, turf) {
    const key = [g.name, g.lap, g.dir, g.straightOnly, turf].join('|');
    if (this.courseKey === key) return;
    this.courseKey = key;
    for (const m of this.sceneryMeshes) this.renderer.freeMesh(m);
    this.sceneryMeshes = [];
    const r = this.renderer, cp = this.coursePoint;
    const push = geo => { const m = r.makeMesh(geo.build()); this.sceneryMeshes.push(m); return m; };
    // 外周の地面
    const ground = new Geo();
    const gc = turf ? [0.30, 0.44, 0.22] : [0.36, 0.42, 0.24];
    ground.quad([-900, -0.06, -900], [900, -0.06, -900], [900, -0.06, 900], [-900, -0.06, 900], gc, 0);
    push(ground);
    // 走路リボン（縦縞の芝刈りパターン／ダートは2色の土）
    const ribbon = new Geo();
    const cA = turf ? [0.42, 0.60, 0.28] : [0.66, 0.53, 0.38], cB = turf ? [0.47, 0.65, 0.31] : [0.71, 0.58, 0.42];
    const step = g.straightOnly ? 10 : 8, total = g.straightOnly ? 1400 : g.lap;
    let prevL = null, prevR = null;
    for (let m = 0; m <= total; m += step) {
      const mm = g.straightOnly ? m - 1200 : m;
      const pl = cp(g, mm, -4.5), pr = cp(g, mm, 18.5);
      const L = [pl.x, 0, pl.z], R = [pr.x, 0, pr.z];
      if (prevL) {
        const c = Math.floor(m / 24) % 2 ? cA : cB;
        const a = ribbon.vert(prevL, [0, 1, 0], c, 0.05), b = ribbon.vert(prevR, [0, 1, 0], c, 0.05), c2 = ribbon.vert(R, [0, 1, 0], c, 0.05), d = ribbon.vert(L, [0, 1, 0], c, 0.05);
        ribbon.tri(a, c2, b); ribbon.tri(a, d, c2);
      }
      prevL = L; prevR = R;
    }
    push(ribbon);
    if (!g.straightOnly) {
      // ラチ（内・外）: 支柱＋上段レールを統合
      const rails = new Geo();
      const post = new Geo(); post.box(0, 0.55, 0, 0.09, 1.1, 0.09, [0.92, 0.91, 0.85], 0.3);
      const railSeg = new Geo(); railSeg.box(0, 0, 0, 6.2, 0.07, 0.05, [0.95, 0.94, 0.89], 0.3);
      for (let m = 0; m < g.lap; m += 6) {
        for (const lane of [-3, 16]) {
          const p = cp(g, m, lane), p2 = cp(g, m + 6, lane);
          const yaw = Math.atan2(-p.tz, p.tx);
          rails.merge(post, M4.compose(p.x, 0, p.z, 0, yaw, 0, 1, 1, 1));
          const mid = [(p.x + p2.x) / 2, 1.06, (p.z + p2.z) / 2];
          const yaw2 = Math.atan2(-(p2.tz), p2.tx);
          rails.merge(railSeg, M4.compose(mid[0], mid[1], mid[2], 0, yaw2, 0, 1, 1, 1));
        }
      }
      push(rails);
      // 樹木（コース外側に決定的配置）
      const trees = new Geo();
      const pathPts = [];
      for (let m = 0; m < g.lap; m += 24) { const p = cp(g, m, 0); pathPts.push([p.x, p.z]); }
      let placed = 0;
      for (let i = 0; i < 260 && placed < 52; i++) {
        const x = (hash01(key + 'tx' + i) - 0.5) * 1100, z = (hash01(key + 'tz' + i) - 0.5) * 1100;
        let dmin = 1e9; for (const [px, pz] of pathPts) dmin = Math.min(dmin, Math.hypot(x - px, z - pz));
        if (dmin < 30 || dmin > 430) continue;
        const s = 0.8 + hash01(key + 'ts' + i) * 0.9;
        const trunk = new Geo(); trunk.box(0, 1.6, 0, 0.35, 3.2, 0.35, [0.32, 0.24, 0.16], 0);
        trees.merge(trunk, M4.compose(x, 0, z, 0, 0, 0, s, s, s));
        const fol = new Geo();
        const fc = [0.16 + hash01(key + 'tc' + i) * 0.08, 0.30 + hash01(key + 'tc' + i) * 0.10, 0.14];
        fol.sphere(0, 5.4, 0, 2.6, 2.9, 2.6, fc, 0.02, 8, 6);
        fol.sphere(1.4, 4.4, 0.6, 1.7, 1.9, 1.7, fc, 0.02, 7, 5);
        trees.merge(fol, M4.compose(x, 0, z, 0, hash01(key + 'tr' + i) * 3, 0, s, s, s));
        placed++;
      }
      push(trees);
      // スタンド（決勝線付近・外側）
      const stand = new Geo();
      const sp = cp(g, -52, 40), syaw = Math.atan2(-sp.tz, sp.tx);
      const sb = new Geo();
      sb.box(0, 5, 0, 95, 10, 13, [0.82, 0.83, 0.80], 0.15);
      sb.box(0, 10.8, 0, 102, 1.1, 17, [0.30, 0.36, 0.38], 0.3);
      sb.box(0, 2.2, -6.8, 95, 0.5, 0.4, [0.55, 0.30, 0.28], 0.2);
      stand.merge(sb, M4.compose(sp.x, 0, sp.z, 0, syaw, 0, 1, 1, 1));
      push(stand);
    }
    this.sceneryMeshes.forEach(m => this.meshes.set(m, m));
  }
  render(state) {
    const { positions, distance, g, turf, now, lookOf, followOwn } = state;
    const r = this.renderer;
    const t0 = performance.now();
    r.resize();
    this.buildScenery(g, turf);
    const [w, h] = [this.canvas.width, this.canvas.height];
    const proj = M4.persp(0.68, w / h, 0.5, 1600);
    // 注目点：先頭集団（または自馬）
    const sorted = [...positions].sort((a, b) => b.d - a.d);
    let focus = sorted[0];
    if (followOwn) { const own = positions.find(p => p.v.own); if (own) focus = own; }
    const fm = (focus.d - 1) * distance;
    const fp = this.coursePoint(g, fm, focus.i * 1.05);
    const focusPos = [fp.x, 0, fp.z];
    const dt = 1 / 60;
    if (!this.camTgt) { this.camTgt = focusPos.slice(); this.camPos = null; }
    const k = 1 - Math.exp(-dt * 3.2);
    this.camTgt = this.camTgt.map((v, i) => v + (focusPos[i] - v) * k);
    // カメラ：走路の外側・やや前方から追う
    const out = [fp.nx, fp.nz], tan = [fp.tx * g.dir, fp.tz * g.dir];
    const desired = [
      this.camTgt[0] + out[0] * 12.5 + tan[0] * 6.5,
      3.4,
      this.camTgt[2] + out[1] * 12.5 + tan[1] * 6.5
    ];
    if (!this.camPos) this.camPos = desired.slice();
    const kc = 1 - Math.exp(-dt * 2.6);
    this.camPos = this.camPos.map((v, i) => v + (desired[i] - v) * kc);
    const view = M4.lookAt(this.camPos, [this.camTgt[0], 1.3, this.camTgt[2]], [0, 1, 0]);
    const vp = M4.mul(proj, view);
    r.clear([0.80, 0.86, 0.88]);
    for (const m of this.sceneryMeshes) r.draw(m, M4.ident(), vp, this.camPos);
    const steps = 10;
    for (const p of positions) {
      const genes = lookOf(p.v);
      const mtrs = (p.d - 1) * distance, lane = p.i * 1.05;
      const cp = this.coursePoint(g, mtrs, lane);
      const yaw = Math.atan2(-cp.tz, cp.tx);
      const ph = now * 0.019 + p.i * 1.37;
      const step = ((Math.floor(ph / (Math.PI * 2) * steps) % steps) + steps) % steps;
      const gb = gallopBody(ph);
      const base = M4.compose(cp.x, gb.bob, cp.z, gb.pitch, yaw, 0, 1, 1, 1);
      r.drawShadow(M4.compose(cp.x, 0.02, cp.z, 0, yaw, 0, 1.55, 1, 0.62), vp, 0.30);
      r.draw(this.mesh(bakedHorse(genes, false, step, steps)), base, vp, this.camPos);
      const jbob = 0.035 * Math.sin(ph * 2 + 0.6);
      const jm = M4.mul(base, M4.trans(M4.ident(), 0, jbob, 0));
      r.draw(this.mesh(jockeyGeo(p.v.color || '#6f9c91')), jm, vp, this.camPos);
      r.draw(this.mesh(this.clothGeo), base, vp, this.camPos);
    }
    // 適応DPR：フレーム時間が重い状態が続けば解像度を段階的に落とす
    const dtms = performance.now() - t0;
    this._dtEMA = this._dtEMA * 0.95 + dtms * 0.05;
    if (++this._frames % 90 === 0) {
      if (this._dtEMA > 26 && r.dprCap > 1) r.dprCap = Math.max(1, r.dprCap - 0.25);
      else if (this._dtEMA < 12 && r.dprCap < this._baseDpr) r.dprCap = Math.min(this._baseDpr, r.dprCap + 0.25);
    }
  }
  dispose() {
    for (const m of this.meshes.values()) this.renderer.freeMesh(m);
    this.meshes.clear(); this.sceneryMeshes = [];
  }
}

return {
  available, buildRig, rigMatrices, standingPose, idlePose, walkPose, gallopPose, gallopBody,
  bakedHorse, jockeyGeo, Stage, RaceScene, Geo, M4, coatBase, maneBase, geneKey, hash01,
  _rigCacheSize: () => rigCache.size, _bakedCacheSize: () => bakedCache.size
};
})();
if (typeof window !== 'undefined') window.H3D = H3D;
