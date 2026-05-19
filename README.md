# 🗺️ Google Maps Place Extractor — Chrome Extension

Extract business listings from Google Maps search results and export them as CSV — no API key required.

---

## 📁 Project Structure

```
google-maps-scraper-extension/
├── manifest.json          # Chrome Extension Manifest V3
├── popup.html             # Extension popup UI
├── popup.css              # Popup styles
├── popup.js               # Popup controller
├── content.js             # Content script (DOM extraction)
├── background.js          # Service worker (downloads, routing)
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── utils/
    ├── extractor.js       # DOM selector helpers (reference)
    ├── scroll.js          # Scroll logic helpers (reference)
    ├── storage.js         # Storage helpers (reference)
    └── csv.js             # CSV generation (reference)
```

---

## 🚀 Installation

### Step 1 — Open Chrome Extensions

1. Open **Google Chrome**
2. Navigate to `chrome://extensions/`
3. Enable **Developer Mode** (toggle in top-right corner)

### Step 2 — Load the Extension

1. Click **"Load unpacked"**
2. Select the `google-maps-scraper-extension/` folder
3. The extension icon (blue map pin) appears in your toolbar

> If the icon isn't visible, click the puzzle piece icon (Extensions) in the toolbar and pin "Google Maps Place Extractor".

---

## 🎮 How to Use

### Basic workflow

1. **Open Google Maps** — go to `https://www.google.com/maps`
2. **Search for places** — e.g. `restaurants in Ahmedabad`, `gyms near me`, `hospitals in Surat`
3. Wait for the left-panel results to load
4. **Click the extension icon** in the Chrome toolbar
5. Configure options:
   - **Max results** — 100 / 500 / 1000 / Unlimited
   - **Detail mode** — ON = opens each card for full info (slower, more data), OFF = basic info only (fast)
6. Click **"Start Scrape"**
7. Watch the live counter and log console
8. When complete (or stopped), click **"Export CSV"**

### Exported CSV columns

| Column     | Description                    |
|------------|-------------------------------|
| name       | Business name                  |
| category   | Business type/category         |
| address    | Street address                 |
| phone      | Phone number                   |
| website    | Website URL                    |
| rating     | Star rating (e.g. 4.5)         |
| reviews    | Total review count             |
| lat        | Latitude coordinate            |
| lng        | Longitude coordinate           |
| hours      | Opening hours summary          |
| status     | Open / Closed / etc.           |
| maps_url   | Full Google Maps URL           |

The filename format is: `places_export_YYYYMMDD_HHMMSS.csv`

---

## ⚙️ Configuration

| Setting     | Options              | Default | Notes                              |
|-------------|----------------------|---------|------------------------------------|
| Max results | 100 / 500 / 1000 / ∞ | 500     | Hard cap on extracted places       |
| Detail mode | On / Off             | On      | Opens each card for full data      |

### Timing constants (in `content.js`)

```js
const CONFIG = {
  scrollDelay:   900,   // ms between scroll steps
  scrollAmount:  400,   // px per scroll step
  cardDelay:     1200,  // ms after clicking a card
  detailTimeout: 6000,  // ms to wait for detail panel
  retryDelay:    1500,  // ms between retries
  maxRetries:    3      // per-card retry attempts
};
```

Increase delays on slow connections. Decrease for faster machines.

---

## 🧪 Testing Instructions

### Test 1 — Basic functionality

1. Load the extension (see Installation)
2. Go to `https://www.google.com/maps`
3. Search: `coffee shops in Mumbai`
4. Open the extension popup
5. Set Max = 100, Detail mode = OFF (fast)
6. Click Start Scrape
7. ✅ Verify: counter increments, log shows entries, status shows "Running"
8. When done → click Export CSV
9. ✅ Verify: CSV downloads with correct filename and data

### Test 2 — Detail mode

1. Search: `hotels in Bangalore`
2. Set Detail mode = ON
3. Start scrape (limit 20 for quick test)
4. ✅ Verify: the page briefly shows detail panels as it clicks each card
5. Export CSV → verify phone, website, hours columns have data

### Test 3 — Stop and resume

1. Start a large scrape (500 limit)
2. After ~20 items, click Stop
3. ✅ Verify: scraping halts, status shows "Stopped"
4. Click Export CSV → verify partial data exports correctly
5. Close popup, reopen → ✅ Verify: extracted count persists

### Test 4 — Deduplication

1. Run a scrape to completion
2. Run the same scrape again without clearing
3. ✅ Verify: "Duplicates" counter increments, total doesn't grow

### Test 5 — Clear data

1. Click "Clear data"
2. Confirm the dialog
3. ✅ Verify: all counters reset to 0

### Test 6 — Copy JSON

1. After scraping some data
2. Click "Copy JSON"
3. Paste into a text editor
4. ✅ Verify: valid JSON array of place objects

---

## 🛠️ Troubleshooting

### "Could not find Google Maps results panel"
- Make sure you've **searched for something** in Google Maps (the left sidebar with results must be visible)
- Try refreshing the Google Maps page

### "No response from content script"
- Refresh the Google Maps tab after installing the extension
- Check `chrome://extensions/` → the extension must be enabled

### Detail panel times out / empty data
- Google Maps may have updated its DOM selectors
- Increase `detailTimeout` in `content.js`
- Try Detail mode OFF for basic data

### Export doesn't trigger a download
- Check Chrome's download settings (blocked downloads)
- Try `chrome://settings/downloads` and disable "Ask where to save"

### Extension not visible in toolbar
- Click the puzzle piece (🧩) icon → pin "Google Maps Place Extractor"

---

## ⚠️ Important Notes

- **Respect Google's Terms of Service.** This tool is for personal/research use.
- **Rate limiting:** The configurable delays help avoid overwhelming Google's servers.
- **Google Maps UI changes:** If selectors break after a Maps update, update the `SEL` arrays in `content.js`.
- **Data accuracy:** Some fields (phone, hours) are only available when a business has filled them in.
- **Scrolling:** Google Maps lazy-loads results. The extension handles this automatically.

---

## 🔧 Updating Selectors

If Google Maps updates its UI and selectors break:

1. Open DevTools on Google Maps (F12)
2. Inspect the element you want to extract
3. Find a stable CSS selector or `data-item-id` attribute
4. Add it to the top of the relevant array in `content.js` under the `SEL` object

Example:
```js
SEL.businessName = [
  'h1.NEW_CLASS_NAME',    // ← add new selector first
  'h1.DUwDvf',            // ← old selectors as fallback
  'h1[class*="fontHeadlineLarge"]'
];
```

---

## 📄 License

MIT — free for personal and commercial use.
