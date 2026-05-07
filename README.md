# Review Intelligence — Uniti AI

A competitive intelligence webapp that scrapes publicly available customer reviews for self-storage companies, extracts pain points, and generates targeted B2B marketing emails.

**Demo target:** Prime Storage (primestorage.com)

---

## Quick Start

Open `index.html` directly in your browser — no server needed.

```bash
open index.html
```

---

## What's in the app

| Tab | What it shows |
|-----|---------------|
| **Overview** | Stats, top pain points chart, top loves chart, Uniti AI opportunity summary |
| **Reviews** | Searchable review cards with sentiment tags, filterable by state / sentiment / rating |
| **Locations** | Google Maps verified locations with ratings & review counts, full state coverage map |
| **Email Generator** | Targeted email drafts based on pain point theme + region |

### Filters (sidebar)
- **By state** — all 28 Prime Storage states
- **By sentiment** — positive / negative / mixed
- **By star rating** — 1–5

### Email Generator
Select a pain point theme and target state, and the app drafts a full outbound email to Prime Storage managers or customers showing how Uniti AI solves that specific issue.

**Pain point themes:**
- Unexpected price hikes & poor notice
- No digital self-service / mobile app
- Billing communication failures
- Confusing move-out process
- Outdated gate access technology
- Long support wait times

---

## Running the Scraper (fresh data)

The scraper uses Playwright to crawl Prime Storage's website and Google Maps.

```bash
npm install playwright
node scraper.js

# Scrape a specific state only
node scraper.js --state NY

# Limit total reviews
node scraper.js --limit 30
```

Output is written to `data/reviews.json` and loaded automatically by the webapp.

---

## Data Sources

| Source | What we get |
|--------|-------------|
| `primestorage.com` homepage | Featured testimonials (name, text, star rating) |
| `primestorage.com/market/self-storage-in-[state]/` | All location URLs per state |
| Google Maps | Per-location star rating, review count, review snippets |

---

## Extending to Other Competitors

To add another storage company:
1. Add their state page URLs to `STATE_PAGES` in `scraper.js`
2. Update `company` and `website` in the output JSON
3. Re-run the scraper

Competitors to consider: CubeSmart, Public Storage, Extra Space Storage, Life Storage, StorageMart.

---

## Pain Point → Uniti AI Solution Map

| Customer Pain Point | Uniti AI Feature |
|---------------------|-----------------|
| Surprise rent increases | Proactive pricing engine — 30-day advance notice with market context |
| No app or online self-service | White-label tenant mobile app |
| Auto-pay failures hit silently | Multi-channel billing alerts (SMS + email + push) |
| Confusing move-out | Guided digital move-out workflow |
| Fobs/codes for gate access | Smart lock + mobile gate access |
| Long hold times, no live chat | 24/7 conversational AI support |
