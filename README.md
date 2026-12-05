# Cold-process soap recipe calculator

A static, single-page calculator for cold-process (NaOH) bar soap. No build step, no frameworks, no CDN: plain HTML, CSS and ES modules.

## Features

- Guided six-step flow: Batch size, Oils, Lye & water, Scent, Colour & texture, Your recipe. Clickable step pills with progress line, check and warning markers; any step reachable at any time; your step is remembered for the session.
- Live summary (sticky sidebar on wide screens, collapsible bottom sheet on narrow ones) with a soap-bar preview, NaOH, water, superfat, essential oils and the oil-mix bar.
- Batch size from oil weight presets, mold dimensions (with a labelled drawing) or mold volume; grams or ounces.
- Oil templates (Classic beginner, Palm-free, Castile, Bastille, Lard bar, Butter luxury), searchable oil picker, % or weight entry, oil-mix bar, soap-quality bullet bars, fatty-acid profile, warnings. Chart/table toggles for accessibility.
- Lye and water with three water methods and a "lye into water, never water into lye" illustration.
- Scent: tick the essential oils you own; get recommended blends (ready now, or one oil away) with retention badges; blend builder with per-oil limits; scent pyramid; suggestions (including one-click kaolin).
- Natural powders (clays, botanicals, exfoliants) for colour and texture: intensity sliders, amounts in level teaspoons that scale with the batch, approximate colour preview with speckles.
- Recipe card and instructions as a tick-off timeline; print stylesheet prints only the card and instructions.
- "My recipes" drawer: save, load, rename, duplicate, delete, scale, export and import (JSON). Saved in your browser only.
- No fonts, images or scripts from outside; all motion respects prefers-reduced-motion.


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

Runs the chemistry engine tests (checked against SoapCalc to 0.01 g) and the powder and blend tests.

## Layout

- `index.html`, `css/styles.css`: page and styles (including the print stylesheet).
- `js/app.js`: app shell and update pipeline. `js/ui/`: state, formatting, charts (soap bar, oil-mix bar, quality bars, pyramid), SVG art, stepper, summary, drawer and one module per step. `js/instructions.js`: builds the steps from a computed result (including powders). `js/storage.js`: localStorage recipes, owned essential oils, import/export validation.
- `js/additives.js`, `js/blends.js`: powder amounts and scent-blend recommendations.
- `js/chem.js`, `js/oils.js`, `js/essential-oils.js`: chemistry engine and data tables.

Saved recipes contain inputs only (oil percentages, total oils, superfat, water setting, essential-oil usage and blend parts, powders and their rates, name; older recipes without powders still load). Chemistry is recomputed every time a recipe is loaded.

## Data sources

- Oil SAP values, fatty acids, iodine and INS: SoapCalc oil table.
- Essential-oil maximums: Tisserand & Young, *Essential Oil Safety* (2nd ed., 2014), dermal maximums. These are for leave-on products, so they are conservative for rinse-off soap. "No data" means no maximum is known; only the overall 5% usage ceiling applies.
- Essential-oil retention tiers are soapmaking community consensus, not measurements.
