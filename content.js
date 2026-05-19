// ────────────────────────────────────────────────
//  content.js – Main Content Script (v2)
//  Extended with: prices, check-in/out times,
//  customer reviews (text + author + date + rating)
// ────────────────────────────────────────────────

/* ── Guard: prevent double-injection ── */
if (window.__GME_LOADED__) {
  console.warn('[GME] Content script already loaded.');
} else {
  window.__GME_LOADED__ = true;
  initGME();
}

function initGME() {
  console.log('[GME] Content script v2 initialised on', window.location.href);

  /* ────────────────────────────────────────────────
     Configuration
  ──────────────────────────────────────────────── */
  const CONFIG = {
    maxLimit:        500,
    detailMode:      true,
    scrollDelay:     900,
    scrollAmount:    400,
    cardDelay:       1400,
    detailTimeout:   7000,
    reviewsTimeout:  5000,
    retryDelay:      1500,
    maxRetries:      3,
    maxNoNew:        5,
    maxReviews:      10
  };

  /* ── State ── */
  let isRunning     = false;
  let stopRequested = false;
  let extractedKeys = new Set();

  /* ────────────────────────────────────────────────
     Helpers
  ──────────────────────────────────────────────── */
  const sleep = ms => new Promise(res => setTimeout(res, ms));

  function sendLog(text, level = 'info') {
    chrome.runtime.sendMessage({ action: 'LOG', text, level }).catch(() => {});
  }
  function sendProgress(current, max, extra = {}) {
    chrome.runtime.sendMessage({
      action: 'PROGRESS_UPDATE', current, max,
      label: `Extracted ${current} of ${max}`, ...extra
    }).catch(() => {});
  }
  function sendDone(total) {
    chrome.runtime.sendMessage({ action: 'SCRAPE_DONE', total }).catch(() => {});
  }
  function sendError(error) {
    chrome.runtime.sendMessage({ action: 'SCRAPE_ERROR', error }).catch(() => {});
  }

  /* ────────────────────────────────────────────────
     Selector arrays – fallback-first.
     Add new selectors at FRONT when Maps UI changes.
  ──────────────────────────────────────────────── */
  const SEL = {
    resultList: [
      'div[role="feed"]',
      'div.m6QErb[aria-label]',
      'div.m6QErb.DxyBCb',
      'div.m6QErb'
    ],
    resultCard: [
      'div.Nv2PK',
      'div[jsaction*="mouseover:pane"]',
      'div.lI9IFe',
      'div.THOPZb'
    ],
    businessName: [
      'h1.DUwDvf',
      'h1[class*="fontHeadlineLarge"]',
      'div.tAiQdd h1',
      'span.fontHeadlineLarge'
    ],
    category: [
      'button[jsaction*="category"]',
      'div.skqShb button',
      'button.DkEaL',
      'span.mgr77e',
      'div.LBgpqf button'
    ],
    address: [
      'button[data-item-id="address"]',
      'button[aria-label*="Address"]',
      '[data-tooltip="Copy address"]',
      'div.rogA2c button',
      'div[data-item-id="address"]'
    ],
    phone: [
      'button[data-item-id^="phone"]',
      'button[aria-label*="Phone"]',
      'button[aria-label*="Call"]',
      '[data-tooltip="Copy phone number"]'
    ],
    website: [
      'a[data-item-id="authority"]',
      'a[aria-label*="website"]',
      'a[data-tooltip="Open website"]',
      'a.CsEnBe[href]'
    ],
    rating: [
      'div.F7nice > span[aria-hidden="true"]',
      'div.dmRWX',
      'span.ceNzKf',
      '.Aq14fc'
    ],
    ratingAria: [
      'div.F7nice span[role="img"]',
      'span[role="img"][aria-label*="stars"]'
    ],
    reviews: [
      'div.F7nice span[aria-label*="review"]',
      'button[aria-label*="reviews"]',
      'span.RDApEe',
      'span.HHrUdb'
    ],
    hours: [
      'div[aria-label*="Hours"] span',
      'span.ZDu9vd > span:first-child',
      'div.t39EBf',
      'div.OqCZI span'
    ],
    status: [
      'span.hx2S8d',
      'span.eXlrNe',
      'span.o0ToNd',
      'span[aria-label*="Open"]',
      'span[aria-label*="Closed"]'
    ],

    // ── Price selectors ──
    priceRange: [
      'span[aria-label*="Price"]',
      'span[aria-label*="price"]',
      'span[aria-label*="Inexpensive"]',
      'span[aria-label*="Moderate"]',
      'span[aria-label*="Expensive"]',
      'div.skqShb span:nth-child(2)',
      'button[jsaction*="price"]',
      'span.fontBodyMedium span'
    ],

    // ── Check-in / Check-out ──
    checkIn: [
      'div[aria-label*="Check-in"]',
      'div[aria-label*="check-in"]',
      'span[aria-label*="Check-in"]',
      'li[aria-label*="Check-in"]',
      'div[data-attrid*="check_in"]'
    ],
    checkOut: [
      'div[aria-label*="Check-out"]',
      'div[aria-label*="check-out"]',
      'span[aria-label*="Check-out"]',
      'li[aria-label*="Check-out"]',
      'div[data-attrid*="check_out"]'
    ],

    // ── Reviews tab ──
    reviewsTab: [
      'button[aria-label*="Reviews"]',
      'button[data-tab-index="1"]',
      'div[role="tablist"] button:nth-child(2)',
      'button.hh2c6',
      'button[jsaction*="reviews"]'
    ],

    // ── Individual review items ──
    reviewItem: [
      'div.jJc9Ad',
      'div[data-review-id]',
      'div.GHT2ce',
      'div.wiI7pd'
    ],
    reviewAuthor: [
      'div.d4r55',
      'span.d4r55',
      'button.WEBjve',
      'div[class*="fontTitleSmall"]',
      'a.al6Kxe'
    ],
    reviewRating: [
      'span[aria-label*="stars"]',
      'span[role="img"][aria-label*=" star"]',
      'div.kvMYJc',
      'span.ODSEW-ShBeI'
    ],
    reviewDate: [
      'span.rsqaWe',
      'span[class*="fontBodySmall"]:last-child',
      'div.DU9Pgb span',
      'span.dehysf'
    ],
    reviewText: [
      'span.wiI7pd',
      'div.MyEned span',
      'span[jsaction*="expand"]',
      'div.GHT2ce span'
    ],
    expandReview: [
      'button.w8nwRe',
      'button[aria-label*="more"]',
      'button[jsaction*="expand"]'
    ],

    // ── Amenities / highlights ──
    amenities: [
      'div.E0DTEd span',
      'div[aria-label*="amenities"] span',
      'div.lu4T9d span',
      'li.hpLkke span'
    ]
  };

  /* ────────────────────────────────────────────────
     DOM helpers
  ──────────────────────────────────────────────── */
  function trySelect(root, selArray) {
    for (const sel of selArray) {
      try {
        const el = root.querySelector(sel);
        if (el) return el;
      } catch (_) {}
    }
    return null;
  }

  function trySelectAll(root, selArray) {
    for (const sel of selArray) {
      try {
        const els = root.querySelectorAll(sel);
        if (els.length > 0) return Array.from(els);
      } catch (_) {}
    }
    return [];
  }

  function getText(el, ariaAttr = false) {
    if (!el) return '';
    if (ariaAttr) return (el.getAttribute('aria-label') || '').trim();
    return (el.textContent || el.innerText || '').trim();
  }

  function extractCoordinates(url) {
    const atMatch   = url.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
    if (atMatch) return { lat: atMatch[1], lng: atMatch[2] };
    const dataMatch = url.match(/!3d(-?\d+\.?\d*)!4d(-?\d+\.?\d*)/);
    if (dataMatch) return { lat: dataMatch[1], lng: dataMatch[2] };
    return { lat: '', lng: '' };
  }

  async function waitFor(predicate, timeoutMs = 5000, intervalMs = 200) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (predicate()) return true;
      await sleep(intervalMs);
    }
    return false;
  }

  /* ────────────────────────────────────────────────
     getResultListContainer / getResultCards
  ──────────────────────────────────────────────── */
  function getResultListContainer() {
    for (const sel of SEL.resultList) {
      try {
        const el = document.querySelector(sel);
        if (el && (el.scrollHeight > el.clientHeight || el.children.length > 2)) return el;
      } catch (_) {}
    }
    return null;
  }

  function getResultCards() {
    for (const sel of SEL.resultCard) {
      try {
        const els = document.querySelectorAll(sel);
        if (els.length > 0) return Array.from(els);
      } catch (_) {}
    }
    return [];
  }

  function isDetailPanelLoaded(startUrl = '', expectedName = '') {
    const el = trySelect(document, SEL.businessName);
    const name = getText(el);
    if (!name || name.length <= 1) return false;

    const urlChanged = startUrl && window.location.href !== startUrl;
    const nameMatches = expectedName &&
      name.toLowerCase().includes(expectedName.toLowerCase().slice(0, 30));
    const hasDetailOnlyData = !!trySelect(document, [
      ...SEL.address,
      ...SEL.phone,
      ...SEL.website,
      ...SEL.category
    ]);

    return !!(urlChanged || nameMatches || hasDetailOnlyData);
  }

  function clickElement(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: 'auto', block: 'center' });
    el.focus?.();
    el.click();
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }

  /* ────────────────────────────────────────────────
     extractPrice
     Detects: $/$$/$$$, currency ranges, per-night.
  ──────────────────────────────────────────────── */
  function extractPrice() {
    // 1. aria-label based selectors
    for (const sel of SEL.priceRange) {
      try {
        const el = document.querySelector(sel);
        if (!el) continue;
        const aria = el.getAttribute('aria-label') || '';
        if (aria.toLowerCase().includes('price')) {
          const clean = aria.replace(/^Price:\s*/i, '').trim();
          if (clean) return clean;
        }
        const text = getText(el);
        if (/^[\$€£₹¥]{1,4}$/.test(text)) return text;
        if (/[\$€£₹¥]?\d/.test(text) && text.length < 40) return text;
      } catch (_) {}
    }

    // 2. Scan full panel text for price patterns
    const allText = document.querySelector('div[role="main"]')?.innerText || '';

    const nightMatch = allText.match(/([\$€£₹¥][\d,]+\s*(?:\/\s*night|per night|\/night))/i);
    if (nightMatch) return nightMatch[1].trim();

    const rangeMatch = allText.match(/([\$€£₹¥][\d,]+\s*[–\-~to]+\s*[\$€£₹¥][\d,]+)/);
    if (rangeMatch) return rangeMatch[1].trim();

    const symbolMatch = allText.match(/\n([\$€£₹¥]{1,4})\n/);
    if (symbolMatch) return symbolMatch[1].trim();

    return '';
  }

  /* ────────────────────────────────────────────────
     extractCheckInOut
     Handles hotels, guesthouses, any timed service.
  ──────────────────────────────────────────────── */
  function extractCheckInOut() {
    let checkIn  = '';
    let checkOut = '';

    // Strategy 1: direct selectors
    const ciEl = trySelect(document, SEL.checkIn);
    const coEl = trySelect(document, SEL.checkOut);

    if (ciEl) {
      const aria = ciEl.getAttribute('aria-label') || '';
      checkIn = aria.replace(/Check-?in:?\s*/i, '').trim() || getText(ciEl);
    }
    if (coEl) {
      const aria = coEl.getAttribute('aria-label') || '';
      checkOut = aria.replace(/Check-?out:?\s*/i, '').trim() || getText(coEl);
    }

    // Strategy 2: TreeWalker scan for time patterns near keywords
    if (!checkIn || !checkOut) {
      const mainEl = document.querySelector('div[role="main"]');
      if (mainEl) {
        const rows = mainEl.querySelectorAll('li, tr, div.fontBodyMedium, div.rogA2c');
        for (const row of rows) {
          const txt = getText(row).toLowerCase();
          const rawTxt = getText(row);
          const timeMatch = rawTxt.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
          if (!checkIn  && (txt.includes('check-in')  || txt.includes('check in'))) {
            checkIn  = timeMatch ? timeMatch[1] : rawTxt.replace(/check-?in:?\s*/i, '').trim().slice(0, 30);
          }
          if (!checkOut && (txt.includes('check-out') || txt.includes('check out'))) {
            checkOut = timeMatch ? timeMatch[1] : rawTxt.replace(/check-?out:?\s*/i, '').trim().slice(0, 30);
          }
        }
      }
    }

    // Strategy 3: full text regex
    if (!checkIn || !checkOut) {
      const fullText = document.querySelector('div[role="main"]')?.innerText || '';
      const ciMatch  = fullText.match(/check[\s-]?in[:\s]+(\d{1,2}:\d{2}\s*(?:AM|PM)?|\d{1,2}\s*(?:AM|PM))/i);
      const coMatch  = fullText.match(/check[\s-]?out[:\s]+(\d{1,2}:\d{2}\s*(?:AM|PM)?|\d{1,2}\s*(?:AM|PM))/i);
      if (!checkIn  && ciMatch)  checkIn  = ciMatch[1].trim();
      if (!checkOut && coMatch)  checkOut = coMatch[1].trim();
    }

    return { checkIn, checkOut };
  }

  /* ────────────────────────────────────────────────
     extractAmenities
  ──────────────────────────────────────────────── */
  function extractAmenities() {
    const items = trySelectAll(document, SEL.amenities);
    const seen  = new Set();
    const result = [];
    for (const el of items) {
      const txt = getText(el);
      if (txt && txt.length > 1 && txt.length < 60 && !seen.has(txt)) {
        seen.add(txt);
        result.push(txt);
      }
    }
    return result.slice(0, 20).join('; ');
  }

  /* ────────────────────────────────────────────────
     extractReviews
     Opens the Reviews tab, scrolls, parses reviews.
     Returns array of { author, reviewRating, date, text }
  ──────────────────────────────────────────────── */
  async function extractReviews() {
    const reviews = [];

    try {
      // Click the Reviews tab
      const reviewsTabEl = trySelect(document, SEL.reviewsTab);
      if (!reviewsTabEl) {
        sendLog('Reviews tab not found — skipping.', 'warn');
        return reviews;
      }

      reviewsTabEl.click();
      sendLog('Reviews tab opened…', 'info');
      await sleep(500);

      // Wait for review items
      const loaded = await waitFor(
        () => trySelectAll(document, SEL.reviewItem).length > 0,
        CONFIG.reviewsTimeout, 300
      );
      if (!loaded) { sendLog('Reviews did not load.', 'warn'); return reviews; }
      await sleep(800);

      const reviewPanel = document.querySelector('div[role="main"]');
      let lastCount = 0;
      let stuckCount = 0;

      while (reviews.length < CONFIG.maxReviews && stuckCount < 4) {
        // Expand truncated reviews
        const expandBtns = trySelectAll(document, SEL.expandReview);
        for (const btn of expandBtns) { try { btn.click(); } catch (_) {} }
        await sleep(400);

        const items = trySelectAll(document, SEL.reviewItem);

        for (const item of items) {
          if (reviews.length >= CONFIG.maxReviews) break;

          const authorEl     = trySelect(item, SEL.reviewAuthor);
          const author       = getText(authorEl) || '';

          const ratingEl     = trySelect(item, SEL.reviewRating);
          const ratingAria   = ratingEl?.getAttribute('aria-label') || '';
          const ratingMatch  = ratingAria.match(/(\d+\.?\d*)/);
          const reviewRating = ratingMatch ? ratingMatch[1] : '';

          const dateEl = trySelect(item, SEL.reviewDate);
          const date   = getText(dateEl);

          // Text: try selectors, then longest span fallback
          let text = getText(trySelect(item, SEL.reviewText));
          if (!text || text.length < 5) {
            let longest = '';
            for (const s of item.querySelectorAll('span')) {
              const t = getText(s);
              if (t.length > longest.length && t.length < 2000) longest = t;
            }
            text = longest;
          }

          // Dedup within this place
          const rKey = `${author}::${text.slice(0, 40)}`;
          if (!reviews.some(r => `${r.author}::${r.text.slice(0, 40)}` === rKey)) {
            if (author || text) {
              reviews.push({
                author:       author || 'Anonymous',
                reviewRating: reviewRating,
                date:         date || '',
                text:         text || ''
              });
            }
          }
        }

        // Scroll reviews panel
        if (reviewPanel) { reviewPanel.scrollTop += 600; await sleep(700); }

        stuckCount = reviews.length === lastCount ? stuckCount + 1 : 0;
        lastCount  = reviews.length;
      }

    } catch (err) {
      sendLog(`Reviews error: ${err.message}`, 'warn');
    }

    sendLog(`Got ${reviews.length} reviews.`, 'info');
    return reviews;
  }

  /* ────────────────────────────────────────────────
     goBackToOverview
  ──────────────────────────────────────────────── */
  async function goBackToOverview() {
    const overviewTab = document.querySelector(
      'button[aria-label*="Overview"], button[aria-label*="overview"], div[role="tablist"] button:first-child'
    );
    if (overviewTab) { overviewTab.click(); await sleep(600); }
  }

  /* ────────────────────────────────────────────────
     extractFromDetailPanel (async v2)
  ──────────────────────────────────────────────── */
  async function extractFromDetailPanel() {
    const name     = getText(trySelect(document, SEL.businessName));
    const catEl    = trySelect(document, SEL.category);
    const category = getText(catEl);

    const addrEl  = trySelect(document, SEL.address);
    const address = addrEl
      ? (addrEl.getAttribute('aria-label') || getText(addrEl)).replace(/^Address:\s*/i, '').trim()
      : '';

    const phoneEl = trySelect(document, SEL.phone);
    const phone   = phoneEl
      ? (phoneEl.getAttribute('aria-label') || getText(phoneEl))
          .replace(/^Phone:\s*/i, '').replace(/^Call:\s*/i, '').trim()
      : '';

    const webEl   = trySelect(document, SEL.website);
    const website = webEl ? (webEl.getAttribute('href') || getText(webEl)) : '';

    let rating = '';
    const ratingAriaEl = trySelect(document, SEL.ratingAria);
    if (ratingAriaEl) {
      const m = (ratingAriaEl.getAttribute('aria-label') || '').match(/(\d+\.?\d*)/);
      rating  = m ? m[1] : '';
    }
    if (!rating) {
      const rEl = trySelect(document, SEL.rating);
      if (rEl) rating = getText(rEl).split(' ')[0];
    }

    let reviewCount = '';
    const reviewEl = trySelect(document, SEL.reviews);
    if (reviewEl) {
      const ariaLbl  = reviewEl.getAttribute('aria-label') || '';
      const revMatch = ariaLbl.match(/([\d,]+)/);
      reviewCount = revMatch
        ? revMatch[1].replace(/,/g, '')
        : getText(reviewEl).replace(/[^0-9]/g, '');
    }

    const hoursEl = trySelect(document, SEL.hours);
    const hours   = getText(hoursEl) || '';

    const statusEl = trySelect(document, SEL.status);
    const status   = statusEl
      ? (statusEl.getAttribute('aria-label') || getText(statusEl)).trim()
      : '';

    const maps_url = window.location.href;
    const coords   = extractCoordinates(maps_url);

    // ── Extended fields ──
    const price               = extractPrice();
    const { checkIn, checkOut } = extractCheckInOut();
    const amenities           = extractAmenities();

    // ── Reviews (opens Reviews tab) ──
    const customerReviews = await extractReviews();
    await goBackToOverview();

    // Format for CSV: pipe-delimited full log + individual top-3 columns
    const all_reviews = customerReviews
      .map(r => `[${r.author}${r.reviewRating ? ' ★' + r.reviewRating : ''}${r.date ? ' · ' + r.date : ''}]: ${r.text}`)
      .join(' || ');

    const fmtReview = (r) => r
      ? `${r.author}${r.reviewRating ? ' (★' + r.reviewRating + ')' : ''}${r.date ? ' · ' + r.date : ''}: ${r.text.slice(0, 250)}`
      : '';

    return {
      name, category, address, phone, website, rating,
      reviews:           reviewCount,
      lat:               coords.lat,
      lng:               coords.lng,
      hours, status, maps_url,
      price,
      check_in:          checkIn,
      check_out:         checkOut,
      amenities,
      reviews_count_extracted: customerReviews.length,
      all_reviews,
      review_1:          fmtReview(customerReviews[0]),
      review_2:          fmtReview(customerReviews[1]),
      review_3:          fmtReview(customerReviews[2])
    };
  }

  /* ────────────────────────────────────────────────
     extractBasicFromCard (fast/no-detail mode)
  ──────────────────────────────────────────────── */
  function extractBasicFromCard(card) {
    const linkEl   = card.querySelector('a[href*="/maps/place"]');
    const name     = (linkEl?.getAttribute('aria-label') || '').trim()
                   || getText(trySelect(card, ['div.qBF1Pd', 'span.fontBodyMedium']));
    const maps_url = linkEl?.href || '';
    const coords   = extractCoordinates(maps_url);

    const ratingEl = trySelect(card, ['span.MW4etd', 'span.ZkP5Je']);
    const rating   = getText(ratingEl);
    const reviewEl = trySelect(card, ['span.UY7F9']);
    const reviews  = getText(reviewEl).replace(/[^0-9]/g, '');
    const priceEl  = trySelect(card, ['span.e0HQ1b', 'span[aria-label*="price"]']);
    const price    = getText(priceEl);

    return {
      name, category: '', address: '', phone: '', website: '',
      rating, reviews, lat: coords.lat, lng: coords.lng,
      hours: '', status: '', maps_url,
      price, check_in: '', check_out: '', amenities: '',
      reviews_count_extracted: 0,
      all_reviews: '', review_1: '', review_2: '', review_3: ''
    };
  }

  /* ────────────────────────────────────────────────
     isEndOfList
  ──────────────────────────────────────────────── */
  function isEndOfList(container) {
    const endTexts = ["You've reached the end", "No more results", "Try different keywords"];
    const textEls  = container.querySelectorAll('span, p, div.PbZDve');
    for (const el of textEls) {
      if (endTexts.some(t => (el.textContent || '').includes(t))) return true;
    }
    const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 20;
    return atBottom && container.scrollTop > 100;
  }

  /* ────────────────────────────────────────────────
     savePlace
  ──────────────────────────────────────────────── */
  async function savePlace(place) {
    const key = `${place.maps_url}::${place.name}`.toLowerCase().trim();
    if (extractedKeys.has(key)) return { added: false, duplicate: true };
    extractedKeys.add(key);

    return new Promise(resolve => {
      chrome.storage.local.get('places', data => {
        const places     = data.places || [];
        const storageKey = k => `${k.maps_url}::${k.name}`.toLowerCase();
        const isDupe     = places.some(p => storageKey(p) === storageKey(place));

        if (isDupe) {
          chrome.storage.local.get('dupes', d => {
            chrome.storage.local.set({ dupes: (d.dupes || 0) + 1 });
          });
          return resolve({ added: false, duplicate: true, total: places.length });
        }

        places.push({ ...place, extractedAt: new Date().toISOString() });
        chrome.storage.local.set({ places }, () => {
          resolve({ added: true, duplicate: false, total: places.length });
        });
      });
    });
  }

  /* ────────────────────────────────────────────────
     processCard
  ──────────────────────────────────────────────── */
  async function processCard(card, retryCount = 0) {
    try {
      if (!card || !card.isConnected) {
        sendLog('Listing card was refreshed by Maps. Skipping stale element.', 'warn');
        return null;
      }

      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await sleep(200);

      const clickTarget = card.querySelector('a[href*="/maps/place"]') || card;
      const href = clickTarget?.href || card.querySelector('a[href*="/maps/place"]')?.href || '';
      const expectedName = (clickTarget?.getAttribute('aria-label') ||
        getText(trySelect(card, ['div.qBF1Pd', 'span.fontBodyMedium'])) || '').trim();
      const startUrl = window.location.href;

      clickElement(clickTarget);

      await sleep(500);
      if (href && window.location.href === startUrl && !isDetailPanelLoaded(startUrl, expectedName)) {
        window.location.href = href;
      }

      const loaded = await waitFor(
        () => isDetailPanelLoaded(startUrl, expectedName),
        CONFIG.detailTimeout,
        200
      );

      if (!loaded) {
        if (retryCount < CONFIG.maxRetries) {
          sendLog(`Detail panel timeout, retry ${retryCount + 1}…`, 'warn');
          await sleep(CONFIG.retryDelay);
          return processCard(card, retryCount + 1);
        }
        sendLog('Fallback to basic extraction.', 'warn');
        return extractBasicFromCard(card);
      }

      await sleep(CONFIG.cardDelay);
      return await extractFromDetailPanel();

    } catch (err) {
      sendLog(`Card error: ${err.message}`, 'error');
      return null;
    }
  }

  /* ────────────────────────────────────────────────
     goBackToList
  ──────────────────────────────────────────────── */
  async function goBackToList() {
    const backBtn = document.querySelector(
      'button[aria-label="Back"], button[jsaction*="back"], button.hYBOP'
    );
    if (backBtn) { backBtn.click(); await sleep(800); return; }
    window.history.back();
    await sleep(1000);
  }

  /* ────────────────────────────────────────────────
     runScrape – main loop
  ──────────────────────────────────────────────── */
  async function runScrape(options) {
    const { maxLimit, detailMode, maxReviews } = options;
    Object.assign(CONFIG, { maxLimit, detailMode });
    if (maxReviews) CONFIG.maxReviews = maxReviews;

    sendLog(`Starting v2 — max: ${maxLimit}, detail: ${detailMode}, reviews/place: ${CONFIG.maxReviews}`, 'info');

    const container = getResultListContainer();
    if (!container) {
      sendError('Could not find Google Maps results panel. Make sure search results are visible.');
      return;
    }

    sendLog('Results panel found. Beginning extraction…', 'success');

    let processedIndices = new Set();
    let totalExtracted   = 0;
    let noNewCount       = 0;
    const MAX_NO_NEW     = 5;

    while (!stopRequested) {
      const cards = getResultCards();
      if (cards.length === 0) { sendLog('No cards found.', 'warn'); break; }

      let madeProgress = false;

      for (let i = 0; i < cards.length; i++) {
        if (stopRequested || totalExtracted >= maxLimit) break;
        if (processedIndices.has(i)) continue;

        processedIndices.add(i);
        sendLog(`Processing listing ${i + 1} of ${cards.length}…`, 'info');

        let place = null;
        if (detailMode) {
          const currentCards = getResultCards();
          const currentCard = currentCards[i];
          if (!currentCard) {
            sendLog(`Listing ${i + 1} is no longer visible after Maps refreshed the list.`, 'warn');
            continue;
          }

          place = await processCard(currentCard);
          await goBackToList();
          await sleep(600);
          await waitFor(() => getResultCards().length > 0, 4000, 300);
        } else {
          place = extractBasicFromCard(cards[i]);
        }

        if (place && place.name) {
          const result = await savePlace(place);
          if (result.added) {
            totalExtracted++;
            madeProgress = true;
            sendProgress(totalExtracted, maxLimit, { newItem: true, duplicate: false });
            chrome.runtime.sendMessage({ action: 'PLACE_FOUND', place: { name: place.name } }).catch(() => {});
          } else {
            sendProgress(totalExtracted, maxLimit, { newItem: false, duplicate: true });
          }
        }

        await sleep(200);
      }

      if (totalExtracted >= maxLimit) { sendLog(`Limit of ${maxLimit} reached.`, 'info'); break; }
      if (isEndOfList(container))     { sendLog('End of list reached.', 'info'); break; }

      const prevScroll = container.scrollTop;
      container.scrollTop += CONFIG.scrollAmount;
      await sleep(CONFIG.scrollDelay);

      const newCards = getResultCards();
      if (newCards.length <= cards.length && container.scrollTop === prevScroll) {
        noNewCount++;
        sendLog(`No new cards (${noNewCount}/${MAX_NO_NEW})`, 'warn');
        if (noNewCount >= MAX_NO_NEW) { sendLog('No more new cards. Done.', 'warn'); break; }
        container.scrollTop += CONFIG.scrollAmount * 2;
        await sleep(CONFIG.scrollDelay * 1.5);
      } else {
        noNewCount = 0;
      }

      if (!madeProgress && newCards.length === cards.length) noNewCount++;
    }

    isRunning = false;
    sendDone(totalExtracted);
    sendLog(`✅ Complete — ${totalExtracted} places with prices, check-in/out & reviews.`, 'success');
    chrome.storage.local.remove('sessionState');
  }

  /* ────────────────────────────────────────────────
     Message listener
  ──────────────────────────────────────────────── */
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

    if (msg.action === 'START_SCRAPE') {
      if (isRunning) { sendResponse({ error: 'Already running.' }); return true; }

      if (!document.querySelector('[role="feed"], div.m6QErb')) {
        sendResponse({ error: 'No search results visible. Search for something in Google Maps first.' });
        return true;
      }

      isRunning     = true;
      stopRequested = false;
      extractedKeys = new Set();
      sendResponse({ ok: true });

      chrome.storage.local.set({
        sessionState: { isRunning: true, tabId: null, sessionCount: 0, startedAt: new Date().toISOString() }
      });

      runScrape({
        maxLimit:   msg.maxLimit   || CONFIG.maxLimit,
        detailMode: msg.detailMode !== undefined ? msg.detailMode : CONFIG.detailMode,
        maxReviews: msg.maxReviews || CONFIG.maxReviews
      });

      return true;
    }

    if (msg.action === 'STOP_SCRAPE') {
      stopRequested = true;
      isRunning     = false;
      sendLog('Stop requested.', 'warn');
      sendResponse({ ok: true });
      chrome.storage.local.remove('sessionState');
      return true;
    }

    if (msg.action === 'PING') {
      sendResponse({ ok: true, loaded: true });
      return true;
    }
  });

  sendLog('Content script v2 ready — prices, check-in/out & reviews enabled.', 'success');
}
