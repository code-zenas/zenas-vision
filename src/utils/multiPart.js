// find each part in one photo so many parts can be checked at once

export function findParts(canvas) {
  const W = 360;
  const H = Math.max(120, Math.round((canvas.height / canvas.width) * W));
  const work = document.createElement("canvas");
  work.width = W;
  work.height = H;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H).data;

  // background colour from corners
  const corner = (x, y) => {
    const i = (y * W + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const corners = [corner(4, 4), corner(W - 5, 4), corner(4, H - 5), corner(W - 5, H - 5)];
  const bg = [0, 1, 2].map((c) => corners.reduce((s, p) => s + p[c], 0) / 4);

  // mark pixels that are not background
  const mask = new Set();
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = (y * W + x) * 4;
      const diff =
        Math.abs(data[i] - bg[0]) +
        Math.abs(data[i + 1] - bg[1]) +
        Math.abs(data[i + 2] - bg[2]);
      if (diff > 70) {
        // grow a little so one part stays one piece
        for (let dy = -4; dy <= 4; dy++) {
          for (let dx = -4; dx <= 4; dx++) mask.add((y + dy) * W + (x + dx));
        }
      }
    }
  }

  // group touching pixels
  const seen = new Set();
  const boxes = [];
  mask.forEach((start) => {
    if (seen.has(start)) return;
    const stack = [start];
    seen.add(start);
    let count = 0;
    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    while (stack.length) {
      const cur = stack.pop();
      const cx = cur % W;
      const cy = Math.floor(cur / W);
      count++;
      minX = Math.min(minX, cx);
      maxX = Math.max(maxX, cx);
      minY = Math.min(minY, cy);
      maxY = Math.max(maxY, cy);
      [cur + 1, cur - 1, cur + W, cur - W].forEach((next) => {
        if (mask.has(next) && !seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      });
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    // keep only big pieces, small bits are dirt or FOD
    if (count > W * H * 0.015 && w > W * 0.08 && h > H * 0.08) {
      boxes.push({ x0: minX, y0: minY, x1: maxX, y1: maxY });
    }
  });

  // join boxes that overlap
  let joined = true;
  while (joined) {
    joined = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap =
          a.x0 <= b.x1 + 16 && b.x0 <= a.x1 + 16 &&
          a.y0 <= b.y1 + 16 && b.y0 <= a.y1 + 16;
        if (overlap) {
          a.x0 = Math.min(a.x0, b.x0);
          a.y0 = Math.min(a.y0, b.y0);
          a.x1 = Math.max(a.x1, b.x1);
          a.y1 = Math.max(a.y1, b.y1);
          boxes.splice(j, 1);
          joined = true;
          break;
        }
      }
      if (joined) break;
    }
  }

  // left to right, top to bottom
  boxes.sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0);
  return boxes.slice(0, 6).map((b) => ({
    x: b.x0 / W,
    y: b.y0 / H,
    w: (b.x1 - b.x0) / W,
    h: (b.y1 - b.y0) / H,
  }));
}

// cut one part out of the full photo
export function cropPart(canvas, box) {
  const padX = box.w * 0.07;
  const padY = box.h * 0.07;
  const x = Math.max(0, (box.x - padX) * canvas.width);
  const y = Math.max(0, (box.y - padY) * canvas.height);
  const w = Math.min(canvas.width - x, (box.w + padX * 2) * canvas.width);
  const h = Math.min(canvas.height - y, (box.h + padY * 2) * canvas.height);
  const out = document.createElement("canvas");
  out.width = Math.round(w);
  out.height = Math.round(h);
  out.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, out.width, out.height);
  return out;
}
