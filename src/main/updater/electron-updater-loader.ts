import type { autoUpdater as electronUpdaterAutoUpdater } from 'electron-updater'
import { installAppImageUpdateRelaunchArgs } from './linux-package/appimage-update-relaunch-args'

export type ElectronAutoUpdater = typeof electronUpdaterAutoUpdater

export function loadElectronAutoUpdater<T = ElectronAutoUpdater>(
  requireUpdater: () => { autoUpdater: T } = () =>
    // Loading validates app.getVersion(); defer until packaged-update guards pass.
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: require() returns the electron-updater module; only autoUpdater is read, and T defaults to that export.
    require('electron-updater') as { autoUpdater: T }
): T {
  installAppImageUpdateRelaunchArgs()
  return requireUpdater().autoUpdater
}
