/**
 * Global strategy trial registry. Every variant evaluated on a dataset is a
 * trial; multiple-testing corrections use the registry count rather than only
 * the variants inside one run. Append-only by fingerprint; DB failures never
 * block a validation run (count falls back to the in-run variant count).
 */
import { createHash } from "node:crypto"
import type { Prisma } from "@prisma/client"

export interface StrategyTrialInput {
  protocol: string
  family: string
  variantLabel?: string | null
  params: Record<string, unknown>
  dataset: string
  windowStart?: string | null
  windowEnd?: string | null
  source?: string
  runId?: string | null
}

const VOLATILE_PARAM_KEYS = new Set(["label", "rationale"])

export function normalizeTrialParams(params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(params).sort()) {
    if (VOLATILE_PARAM_KEYS.has(key)) continue
    const value = params[key]
    if (value === undefined) continue
    out[key] =
      typeof value === "number" && Number.isFinite(value)
        ? Math.round(value * 1e6) / 1e6
        : value
  }
  return out
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  const record = value as Record<string, unknown>
  return `{${Object.keys(record)
    .sort()
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`
}

export function trialFingerprint(input: StrategyTrialInput): string {
  const payload = [
    input.protocol,
    input.family,
    input.variantLabel ?? "",
    stableStringify(normalizeTrialParams(input.params)),
    input.dataset,
    input.windowStart ?? "",
    input.windowEnd ?? "",
  ].join("|")
  return createHash("sha256").update(payload).digest("hex").slice(0, 32)
}

/** Insert new trials in one batch; duplicates (same fingerprint) are skipped. */
export async function registerTrials(trials: StrategyTrialInput[]): Promise<number> {
  if (!trials.length) return 0
  try {
    const { prisma } = await import("@/lib/prisma")
    const data = trials.map((trial) => ({
      fingerprint: trialFingerprint(trial),
      protocol: trial.protocol,
      family: trial.family,
      variant_label: trial.variantLabel ?? null,
      params: normalizeTrialParams(trial.params) as Prisma.InputJsonValue,
      dataset: trial.dataset,
      window_start: trial.windowStart ? new Date(trial.windowStart) : null,
      window_end: trial.windowEnd ? new Date(trial.windowEnd) : null,
      source: trial.source ?? "validation",
      run_id: trial.runId ?? null,
    }))
    const result = await prisma.strategyTrial.createMany({ data, skipDuplicates: true })
    return result.count
  } catch (error) {
    console.warn("[strategy-trials] registry write skipped:", error)
    return 0
  }
}

export async function countRegisteredTrials(
  protocol: string,
  family?: string,
): Promise<number | null> {
  try {
    const { prisma } = await import("@/lib/prisma")
    return await prisma.strategyTrial.count({
      where: { protocol, ...(family ? { family } : {}) },
    })
  } catch {
    return null
  }
}

export function effectiveTrialCount(variantsInRun: number, registered: number | null): number {
  const inRun = Number.isFinite(variantsInRun) && variantsInRun > 0 ? Math.ceil(variantsInRun) : 1
  if (registered === null || !Number.isFinite(registered) || registered <= 0) return inRun
  return Math.max(inRun, Math.ceil(registered))
}
