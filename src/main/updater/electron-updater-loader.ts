import type { autoUpdater as electronUpdaterAutoUpdater } from 'electron-updater'
import { installAppImageUpdateRelaunchArgs } from './linux-package/appimage-update-relaunch-args'

export type ElectronAutoUpdater = typeof electronUpdaterAutoUpdater

function readPackagedElectronAutoUpdater(): ElectronAutoUpdater {
  // Loading validates app.getVersion(); defer until packaged-update guards pass.
  return require('electron-updater').autoUpdater
}

export function loadElectronAutoUpdater(): ElectronAutoUpdater
export function loadElectronAutoUpdater<T>(requireUpdater: () => { autoUpdater: T }): T
export function loadElectronAutoUpdater<T>(
  requireUpdater?: () => { autoUpdater: T }
): ElectronAutoUpdater | T {
  installAppImageUpdateRelaunchArgs()
  if (requireUpdater) {
    return requireUpdater().autoUpdater
  }
  return readPackagedElectronAutoUpdater()
}
