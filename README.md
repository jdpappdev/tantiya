# Tantiya

Tantiya is an offline Philippine construction estimator. It turns site measurements into material quantities, local peso costs, and a bill of quantities you can download as PDF or Excel.

## Open the app

Download the **tantiya-offline** artifact from a successful **Build and test** run in GitHub Actions, or build it from source below. Unzip the artifact and open `Tantiya Works.html` in Edge or Chrome. The single HTML file includes the price book, fonts, and export tools. It works offline from first launch.

## Estimate a project

To try a filled-in estimate, open **Projects → Load sample project**. The sample is editable and uses the bundled starter rates. Opening it again keeps your edits.

1. Open **Calculators**, choose a work type, and enter your measurements. Open **How quantities were calculated** to see base quantities, waste, and rounding as you edit the estimate.
2. Open **Price book** to replace a starter rate or add a product rate with its size, coverage, or stock length. Select the product from the matching calculator to use its specifications and quoted rate together. Starter prices are illustrative Philippine peso allowances.
3. Choose **Add to project** to create a project or add a takeoff to an existing one. The BOQ keeps each line's quantity, rate, and source as saved. Edit a BOQ line directly if its rate changes. Use **Manual item** for labor, delivery, additional materials, or other costs.
4. In the project, download the PDF or an editable Excel workbook. The workbook has quantity and rate cells, line amount and total formulas, and a separate **Estimate basis** sheet.

Calculators cover concrete slabs, block walls, rebar weight, floor tiles, ceiling boards, wall paint, roofing sheets, wire runs, and pipe runs. Check specified materials, supplier pack sizes, coverage, and site allowances before purchasing.

Enter tape readings such as `5 ft 8 1/2 in` or `3/8 in` directly in fields measured in metres or millimetres. The calculator shows the metric equivalent and uses it in the estimate. A number without a unit uses the unit shown on the field.

**Ceiling estimate** supports a boards-only takeoff and a full ceiling estimate for a flat rectangular room. Choose gypsum or fiber cement board. For the full estimate, use the framing, fixings, and labor settings to match your drawings and stock sizes. The estimate includes separate material and labor amounts and saves each component as its own BOQ line.

Set **Framing layout** to **Set edge offsets** to place the first and last furring runs and carrying channels from opposite walls. Enter the specified splice overlap separately for each framing material. When overlap is entered and required, stock quantities use full lengths before the final cut in each run.

Use **Estimate scope** for detailed tiles, paint, roofing, and masonry, or for a site-mix slab. Enter the product coverage, material yields, and labor rates for your job.

In **Floor tiles**, choose **Straight-grid layout** under **Tile quantity method** for a rectangular room with an edge-start grid. The count includes whole tiles, cuts, and offcuts that fit without rotating the tile. Enter the grout joint and blade widths, then add spare tiles if needed.

In **Pipe run** or **Rebar weight**, choose **Cut list from stock** under **Quantity basis**. Enter the supplier’s stock length, blade width, and a cut group for each finished length and piece count. The plan groups identical stock pieces and shows the cuts, blade loss, and any leftovers. Rebar prices the full stock weight. Set the rebar waste allowance to zero to plan exactly the listed pieces.

Ready-mix orders can use a supplier minimum and order increment. Roofing rounds each rectangular slope before adding the sheets together. Wire runs can combine several routes of one conductor size, with an extra length per wire for drops or terminations. Pipe estimates accept a fitting count and unit rate.

## Convert units

Open **Unit converter** to switch between length, area, volume, mass, pressure, and temperature. Results update as you type. Choose **Feet** to enter a tape reading such as `5 ft 8 1/2 in`, or **Inches** for a fraction such as `3/8`. **Swap units** reverses a conversion and uses the current result as the new input. **Copy number** copies the result without unit text or thousands separators. Conversion factors follow the [NIST Guide to the SI](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9).

## Reuse a work assembly

Open **Calculators → Block wall assembly**, enter the net wall area in m², and set the labor rate per person-day. The assembly and detailed Block wall calculator share starter block dimensions and mortar yields. Adjust the module, cement bag weight, and mortar waste for the job. The assembly covers laying mortar and labor. **Add assembly to project** saves the preview as one BOQ work item with its component rates, quantities, and calculation basis.

## Import supplier prices

Open **Price book → Import supplier prices** and download the CSV template for the existing materials and units. Fill in the rates you want to update. You can import a UTF-8 CSV or place the same columns on the first worksheet of an Excel (.xlsx) file. Enter rates in Philippine pesos and add a supplier name or quote reference if you want it recorded in the Price book.

The preview shows the current and imported rate alongside both units. Tantiya skips unit mismatches, unknown materials, duplicate materials, and rows with invalid or missing rates. **Apply** updates the ready rows together. Saved BOQs keep the rates and sources they had when saved. You can import up to 500 rows from a file up to 5 MB.

## Save and compare estimate revisions

From a project, open **Estimate revisions → Save current BOQ** and name the baseline. Make changes in the working BOQ and save a second revision. Pick two saved versions to see the differences in quantities, rates, and the quoted total. Open either saved BOQ to download its dated PDF and Excel exports. Revisions are included in workspace backups.

Open **Client quote PDF** on a saved revision to add the client name, quote number, expiry date, scope, and optional exclusions. Work-item prices include their shares of overhead and markup and add up to the saved revision total. Quote details stay with that revision and are included in workspace backups.

## Keep your work

Use the **Dark mode** switch in the top bar to change the app's appearance. The app starts with your system's color setting until you choose a mode. Your choice stays in the current browser.

The browser profile and app file location determine which local workspace opens. Use **Backup & restore** to download a JSON copy of all projects and local rates before moving the app, changing browsers, or clearing browser data. Restore adds projects, keeps conflicting project versions as copies, and gives current local price overrides priority.

The standalone file keeps its original filename so projects saved under that path are still accessible. Backups made before the name change can still be restored.

## Develop locally

Use Node.js 24 and npm. From the repository root, run:

```sh
npm ci
npm test
npm run build
```

The first command installs the pinned build dependencies over the network. The build writes `dist/Tantiya Works.html`. Apps opened from the same file path in the same browser profile can access the existing workspace.

- `src/estimate.js` contains the material calculator formulas, rounding rules, and starter prices.
- `src/storage.js` handles browser-local storage and JSON backups. `src/exports.js` generates PDF and Excel files.
- The [design guide](DESIGN.md) records the interface and logo decisions. The [workflow](.github/workflows/checks.yml) tests the calculation engine and builds the standalone app.

The browser build uses Manrope, pdfmake with bundled Roboto, and ExcelJS. The built HTML includes their notices. The ExcelJS dependency tree has npm audit findings for Node-side archive tooling and UUID versions. The app uses ExcelJS's browser bundle to read supplier workbooks and write BOQ workbooks. Workspace backups use JSON.
