# indietrip-updates

Public update feed for the **indieTrip** Android app (direct/sideload build).

- `update.json` — the latest version, its download link, SHA-256 checksum and release notes. The app reads this.
- `indieTrip-<version>-direct.apk` — the latest signed APK.

The app only installs an APK that is newer, matches the checksum and is signed with the same key as the copy
already on the phone. To install manually, download the APK on your phone and open it.
- `app/` — the web app for iPhone and other browsers: https://indiebuilds-in.github.io/indietrip-updates/app/
- `index.html` (pictures in `page/`) — the download page: https://indiebuilds-in.github.io/indietrip-updates/ (`#hi` opens it in Hindi). It finds the newest APK through `update.json`.
- `join.html` — the page invite links open.
- `.github/workflows/release.yml` — attaches each new APK to a GitHub release, where GitHub counts downloads. It
  writes the total to `downloads.json` on the branch `stats` every hour, and the download page shows it. Don't delete old releases: their counts go with them.
