// ────────────────────────────────────────────────
//  utils/extractor.js
//  DOM extraction helpers for Google Maps.
//  Uses fallback selector arrays to handle UI updates.
// ────────────────────────────────────────────────

/* ────────────────────────────────────────────────
   Selector arrays – ordered most-likely to least-likely
   Add new selectors to the FRONT when Google updates Maps UI.
──────────────────────────────────────────────── */
const SELECTORS = {
  // Results container (left panel list)
  resultList: [
    'div[role="feed"]',
    'div.m6QErb[aria-label]',
    'div[jsaction*="mouseover"]'
  ],

  // Individual result cards
  resultCard: [
    'div.Nv2PK',
    'div[jsaction*="pane.resultlist"]',
    'a[href*="/maps/place"]',
    'div.THOPZb'
  ],

  // Business name in card / detail panel
  businessName: [
    'h1.DUwDvf',
    'h1[class*="fontHeadlineLarge"]',
    'div.qBF1Pd',
    'span.fontHeadlineLarge',
    'h1'
  ],

  // Category / type
  category: [
    'button[jsaction*="category"]',
    'span[jsaction*="category"]',
    'div.skqShb button',
    'button.DkEaL',
    'span.mgr77e'
  ],

  // Address
  address: [
    'button[data-item-id="address"]',
    'button[aria-label*="Address"]',
    '[data-tooltip="Copy address"]',
    'div.rogA2c [jstcache]',
    'span.LrzXr'
  ],

  // Phone
  phone: [
    'button[data-item-id^="phone"]',
    'button[aria-label*="Phone"]',
    'span[aria-label*="Phone"]',
    '[data-tooltip="Copy phone number"]'
  ],

  // Website
  website: [
    'a[data-item-id="authority"]',
    'a[aria-label*="website"]',
    'a[data-tooltip="Open website"]',
    'a[jsaction*="website"]'
  ],

  // Rating (numeric)
  rating: [
    'div.F7nice span[aria-hidden="true"]',
    'span.ceNzKf',
    'div.dmRWX',
    'span[role="img"][aria-label*="stars"]',
    '.Aq14fc'
  ],

  // Review count
  reviews: [
    'div.F7nice span[aria-label*="review"]',
    'button[aria-label*="reviews"]',
    'span.RDApEe',
    '.HHrUdb'
  ],

  // Opening hours summary
  hours: [
    'div[aria-label*="Hours"]',
    'span.ZDu9vd span',
    'div.t39EBf',
    'span[data-item-id="oh"] span',
    'div.OqCZI span:last-child'
  ],

  // Business status (Open/Closed)
  status: [
    'span.hx2S8d',
    'span[aria-label*="Open"]',
    'span[aria-label*="Closed"]',
    'span.eXlrNe',
    'span.o0ToNd'
  ]
};

/* ────────────────────────────────────────────────
   trySelect: try an array of selectors, return
   the first matching element (or null).
──────────────────────────────────────────────── */
function trySelect(root, selectorArray) {
  for (const sel of selectorArray) {
    try {
      const el = root.querySelector(sel);
      if (el) return el;
    } catch (_) { /* invalid selector – skip */ }
  }
  return null;
}

/* ────────────────────────────────────────────────
   getText: extract cleaned text from an element.
──────────────────────────────────────────────── */
function getText(el, attr = null) {
  if (!el) return '';
  if (attr) return (el.getAttribute(attr) || '').trim();
  return (el.textContent || el.innerText || '').trim();
}

/* ────────────────────────────────────────────────
   extractCoordinates: parse lat/lng from the Maps URL.
──────────────────────────────────────────────── */
function extractCoordinates(url) {
  if (!url) return { lat: '', lng: '' };

  // Pattern: @lat,lng,zoom or /place/.../data=...!3d{lat}!4d{lng}
  const atMatch = url.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
  if (atMatch) return { lat: atMatch[1], lng: atMatch[2] };

  const dataMatch = url.match(/!3d(-?\d+\.?\d*)!4d(-?\d+\.?\d*)/);
  if (dataMatch) return { lat: dataMatch[1], lng: dataMatch[2] };

  return { lat: '', lng: '' };
}

/* ────────────────────────────────────────────────
   extractMapsUrl: get canonical place URL.
──────────────────────────────────────────────── */
function extractMapsUrl() {
  return window.location.href;
}

/* ────────────────────────────────────────────────
   extractPlaceFromDetailPanel
   Called after clicking a card and waiting for
   the detail panel to load.
──────────────────────────────────────────────── */
function extractPlaceFromDetailPanel() {
  const root = document;

  // Business name
  const nameEl   = trySelect(root, SELECTORS.businessName);
  const name     = getText(nameEl);

  // Category
  const catEl    = trySelect(root, SELECTORS.category);
  const category = getText(catEl);

  // Address
  const addrEl  = trySelect(root, SELECTORS.address);
  const address = getText(addrEl) || addrEl?.getAttribute('aria-label')?.replace(/^Address:\s*/i, '') || '';

  // Phone
  const phoneEl = trySelect(root, SELECTORS.phone);
  const phone   = getText(phoneEl) ||
                  phoneEl?.getAttribute('aria-label')?.replace(/^Phone:\s*/i, '').replace(/^Call:\s*/i, '') || '';

  // Website
  const webEl   = trySelect(root, SELECTORS.website);
  const website = webEl?.getAttribute('href') || webEl?.dataset?.value || getText(webEl);

  // Rating – look for aria-label first as it has the full number
  const ratingEl  = trySelect(root, SELECTORS.rating);
  let   rating    = '';
  if (ratingEl) {
    const ariaLabel = ratingEl.getAttribute('aria-label') || '';
    const ratingMatch = ariaLabel.match(/(\d+\.?\d*)/);
    rating = ratingMatch ? ratingMatch[1] : getText(ratingEl).split(' ')[0];
  }

  // Reviews
  const reviewEl   = trySelect(root, SELECTORS.reviews);
  let   reviews    = '';
  if (reviewEl) {
    const ariaLabel = reviewEl.getAttribute('aria-label') || '';
    const revMatch  = ariaLabel.match(/([\d,]+)/);
    reviews = revMatch ? revMatch[1].replace(/,/g, '') : getText(reviewEl).replace(/[^0-9]/g, '');
  }

  // Hours
  const hoursEl = trySelect(root, SELECTORS.hours);
  const hours   = getText(hoursEl) ||
                  hoursEl?.getAttribute('aria-label') || '';

  // Status (Open/Closed)
  const statusEl     = trySelect(root, SELECTORS.status);
  const businessStatus = getText(statusEl) ||
                         statusEl?.getAttribute('aria-label') || '';

  // Maps URL + coordinates
  const maps_url = extractMapsUrl();
  const coords   = extractCoordinates(maps_url);

  return {
    name,
    category,
    address,
    phone,
    website,
    rating,
    reviews,
    lat:    coords.lat,
    lng:    coords.lng,
    hours,
    status: businessStatus,
    maps_url
  };
}

/* ────────────────────────────────────────────────
   extractBasicFromCard
   Quick extraction from a search result card
   without opening the detail panel (fallback).
──────────────────────────────────────────────── */
function extractBasicFromCard(cardEl) {
  // Name from aria-label on the card link
  const linkEl   = cardEl.querySelector('a[href*="/maps/place"]');
  const ariaLbl  = linkEl?.getAttribute('aria-label') || '';
  const name     = ariaLbl || getText(trySelect(cardEl, ['div.qBF1Pd', 'span.fontBodyMedium', 'div[class*="fontBody"]']));

  // Href for maps URL
  const maps_url = linkEl?.href || '';
  const coords   = extractCoordinates(maps_url);

  // Rating from card
  const ratingEl = trySelect(cardEl, ['span.MW4etd', 'span[role="img"]', 'div.F7nice']);
  const rating   = getText(ratingEl).split(' ')[0];

  // Reviews from card
  const reviewEl = trySelect(cardEl, ['span.UY7F9', 'span.RDApEe']);
  const reviews  = getText(reviewEl).replace(/[^0-9]/g, '');

  // Address / other info from secondary spans
  const spans     = Array.from(cardEl.querySelectorAll('span'));
  const infoTexts = spans.map(s => s.textContent.trim()).filter(t => t.length > 2);

  return {
    name,
    category:  '',
    address:   infoTexts[2] || '',
    phone:     '',
    website:   '',
    rating,
    reviews,
    lat:       coords.lat,
    lng:       coords.lng,
    hours:     '',
    status:    '',
    maps_url
  };
}

/* ────────────────────────────────────────────────
   getResultListContainer
──────────────────────────────────────────────── */
function getResultListContainer() {
  return trySelect(document, SELECTORS.resultList);
}

/* ────────────────────────────────────────────────
   getResultCards
──────────────────────────────────────────────── */
function getResultCards() {
  const cards = [];
  for (const sel of SELECTORS.resultCard) {
    try {
      const found = document.querySelectorAll(sel);
      if (found.length > 0) {
        found.forEach(c => cards.push(c));
        break;
      }
    } catch (_) {}
  }
  return cards;
}

/* ────────────────────────────────────────────────
   isDetailPanelLoaded
   Checks if the detail panel has rendered the business name.
──────────────────────────────────────────────── */
function isDetailPanelLoaded() {
  const nameEl = trySelect(document, SELECTORS.businessName);
  return !!(nameEl && getText(nameEl).length > 0);
}

// Export for use in content.js (inline in same page scope)
window.__GME__ = {
  extractPlaceFromDetailPanel,
  extractBasicFromCard,
  getResultListContainer,
  getResultCards,
  isDetailPanelLoaded,
  SELECTORS
};
