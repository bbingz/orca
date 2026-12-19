import { createElement, type ReactNode } from 'react'
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MobileSessionSidebarTabs } from './MobileSessionSidebarTabs'
import type { MobileSessionTab } from './mobile-session-tabs'
import { useMobileSessionTabSummaries } from './use-mobile-session-tab-summaries'

type PressableProps = {
  accessibilityLabel?: string
  accessibilityRole?: string
  onPress?: (event: { stopPropagation: () => void }) => void
  children?: ReactNode | ((state: { pressed: boolean }) => ReactNode)
}

vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Image: 'Image',
  Pressable: ({ children, ...props }: PressableProps) =>
    createElement(
      'Pressable',
      props,
      typeof children === 'function' ? children({ pressed: false }) : children
    ),
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios },
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  useColorScheme: () => 'dark',
  AppState: { addEventListener: () => ({ remove() {} }) },
  Appearance: { getColorScheme: () => 'dark', addChangeListener: () => ({ remove() {} }) }
}))
vi.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, name) => String(name), has: () => true })
)
vi.mock('../../components/sheets/ConfirmModal', () => ({
  ConfirmModal: () => null
}))
vi.mock('../../components/motion/css-transition', () => ({
  MotionView: 'View',
  cssTransition: () => ({})
}))
vi.mock('../../components/motion/AutoHeight', () => ({
  AutoHeight: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? children : null,
  Presence: ({ children }: { children: ReactNode }) => children
}))
vi.mock('../../components/list/DisclosureChevron', () => ({
  DisclosureChevron: ({ children }: { children: ReactNode }) => children
}))
vi.mock('../../platform/accessibility/use-reduced-motion', () => ({
  useReduceMotion: () => true
}))
vi.mock('../../i18n/use-mobile-translation', () => {
  const translate = (_key: string, fallback: string, params?: Record<string, unknown>) =>
    params
      ? Object.entries(params).reduce(
          (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
          fallback
        )
      : fallback
  return { useMobileTranslation: () => translate }
})
vi.mock('../../bots/MobileBotAvatar', () => ({
  MobileBotAvatar: () => null
}))
vi.mock('../../components/icons/MobileAgentIcon', () => ({
  MobileAgentIcon: () => null
}))

let tree: ReactTestRenderer | null = null

afterEach(() => {
  const mounted = tree
  if (mounted) {
    act(() => mounted.unmount())
  }
  tree = null
})

function agentTab(
  id: string,
  sessionId: string,
  title: string,
  overrides: Partial<Extract<MobileSessionTab, { type: 'agent-session' }>> = {}
): Extract<MobileSessionTab, { type: 'agent-session' }> {
  return {
    type: 'agent-session',
    id,
    title,
    sessionId,
    agent: 'claude',
    isActive: false,
    ...overrides
  }
}

const HOME_BOT = {
  id: 'bot-1',
  name: 'Main Bot',
  avatar: 'mascot:A1',
  avatarColor: '#3b82f6',
  chatSessionId: 'sess-home'
}

function renderSidebar({
  visibleTabs,
  activeSessionTabId,
  homeBot = HOME_BOT,
  onPick = vi.fn(),
  onStopTabs = vi.fn(),
  handleCloseSessionTab = vi.fn(async () => true)
}: {
  visibleTabs: MobileSessionTab[]
  activeSessionTabId: string | null
  homeBot?: typeof HOME_BOT | null
  onPick?: (tab: MobileSessionTab) => void
  onStopTabs?: (stop: {
    tabs: readonly MobileSessionTab[]
    title: string
    kind: 'working' | 'waiting' | 'finished'
  }) => void
  handleCloseSessionTab?: (
    tab: MobileSessionTab,
    closingTogether?: readonly string[]
  ) => Promise<boolean>
}) {
  if (tree) {
    const previous = tree
    act(() => previous.unmount())
    tree = null
  }
  const activeSessionTab = visibleTabs.find((tab) => tab.id === activeSessionTabId) ?? null
  function Harness() {
    const tabs = useMobileSessionTabSummaries(
      {
        visibleTabs,
        terminals: [],
        client: null,
        activeSessionTab,
        activeSessionTabId
      },
      homeBot,
      1_000,
      null
    )
    return createElement(MobileSessionSidebarTabs, {
      activeSessionTabId,
      handleCloseSessionTab,
      tabs,
      now: 1_000,
      frozen: true,
      onPick,
      onStopTabs,
      onCurrentLayout: vi.fn()
    })
  }
  act(() => {
    tree = create(createElement(Harness))
  })
  return { root: tree!.root, onPick, onStopTabs, handleCloseSessionTab }
}

const isHost = (node: { type: unknown }, name: string): boolean => node.type === name

const buttonLabels = (root: ReactTestInstance): string[] =>
  root
    .findAll((node) => isHost(node, 'Pressable'))
    .flatMap((node) =>
      typeof node.props.accessibilityLabel === 'string' ? [node.props.accessibilityLabel] : []
    )

const textValues = (root: ReactTestInstance): string[] =>
  root
    .findAll((node) => isHost(node, 'Text'))
    .flatMap((node) => (typeof node.props.children === 'string' ? [node.props.children] : []))

describe('MobileSessionSidebarTabs Home Chat close guard', () => {
  it('hides the close button for the route bot Home Chat while keeping selection and side-chat close buttons', () => {
    const home = agentTab('tab-home', 'sess-home', 'Chat')
    const side = agentTab('tab-side', 'sess-side', 'Side chat')
    const pinnedSide = agentTab('tab-pinned', 'sess-pinned', 'Pinned side', { isPinned: true })
    const onPick = vi.fn()

    const { root } = renderSidebar({
      visibleTabs: [home, side, pinnedSide],
      activeSessionTabId: 'tab-side',
      onPick
    })

    const labels = buttonLabels(root)
    expect(labels).toContain('Home')
    expect(labels).not.toContain('Close Home')
    expect(labels).toContain('Close Side chat')
    expect(labels).toContain('Close Pinned side')

    const homeRow = root.find(
      (node) => isHost(node, 'Pressable') && node.props.accessibilityLabel === 'Home'
    )
    act(() => {
      homeRow.props.onPress({ stopPropagation: vi.fn() })
    })
    expect(onPick).toHaveBeenCalledWith(home)
  })

  it('keeps the close button for regular chats when no route bot is present', () => {
    const regular = agentTab('tab-regular', 'sess-home', 'Home')
    const { root } = renderSidebar({
      visibleTabs: [regular],
      activeSessionTabId: 'tab-regular',
      homeBot: null
    })

    expect(buttonLabels(root)).toContain('Close Home')
  })

  it('excludes Home Chat from the bulk close-finished row even when isPinned is absent', () => {
    const doneStatus: NonNullable<
      Extract<MobileSessionTab, { type: 'agent-session' }>['chatStatus']
    > = {
      state: 'done',
      updatedAt: 900,
      evidenceObservedAt: 900,
      structuredHostOwned: true
    }
    const home = agentTab('tab-home', 'sess-home', 'Chat', { chatStatus: doneStatus })
    const sideDone = agentTab('tab-side', 'sess-side', 'Side done', { chatStatus: doneStatus })
    const activeSide = agentTab('tab-active', 'sess-active', 'Active', { isActive: true })

    const { root } = renderSidebar({
      visibleTabs: [home, sideDone, activeSide],
      activeSessionTabId: 'tab-active'
    })

    // Only one closable finished tab (sideDone), so the bulk "Close N finished tabs" row stays hidden.
    expect(textValues(root).some((text) => text.includes('finished'))).toBe(false)

    const secondDone = agentTab('tab-side-2', 'sess-side-2', 'Second done', {
      chatStatus: doneStatus
    })
    const onStopTabs = vi.fn()
    const { root: rootTwo } = renderSidebar({
      visibleTabs: [home, sideDone, secondDone, activeSide],
      activeSessionTabId: 'tab-active',
      onStopTabs
    })
    expect(textValues(rootTwo)).toContain('Close 2 finished tabs')
    const bulkButton = rootTwo.find(
      (node) =>
        isHost(node, 'Pressable') &&
        node.findAll(
          (child) => isHost(child, 'Text') && child.props.children === 'Close 2 finished tabs'
        ).length > 0
    )
    act(() => {
      bulkButton.props.onPress({ stopPropagation: vi.fn() })
    })
    expect(onStopTabs).toHaveBeenCalledWith({
      tabs: [sideDone, secondDone],
      title: '',
      kind: 'finished'
    })
  })
})
