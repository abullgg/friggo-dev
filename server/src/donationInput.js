const textFields = [
  'title', 'description', 'category', 'unit', 'storageCondition', 'city', 'area', 'pickupAddress',
];
const dateFields = ['preparedAt', 'expiresAt', 'pickupStart', 'pickupEnd'];

function validTime(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value) ||
      !Number.isFinite(Date.parse(value))) return false;
  // Date.parse can silently roll February 30 into March.
  const day = value.slice(0, 10);
  return new Date(day).toISOString().startsWith(day);
}

export function listingFields(body) {
  if (body?.declarationAccepted !== true) return null;
  const fields = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'declarationAccepted') continue;
    if (textFields.includes(key)) {
      if (typeof value !== 'string' || !value.trim()) return null;
    } else if (dateFields.includes(key)) {
      if (!validTime(value)) return null;
    } else if (key === 'quantity') {
      if (!Number.isFinite(value) || value <= 0) return null;
    } else {
      return null;
    }
    fields[key] = value;
  }
  if (!Object.keys(fields).length) return null;
  return { ...fields, declarationVersion: 'v1', declarationAcceptedAt: new Date() };
}

export function listOptions(query, discovery) {
  const { page = '1', limit = '20', ...filters } = query;
  const positive = value => typeof value === 'string' && /^[1-9]\d{0,5}$/.test(value);
  if (!positive(page) || !positive(limit) || Number(limit) > 100) return null;
  for (const [key, value] of Object.entries(filters)) {
    if (!discovery || !['city', 'area', 'category'].includes(key) ||
        typeof value !== 'string' || !value.trim() || value.length > 100) return null;
    filters[key] = value.trim();
  }
  return { page: Number(page), limit: Number(limit), filters };
}
