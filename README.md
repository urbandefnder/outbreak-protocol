# Outbreak Protocol — vertical slice prototype
Self-contained HTML5 canvas game (vanilla JS, no backend). Open `index.html` via any static server.
- Tuning: edit the `CONFIG` object at the top of `game.js`.
- Debug: append `?debug=1` for 1×/4×/10× speed and a +supplies/biomass button.
- Tests: `python3 -m http.server 8123 & node test.js && node test2.js` (Playwright, 390×844).
- Art v2: AI-generated sources live in gen/ (magenta chroma). Rebuild assets/ + art_sheet.png with python3 tools_art.py (needs Pillow, numpy, scipy). Old crop-based sprites backed up in assets_old/.
- Title screen pauses the sim; add ?notitle to skip it. Screenshot test: node test_v2.js; balance test: node test3.js.
