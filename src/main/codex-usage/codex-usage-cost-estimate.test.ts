import { describe, expect, it } from 'vitest'
import { estimateCostUsd, type CodexBillableTokens } from './codex-usage-cost-estimate'

function shortContext(
  inputTokens: number,
  cachedInputTokens: number,
  outputTokens: number
): CodexBillableTokens {
  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    longContextInputTokens: 0,
    longContextCachedInputTokens: 0,
    longContextOutputTokens: 0
  }
}

function longContext(
  inputTokens: number,
  cachedInputTokens: number,
  outputTokens: number
): CodexBillableTokens {
  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    longContextInputTokens: inputTokens,
    longContextCachedInputTokens: cachedInputTokens,
    longContextOutputTokens: outputTokens
  }
}

describe('estimateCostUsd GPT-6.2', () => {
  it.each([
    'gpt-6.2-astra',
    'gpt-6.2-astra-high',
    'gpt-6.2-astra(max)',
    'gpt-6.2-astra-2026-05-18'
  ])('prices %s at GPT-6.2 Astra Standard rates', (model) => {
    // 20k uncached * $8 + 100k cached * $0.40 + 2k output * $40.
    expect(estimateCostUsd(model, shortContext(120_000, 100_000, 2_000))).toBeCloseTo(0.28, 9)
    // Long $16 / $0.80 / $60: 200k * 16 + 100k * 0.80 + 2k * 60.
    expect(estimateCostUsd(model, longContext(300_000, 100_000, 2_000))).toBeCloseTo(3.4, 9)
  })

  it.each(['gpt-6.2-sol', 'gpt-6.2-sol-high', 'gpt-6.2-sol(max)', 'gpt-6.2-sol-2026-06-01'])(
    'prices %s at GPT-6.2 Sol Standard rates',
    (model) => {
      // 20k uncached * $2 + 100k cached * $0.10 + 2k output * $10.
      expect(estimateCostUsd(model, shortContext(120_000, 100_000, 2_000))).toBeCloseTo(0.07, 9)
      // Long $4 / $0.20 / $15: 200k * 4 + 100k * 0.20 + 2k * 15.
      expect(estimateCostUsd(model, longContext(300_000, 100_000, 2_000))).toBeCloseTo(0.85, 9)
    }
  )

  it.each(['gpt-6.2-astra-unknown', 'gpt-6.2-sol-unknown'])('leaves %s unpriced', (model) => {
    expect(estimateCostUsd(model, shortContext(120_000, 100_000, 2_000))).toBeNull()
  })
})
