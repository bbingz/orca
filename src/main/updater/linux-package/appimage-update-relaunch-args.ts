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

const USER_DATA_DIR = '--user-data-dir'

let installed = false

function appImageUpdateRelaunchArgs(argv: readonly string[]): string[] {
  const args: string[] = []
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--') {
      break
    }
    if (arg === USER_DATA_DIR) {
      const value = argv[index + 1]
      if (value && !value.startsWith('--')) {
        args.push(arg, value)
        index += 1
      }
      continue
    }
    if (arg.startsWith(`${USER_DATA_DIR}=`) && arg.length > USER_DATA_DIR.length + 1) {
      args.push(arg)
    }
  }
  return args
}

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
      // Replay only the data-root switch. Other launch args include one-shot debugger flags.
      const nextArgs = args.length === 0 ? appImageUpdateRelaunchArgs(process.argv) : args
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
