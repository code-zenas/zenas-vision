// part tracking, like face tracking but for the connector.
// step 1 only: find the part and follow it. counting comes later.

export function trackPart(video, expectedPins) {
  if (!video || !video.videoWidth) return null;
  const W = 360;
  const H = Math.max(120, Math.round((video.videoHeight / video.videoWidth) * W));
  const work = document.createElement("canvas");
  work.width = W;
  work.height = H;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H).data;

  // gold contact pixels, skin is not gold
  const gold = new Set();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const skin =
        r > 90 && g > 35 && b > 15 && r > g && g >= b &&
        r - b > 22 && r - b < 100 && g - b < 48 && r - g < 78;
      if (!skin && r > 105 && g > 70 && b < 165 && r > b + 55 && g > b + 28) {
        gold.add(i);
      }
    }
  }

  // small gold blobs = contacts
  const seen = new Set();
  const blobs = [];
  gold.forEach((start) => {
    if (seen.has(start)) return;
    const stack = [start];
    seen.add(start);
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    while (stack.length) {
      const cur = stack.pop();
      const cx = cur % W;
      const cy = Math.floor(cur / W);
      count++;
      sumX += cx;
      sumY += cy;
      minX = Math.min(minX, cx);
      maxX = Math.max(maxX, cx);
      minY = Math.min(minY, cy);
      maxY = Math.max(maxY, cy);
      [cur + 1, cur - 1, cur + W, cur - W].forEach((next) => {
        if (gold.has(next) && !seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      });
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (
      count >= 4 && w >= 2 && h >= 2 &&
      w <= W * 0.2 && h <= W * 0.2 &&
      w / h >= 0.35 && w / h <= 2.8 &&
      count / (w * h) >= 0.28
    ) {
      blobs.push({ cx: sumX / count, cy: sumY / count, area: count });
    }
  });

  if (blobs.length < 3) return null;

  // main packed cluster, background spots are ignored
  const groups = [];
  blobs.forEach((c) => {
    const near = groups.find((group) =>
      group.some(
        (f) => Math.abs(c.cx - f.cx) < W * 0.12 && Math.abs(c.cy - f.cy) < H * 0.16
      )
    );
    if (near) near.push(c);
    else groups.push([c]);
  });
  let best = [];
  let bestScore = -1;
  groups.forEach((group) => {
    const bw = Math.max(...group.map((c) => c.cx)) - Math.min(...group.map((c) => c.cx)) + 16;
    const bh = Math.max(...group.map((c) => c.cy)) - Math.min(...group.map((c) => c.cy)) + 16;
    const score = group.length - (bw * bh) / 40000;
    if (score > bestScore) {
      bestScore = score;
      best = group;
    }
  });

  const expected = Number(expectedPins) || 0;
  if (best.length < 3) return null;
  if (expected >= 9 && best.length < expected * 0.4) return null;

  const x0 = Math.min(...best.map((c) => c.cx));
  const x1 = Math.max(...best.map((c) => c.cx));
  const y0 = Math.min(...best.map((c) => c.cy));
  const y1 = Math.max(...best.map((c) => c.cy));
  const padX = Math.max(18, (x1 - x0) * 0.45);
  const padY = Math.max(16, (y1 - y0) * 1.6);

  return {
    count: best.length,
    box: {
      x: Math.max(0, x0 - padX) / W,
      y: Math.max(0, y0 - padY) / H,
      w: Math.min(W, x1 + padX) / W - Math.max(0, x0 - padX) / W,
      h: Math.min(H, y1 + padY) / H - Math.max(0, y0 - padY) / H,
    },
    dots: best.map((c) => ({ x: c.cx / W, y: c.cy / H })),
  };
}
