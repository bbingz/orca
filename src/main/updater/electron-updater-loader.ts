import type { autoUpdater as electronUpdaterAutoUpdater } from 'electron-updater'
import { installAppImageUpdateRelaunchArgs } from './linux-package/appimage-update-relaunch-args'

export type ElectronAutoUpdater = typeof electronUpdaterAutoUpdater

export function loadElectronAutoUpdater<T = ElectronAutoUpdater>(
  requireUpdater: () => { autoUpdater: T } = () =>
    // Loading validates app.getVersion(); defer until packaged-update guards pass.
    require('electron-updater') as { autoUpdater: T }
): T {
  installAppImageUpdateRelaunchArgs()
  return requireUpdater().autoUpdater
}
