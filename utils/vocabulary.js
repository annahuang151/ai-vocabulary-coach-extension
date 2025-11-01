export function normalizeWord(word) {
  return String(word || '').trim();
}

export function detectNonEnglishChars(word) {
  const s = String(word);
  const hasCJK = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/.test(s);
  const hasJP  = /[\u3040-\u30FF]/.test(s);
  const hasKR  = /[\uAC00-\uD7AF]/.test(s);
  return hasCJK || hasJP || hasKR;
}

export function validateWord(
  word,
  {
    allowHyphen = true,
    allowApostrophe = true,
    allowSpace = false,
    maxLen = 64,
    enforceSingleToken = true
  } = {}
) {
  const normalized = normalizeWord(word);

  if (!normalized) {
    return { valid: false, reason: 'empty' };
  }

  if (normalized.length > maxLen) {
    return { valid: false, reason: 'too-long' };
  }

  const hasSpace = /\s/.test(normalized);
  if (enforceSingleToken && hasSpace) {
    return { valid: false, reason: 'too-many-words' };
  }
  if (!allowSpace && hasSpace) {
    return { valid: false, reason: 'too-many-words' };
  }

  if (detectNonEnglishChars(normalized)) {
    return { valid: false, reason: 'non-english' };
  }

  let core = "A-Za-z";
  let join = "";
  if (allowHyphen) join += "\\-";
  if (allowApostrophe) join += "'";
  const pattern = new RegExp(`^[${core}]+(?:[${join}][${core}]+)*$`);

  if (!pattern.test(normalized)) {
    return { valid: false, reason: 'invalid-chars' };
  }

  return { valid: true, normalized };
}

export function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}