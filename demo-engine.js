(function (root, factory) {
  const engine = factory();
  if (typeof module === "object" && module.exports) module.exports = engine;
  else root.PIIDemo = engine;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function luhn(digits) {
    let sum = 0;
    for (let i = digits.length - 1, double = false; i >= 0; i -= 1, double = !double) {
      let digit = Number(digits[i]);
      if (double) digit = digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
      sum += digit;
    }
    return sum % 10 === 0;
  }

  function validIban(value) {
    const rearranged = value.slice(4) + value.slice(0, 4);
    let remainder = 0;
    for (const char of rearranged) {
      const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
      for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    }
    return remainder === 1;
  }

  function resolveOverlaps(spans) {
    const accepted = [];
    const sorted = [...spans].sort((a, b) => a.start - b.start || (a.priority ?? 0) - (b.priority ?? 0) || b.end - a.end);
    for (const span of sorted) {
      if (!accepted.length || span.start >= accepted[accepted.length - 1].end) accepted.push(span);
    }
    return accepted;
  }

  function detect(text) {
    const found = [];
    const patterns = [
      { label: "EMAIL", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
      { label: "IP_ADDRESS", re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
      { label: "SSN", re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g },
      { label: "CREDIT_CARD", re: /\b(?:\d[ -]*?){13,19}\b/g, valid: value => luhn(value.replace(/\D/g, "")) },
      { label: "PHONE", re: /(?<!\w)(?:\+\d{1,3}[ .-]?)?(?:\(?\d{2,4}\)?[ .-]?){2,4}\d{2,4}(?!\w)/g, valid: value => {
        const length = value.replace(/\D/g, "").length;
        return length >= 9 && length <= 15;
      } }
    ];
    const ibanLengths = { DE: 22, GB: 22, FR: 27, ES: 24, NL: 18, IT: 27 };
    for (const match of text.matchAll(/\b(?:DE|GB|FR|ES|NL|IT)\d{2}/gi)) {
      const length = ibanLengths[match[0].slice(0, 2).toUpperCase()];
      let end = match.index;
      let value = "";
      while (end < text.length && value.length < length && /[A-Z0-9 ]/i.test(text[end])) {
        if (text[end] !== " ") value += text[end].toUpperCase();
        end += 1;
      }
      if (value.length === length && !/[A-Z0-9]/i.test(text[end] || "") && validIban(value)) {
        found.push({ label: "IBAN", tier: 1, start: match.index, end, priority: -1 });
      }
    }
    patterns.forEach((pattern, priority) => {
      for (const match of text.matchAll(pattern.re)) {
        if (pattern.valid && !pattern.valid(match[0])) continue;
        found.push({ label: pattern.label, tier: 1, start: match.index, end: match.index + match[0].length, priority });
      }
    });
    return resolveOverlaps(found);
  }

  function redact(text, spans, disabled = new Set()) {
    let cursor = 0;
    let result = "";
    for (const span of resolveOverlaps(spans.filter(item => !disabled.has(item.label)))) {
      if (span.start < 0 || span.end > text.length) continue;
      result += text.slice(cursor, span.start) + `[${span.label}]`;
      cursor = span.end;
    }
    return result + text.slice(cursor);
  }

  return { detect, redact, resolveOverlaps };
});
