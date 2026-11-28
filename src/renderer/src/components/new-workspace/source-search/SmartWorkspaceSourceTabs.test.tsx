// @vitest-environment happy-dom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { SmartNameMode } from '../../../../../shared/new-workspace/smart-workspace-source-results'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SmartWorkspaceSourceTabs } from './SmartWorkspaceSourceTabs'

const MODES: {
  id: SmartNameMode
  label: string
  Icon: () => null
}[] = [
  { id: 'smart', label: 'Smart', Icon: () => null },
  { id: 'github', label: 'GitHub', Icon: () => null },
  { id: 'branches', label: 'Branch', Icon: () => null },
  { id: 'text', label: 'Name', Icon: () => null }
]

afterEach(() => {
  cleanup()
})

describe('SmartWorkspaceSourceTabs', () => {
  it('opens the GitHub source label above the icon', async () => {
    render(
      <TooltipProvider delayDuration={0}>
        <SmartWorkspaceSourceTabs
          model={{ mode: 'github', availableModes: MODES }}
          onModeChange={() => {}}
        />
      </TooltipProvider>
    )
    const trigger = document.querySelector('[data-smart-name-mode="github"]')
    if (!(trigger instanceof HTMLElement)) {
      throw new Error('missing GitHub source tab')
    }
    fireEvent.pointerEnter(trigger)
    fireEvent.pointerMove(trigger)
    const tip = await waitFor(() => {
      const node = document.querySelector('[data-slot="tooltip-content"]')
      const state = node?.getAttribute('data-state')
      expect(state === 'open' || state === 'delayed-open').toBe(true)
      return node
    })
    expect(tip?.textContent).toBe('GitHub')
    expect(tip?.getAttribute('data-side')).toBe('top')
  })
})
