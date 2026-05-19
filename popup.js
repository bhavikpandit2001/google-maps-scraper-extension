// ────────────────────────────────────────────────
//  popup.js – Popup UI Controller
//  Manages UI state, messaging with content script,
//  and triggers CSV export via background.
// ────────────────────────────────────────────────

/* ── DOM refs ── */
const elStatusBadge  = document.getElementById('statusBadge');
const elAlertBox     = document.getElementById('alertBox');
const elStatTotal    = document.getElementById('statTotal');
const elStatNew      = document.getElementById('statNew');
const elStatDupes    = document.getElementById('statDupes');
const elProgressBar  = document.getElementById('progressBar');
const elProgressLabel= document.getElementById('progressLabel');
const elProgressPct  = document.getElementById('progressPct');
const elMaxLimit     = document.getElementById('maxLimit');
const elDetailMode   = document.getElementById('detailMode');
const elBtnStart     = document.getElementById('btnStart');
const elBtnStop      = document.getElementById('btnStop');
const elBtnExport    = document.getElementById('btnExport');
const elBtnClear     = document.getElementById('btnClear');
const elBtnCopyJson  = document.getElementById('btnCopyJson');
const elBtnClearLog  = document.getElementById('btnClearLog');
const elLogConsole   = document.getElementById('logConsole');

/* ── State ── */
let isRunning     = false;
let sessionCount  = 0;
let dupeCount     = 0;
let activeTabId   = null;

// ────────────────────────────────────────────────
//  Logging
// ────────────────────────────────────────────────
function log(msg, level = 'info') {
  const entry = document.createElement('div');
  entry.className = `log-entry log-${level}`;
  const now = new Date();
  const ts  = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
  entry.setAttribute('data-time', ts);
  entry.textContent = msg;
  elLogConsole.appendChild(entry);
  elLogConsole.scrollTop = elLogConsole.scrollHeight;
}

// ────────────────────────────────────────────────
//  Alert box
// ────────────────────────────────────────────────
function showAlert(msg, type = 'warn') {
  elAlertBox.textContent = msg;
  elAlertBox.className   = `alert alert-${type}`;
}

function hideAlert() {
  elAlertBox.className = 'alert hidden';
}

// ────────────────────────────────────────────────
//  Status badge
// ────────────────────────────────────────────────
function setStatus(state, label) {
  elStatusBadge.className = `status-badge ${state}`;
  elStatusBadge.textContent = label;
}

// ────────────────────────────────────────────────
//  Stats update
// ────────────────────────────────────────────────
async function refreshStats() {
  const result = await chrome.storage.local.get(['places', 'dupes']);
  const places = result.places || [];
  const dupes  = result.dupes  || 0;

  elStatTotal.textContent = places.length;
  elStatDupes.textContent = dupes;
  elStatNew.textContent   = sessionCount;

  // Enable export button if data exists
  elBtnExport.disabled = places.length === 0;
}

// ────────────────────────────────────────────────
//  Progress update
// ────────────────────────────────────────────────
function updateProgress(current, max, label) {
  const pct = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0;
  elProgressBar.style.width  = `${pct}%`;
  elProgressPct.textContent  = `${pct}%`;
  elProgressLabel.textContent = label || `Extracted ${current} of ${max}`;
}

// ────────────────────────────────────────────────
//  Get active Google Maps tab
// ────────────────────────────────────────────────
async function getGoogleMapsTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab  = tabs[0];

  if (!tab || !tab.url) return null;
  if (tab.url.includes('google.com/maps') || tab.url.includes('maps.google.com')) {
    return tab;
  }
  return null;
}

// ────────────────────────────────────────────────
//  Send message to content script
// ────────────────────────────────────────────────
async function sendToContent(tabId, action, payload = {}) {
  try {
    return await chrome.tabs.sendMessage(tabId, { action, ...payload });
  } catch (err) {
    // Content script may not be injected yet; try injecting first
    log(`Content script not ready: ${err.message}`, 'warn');
    return null;
  }
}

// ────────────────────────────────────────────────
//  Start scraping
// ────────────────────────────────────────────────
async function startScrape() {
  hideAlert();

  const tab = await getGoogleMapsTab();
  if (!tab) {
    showAlert('⚠️ Please navigate to Google Maps and perform a search first.', 'warn');
    log('Not on Google Maps – open maps.google.com and search.', 'warn');
    return;
  }

  activeTabId  = tab.id;
  sessionCount = 0;
  dupeCount    = 0;
  isRunning    = true;

  const maxLimit   = parseInt(elMaxLimit.value, 10);
  const detailMode = elDetailMode.checked;

  // UI → running state
  elBtnStart.disabled = true;
  elBtnStop.disabled  = false;
  setStatus('running', 'Running');
  updateProgress(0, maxLimit, 'Starting…');
  log(`Starting scrape — max: ${maxLimit}, detail mode: ${detailMode}`, 'info');

  // Send start command to content script
  const resp = await sendToContent(activeTabId, 'START_SCRAPE', { maxLimit, detailMode });

  if (resp && resp.error) {
    log(`Error: ${resp.error}`, 'error');
    showAlert(resp.error, 'error');
    stopScrape();
  } else if (!resp) {
    showAlert('⚠️ Could not connect to Google Maps page. Try refreshing the page.', 'error');
    log('No response from content script. Refresh the Google Maps tab.', 'error');
    stopScrape();
  }
}

// ────────────────────────────────────────────────
//  Stop scraping
// ────────────────────────────────────────────────
async function stopScrape(reason = 'User stopped') {
  isRunning = false;

  if (activeTabId) {
    await sendToContent(activeTabId, 'STOP_SCRAPE');
  }

  elBtnStart.disabled = false;
  elBtnStop.disabled  = true;
  setStatus('stopped', 'Stopped');
  elProgressLabel.textContent = reason;
  log(reason, 'warn');
  await refreshStats();
}

// ────────────────────────────────────────────────
//  Export to CSV via background
// ────────────────────────────────────────────────
async function exportCSV() {
  const result = await chrome.storage.local.get('places');
  const places = result.places || [];

  if (places.length === 0) {
    showAlert('No data to export. Run a scrape first.', 'warn');
    return;
  }

  log(`Generating CSV for ${places.length} places…`, 'info');

  // Ask background to handle download
  chrome.runtime.sendMessage({ action: 'EXPORT_CSV', places }, (resp) => {
    if (resp && resp.ok) {
      log(`CSV exported: ${resp.filename}`, 'success');
      showAlert(`✅ Exported ${places.length} places to CSV.`, 'ok');
    } else {
      log('Export failed', 'error');
    }
  });
}

// ────────────────────────────────────────────────
//  Clear stored data
// ────────────────────────────────────────────────
async function clearData() {
  if (!confirm('Clear all extracted places from storage?')) return;
  await chrome.storage.local.remove(['places', 'dupes', 'sessionState']);
  sessionCount = 0;
  dupeCount    = 0;
  await refreshStats();
  updateProgress(0, 100, 'Storage cleared');
  log('Storage cleared.', 'warn');
  hideAlert();
}

// ────────────────────────────────────────────────
//  Copy JSON to clipboard
// ────────────────────────────────────────────────
async function copyJSON() {
  const result = await chrome.storage.local.get('places');
  const places = result.places || [];

  if (places.length === 0) {
    showAlert('No data to copy.', 'warn');
    return;
  }

  await navigator.clipboard.writeText(JSON.stringify(places, null, 2));
  log(`Copied ${places.length} places as JSON.`, 'success');
  showAlert(`✅ Copied ${places.length} records to clipboard.`, 'ok');
}

// ────────────────────────────────────────────────
//  Message listener – from content script
// ────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg) => {

  switch (msg.action) {

    case 'PROGRESS_UPDATE': {
      const { current, max, newItem, duplicate, label } = msg;
      if (newItem)    sessionCount++;
      if (duplicate)  dupeCount++;
      elStatNew.textContent   = sessionCount;
      elStatDupes.textContent = dupeCount;
      updateProgress(current, max, label);
      refreshStats();
      break;
    }

    case 'PLACE_FOUND': {
      const { name } = msg.place || {};
      log(`Found: ${name || 'Unknown'}`, 'success');
      break;
    }

    case 'LOG': {
      log(msg.text, msg.level || 'info');
      break;
    }

    case 'SCRAPE_DONE': {
      isRunning = false;
      elBtnStart.disabled = false;
      elBtnStop.disabled  = true;
      setStatus('done', 'Done');
      elProgressBar.style.width = '100%';
      elProgressPct.textContent = '100%';
      elProgressLabel.textContent = `Completed — ${msg.total} places`;
      log(`✅ Scrape complete! ${msg.total} places extracted.`, 'success');
      showAlert(`✅ Done! Extracted ${msg.total} places.`, 'ok');
      refreshStats();
      break;
    }

    case 'SCRAPE_ERROR': {
      isRunning = false;
      elBtnStart.disabled = false;
      elBtnStop.disabled  = true;
      setStatus('error', 'Error');
      log(`Error: ${msg.error}`, 'error');
      showAlert(`❌ ${msg.error}`, 'error');
      break;
    }
  }
});

// ────────────────────────────────────────────────
//  Event listeners
// ────────────────────────────────────────────────
elBtnStart.addEventListener('click', startScrape);
elBtnStop.addEventListener('click',  () => stopScrape('Stopped by user.'));
elBtnExport.addEventListener('click', exportCSV);
elBtnClear.addEventListener('click',  clearData);
elBtnCopyJson.addEventListener('click', copyJSON);
elBtnClearLog.addEventListener('click', () => {
  elLogConsole.innerHTML = '';
  log('Log cleared.', 'info');
});

// ────────────────────────────────────────────────
//  Initialise popup state
// ────────────────────────────────────────────────
(async () => {
  await refreshStats();

  // Restore session state if scraping was running
  const stored = await chrome.storage.local.get('sessionState');
  const state  = stored.sessionState;

  if (state && state.isRunning) {
    setStatus('running', 'Running');
    elBtnStart.disabled = true;
    elBtnStop.disabled  = false;
    isRunning    = true;
    activeTabId  = state.tabId;
    sessionCount = state.sessionCount || 0;
    log('Resumed in-progress session.', 'warn');
  }

  // Check if we're on Google Maps
  const tab = await getGoogleMapsTab();
  if (!tab) {
    showAlert('Open Google Maps and search for places to begin.', 'warn');
  } else {
    log('Google Maps detected. Ready to scrape!', 'success');
  }
})();
