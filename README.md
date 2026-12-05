# Cold-process soap recipe calculator

A static, single-page calculator for cold-process (NaOH) bar soap. No build step, no frameworks, no CDN: plain HTML, CSS and ES modules. It sets batch size (presets, mold dimensions or mold volume), checks soap qualities, calculates lye, water and essential-oil amounts, shows step-by-step instructions and a printable recipe card, and saves recipes in your browser.

**Safety.** Verify every recipe on a second calculator before your first batch. KOH and liquid soap are out of scope. All lye, water and essential-oil numbers come from the tested engine in `js/chem.js`; the UI only formats them. If any input is invalid, no lye or water numbers are shown.

## Run locally

ES modules do not load from `file://`, so serve the folder over HTTP:

```
npx serve .
# or
python -m http.server 8000
```

Then open the printed address (for example http://localhost:8000).

## Deploy on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open Settings, then Pages.
3. Under "Build and deployment" choose "Deploy from a branch", pick your branch and the `/ (root)` folder, and save.
4. After a minute the site is live at `https://<user>.github.io/<repo>/`. All paths are relative, so no configuration is needed.

## Tests

```
npm test
```

Runs `node --test tests/chem.test.mjs` against the chemistry engine (checked against SoapCalc to 0.01 g).

## Layout

- `index.html`, `css/styles.css`: page and styles (including the print stylesheet).
- `js/app.js`: UI and state. `js/instructions.js`: builds the numbered steps from a computed result. `js/storage.js`: localStorage recipes, owned essential oils, import/export validation.
- `js/chem.js`, `js/oils.js`, `js/essential-oils.js`: chemistry engine and data tables.

Saved recipes contain inputs only (oil percentages, total oils, superfat, water setting, essential-oil usage and blend parts, name). Chemistry is recomputed every time a recipe is loaded.

## Data sources

- Oil SAP values, fatty acids, iodine and INS: SoapCalc oil table.
- Essential-oil maximums: Tisserand & Young, *Essential Oil Safety* (2nd ed., 2014), dermal maximums. These are for leave-on products, so they are conservative for rinse-off soap. "No data" means no maximum is known; only the overall 5% usage ceiling applies.
- Essential-oil retention tiers are soapmaking community consensus, not measurements.
