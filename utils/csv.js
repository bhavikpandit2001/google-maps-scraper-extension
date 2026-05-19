// ────────────────────────────────────────────────
//  utils/csv.js
//  CSV generation utilities.
//  Imported by background.js.
// ────────────────────────────────────────────────

const CSV_COLUMNS = [
  { key: 'name',     label: 'Name'     },
  { key: 'category', label: 'Category' },
  { key: 'address',  label: 'Address'  },
  { key: 'phone',    label: 'Phone'    },
  { key: 'website',  label: 'Website'  },
  { key: 'rating',   label: 'Rating'   },
  { key: 'reviews',  label: 'Reviews'  },
  { key: 'lat',      label: 'Latitude' },
  { key: 'lng',      label: 'Longitude'},
  { key: 'hours',    label: 'Hours'    },
  { key: 'status',   label: 'Status'   },
  { key: 'maps_url', label: 'Maps URL' },
  { key: 'extractedAt', label: 'Extracted At' }
];

/**
 * Escape a cell value for CSV.
 */
function escapeCell(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  return (s.includes(',') || s.includes('"') || s.includes('\n'))
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

/**
 * Convert place array to CSV string.
 */
function toCSV(places) {
  const header = CSV_COLUMNS.map(c => c.label).join(',');
  const rows   = places.map(p =>
    CSV_COLUMNS.map(c => escapeCell(p[c.key])).join(',')
  );
  // UTF-8 BOM for Excel
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

// Export for background.js (module scope)
export { toCSV, CSV_COLUMNS, escapeCell };
