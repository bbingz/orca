// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { AgentPickerEntry } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { AgentSessionModelOption } from '../../../../../../../shared/agent-session/options/model-catalog/agent-session-model-option'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { NativeChatSessionOptionPickers } from './NativeChatSessionOptionPickers'
import { TooltipProvider } from '../../../../ui/tooltip'
import type { NativeChatHarnessSwitchControl } from '../structured/use-native-chat-harness-switch'

const release = vi.hoisted(() => ({ on: true }))
vi.mock(
  '../../../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release',
  () => ({ isAgentSessionProviderSwitchReleased: () => release.on })
)

afterEach(() => {
  cleanup()
  release.on = true
})

const opt = (
  id: string,
  label: string,
  kind: SessionOptionDescriptor['kind'],
  category?: SessionOptionDescriptor['category']
): SessionOptionDescriptor => ({
  id,
  category,
  label,
  transport: 'agent-session',
  settable: true,
  valueSource: 'reported',
  kind
})

const entry = (
  agent: 'claude' | 'codex',
  label: string,
  models: AgentSessionModelOption[]
): AgentPickerEntry => ({
  agent,
  label,
  rows: [],
  surfaces: ['chat'],
  defaultSurface: 'chat',
  terminal: {},
  structured: {},
  catalog: { origin: 'probe', fetchedAt: 1, models },
  catalogRead: 'settled'
})

const DEFAULT_MODEL = opt(
  'model',
  'Model',
  {
    type: 'select',
    currentValue: 'Sonnet 5.5',
    choices: ['Opus 5.5', 'Sonnet 5.5'].map((value) => ({ value, label: value }))
  },
  'model'
)

const ENTRIES: AgentPickerEntry[] = [
  entry('claude', 'Claude', [
    { id: 'Opus 5.5', label: 'Opus 5.5', isDefault: false, efforts: [] },
    {
      id: 'Sonnet 5.5',
      label: 'Sonnet 5.5',
      isDefault: true,
      efforts: [
        { value: 'medium', label: 'Medium' },
        { value: 'xhigh', label: 'Extra high' }
      ],
      serviceTiers: [
        { value: 'default', label: 'Standard' },
        { value: 'fast', label: 'Fast' },
        { value: 'flex', label: 'Flex' }
      ]
    }
  ]),
  entry('codex', 'Codex', [
    { id: 'GPT-6.2-Sol', label: 'GPT-6.2-Sol', isDefault: false, efforts: [] }
  ])
]

function Harness({
  snapshot,
  onSet
}: {
  snapshot: SessionOptionDescriptor[]
  onSet: (id: string, value: unknown) => void
}) {
  const surface: SessionOptionsSurface = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    setOption: async (id, value) => (onSet(id, value), { ok: true, snapshot }),
    invokeAction: async () => ({ ok: true, snapshot })
  }
  const harnessSwitch: NativeChatHarnessSwitchControl = {
    activeAgent: 'claude',
    selectedAgent: 'claude',
    pendingSwitch: null,
    switching: false,
    entries: ENTRIES,
    switchTo: async () => true
  }
  return (
    <TooltipProvider>
      <NativeChatSessionOptionPickers
        surface={surface}
        snapshot={snapshot}
        isWorking={false}
        harnessSwitch={harnessSwitch}
        defaultOpen
      />
    </TooltipProvider>
  )
}

const search = () => document.querySelector<HTMLInputElement>('[cmdk-input]')!

it.each([
  { switcherOn: true, label: 'harness switcher' },
  { switcherOn: false, label: 'model combobox' }
])(
  'writes model when re-selecting a default or unknown current model in the $label, but ignores reported/applied',
  async ({ switcherOn }) => {
    release.on = switcherOn
    for (const [valueSource, shouldWrite] of [
      ['default', true],
      ['unknown', true],
      ['reported', false],
      ['applied', false]
    ] as const) {
      cleanup()
      const onSet = vi.fn()
      render(<Harness snapshot={[{ ...DEFAULT_MODEL, valueSource }]} onSet={onSet} />)
      await act(async () => fireEvent.click(screen.getByRole('option', { name: 'Sonnet 5.5' })))
      if (shouldWrite) {
        expect(onSet).toHaveBeenCalledWith('model', 'Sonnet 5.5')
      } else {
        expect(onSet).not.toHaveBeenCalled()
      }
    }
  }
)

it('persists a defaulted model on combined search picks and Enter, without pinning it on unchanged speed re-selection', async () => {
  const defaultSnapshot: SessionOptionDescriptor[] = [
    { ...DEFAULT_MODEL, valueSource: 'default' },
    {
      ...opt(
        'effort',
        'Effort',
        {
          type: 'select',
          currentValue: 'medium',
          choices: [
            { value: 'medium', label: 'Medium' },
            { value: 'xhigh', label: 'Extra high' }
          ]
        },
        'thought_level'
      ),
      valueSource: 'default'
    },
    opt(
      'serviceTier',
      'Speed',
      {
        type: 'select',
        currentValue: 'default',
        choices: [
          { value: 'default', label: 'Standard' },
          { value: 'fast', label: 'Fast' },
          { value: 'flex', label: 'Flex' }
        ]
      },
      'mode'
    )
  ]

  // Search pick matching both the defaulted model and a different effort writes model first, then effort.
  const onSearchSet = vi.fn()
  render(<Harness snapshot={defaultSnapshot} onSet={onSearchSet} />)
  await act(async () => fireEvent.change(search(), { target: { value: 'Sonnet 5.5 Extra high' } }))
  await act(async () => fireEvent.keyDown(search(), { key: 'Enter' }))
  expect(onSearchSet.mock.calls).toEqual([
    ['model', 'Sonnet 5.5'],
    ['effort', 'xhigh']
  ])

  // Pressing Enter on the already-highlighted defaulted model row persists model.
  cleanup()
  const onEnterSet = vi.fn()
  render(<Harness snapshot={defaultSnapshot} onSet={onEnterSet} />)
  await act(async () => fireEvent.keyDown(search(), { key: 'Enter' }))
  expect(onEnterSet.mock.calls).toEqual([['model', 'Sonnet 5.5']])

  // Re-selecting the already-selected speed tier must not pin the defaulted model.
  cleanup()
  const onSpeedSet = vi.fn()
  render(<Harness snapshot={defaultSnapshot} onSet={onSpeedSet} />)
  const speedButton = screen.getByRole('button', { name: /Speed|Standard/i })
  await act(async () => fireEvent.pointerDown(speedButton))
  await act(async () => fireEvent.click(speedButton))
  const standardItem = await screen.findByRole('menuitemradio', { name: 'Standard' })
  await act(async () => fireEvent.click(standardItem))
  expect(onSpeedSet).not.toHaveBeenCalled()
})

it('persists a defaulted model when picked from search while browsing another agent pane', async () => {
  for (const [valueSource, method, shouldWrite] of [
    ['default', 'click', true],
    ['default', 'enter', true],
    ['unknown', 'click', true],
    ['reported', 'click', false]
  ] as const) {
    cleanup()
    const onSet = vi.fn()
    render(<Harness snapshot={[{ ...DEFAULT_MODEL, valueSource }]} onSet={onSet} />)
    await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'Codex' })))
    await act(async () => fireEvent.change(search(), { target: { value: 'Sonnet 5.5' } }))
    await act(async () => {
      const trigger =
        method === 'click'
          ? () => fireEvent.click(screen.getByRole('option', { name: /Sonnet 5\.5/ }))
          : () => fireEvent.keyDown(search(), { key: 'Enter' })
      trigger()
    })
    if (shouldWrite) {
      expect(onSet).toHaveBeenCalledWith('model', 'Sonnet 5.5')
    } else {
      expect(onSet).not.toHaveBeenCalled()
    }
  }
})
