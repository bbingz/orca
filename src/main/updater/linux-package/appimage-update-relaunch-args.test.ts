import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppImageUpdater } from 'electron-updater/out/AppImageUpdater'
import type { InstallOptions } from 'electron-updater/out/BaseUpdater'
import { loadElectronAutoUpdater } from '../electron-updater-loader'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

function relaunchArgs(argv: string[]): string[] {
  const root = mkdtempSync(join(tmpdir(), 'orca-appimage-relaunch-'))
  roots.push(root)
  const appImage = join(root, 'Orca.AppImage')
  const installer = join(root, 'pending-Orca.AppImage')
  writeFileSync(appImage, '')
  writeFileSync(installer, '')
  const previousAppImage = process.env.APPIMAGE
  const previousArgv = process.argv
  process.env.APPIMAGE = appImage
  process.argv = argv
  const spawnLog = vi.fn((_cmd: string, _args?: string[]) => Promise.resolve(true))
  const options: InstallOptions = {
    isSilent: false,
    isForceRunAfter: true,
    isAdminRightsRequired: false
  }
  try {
    loadElectronAutoUpdater(() => ({ autoUpdater: null }))
    AppImageUpdater.prototype['doInstall'].call(
      {
        installerPath: installer,
        spawnLog,
        dispatchError: () => undefined,
        emit: () => false
      },
      options
    )
    return spawnLog.mock.calls[0]?.[1] ?? []
  } finally {
    process.argv = previousArgv
    if (previousAppImage === undefined) {
      delete process.env.APPIMAGE
    } else {
      process.env.APPIMAGE = previousAppImage
    }
  }
}

describe('AppImage update relaunch arguments', () => {
  it('replays the desktop --user-data-dir that electron-updater drops', () => {
    expect(
      relaunchArgs([
        '/home/u/Applications/orca-linux.AppImage',
        '--user-data-dir=/home/u/.config/orca-desktop'
      ])
    ).toEqual(['--user-data-dir=/home/u/.config/orca-desktop'])
  })

  it('keeps a split --user-data-dir value and drops other launch arguments', () => {
    expect(
      relaunchArgs([
        '/home/u/Applications/orca-linux.AppImage',
        '--inspect-brk',
        '--user-data-dir',
        '/home/u/.config/orca desktop',
        'file:///tmp/note.md'
      ])
    ).toEqual(['--user-data-dir', '/home/u/.config/orca desktop'])
  })

  it('keeps a switch before -- and ignores one after it', () => {
    expect(
      relaunchArgs([
        '/home/u/Applications/orca-linux.AppImage',
        '--user-data-dir=/home/u/.config/orca-desktop',
        '--',
        '--user-data-dir=/tmp/profile'
      ])
    ).toEqual(['--user-data-dir=/home/u/.config/orca-desktop'])
  })
})
