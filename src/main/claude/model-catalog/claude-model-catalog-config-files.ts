import { join } from 'node:path'

/** Settings plus the gateway model cache Claude writes under the account config directory. */
export function claudeModelCatalogConfigFiles(configDir: string): string[] {
  return [join(configDir, 'settings.json'), join(configDir, 'cache', 'gateway-models.json')]
}
