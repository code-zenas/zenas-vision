// Browser based image checks for the inspection station.
// This is a prototype assistant: it measures the captured image
// (part area, symmetry, epoxy colour area, debris spots) and the
// operator always makes the final call.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pct = (v) => Math.round(v * 100);

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

export function analyzeImage(canvas, part, settings) {
  const W = 360;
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
  let darkInside = 0;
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
      if (diff > 95) {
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
        if (gray[i] < 34) darkInside++;
      }
    }
  }

  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  // Part box from dense rows/columns, so loose debris in the corners
  // does not stretch the box and hide itself.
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
  const darkRatio = centerCount ? darkInside / centerCount : 0;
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

  // 2. pin / contact alignment
  const alignStatus = symmetry > 0.72 ? "pass" : "review";
  checks.push({
    id: "pins", name: "Pin / contact alignment", status: alignStatus,
    confidence: clamp(58 + pct(symmetry) / 2.4, 60, 96),
    detail:
      alignStatus === "pass"
        ? "Contacts look even and aligned. No bent pin pattern seen."
        : "Contact pattern looks uneven. Check the photo angle first, then look for a bent or pushed-back pin.",
  });

  // 3. socket seating / centre detail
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

  // 4. epoxy level
  let epoxyLevel = "N/A";
  if (!part.epoxy) {
    checks.push({
      id: "epoxy", name: "Epoxy level", status: "pass", confidence: 95,
      detail: "Epoxy is not used on this part type.",
    });
  } else {
    const low = 0.035 * (settings.epoxySensitivity / 5);
    const high = 0.14 - (settings.epoxySensitivity - 5) * 0.012;
    if (epoxyRatio < 0.004 || coverage > 0.8) epoxyLevel = "Not visible";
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

  // 5. FOD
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

  // 6. surface condition
  const surfStatus = darkRatio > 0.88 ? "review" : "pass";
  checks.push({
    id: "surface", name: "Surface condition", status: surfStatus,
    confidence: surfStatus === "pass" ? 88 : 70,
    detail:
      surfStatus === "pass"
        ? "No heavy contamination, cracks or damage pattern seen."
        : "Dark areas on the part. Check for contamination or damage.",
  });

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

  const boxes = [
    { kind: "part", label: part.name, x: box.x0 / W, y: box.y0 / H, w: (box.x1 - box.x0) / W, h: (box.y1 - box.y0) / H },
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
    checks,
    boxes,
    metrics: {
      brightness: Math.round(brightness),
      sharpness: pct(edgeDensity),
      coverage: pct(coverage),
      symmetry: pct(symmetry),
    },
  };
}
