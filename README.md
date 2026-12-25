# Jigsaw

Turn any photo into a jigsaw puzzle, from 24 to 2000 pieces. Made for phones, works on computers too.

Photos you add and all progress stay in the browser on the device you play on. Nothing is uploaded.

## Put it online

1. On GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`.
3. The address appears on the same page after a minute or so.

There is no build step. Push a change and the site updates; an installed copy picks it up the second time it is opened.

On an iPhone, add the site to the Home Screen before starting a puzzle. Safari can clear a website's saved data after a week without a visit, and the Home Screen app keeps its own copy.

## Puzzles that come with it

The photos in `puzzles/` are on the shelf the first time the app is opened. To add one, put a JPG in that folder and add its name to `puzzles/list.json`. It shows up the next time the app is opened online. To swap a photo, give the new one a new name.

Everything in `puzzles/` is public, and photos straight from a phone can contain the place they were taken, so remove that first.

## Run it locally

Serve the folder:

```
npx serve
```

Opening `index.html` directly also works, but without the built-in puzzles, installing or offline use.

## Files

| File | What it does |
| --- | --- |
| `js/store.js` | Saves photos and progress |
| `js/cut.js` | Cuts a photo into piece shapes and sorts them by colour |
| `js/table.js` | The puzzle table: drawing, the tray and touch |
| `js/app.js` | The shelf, choosing a size, tools, and moving between screens |
| `puzzles/` | The photos that come with the app |
| `sw.js` | Makes the app work offline |

When you add a file the app needs offline, add it to the list in `sw.js`.

The font is [Gabarito](https://fonts.google.com/specimen/Gabarito), under the SIL Open Font License.
