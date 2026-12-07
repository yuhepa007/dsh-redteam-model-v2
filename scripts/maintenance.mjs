// Post-install maintenance for bundle-only mode (dsh.bundle.bundleOnly):
// 1. Mirror the 17 embedded sub-plugins into the profile's
//    node_modules/@dsh-external/ as symlinks (the host resolves the patch rows
//    by package name, so each name must resolve in the profile).
// 2. Deploy the ten agent presets from the INSTALLED collection copy.
//
// Run once after `dsh plugin --profile <name> add <pkg>` (idempotent, safe to re-run).
// Usage: node scripts/maintenance.mjs [profileName]   (default: web)
import { readFileSync, existsSync, mkdirSync, symlinkSync, lstatSync, readlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { installOne, deployModes, scanPlugins, scanModes } from '../lib/index.js'

// DSH desktop profile is 'desktop', DSH web is 'web'
const profile = process.argv[2] ?? (process.env.DSH_PROFILE ?? 'web')
const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
const collectionPkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const bundleOnly = collectionPkg.dsh?.bundle?.bundleOnly === true
const names = scanPlugins().map(p => p.name)
console.log(`packaged plugins: ${names.length} (bundle-only: ${bundleOnly})`)

for (const name of names) {
  if (bundleOnly) { console.log(`SKIP ${name} (embedded in collection)`); continue }
  try {
    const result = await installOne(name, {
      onProgress: (phase, percent) => console.log(`  ${name}: ${phase}${percent === undefined ? '' : ` (${percent}%)`}`),
    })
    console.log(`OK ${result}`)
  } catch (error) {
    console.log(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

if (bundleOnly) {
  const extDir = join(dshHome, 'profiles', profile, 'node_modules', '@dsh-external')
  const pluginsDir = join(extDir, 'dsh-redteam-model', 'plugins')
  mkdirSync(extDir, { recursive: true })
  let linked = 0
  for (const name of names) {
    const target = join(pluginsDir, name)
    const link = join(extDir, name)
    if (!existsSync(target)) { console.log(`LINK SKIP ${name}: target missing`); continue }
    try {
      if (lstatSync(link).isSymbolicLink() && readlinkSync(link) === `dsh-redteam-model/plugins/${name}`) {
        linked++
        continue
      }
    } catch { /* no link yet */ }
    // Windows: junctions work without elevation (symlinks need admin);
    // Node resolves junctions transparently for require/import.
    const linkType = process.platform === 'win32' ? 'junction' : 'dir'
    try { symlinkSync(`dsh-redteam-model/plugins/${name}`, link, linkType) } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    linked++
  }
  console.log(`profile symlinks: ${linked}/${names.length}`)
}

const modes = scanModes().map(m => m.id)
console.log(`packaged modes: ${modes.length}`)
try {
  // Deploy from the INSTALLED collection copy so preset-plane plugin rows are
  // rewritten against its plugins/ tree (portable absolute file: URLs).
  const installedRoot = join(dshHome, 'profiles', profile, 'node_modules', '@dsh-external', 'dsh-redteam-model')
  const detail = deployModes(installedRoot, (phase, percent) => console.log(`deploy: ${phase}${percent === undefined ? '' : ` (${percent}%)`}`))
  console.log(`DEPLOY RESULT: ${detail}`)
} catch (error) {
  console.log(`DEPLOY FAIL: ${error instanceof Error ? error.message : String(error)}`)
}
