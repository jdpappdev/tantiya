# Tantiya design

Estimators and site staff need to move from measured dimensions to a purchase quantity and a priced BOQ. The calculator is a working sheet with inputs on the left and a live takeoff on the right. The sidebar leads to saved projects, local rates, and backups. On a narrow screen, the navigation moves above the worksheet and the estimate sits below the inputs.

- **Surfaces** use cool paper `#f5f7fb` and white panels in light mode, with layered navy surfaces in dark mode. Navy `#011642` anchors totals in light mode. Amber `#f4aa28` highlights primary actions and local status.
- **Type** uses bundled Manrope for navigation and headings, with a locally available monospace font for input values and technical labels. Table quantities use tabular numerals.
- **Logo** uses the supplied three-dimensional T as the first letter of Tantiya, followed by the original lettering. In dark mode the navy strokes become light and the side face becomes lighter slate, with the amber top face sitting directly on the dark sidebar. PDF exports use the light-mode artwork. A simplified version of the T carries the same three faces into the 16 px browser icon.
- **Navigation** pairs each label with a compact outline icon. Soft blue highlights the current page and calculator. Overflowing rows support touch swipes, mouse dragging, and a native scrollbar. The current selection stays in view.
- **Quantity sketches** use offline canvas drawings with material-specific shapes, seams, and texture. Dimension marks use the live inputs and stay distinct from the material colors in both themes. The drawings are schematic.
- **States** use visible focus indicators, status messages, and dialogs with keyboard focus. On phones, price and BOQ tables keep totals and edit actions visible, with supporting data grouped under the item name or rate. Revision comparisons scroll within their panels.

Shared styles are in `src/style.css`. The quantity drawings are in `src/sketch.js`.

The workspace uses a quieter sidebar, compact calculator tabs, and soft dividers inspired by [Linear’s interface refresh](https://linear.app/now/behind-the-latest-design-refresh). Grouped measurements sit beside the estimate on desktop. On phones, the estimate follows the inputs, then the schematic. The converter, saved estimates, and revision comparisons use the same tinted panels for their key values.
