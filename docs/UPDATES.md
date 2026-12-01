# Updates

GitChan checks for new versions with electron-updater when it starts and every 24 hours. Development builds never check.

## What the app does

| Mode | When | Behavior |
| --- | --- | --- |
| Automatic | Updates are on, on Windows, Linux, or a macOS build signed with a Developer ID | Checks, downloads in the background, and offers **Restart** when the update is ready. |
| Announce only | Updates are on, on a macOS build without a Developer ID signature | Checks, then shows **An update is available** in the tray menu. Clicking it opens a dialog with a link to the download page. It never downloads or installs, because macOS only installs updates into signed apps. |
| Off | A policy file or the environment turns updates off | Makes no update requests. **Check for updates** explains that updates are off and who turned them off. |

The app log records the mode at startup, for example `Automatic updates are on (channel stable, feed GitHub Releases)`.

## Channels

- `stable`, the default, follows the GitHub release marked **Latest**. Pre-releases are ignored. While no release is marked Latest, a check finds nothing and the log says so, without an error.
- `prerelease` takes the newest published release, including pre-releases.

## Policy files

GitChan reads two optional JSON files.

| File | Who writes it | Location |
| --- | --- | --- |
| Managed policy | An administrator, for example through MDM | macOS `/Library/Application Support/GitChan/update-policy.json`, Windows `%ProgramData%\GitChan\update-policy.json`, Linux `/etc/gitchan/update-policy.json` |
| User policy | The user | `update-policy.json` in the app data folder: macOS `~/Library/Application Support/gitchan/`, Windows `%APPDATA%\gitchan\`, Linux `~/.config/gitchan/` |

Fields, all optional:

| Field | Values | Default |
| --- | --- | --- |
| `autoUpdate` | `true` or `false` | `true` |
| `channel` | `"stable"` or `"prerelease"` | `"stable"` |
| `feedUrl` | An `https` URL of a folder that holds the update files | GitHub Releases |
| `downloadPageUrl` | An `https` URL shown in the dialogs | The GitHub releases page |

```json
{
  "autoUpdate": true,
  "channel": "stable",
  "feedUrl": "https://updates.example.com/gitchan/",
  "downloadPageUrl": "https://intranet.example.com/gitchan"
}
```

Rules:

- A field in the managed policy wins over the same field in the user policy.
- `GITCHAN_DISABLE_AUTO_UPDATE=1` in the environment turns updates off whatever the files say. It cannot turn them on.
- A policy file that is not valid JSON, is not an object, or has a field with a wrong value turns updates off, and the log says which file and field. Unknown fields only add a warning.
- The app reads the files at startup. Restart it after a change.

## Company mirror

To serve updates from an internal server instead of GitHub, copy these files from each release into one HTTPS folder:

- macOS: `latest-mac.yml`, `GitChan-<version>-universal-mac.zip` and its `.blockmap`
- Windows: `latest.yml`, `GitChan-Setup-<version>.exe` and its `.blockmap`
- Linux: `latest-linux.yml` and `GitChan-<version>.AppImage`

Then point the apps at it in one of two ways:

- Set `feedUrl` in the managed policy. Works with the public builds.
- Build with `GITCHAN_UPDATE_FEED_URL=https://updates.example.com/gitchan/`. The build then writes a generic feed into `app-update.yml`. Use `--publish never` for such a build.

macOS still installs updates only into signed apps. On Windows, a signed build checks that the update is signed by the same publisher.

## Signing

Signing and notarization for releases are described in [BUILD.md](./BUILD.md#release-signing-in-ci).
