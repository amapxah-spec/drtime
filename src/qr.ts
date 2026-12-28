/**
 * Small, dependency-free QR Code Model 2 encoder (Version 1, Error Correction L).
 * It is intentionally limited to short booking references, never patient data.
 */
const QR_SIZE = 21;
const DATA_CODEWORDS = 19;
const ECC_CODEWORDS = 7;

function gfMultiply(left: number, right: number): number {
  let result = 0;
  let a = left;
  let b = right;
  while (b > 0) {
    if (b & 1) result ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11d;
    b >>>= 1;
  }
  return result;
}

function polynomialMultiply(left: number[], right: number[]): number[] {
  const result = new Array(left.length + right.length - 1).fill(0) as number[];
  left.forEach((a, i) => right.forEach((b, j) => { result[i + j] ^= gfMultiply(a, b); }));
  return result;
}

function reedSolomonGenerator(degree: number): number[] {
  let result = [1];
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    result = polynomialMultiply(result, [1, root]);
    root = gfMultiply(root, 2);
  }
  return result;
}

function reedSolomonRemainder(data: number[], degree: number): number[] {
  const generator = reedSolomonGenerator(degree);
  const remainder = new Array(degree).fill(0) as number[];
  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let i = 0; i < degree; i += 1) remainder[i] ^= gfMultiply(generator[i + 1], factor);
  }
  return remainder;
}

function bitLength(value: number): number {
  let length = 0;
  while (value !== 0) { length += 1; value >>>= 1; }
  return length;
}

function formatInformation(mask: number): number {
  // Error correction level L is binary 01.
  const data = (1 << 3) | mask;
  let remainder = data << 10;
  while (bitLength(remainder) - bitLength(0x537) >= 0) {
    remainder ^= 0x537 << (bitLength(remainder) - bitLength(0x537));
  }
  return ((data << 10) | remainder) ^ 0x5412;
}

function appendBits(target: number[], value: number, length: number): void {
  for (let i = length - 1; i >= 0; i -= 1) target.push((value >>> i) & 1);
}

function makeCodewords(text: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(text));
  // Version 1-L supports up to 17 byte-mode characters.
  if (bytes.length > 17) throw new Error('QR booking reference must be 17 bytes or fewer.');

  const bits: number[] = [];
  appendBits(bits, 0b0100, 4); // Byte mode
  appendBits(bits, bytes.length, 8);
  bytes.forEach((byte) => appendBits(bits, byte, 8));
  const capacity = DATA_CODEWORDS * 8;
  appendBits(bits, 0, Math.min(4, capacity - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  }
  let pad = 0;
  while (data.length < DATA_CODEWORDS) {
    data.push(pad % 2 === 0 ? 0xec : 0x11);
    pad += 1;
  }
  return [...data, ...reedSolomonRemainder(data, ECC_CODEWORDS)];
}

export function createBookingQrMatrix(value: string): boolean[][] {
  const codewords = makeCodewords(value);
  const bits = codewords.flatMap((byte) => Array.from({ length: 8 }, (_, index) => (byte >>> (7 - index)) & 1));
  const matrix: (boolean | null)[][] = Array.from({ length: QR_SIZE }, () => Array(QR_SIZE).fill(null));
  const reserved: boolean[][] = Array.from({ length: QR_SIZE }, () => Array(QR_SIZE).fill(false));

  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && y >= 0 && x < QR_SIZE && y < QR_SIZE) {
      matrix[y][x] = dark;
      reserved[y][x] = true;
    }
  };

  const drawFinder = (left: number, top: number) => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const x = left + dx;
        const y = top + dy;
        const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
        const dark = inside && (
          dx === 0 || dx === 6 || dy === 0 || dy === 6 ||
          (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)
        );
        setFunction(x, y, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(QR_SIZE - 7, 0);
  drawFinder(0, QR_SIZE - 7);

  // Timing patterns.
  for (let i = 8; i < QR_SIZE - 8; i += 1) {
    setFunction(i, 6, i % 2 === 0);
    setFunction(6, i, i % 2 === 0);
  }

  // Reserve and write both copies of the 15-bit format information.
  const format = formatInformation(0); // Mask pattern 0.
  for (let i = 0; i <= 5; i += 1) setFunction(i, 8, ((format >>> i) & 1) !== 0);
  setFunction(7, 8, ((format >>> 6) & 1) !== 0);
  setFunction(8, 8, ((format >>> 7) & 1) !== 0);
  setFunction(8, 7, ((format >>> 8) & 1) !== 0);
  for (let i = 9; i < 15; i += 1) setFunction(8, 14 - i, ((format >>> i) & 1) !== 0);

  for (let i = 0; i < 8; i += 1) setFunction(QR_SIZE - 1 - i, 8, ((format >>> i) & 1) !== 0);
  for (let i = 8; i < 15; i += 1) setFunction(8, QR_SIZE - 15 + i, ((format >>> i) & 1) !== 0);
  setFunction(8, QR_SIZE - 8, true); // Fixed dark module.

  // Place data in the standard two-column zig-zag, starting at bottom-right.
  let bitIndex = 0;
  let upward = true;
  for (let right = QR_SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < QR_SIZE; vertical += 1) {
      const y = upward ? QR_SIZE - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (reserved[y][x]) continue;
        let dark = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
        bitIndex += 1;
        // Mask pattern 0: (row + column) is even.
        if ((x + y) % 2 === 0) dark = !dark;
        matrix[y][x] = dark;
      }
    }
    upward = !upward;
  }

  return matrix.map((row) => row.map((cell) => Boolean(cell)));
}
