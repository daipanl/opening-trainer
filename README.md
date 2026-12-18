# Opening trainer

An offline chess opening trainer for iPad. You play Black against White's book moves. The app is one self-contained page (`index.html`). A service worker (`sw.js`) caches it, so once it has been opened it works with no connection.

Install it on the iPad: open the GitHub Pages link in Safari, tap Share, then tap **Add to Home Screen**.

## Updating the openings

The opening lines are built from `source/openings.csv`. To rebuild, run `parse.py` to produce `lines.json`. Then run `build.py` next to `app.src.html`, `pieces.css` and an esbuild IIFE bundle of chess.js (`chess.iife.js`). It writes `dist/`.

Credits: move logic is [chess.js](https://github.com/jhlywa/chess.js) (BSD-2). Piece art is the cburnett set (via chessground).
