// sample connector drawing
// for trying the page without a real part

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// three small connectors in one photo, for multi part mode
function drawMultiple() {
  const canvas = document.createElement("canvas");
  canvas.width = 1260;
  canvas.height = 620;
  const ctx = canvas.getContext("2d");

  const bench = ctx.createLinearGradient(0, 0, 1260, 620);
  bench.addColorStop(0, "#1a2a44");
  bench.addColorStop(1, "#101c30");
  ctx.fillStyle = bench;
  ctx.fillRect(0, 0, 1260, 620);
  ctx.strokeStyle = "rgba(125,190,255,0.07)";
  for (let x = 0; x <= 1260; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 620); ctx.stroke();
  }
  for (let y = 0; y <= 620; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1260, y); ctx.stroke();
  }

  const onePart = (cx, epoxyKind, dirty) => {
    // cable
    ctx.fillStyle = "#22344f";
    roundRect(ctx, cx - 32, 380, 64, 170, 14);
    ctx.fill();
    // shell
    const shell = ctx.createLinearGradient(cx - 150, 150, cx + 150, 390);
    shell.addColorStop(0, "#41597c");
    shell.addColorStop(1, "#1d2f49");
    ctx.fillStyle = shell;
    roundRect(ctx, cx - 150, 150, 300, 240, 28);
    ctx.fill();
    ctx.strokeStyle = "rgba(160,210,255,0.5)";
    ctx.lineWidth = 2;
    roundRect(ctx, cx - 150, 150, 300, 240, 28);
    ctx.stroke();
    // face
    ctx.fillStyle = "#16263f";
    roundRect(ctx, cx - 118, 182, 236, 142, 18);
    ctx.fill();
    // pins and sockets
    for (let i = 0; i < 4; i++) {
      const x = cx - 75 + i * 50;
      ctx.fillStyle = "#d9a93f";
      ctx.beginPath(); ctx.arc(x, 222, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath(); ctx.arc(x - 4, 218, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0a1526";
      ctx.beginPath(); ctx.arc(x, 282, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#c8d6e8";
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, 282, 12, 0, Math.PI * 2); ctx.stroke();
    }
    // epoxy at cable entry
    const epoxy = (x, y, rx, ry) => {
      const g = ctx.createRadialGradient(x - rx / 3, y - ry / 3, 4, x, y, rx);
      g.addColorStop(0, "#e8a33d");
      g.addColorStop(1, "#7c4708");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    if (epoxyKind === "low") {
      epoxy(cx - 28, 378, 24, 9);
      epoxy(cx + 30, 382, 18, 7);
    } else {
      epoxy(cx, 380, 82, 24);
      epoxy(cx - 58, 386, 34, 14);
      epoxy(cx + 58, 386, 34, 14);
    }
    if (dirty) {
      ctx.fillStyle = "rgba(12,10,8,0.75)";
      [[cx - 132, 220], [cx - 138, 320], [cx + 132, 240], [cx + 138, 330]].forEach(
        ([x, y]) => {
          ctx.beginPath();
          ctx.ellipse(x, y, 20, 42, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      );
    }
  };

  onePart(225, "normal", false);
  onePart(630, "low", false);
  onePart(1035, "normal", true);

  // loose bits near the third part
  ctx.fillStyle = "#e8f2ff";
  [[842, 470], [880, 520], [1210, 480]].forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  return canvas;
}

export function drawDemoSample(kind) {
  if (kind === "multiple") return drawMultiple();
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");

  // bench mat
  const bench = ctx.createLinearGradient(0, 0, 960, 600);
  bench.addColorStop(0, "#1a2a44");
  bench.addColorStop(1, "#101c30");
  ctx.fillStyle = bench;
  ctx.fillRect(0, 0, 960, 600);
  ctx.strokeStyle = "rgba(125,190,255,0.07)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= 960; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 600); ctx.stroke();
  }
  for (let y = 0; y <= 600; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(960, y); ctx.stroke();
  }

  // cable coming in from the bottom
  ctx.fillStyle = "#22344f";
  roundRect(ctx, 438, 430, 84, 170, 18);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(452, 430, 10, 170);

  // connector housing
  const shell = ctx.createLinearGradient(280, 140, 680, 440);
  shell.addColorStop(0, "#41597c");
  shell.addColorStop(0.5, "#2c405f");
  shell.addColorStop(1, "#1d2f49");
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = shell;
  roundRect(ctx, 280, 140, 400, 300, 34);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = "rgba(160,210,255,0.5)";
  ctx.lineWidth = 2;
  roundRect(ctx, 280, 140, 400, 300, 34);
  ctx.stroke();

  // top latch
  ctx.fillStyle = "#354e70";
  roundRect(ctx, 408, 116, 144, 44, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(160,210,255,0.35)";
  roundRect(ctx, 408, 116, 144, 44, 12);
  ctx.stroke();

  // cavity face
  ctx.fillStyle = "#16263f";
  roundRect(ctx, 318, 178, 324, 190, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(125,190,255,0.28)";
  roundRect(ctx, 318, 178, 324, 190, 22);
  ctx.stroke();

  // pins (top row) and sockets (bottom row)
  const cols = 6;
  for (let i = 0; i < cols; i++) {
    const x = 362 + i * 47;
    // pin
    const pin = ctx.createRadialGradient(x - 4, 222, 2, x, 228, 15);
    pin.addColorStop(0, "#ffe9a8");
    pin.addColorStop(0.55, "#d9a93f");
    pin.addColorStop(1, "#8a6414");
    ctx.fillStyle = pin;
    ctx.beginPath(); ctx.arc(x, 228, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.arc(x - 4, 223, 3.4, 0, Math.PI * 2); ctx.fill();
    // socket
    ctx.fillStyle = "#0a1526";
    ctx.beginPath(); ctx.arc(x, 308, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#c8d6e8";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, 308, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#3d5a80";
    ctx.beginPath(); ctx.arc(x, 308, 5, 0, Math.PI * 2); ctx.fill();
  }

  // housing screws
  [[306, 166], [654, 166], [306, 414], [654, 414]].forEach(([x, y]) => {
    ctx.fillStyle = "#93a9c4";
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#42597a";
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.stroke();
  });

  // epoxy seal at the cable entry
  const epoxy = (x, y, rx, ry) => {
    const g = ctx.createRadialGradient(x - rx / 3, y - ry / 3, 4, x, y, rx);
    g.addColorStop(0, "#e8a33d");
    g.addColorStop(0.65, "#b96f16");
    g.addColorStop(1, "#7c4708");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  if (kind === "low-epoxy") {
    epoxy(438, 424, 30, 11);
    epoxy(522, 430, 22, 9);
    epoxy(480, 414, 17, 7);
  } else if (kind === "high-epoxy") {
    epoxy(480, 420, 150, 52);
    epoxy(372, 448, 72, 34);
    epoxy(592, 446, 78, 36);
    epoxy(480, 478, 58, 30);
    epoxy(332, 402, 44, 24);
    epoxy(630, 400, 46, 25);
  } else {
    // normal, even seal
    epoxy(480, 424, 104, 30);
    epoxy(404, 432, 44, 18);
    epoxy(556, 432, 44, 18);
  }

  if (kind === "dirty-shell") {
    // dirt smudges and scratches on both shell edges
    const smudge = (x, y, rx, ry) => {
      ctx.fillStyle = "rgba(12,10,8,0.72)";
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
      ctx.fill();
    };
    smudge(312, 220, 30, 52);
    smudge(300, 330, 24, 44);
    smudge(648, 240, 30, 56);
    smudge(656, 350, 22, 40);
    ctx.strokeStyle = "rgba(230,240,255,0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(292, 180);
    ctx.lineTo(330, 300);
    ctx.moveTo(668, 190);
    ctx.lineTo(632, 320);
    ctx.stroke();
    ctx.fillStyle = "rgba(20,16,10,0.8)";
    [[318, 270], [306, 386], [642, 300], [650, 180]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  if (kind === "fod") {
    // wire clipping, metal shavings and dust near the part
    ctx.strokeStyle = "#d7e5f5";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(120, 470);
    ctx.quadraticCurveTo(180, 420, 238, 478);
    ctx.stroke();
    ctx.strokeStyle = "#ffb340";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(742, 150);
    ctx.quadraticCurveTo(800, 196, 762, 248);
    ctx.stroke();
    const specks = [
      [150, 150], [188, 196], [128, 238], [790, 420], [836, 372],
      [768, 470], [210, 520], [820, 520], [96, 380], [876, 250],
    ];
    specks.forEach(([x, y], i) => {
      ctx.fillStyle = i % 2 ? "#e8f2ff" : "#0a1526";
      ctx.beginPath();
      ctx.arc(x, y, 8 + (i % 3) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffb340";
      ctx.fillRect(x + 13, y - 3, 20, 6);
    });
  }

  return canvas;
}
