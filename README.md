# Tantiya

Tantiya is an offline Philippine construction estimator. It turns site measurements into material quantities, local peso costs, and a bill of quantities you can download as PDF or Excel.

## Open the app

Download the **tantiya-offline** artifact from a successful **Build and test** run in GitHub Actions, or build it from source below. Unzip the artifact and open `Tantiya Works.html` in Edge or Chrome. The single HTML file includes the price book, fonts, and export tools. It works offline from first launch.

## Estimate a project

To try a filled-in estimate, open **Projects → Load sample project**. The sample is editable and uses the bundled starter rates. Opening it again keeps your edits.

1. Open **Calculators**, choose a work type, and enter your measurements. The estimate updates as you type and shows its calculation basis below the worksheet.
2. Open **Price book** to replace a starter rate with a supplier quote. The book has 13 illustrative Philippine peso rates authored for this first build in December 2026. They have no survey region or supplier attribution. You can record a supplier or price note with each local override.
3. Choose **Add to project** to create a project or add a takeoff to an existing one. The BOQ keeps each line's quantity, rate, and source as saved. Edit a BOQ line directly if its rate changes. Use **Manual item** for labor, delivery, additional materials, or other costs.
4. In the project, download the PDF or an editable Excel workbook. The workbook has quantity and rate cells, line amount and total formulas, and a separate **Estimate basis** sheet.

Calculators cover concrete slabs, block walls, rebar weight, tiles, paint, roofing sheets, wire runs, and pipe runs. Check specified materials, supplier pack sizes, coverage, and site allowances before purchasing.

## Reuse a work assembly

Open **Calculators → Block wall assembly**, enter the net wall area in m², and set the labor rate per person-day. The 4-inch hollow-block template scales blocks, mortar cement and sand, and laying labor using the illustrative allowances shown in the worksheet. Materials use the current Price book. **Add assembly to project** saves the preview as one BOQ work item with its component rates, quantities, and calculation basis.

## Measure walls from a PDF

Open **Plan takeoff** and choose a local PDF elevation. Mark both ends of a known dimension, enter its length in metres, and choose **Set scale**. Trace and name each wall on that page. Select a wall by name before tracing its openings, and use **Finish trace** to close each outline.

Select the walls you want and choose **Add selected walls to project**. Each becomes a separate BOQ item priced with the Block wall assembly. **Use in Block wall assembly** opens the active wall for an individual estimate. Wall areas are rounded to 0.01 m², and the saved BOQ records the PDF filename, page, calibration distance, and measured areas. The open PDF and its traces stay in the current session.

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

The browser build uses Manrope, pdfmake with bundled Roboto, ExcelJS, PDF.js, and polygon-clipping. The built HTML includes their notices. The ExcelJS dependency tree has npm audit findings for Node-side archive tooling and UUID versions. The app uses ExcelJS's browser bundle to read supplier workbooks and write BOQ workbooks. Workspace backups use JSON.
