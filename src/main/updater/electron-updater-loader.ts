import type { autoUpdater as electronUpdaterAutoUpdater } from 'electron-updater'
import { installAppImageUpdateRelaunchArgs } from './linux-package/appimage-update-relaunch-args'

export type ElectronAutoUpdater = typeof electronUpdaterAutoUpdater

export function loadElectronAutoUpdater(): ElectronAutoUpdater {
  // Loading validates app.getVersion(); defer until packaged-update guards pass.
  return loadPatchedElectronAutoUpdater(
    () => require('electron-updater') as { autoUpdater: ElectronAutoUpdater }
  )
}

export function loadPatchedElectronAutoUpdater<T>(requireUpdater: () => { autoUpdater: T }): T {
  installAppImageUpdateRelaunchArgs()
  return requireUpdater().autoUpdater
}
