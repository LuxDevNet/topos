// Ethos: grants are the only source of runtime authority. Registry entries and
// plugin manifests only declare intent; a Grant must exist for a capability to
// be used. This module is deliberately dependency-light so it can be tested.
import { kvGet, kvSet } from "./storage";

export type EthosMode = "auto" | "approval" | "off" | "scheduled";
export type GrantMode = "granted" | "approval" | "denied";

export interface Grant {
  id: string;
  subject: string;
  capability: string;
  scope: string;
  mode: GrantMode;
}

export const DEFAULT_GRANTS: Grant[] = [
  { id: "builtin.agent", subject: "Agent", capability: "tool.call", scope: "workspace", mode: "granted" },
  { id: "builtin.canvas", subject: "Canvas", capability: "graph.run", scope: "workspace", mode: "approval" },
  { id: "builtin.extensions", subject: "Extensions", capability: "ui.adapt", scope: "surfaces", mode: "denied" },
  { id: "builtin.design.read", subject: "Design", capability: "design.read", scope: "surfaces", mode: "granted" },
  { id: "builtin.design.write", subject: "Design", capability: "design.write", scope: "surfaces", mode: "approval" },
];

export function loadGrants(): Grant[] {
  const g = kvGet<Grant[]>("grants.v1", DEFAULT_GRANTS);
  return Array.isArray(g) ? g : DEFAULT_GRANTS;
}

export function saveGrants(grants: Grant[]): void {
  kvSet("grants.v1", grants);
}

/** Find the most specific grant for a capability. Subject narrows a match. */
export function findGrant(grants: Grant[], capability: string, subject?: string): Grant | undefined {
  const matches = grants.filter((g) => g.capability === capability);
  if (!matches.length) return undefined;
  return (subject && matches.find((g) => g.subject === subject)) || matches[0];
}

export type Permission = "allow" | "approval" | "deny";

/**
 * Resolve authority. Missing grants never imply permission: a bare registry
 * declaration is intent only. `off`/`scheduled` modes cannot grant at runtime.
 */
export function canUse(capability: string | undefined, mode: string, grants: Grant[], subject?: string): Permission {
  if (!capability) return "allow";
  if (mode === "off" || mode === "scheduled") return "deny";
  const grant = findGrant(grants, capability, subject);
  if (grant) {
    if (grant.mode === "granted") return "allow";
    if (grant.mode === "approval" && mode !== "off") return "approval";
    return "deny";
  }
  // A capability with no grant is denied even in auto mode.
  return "deny";
}
