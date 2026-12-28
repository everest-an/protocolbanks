/**
 * Pure rules for strategy definitions: slug/URL rules, visibility, ownership,
 * fork eligibility and public owner labels. Kept free of database and Node-only
 * imports so the same rules can be shared by API routes, pages, tests and
 * client components (type-only imports are erased at build time).
 */

export const STRATEGY_VISIBILITIES = ["private", "unlisted", "public"] as const
export type StrategyVisibility = (typeof STRATEGY_VISIBILITIES)[number]

export const STRATEGY_VISIBILITY_LABELS: Record<StrategyVisibility, string> = {
  private: "Private",
  unlisted: "Unlisted",
  public: "Public",
}

export function isStrategyVisibility(value: unknown): value is StrategyVisibility {
  return typeof value === "string" && (STRATEGY_VISIBILITIES as readonly string[]).includes(value)
}

export function slugifyStrategyName(input: string): string {
  const slug = String(input ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "")
  return slug || "strategy"
}

export function strategyProfilePath(slug: string): string {
  return `/strategy/${slug}`
}

export interface DefinitionContentSnapshot {
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: unknown
  tags: string[]
}

/** Key-order-independent JSON, used to detect real parameter changes. */
export function stableDefinitionJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableDefinitionJson).join(",")}]`
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableDefinitionJson(record[key])}`).join(",")}}`
  }
  return JSON.stringify(value ?? null)
}

/**
 * True when an edit changes strategy content (which bumps the definition
 * version and writes a revision). Visibility-only edits do not bump versions.
 */
export function definitionContentChanged(
  current: DefinitionContentSnapshot,
  next: DefinitionContentSnapshot,
): boolean {
  if (current.name !== next.name) return true
  if ((current.summary ?? null) !== (next.summary ?? null)) return true
  if ((current.thesis ?? null) !== (next.thesis ?? null)) return true
  if (current.family !== next.family) return true
  if ((current.tags ?? []).join("\u0000") !== (next.tags ?? []).join("\u0000")) return true
  return stableDefinitionJson(current.params) !== stableDefinitionJson(next.params)
}

function fnv1a(input: string, seed: number): string {
  let hash = seed >>> 0
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, "0")
}

/**
 * Public display name for a strategy owner. Platform seats show as
 * "ProtocolBANKS"; any wallet is reduced to a stable pseudonym so profile pages
 * and exports never publish a wallet address.
 */
export function strategyOwnerLabel(ownerAddress: string): string {
  const owner = String(ownerAddress ?? "").trim().toLowerCase()
  if (owner === "platform") return "ProtocolBANKS"
  const digest = `${fnv1a(`protocolbanks-strategy-owner:${owner}`, 0x811c9dc5)}${fnv1a(
    `protocolbanks-strategy-owner-2:${owner}`,
    0x9e3779b9,
  )}`
  return `Builder ${digest.slice(0, 6)}`
}

export interface DefinitionAccessShape {
  owner_address: string
  visibility: string
  status: string
}

export function isDefinitionOwner(
  definition: Pick<DefinitionAccessShape, "owner_address">,
  viewerAddress: string | null | undefined,
): boolean {
  if (!viewerAddress) return false
  return definition.owner_address.toLowerCase() === viewerAddress.toLowerCase()
}

/** Private definitions are visible only to their owner; archived ones are hidden. */
export function canViewDefinition(
  definition: DefinitionAccessShape,
  viewerAddress?: string | null,
): boolean {
  if (isDefinitionOwner(definition, viewerAddress)) return true
  if (definition.status !== "active") return false
  return definition.visibility === "public" || definition.visibility === "unlisted"
}

export function canEditDefinition(
  definition: Pick<DefinitionAccessShape, "owner_address">,
  viewerAddress: string | null | undefined,
): boolean {
  return isDefinitionOwner(definition, viewerAddress)
}

export function canForkDefinition(
  definition: DefinitionAccessShape,
  viewerAddress: string | null | undefined,
): { allowed: boolean; reason: string | null } {
  if (!viewerAddress) return { allowed: false, reason: "Sign in to fork a strategy" }
  if (isDefinitionOwner(definition, viewerAddress)) {
    return { allowed: false, reason: "You already own this strategy" }
  }
  if (definition.status !== "active") {
    return { allowed: false, reason: "Only active strategies can be forked" }
  }
  if (definition.visibility !== "public") {
    return { allowed: false, reason: "Only public strategies can be forked" }
  }
  return { allowed: true, reason: null }
}

function cloneParams(params: unknown): Record<string, unknown> {
  if (!params || typeof params !== "object" || Array.isArray(params)) return {}
  return JSON.parse(JSON.stringify(params)) as Record<string, unknown>
}

export interface ForkSourceShape extends DefinitionAccessShape {
  id: string
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: unknown
  tags: string[]
}

export interface ForkDraft {
  owner_address: string
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: Record<string, unknown>
  tags: string[]
  source: "fork"
  visibility: "private"
  status: "active"
  version: 1
  forked_from_id: string
}

/**
 * Build the owner's private copy of a public strategy. The copy is a
 * definition only: it starts private, at version 1 and with no deployment.
 */
export function buildForkDraft(source: ForkSourceShape, viewerAddress: string): ForkDraft {
  const suffix = " (fork)"
  const baseName = source.name.length + suffix.length > 80 ? source.name.slice(0, 80 - suffix.length).trimEnd() : source.name
  return {
    owner_address: viewerAddress.toLowerCase(),
    name: `${baseName}${suffix}`,
    summary: source.summary,
    thesis: source.thesis,
    family: source.family,
    params: cloneParams(source.params),
    tags: [...(source.tags ?? [])],
    source: "fork",
    visibility: "private",
    status: "active",
    version: 1,
    forked_from_id: source.id,
  }
}

