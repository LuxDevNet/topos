// Canonical emitter registry. Owned by the orchestrator; add emitters here only.
import type { Emitter } from "./emit-contract.ts";
import { docsEmitter } from "./emit-docs.ts";
import { engineEmitter } from "./emit-engine.ts";
import { ludvigEmitter } from "./emit-ludvig.ts";
import { spineEmitter } from "./emit-spine.ts";

export const ALL_EMITTERS: Emitter[] = [
  docsEmitter,
  engineEmitter,
  ludvigEmitter,
  spineEmitter,
];
