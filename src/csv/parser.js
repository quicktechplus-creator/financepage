export const DELIMITERS = [
  { value: ',', label: 'Comma' },
  { value: ';', label: 'Semicolon' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: 'Pipe' },
];

export function delimiterLabel(delimiter) {
  return DELIMITERS.find((entry) => entry.value === delimiter)?.label || 'Comma';
}

function countOutsideQuotes(line, delimiter) {
  let count = 0;
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      count += 1;
    }
  }
  return count;
}

/**
 * Score delimiters using consistency of column counts across the first lines.
 * Quoted commas are ignored, which matters for descriptions like "ACME, INC".
 */
export function detectDelimiter(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const lines = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < source.length && lines.length < 20; index += 1) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        current += '""';
        index += 1;
        continue;
      }
      quoted = !quoted;
    }
    if ((char === '\n' || char === '\r') && !quoted) {
      if (current.trim()) lines.push(current);
      current = '';
      if (char === '\r' && source[index + 1] === '\n') index += 1;
    } else {
      current += char;
    }
  }
  if (current.trim() && lines.length < 20) lines.push(current);
  if (!lines.length) return { delimiter: ',', confidence: 0, columns: 1 };

  let best = { delimiter: ',', confidence: 0, columns: 1 };
  for (const candidate of DELIMITERS) {
    const counts = lines.map((line) => countOutsideQuotes(line, candidate.value));
    const positive = counts.filter((count) => count > 0);
    if (!positive.length) continue;
    const frequencies = new Map();
    for (const count of counts) frequencies.set(count, (frequencies.get(count) || 0) + 1);
    let mode = 0;
    let modeCount = 0;
    for (const [count, frequency] of frequencies) {
      if (frequency > modeCount || (frequency === modeCount && count > mode)) {
        mode = count;
        modeCount = frequency;
      }
    }
    if (mode === 0) continue;
    const consistency = modeCount / counts.length;
    const confidence = consistency * 0.75 + Math.min(mode, 10) / 10 * 0.25;
    if (confidence > best.confidence) {
      best = { delimiter: candidate.value, confidence, columns: mode + 1 };
    }
  }
  return best;
}

/**
 * RFC 4180-ish CSV parser with quoted fields, escaped quotes, CRLF/LF, BOM,
 * and multi-line quoted values. Returns an array of raw string rows.
 */
export function parseCsv(text, options = {}) {
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  const delimiter = options.delimiter || detectDelimiter(source).delimiter;
  const maxRows = options.maxRows || 20000;
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let warnings = [];
  let truncated = false;
  let index = 0;

  const pushRow = () => {
    if (row.some((value) => value.trim() !== '')) {
      rows.push(row);
    }
    row = [];
    field = '';
  };

  while (index < source.length) {
    if (rows.length >= maxRows) {
      truncated = true;
      warnings.push(`Only the first ${maxRows.toLocaleString('en-US')} rows were read.`);
      break;
    }
    const char = source[index];

    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        quoted = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }

    if (char === '"' && field.trim() === '') {
      field = '';
      quoted = true;
      index += 1;
      continue;
    }

    if (char === delimiter) {
      row.push(field);
      field = '';
      index += 1;
      continue;
    }

    if (char === '\r' || char === '\n') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(field);
      pushRow();
      index += 1;
      continue;
    }

    field += char;
    index += 1;
  }

  if (quoted) warnings.push('The file ended inside a quoted field. Check the last row.');
  if (field !== '' || row.length) {
    row.push(field);
    pushRow();
  }

  return { rows, delimiter, warnings, truncated };
}
