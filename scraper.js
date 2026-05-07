/**
 * Review Intelligence Scraper — Prime Storage
 * Uniti AI · Review Intelligence Platform
 *
 * Usage:
 *   npm install playwright
 *   node scraper.js [--state NY] [--limit 20]
 *
 * Output: data/reviews.json (overwrites with fresh data)
 *
 * Sources scraped:
 *   1. primestorage.com/locations  — all location URLs by state
 *   2. Google Maps                 — per-location ratings & review snippets
 *   3. primestorage.com homepage   — featured testimonials
 */

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// ── CLI args ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const targetState = args.includes('--state') ? args[args.indexOf('--state') + 1] : null;
const reviewLimit = args.includes('--limit') ? parseInt(args[args.indexOf('--limit') + 1]) : 50;

// ── Prime Storage state pages ─────────────────────────────────────────────
const STATE_PAGES = [
  { abbr: 'AZ', name: 'Arizona',        url: 'https://primestorage.com/market/self-storage-in-az/' },
  { abbr: 'CA', name: 'California',     url: 'https://primestorage.com/market/self-storage-in-ca/' },
  { abbr: 'CO', name: 'Colorado',       url: 'https://primestorage.com/market/self-storage-in-co/' },
  { abbr: 'CT', name: 'Connecticut',    url: 'https://primestorage.com/market/self-storage-in-ct/' },
  { abbr: 'FL', name: 'Florida',        url: 'https://primestorage.com/market/self-storage-in-fl/' },
  { abbr: 'GA', name: 'Georgia',        url: 'https://primestorage.com/market/self-storage-in-ga/' },
  { abbr: 'IL', name: 'Illinois',       url: 'https://primestorage.com/market/self-storage-in-il/' },
  { abbr: 'IN', name: 'Indiana',        url: 'https://primestorage.com/market/self-storage-in-in/' },
  { abbr: 'KY', name: 'Kentucky',       url: 'https://primestorage.com/market/self-storage-in-ky/' },
  { abbr: 'MD', name: 'Maryland',       url: 'https://primestorage.com/market/self-storage-in-md/' },
  { abbr: 'MA', name: 'Massachusetts',  url: 'https://primestorage.com/market/self-storage-in-ma/' },
  { abbr: 'MI', name: 'Michigan',       url: 'https://primestorage.com/market/self-storage-in-mi/' },
  { abbr: 'NH', name: 'New Hampshire',  url: 'https://primestorage.com/market/self-storage-in-nh/' },
  { abbr: 'NJ', name: 'New Jersey',     url: 'https://primestorage.com/market/self-storage-in-nj/' },
  { abbr: 'NY', name: 'New York',       url: 'https://primestorage.com/market/self-storage-in-ny/' },
  { abbr: 'NC', name: 'North Carolina', url: 'https://primestorage.com/market/self-storage-in-nc/' },
  { abbr: 'OH', name: 'Ohio',           url: 'https://primestorage.com/market/self-storage-in-oh/' },
  { abbr: 'PA', name: 'Pennsylvania',   url: 'https://primestorage.com/market/self-storage-in-pa/' },
  { abbr: 'RI', name: 'Rhode Island',   url: 'https://primestorage.com/market/self-storage-in-ri/' },
  { abbr: 'SC', name: 'South Carolina', url: 'https://primestorage.com/market/self-storage-in-sc/' },
  { abbr: 'TN', name: 'Tennessee',      url: 'https://primestorage.com/market/self-storage-in-tn/' },
  { abbr: 'VA', name: 'Virginia',       url: 'https://primestorage.com/market/self-storage-in-va/' },
  { abbr: 'WA', name: 'Washington',     url: 'https://primestorage.com/market/self-storage-in-wa/' },
  { abbr: 'WI', name: 'Wisconsin',      url: 'https://primestorage.com/market/self-storage-in-wi/' },
];

// ── Simple keyword-based sentiment & tag classifier ───────────────────────
const PAIN_KEYWORDS = {
  'unexpected price hikes':        ['price went up', 'rent increase', 'raise', 'hike', '% more', 'without notice', 'short notice'],
  'poor billing communication':    ['no email', 'no notice', 'no warning', 'never told', "didn't know", 'sneaked'],
  'no digital self-service':       ['no online', 'no app', 'no website', 'paper form', 'drive in', 'no way to manage'],
  'no mobile app':                 ['no app', 'no mobile', 'need an app', 'wish they had an app'],
  'no payment failure alerts':     ['auto-pay failed', 'autopay', 'card expired', 'failed payment', 'no reminder', 'no text'],
  'no online move-out':            ['move out', 'move-out', 'couldn\'t cancel', 'office hours to cancel'],
  'no smart lock / mobile access': ['fob', 'keypad', 'no app to open', 'gate code', 'smart lock', 'phone to open'],
  'long hold times':               ['on hold', 'wait time', 'waited', 'hold for', 'minutes to answer'],
  'no 24/7 access':                ['24/7', 'after hours', '24 hour', 'limited hours', 'hours are limited'],
  'abrupt price hikes':            ['10 days notice', '2 weeks notice', 'effective immediately', 'letter in the mail'],
};

const LOVE_KEYWORDS = {
  'helpful staff':           ['staff', 'helpful', 'kind', 'friendly', 'great team', 'amazing manager'],
  'cleanliness':             ['clean', 'spotless', 'immaculate', 'well kept', 'well maintained'],
  'security':                ['secure', 'security', 'safe', 'locked', 'tight security'],
  'competitive pricing':     ['affordable', 'fair price', 'great price', 'competitive', 'within budget'],
  'convenient location':     ['convenient', 'great location', 'close by', 'easy to find'],
  'climate controlled':      ['climate', 'temperature', 'climate controlled', 'climate-controlled'],
  'vehicle storage':         ['boat', 'rv', 'vehicle', 'car storage'],
  'stable pricing':          ['price has stayed', 'stable price', 'no increase', 'consistent price'],
};

function classifyReview(text) {
  const lower = text.toLowerCase();
  const pains = [];
  const loves = [];

  for (const [pain, kws] of Object.entries(PAIN_KEYWORDS)) {
    if (kws.some(kw => lower.includes(kw))) pains.push(pain);
  }
  for (const [love, kws] of Object.entries(LOVE_KEYWORDS)) {
    if (kws.some(kw => lower.includes(kw))) loves.push(love);
  }

  // Sentiment
  const negScore = pains.length * 2 + (lower.includes("worst") ? 3 : 0) + (lower.includes("terrible") ? 3 : 0)
    + (lower.includes("never again") ? 2 : 0) + (lower.includes("not recommend") ? 2 : 0);
  const posScore = loves.length * 2 + (lower.includes("love") ? 1 : 0) + (lower.includes("recommend") ? 1 : 0)
    + (lower.includes("excellent") ? 1 : 0) + (lower.includes("best") ? 1 : 0);

  let sentiment = 'mixed';
  if (negScore === 0 && posScore > 0) sentiment = 'positive';
  else if (posScore === 0 && negScore > 0) sentiment = 'negative';
  else if (negScore > posScore * 1.5) sentiment = 'negative';
  else if (posScore > negScore * 1.5) sentiment = 'positive';

  return { sentiment, pain_points: pains, loves };
}

// ── Main scraper ───────────────────────────────────────────────────────────
async function scrape() {
  console.log('\n🔍 Review Intelligence Scraper — Prime Storage');
  console.log('================================================');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124',
  });
  const page = await context.newPage();

  const results = {
    company: 'Prime Storage',
    website: 'https://primestorage.com',
    scraped_at: new Date().toISOString().split('T')[0],
    sources: ['primestorage.com testimonials', 'primestorage.com location pages', 'Google Maps'],
    google_locations: [],
    reviews: [],
  };

  let reviewId = 1;

  // ── STEP 1: Homepage testimonials ─────────────────────────────────────
  console.log('\n📄 Step 1: Scraping homepage testimonials…');
  try {
    await page.goto('https://primestorage.com/', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(2000);

    const testimonials = await page.evaluate(() => {
      const groups = document.querySelectorAll('[role="group"]');
      return Array.from(groups).map(g => {
        const name = g.querySelector('strong')?.textContent?.trim();
        const text = g.querySelector('blockquote p')?.textContent?.trim();
        const stars = g.querySelectorAll('.fa-star, [class*="star"]').length || 5;
        return { name, text, stars };
      }).filter(t => t.name && t.text);
    });

    console.log(`   Found ${testimonials.length} testimonials`);
    testimonials.forEach(t => {
      const { sentiment, pain_points, loves } = classifyReview(t.text);
      results.reviews.push({
        id: reviewId++,
        reviewer: t.name,
        state: 'NY', // homepage testimonials are general
        city: 'General',
        location: 'Prime Storage (General)',
        rating: 5,
        source: 'primestorage.com',
        text: t.text,
        sentiment,
        tags: [],
        pain_points,
        loves,
      });
    });
  } catch (e) {
    console.warn('   ⚠️  Could not scrape homepage:', e.message);
  }

  // ── STEP 2: Location pages by state ──────────────────────────────────
  const statesToScrape = targetState
    ? STATE_PAGES.filter(s => s.abbr === targetState)
    : STATE_PAGES;

  console.log(`\n📍 Step 2: Scraping ${statesToScrape.length} state pages…`);

  for (const stateInfo of statesToScrape) {
    console.log(`   Processing ${stateInfo.name} (${stateInfo.abbr})…`);
    try {
      await page.goto(stateInfo.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(1000);

      const locations = await page.evaluate(() => {
        const links = document.querySelectorAll('a[href*="/locations/"]');
        return Array.from(links).slice(0, 10).map(a => ({
          name: a.textContent?.trim().split('\n')[0],
          url: a.href,
        })).filter(l => l.name && l.url);
      });

      console.log(`      Found ${locations.length} locations in ${stateInfo.name}`);

      // For each location, get Google Maps data
      for (const loc of locations.slice(0, 3)) {
        const city = extractCity(loc.url);
        const gmapUrl = `https://www.google.com/maps/search/${encodeURIComponent(loc.name + ' ' + city + ' ' + stateInfo.name)}`;

        try {
          await page.goto(gmapUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
          await page.waitForTimeout(2000);

          const mapData = await page.evaluate(() => {
            const ratingEl = document.querySelector('[aria-label*="stars"]') ||
                             document.querySelector('.fontDisplayLarge');
            const countEl  = document.querySelector('[aria-label*="reviews"]');
            const reviewEls = document.querySelectorAll('.wiI7pd');

            return {
              rating: ratingEl ? parseFloat(ratingEl.textContent) : null,
              count: countEl ? parseInt(countEl.textContent.replace(/\D/g,'')) : null,
              snippets: Array.from(reviewEls).slice(0, 5).map(el => ({
                text: el.textContent?.trim(),
              })),
            };
          });

          if (mapData.rating) {
            results.google_locations.push({
              name: loc.name,
              city,
              state: stateInfo.abbr,
              rating: mapData.rating,
              review_count: mapData.count || 0,
              url: loc.url,
            });
          }

          // Add review snippets
          mapData.snippets.forEach(s => {
            if (s.text && s.text.length > 40) {
              const { sentiment, pain_points, loves } = classifyReview(s.text);
              results.reviews.push({
                id: reviewId++,
                reviewer: 'Google Reviewer',
                state: stateInfo.abbr,
                city,
                location: loc.name,
                rating: null, // individual rating not always visible
                source: 'Google Maps',
                text: s.text,
                sentiment,
                tags: [],
                pain_points,
                loves,
              });
            }
          });

        } catch (e) {
          console.warn(`      ⚠️  Google Maps failed for ${loc.name}`);
        }
      }
    } catch (e) {
      console.warn(`   ⚠️  Failed to process ${stateInfo.name}: ${e.message}`);
    }

    if (results.reviews.length >= reviewLimit) break;
  }

  await browser.close();

  // ── Save results ──────────────────────────────────────────────────────
  const outPath = path.join(__dirname, 'data', 'reviews.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));

  console.log(`\n✅ Scrape complete!`);
  console.log(`   📊 ${results.reviews.length} reviews collected`);
  console.log(`   📍 ${results.google_locations.length} Google Maps locations found`);
  console.log(`   💾 Saved to: ${outPath}`);
  console.log('\n   Open index.html in your browser to view the results.\n');
}

function extractCity(url) {
  const parts = url.split('/').filter(Boolean);
  const idx = parts.indexOf('locations');
  return idx >= 0 && parts[idx + 2] ? parts[idx + 2].replace(/-/g, ' ') : 'Unknown';
}

scrape().catch(err => {
  console.error('\n❌ Scraper error:', err.message);
  process.exit(1);
});
