# developers.homebridge.io/analytics

This repo contains the Homebridge Plugin Analytics site

https://developers.homebridge.io/analytics

And some static reports

* [By npm Downloads in the last week](./plugin_summary_downloads_report.md)
* [By Release in the last 12 months](./plugin_summary_release_report.md)
* [All plugins in the Certified by Homebridge program](./plugin_summary_program_report.md)
* [All verified plugins](./plugin_summary_verified_report.md)

## Linking to a filtered view

The site reads its filters and sorting from the query string, and updates the URL as they change, so any view can be shared as a link. Values left at their defaults are left out of the URL, and unknown parameters are ignored.

| Parameter | Values | Default |
| --- | --- | --- |
| `name`, `description`, `version`, `owner` | Text, matched anywhere in the field, case-insensitive | |
| `downloads` | npm downloads last week, a number | |
| `downloadsComparison` | `equal`, `greater`, `less` | `equal` |
| `githubStars` | GitHub stars, a number | |
| `githubStarsComparison` | `equal`, `greater`, `less` | `equal` |
| `created` | Date, `YYYY-MM-DD` | |
| `createdComparison` | `after`, `before` | `after` |
| `lastUpdated` | Date, `YYYY-MM-DD` | |
| `lastUpdatedComparison` | `after`, `before` | `after` |
| `verified` | `true`, `false` | |
| `homebridge2Compatibility` | `Supported`, `Not ready`, `Moved` | |
| `transport` | `HAP`, `Matter`, `HAP + Matter` | |
| `inProgram` | `true`, `false`: is the plugin in the [Certified by Homebridge](https://github.com/homebridge/plugins/wiki/Certified-by-Homebridge) program | |
| `certified` | `true`, `false` | |
| `coMaintained` | `true`, `false`: is the plugin [co-maintained with Homebridge](https://github.com/homebridge/plugins/wiki/Co-maintained-with-Homebridge). Its name starts with `@homebridge-plugins/`, and it has not moved to a new name | |
| `starDataQuality` | `potential-mismatch`: the stars may be for another project (⚠), `no-mismatch` | |
| `sort` | `name`, `description`, `version`, `owner`, `downloads`, `githubStars`, `created`, `lastUpdated`, `homebridge2Compatibility`, `certified`, `verified`, `transport` | |
| `order` | `desc`; anything else sorts ascending | |

`verified`, `homebridge2Compatibility`, `transport`, `inProgram`, `certified`, `coMaintained` and `starDataQuality` take one value or several, separated by commas: a plugin is shown if it matches one of them. Without the parameter, all options are checked. With `none`, no option is checked and no plugin is shown.

Values with spaces or `+` must be URL-encoded, e.g. `Not%20ready` or `HAP%20%2B%20Matter`.

Examples:

* [Certified plugins](https://developers.homebridge.io/analytics/?certified=true): `?certified=true`
* [Plugins awaiting certification, most downloaded first](https://developers.homebridge.io/analytics/?inProgram=true&certified=false&sort=downloads&order=desc): `?inProgram=true&certified=false&sort=downloads&order=desc`
* [Co-maintained plugins](https://developers.homebridge.io/analytics/?coMaintained=true): `?coMaintained=true`
* [Plugins that support Matter, with or without HAP](https://developers.homebridge.io/analytics/?transport=Matter,HAP%20%2B%20Matter): `?transport=Matter,HAP%20%2B%20Matter`
* [Verified plugins](https://developers.homebridge.io/analytics/?verified=true): `?verified=true`
* [Verified plugins not ready for Homebridge 2, most downloaded first](https://developers.homebridge.io/analytics/?verified=true&homebridge2Compatibility=Not%20ready&sort=downloads&order=desc): `?verified=true&homebridge2Compatibility=Not%20ready&sort=downloads&order=desc`
* [More than 100 downloads last week, updated since 2026-01-01](https://developers.homebridge.io/analytics/?downloads=100&downloadsComparison=greater&lastUpdated=2026-01-01): `?downloads=100&downloadsComparison=greater&lastUpdated=2026-01-01`

## Homebridge 2 status

* **Supported**: the plugin's `engines.homebridge` names Homebridge 2, with a range starting `^2` or `>=2`.
* **Moved**: this package does not, but the plugin has moved to a new package, which has its own row. The page links to it below the old name.
* **Not ready**: neither of the above.

The new names come from [`has-scope-plugins.json`](https://github.com/homebridge/plugins/blob/latest/has-scope-plugins.json) in `homebridge/plugins`.

## The Add Plugins page of the Homebridge UI

The Homebridge UI shows this site with `?insideUi=true&view=addPlugins` as its own page to find and install plugins. Older versions of the UI do not ask for this view and keep the table.

The page reads `add_plugins.json`, a small list with only what it shows. `npm run add-plugins` in `scripts` makes it from `homebridge_plugins.json`, and the daily job does that too. The UI gives the page its texts and the installed plugins, and opens the windows to read about a plugin and to install it.

## Data collection

GitHub star counts are cached in `homebridge_plugins.json` and refreshed incrementally. With `GITHUB_TOKEN` configured, the collector refreshes at most 4,000 repositories per run and considers counts fresh for seven days. Unauthenticated runs are capped at 50 requests. Set `GITHUB_STAR_REQUEST_LIMIT`, `GITHUB_STAR_REFRESH_DAYS`, or `GITHUB_STAR_CONCURRENCY` to override the authenticated defaults.

The collector also looks for each plugin in its linked GitHub repository, because many copies of a plugin still link to the original. It reads `package.json` at the top and in the usual folders of repositories with several packages:

* The plugin is there, or its new name if it moved: no warning.
* The repository is by the same person (an npm maintainer or the scope is the owner, or both packages share a maintainer): no warning.
* It has another plugin from our list: `repoPackage` is that name, and the page shows ⚠ "These stars belong to …".
* Otherwise it is not clear: `repoPackage` is `null` if the repository also has another name than the plugin, and the page says that the plugin was not found.

`repoCheckedAt` is the date of the check. A plugin without it was not checked yet and has no warning. Results are kept for seven days, and a run checks at most 1,500 plugins, those with the most stars first. A failed request keeps the last result. Set `REPO_CHECK_REQUEST_LIMIT`, `REPO_CHECK_REFRESH_DAYS`, or `REPO_CHECK_CONCURRENCY` to override the defaults.

npm download counts for unscoped packages use bulk requests. Because npm does not support scoped packages in bulk lookups, scoped counts are cached and refreshed incrementally (100 per run by default). Transient failures are retried, and cached counts are retained if npm rate-limits the collector. Set `NPM_SCOPED_DOWNLOAD_REQUEST_LIMIT`, `NPM_DOWNLOAD_REFRESH_DAYS`, or `NPM_DOWNLOAD_REQUEST_DELAY_MS` to override those defaults.

The `inProgram`, `certified` and `verified` fields come from [`certified-program.json`](https://github.com/homebridge/plugins/blob/latest/certified-program.json) in `homebridge/plugins`. A plugin is certified when nothing is `open` for it. That file changes several times a day, and this site reads it once a day. If it cannot be read, the values from the previous run are kept.

The `icon` field comes from [`plugin-icons.json`](https://github.com/homebridge/plugins/blob/latest/plugin-icons.json) in the same repository. The page loads the icons from there, and shows the Homebridge logo for a plugin without one.

The production collector paginates through all Homebridge plugins reported by npm, deduplicates package names, and stops if npm repeats a page. Set `PLUGIN_LIMIT` to a positive number only when a smaller local test run is desired. `MAX_PLUGIN_SEARCH_PAGES` defaults to 100 as a defensive safeguard against upstream pagination failures.
