// =========================================================
// Minimal Standard QR Code Generator (Version 3-L, Byte Mode)
// Generates real scannable SVG QR codes offline
// =========================================================

(function () {
  const SIZE = 29;
  const DATA_CODEWORDS = 55;
  const EC_CODEWORDS = 15;

  // GF(256) lookup tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEc(data, ecCount) {
    const gen = rsGenerator(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecCount - 1] = 0;
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  function encodeBytes(text) {
    const bytes = new TextEncoder().encode(text).slice(0, 53);
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    bytes.forEach((b) => pushBits(b, 8));

    const maxBits = DATA_CODEWORDS * 8;
    const term = Math.min(4, maxBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = new Uint8Array(DATA_CODEWORDS);
    let idx = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
      codewords[idx++] = byte;
    }

    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (idx < DATA_CODEWORDS) {
      codewords[idx++] = pads[padIdx++ % 2];
    }

    const ec = rsComputeEc(codewords, EC_CODEWORDS);
    const all = new Uint8Array(DATA_CODEWORDS + EC_CODEWORDS);
    all.set(codewords, 0);
    all.set(ec, DATA_CODEWORDS);
    return all;
  }

  function formatBch(mask) {
    // EC Level L = 0b01
    const data = (0b01 << 3) | mask;
    let rem = data << 10;
    for (let i = 4; i >= 0; i--) {
      if ((rem >> (i + 10)) & 1) {
        rem ^= 0x537 << i;
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function createMatrix() {
    const m = Array.from({ length: SIZE }, () => new Int8Array(SIZE).fill(-1));
    const fixed = Array.from({ length: SIZE }, () => new Uint8Array(SIZE));

    const setFixed = (r, c, v) => {
      m[r][c] = v ? 1 : 0;
      fixed[r][c] = 1;
    };

    const drawFinder = (top, left) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = top + r;
          const cc = left + c;
          if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) continue;
          const on =
            r >= 0 &&
            r <= 6 &&
            c >= 0 &&
            c <= 6 &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setFixed(rr, cc, on);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, SIZE - 7);
    drawFinder(SIZE - 7, 0);

    // Alignment pattern at (22, 22)
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const on = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
        setFixed(22 + r, 22 + c, on);
      }
    }

    // Timing patterns
    for (let i = 8; i < SIZE - 8; i++) {
      setFixed(6, i, i % 2 === 0);
      setFixed(i, 6, i % 2 === 0);
    }

    // Dark module & reserve format areas
    setFixed(SIZE - 8, 8, true);
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        fixed[8][i] = 1;
        fixed[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      fixed[8][SIZE - 1 - i] = 1;
      if (i < 7) fixed[SIZE - 1 - i][8] = 1;
    }

    return { m, fixed };
  }

  function applyMaskAndFormat(base, codewords, maskId) {
    const m = base.m.map((row) => Int8Array.from(row));
    const fixed = base.fixed;

    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;

    for (let col = SIZE - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < SIZE; step++) {
        const r = upward ? SIZE - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (fixed[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          const flip =
            maskId === 0 ? (r + c) % 2 === 0 :
            maskId === 1 ? r % 2 === 0 :
            maskId === 2 ? c % 3 === 0 :
            maskId === 3 ? (r + c) % 3 === 0 :
            maskId === 4 ? (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0 :
            maskId === 5 ? ((r * c) % 2 + (r * c) % 3) === 0 :
            maskId === 6 ? (((r * c) % 2 + (r * c) % 3) % 2) === 0 :
            (((r + c) % 2 + (r * c) % 3) % 2) === 0;
          m[r][c] = flip ? bit ^ 1 : bit;
        }
      }
      upward = !upward;
    }

    const fmt = formatBch(maskId);
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      if (i < 6) m[i][8] = bit;
      else if (i < 8) m[i + 1][8] = bit;
      else m[SIZE - 15 + i][8] = bit;

      if (i < 8) m[8][SIZE - 1 - i] = bit;
      else if (i < 9) m[8][7] = bit;
      else m[8][14 - i] = bit;
    }
    return m;
  }

  function penaltyScore(m) {
    let score = 0;
    let dark = 0;

    for (let r = 0; r < SIZE; r++) {
      let runR = 1;
      let runC = 1;
      for (let c = 0; c < SIZE; c++) {
        if (m[r][c]) dark++;
        if (c > 0) {
          if (m[r][c] === m[r][c - 1]) runR++;
          else {
            if (runR >= 5) score += 3 + (runR - 5);
            runR = 1;
          }
          if (m[c][r] === m[c - 1][r]) runC++;
          else {
            if (runC >= 5) score += 3 + (runC - 5);
            runC = 1;
          }
        }
      }
      if (runR >= 5) score += 3 + (runR - 5);
      if (runC >= 5) score += 3 + (runC - 5);
    }

    for (let r = 0; r < SIZE - 1; r++) {
      for (let c = 0; c < SIZE - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) {
          score += 3;
        }
      }
    }

    const pct = (dark * 100) / (SIZE * SIZE);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  window.renderQrSvg = function renderQrSvg(text, label = "Pass verification QR code") {
    const codewords = encodeBytes(String(text || "AMI-PASS"));
    const base = createMatrix();
    let bestMatrix = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask++) {
      const candidate = applyMaskAndFormat(base, codewords, mask);
      const s = penaltyScore(candidate);
      if (s < bestScore) {
        bestScore = s;
        bestMatrix = candidate;
      }
    }

    const quiet = 2;
    const total = SIZE + quiet * 2;
    let paths = "";
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (bestMatrix[r][c]) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="88" height="88" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${paths}" fill="#1c1a1f"/></svg>`;
  };
})();
