# Night City 2045 Interactive Atlas

An unofficial Cyberpunk RED campaign reference for browsing Night City in 2045. This repository holds the web app and the supplied atlas layers, not the sourcebook PDF.

## Location IDs

Use a stable district mnemonic, a hyphen, the original entry number padded to at least two digits, and any original alphabetic suffix in uppercase. Examples: `LE-01` (Little Europe #1), `UM-01` (Upper Marina #1), `DT-01` (Downtown #1), `UD-11A` (University District #11a). The guide’s A–X district letters are retained as alternate references. Never renumber entries to accommodate additions. Campaign additions should use a separate `-C01` sequence (e.g. `DT-C01`).

The location index records the guide's printed page numbers, rather than copying the sourcebook's prose. Map placements are in original 6600 × 10200 atlas pixels, origin at top left; null coordinates mean not yet placed. Approximate points are explicitly flagged until verified. The supplied map artwork is credited to R. Talsorian Games; Cyberpunk RED and Night City are their respective rights holders' properties. This is a fan-made campaign tool, not an official product.

## Running

Open `index.html` or serve the repository root with any static web server. For GitHub Pages, select the `main` branch and `/ (root)` in Settings → Pages. No build step or external libraries required. The map supports user-selected local atlas files as a fallback.
