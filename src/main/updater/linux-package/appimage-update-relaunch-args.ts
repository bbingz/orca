import type { InstallOptions } from 'electron-updater/out/BaseUpdater'

type SpawnLog = (
  cmd: string,
  args?: string[],
  env?: NodeJS.ProcessEnv,
  stdio?: unknown
) => Promise<boolean>

type AppImageInstallHost = {
  spawnLog: SpawnLog
}

type AppImageDoInstall = (this: AppImageInstallHost, options: InstallOptions) => boolean

let installed = false

export function installAppImageUpdateRelaunchArgs(): void {
  if (installed) {
    return
  }
  installed = true
  const { AppImageUpdater } = require('electron-updater/out/AppImageUpdater') as {
    AppImageUpdater: { prototype: { doInstall: AppImageDoInstall } }
  }
  const doInstall = AppImageUpdater.prototype.doInstall
  AppImageUpdater.prototype.doInstall = function (
    this: AppImageInstallHost,
    options: InstallOptions
  ): boolean {
    const spawnLog = this.spawnLog
    this.spawnLog = (cmd, args = [], env, stdio) => {
      // Only the upstream empty relaunch list is rewritten; a future explicit list stays intact.
      const nextArgs = args.length === 0 ? process.argv.slice(1) : args
      return spawnLog.call(this, cmd, nextArgs, env, stdio)
    }
    try {
      return doInstall.call(this, options)
    } finally {
      this.spawnLog = spawnLog
    }
  }
}
