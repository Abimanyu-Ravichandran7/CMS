/**
 * QR codes for printed documents (the verification link on certificates).
 *
 * Byte mode, error correction level M (about 15% of the symbol can be
 * damaged and still read), versions 1-40, ISO/IEC 18004. The mask is chosen
 * by the standard penalty rules, exactly as the python `qrcode` package does
 * (the old certificate generator used it); tests/qr.test.ts compares whole
 * symbols against it. No dependencies: PDFs draw the modules as vector
 * squares, sharp at any print size.
 */

export interface QrMatrix {
  /** Modules per side (version * 4 + 17), without the quiet zone. */
  size: number;
  version: number;
  mask: number;
  /** modules[row][col]: true = dark. */
  modules: boolean[][];
}

/* Per version, level M: [error-correction codewords per block, [[blocks, data codewords per block], ...]]. */
const BLOCKS_M: readonly (readonly [number, readonly (readonly [number, number])[]])[] = [
  [10, [[1, 16]]], // 1
  [16, [[1, 28]]], // 2
  [26, [[1, 44]]], // 3
  [18, [[2, 32]]], // 4
  [24, [[2, 43]]], // 5
  [16, [[4, 27]]], // 6
  [18, [[4, 31]]], // 7
  [22, [[2, 38], [2, 39]]], // 8
  [22, [[3, 36], [2, 37]]], // 9
  [26, [[4, 43], [1, 44]]], // 10
  [30, [[1, 50], [4, 51]]], // 11
  [22, [[6, 36], [2, 37]]], // 12
  [22, [[8, 37], [1, 38]]], // 13
  [24, [[4, 40], [5, 41]]], // 14
  [24, [[5, 41], [5, 42]]], // 15
  [28, [[7, 45], [3, 46]]], // 16
  [28, [[10, 46], [1, 47]]], // 17
  [26, [[9, 43], [4, 44]]], // 18
  [26, [[3, 44], [11, 45]]], // 19
  [26, [[3, 41], [13, 42]]], // 20
  [26, [[17, 42]]], // 21
  [28, [[17, 46]]], // 22
  [28, [[4, 47], [14, 48]]], // 23
  [28, [[6, 45], [14, 46]]], // 24
  [28, [[8, 47], [13, 48]]], // 25
  [28, [[19, 46], [4, 47]]], // 26
  [28, [[22, 45], [3, 46]]], // 27
  [28, [[3, 45], [23, 46]]], // 28
  [28, [[21, 45], [7, 46]]], // 29
  [28, [[19, 47], [10, 48]]], // 30
  [28, [[2, 46], [29, 47]]], // 31
  [28, [[10, 46], [23, 47]]], // 32
  [28, [[14, 46], [21, 47]]], // 33
  [28, [[14, 46], [23, 47]]], // 34
  [28, [[12, 47], [26, 48]]], // 35
  [28, [[6, 47], [34, 48]]], // 36
  [28, [[29, 46], [14, 47]]], // 37
  [28, [[13, 46], [32, 47]]], // 38
  [28, [[40, 47], [7, 48]]], // 39
  [28, [[18, 47], [31, 48]]], // 40
];

/* Alignment pattern centre coordinates per version. */
const ALIGNMENT: readonly (readonly number[])[] = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
  [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78],
  [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102],
  [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122],
  [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138],
  [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154],
  [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170],
];

/** Level M in the format information. */
const EC_LEVEL_M = 0;
const G15 = 0b10100110111;
const G15_MASK = 0b101010000010010;
const G18 = 0b1111100100101;

const dataCodewords = (version: number) => BLOCKS_M[version - 1]![1].reduce((sum, [count, data]) => sum + count * data, 0);
const countBits = (version: number) => (version < 10 ? 8 : 16);

/* ---------- Reed-Solomon over GF(256), polynomial 0x11d ---------- */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
}
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);

/** Generator polynomial (x - a^0)(x - a^1)...(x - a^(n-1)), highest power first, leading 1 dropped. */
function generator(n: number): number[] {
  let poly = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] = next[j]! ^ poly[j]!;
      next[j + 1] = next[j + 1]! ^ gfMul(poly[j]!, EXP[i]!);
    }
    poly = next;
  }
  return poly.slice(1);
}

function errorCorrection(data: number[], n: number): number[] {
  const gen = generator(n);
  const remainder = new Array<number>(n).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift()!;
    remainder.push(0);
    for (let i = 0; i < n; i++) remainder[i] = remainder[i]! ^ gfMul(gen[i]!, factor);
  }
  return remainder;
}

/* ---------- Data codewords ---------- */

function codewords(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4); // byte mode
  put(bytes.length, countBits(version));
  for (const b of bytes) put(b, 8);
  const limit = dataCodewords(version) * 8;
  for (let i = 0; i < 4 && bits.length < limit; i++) bits.push(0); // terminator
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((v, b) => (v << 1) | b, 0));
  for (let pad = 0; data.length < dataCodewords(version); pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);

  // Split into blocks, add error correction, interleave.
  const [ecPerBlock, groups] = BLOCKS_M[version - 1]!;
  const blocks: number[][] = [];
  let offset = 0;
  for (const [count, size] of groups) {
    for (let i = 0; i < count; i++) {
      blocks.push(data.slice(offset, offset + size));
      offset += size;
    }
  }
  const ec = blocks.map((block) => errorCorrection(block, ecPerBlock));
  const out: number[] = [];
  const longest = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < longest; i++) for (const block of blocks) if (i < block.length) out.push(block[i]!);
  for (let i = 0; i < ecPerBlock; i++) for (const block of ec) out.push(block[i]!);
  return out;
}

/* ---------- Matrix ---------- */

const MASKS: readonly ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r * c) % 3) + ((r + c) % 2)) % 2 === 0,
];

const digits = (n: number) => (n === 0 ? 0 : 32 - Math.clz32(n));
function bchRemainder(data: number, shift: number, g: number): number {
  let d = data << shift;
  while (digits(d) - digits(g) >= 0) d ^= g << (digits(d) - digits(g));
  return d;
}

/**
 * Builds the symbol with one mask. `test` leaves the format and version areas
 * (and the dark module) light, as the mask choice measures them.
 */
function build(version: number, data: number[], mask: number, test: boolean): boolean[][] {
  const size = version * 4 + 17;
  const m: (boolean | null)[][] = Array.from({ length: size }, () => new Array<boolean | null>(size).fill(null));

  const finder = (row: number, col: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const y = row + r;
        const x = col + c;
        if (y < 0 || y >= size || x < 0 || x >= size) continue;
        m[y]![x] =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      }
    }
  };
  finder(0, 0);
  finder(size - 7, 0);
  finder(0, size - 7);

  const centres = ALIGNMENT[version - 1]!;
  for (const row of centres) {
    for (const col of centres) {
      if (m[row]![col] !== null) continue; // under a finder pattern
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) m[row + r]![col + c] = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (m[i]![6] === null) m[i]![6] = i % 2 === 0;
    if (m[6]![i] === null) m[6]![i] = i % 2 === 0;
  }

  // Format information (level M + mask), twice.
  const formatData = (EC_LEVEL_M << 3) | mask;
  const format = ((formatData << 10) | bchRemainder(formatData, 10, G15)) ^ G15_MASK;
  for (let i = 0; i < 15; i++) {
    const dark = !test && ((format >> i) & 1) === 1;
    if (i < 6) m[i]![8] = dark;
    else if (i < 8) m[i + 1]![8] = dark;
    else m[size - 15 + i]![8] = dark;
  }
  for (let i = 0; i < 15; i++) {
    const dark = !test && ((format >> i) & 1) === 1;
    if (i < 8) m[8]![size - i - 1] = dark;
    else if (i < 9) m[8]![15 - i] = dark;
    else m[8]![15 - i - 1] = dark;
  }
  m[size - 8]![8] = !test; // the dark module

  // Version information (version 7 and up), twice.
  if (version >= 7) {
    const bits = (version << 12) | bchRemainder(version, 12, G18);
    for (let i = 0; i < 18; i++) {
      const dark = !test && ((bits >> i) & 1) === 1;
      m[Math.floor(i / 3)]![(i % 3) + size - 11] = dark;
      m[(i % 3) + size - 11]![Math.floor(i / 3)] = dark;
    }
  }

  // Data, in two-column zigzags from the bottom right, skipping the timing column.
  const maskFn = MASKS[mask]!;
  let row = size - 1;
  let step = -1;
  let byte = 0;
  let bit = 7;
  for (let right = size - 1; right > 0; right -= 2) {
    const col = right <= 6 ? right - 1 : right;
    for (;;) {
      for (const c of [col, col - 1]) {
        if (m[row]![c] !== null) continue;
        let dark = byte < data.length && ((data[byte]! >> bit) & 1) === 1;
        if (maskFn(row, c)) dark = !dark;
        m[row]![c] = dark;
        bit -= 1;
        if (bit < 0) {
          byte += 1;
          bit = 7;
        }
      }
      row += step;
      if (row < 0 || row >= size) {
        row -= step;
        step = -step;
        break;
      }
    }
  }
  return m as boolean[][];
}

/* ---------- Mask penalty (the standard four rules) ---------- */

function penalty(m: boolean[][]): number {
  const n = m.length;
  let points = 0;

  // 1. Runs of five or more of one colour, in rows and columns.
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < n; a++) {
      let previous = pass === 0 ? m[a]![0] : m[0]![a];
      let length = 0;
      for (let b = 0; b < n; b++) {
        const value = pass === 0 ? m[a]![b] : m[b]![a];
        if (value === previous) length += 1;
        else {
          if (length >= 5) points += length - 2;
          length = 1;
          previous = value;
        }
      }
      if (length >= 5) points += length - 2;
    }
  }

  // 2. Two-by-two blocks of one colour.
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r]![c];
      if (v === m[r]![c + 1] && v === m[r + 1]![c] && v === m[r + 1]![c + 1]) points += 3;
    }
  }

  // 3. Finder-like 1:1:3:1:1 patterns next to four light modules.
  const finderLike = (at: (i: number) => boolean) =>
    !at(1) && at(4) && !at(5) && at(6) && !at(9) &&
    ((at(0) && at(2) && at(3) && !at(7) && !at(8) && !at(10)) || (!at(0) && !at(2) && !at(3) && at(7) && at(8) && at(10)));
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n - 10; b++) {
      if (finderLike((i) => m[a]![b + i]!)) points += 40;
      if (finderLike((i) => m[b + i]![a]!)) points += 40;
    }
  }

  // 4. Balance of dark and light.
  let dark = 0;
  for (const row of m) for (const v of row) if (v) dark += 1;
  points += Math.floor(Math.abs((dark / (n * n)) * 100 - 50) / 5) * 10;
  return points;
}

/** Encodes text (UTF-8) as a QR code at level M. `mask` forces a mask pattern (tests). */
export function encodeQr(text: string, options: { mask?: number } = {}): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= 40 && 4 + countBits(version) + bytes.length * 8 > dataCodewords(version) * 8) version += 1;
  if (version > 40) throw new Error('Too much data for a QR code');
  const data = codewords(bytes, version);

  let mask = options.mask ?? -1;
  if (mask < 0) {
    let best = Infinity;
    for (let candidate = 0; candidate < 8; candidate++) {
      const points = penalty(build(version, data, candidate, true));
      if (points < best) {
        best = points;
        mask = candidate;
      }
    }
  }
  const modules = build(version, data, mask, false);
  return { size: modules.length, version, mask, modules };
}
