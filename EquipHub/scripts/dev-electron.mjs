// Build and run the same bundled frontend as the Windows installer.
// Invoke via npm run dev:electron from EquipHub (works in PowerShell too).
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const desktop = path.resolve(frontend, '..', 'desktop');
const desktopPackage = path.join(desktop, 'package.json');
const dist = path.join(frontend, 'dist');
const web = path.join(desktop, 'web');
const npm = process.env.npm_execpath;
const prepareOnly = process.argv.includes('--prepare-only');

function runNpm(args, cwd) {
  // Launch npm's JavaScript CLI directly rather than npm.cmd/npm.ps1.
  const result = spawnSync(process.execPath, [npm, ...args], {
    cwd,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`npm ${args.join(' ')} failed (${result.status ?? result.signal ?? 'unknown status'}).`);
  }
}

function desktopDependenciesReady() {
  try {
    const require = createRequire(desktopPackage);
    const manifest = JSON.parse(readFileSync(desktopPackage, 'utf8'));
    const electron = require('electron');
    return typeof electron === 'string' && existsSync(electron)
      && require('electron/package.json').version === manifest.devDependencies.electron
      && require('electron-updater/package.json').version === manifest.dependencies['electron-updater'];
  } catch {
    return false;
  }
}

try {
  if (!npm || !existsSync(npm)) {
    throw new Error('Please start this script with npm run dev:electron.');
  }
  if (!existsSync(desktopPackage)) {
    throw new Error('The sibling desktop folder is missing. Pull or clone the complete EquipHub GitHub repository.');
  }
  if (!existsSync(path.join(frontend, 'node_modules', 'vite', 'package.json'))) {
    throw new Error('Frontend dependencies are missing. Run npm ci --legacy-peer-deps in EquipHub first.');
  }

  console.log('[EquipHub] Building the desktop frontend...');
  runNpm(['run', 'build'], frontend);
  if (!existsSync(path.join(dist, 'index.html'))) {
    throw new Error('The frontend build did not produce dist/index.html.');
  }
  // web is a generated directory, not the source tree or user data.
  rmSync(web, { recursive: true, force: true });
  cpSync(dist, web, { recursive: true });
  console.log('[EquipHub] Desktop frontend is ready.');

  if (!prepareOnly) {
    if (!desktopDependenciesReady()) {
      console.log('[EquipHub] Installing Electron dependencies (first run may take a few minutes)...');
      runNpm(['ci', '--include=dev'], desktop);
      if (!desktopDependenciesReady()) {
        throw new Error('Electron dependencies or its executable are missing after installation.');
      }
    }
    console.log('[EquipHub] Opening Electron...');
    runNpm(['run', 'start'], desktop);
  }
} catch (error) {
  console.error('[EquipHub]', error.message);
  process.exitCode = 1;
}
