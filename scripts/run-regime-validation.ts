import { runValidationV2 } from "../lib/strategies/validation-v2"
import { runExact1hValidation } from "../lib/strategies/validation-1h"

async function main() {
  const started = Date.now()
  const two = await runValidationV2()
  const one = await runExact1hValidation()
  console.log(JSON.stringify({
    tookMs: Date.now() - started,
    twoHour: two.families.map((family) => ({
      family: family.family,
      returnPct: family.oosReturnPct,
      sharpe: family.oosSharpe,
      folds: `${family.positiveFolds}/${family.totalFolds}`,
      regimes: family.regimes,
    })),
    oneHour: one.families.map((family) => ({
      family: family.family,
      returnPct: family.oosReturnPct,
      sharpe: family.oosSharpe,
      folds: `${family.positiveFolds}/${family.totalFolds}`,
      regimes: family.regimes,
    })),
  }, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
