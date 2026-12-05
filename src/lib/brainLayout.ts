// Deterministic 3D force layout for the local brain graph.
//
// Pure relaxation of BrainNode positions: linked nodes attract via a
// spring, every pair repels, and a weak pull toward the origin keeps
// disconnected components bounded. The brain center node (id "brain", or
// the first kind:"brain" node) is pinned at the origin. Initial positions
// come from the input, except coincident / zero / non-finite positions,
// which are replaced by a seeded spherical placement derived from the
// node id, plus a small seeded jitter otherwise. The FNV-1a hash below
// mirrors hash() in brain.ts. No clock, no unseeded randomness: the same
// nodes, links and options always produce bit-identical output.
import type { BrainLink, BrainNode } from "./brain";

export interface BrainLayoutOptions {
  /** Fixed number of relaxation iterations. Default 120, clamped to [0, 1000]. */
  iterations?: number;
  /** Seed for hash-based initial placement. Default "brain-layout". */
  seed?: string | number;
  /** Rest length for linked pairs. Default 110. */
  linkDistance?: number;
  /** Multiplier for pairwise repulsion. Default 1; 0 disables repulsion. */
  repulsionStrength?: number;
  /** Alias for repulsionStrength. */
  repulsion?: number;
  /** Multiplier for the link spring. Default 1; 0 disables attraction. */
  linkStrength?: number;
  /** Alias for linkStrength. */
  attraction?: number;
  /** Multiplier for the pull toward the origin. Default 1; 0 disables it. */
  gravity?: number;
}

export const DEFAULT_BRAIN_LAYOUT_ITERATIONS = 120;
export const DEFAULT_BRAIN_LAYOUT_LINK_DISTANCE = 110;

const DEFAULT_SEED = "brain-layout";
const MAX_ITERATIONS = 1000;
const BASE_GRAVITY = 0.12;
const EPSILON = 1e-9;

function hash01(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) / 4294967295;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function seededDirection(seed: string, id: string, salt: string): Vec3 {
  const theta = hash01(`${seed}|${id}|${salt}|theta`) * Math.PI * 2;
  const y = hash01(`${seed}|${id}|${salt}|y`) * 2 - 1;
  const xz = Math.sqrt(Math.max(0, 1 - y * y));
  return { x: Math.cos(theta) * xz, y, z: Math.sin(theta) * xz };
}

function fallbackDirection(seed: string, a: string, b: string): Vec3 {
  const dir = seededDirection(seed, `${a}->${b}`, "pair");
  const len = Math.sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z);
  if (len <= 0 || !Number.isFinite(len)) return { x: 1, y: 0, z: 0 };
  return { x: dir.x / len, y: dir.y / len, z: dir.z / len };
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function positiveOrDefault(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function nonNegativeOrUndefined(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function resolveIterations(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_BRAIN_LAYOUT_ITERATIONS;
  return Math.min(MAX_ITERATIONS, Math.max(0, Math.floor(value)));
}

/**
 * Relax a brain graph into a deterministic 3D layout.
 *
 * Returns new node objects in the same order with the same
 * id/label/kind/meta; only x/y/z change. Inputs are not mutated.
 */
export function layoutBrainGraph(
  nodes: BrainNode[],
  links: BrainLink[],
  opts?: BrainLayoutOptions,
): BrainNode[] {
  if (nodes.length === 0) return [];

  const iterations = resolveIterations(opts?.iterations);
  const seed = String(opts?.seed ?? DEFAULT_SEED);
  const linkDistance = positiveOrDefault(opts?.linkDistance, DEFAULT_BRAIN_LAYOUT_LINK_DISTANCE);
  const repulsionMultiplier =
    nonNegativeOrUndefined(opts?.repulsionStrength) ?? nonNegativeOrUndefined(opts?.repulsion) ?? 1;
  const linkMultiplier =
    nonNegativeOrUndefined(opts?.linkStrength) ?? nonNegativeOrUndefined(opts?.attraction) ?? 1;
  const gravityMultiplier = nonNegativeOrUndefined(opts?.gravity) ?? 1;

  // The brain center stays at the origin.
  let centerIndex = nodes.findIndex((n) => n.id === "brain");
  if (centerIndex < 0) centerIndex = nodes.findIndex((n) => n.kind === "brain");

  // --- Initial positions -------------------------------------------------
  const sanitized: Vec3[] = nodes.map((n) => ({
    x: finiteOrZero(n.x),
    y: finiteOrZero(n.y),
    z: finiteOrZero(n.z),
  }));
  const initialRadius = linkDistance * (1 + 0.35 * Math.sqrt(Math.max(0, nodes.length - 2)));
  const jitterScale = linkDistance * 0.04;

  const positions: Vec3[] = nodes.map((node, i) => {
    if (i === centerIndex) return { x: 0, y: 0, z: 0 };
    const p = sanitized[i];
    const allFinite = Number.isFinite(node.x) && Number.isFinite(node.y) && Number.isFinite(node.z);
    const isZero = p.x === 0 && p.y === 0 && p.z === 0;
    const isCoincident = sanitized.some(
      (other, j) => j !== i && other.x === p.x && other.y === p.y && other.z === p.z,
    );
    if (!allFinite || isZero || isCoincident) {
      const dir = seededDirection(seed, node.id, "init");
      const radius =
        initialRadius * (0.72 + 0.56 * hash01(`${seed}|${node.id}|radius`));
      return { x: dir.x * radius, y: dir.y * radius, z: dir.z * radius };
    }
    return {
      x: p.x + (hash01(`${seed}|${node.id}|jx`) - 0.5) * 2 * jitterScale,
      y: p.y + (hash01(`${seed}|${node.id}|jy`) - 0.5) * 2 * jitterScale,
      z: p.z + (hash01(`${seed}|${node.id}|jz`) - 0.5) * 2 * jitterScale,
    };
  });

  if (iterations === 0) {
    return nodes.map((node, i) => ({ ...node, x: positions[i].x, y: positions[i].y, z: positions[i].z }));
  }
  // A single node needs no special case: the general loop applies only the
  // origin pull to it, which centers it (or pins it, if it is the center).

  // --- Links: resolve to index pairs, drop dangling/self links, dedupe ---
  const indexById = new Map<string, number>();
  nodes.forEach((node, i) => {
    if (!indexById.has(node.id)) indexById.set(node.id, i);
  });
  const linkSeen = new Set<string>();
  const linkPairs: Array<[number, number]> = [];
  for (const link of links) {
    const a = indexById.get(link.source);
    const b = indexById.get(link.target);
    if (a === undefined || b === undefined || a === b) continue;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = `${lo}:${hi}`;
    if (linkSeen.has(key)) continue;
    linkSeen.add(key);
    linkPairs.push([lo, hi]);
  }
  linkPairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);

  // --- Force relaxation (Fruchterman-Reingold style, 3D) -----------------
  const k = linkDistance;
  const gravityCoeff = BASE_GRAVITY * gravityMultiplier;
  const forces: Vec3[] = positions.map(() => ({ x: 0, y: 0, z: 0 }));

  for (let iter = 0; iter < iterations; iter++) {
    for (const force of forces) {
      force.x = 0;
      force.y = 0;
      force.z = 0;
    }

    // Pairwise repulsion between every pair of nodes.
    if (repulsionMultiplier > 0) {
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          const a = positions[i];
          const b = positions[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let dz = a.z - b.z;
          let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist < 1e-6) {
            const dir = fallbackDirection(seed, nodes[i].id, nodes[j].id);
            dx = dir.x * 0.01;
            dy = dir.y * 0.01;
            dz = dir.z * 0.01;
            dist = 0.01;
          }
          const magnitude = (repulsionMultiplier * k * k) / dist;
          const ux = (dx / dist) * magnitude;
          const uy = (dy / dist) * magnitude;
          const uz = (dz / dist) * magnitude;
          forces[i].x += ux;
          forces[i].y += uy;
          forces[i].z += uz;
          forces[j].x -= ux;
          forces[j].y -= uy;
          forces[j].z -= uz;
        }
      }
    }

    // Spring attraction along links: magnitude d^2 / k, so a linked pair
    // rests near d == k where spring and repulsion cancel.
    if (linkMultiplier > 0) {
      for (const [i, j] of linkPairs) {
        const a = positions[i];
        const b = positions[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dz = b.z - a.z;
        let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 1e-6) {
          const dir = fallbackDirection(seed, nodes[i].id, nodes[j].id);
          dx = dir.x * 0.01;
          dy = dir.y * 0.01;
          dz = dir.z * 0.01;
          dist = 0.01;
        }
        const magnitude = (linkMultiplier * dist * dist) / k;
        const ux = (dx / dist) * magnitude;
        const uy = (dy / dist) * magnitude;
        const uz = (dz / dist) * magnitude;
        forces[i].x += ux;
        forces[i].y += uy;
        forces[i].z += uz;
        forces[j].x -= ux;
        forces[j].y -= uy;
        forces[j].z -= uz;
      }
    }

    // Weak pull toward the origin keeps disconnected components bounded.
    if (gravityCoeff > 0) {
      for (let i = 0; i < positions.length; i++) {
        if (i === centerIndex) continue;
        forces[i].x -= gravityCoeff * positions[i].x;
        forces[i].y -= gravityCoeff * positions[i].y;
        forces[i].z -= gravityCoeff * positions[i].z;
      }
    }

    // Apply displacement capped by a linearly cooling temperature.
    const temperature = k * 0.55 * (1 - iter / iterations) + EPSILON;
    for (let i = 0; i < positions.length; i++) {
      if (i === centerIndex) continue;
      const force = forces[i];
      const len = Math.sqrt(force.x * force.x + force.y * force.y + force.z * force.z);
      if (len <= EPSILON || !Number.isFinite(len)) continue;
      const step = Math.min(len, temperature);
      positions[i].x += (force.x / len) * step;
      positions[i].y += (force.y / len) * step;
      positions[i].z += (force.z / len) * step;
    }
  }

  return nodes.map((node, i) => {
    const p = i === centerIndex ? { x: 0, y: 0, z: 0 } : positions[i];
    return { ...node, x: p.x, y: p.y, z: p.z };
  });
}
