import { createHash, randomBytes } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import {
  buildForkDraft,
  canEditDefinition,
  canForkDefinition,
  canViewDefinition,
  definitionContentChanged,
  isDefinitionOwner,
  isStrategyVisibility,
  slugifyStrategyName,
  strategyOwnerLabel,
  strategyProfilePath,
  type StrategyVisibility,
} from "./definition-rules"
import { normalizeStrategyParams } from "./params"

/**
 * StrategyDefinition persistence: ownership, visibility, versioned content
 * revisions, fork creation and competition-seat backfill/sync. Forking and
 * editing definitions never create deployments or touch the ledger.
 */

export type StrategyDefinitionErrorCode =
  | "invalid"
  | "not_found"
  | "forbidden"
  | "not_forkable"
  | "conflict"

export class StrategyDefinitionError extends Error {
  readonly code: StrategyDefinitionErrorCode
  readonly status: number

  constructor(code: StrategyDefinitionErrorCode, message: string, status?: number) {
    super(message)
    this.name = "StrategyDefinitionError"
    this.code = code
    this.status =
      status ??
      (code === "not_found"
        ? 404
        : code === "forbidden"
          ? 403
          : code === "conflict"
            ? 409
            : 400)
  }
}

export interface StrategyDefinitionView {
  id: string
  slug: string
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: Record<string, unknown>
  tags: string[]
  source: string
  visibility: StrategyVisibility
  status: string
  version: number
  revisionCount: number
  ownerLabel: string
  isOwner: boolean
  forkedFrom: { id: string; slug: string; name: string } | null
  forks: number
  profileUrl: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface StrategyDefinitionRevisionView {
  version: number
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: Record<string, unknown>
  tags: string[]
  createdAt: string
}

export interface DefinitionRowLike {
  id: string
  slug: string
  owner_address: string
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: unknown
  tags: string[]
  source: string
  visibility: string
  status: string
  version: number
  forked_from_id: string | null
  competition_seat_id: string | null
  published_at: Date | null
  created_at: Date
  updated_at: Date
  forkedFrom?: { id: string; slug: string; name: string } | null
  _count?: { forks: number; revisions?: number }
}

function asParamsObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

/** Build the API/page view. `owner_address` is deliberately never exposed. */
export function toStrategyDefinitionView(
  row: DefinitionRowLike,
  viewerAddress?: string | null,
): StrategyDefinitionView {
  const visibility: StrategyVisibility = isStrategyVisibility(row.visibility)
    ? row.visibility
    : "private"
  const isOwner = isDefinitionOwner(row, viewerAddress)
  const weblink =
    row.status === "active" && (visibility === "public" || visibility === "unlisted")
      ? strategyProfilePath(row.slug)
      : null
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    thesis: row.thesis,
    family: row.family,
    params: asParamsObject(row.params),
    tags: row.tags ?? [],
    source: row.source,
    visibility,
    status: row.status,
    version: row.version,
    revisionCount: row._count?.revisions ?? 1,
    ownerLabel: strategyOwnerLabel(row.owner_address),
    isOwner,
    forkedFrom: row.forkedFrom
      ? { id: row.forkedFrom.id, slug: row.forkedFrom.slug, name: row.forkedFrom.name }
      : null,
    forks: row._count?.forks ?? 0,
    profileUrl: weblink,
    publishedAt: row.published_at ? row.published_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

const VIEW_INCLUDE = {
  forkedFrom: { select: { id: true, slug: true, name: true } },
  _count: { select: { forks: true, revisions: true } },
} as const

function cleanName(value: unknown): string {
  const name = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
  if (name.length < 2 || name.length > 80) {
    throw new StrategyDefinitionError("invalid", "Name must be between 2 and 80 characters")
  }
  return name
}

function cleanOptionalText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, max)
}

function cleanTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== "string") continue
    const tag = item.trim().toLowerCase().slice(0, 24)
    if (tag) seen.add(tag)
    if (seen.size >= 8) break
  }
  return [...seen]
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const baseSlug = slugifyStrategyName(base)
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`
    const existing = await prisma.strategyDefinition.findUnique({
      where: { slug: candidate },
      select: { id: true },
    })
    if (!existing || existing.id === excludeId) return candidate
  }
  return `${baseSlug}-${randomBytes(3).toString("hex")}`
}

export interface CreateStrategyDefinitionInput {
  name: string
  summary?: string | null
  thesis?: string | null
  family: string
  params: Record<string, unknown>
  tags?: string[]
  visibility?: string
}

export async function createStrategyDefinition(
  ownerAddress: string,
  input: CreateStrategyDefinitionInput,
): Promise<StrategyDefinitionView> {
  const owner = ownerAddress.toLowerCase()
  const name = cleanName(input.name)
  const summary = cleanOptionalText(input.summary, 300)
  const thesis = cleanOptionalText(input.thesis, 1200)
  const tags = cleanTags(input.tags)
  const params = normalizeStrategyParams(input.family, input.params)
  if (!params) {
    throw new StrategyDefinitionError("invalid", "Unsupported strategy family or invalid params")
  }
  const visibility: StrategyVisibility = isStrategyVisibility(input.visibility)
    ? input.visibility
    : "private"
  const slug = await uniqueSlug(name)
  const now = new Date()

  try {
    const row = await prisma.strategyDefinition.create({
      data: {
        slug,
        owner_address: owner,
        name,
        summary,
        thesis,
        family: input.family,
        params: params as unknown as Prisma.InputJsonValue,
        tags,
        source: "manual",
        visibility,
        status: "active",
        version: 1,
        published_at: visibility === "public" ? now : null,
        revisions: {
          create: {
            version: 1,
            name,
            summary,
            thesis,
            family: input.family,
            params: params as unknown as Prisma.InputJsonValue,
            tags,
            changed_by: owner,
          },
        },
      },
      include: VIEW_INCLUDE,
    })
    return toStrategyDefinitionView(row, owner)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StrategyDefinitionError("conflict", "A strategy with this slug already exists")
    }
    throw error
  }
}

export async function listOwnStrategyDefinitions(
  ownerAddress: string,
): Promise<StrategyDefinitionView[]> {
  const owner = ownerAddress.toLowerCase()
  const rows = await prisma.strategyDefinition.findMany({
    where: { owner_address: owner },
    orderBy: { updated_at: "desc" },
    include: VIEW_INCLUDE,
  })
  return rows.map((row) => toStrategyDefinitionView(row, owner))
}

/** Owner-aware read used by authenticated API routes. Returns null for hidden rows. */
export async function getStrategyDefinition(
  idOrSlug: string,
  viewerAddress?: string | null,
): Promise<StrategyDefinitionView | null> {
  if (!idOrSlug) return null
  const row = await prisma.strategyDefinition.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: VIEW_INCLUDE,
  })
  if (!row) return null
  if (!canViewDefinition(row, viewerAddress)) return null
  return toStrategyDefinitionView(row, viewerAddress)
}

export interface UpdateStrategyDefinitionInput {
  name?: string
  summary?: string | null
  thesis?: string | null
  tags?: string[]
  family?: string
  params?: Record<string, unknown>
  visibility?: string
}

/**
 * Owner edit. Changing content (name, summary, thesis, tags, family or params)
 * bumps `version` and appends a StrategyDefinitionRevision; visibility-only
 * edits leave the version untouched. Existing deployments keep their snapshot.
 */
export async function updateStrategyDefinition(
  id: string,
  ownerAddress: string,
  patch: UpdateStrategyDefinitionInput,
): Promise<StrategyDefinitionView> {
  const owner = ownerAddress.toLowerCase()
  const row = await prisma.strategyDefinition.findUnique({ where: { id }, include: VIEW_INCLUDE })
  if (!row) throw new StrategyDefinitionError("not_found", "Strategy definition not found")
  if (!canEditDefinition(row, owner)) {
    throw new StrategyDefinitionError("forbidden", "Only the owner can update this strategy")
  }

  const nextName = patch.name !== undefined ? cleanName(patch.name) : row.name
  const nextSummary =
    patch.summary !== undefined ? cleanOptionalText(patch.summary, 300) : row.summary
  const nextThesis =
    patch.thesis !== undefined ? cleanOptionalText(patch.thesis, 1200) : row.thesis
  const nextTags = patch.tags !== undefined ? cleanTags(patch.tags) : row.tags
  let nextFamily = row.family
  let nextParams = asParamsObject(row.params)
  if (patch.family !== undefined || patch.params !== undefined) {
    const familyCandidate = patch.family !== undefined ? patch.family : row.family
    const normalized = normalizeStrategyParams(
      familyCandidate,
      patch.params !== undefined ? patch.params : row.params,
    )
    if (!normalized) {
      throw new StrategyDefinitionError("invalid", "Unsupported strategy family or invalid params")
    }
    nextFamily = familyCandidate
    nextParams = normalized as unknown as Record<string, unknown>
  }

  let nextVisibility = row.visibility
  if (patch.visibility !== undefined) {
    if (!isStrategyVisibility(patch.visibility)) {
      throw new StrategyDefinitionError("invalid", "visibility must be private, unlisted or public")
    }
    nextVisibility = patch.visibility
  }

  const contentChanged = definitionContentChanged(
    {
      name: row.name,
      summary: row.summary,
      thesis: row.thesis,
      family: row.family,
      params: row.params,
      tags: row.tags ?? [],
    },
    {
      name: nextName,
      summary: nextSummary,
      thesis: nextThesis,
      family: nextFamily,
      params: nextParams,
      tags: nextTags,
    },
  )
  const visibilityChanged = nextVisibility !== row.visibility

  if (!contentChanged && !visibilityChanged) {
    return toStrategyDefinitionView(row, owner)
  }

  const data: Prisma.StrategyDefinitionUpdateInput = {}
  if (visibilityChanged) {
    data.visibility = nextVisibility
    if (nextVisibility === "public" && !row.published_at) data.published_at = new Date()
  }
  if (contentChanged) {
    const nextVersion = row.version + 1
    data.name = nextName
    data.summary = nextSummary
    data.thesis = nextThesis
    data.tags = nextTags
    data.family = nextFamily
    data.params = nextParams as unknown as Prisma.InputJsonValue
    data.version = nextVersion
    data.revisions = {
      create: {
        version: nextVersion,
        name: nextName,
        summary: nextSummary,
        thesis: nextThesis,
        family: nextFamily,
        params: nextParams as unknown as Prisma.InputJsonValue,
        tags: nextTags,
        changed_by: owner,
      },
    }
  }

  const updated = await prisma.strategyDefinition.update({
    where: { id },
    data,
    include: VIEW_INCLUDE,
  })
  return toStrategyDefinitionView(updated, owner)
}

/** Owner-only revision history, newest first. `changed_by` stays internal. */
export async function listStrategyDefinitionRevisions(
  idOrSlug: string,
  ownerAddress: string,
): Promise<StrategyDefinitionRevisionView[]> {
  const definition = await prisma.strategyDefinition.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true, owner_address: true },
  })
  if (!definition) throw new StrategyDefinitionError("not_found", "Strategy definition not found")
  if (!isDefinitionOwner(definition, ownerAddress)) {
    throw new StrategyDefinitionError("forbidden", "Only the owner can view revision history")
  }
  const rows = await prisma.strategyDefinitionRevision.findMany({
    where: { definition_id: definition.id },
    orderBy: { version: "desc" },
  })
  return rows.map((revision) => ({
    version: revision.version,
    name: revision.name,
    summary: revision.summary,
    thesis: revision.thesis,
    family: revision.family,
    params: asParamsObject(revision.params),
    tags: revision.tags,
    createdAt: revision.created_at.toISOString(),
  }))
}

/**
 * Restore an earlier revision as a NEW version (append-only history). Existing
 * deployments keep the version they started with; restoring v1 while on v3
 * creates v4 with v1's content. Restoring the current version is a no-op.
 */
export async function restoreStrategyDefinitionRevision(
  idOrSlug: string,
  ownerAddress: string,
  version: number,
): Promise<StrategyDefinitionView> {
  const owner = ownerAddress.toLowerCase()
  const definition = await prisma.strategyDefinition.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: VIEW_INCLUDE,
  })
  if (!definition) throw new StrategyDefinitionError("not_found", "Strategy definition not found")
  if (!canEditDefinition(definition, owner)) {
    throw new StrategyDefinitionError("forbidden", "Only the owner can restore this strategy")
  }
  if (!Number.isInteger(version) || version < 1) {
    throw new StrategyDefinitionError("invalid", "version must be a positive integer")
  }
  if (version === definition.version) return toStrategyDefinitionView(definition, owner)

  const revision = await prisma.strategyDefinitionRevision.findUnique({
    where: { definition_id_version: { definition_id: definition.id, version } },
  })
  if (!revision) throw new StrategyDefinitionError("not_found", "Strategy revision not found")

  const normalized = normalizeStrategyParams(revision.family, revision.params)
  const nextFamily = normalized ? revision.family : definition.family
  const nextParams = normalized ?? asParamsObject(revision.params)
  const nextTags = revision.tags ?? []
  const changed = definitionContentChanged(
    {
      name: definition.name,
      summary: definition.summary,
      thesis: definition.thesis,
      family: definition.family,
      params: definition.params,
      tags: definition.tags ?? [],
    },
    {
      name: revision.name,
      summary: revision.summary,
      thesis: revision.thesis,
      family: nextFamily,
      params: nextParams,
      tags: nextTags,
    },
  )
  if (!changed) return toStrategyDefinitionView(definition, owner)

  const nextVersion = definition.version + 1
  const updated = await prisma.strategyDefinition.update({
    where: { id: definition.id },
    data: {
      name: revision.name,
      summary: revision.summary,
      thesis: revision.thesis,
      family: nextFamily,
      params: nextParams as unknown as Prisma.InputJsonValue,
      tags: nextTags,
      version: nextVersion,
      revisions: {
        create: {
          version: nextVersion,
          name: revision.name,
          summary: revision.summary,
          thesis: revision.thesis,
          family: nextFamily,
          params: nextParams as unknown as Prisma.InputJsonValue,
          tags: nextTags,
          changed_by: owner,
        },
      },
    },
    include: VIEW_INCLUDE,
  })
  return toStrategyDefinitionView(updated, owner)
}

/**
 * Fork a public, active definition into the caller's workspace. The copy is
 * private, at version 1 and has no deployment — the caller decides later
 * whether to publish, edit or paper-deploy it.
 */
export async function forkStrategyDefinition(
  sourceIdOrSlug: string,
  viewerAddress: string,
): Promise<StrategyDefinitionView> {
  const source = await prisma.strategyDefinition.findFirst({
    where: { OR: [{ id: sourceIdOrSlug }, { slug: sourceIdOrSlug }] },
  })
  if (!source) throw new StrategyDefinitionError("not_found", "Strategy not found")

  const check = canForkDefinition(source, viewerAddress)
  if (!check.allowed) {
    if (isDefinitionOwner(source, viewerAddress)) {
      throw new StrategyDefinitionError("not_forkable", check.reason ?? "You already own this strategy")
    }
    // Do not reveal whether a private/unlisted/archived strategy exists.
    throw new StrategyDefinitionError("not_found", "Strategy not found")
  }

  const draft = buildForkDraft(
    {
      id: source.id,
      owner_address: source.owner_address,
      name: source.name,
      summary: source.summary,
      thesis: source.thesis,
      family: source.family,
      params: source.params,
      tags: source.tags,
      visibility: source.visibility,
      status: source.status,
    },
    viewerAddress,
  )
  const normalized = normalizeStrategyParams(draft.family, draft.params)
  const params = (normalized ?? draft.params) as unknown as Prisma.InputJsonValue
  const slug = await uniqueSlug(draft.name)

  try {
    const row = await prisma.strategyDefinition.create({
      data: {
        slug,
        owner_address: draft.owner_address,
        name: draft.name,
        summary: draft.summary,
        thesis: draft.thesis,
        family: draft.family,
        params,
        tags: draft.tags,
        source: draft.source,
        visibility: draft.visibility,
        status: draft.status,
        version: draft.version,
        forked_from_id: draft.forked_from_id,
        revisions: {
          create: {
            version: draft.version,
            name: draft.name,
            summary: draft.summary,
            thesis: draft.thesis,
            family: draft.family,
            params,
            tags: draft.tags,
            changed_by: draft.owner_address,
          },
        },
      },
      include: VIEW_INCLUDE,
    })
    return toStrategyDefinitionView(row, viewerAddress)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StrategyDefinitionError("conflict", "A strategy with this slug already exists")
    }
    throw error
  }
}

function omitSeatMeta(params: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...params }
  delete copy.label
  delete copy.hypothesis
  delete copy.confidence
  return copy
}

function opaqueSeatSlug(seatId: string): string {
  return `seat-${createHash("sha256").update(seatId).digest("hex").slice(0, 12)}`
}

export interface SeatDefinitionShape {
  id: string
  owner_address: string
  name: string
  family: string
  params: unknown
  rationale: string | null
  created_at: Date
}

/**
 * Ensure a competition seat has a matching definition. Platform seats become
 * public profiles; other owners stay private with an opaque slug. Called from
 * the competition cron so new seats get a profile without a separate backfill.
 */
export async function ensureDefinitionForSeat(seat: SeatDefinitionShape): Promise<void> {
  const existing = await prisma.strategyDefinition.findUnique({
    where: { competition_seat_id: seat.id },
    select: { id: true },
  })
  if (existing) return

  const rawParams = asParamsObject(seat.params)
  const normalized = normalizeStrategyParams(seat.family, rawParams)
  const params = (normalized ?? omitSeatMeta(rawParams)) as unknown as Prisma.InputJsonValue
  const isPlatform = seat.owner_address.toLowerCase() === "platform"
  const slug = await uniqueSlug(isPlatform ? seat.name : opaqueSeatSlug(seat.id))
  const hypothesis = typeof rawParams.hypothesis === "string" ? rawParams.hypothesis.trim() : null
  const summarySource = (seat.rationale ?? "").trim()
  const summary = (summarySource || `Competition seat · ${seat.family}`).slice(0, 280)
  const thesis = hypothesis ? hypothesis.slice(0, 1200) : null
  const tags = ["competition", seat.family]
  const owner = seat.owner_address.toLowerCase()

  try {
    await prisma.strategyDefinition.create({
      data: {
        slug,
        owner_address: owner,
        name: seat.name,
        summary,
        thesis,
        family: seat.family,
        params,
        tags,
        source: "competition",
        visibility: isPlatform ? "public" : "private",
        status: "active",
        version: 1,
        competition_seat_id: seat.id,
        published_at: isPlatform ? seat.created_at : null,
        created_at: seat.created_at,
        revisions: {
          create: {
            version: 1,
            name: seat.name,
            summary,
            thesis,
            family: seat.family,
            params,
            tags,
            changed_by: owner,
            created_at: seat.created_at,
          },
        },
      },
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Another worker created the definition first; fine.
      return
    }
    throw error
  }
}

/** Keep a seat-backed definition in sync after a weekly re-proposal. */
export async function syncDefinitionFromSeat(
  seatId: string,
  input: {
    family: string
    params: Record<string, unknown>
    rationale?: string | null
    hypothesis?: string | null
  },
): Promise<void> {
  const existing = await prisma.strategyDefinition.findUnique({
    where: { competition_seat_id: seatId },
    select: {
      id: true,
      name: true,
      tags: true,
      version: true,
      owner_address: true,
    },
  })
  if (!existing) return
  const normalized = normalizeStrategyParams(input.family, input.params)
  const params = (normalized ?? input.params) as unknown as Prisma.InputJsonValue
  const summary = input.rationale?.trim()
    ? input.rationale.trim().slice(0, 280)
    : `Competition seat · ${input.family}`
  const hypothesis = input.hypothesis?.trim() ? input.hypothesis.trim().slice(0, 1200) : null
  const nextVersion = existing.version + 1
  await prisma.strategyDefinition.update({
    where: { id: existing.id },
    data: {
      family: input.family,
      params,
      summary,
      thesis: hypothesis,
      version: nextVersion,
      revisions: {
        create: {
          version: nextVersion,
          name: existing.name,
          summary,
          thesis: hypothesis,
          family: input.family,
          params,
          tags: existing.tags ?? [],
          changed_by: existing.owner_address,
        },
      },
    },
  })
}
