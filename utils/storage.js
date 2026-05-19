// ────────────────────────────────────────────────
//  utils/storage.js
//  Chrome local storage helpers for persisting
//  extracted places across popup open/close cycles.
// ────────────────────────────────────────────────

const STORAGE_KEY_PLACES  = 'places';
const STORAGE_KEY_DUPES   = 'dupes';
const STORAGE_KEY_SESSION = 'sessionState';

/* ────────────────────────────────────────────────
   loadPlaces – load all stored places
──────────────────────────────────────────────── */
async function loadPlaces() {
  const result = await chrome.storage.local.get(STORAGE_KEY_PLACES);
  return result[STORAGE_KEY_PLACES] || [];
}

/* ────────────────────────────────────────────────
   savePlaces – persist places array
──────────────────────────────────────────────── */
async function savePlaces(places) {
  await chrome.storage.local.set({ [STORAGE_KEY_PLACES]: places });
}

/* ────────────────────────────────────────────────
   addPlace – add a single place with deduplication.
   Returns { added: bool, duplicate: bool }
──────────────────────────────────────────────── */
async function addPlace(newPlace) {
  const places = await loadPlaces();

  // Build unique key from maps_url + name
  const key = `${newPlace.maps_url}::${newPlace.name}`.toLowerCase().trim();

  const isDuplicate = places.some(p => {
    const existingKey = `${p.maps_url}::${p.name}`.toLowerCase().trim();
    return existingKey === key;
  });

  if (isDuplicate) {
    // Increment dupe counter
    const stored = await chrome.storage.local.get(STORAGE_KEY_DUPES);
    const dupes  = (stored[STORAGE_KEY_DUPES] || 0) + 1;
    await chrome.storage.local.set({ [STORAGE_KEY_DUPES]: dupes });
    return { added: false, duplicate: true, total: places.length };
  }

  places.push({ ...newPlace, extractedAt: new Date().toISOString() });
  await savePlaces(places);
  return { added: true, duplicate: false, total: places.length };
}

/* ────────────────────────────────────────────────
   clearAll – remove all stored data
──────────────────────────────────────────────── */
async function clearAll() {
  await chrome.storage.local.remove([
    STORAGE_KEY_PLACES,
    STORAGE_KEY_DUPES,
    STORAGE_KEY_SESSION
  ]);
}

/* ────────────────────────────────────────────────
   saveSessionState – persist scraping progress
──────────────────────────────────────────────── */
async function saveSessionState(state) {
  await chrome.storage.local.set({ [STORAGE_KEY_SESSION]: state });
}

/* ────────────────────────────────────────────────
   loadSessionState
──────────────────────────────────────────────── */
async function loadSessionState() {
  const result = await chrome.storage.local.get(STORAGE_KEY_SESSION);
  return result[STORAGE_KEY_SESSION] || null;
}

/* ────────────────────────────────────────────────
   clearSessionState
──────────────────────────────────────────────── */
async function clearSessionState() {
  await chrome.storage.local.remove(STORAGE_KEY_SESSION);
}

// Export
window.__STORAGE__ = {
  loadPlaces,
  savePlaces,
  addPlace,
  clearAll,
  saveSessionState,
  loadSessionState,
  clearSessionState
};
