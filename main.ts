// Rubik's cube solver entry: Kociemba two-phase (kit baseline, MIT) run under
// the 12 view/mirror symmetries and under the inverse cube (its solution,
// inverted, solves this cube), keeping the shortest. Deterministic: node
// budgets only, never the clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase_final.mjs';
import { TRANSFORMS, transformCube, mapMovesBack, inverseCube, invMoves } from './sym.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budgets (tuned on the practice set; total ~40M nodes/cube).
const B0 = 2_000_000; // identity view safety net
const BA = 1_000_000; // per-symmetry stage A
const BB = 10_000_000; // per-symmetry deep pass
const DEEP_N = 3; // deep-pass best variants

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let best = null;
  const cands = [];
  const consider = (moves) => {
    if (!moves) return;
    if (best === null || moves.length < best.length) best = moves;
  };
  // Stage 0: identity view, guaranteed fallback.
  {
    const { moves } = solve(cube, { maxLength: 22, nodes: B0 });
    consider(moves);
    if (moves) cands.push({ ti: 0, len: moves.length });
  }
  // Stage A: the 12 view/mirror symmetries, small budget.
  const VARIANTS = [0, 3, 9, 10, 17, 18, 1, 2, 8, 11, 19, 16];
  for (const ti of VARIANTS) {
    if (ti === 0) continue;
    const t = TRANSFORMS[ti];
    const c2 = transformCube(cube, t);
    if (!c2) continue;
    const { moves } = solve(c2, { maxLength: 22, nodes: BA });
    if (moves) {
      const back = mapMovesBack(moves, t);
      consider(back);
      cands.push({ ti, len: back.length });
    }
  }
  // Stage B: deep pass on the best few symmetries.
  cands.sort((a, b) => a.len - b.len);
  const seen = new Set();
  for (const c of cands.slice(0, DEEP_N)) {
    if (seen.has(c.ti)) continue;
    seen.add(c.ti);
    const t = TRANSFORMS[c.ti];
    const c2 = transformCube(cube, t);
    if (!c2) continue;
    const { moves } = solve(c2, { maxLength: 22, nodes: BB });
    if (moves) consider(mapMovesBack(moves, t));
  }
  // Stage C: the inverse cube, 12 view/mirror symmetries, small budget.
  // A solution S of the inverse, inverted, solves this cube with the same length.
  {
    const ci = inverseCube(cube);
    for (const ti of VARIANTS) {
      const t = TRANSFORMS[ti];
      const c2 = transformCube(ci, t);
      if (!c2) continue;
      const { moves } = solve(c2, { maxLength: 22, nodes: BA });
      if (moves) consider(invMoves(mapMovesBack(moves, t)));
    }
  }
  // Verify the best solution solves the cube; fall back if it does not.
  let out = best ?? [];
  if (!cube.clone().apply(out).isSolved()) {
    const { moves } = solve(cube, { maxLength: 22, nodes: B0 });
    out = moves ?? [];
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), out.map(moveName).join(' ') + '\n');
}
