#!/usr/bin/env node
/* horse_snapshot.js — horse3d.js の馬モデルを Node でソフトウェアレンダリングし、
 * PNGスナップショット（側面／斜め／正面）とプロポーション数値を出力する自己点検ツール。
 * 使い方: node tools/horse_snapshot.js <prefix> [genesJSON]
 *   prefix 例: tools/snapshots/before → before_side.png 等を出力
 *   genesJSON 省略時は芦毛（実機スクショの馬に近い）と鹿毛の2頭を side で追加出力
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'horse3d.js'), 'utf8');
const H3D = new Function(src + '; return H3D;')();

/* ---------- PNG エンコーダ（zlib + CRC32） ---------- */
const crcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function encodePNG(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- レンダラ（WebGLシェーダの近似：半球環境光＋拡散＋Blinn鏡面＋リム） ---------- */
const LIGHT = (() => { const v = [-0.45, 0.78, 0.42], l = Math.hypot(...v); return v.map(x => x / l); })();
const SKY = [0.62, 0.72, 0.82], GROUND = [0.36, 0.33, 0.26];
function shade(col, gloss, n, world, camPos) {
  const hemi = n[1] * 0.5 + 0.5;
  const amb = GROUND.map((g, i) => (g + (SKY[i] - g) * hemi) * 0.62);
  const dif = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
  let vx = camPos[0] - world[0], vy = camPos[1] - world[1], vz = camPos[2] - world[2];
  const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
  let hx = LIGHT[0] + vx, hy = LIGHT[1] + vy, hz = LIGHT[2] + vz;
  const hl = Math.hypot(hx, hy, hz) || 1; hx /= hl; hy /= hl; hz /= hl;
  const spec = Math.pow(Math.max(0, n[0] * hx + n[1] * hy + n[2] * hz), 26 + gloss * 60) * (0.10 + gloss * 0.55) * (dif + 0.2 > 0 ? 1 : 0);
  const rim = Math.pow(1 - Math.max(0, n[0] * vx + n[1] * vy + n[2] * vz), 3) * 0.16;
  return [0, 1, 2].map(i => {
    let c = col[i] * (amb[i] + dif * [1.0, 0.97, 0.9][i]) + spec * [1.0, 0.98, 0.94][i] + rim * SKY[i];
    return Math.pow(Math.min(1, Math.max(0, c)), 0.92);
  });
}

function render(genes, view, W = 720, H = 470) {
  const rig = H3D.buildRig(genes, false);
  const pose = H3D.standingPose(rig);
  const items = H3D.rigMatrices(rig, pose);
  const tris = [];
  for (const item of items) {
    const geo = item.geo.build ? item.geo.build() : item.geo;
    const rp = H3D.M4.rotPart(item.m);
    const P = [], N = [];
    for (let i = 0; i < geo.pos.length; i += 3) {
      P.push(H3D.M4.apply(item.m, geo.pos[i], geo.pos[i + 1], geo.pos[i + 2]));
      let nx = geo.norm[i], ny = geo.norm[i + 1], nz = geo.norm[i + 2];
      const wx = rp[0] * nx + rp[3] * ny + rp[6] * nz, wy = rp[1] * nx + rp[4] * ny + rp[7] * nz, wz = rp[2] * nx + rp[5] * ny + rp[8] * nz;
      const l = Math.hypot(wx, wy, wz) || 1; N.push([wx / l, wy / l, wz / l]);
    }
    for (let i = 0; i < geo.idx.length; i += 3) {
      const a = geo.idx[i], b = geo.idx[i + 1], c = geo.idx[i + 2];
      tris.push({ p: [P[a], P[b], P[c]], n: [N[a], N[b], N[c]], col: [[geo.col[a * 3], geo.col[a * 3 + 1], geo.col[a * 3 + 2]], [geo.col[b * 3], geo.col[b * 3 + 1], geo.col[b * 3 + 2]], [geo.col[c * 3], geo.col[c * 3 + 1], geo.col[c * 3 + 2]]], gloss: [geo.gloss[a], geo.gloss[b], geo.gloss[c]] });
    }
  }
  // カメラ（Stage と同じ式）
  const target = view.target || [0.1, 1.25, 0], dist = view.dist || 4.6, pitch = view.pitch != null ? view.pitch : 0.10, yaw = view.yaw || 0;
  const eye = [target[0] + Math.cos(pitch) * Math.sin(yaw) * dist, target[1] + Math.sin(pitch) * dist, target[2] + Math.cos(pitch) * Math.cos(yaw) * dist];
  const viewM = H3D.M4.lookAt(eye, target, [0, 1, 0]);
  const projM = H3D.M4.persp(0.72, W / H, 0.1, 120);
  const vp = H3D.M4.mul(projM, viewM);
  const img = Buffer.alloc(W * H * 3);
  const zb = new Float32Array(W * H).fill(Infinity);
  // 背景：厩舎ステージ風の緑グラデーション
  for (let y = 0; y < H; y++) {
    const t = y / H, rC = Math.round((0.16 + 0.05 * t) * 255), gC = Math.round((0.30 + 0.06 * t) * 255), bC = Math.round((0.22 + 0.04 * t) * 255);
    for (let x = 0; x < W; x++) { const o = (y * W + x) * 3; img[o] = rC; img[o + 1] = gC; img[o + 2] = bC; }
  }
  const project = p => {
    const v = H3D.M4.apply(vp, p[0], p[1], p[2]);
    // M4.apply は w 除算をしないので手動で割る
    return v;
  };
  // M4.apply の w 対応：直接行列を掛ける
  const projPt = p => {
    const m = vp;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(x / w * 0.5 + 0.5) * W, (0.5 - y / w * 0.5) * H, z / w, w];
  };
  // 接地影（楕円）: 地面 y=0 に三角形2枚として描く
  const shadowTris = [];
  {
    const cx = 0.05, cz = 0, rx = 1.55, rz = 0.62, seg = 24, colS = [0.05, 0.09, 0.05];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      shadowTris.push({ p: [[cx, 0.012, cz], [cx + Math.cos(a0) * rx, 0.012, cz + Math.sin(a0) * rz], [cx + Math.cos(a1) * rx, 0.012, cz + Math.sin(a1) * rz]], flat: colS, alpha: 0.30 });
    }
  }
  const drawTri = (pts, cols) => {
    const [p0, p1, p2] = pts;
    const minX = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])));
    const minY = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])));
    const den = (p1[1] - p2[1]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[1] - p2[1]);
    if (!den) return;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const w0 = ((p1[1] - p2[1]) * (x - p2[0]) + (p2[0] - p1[0]) * (y - p2[1])) / den;
      const w1 = ((p2[1] - p0[1]) * (x - p2[0]) + (p0[0] - p2[0]) * (y - p2[1])) / den;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * p0[2] + w1 * p1[2] + w2 * p2[2], idx = y * W + x;
      if (z >= zb[idx]) continue;
      zb[idx] = z;
      const o = idx * 3;
      if (!Array.isArray(cols)) { // 影：αブレンド（cols.flat は Array.prototype.flat と衝突するため型で判定）
        const a = cols.alpha;
        img[o] = Math.round(img[o] * (1 - a) + cols.flat[0] * 255 * a);
        img[o + 1] = Math.round(img[o + 1] * (1 - a) + cols.flat[1] * 255 * a);
        img[o + 2] = Math.round(img[o + 2] * (1 - a) + cols.flat[2] * 255 * a);
      } else {
        const c = cols[w0 >= w1 && w0 >= w2 ? 0 : w1 >= w2 ? 1 : 2]; // 頂点色は代表点で近似せず重み合成する
        const cc = [0, 1, 2].map(i => cols[0][i] * w0 + cols[1][i] * w1 + cols[2][i] * w2);
        img[o] = Math.round(cc[0] * 255); img[o + 1] = Math.round(cc[1] * 255); img[o + 2] = Math.round(cc[2] * 255);
      }
    }
  };
  for (const st of shadowTris) drawTri(st.p.map(projPt), st);
  // 馬本体：頂点ごとにシェーディングしてから描く
  for (const t of tris) {
    const pts = t.p.map(projPt);
    if (pts.some(p => p[3] <= 0)) continue;
    const cols = t.p.map((wp, i) => shade(t.col[i], t.gloss[i], t.n[i], wp, eye));
    drawTri(pts, cols);
  }
  return encodePNG(W, H, img);
}

/* ---------- プロポーション計測 ---------- */
function bbox(geo) {
  const b = { x: [1e9, -1e9], y: [1e9, -1e9], z: [1e9, -1e9] };
  for (let i = 0; i < geo.pos.length; i += 3) {
    const x = geo.pos[i], y = geo.pos[i + 1], z = geo.pos[i + 2];
    if (x < b.x[0]) b.x[0] = x; if (x > b.x[1]) b.x[1] = x;
    if (y < b.y[0]) b.y[0] = y; if (y > b.y[1]) b.y[1] = y;
    if (z < b.z[0]) b.z[0] = z; if (z > b.z[1]) b.z[1] = z;
  }
  return b;
}
function measure(genes) {
  const rig = H3D.buildRig(genes, false);
  const body = bbox(rig.body.build ? rig.body : rig.body);
  const nh = bbox(rig.neckHead);
  const bodyGeo = rig.body, nhGeo = rig.neckHead;
  const bb = bbox(bodyGeo), nb = bbox(nhGeo);
  const bodyLen = bb.x[1] - bb.x[0];
  const withers = bb.y[1];
  const poll = nb.y[1];
  // 頭長：頸頭ジオメトリのうち最も高い点（項）から最も前方の点（鼻先）までの距離
  let pollPt = null, muzzlePt = null;
  for (let i = 0; i < nhGeo.pos.length; i += 3) {
    const x = nhGeo.pos[i], y = nhGeo.pos[i + 1];
    if (!pollPt || y > pollPt[1]) pollPt = [x, y];
    if (!muzzlePt || x > muzzlePt[0]) muzzlePt = [x, y];
  }
  const headLen = Math.hypot(muzzlePt[0] - pollPt[0], muzzlePt[1] - pollPt[1]);
  const leg = rig.legs[0];
  const can = bbox(leg.cannon), up = bbox(leg.upper);
  return {
    bodyLen: +bodyLen.toFixed(3), withers: +withers.toFixed(3), poll: +poll.toFixed(3),
    headLen: +headLen.toFixed(3),
    ratioWithers: +(withers / bodyLen).toFixed(3), ratioPoll: +(poll / bodyLen).toFixed(3), ratioHead: +(headLen / bodyLen).toFixed(3),
    legAttachY: +leg.attach[1].toFixed(3), legTotal: +(leg.L1 + leg.L2 + leg.L3).toFixed(3),
    cannonThick: +((can.z[1] - can.z[0])).toFixed(3), upperThick: +((up.z[1] - up.z[0])).toFixed(3),
    neckBase: rig.neckPivot.map(v => +v.toFixed(2)).join(','),
    tailLen: +rig.tailSegs.reduce((s, t) => s + t.len, 0).toFixed(3)
  };
}

const prefix = process.argv[2] || 'tools/snapshots/check';
fs.mkdirSync(path.dirname(prefix), { recursive: true });
const gray = [170, 220, 0, 200, 128, 128, 128, 128, 160, 160];
const bay = [30, 0, 85, 40, 128, 128, 128, 128, 128, 128];
const genes = process.argv[3] ? JSON.parse(process.argv[3]) : gray;
const views = {
  side: { yaw: 0.0, pitch: 0.06, dist: 4.7, target: [0.1, 1.22, 0] },
  quarter: { yaw: 0.65, pitch: 0.10, dist: 4.6, target: [0.1, 1.25, 0] },
  front: { yaw: Math.PI / 2, pitch: 0.05, dist: 4.9, target: [0.15, 1.25, 0] }
};
for (const [name, v] of Object.entries(views)) {
  fs.writeFileSync(prefix + '_' + name + '.png', render(genes, v));
  console.log('wrote', prefix + '_' + name + '.png');
}
fs.writeFileSync(prefix + '_bay_side.png', render(bay, views.side));
console.log('wrote', prefix + '_bay_side.png');
console.log('MEASURE gray:', JSON.stringify(measure(gray)));
console.log('MEASURE bay :', JSON.stringify(measure(bay)));
