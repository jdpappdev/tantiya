# Tantiya design

Estimators and site staff need to move from measured dimensions to a purchase quantity and a priced BOQ. The calculator is a working sheet with inputs on the left and a live takeoff on the right. The sidebar leads to saved projects, local rates, and backups. On a narrow screen, the navigation moves above the worksheet and the estimate sits below the inputs.

- **Surfaces** use warm paper `#f4f2e9`, off-white cards `#fffdf6`, and a dark olive rail `#262c23`. Chartreuse `#e3ec96` marks the active workspace, main actions, and totals.
- **Type** uses bundled Manrope for navigation and headings, with a locally available monospace font for input values and technical labels. Table quantities use tabular numerals.
- **Logo** uses a heavy T silhouette with clipped corners. The shape has no fine strokes so it stays legible at 16 px. The same artwork appears in the sidebar, browser tab, and PDF header.
- **Quantity sketches** use a canvas drawing on a survey grid. They show current dimensions when the selected calculator supports them. The drawings are schematic.
- **States** use native numeric fields, dialogs with keyboard focus, visible focus indicators, and status messages. Price and BOQ tables scroll independently on narrow screens.

Shared styles are in `src/style.css`. The quantity drawings are in `src/sketch.js`.
