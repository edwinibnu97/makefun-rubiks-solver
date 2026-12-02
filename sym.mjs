// Cube symmetries as facelet permutations (fresh code, written for this entry).
// A transform is a 3x3 signed-permutation matrix M (det +1 rotation, -1 mirror).
// Coordinates: x=R, y=U, z=F. Facelet (face f, row r, col c, 1-based) positions,
// verified against the kit cube model's corner/edge facelet tables.
import { Cube } from './cube.mjs';

const FACES = 'URFDLB';
// normal per face, and position of (r, c) per face
const NORM = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
function posOf(f, r, c) {
  switch (f) {
    case 0: return [c - 2, 1, r - 2];      // U
    case 1: return [1, 2 - r, 2 - c];      // R
    case 2: return [c - 2, 2 - r, 1];      // F
    case 3: return [c - 2, -1, 2 - r];     // D
    case 4: return [-1, 2 - r, c - 2];     // L
    default: return [2 - c, 2 - r, -1];    // B
  }
}
function rcOf(f, p) {
  switch (f) {
    case 0: return [p[2] + 2, p[0] + 2];   // U: r = z+2, c = x+2
    case 1: return [2 - p[1], 2 - p[2]];   // R: r = 2-y, c = 2-z
    case 2: return [2 - p[1], p[0] + 2];   // F: r = 2-y, c = x+2
    case 3: return [2 - p[2], p[0] + 2];   // D: r = 2-z, c = x+2
    case 4: return [2 - p[1], p[2] + 2];   // L: r = 2-y, c = z+2
    default: return [2 - p[1], 2 - p[0]];  // B: r = 2-y, c = 2-x
  }
}
const matVec = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
const key3 = (v) => v.join(',');

// All 48 signed-permutation matrices (24 rotations det +1, 24 mirrors det -1), fixed order.
function allMatrices() {
  const out = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) {
    for (let s = 0; s < 8; s++) {
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (let row = 0; row < 3; row++) M[row][p[row]] = (s >> row) & 1 ? -1 : 1;
      out.push(M);
    }
  }
  return out;
}

function det(M) {
  return M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1])
    - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0])
    + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
}

// Build one transform: facelet permutation + face map + determinant.
export function makeTransform(M) {
  const normalToFace = new Map(NORM.map((n, i) => [key3(n), i]));
  const perm = new Int16Array(54);
  const faceMap = new Int8Array(6); // old face -> new face
  for (let f = 0; f < 6; f++) faceMap[f] = normalToFace.get(key3(matVec(M, NORM[f])));
  for (let f = 0; f < 6; f++) {
    for (let r = 1; r <= 3; r++) {
      for (let c = 1; c <= 3; c++) {
        const i = f * 9 + (r - 1) * 3 + (c - 1);
        const p2 = matVec(M, posOf(f, r, c));
        const n2 = matVec(M, NORM[f]);
        const f2 = normalToFace.get(key3(n2));
        const [r2, c2] = rcOf(f2, p2);
        perm[i] = f2 * 9 + (r2 - 1) * 3 + (c2 - 1);
      }
    }
  }
  const invFace = new Int8Array(6);
  for (let f = 0; f < 6; f++) invFace[faceMap[f]] = f;
  return { M, perm, faceMap, invFace, det: det(M) };
}

export const TRANSFORMS = allMatrices().map(makeTransform);

// Cube as seen under transform t: facelets move to perm[i] AND their colour
// letter is renamed by faceMap (a whole-cube rotation relabels the faces;
// without the rename the centres land on the wrong faces and fromFacelets
// rejects the string).
export function transformCube(cube, t) {
  const s = cube.toFacelets();
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[t.perm[i]] = FACES[t.faceMap[FACES.indexOf(s[i])]];
  return Cube.fromFacelets(out.join(''));
}

// Map a solution (move numbers in the transformed frame) back to the original frame.
export function mapMovesBack(moves, t) {
  const out = [];
  for (const m of moves) {
    const face = (m / 3) | 0;
    const pow = m % 3;
    const f0 = t.invFace[face];
    const p0 = t.det === 1 ? pow : (pow === 1 ? 1 : 2 - pow);
    out.push(f0 * 3 + p0);
  }
  return out;
}

/** The inverse cube: the state whose solution, inverted, solves the original. */
export function inverseCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) { inv.cp[c.cp[i]] = i; inv.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[c.ep[i]] = i; inv.eo[c.ep[i]] = c.eo[i]; }
  return inv;
}

/** Invert a move list: reverse order, invert each move's power. */
export function invMoves(ms) {
  return ms.slice().reverse().map((m) => {
    const f = (m / 3) | 0;
    const p = m % 3;
    return f * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}
