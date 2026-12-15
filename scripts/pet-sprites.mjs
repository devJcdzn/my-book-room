// node scripts/pet-sprites.mjs <coat-id> <transparent-3x3-sheet.png>
import sharp from 'sharp';
import process from 'node:process';

const [, , id, source] = process.argv;
const { data, info: { width, height } } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

// Ignore detached marks and find each animal independently of uneven cell margins.
const seen = new Uint8Array(width * height);
const cells = [];
for (let start = 0; start < seen.length; start++) {
  if (seen[start] || data[start * 4 + 3] < 90) continue;
  const queue = [start];
  seen[start] = 1;
  let left = width, top = height, right = 0, bottom = 0;
  for (const pixel of queue) {
    const x = pixel % width, y = Math.floor(pixel / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    for (const next of [pixel - 1, pixel + 1, pixel - width, pixel + width]) {
      if (!seen[next] && data[next * 4 + 3] >= 90) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  if (queue.length < width * height / 100) continue;
  const col = Math.floor((left + right) * 1.5 / width);
  const row = Math.floor((top + bottom) * 1.5 / height);
  const index = row * 3 + col;
  if (cells[index]) throw Error('Overlapping frames');
  cells[index] = { left: left - 2, top: top - 2, width: right - left + 5, height: bottom - top + 5 };
}
if (cells.filter(Boolean).length !== 9) throw Error('Expected nine poses for ' + id);
const frames = [];
for (const [i, box] of cells.entries()) {
  // Keep a constant scale across the four strides. Ground line is 92/100.
  const group = i < 2 ? cells.slice(0, 2) : i < 5 ? cells.slice(2, 5) : cells.slice(5);
  const scale = Math.min(...group.map(b => Math.min(218 / b.width, 178 / b.height)));
  const w = Math.round(box.width * scale), h = Math.round(box.height * scale);
  const input = await sharp(source).extract(box).resize(w, h, { fit: 'fill' }).png().toBuffer();
  frames.push({ input, left: i % 3 * 240 + Math.round((240 - w) / 2), top: Math.floor(i / 3) * 200 + 184 - h });
  if (i === 2) await sharp(input).resize(144, 120, { fit: 'contain', background: '#00000000' })
    .webp({ quality: 92 }).toFile(`assets/pets/${id}-thumb.webp`);
}
await sharp({ create: { width: 720, height: 600, channels: 4, background: '#00000000' } })
  .composite(frames).webp({ quality: 94 }).toFile(`assets/pets/${id}.webp`);
