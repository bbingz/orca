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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

let installed = false

export function installAppImageUpdateRelaunchArgs(): void {
  if (installed) {
    return
  }
  const loaded: unknown = require('electron-updater/out/AppImageUpdater')
  const updater = isRecord(loaded) ? loaded.AppImageUpdater : undefined
  const prototype = typeof updater === 'function' ? updater.prototype : undefined
  if (!isRecord(prototype) || typeof prototype.doInstall !== 'function') {
    throw new Error('AppImageUpdater.doInstall is unavailable')
  }
  const doInstall = prototype.doInstall
  prototype.doInstall = function (this: AppImageInstallHost, options: InstallOptions): boolean {
    const spawnLog = this.spawnLog
    this.spawnLog = (cmd, args = [], env, stdio) => {
      // Only the upstream empty relaunch list is rewritten; a future explicit list stays intact.
      const nextArgs = args.length === 0 ? process.argv.slice(1) : args
      return spawnLog.call(this, cmd, nextArgs, env, stdio)
    }
    try {
      return doInstall.call(this, options) === true
    } finally {
      this.spawnLog = spawnLog
    }
  }
  installed = true
}
