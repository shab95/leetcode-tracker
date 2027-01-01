# Solve public landing export

`index.html` owns the landing markup between `solve-landing` markers. The signed-out app and public export share that markup, `styles.css`, `solve-landing.css`, and the API-independent `solve-landing.js`. App-only status messages are wrapped in `solve-app-only` markers and removed from the export. Keep those markers and the production links in sync when editing the landing page; the builder fails if expected markup changes.

The first part of the page is four scenes: a dial of problems, an editor that types itself, the calendar of returns, and the six-month graph. The story stays in place on the screen while the reader scrolls through it, and one scene changes into the next there: its words leave, the marks travel, the next words arrive. A change begins on its own soon after the reader sets off and plays in a second, and scrolling on pushes it along, so it can run ahead of the scroll but never fall behind. Keep that rule: a change that only follows a clock skips scenes when someone scrolls fast. Everything also moves up a little with every bit of scrolling, so the page never seems to stop, and the last scene gathers speed until it moves with the page. The lengths are the constants at the top of `solve-landing.js`. All four scenes are drawn with the same 182 marks on one canvas, which sits in a track exactly as tall as the story, so it can never cover the sections below. The page takes its final height before the drawing's data loads, and it restores the scroll position itself on a reload. When a window is too short or the text too large for the scenes to fit, or a script is missing, they stack as ordinary sections. With reduced motion the scenes follow each other down the page, each keeps its own marks and nothing travels.

The app shows the text about submitting from Solve (`data-with-submit`) only with `FEATURE_EXTENSION_SUBMIT_COPY` on, and `data-without-submit` otherwise. The exported page always uses `data-without-submit`; swap the two `hidden` attributes in `index.html` once the Web Store has extension 0.5.0.

Visitors choose how many problems they plan to do, a day or a week, and their LeetCode level. The heading, graph and shaded range follow. The numbers come from `solve-landing-data.js`. `node tools/build-landing-pace.js` (over an hour) writes it by running the real v4 picker for six months at every pace on offer, three times for each level. A level is a range of new Mediums solved unaided: 10 to 30% for a beginner, 40 to 60% for intermediate, 70 to 90% for an expert. The range is the lowest and highest result, rounded outward. Run it again after changing the picker, then update the fallback numbers in `index.html`. The return dates in the calendar scene are written by hand from the v4 schedule. The research lives on its own page, `research.html`, served by the app at `/research`.

From this checkout, with Node installed, build into a **new** absolute directory outside the checkout. Its parent must already exist and must not resolve through a symlink:

```sh
OUTPUT_PARENT="$(cd "$(mktemp -d "${TMPDIR:-/tmp}/solve-site.XXXXXX")" && pwd -P)"
node tools/build-solve-site.js "$OUTPUT_PARENT/static"
node --test tests/solve-site.test.js
npx playwright test tests/browser/solve-site.spec.js
```

The build refuses to overwrite a directory and copies only the landing HTML, two stylesheets, the landing script and its data, the font, icon, and a fixed Railway `_redirects` file. To rebuild, choose another new output directory. Serve the files with any static HTTP server to preview; opening `index.html` directly is not the deployment test. The page has no application server or dynamic routes or service worker. Its fixed sign-in, app, legal, import guide and extension links point to production; authentication and imported history remain on the existing app origin. It does not accept a redirect target from the URL.

For a reproducible release, commit the landing markup, shared assets, builder and tests, check out that exact commit, and confirm `git status --porcelain` is empty before building. Record `git rev-parse HEAD` and the SHA-256 hashes of the exported files. A commit ID alone does not describe a dirty working tree; the current work in progress is not a frozen release. The HTML includes content-derived query versions for both stylesheets and the landing script, calculated from the same bytes written to the export. Two builds from identical inputs produce identical files, which the unit test checks. The static host must retain query strings in its cache key; confirm this on the deployed Website when publishing. Rebuild into a fresh directory after every source edit and re-run the tests before publishing.

The public canonical URL is https://trysolve.up.railway.app/. The existing authenticated app remains at its production origin.

A static host needs to serve the exported files at its root with their normal HTML, CSS, JavaScript and SVG content types. Select this output directory as the public directory if the chosen host supports static sites, then verify the published page and its production links. Railway [documents static Websites and `_redirects`](https://docs.railway.com/websites). The repository's pinned Railway CLI does not support Websites. For a later deployment, install a supported CLI into an isolated temporary directory rather than changing this repository:

```sh
RAILWAY_CLI_DIR="$(mktemp -d "${TMPDIR:-/tmp}/solve-railway-cli.XXXXXX")"
npm install --prefix "$RAILWAY_CLI_DIR" @railway/cli@5.91.2
"$RAILWAY_CLI_DIR/node_modules/.bin/railway" --version
"$RAILWAY_CLI_DIR/node_modules/.bin/railway" up --help
```

After separately choosing or creating the intended Website and confirming its project, environment and service identifiers, this is the deployment command; **it uploads and publishes**:

```sh
: "${SOLVE_WEBSITE_PROJECT_ID:?Set the intended Website project ID}"
: "${SOLVE_WEBSITE_ENVIRONMENT:?Set the intended Website environment}"
: "${SOLVE_WEBSITE_SERVICE:?Set the intended Website service}"
"$RAILWAY_CLI_DIR/node_modules/.bin/railway" up "$OUTPUT_PARENT/static" --path-as-root --website \
  --project "$SOLVE_WEBSITE_PROJECT_ID" --environment "$SOLVE_WEBSITE_ENVIRONMENT" \
  --service "$SOLVE_WEBSITE_SERVICE"
```

Set those three variables to the intended Website identifiers first. Verify them before running the command; do not target the existing app service. The CLI can create a Website when its specified target does not exist. The fixed 302 rules send `/app` and `/practice` to the existing app root and the other named paths to their production equivalents. The rules have no wildcards. Verify them on a deployment before sharing the short links; local static previews do not process Railway routing files. This export does not create or deploy a Railway service.
