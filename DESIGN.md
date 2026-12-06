# Tantiya design

Estimators and site staff need to move from measured dimensions to a purchase quantity and a priced BOQ. The calculator is a working sheet with inputs on the left and a live takeoff on the right. The sidebar leads to saved projects, local rates, and backups. On a narrow screen, the navigation moves above the worksheet and the estimate sits below the inputs.

- **Surfaces** use cool paper `#f3f6fa` and white cards and navigation. Navy `#011642` anchors selected navigation and totals. Amber `#f4aa28` highlights the main actions and amounts. Slate `#364a6d` is used for secondary text and the quantity drawings.
- **Type** uses bundled Manrope for navigation and headings, with a locally available monospace font for input values and technical labels. Table quantities use tabular numerals.
- **Logo** uses the supplied three-dimensional T as the first letter of Tantiya, followed by the original lettering. In dark mode the navy strokes become light and the side face becomes lighter slate, with the amber top face sitting directly on the dark sidebar. PDF exports use the light-mode artwork. A simplified version of the T carries the same three faces into the 16 px browser icon.
- **Navigation** pairs each label with a 20 px Lucide outline icon. The selected item uses an amber icon on navy. On phones, the links form two rows so the icons and labels stay visible.
- **Quantity sketches** use a canvas drawing on a survey grid. They show current dimensions when the selected calculator supports them. The drawings are schematic.
- **States** use native numeric fields, dialogs with keyboard focus, visible focus indicators, and status messages. Price and BOQ tables scroll independently on narrow screens.

Shared styles are in `src/style.css`. The quantity drawings are in `src/sketch.js`.
