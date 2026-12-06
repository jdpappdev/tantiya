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

The browser build uses Manrope, pdfmake with bundled Roboto, and ExcelJS. The built HTML includes their notices. The ExcelJS dependency tree has npm audit findings for Node-side archive tooling and UUID versions. The app uses ExcelJS's browser bundle to write workbooks and restores only JSON backups.
