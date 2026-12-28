# Night City 2045 Interactive Atlas

An unofficial Cyberpunk RED campaign reference for browsing Night City in 2045. This repository holds the web app and the supplied atlas artwork, not the sourcebook PDF.

## Location IDs

Use a stable district mnemonic, a hyphen, the original entry number padded to at least two digits, and any original alphabetic suffix in uppercase. Examples: `LE-01` (Little Europe #1), `UM-01` (Upper Marina #1), `DT-01` (Downtown #1), `UD-11A` (University District #11a). The guide’s A–X district letters are retained as alternate references. Never renumber entries to accommodate additions. Campaign additions should use a separate `-C01` sequence (e.g. `DT-C01`).

The location index records the guide's printed page numbers, rather than copying the sourcebook's prose. Map placements are in original 6600 × 10200 atlas pixels, origin at top left; null coordinates mean not yet placed. Approximate points are explicitly flagged until verified. The supplied map artwork is credited to R. Talsorian Games; Cyberpunk RED and Night City are their respective rights holders' properties. This is a fan-made campaign tool, not an official product.

## Rail network

The separate **Rails** overlay uses the six lines from the sourcebook’s rail flashmap (printed p. 27). All 50 stops have a global ID RL-01 … RL-50, preserving the rail diagram’s original number without colliding with district locations. Transfer stations are stored once, with multiple line IDs. The rail-data.js file records station positions and route centerlines in original atlas pixels. All 50 rail stop positions and route geometry have been reviewed and finalized for the campaign atlas. The source rail network is schematic rather than surveyed entrances or property footprints. The cargo line extends east of the source atlas, so the map becomes wider when Rails is enabled. The Labels, Pins, Logos, and Rails overlays have independent controls; each individual rail line can be filtered. The Executive Monorail loop and its two branches meet at RL-39 (Charter Hill Station).

Downtown’s 23 location pins are verified. Little Europe’s 23 locations are verified, originally plotted by registering the numbered markers on the guide’s district map (printed p. 55) against the atlas. Upper Marina’s 40 numbered locations (printed p. 67) are verified. The Hot Zone’s 11 numbered locations (printed p. 91) are provisionally plotted and ready for review. Rail stops do not change the location numbering or guide entries.

## Location details and filters

Hover over a location to see its Security Code, encounter faction and intensity; the sidebar shows that information beneath the description, with district codes and source reference below. Security Codes are transcribed as factual guide metadata when individually listed; sublocations may have no separate code. The Place type filter combines with district, search and placed-only filters and applies to the directory and pins. Place types are campaign browsing tags rather than official guide classifications; mixed-use locations may have several. Rail routes and logos retain separate overlay controls.

## Running

Open `index.html` or serve the repository root with any static web server. For GitHub Pages, select the `main` branch and `/ (root)` in Settings → Pages. No build step or external libraries required. The map uses the supplied street-name-only 6600 × 10200 atlas, with district and geographic text drawn as a separate overlay. It supports a user-selected local copy of that map as a fallback.

## Pin editor workflow

Open Pin editor, select a district location or rail station, then click the map or enter X/Y coordinates. Save provisional for review or mark verified for approved positions. Export the edits JSON and send it to the atlas maintainer for review and integration into data.js. Local changes are stored only in your browser; the public atlas changes only after incorporating edits and deploying the repository. Rail positions are stored separately in the same export under railEdits. When a stop moves, connected tracks update immediately and remain attached at multi-line interchanges and branch junctions. Reset local rail edit restores the selected published stop and route. Reset all edits restores every published location, station and route, including any local notes and verification state; it clears both browser-local edit stores and empties the pending JSON export. The button does not delete previously downloaded files or change GitHub’s published data. The export includes railRoutes (recalculated centerlines), railGeometryVersion and railGeometryEdits (editable paths by line); retain the station and junction identifiers when publishing, and update rail-data.js centerlines from the topology. The editable rail-topology.js paths use fixed station references and linked junctions, plus free bend points. Published routes incorporate the 40 corrected stops, the final Cargo and Executive Monorail bend corrections, and user approval of all 50 rail stops.


## Logos overlay

The supplied logo artwork is served as optimized transparent WebP assets and independently toggled with Logos. Gang influence placements follow the corresponding icons in the district mini-maps, and matched organization logos use the numbered reference location. Logo dimensions are atlas pixels and scale with zoom. Verified locations retain their approved pin positions; logo-only positions are provisional. Unmatched or ambiguous logo files are not assigned arbitrary locations.


### Editing rail bends

Open Pin editor → Rail bends. Choose a line and branch/path. Select an amber square (or use the bend list), then click the map or enter coordinates to move it. Add bend inserts a new vertex on the nearest segment at the clicked position. Delete bend removes a free interior vertex; station anchors, shared junctions and endpoints retain connectivity. A shared junction can be moved, updating every connected path. Reset line bends restores that line’s published geometry; Reset all edits also clears rail geometry edits. Export edits includes both station coordinates and the edited topology, ready for review and publication.

