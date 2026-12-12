import { bootstrapPValue } from "../strategies/validation-v2"

describe("validation v2 bootstrap", () => {
  test("positive fold returns give a small p-value", () => {
    const p = bootstrapPValue([1.2, 0.8, 2.1, 0.4, 1.5], 500)
    expect(p).toBeLessThan(0.1)
  })

  test("negative fold returns cannot reject the null", () => {
    const p = bootstrapPValue([-1.2, -0.8, -2.1, -0.4, -1.5], 500)
    expect(p).toBeGreaterThan(0.9)
  })

  test("is deterministic for the same input", () => {
    const first = bootstrapPValue([0.5, -0.2, 1.1, 0.7], 200)
    const second = bootstrapPValue([0.5, -0.2, 1.1, 0.7], 200)
    expect(first).toBe(second)
  })
})
