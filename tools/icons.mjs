// Custom geometric icon for Gap Checker: forest green base with 3 sequence bars and a highlighted missing gap.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function inRoundRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.max(Math.abs(x - cx) - (hw - r), 0);
  const dy = Math.max(Math.abs(y - cy) - (hh - r), 0);
  return dx * dx + dy * dy <= r * r;
}

function inCircle(x, y, cx, cy, r) {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

mkdirSync('icons', { recursive: true });
const bg = 0x2f5244;
const bar = 0xf4f2ec;
const gapDot = 0xd98a6c;

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const half = n / 2;
  const barW = n * 0.29;
  const barH = n * 0.052;
  const r = barH * 0.9;
  const ys = [n * 0.30, n * 0.50, n * 0.70];

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let color = bg;
      if (inRoundRect(px, py, half, ys[0], barW, barH, r) ||
          inRoundRect(px, py, half, ys[2], barW, barH, r)) {
        color = bar;
      } else if (
        inRoundRect(px, py, n * 0.31, ys[1], n * 0.10, barH, r) ||
        inRoundRect(px, py, n * 0.69, ys[1], n * 0.10, barH, r)
      ) {
        color = bar;
      } else if (inCircle(px, py, half, ys[1], n * 0.055)) {
        color = gapDot;
      }
      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
