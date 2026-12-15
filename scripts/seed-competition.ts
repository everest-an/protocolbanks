import { prisma } from "../lib/prisma"
import {
  ensureCompetitionSeats,
  getCompetitionLeaderboard,
} from "../lib/strategies/competition"

async function main() {
  const created = await ensureCompetitionSeats()
  const board = await getCompetitionLeaderboard()
  console.log(
    JSON.stringify(
      {
        created,
        seats: board.seats.map((seat) => ({
          rank: seat.rank,
          name: seat.name,
          provider: seat.provider,
          model: seat.model,
          family: seat.family,
          paramsLabel: seat.paramsLabel,
          proposalSource: seat.proposalSource,
          lastError: seat.lastError,
          eligible: seat.eligible,
          returnPct: seat.metrics.returnPct,
        })),
      },
      null,
      2,
    ),
  )
  await prisma.$disconnect()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
