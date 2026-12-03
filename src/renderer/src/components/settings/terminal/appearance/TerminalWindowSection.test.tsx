// @vitest-environment happy-dom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import type { TerminalPluginPalette } from '../../../../../../shared/terminal-themes/terminal-color-overrides'
import { useAppStore } from '@/store/index'
import { TerminalWindowSection } from './TerminalWindowSection'

const GITHUB_DARK_HIGH_CONTRAST =
  'plugin:stablyai.orca-github-vscode-theme:github-dark-high-contrast'

const GITHUB_DARK_HIGH_CONTRAST_PALETTE: TerminalPluginPalette = {
  id: GITHUB_DARK_HIGH_CONTRAST,
  colors: {
    foreground: '#f0f3f6',
    background: '#010409',
    cursor: '#71b7ff',
    selectionBackground: '#ffffff',
    black: '#7a828e',
    red: '#ff9492',
    green: '#26cd4d',
    yellow: '#f0b72f',
    blue: '#71b7ff',
    magenta: '#cb9eff',
    cyan: '#39c5cf',
    white: '#d9dee3',
    brightBlack: '#9ea7b3',
    brightRed: '#ffb1af',
    brightGreen: '#4ae168',
    brightYellow: '#f7c843',
    brightBlue: '#91cbff',
    brightMagenta: '#dbb7ff',
    brightCyan: '#56d4dd',
    brightWhite: '#ffffff'
  }
}

describe('TerminalWindowSection color override swatches', () => {
  afterEach(() => {
    cleanup()
  })

  it('shows the selected theme color in an empty override swatch', () => {
    useAppStore.setState({ settingsSearchQuery: '' })
    render(
      <TerminalWindowSection
        colorOverrideSlot="dark"
        updateSettings={() => {}}
        settings={{
          ...getDefaultSettings('/tmp'),
          terminalThemeDark: GITHUB_DARK_HIGH_CONTRAST,
          terminalPluginPalettes: [GITHUB_DARK_HIGH_CONTRAST_PALETTE]
        }}
      />
    )

    const row = screen.getByText('Selection background').closest('[data-settings-row]')
    const swatch = row?.querySelector('input[type="color"]')
    if (!(swatch instanceof HTMLInputElement)) {
      throw new Error('selection background swatch missing')
    }
    expect(swatch.value).toBe('#ffffff')
  })

  it('shows the default dark theme color when the selected plugin palette is switched off', () => {
    useAppStore.setState({ settingsSearchQuery: '' })
    render(
      <TerminalWindowSection
        colorOverrideSlot="dark"
        updateSettings={() => {}}
        settings={{
          ...getDefaultSettings('/tmp'),
          pluginSystemEnabled: false,
          terminalThemeDark: GITHUB_DARK_HIGH_CONTRAST,
          terminalPluginPalettes: [GITHUB_DARK_HIGH_CONTRAST_PALETTE]
        }}
      />
    )

    const row = screen.getByText('Selection background').closest('[data-settings-row]')
    const swatch = row?.querySelector('input[type="color"]')
    if (!(swatch instanceof HTMLInputElement)) {
      throw new Error('selection background swatch missing')
    }
    expect(swatch.value).toBe('#5a7898')
  })
})
