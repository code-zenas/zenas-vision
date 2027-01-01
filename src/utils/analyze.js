// image checks for the inspection page
// it only helps the operator, final call is always operator

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pct = (v) => Math.round(v * 100);

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

export function analyzeImage(canvas, part, settings, expectedPins = 0, options = {}) {
  expectedPins = Number(expectedPins) || 0;
  const W = 720;
  const H = Math.max(120, Math.round((canvas.height / canvas.width) * W));
  const work = document.createElement("canvas");
  work.width = W;
  work.height = H;
  const ctx = work.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H).data;

  const gray = new Float32Array(W * H);
  let brightSum = 0;
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    brightSum += gray[i];
  }
  const brightness = brightSum / (W * H);

  // background colour from the four corners
  const corner = (x, y) => {
    const i = (y * W + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const corners = [corner(4, 4), corner(W - 5, 4), corner(4, H - 5), corner(W - 5, H - 5)];
  const bg = [0, 1, 2].map((c) => corners.reduce((s, p) => s + p[c], 0) / 4);

  const foreground = new Uint8Array(W * H);
  const xs = [];
  const ys = [];
  const epoxyPoints = [];
  let edgeCount = 0;
  let centerEdge = 0;
  let centerCount = 0;

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const diff = Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]);
      // amber / brown epoxy colour (deeper amber than the gold pins)
      const epoxyPixel =
        r > 105 && g > 45 && g < r * 0.74 && b < g * 0.68 && r - b > 68;
      // skin tone: fingers holding the part are background, ignore them
      const skinPixel =
        r > 90 && g > 35 && b > 15 && r > g && g >= b &&
        r - b > 22 && r - b < 100 && g - b < 48 && r - g < 78;
      if (diff > 95 && !skinPixel) {
        // epoxy overflow is part of the part, not debris
        if (!epoxyPixel) foreground[i] = 1;
        xs.push(x);
        ys.push(y);
      }
      if (epoxyPixel) {
        epoxyPoints.push([x, y]);
      }
      const edge = Math.abs(gray[i] - gray[i + 1]) + Math.abs(gray[i] - gray[i + W]);
      if (edge > 42) edgeCount++;
      if (x > W * 0.34 && x < W * 0.66 && y > H * 0.3 && y < H * 0.72) {
        centerCount++;
        if (edge > 42) centerEdge++;
      }
    }
  }

  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  // part box from the busy rows and columns
  // so loose dirt does not make the box big
  const colCount = new Array(W).fill(0);
  const rowCount = new Array(H).fill(0);
  xs.forEach((x) => colCount[x]++);
  ys.forEach((y) => rowCount[y]++);
  const denseCols = [];
  const denseRows = [];
  colCount.forEach((c, x) => {
    if (c > H * 0.06) denseCols.push(x);
  });
  rowCount.forEach((c, y) => {
    if (c > W * 0.05) denseRows.push(y);
  });
  const box =
    denseCols.length > 8 && denseRows.length > 8
      ? {
          x0: denseCols[0],
          x1: denseCols[denseCols.length - 1],
          y0: denseRows[0],
          y1: denseRows[denseRows.length - 1],
        }
      : {
          x0: percentile(xs, 0.015),
          x1: percentile(xs, 0.985),
          y0: percentile(ys, 0.015),
          y1: percentile(ys, 0.985),
        };
  const boxArea = Math.max(1, (box.x1 - box.x0) * (box.y1 - box.y0));
  const coverage = boxArea / (W * H);
  const edgeDensity = edgeCount / (W * H);
  const centerEdgeDensity = centerCount ? centerEdge / centerCount : 0;
  const sealTop = box.y0 + (box.y1 - box.y0) * 0.62;
  const sealPoints = epoxyPoints.filter((pt) => pt[1] > sealTop);
  const epoxyRatio = sealPoints.length / boxArea;
  let epoxyBox = null;
  sealPoints.forEach(([x, y]) => {
    if (!epoxyBox) epoxyBox = { x0: x, y0: y, x1: x, y1: y };
    else {
      epoxyBox.x0 = Math.min(epoxyBox.x0, x);
      epoxyBox.y0 = Math.min(epoxyBox.y0, y);
      epoxyBox.x1 = Math.max(epoxyBox.x1, x);
      epoxyBox.y1 = Math.max(epoxyBox.y1, y);
    }
  });

  // left / right symmetry of the part area (bent pin shows up here)
  let symDiff = 0;
  let symCount = 0;
  const midX = (box.x0 + box.x1) / 2;
  for (let y = box.y0; y < box.y1; y += 2) {
    for (let x = box.x0; x < midX; x += 2) {
      const mirror = Math.round(midX + (midX - x));
      if (mirror < W) {
        symDiff += Math.abs(gray[y * W + x] - gray[y * W + mirror]);
        symCount++;
      }
    }
  }
  const symmetry = symCount ? clamp(1 - symDiff / symCount / 95, 0, 1) : 0;

  // debris spots: solid objects outside the main part area
  const fodBoxes = [];
  const cols = 18;
  const rows = 12;
  const cw = W / cols;
  const ch = H / rows;
  const fodLimit = 34 - settings.fodSensitivity * 2.6; // higher setting = stricter
  for (let ry = 0; ry < rows; ry++) {
    for (let rx = 0; rx < cols; rx++) {
      const cx = (rx + 0.5) * cw;
      const cy = (ry + 0.5) * ch;
      const inside =
        cx > box.x0 - cw * 0.6 && cx < box.x1 + cw * 0.6 &&
        cy > box.y0 - ch * 0.6 && cy < box.y1 + ch * 0.6;
      const cableExit = cx > box.x0 && cx < box.x1 && cy > box.y1;
      if (inside || cableExit) continue;
      let solid = 0;
      for (let y = Math.floor(ry * ch); y < (ry + 1) * ch; y++) {
        for (let x = Math.floor(rx * cw); x < (rx + 1) * cw; x++) {
          if (foreground[y * W + x]) solid++;
        }
      }
      if (solid > fodLimit && fodBoxes.length < 5) {
        fodBoxes.push({ x: rx / cols, y: ry / rows, w: 1 / cols, h: 1 / rows });
      }
    }
  }

  // pin and socket contacts
  // use the middle of the part so dirt is not counted as a pin
  const coreCols = [];
  const coreRows = [];
  colCount.forEach((c, x) => {
    if (c > H * 0.18) coreCols.push(x);
  });
  rowCount.forEach((c, y) => {
    if (c > W * 0.14) coreRows.push(y);
  });
  const core =
    coreCols.length > 8 && coreRows.length > 8
      ? {
          x0: coreCols[0],
          x1: coreCols[coreCols.length - 1],
          y0: coreRows[0],
          y1: coreRows[coreRows.length - 1],
        }
      : box;

  const goldMask = new Set();
  const darkMask = new Set();
  // gold contacts are the part signature, search the whole photo for them
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const skinPixel =
        r > 90 && g > 35 && b > 15 && r > g && g >= b &&
        r - b > 22 && r - b < 100 && g - b < 48 && r - g < 78;
      if (!skinPixel && r > 105 && g > 70 && b < 165 && r > b + 55 && g > b + 28) {
        goldMask.add(i);
      }
    }
  }

  const findBlobs = (mask, kind) => {
    const seen = new Set();
    const blobs = [];
    mask.forEach((start) => {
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
          if (mask.has(next) && !seen.has(next)) {
            seen.add(next);
            stack.push(next);
          }
        });
      }
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      if (
        count >= 6 &&
        count <= boxArea * 0.05 &&
        w >= 3 &&
        h >= 3 &&
        w <= W * 0.2 &&
        h <= W * 0.2 &&
        w / h >= 0.4 &&
        w / h <= 2.6 &&
        count / (w * h) >= 0.3
      ) {
        blobs.push({ kind, cx: sumX / count, cy: sumY / count, area: count });
      }
    });
    return blobs;
  };

  const goldBlobs = findBlobs(goldMask, "pin");

  // main contact cluster: many contacts packed in a small area.
  // scattered background spots score low and are ignored.
  const clusterOf = (list) => {
    const groups = [];
    list.forEach((c) => {
      const near = groups.find((group) =>
        group.some(
          (f) =>
            Math.abs(c.cx - f.cx) < W * (expectedPins >= 9 ? 0.08 : 0.15) &&
            Math.abs(c.cy - f.cy) < H * 0.16
        )
      );
      if (near) near.push(c);
      else groups.push([c]);
    });
    let best = [];
    let bestScore = -1;
    groups.forEach((group) => {
      const bw = Math.max(...group.map((c) => c.cx)) - Math.min(...group.map((c) => c.cx)) + 20;
      const bh = Math.max(...group.map((c) => c.cy)) - Math.min(...group.map((c) => c.cy)) + 20;
      const score = group.length - (bw * bh) / 104000;
      if (score > bestScore) {
        bestScore = score;
        best = group;
      }
    });
    return best;
  };
  const goldCluster = goldBlobs.length >= 3 ? clusterOf(goldBlobs) : goldBlobs;

  // sockets are dark holes near the gold contacts, not anywhere dark
  let darkArea = core;
  if (goldCluster.length >= 3) {
    const gx0 = Math.min(...goldCluster.map((c) => c.cx));
    const gx1 = Math.max(...goldCluster.map((c) => c.cx));
    const gy0 = Math.min(...goldCluster.map((c) => c.cy));
    const gy1 = Math.max(...goldCluster.map((c) => c.cy));
    const padX = Math.max(W * 0.14, (gx1 - gx0) * 0.45);
    const padY = Math.max(H * 0.26, (gy1 - gy0) * 1.4);
    darkArea = {
      x0: Math.max(0, Math.round(gx0 - padX)),
      x1: Math.min(W, Math.round(gx1 + padX)),
      y0: Math.max(0, Math.round(gy0 - padY)),
      y1: Math.min(H, Math.round(gy1 + padY)),
    };
  }
  for (let y = darkArea.y0; y < darkArea.y1; y++) {
    for (let x = darkArea.x0; x < darkArea.x1; x++) {
      const i = y * W + x;
      if (gray[i] < 32) darkMask.add(i);
    }
  }

  // if gold contacts already cover most of the expected count,
  // dark spots are insert/shadow, not extra contacts
  let darkBlobs =
    goldCluster.length >= 6 &&
    (expectedPins === 0 || goldCluster.length >= expectedPins * 0.6)
      ? []
      : findBlobs(darkMask, "socket");
  if (goldCluster.length >= 3) {
    const gx0 = Math.min(...goldCluster.map((c) => c.cx));
    const gx1 = Math.max(...goldCluster.map((c) => c.cx));
    const gy0 = Math.min(...goldCluster.map((c) => c.cy));
    const gy1 = Math.max(...goldCluster.map((c) => c.cy));
    const padX = Math.max(W * 0.08, (gx1 - gx0) * 0.25);
    const padY = Math.max(H * 0.2, (gy1 - gy0) * 1.6);
    const goldAreas = goldCluster.map((c) => c.area).sort((a, b) => a - b);
    const medGoldArea = goldAreas[Math.floor(goldAreas.length / 2)] || 0;
    darkBlobs = darkBlobs.filter(
      (c) =>
        c.area >= medGoldArea * 0.2 &&
        c.cx >= gx0 - padX && c.cx <= gx1 + padX &&
        c.cy >= gy0 - padY && c.cy <= gy1 + padY
    );
  } else {
    darkBlobs = [];
  }
  const contactCandidates = [...goldCluster, ...darkBlobs].sort(
    (a, b) => b.area - a.area
  );
  const clusterWidth =
    goldCluster.length >= 2
      ? Math.max(...goldCluster.map((c) => c.cx)) -
        Math.min(...goldCluster.map((c) => c.cx))
      : 0;
  const dedupDist =
    expectedPins >= 9 && clusterWidth > 0
      ? Math.max(3, (clusterWidth / Math.ceil(expectedPins / 2)) * 0.2)
      : 40;
  const contacts = [];
  contactCandidates.forEach((c) => {
    const duplicate = contacts.some(
      (f) =>
        Math.abs(c.cx - f.cx) < dedupDist &&
        Math.abs(c.cy - f.cy) < dedupDist
    );
    if (!duplicate && contacts.length < 40) contacts.push(c);
  });
  // keep only the main packed cluster, background spots are not contacts
  if (contacts.length >= 4 && (expectedPins === 0 || contacts.length > expectedPins + 2)) {
    const main = clusterOf(contacts);
    if (main.length >= 3 && main.length < contacts.length) {
      contacts.length = 0;
      contacts.push(...main);
    }
  }
  if (contacts.length >= 6 && (expectedPins === 0 || contacts.length > expectedPins + 2)) {
    const medCx = [...contacts].sort((a, b) => a.cx - b.cx)[
      Math.floor(contacts.length / 2)
    ].cx;
    const medCy = [...contacts].sort((a, b) => a.cy - b.cy)[
      Math.floor(contacts.length / 2)
    ].cy;
    const dists = contacts
      .map((c) => Math.hypot(c.cx - medCx, c.cy - medCy))
      .sort((a, b) => a - b);
    const medDist = Math.max(30, dists[Math.floor(dists.length / 2)]);
    const kept = contacts.filter(
      (c) => Math.hypot(c.cx - medCx, c.cy - medCy) <= medDist * 2.6
    );
    if (kept.length >= 6) {
      contacts.length = 0;
      contacts.push(...kept);
    }
  }

  // match contacts to expected layout positions, one per position.
  // count can never pass expected, and a shadow blob cannot
  // replace a missing contact without breaking the layout.
  let unmatchedContact = false;
  const contactsBeforeLayout = contacts.length;
  if (expectedPins >= 9 && contacts.length >= 6 && contacts.length !== expectedPins) {
    const topCount = Math.ceil(expectedPins / 2);
    const bottomCount = Math.floor(expectedPins / 2);
    const minCx = Math.min(...contacts.map((c) => c.cx));
    const maxCx = Math.max(...contacts.map((c) => c.cx));
    const sortedY = [...contacts].sort((a, b) => a.cy - b.cy);
    const midY = (sortedY[0].cy + sortedY[sortedY.length - 1].cy) / 2;
    const topY = contacts.filter((c) => c.cy <= midY);
    const bottomY = contacts.filter((c) => c.cy > midY);
    const rowY = (row) =>
      row.length ? row.reduce((sum, c) => sum + c.cy, 0) / row.length : midY;
    // search grid pitch and offset for the best one-to-one fit
    const centreCx =
      contacts.reduce((sum, c) => sum + c.cx, 0) / contacts.length;
    const basePitch = Math.max(
      12,
      (maxCx - minCx) / Math.max(1, topCount - 1)
    );
    let positions = [];
    let pitch = basePitch;
    let bestGridScore = -1e9;
    [0.8, 0.9, 1.0, 1.1, 1.2].forEach((scale) => {
      const p = basePitch * scale;
      for (let off = -p; off <= p; off += p / 4) {
       for (const slope of [-0.35, -0.2, -0.1, 0, 0.1, 0.2, 0.35]) {
       for (let yOff = -p / 2; yOff <= p / 2; yOff += p / 4) {
        const grid = [];
        for (let i = 0; i < topCount; i++) {
          const gx = centreCx + off + (i - (topCount - 1) / 2) * p;
          grid.push({ x: gx, y: rowY(topY) + yOff + slope * (gx - centreCx) });
        }
        for (let i = 0; i < bottomCount; i++) {
          const gx = centreCx + off + (i - (bottomCount - 1) / 2) * p;
          grid.push({ x: gx, y: rowY(bottomY) + yOff + slope * (gx - centreCx) });
        }
        const gridPairs = [];
        contacts.forEach((c, ci) => {
          grid.forEach((pos, pi) => {
            const dist = Math.hypot(c.cx - pos.x, c.cy - pos.y);
            if (dist < p * 1.0) gridPairs.push({ ci, pi, dist });
          });
        });
        gridPairs.sort((a, b) => a.dist - b.dist);
        const takenPos = new Set();
        const takenContact = new Set();
        let score = 0;
        gridPairs.forEach(({ ci, pi, dist }) => {
          if (takenPos.has(pi) || takenContact.has(ci)) return;
          takenPos.add(pi);
          takenContact.add(ci);
          score += 100 - dist / p;
        });
        if (score > bestGridScore) {
          bestGridScore = score;
          positions = grid;
          pitch = p;
        }
       }
       }
      }
    });
    // closest pairs first, so one contact cannot steal
    // another contact's layout position
    const pairs = [];
    contacts.forEach((c, ci) => {
      positions.forEach((pos, pi) => {
        const dist = Math.hypot(c.cx - pos.x, c.cy - pos.y);
        if (dist < pitch * 1.0) pairs.push({ ci, pi, dist });
      });
    });
    pairs.sort((a, b) => a.dist - b.dist);
    const usedPos = new Set();
    const usedContact = new Set();
    const matched = [];
    pairs.forEach(({ ci, pi }) => {
      if (usedPos.has(pi) || usedContact.has(ci)) return;
      usedPos.add(pi);
      usedContact.add(ci);
      matched.push(contacts[ci]);
    });
    if (usedContact.size < contacts.length) unmatchedContact = true;
    if (matched.length >= 6) {
      contacts.length = 0;
      contacts.push(...matched);
    }
  } else if (expectedPins > 0 && contacts.length > expectedPins) {
    const midCx = contacts.reduce((sum, c) => sum + c.cx, 0) / contacts.length;
    const midCy = contacts.reduce((sum, c) => sum + c.cy, 0) / contacts.length;
    contacts.sort(
      (a, b) =>
        Math.hypot(a.cx - midCx, a.cy - midCy) -
        Math.hypot(b.cx - midCx, b.cy - midCy)
    );
    contacts.length = expectedPins;
  }
  contacts.sort(
    (a, b) => Math.round(a.cy / 36) - Math.round(b.cy / 36) || a.cx - b.cx
  );
  const zoneOf = (c) => {
    const col = c.cx < box.x0 + (box.x1 - box.x0) / 3 ? "left"
      : c.cx > box.x0 + ((box.x1 - box.x0) * 2) / 3 ? "right" : "centre";
    const row = c.cy < box.y0 + (box.y1 - box.y0) / 3 ? "top"
      : c.cy > box.y0 + ((box.y1 - box.y0) * 2) / 3 ? "bottom" : "middle";
    return row === "middle" && col === "centre" ? "centre" : `${row}-${col}`;
  };
  // small dots only, no P1/P2 labels
  const contactList = contacts.map((c) => ({
    kind: c.kind,
    x: c.cx / W,
    y: c.cy / H,
    zone: zoneOf(c),
  }));
  const pinCount = contacts.filter((c) => c.kind === "pin").length;
  const socketCount = contacts.length - pinCount;

  // shell clean check, left and right side
  const shellSide = (x0, x1) => {
    const y1 = box.y0 + (box.y1 - box.y0) * 0.72;
    let n = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    for (let y = box.y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 4;
        sumR += data[i];
        sumG += data[i + 1];
        sumB += data[i + 2];
        n++;
      }
    }
    if (!n) return { spotRatio: 0, status: "review", label: "Check" };
    const mean = [sumR / n, sumG / n, sumB / n];
    let spots = 0;
    for (let y = box.y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 4;
        const diff =
          Math.abs(data[i] - mean[0]) +
          Math.abs(data[i + 1] - mean[1]) +
          Math.abs(data[i + 2] - mean[2]);
        if (diff > 110) spots++;
      }
    }
    const spotRatio = spots / n;
    return {
      spotRatio,
      status: spotRatio < 0.12 ? "pass" : "review",
      label: spotRatio < 0.12 ? "Clean" : spotRatio < 0.3 ? "Check" : "Dirty",
    };
  };
  const shellBand = Math.max(6, Math.round((box.x1 - box.x0) * 0.16));
  const shellLeft = shellSide(box.x0, box.x0 + shellBand);
  const shellRight = shellSide(box.x1 - shellBand, box.x1);
  if (coverage > 0.8) {
    [shellLeft, shellRight].forEach((side) => {
      if (side.label === "Dirty") side.label = "Check";
    });
  }

  const lowLight = brightness < 30;
  const blurry = edgeDensity < 0.005;
  const checks = [];

  // 1. part found / framing
  if (coverage < 0.05) {
    checks.push({
      id: "part", name: "Part identification", status: "fail", confidence: 71,
      detail: "No clear part found. Move the part into the centre of the frame.",
    });
  } else if (lowLight || blurry) {
    checks.push({
      id: "part", name: "Part identification", status: "review", confidence: 74,
      detail: lowLight
        ? "Part found, but the image is dark. Add light and capture again."
        : "Part found, but the image looks soft. Hold steady and refocus.",
    });
  } else {
    checks.push({
      id: "part", name: "Part identification", status: "pass",
      confidence: clamp(82 + pct(coverage) / 4, 82, 97),
      detail: `${part.name} framed in view. Part covers ${pct(coverage)}% of the image.`,
    });
  }

  // 2. pin / socket count and positions
  const expected = Number(expectedPins) || 0;
  const countStatus =
    contacts.length === 0 ? "review"
      : expected && contacts.length !== expected ? "review" : "pass";
  checks.push({
    id: "contacts", name: "Pins / contacts found", status: countStatus,
    confidence: contacts.length ? 84 : 62,
    detail:
      contacts.length === 0
        ? "No pins or sockets could be picked out. Move closer, straighten the angle and add light."
        : `${contacts.length} contacts detected in total, marked with small dots on the image.` +
          (expected
            ? contacts.length === expected
              ? ` Matches the expected ${expected}.`
              : ` Expected ${expected} - check for a missing, extra or hidden contact.`
            : " Set the expected pin count in Job setup to check for missing contacts."),
  });

  // 3. pin / contact alignment
  const alignStatus = symmetry > 0.72 ? "pass" : "review";
  checks.push({
    id: "pins", name: "Pin / contact alignment", status: alignStatus,
    confidence: clamp(58 + pct(symmetry) / 2.4, 60, 96),
    detail:
      alignStatus === "pass"
        ? "Contacts look even and aligned. No bent pin pattern seen."
        : "Contact pattern looks uneven. Check the photo angle first, then look for a bent or pushed-back pin.",
  });

  // 4. socket seating / centre detail
  const seatStatus =
    centerEdgeDensity > 0.02 && centerEdgeDensity < 0.45 ? "pass"
      : "review";
  checks.push({
    id: "socket", name: "Socket seating", status: seatStatus,
    confidence: seatStatus === "pass" ? 89 : 72,
    detail:
      seatStatus === "pass"
        ? "Socket openings and centre detail are clear and seated."
        : "Centre detail is not clear. Confirm every socket is fully seated.",
  });

  // 5. epoxy level
  let epoxyLevel = "N/A";
  if (!part.epoxy) {
    checks.push({
      id: "epoxy", name: "Epoxy level", status: "pass", confidence: 95,
      detail: "Epoxy is not used on this part type.",
    });
  } else {
    const low = 0.035 * (settings.epoxySensitivity / 5);
    const high = 0.14 - (settings.epoxySensitivity - 5) * 0.012;
    if (epoxyRatio < 0.012 || coverage > 0.8) epoxyLevel = "Not visible";
    else if (epoxyRatio < low) epoxyLevel = "Low";
    else if (epoxyRatio > high) epoxyLevel = "High";
    else epoxyLevel = "Normal";
    checks.push({
      id: "epoxy", name: "Epoxy level",
      status:
        epoxyLevel === "Normal" ? "pass"
          : epoxyLevel === "Low" ? "fail" : "review",
      confidence: epoxyLevel === "Normal" ? 91 : epoxyLevel === "Not visible" ? 76 : 86,
      detail:
        epoxyLevel === "Normal"
          ? "Epoxy fill looks even and within the normal band."
          : epoxyLevel === "High"
            ? "High epoxy. Excess material is spreading outside the seal area."
            : epoxyLevel === "Low"
              ? "Low epoxy. Seal area is not fully covered - voids are likely."
              : "Epoxy seal is not clearly visible in this photo. Frame the seal area, or check it by eye if the epoxy is not amber.",
    });
  }

  // 6. FOD
  const fodStatus =
    fodBoxes.length >= 2 ? "fail"
      : fodBoxes.length === 1 || coverage > 0.85 ? "review" : "pass";
  checks.push({
    id: "fod", name: "FOD check", status: fodStatus,
    confidence: fodBoxes.length === 0 ? 93 : 84,
    detail:
      fodBoxes.length === 0
        ? coverage > 0.85
          ? "Part fills the frame, so the area around it cannot be checked. Step back and capture again."
          : "No foreign object debris seen around the part."
        : `FOD detected in ${fodBoxes.length} area${fodBoxes.length > 1 ? "s" : ""}. Clean the area and inspect again.`,
  });

  // 7. shell cleanliness, both sides
  [
    ["shell-left", "Shell - left side", shellLeft],
    ["shell-right", "Shell - right side", shellRight],
  ].forEach(([id, name, side]) => {
    checks.push({
      id, name, status: side.status,
      confidence: side.status === "pass" ? 85 : 72,
      detail:
        side.label === "Clean"
          ? "Shell edge looks clean. No heavy dirt, smudge or scratch pattern seen."
          : side.label === "Check"
            ? "Some marks on the shell edge. Wipe it and check by eye before release."
            : "Shell edge looks dirty or marked. Clean the shell and inspect again.",
    });
  });

  // contact layout: two even rows for the selected profile.
  // bent or missing contact breaks the row pattern.
  let layoutOk = null;
  if (expectedPins >= 9 && contacts.length >= 6) {
    const sorted = [...contacts].sort((a, b) => a.cy - b.cy);
    const midY = (sorted[0].cy + sorted[sorted.length - 1].cy) / 2;
    const topRow = sorted.filter((c) => c.cy <= midY).sort((a, b) => a.cx - b.cx);
    const bottomRow = sorted.filter((c) => c.cy > midY).sort((a, b) => a.cx - b.cx);
    const wantTop = Math.ceil(expectedPins / 2);
    const wantBottom = Math.floor(expectedPins / 2);
    const spacingBad = (row) => {
      if (row.length < 3) return false;
      const gaps = [];
      for (let i = 1; i < row.length; i++) gaps.push(row[i].cx - row[i - 1].cx);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      return gaps.some((g) => g < avg * 0.42 || g > avg * 1.9);
    };
    const rowsOk =
      contacts.length === expectedPins ||
      (Math.abs(topRow.length - wantTop) <= 1 &&
        Math.abs(bottomRow.length - wantBottom) <= 1);
    // spacing check runs even when count matches: 12 found with
    // one bent or shifted contact is not a good layout
    layoutOk =
      rowsOk &&
      !unmatchedContact &&
      !spacingBad(topRow) &&
      !spacingBad(bottomRow);
    checks.push({
      id: "layout", name: "Contact layout - two rows",
      status: layoutOk ? "pass" : "review",
      confidence: layoutOk ? 86 : 70,
      detail: layoutOk
        ? `Contacts sit in two even rows (${topRow.length} + ${bottomRow.length}). No bent or missing position seen.`
        : `Rows are ${topRow.length} + ${bottomRow.length}, expected ${wantTop} + ${wantBottom} with even spacing. Check for bent, missing or misaligned contact.`,
    });
  }

  // no part gate: no packed contact cluster means no part in photo
  const noPart = contacts.length < 3;
  if (noPart) {
    checks.unshift({
      id: "nopart", name: "Part detection",
      status: "review",
      confidence: 90,
      detail: "No part detected in this photo. Frame the connector face in good light and retake.",
    });
  }

  // 8. insert face, cracks or damage show as messy detail
  const face = {
    x0: Math.round(box.x0 + (box.x1 - box.x0) * 0.2),
    x1: Math.round(box.x0 + (box.x1 - box.x0) * 0.8),
    y0: Math.round(box.y0 + (box.y1 - box.y0) * 0.15),
    y1: Math.round(box.y0 + (box.y1 - box.y0) * 0.65),
  };
  let faceEdges = 0;
  let facePixels = 0;
  for (let y = face.y0; y < face.y1; y++) {
    for (let x = face.x0; x < face.x1 - 1; x++) {
      if (Math.abs(gray[y * W + x] - gray[y * W + x + 1]) > 42) faceEdges++;
      facePixels++;
    }
  }
  const faceRatio = facePixels ? faceEdges / facePixels : 0;
  checks.push({
    id: "insert", name: "Insert / face condition",
    status: faceRatio < 0.16 ? "pass" : "review",
    confidence: faceRatio < 0.16 ? 82 : 68,
    detail:
      faceRatio < 0.16
        ? "Insert face looks even. No crack or heavy damage pattern seen."
        : "Insert face looks uneven. Check by eye for cracks, flash or damage.",
  });

  // 9. mounting hardware on both ends, only for profiles with screws
  if (options.hardware) {
    const band = Math.max(5, Math.round((box.x1 - box.x0) * 0.09));
    const endDetail = (x0, x1) => {
      let edges = 0;
      let pixels = 0;
      const y0 = Math.round(box.y0 + (box.y1 - box.y0) * 0.25);
      const y1 = Math.round(box.y0 + (box.y1 - box.y0) * 0.75);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1 - 1; x++) {
          if (Math.abs(gray[y * W + x] - gray[y * W + x + 1]) > 36) edges++;
          pixels++;
        }
      }
      return pixels ? edges / pixels : 0;
    };
    const leftEnd = endDetail(box.x0, box.x0 + band);
    const rightEnd = endDetail(box.x1 - band, box.x1);
    const endsSeen = [leftEnd, rightEnd].filter((v) => v > 0.025).length;
    checks.push({
      id: "hardware", name: "Mounting hardware - both ends",
      status: endsSeen === 2 ? "pass" : "review",
      confidence: endsSeen === 2 ? 80 : 66,
      detail:
        endsSeen === 2
          ? "Hardware detail seen on both ends of the shell."
          : `Hardware detail clear on ${endsSeen} of 2 ends. Check both jackscrews are present and seated.`,
    });
  }

  // 10. wire colours, back side only
  if (options.side === "Back side") {
    const colours = new Set();
    const y0 = Math.round(box.y0 + (box.y1 - box.y0) * 0.7);
    for (let y = y0; y < box.y1; y++) {
      for (let x = box.x0; x < box.x1; x++) {
        const i = (y * W + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (max - min > 70 && max > 70) {
          // simple colour bucket
          colours.add(`${r > 128 ? 1 : 0}${g > 128 ? 1 : 0}${b > 128 ? 1 : 0}`);
        }
      }
    }
    checks.push({
      id: "wires", name: "Wire colours - back side",
      status: colours.size >= 3 ? "pass" : "review",
      confidence: colours.size >= 3 ? 78 : 64,
      detail:
        colours.size >= 3
          ? `${colours.size} wire colours seen at the back. Compare the order with the wiring code.`
          : "Wire colours are not clear in this photo. Frame the wire exit and compare with the wiring code by eye.",
    });
  }

  const result = checks.some((c) => c.status === "fail")
    ? "fail"
    : checks.some((c) => c.status === "review")
      ? "review"
      : "pass";
  checks.forEach((c) => {
    c.confidence = Math.round(c.confidence);
  });
  const confidence = Math.round(
    checks.reduce((s, c) => s + c.confidence, 0) / checks.length
  );

  // tight rectangle around the part only, background stays outside.
  // contacts mark the face, shell and epoxy sit around and below it.
  let tight = box;
  if (contacts.length >= 3) {
    const cx0 = Math.min(...contacts.map((c) => c.cx));
    const cx1 = Math.max(...contacts.map((c) => c.cx));
    const cy0 = Math.min(...contacts.map((c) => c.cy));
    const cy1 = Math.max(...contacts.map((c) => c.cy));
    const cw2 = Math.max(24, cx1 - cx0);
    const ch2 = Math.max(16, cy1 - cy0);
    tight = {
      x0: Math.max(0, cx0 - cw2 * 0.55 - 18),
      x1: Math.min(W, cx1 + cw2 * 0.55 + 18),
      y0: Math.max(0, cy0 - ch2 * 1.8 - 18),
      y1: Math.min(H, cy1 + ch2 * 3.4 + 24),
    };
  }
  const boxes = [
    { kind: "part", label: part.name, x: tight.x0 / W, y: tight.y0 / H, w: (tight.x1 - tight.x0) / W, h: (tight.y1 - tight.y0) / H },
  ];
  if (part.epoxy && epoxyBox && sealPoints.length > 40) {
    boxes.push({
      kind: "epoxy",
      label: `Epoxy: ${epoxyLevel}`,
      x: epoxyBox.x0 / W, y: epoxyBox.y0 / H,
      w: (epoxyBox.x1 - epoxyBox.x0) / W, h: (epoxyBox.y1 - epoxyBox.y0) / H,
    });
  }
  fodBoxes.forEach((b) => boxes.push({ kind: "fod", label: "FOD", ...b }));

  return {
    result,
    confidence,
    epoxyLevel,
    fodCount: fodBoxes.length,
    contacts: contactList,
    pinCount,
    socketCount,
    shell: { left: shellLeft.label, right: shellRight.label },
    noPart,
    layoutOk,
    checks,
    boxes,
    metrics: {
      brightness: Math.round(brightness),
      sharpness: pct(edgeDensity),
      coverage: pct(coverage),
      symmetry: pct(symmetry),
      goldBlobs: goldBlobs.length,
      goldCluster: goldCluster.length,
      contactsBeforeLayout,
    },
  };
}
