import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useActiveWorktreeScroll } from './use-active-worktree-scroll'

type Row = { row: { worktreeId: string; isActive?: boolean } }

function sectionsWithActive(activeId: string, firstRow = 0) {
  const data: Row[] = Array.from({ length: 120 - firstRow }, (_, index) => ({
    row: { worktreeId: `wt-${index + firstRow}`, isActive: `wt-${index + firstRow}` === activeId }
  }))
  return [{ key: 'all', data }]
}

let mounted: ReactTestRenderer | null = null

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  act(() => {
    mounted?.unmount()
  })
  mounted = null
  vi.useRealTimers()
})

type FailedInfo = { averageItemLength: number; index: number }

// React Native reports an unmeasured row from inside scrollToLocation, before the call returns.
// Rows are measured up to `measuredUpTo`; scrolling the list to an offset measures the rows around it.
function mountWithUnmeasuredRows(initialActiveId: string, canMeasure = true, laidOut = true) {
  const scrolledItemIndexes: number[] = []
  const scrolledOffsets: Array<{ y: number; animated: boolean }> = []
  let measuredUpTo = 15
  let onFailed: ((info: FailedInfo) => void) | null = null
  const list = {
    scrollToLocation: (params: { itemIndex: number }) => {
      scrolledItemIndexes.push(params.itemIndex)
      // A single section: VirtualizedSectionList passes itemIndex through as the flat index.
      if (params.itemIndex > measuredUpTo) {
        onFailed?.({ averageItemLength: laidOut ? 100 : 0, index: params.itemIndex })
      }
    },
    getScrollResponder: () => ({
      scrollTo: (options: { y: number; animated: boolean }) => {
        scrolledOffsets.push(options)
        if (canMeasure) {
          measuredUpTo = Math.max(measuredUpTo, Math.floor(options.y / 100) + 20)
        }
      }
    })
  }
  function Harness({ activeId, firstRow = 0 }: { activeId: string; firstRow?: number }) {
    const scroll = useActiveWorktreeScroll(sectionsWithActive(activeId, firstRow))
    onFailed = scroll.onScrollToIndexFailed
    Object.assign(scroll.sectionListRef, { current: list })
    return null
  }
  act(() => {
    mounted = create(createElement(Harness, { activeId: initialActiveId }))
  })
  return {
    scrolledItemIndexes,
    scrolledOffsets,
    finishLayout: () => {
      laidOut = true
    },
    update: (activeId: string, firstRow = 0) => {
      act(() => {
        mounted?.update(createElement(Harness, { activeId, firstRow }))
      })
    }
  }
}

it('moves the list toward an unmeasured active workspace, then scrolls to it', () => {
  const { scrolledItemIndexes, scrolledOffsets } = mountWithUnmeasuredRows('wt-96')

  expect(scrolledItemIndexes).toEqual([96])
  act(() => {
    vi.advanceTimersByTime(120)
  })

  expect(scrolledOffsets).toEqual([{ y: 9600, animated: false }])
  expect(scrolledItemIndexes).toEqual([96, 96])
  act(() => {
    vi.advanceTimersByTime(1000)
  })
  expect(scrolledItemIndexes).toEqual([96, 96])
})

it('waits for the first layout instead of spending the retry cap at once', () => {
  const { scrolledItemIndexes, scrolledOffsets, finishLayout } = mountWithUnmeasuredRows(
    'wt-96',
    true,
    false
  )

  act(() => {
    vi.advanceTimersByTime(240)
  })
  expect(scrolledItemIndexes).toEqual([96, 96, 96])

  finishLayout()
  act(() => {
    vi.advanceTimersByTime(240)
  })
  expect(scrolledOffsets).toEqual([{ y: 9600, animated: false }])
  expect(scrolledItemIndexes).toEqual([96, 96, 96, 96, 96])
})

it('stops retrying when the row never becomes reachable', () => {
  const { scrolledItemIndexes } = mountWithUnmeasuredRows('wt-96', false)

  act(() => {
    vi.advanceTimersByTime(10_000)
  })

  expect(scrolledItemIndexes).toEqual([96, 96, 96, 96, 96, 96, 96])
})

it('resolves a pending retry against the current sections', () => {
  const { scrolledItemIndexes, update } = mountWithUnmeasuredRows('wt-96')

  update('wt-96', 90)
  act(() => {
    vi.advanceTimersByTime(120)
  })

  expect(scrolledItemIndexes).toEqual([96, 6])
})

it('drops the pending retry when another workspace becomes active', () => {
  const { scrolledItemIndexes, update } = mountWithUnmeasuredRows('wt-96')

  update('wt-10')
  act(() => {
    vi.advanceTimersByTime(120)
  })

  expect(scrolledItemIndexes).toEqual([96, 10])
})
