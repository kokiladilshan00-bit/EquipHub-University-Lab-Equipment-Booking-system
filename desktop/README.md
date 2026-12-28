# EquipHub for Windows — Supabase edition

Download the latest `EquipHub-Setup-<version>-x64.exe` from [GitHub Releases](https://github.com/kokiladilshan00-bit/EquipHub-University-Lab-Equipment-Booking-system/releases/latest). Run the installer, then open EquipHub from the Start menu or desktop.

The packaged application includes its React frontend. It calls the EquipHub Supabase Edge Function over HTTPS; it does not load the Vercel site. Internet access is required for the shared database and updates. Database credentials remain in Supabase. The gateway key is the legacy public anonymous JWT, **not** a database password or service-role key. The API individually verifies EquipHub sessions and authorization.

Sign in with your registered email and password. The Windows account's secure credential encryption protects the session in the main process, not renderer localStorage. Closing and reopening EquipHub restores a still-valid session. Logout revokes the server-side session and removes the local file. Sessions expire after 90 days of inactivity or when revoked by password reset/administrator. Google OAuth is not offered by the packaged desktop app, because its previous external browser redirect depended on Vercel; existing Google-only accounts need an administrator-issued password reset before using the desktop.

- Open **Settings → Account → Software updates** to see the installed version, latest release, live download progress, and **Restart & install**. The app checks public GitHub releases at startup and every 10 minutes, downloads newer releases automatically, and installs on exit or chosen restart.
- A new update shows a notice in the app header and a dot on Settings. Use **Check for updates** in Account or the desktop menu to check manually.
- Preserve the publicly available installer, blockmap and latest.yml together.
- Installers are unsigned until the project supplies a Windows code-signing certificate; SmartScreen may show a warning. Verify the release source.

## Maintainer workflow

The Windows release workflow verifies TypeScript, builds and tests the app, bundles the frontend within the installer, then publishes versioned releases using the GitHub Actions-provided `github.token`. No personal access token is needed. It does not deploy the API automatically or require a Supabase secret in GitHub.

The backend source is in `../EquipHub/server.ts` and the Edge adapter in `../EquipHub/supabase`. See the application README for API deployment. On Windows, with Node.js 24, run `npm ci --legacy-peer-deps` in `EquipHub` on a fresh checkout, then `npm run dev:electron` to open the desktop app. It installs missing desktop dependencies and rebuilds the frontend; close and rerun after making changes. To build an installer instead, run `npm run dev:electron -- --prepare-only` from `EquipHub`, then `npm ci` and `npm run dist` from `desktop`. Auto-updates only work in the packaged app.

## VS Code startup and cache troubleshooting

The development app keeps its profile and browser cache separate from the installed app. On Windows, they live under `%LOCALAPPDATA%\EquipHub-Development` (or the per-user app-data directory if needed). The development login is independent of the installed app and persists across subsequent development launches. Windows source previews use software rendering by default; set `$env:EQUIPHUB_DEV_HARDWARE_ACCELERATION = '1'` before running the development command only if testing GPU rendering.

If the terminal says another development window is running, switch to it or close it normally and retry. If Chromium reports an access-denied cache message but the window opens, that message alone does not mean the app failed. Do not run VS Code as administrator or wipe saved session files just to fix a cache warning. Use Node.js 24 LTS to match the tested project engine. Review dependency audit findings separately; avoid forced upgrades that can break the installer.

## Login and native window chrome

The authorization screens use a 52/48 split layout on wider windows and a single-column form on compact windows, with bundled Inter fonts and the original illustrative laboratory photograph. The University of Vavuniya text identifies the academic project; the photograph is not asserted to depict the university's actual facilities.

The Windows title bar uses Electron's native window-controls overlay rather than simulated minimize, maximize, or close buttons. Drag the empty top strip to move the window; open the application menu with the left menu button or Alt. The native menu retains Reload, Check for updates, About, Quit and Edit. Login's footer displays the real desktop version and uses the existing updater; no release checks are simulated in production.

Windows CI tests the actual Electron renderer and captures desktop and compact login previews in the `EquipHub-login-previews` Actions artifact. Its API/update fixtures are isolated to the smoke test; the production app continues to use Supabase.
