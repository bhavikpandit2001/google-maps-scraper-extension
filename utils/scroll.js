// ────────────────────────────────────────────────
//  utils/scroll.js
//  Auto-scroll the Google Maps result list panel,
//  detect end-of-list, and wait for lazy loading.
// ────────────────────────────────────────────────

/* ────────────────────────────────────────────────
   sleep – promise-based delay helper
──────────────────────────────────────────────── */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* ────────────────────────────────────────────────
   waitForNewCards
   Polls for new result cards to appear after scrolling.
   Returns true if new cards appeared within timeout.
──────────────────────────────────────────────── */
async function waitForNewCards(getCountFn, prevCount, timeoutMs = 4000, intervalMs = 300) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await sleep(intervalMs);
    const current = getCountFn();
    if (current > prevCount) return true;
  }
  return false; // No new cards within timeout
}

/* ────────────────────────────────────────────────
   isEndOfList
   Detects if the "end of list" marker is visible.
──────────────────────────────────────────────── */
function isEndOfList(container) {
  // Google Maps shows one of these messages at the end
  const endMarkers = [
    "You've reached the end of the list",
    "No more results",
    "Showing results for"
  ];

  // Check for end-of-list sentinel elements
  const sentinels = container.querySelectorAll('span.HlvSq, div.PbZDve p, div.m6QErb p');
  for (const el of sentinels) {
    const text = el.textContent || '';
    if (endMarkers.some(m => text.includes(m))) return true;
  }

  // Alternative: check if scroll position is at the bottom
  const scrollBottom = container.scrollTop + container.clientHeight;
  const atBottom     = scrollBottom >= container.scrollHeight - 10;

  return atBottom && container.scrollHeight > 0;
}

/* ────────────────────────────────────────────────
   scrollStep
   Scrolls the container by a given amount and
   waits for lazy-loaded content.
──────────────────────────────────────────────── */
async function scrollStep(container, amount = 400, delay = 800) {
  const before = container.scrollTop;
  container.scrollTop += amount;
  await sleep(delay);
  const after = container.scrollTop;

  // Return true if we actually moved (not stuck at bottom)
  return after > before;
}

/* ────────────────────────────────────────────────
   autoScrollUntilEnd
   Main scroll loop. Scrolls until:
     - end of list detected
     - no new cards appear after multiple attempts
     - stop signal is set
     - card count reaches max limit

   Params:
     container   – the scrollable DOM element
     getCount    – fn() → current card count
     maxCards    – hard cap on cards to collect
     getStopFlag – fn() → boolean (true = stop)
     onProgress  – fn(count) called on each scroll
     config      – { scrollDelay, scrollAmount, maxRetries }
──────────────────────────────────────────────── */
async function autoScrollUntilEnd(
  container,
  getCount,
  maxCards    = 500,
  getStopFlag = () => false,
  onProgress  = () => {},
  config      = {}
) {
  const {
    scrollDelay  = 800,
    scrollAmount = 400,
    maxRetries   = 5
  } = config;

  let retries    = 0;
  let lastCount  = 0;

  while (!getStopFlag()) {
    // Check card limit
    const current = getCount();
    if (current >= maxCards) {
      return { reason: 'limit', count: current };
    }

    // Check end of list
    if (isEndOfList(container)) {
      return { reason: 'end', count: current };
    }

    // Scroll
    const moved = await scrollStep(container, scrollAmount, scrollDelay);

    // Wait for lazy loading
    const prevCount = current;
    const newCards  = await waitForNewCards(getCount, prevCount, 4000, 300);

    if (!newCards && !moved) {
      retries++;
      if (retries >= maxRetries) {
        // Try a more aggressive scroll to unstick
        container.scrollTop += scrollAmount * 3;
        await sleep(1500);

        const afterExtra = getCount();
        if (afterExtra <= prevCount) {
          return { reason: 'no-new-cards', count: afterExtra };
        }
        retries = 0;
      }
    } else {
      retries = 0;
    }

    onProgress(getCount());
    lastCount = getCount();
  }

  return { reason: 'stopped', count: lastCount };
}

// Export
window.__SCROLL__ = {
  autoScrollUntilEnd,
  waitForNewCards,
  isEndOfList,
  scrollStep,
  sleep
};
