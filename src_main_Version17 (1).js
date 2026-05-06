// E-commerce Tech Stack Scanner (Shopify)
// Only scan public pages with permission. Reads stack signatures from builtin array OR KVS key (custom/updates).
import { Actor } from 'apify';
import { CheerioCrawler, PlaywrightCrawler, Dataset, KeyValueStore } from 'crawlee';
import fetch from 'node-fetch';
import cheerio from 'cheerio';

await Actor.init();

const input = (await Actor.getInput()) ?? {};
const {
  startUrls,
  usePlaywright = false,
  maxRequestsPerCrawl = 100,
  screenshot = false,
  stackSignaturesKvKey = "",
  storagePrefix = "tech-stack-scanner"
} = input;

const kv = await KeyValueStore.open();
const dataset = await Dataset.open();

// Shopify + popular e-comm plugin/app signatures defaults (can extend/replace via stackSignaturesKvKey)
const BUILTIN_SIGNATURES = [
  // Shopify scripts & apps
  {name: "Shopify", match: /cdn\.shopify\.com|Shopify\.buy|shopify\.assets/g, type: "platform"},
  {name: "Shopify Product Reviews", match: /loox\.io\/|judge\.me\/|stamped\.io\/|yotpo\.com\//, type:"app"},
  {name: "Recharge Subscriptions", match:/js\.rechargeapps\.com/,type:"app"},
  {name: "Klaviyo", match:/klaviyo\.com\/|klaviyo\.js/,type:"app"},
  {name: "Mailchimp", match:/list-manage\.com\/|mailchimp\.com\/|chimpstatic\.com\//,type:"app"},
  {name: "Shopify Plus", match:/plus\.shopify\.com/,type:"platform"},
  {name: "Afterpay", match:/afterpay\.com/,type:"payment"},
  {name: "Zip", match:/zip\.co/,type:"payment"},
  {name: "Google Analytics", match:/google-analytics\.com|gtag\/js/,type:"tracker"},
  {name: "Facebook Pixel", match:/connect\.facebook\.net/,type:"tracker"},
  {name: "Klarna", match:/klarna\.(com|cdn)/,type:"payment"},
  {name: "Hotjar", match:/hotjar\.com\/|hotjar\.js/,type:"app"},
  // WooCommerce signal
  {name:"WooCommerce", match:/woocommerce|plugins\/woocommerce/,type:"platform"},
  // BigCommerce signal
  {name:"BigCommerce", match:/cdn\.bigcommerce\.com|bigcommerce\.com/,type:"platform"},
  // General: "powered by" (footer/meta)
  {name:"Shopify Powered", match:/powered by shopify/i, type:"platform"},
  {name:"WooCommerce Powered", match:/powered by woocommerce/i, type:"platform"},
  // More signatures can be added here
];

// Load custom signatures from KVS if supplied
async function loadSignatures(kvKey) {
  if (!kvKey) return BUILTIN_SIGNATURES;
  const raw = await kv.getValue(kvKey);
  if (!raw) return BUILTIN_SIGNATURES;
  try {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(arr)) return BUILTIN_SIGNATURES.concat(arr);
  } catch {}
  return BUILTIN_SIGNATURES;
}

// Extract scripts, meta, stack/app signals from $/html
function detectStack({$, html, scripts, metas, signatures}) {
  // Mash together sources for fast scanning.
  const bodyText = ($ ? $('body').text() : "") + (html||"");
  // All script/src URLs
  const scriptUrls = scripts.map(s=>s.src).filter(Boolean);

  // All detected signals
  const stackSignals = [];
  const apps = [];
  let platform = null;

  for (const sig of signatures) {
    let found = false;
    // Check scripts first
    if (scriptUrls.some(u=>u.match(sig.match))) found = true;
    // Then inline HTML
    if (!found && html && String(html).match(sig.match)) found = true;
    // Then body
    if (!found && bodyText.match(sig.match)) found = true;
    // Then meta tags
    if (!found && Object.values(metas).some(v=>String(v).match(sig.match))) found = true;
    if (found) {
      stackSignals.push({name:sig.name, type:sig.type});
      if (sig.type==='app'||sig.type==='payment') apps.push(sig.name);
      if (sig.type==='platform') platform = platform || sig.name;
    }
  }
  return { platform, apps: Array.from(new Set(apps)), stackSignals: stackSignals };
}

// Main review handler used by both crawlers
async function handleStore({$, html, url, page, takeShot, signatures}) {
  // Gather scripts
  const scriptEls = $ ? $('script[src]') : [];
  const scripts = $ ? scriptEls.map((i,el)=>({ src:$(el).attr('src') })).get() : [];

  // Collect meta tags (key ones only)
  const metas = {};
  if ($) $('meta').each((i,el)=>{
    const n = $(el).attr('name') || $(el).attr('property') || "";
    if (n) metas[n] = $(el).attr('content');
  });

  const detect = detectStack({$, html, scripts, metas, signatures});

  let screenshotKey = null;
  if (takeShot && page) {
    try {
      const buf = await page.screenshot({ fullPage: false });
      screenshotKey = `${storagePrefix}/screenshots/${encodeURIComponent(new URL(url).hostname)}_${Date.now()}.png`;
      await kv.setValue(screenshotKey, buf, { contentType: 'image/png' });
    } catch {}
  }

  await dataset.pushData({
    storeUrl: url,
    platform: detect.platform || null,
    apps: detect.apps || [],
    scripts: scripts.map(s=>s.src),
    stackSignals: detect.stackSignals,
    metaTags: metas,
    screenshotKey,
    timestamp: new Date().toISOString()
  });
}

const signatures = await loadSignatures(stackSignaturesKvKey);

if (usePlaywright) {
  const crawler = new PlaywrightCrawler({
    maxRequestsPerCrawl,
    async requestHandler({ page, request, log }) {
      const url = request.loadedUrl || request.url;
      log.info('Scanning', { url });
      try {
        await page.waitForTimeout(1000);
        const html = await page.content();
        const $ = cheerio.load(html);
        await handleStore({$, html, url, page, takeShot: screenshot, signatures});
      } catch (e) { log.warning('Handler error', e.message); }
    }
  });
  await crawler.run(startUrls);
} else {
  const crawler = new CheerioCrawler({
    maxRequestsPerCrawl,
    async requestHandler({ $, request, log }) {
      const url = request.loadedUrl || request.url;
      log.info('Scanning', { url });
      await handleStore({$, html:$.html(), url, page:null, takeShot: false, signatures});
    }
  });
  await crawler.run(startUrls);
}

await Actor.exit();