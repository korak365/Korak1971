# E-commerce Tech Stack Scanner

Scans e-commerce sites (especially Shopify stores) to identify installed apps/plugins and tech stack signals by analyzing public HTML, JS/CSS, and meta tags.

## Usage

1. Create `.actor/` and `src/` folders and save all project files in the correct place.
2. `npm install`
3. Add start URLs (shop domains) using `storage/key_value_stores/default/INPUT.json` or in the Apify Console.
4. (Optional) Put custom signatures array into KVS (JSON): `{ name, match, type }[]`
5. Run: `apify run`
6. Deploy: `apify login && apify push`

## Output

Each dataset record includes:
- `storeUrl`: scanned URL
- `platform`: guessed e-comm platform (Shopify, WooCommerce, etc)
- `apps`: matched plugins/apps
- `scripts`: JS/CSS file URLs loaded
- `stackSignals`: other detected stack indicators
- `metaTags`: useful meta info
- `screenshotKey`: KVS screenshot (if enabled)
- `timestamp`: ISO timestamp

## Legal

Only scan public pages and respect terms, robots.txt, and applicable law.