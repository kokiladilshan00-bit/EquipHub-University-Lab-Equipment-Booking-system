# EquipHub for Windows

Download the latest `EquipHub-Setup-<version>-x64.exe` from [GitHub Releases](https://github.com/kokiladilshan00-bit/EquipHub-University-Lab-Equipment-Booking-system/releases/latest). Run it and open EquipHub from the Start menu or desktop.

The desktop shell uses the deployed HTTPS EquipHub application and the same shared university database. Internet access is required. Google sign-in opens the system browser and transfers the approved session using an expiring one-time proof. No password, database credential or GitHub token is shipped with the desktop client.

- The app checks for public GitHub releases at startup and hourly, downloads newer versions automatically, and installs when the app closes or the user elects to restart.
- Use **EquipHub → Check for updates** to manually check.
- The `latest.yml`, installer and blockmap must remain together on each release.
- Updates and installers are not Authenticode-signed until the owner supplies a Windows code-signing certificate. Windows SmartScreen may warn; verify the GitHub release source.
- `config.json` points to the repository's existing Vercel deployment. Change it only to a trusted HTTPS EquipHub origin if that deployment changes.

## Maintainer workflow

The **Windows release** GitHub Actions workflow checks TypeScript, tests, and builds the web frontend. For each relevant push to main (or manual Actions run), it packages the Windows x64 installer, then publishes a versioned release using GitHub Actions' own short-lived `github.token` with `contents: write` scoped only to the release job. A personal access token is not needed. Keep the release repository public for anonymous desktop updates. No secrets are required for the release workflow.

Local build on Windows: install Node.js 24, run `npm ci` in this directory, then `npm run dist`. The installer and update metadata appear under `release/`.
