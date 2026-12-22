import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useActiveWorktreeScroll } from './use-active-worktree-scroll'

type Row = { row: { worktreeId: string; isActive?: boolean } }

function sectionsWithActive(activeId: string) {
  const data: Row[] = Array.from({ length: 120 }, (_, index) => ({
    row: { worktreeId: `wt-${index}`, isActive: `wt-${index}` === activeId }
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

// React Native reports an unmeasured row from inside scrollToLocation, before the call returns.
function mountWithFirstScrollUnmeasured(initialActiveId: string) {
  const scrolledItemIndexes: number[] = []
  let onFailed: ((info: { averageItemLength: number }) => void) | null = null
  const list = {
    scrollToLocation: (params: { itemIndex: number }) => {
      scrolledItemIndexes.push(params.itemIndex)
      if (scrolledItemIndexes.length === 1) {
        onFailed?.({ averageItemLength: 100 })
      }
    }
  }
  function Harness({ activeId }: { activeId: string }) {
    const scroll = useActiveWorktreeScroll(sectionsWithActive(activeId))
    onFailed = scroll.onScrollToIndexFailed
    Object.assign(scroll.sectionListRef, { current: list })
    return null
  }
  act(() => {
    mounted = create(createElement(Harness, { activeId: initialActiveId }))
  })
  return {
    scrolledItemIndexes,
    setActive: (activeId: string) => {
      act(() => {
        mounted?.update(createElement(Harness, { activeId }))
      })
    }
  }
}

it('retries the active workspace scroll after a row that was not measured yet', () => {
  const { scrolledItemIndexes } = mountWithFirstScrollUnmeasured('wt-96')

  expect(scrolledItemIndexes).toEqual([96])
  act(() => {
    vi.advanceTimersByTime(120)
  })

  expect(scrolledItemIndexes).toEqual([96, 96])
})

it('drops the pending retry when another workspace becomes active', () => {
  const { scrolledItemIndexes, setActive } = mountWithFirstScrollUnmeasured('wt-96')

  setActive('wt-10')
  act(() => {
    vi.advanceTimersByTime(120)
  })

  expect(scrolledItemIndexes).toEqual([96, 10])
})
