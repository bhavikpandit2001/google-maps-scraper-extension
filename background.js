// ────────────────────────────────────────────────
//  background.js – Service Worker
//  Handles: CSV generation, downloads API,
//  message routing between popup and content.
// ────────────────────────────────────────────────

/* ────────────────────────────────────────────────
   CSV generation helpers
──────────────────────────────────────────────── */

/**
 * Escape a value for safe CSV inclusion.
 * Wraps in quotes if it contains commas, quotes, or newlines.
 */
function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Convert an array of place objects to a CSV string.
 */
function placesToCSV(places) {
  const HEADERS = [
    'name', 'category', 'address', 'phone', 'website',
    'rating', 'reviews', 'lat', 'lng',
    'hours', 'status', 'maps_url'
  ];

  const rows = [
    // Header row
    HEADERS.join(','),
    // Data rows
    ...places.map(p =>
      HEADERS.map(h => csvEscape(p[h])).join(',')
    )
  ];

  // UTF-8 BOM for Excel compatibility
  return '\uFEFF' + rows.join('\r\n');
}

/**
 * Generate a timestamp-based filename.
 */
function generateFilename() {
  const now = new Date();
  const ts  = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '_',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');

  return `places_export_${ts}.csv`;
}

/* ────────────────────────────────────────────────
   Download via Chrome Downloads API
──────────────────────────────────────────────── */
async function downloadCSV(places) {
  const csvContent = placesToCSV(places);
  const filename   = generateFilename();

  // Encode as data URI (Blob URLs don't survive the service worker context)
  const encoded = encodeURIComponent(csvContent);
  const dataURI = `data:text/csv;charset=utf-8,${encoded}`;

  const downloadId = await chrome.downloads.download({
    url:      dataURI,
    filename: filename,
    saveAs:   false
  });

  return { downloadId, filename };
}

/* ────────────────────────────────────────────────
   Message listener
──────────────────────────────────────────────── */
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // Handle CSV export request from popup
  if (msg.action === 'EXPORT_CSV') {
    const places = msg.places || [];

    downloadCSV(places)
      .then(({ filename }) => {
        sendResponse({ ok: true, filename });
      })
      .catch(err => {
        console.error('[Background] Download error:', err);
        sendResponse({ ok: false, error: err.message });
      });

    // Return true to keep the message channel open for async response
    return true;
  }

  // Relay LOG messages from content script to popup
  if (msg.action === 'LOG' || msg.action === 'PROGRESS_UPDATE' ||
      msg.action === 'PLACE_FOUND' || msg.action === 'SCRAPE_DONE' ||
      msg.action === 'SCRAPE_ERROR') {
    // Forward to all extension views (popup)
    chrome.runtime.sendMessage(msg).catch(() => {
      // Popup may be closed – that's fine
    });
    return false;
  }
});

/* ────────────────────────────────────────────────
   Service worker install/activate lifecycle
──────────────────────────────────────────────── */
self.addEventListener('install',  () => self.skipWaiting());
self.addEventListener('activate', () => self.clients.claim());

console.log('[Background] Service worker started.');
