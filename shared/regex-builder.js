(function(global) {
  const GAP_PATTERN = "[\\s\\S]*?";

  function normalizeTerms(terms) {
    return terms
      .map((term) => term.trim())
      .filter((term) => term.length > 0);
  }

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildOrderedRegex(terms, options = {}) {
    const normalizedTerms = normalizeTerms(terms);

    if (!normalizedTerms.length) {
      return null;
    }

    const source = normalizedTerms
      .map((term) => escapeRegExp(term))
      .join(GAP_PATTERN);

    const flags = options.caseSensitive ? "g" : "gi";

    return {
      terms: normalizedTerms,
      source,
      flags,
      display: "/" + source + "/" + flags
    };
  }

  const orderedRegexBuilder = {
    buildOrderedRegex,
    escapeRegExp,
    normalizeTerms
  };

  global.OrderedRegexBuilder = orderedRegexBuilder;
})(globalThis);
