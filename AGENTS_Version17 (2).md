# E-commerce Tech Stack Scanner - AI Agent Instructions

Detect Shopify plugins/apps and general tech stack of storefronts using public HTML, scripts, and meta tags.

**Legal and Policy**
- Only run against public online store pages.
- Do not scan login, checkout, or user-specific private pages.
- Only aggregate general tech signals; do not attempt to collect private or customer data.

**Recommended tuning**
- Add more patterns to stackSignaturesKvKey if your monitoring needs increase.
- Use CheerioCrawler for basic Shopify/Shopware pages. Use Playwright for custom or JS-heavy pages.
- Store screenshots locally only if permitted by storage and data policy.

**How to run**
- npm install
- apify run