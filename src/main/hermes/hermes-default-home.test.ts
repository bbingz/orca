import { afterEach, expect, it } from 'vitest'
import { resolveDefaultHermesHome } from './hermes-default-home'

const paths =
  process.platform === 'win32'
    ? {
        homeDir: 'C:\\Users\\ada',
        dotfolder: 'C:\\Users\\ada\\.hermes',
        processLocal: 'C:\\Users\\ada\\AppData\\Local',
        processHome: 'C:\\Users\\ada\\AppData\\Local\\hermes'
      }
    : {
        homeDir: '/Users/ada',
        dotfolder: '/Users/ada/.hermes',
        processLocal: '/Users/ada/AppData/Local',
        processHome: '/Users/ada/AppData/Local/hermes'
      }

const originalLocalAppData = process.env.LOCALAPPDATA

afterEach(() => {
  if (originalLocalAppData === undefined) {
    delete process.env.LOCALAPPDATA
  } else {
    process.env.LOCALAPPDATA = originalLocalAppData
  }
})

it('uses the process LOCALAPPDATA when the supplied env does not set it', () => {
  process.env.LOCALAPPDATA = paths.processLocal
  expect(
    resolveDefaultHermesHome({
      platform: 'win32',
      homeDir: paths.homeDir,
      env: { PATH: '/usr/bin' },
      directoryExists: (candidate) =>
        candidate === paths.processHome || candidate === paths.dotfolder
    })
  ).toBe(paths.processHome)
})
