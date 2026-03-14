(function() {
  const HIGHLIGHT_ATTRIBUTE = "data-ordered-multi-text-search-highlight";
  const HIGHLIGHT_MATCH_INDEX_ATTRIBUTE = "data-ordered-multi-text-search-match-index";
  const MAX_HIGHLIGHTS = 250;
  const DEFAULT_HIGHLIGHT_COLOR = "#ffe082";
  const FIND_OVERRIDE_KEY = "orderedMultiTextSearch.overrideFindShortcut";
  const regexBuilder = globalThis.OrderedRegexBuilder;
  const searchState = {
    matchCount: 0,
    activeMatchIndex: -1,
    overrideFindShortcut: false
  };

  function normalizeHexColor(value) {
    if (typeof value !== "string") {
      return DEFAULT_HIGHLIGHT_COLOR;
    }

    const trimmedValue = value.trim();

    if (/^#[0-9a-f]{6}$/i.test(trimmedValue)) {
      return trimmedValue.toLowerCase();
    }

    if (/^#[0-9a-f]{3}$/i.test(trimmedValue)) {
      const shortHex = trimmedValue.slice(1).toLowerCase();
      return "#" + shortHex.split("").map((character) => character + character).join("");
    }

    return DEFAULT_HIGHLIGHT_COLOR;
  }

  function getRgbComponents(hexColor) {
    const normalizedColor = normalizeHexColor(hexColor);

    return {
      red: parseInt(normalizedColor.slice(1, 3), 16),
      green: parseInt(normalizedColor.slice(3, 5), 16),
      blue: parseInt(normalizedColor.slice(5, 7), 16)
    };
  }

  function getHighlightTextColor(hexColor) {
    const { red, green, blue } = getRgbComponents(hexColor);
    const perceivedBrightness = (red * 299 + green * 587 + blue * 114) / 1000;

    return perceivedBrightness > 150 ? "#111827" : "#f8fafc";
  }

  function applyHighlightTheme(highlightColor) {
    const normalizedColor = normalizeHexColor(highlightColor);
    const { red, green, blue } = getRgbComponents(normalizedColor);
    const root = document.documentElement;

    root.style.setProperty(
      "--ordered-multi-text-search-highlight-bg",
      normalizedColor
    );
    root.style.setProperty(
      "--ordered-multi-text-search-highlight-shadow",
      "0 0 0 1px rgba(" + red + ", " + green + ", " + blue + ", 0.96)"
    );
    root.style.setProperty(
      "--ordered-multi-text-search-highlight-text",
      getHighlightTextColor(normalizedColor)
    );
    root.style.setProperty(
      "--ordered-multi-text-search-highlight-active-bg",
      "rgba(" + red + ", " + green + ", " + blue + ", 0.84)"
    );
    root.style.setProperty(
      "--ordered-multi-text-search-highlight-active-shadow",
      "0 0 0 2px rgba(" + red + ", " + green + ", " + blue + ", 0.98), " +
      "0 0 0 5px rgba(" + red + ", " + green + ", " + blue + ", 0.28), " +
      "0 10px 22px rgba(15, 23, 42, 0.18)"
    );
  }

  function resetSearchState() {
    searchState.matchCount = 0;
    searchState.activeMatchIndex = -1;
  }

  function isEditableElement(element) {
    if (!element || !(element instanceof Element)) {
      return false;
    }

    if (element.closest("input, textarea, select")) {
      return true;
    }

    return Boolean(element.closest("[contenteditable]:not([contenteditable=\"false\"])"));
  }

  async function loadShortcutOverrideSetting() {
    try {
      const storedSettings = await browser.storage.local.get(FIND_OVERRIDE_KEY);
      searchState.overrideFindShortcut = Boolean(storedSettings[FIND_OVERRIDE_KEY]);
    } catch (error) {
      searchState.overrideFindShortcut = false;
    }
  }

  function handleStorageChange(changes, areaName) {
    if (areaName !== "local" || !changes[FIND_OVERRIDE_KEY]) {
      return;
    }

    searchState.overrideFindShortcut = Boolean(changes[FIND_OVERRIDE_KEY].newValue);
  }

  function handleFindShortcut(event) {
    if (!searchState.overrideFindShortcut) {
      return;
    }

    if (event.defaultPrevented || event.repeat) {
      return;
    }

    if (event.key.toLowerCase() !== "f" || event.altKey || event.shiftKey) {
      return;
    }

    if (!(event.metaKey || event.ctrlKey)) {
      return;
    }

    if (isEditableElement(event.target)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    browser.runtime.sendMessage({
      type: "open-search-window"
    }).catch(() => {});
  }

  function isSearchableTextNode(node) {
    if (!node || !node.nodeValue || !node.nodeValue.trim()) {
      return false;
    }

    const parent = node.parentElement;
    if (!parent) {
      return false;
    }

    if (parent.closest("script, style, noscript, textarea, input, select, option")) {
      return false;
    }

    if (parent.closest("[" + HIGHLIGHT_ATTRIBUTE + "]")) {
      return false;
    }

    const style = window.getComputedStyle(parent);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  function clearHighlights() {
    const clearedMatchCount = searchState.matchCount;
    const highlights = document.querySelectorAll("[" + HIGHLIGHT_ATTRIBUTE + "]");

    for (const highlight of highlights) {
      const parent = highlight.parentNode;

      while (highlight.firstChild) {
        parent.insertBefore(highlight.firstChild, highlight);
      }

      parent.removeChild(highlight);
      parent.normalize();
    }

    resetSearchState();

    return clearedMatchCount;
  }

  function collectTextNodes() {
    const root = document.body || document.documentElement;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return isSearchableTextNode(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      }
    });

    const textNodes = [];
    let combinedText = "";
    let currentNode = walker.nextNode();

    while (currentNode) {
      const start = combinedText.length;
      combinedText += currentNode.nodeValue;
      textNodes.push({
        node: currentNode,
        start,
        end: combinedText.length
      });
      currentNode = walker.nextNode();
    }

    return { textNodes, combinedText };
  }

  function findTermOccurrences(text, term, caseSensitive) {
    const normalizedTerm = caseSensitive ? term : term.toLowerCase();
    const haystack = caseSensitive ? text : text.toLowerCase();
    const occurrences = [];
    let searchIndex = 0;

    while (searchIndex <= haystack.length - normalizedTerm.length) {
      const foundIndex = haystack.indexOf(normalizedTerm, searchIndex);

      if (foundIndex === -1) {
        break;
      }

      occurrences.push({
        start: foundIndex,
        end: foundIndex + term.length
      });

      searchIndex = foundIndex + 1;
    }

    return occurrences;
  }

  function findFirstOccurrenceAtOrAfter(occurrences, minimumStart) {
    let low = 0;
    let high = occurrences.length;

    while (low < high) {
      const midpoint = Math.floor((low + high) / 2);

      if (occurrences[midpoint].start < minimumStart) {
        low = midpoint + 1;
      } else {
        high = midpoint;
      }
    }

    return low < occurrences.length ? occurrences[low] : null;
  }

  function buildWindowCandidates(text, terms, caseSensitive) {
    const occurrenceLists = terms.map((term) => {
      return findTermOccurrences(text, term, caseSensitive);
    });

    if (occurrenceLists.some((occurrences) => occurrences.length === 0)) {
      return [];
    }

    const candidates = [];

    for (const firstOccurrence of occurrenceLists[0]) {
      let currentOccurrence = firstOccurrence;
      let isCompleteWindow = true;

      for (let termIndex = 1; termIndex < occurrenceLists.length; termIndex += 1) {
        currentOccurrence = findFirstOccurrenceAtOrAfter(
          occurrenceLists[termIndex],
          currentOccurrence.end
        );

        if (!currentOccurrence) {
          isCompleteWindow = false;
          break;
        }
      }

      if (isCompleteWindow) {
        candidates.push({
          start: firstOccurrence.start,
          end: currentOccurrence.end
        });
      }
    }

    return candidates;
  }

  function selectTightestNonOverlappingWindows(candidates) {
    const uniqueCandidates = [];
    const seenRanges = new Set();

    for (const candidate of candidates) {
      const rangeKey = candidate.start + ":" + candidate.end;

      if (!seenRanges.has(rangeKey)) {
        seenRanges.add(rangeKey);
        uniqueCandidates.push({
          start: candidate.start,
          end: candidate.end,
          length: candidate.end - candidate.start
        });
      }
    }

    const prioritizedCandidates = uniqueCandidates.slice().sort((left, right) => {
      if (left.length !== right.length) {
        return left.length - right.length;
      }

      if (left.start !== right.start) {
        return left.start - right.start;
      }

      return left.end - right.end;
    });

    const selectedWindows = [];

    for (const candidate of prioritizedCandidates) {
      const overlapsExistingWindow = selectedWindows.some((windowMatch) => {
        return candidate.start < windowMatch.end && candidate.end > windowMatch.start;
      });

      if (!overlapsExistingWindow) {
        selectedWindows.push(candidate);
      }
    }

    selectedWindows.sort((left, right) => left.start - right.start);

    return selectedWindows;
  }

  function getMinimalOrderedMatches(text, terms, caseSensitive) {
    const candidates = buildWindowCandidates(text, terms, caseSensitive);
    const selectedWindows = selectTightestNonOverlappingWindows(candidates);
    const truncated = selectedWindows.length > MAX_HIGHLIGHTS;

    return {
      matches: selectedWindows.slice(0, MAX_HIGHLIGHTS).map((windowMatch) => {
        return {
          start: windowMatch.start,
          end: windowMatch.end
        };
      }),
      truncated
    };
  }

  function getRegexMatches(text, regexPattern, caseSensitive) {
    const flags = caseSensitive ? "g" : "gi";
    let regex;

    try {
      regex = new RegExp(regexPattern, flags);
    } catch (error) {
      return {
        matches: [],
        truncated: false,
        display: "/" + regexPattern + "/" + flags,
        error: error.message
      };
    }

    const matches = [];
    let truncated = false;
    let match = regex.exec(text);

    while (match) {
      if (matches.length >= MAX_HIGHLIGHTS) {
        truncated = true;
        break;
      }

      if (match[0].length > 0) {
        matches.push({
          start: match.index,
          end: match.index + match[0].length
        });
      }

      if (match[0].length === 0) {
        regex.lastIndex += 1;
      }

      match = regex.exec(text);
    }

    return {
      matches,
      truncated,
      display: "/" + regexPattern + "/" + flags,
      error: null
    };
  }

  function wrapTextRange(node, startOffset, endOffset, matchIndex) {
    if (endOffset <= startOffset) {
      return;
    }

    let targetNode = node;
    if (startOffset > 0) {
      targetNode = node.splitText(startOffset);
    }

    targetNode.splitText(endOffset - startOffset);

    const wrapper = document.createElement("span");
    wrapper.className = "ordered-multi-text-search-highlight";
    wrapper.setAttribute(HIGHLIGHT_ATTRIBUTE, "true");
    wrapper.setAttribute(HIGHLIGHT_MATCH_INDEX_ATTRIBUTE, String(matchIndex));
    targetNode.parentNode.insertBefore(wrapper, targetNode);
    wrapper.appendChild(targetNode);
  }

  function applyHighlights(textNodes, matches) {
    for (let matchIndex = matches.length - 1; matchIndex >= 0; matchIndex -= 1) {
      const match = matches[matchIndex];

      for (let nodeIndex = textNodes.length - 1; nodeIndex >= 0; nodeIndex -= 1) {
        const entry = textNodes[nodeIndex];

        if (entry.end <= match.start || entry.start >= match.end) {
          continue;
        }

        const startOffset = Math.max(0, match.start - entry.start);
        const endOffset = Math.min(
          entry.node.nodeValue.length,
          match.end - entry.start
        );

        wrapTextRange(entry.node, startOffset, endOffset, matchIndex);
      }
    }
  }

  function getHighlightElementsForMatch(matchIndex) {
    return Array.from(
      document.querySelectorAll(
        "[" + HIGHLIGHT_MATCH_INDEX_ATTRIBUTE + "=\"" + matchIndex + "\"]"
      )
    );
  }

  function buildSearchResponse(display, truncated) {
    return {
      count: searchState.matchCount,
      activeIndex: searchState.activeMatchIndex >= 0
        ? searchState.activeMatchIndex + 1
        : 0,
      display,
      truncated
    };
  }

  function setActiveMatch(matchIndex, options = {}) {
    const shouldScroll = options.scroll !== false;

    if (!searchState.matchCount) {
      searchState.activeMatchIndex = -1;
      return buildSearchResponse("", false);
    }

    const normalizedIndex = ((matchIndex % searchState.matchCount) + searchState.matchCount)
      % searchState.matchCount;

    const previousHighlights = getHighlightElementsForMatch(searchState.activeMatchIndex);
    for (const highlight of previousHighlights) {
      highlight.classList.remove("is-active");
    }

    const activeHighlights = getHighlightElementsForMatch(normalizedIndex);
    for (const highlight of activeHighlights) {
      highlight.classList.add("is-active");
    }

    searchState.activeMatchIndex = normalizedIndex;

    if (shouldScroll && activeHighlights[0]) {
      activeHighlights[0].scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }

    return buildSearchResponse("", false);
  }

  function moveActiveMatch(step) {
    if (!searchState.matchCount) {
      return buildSearchResponse("", false);
    }

    const baseIndex = searchState.activeMatchIndex >= 0 ? searchState.activeMatchIndex : 0;
    return setActiveMatch(baseIndex + step);
  }

  function runSearch(message) {
    clearHighlights();
    applyHighlightTheme(message.highlightColor);

    const { textNodes, combinedText } = collectTextNodes();
    let result;

    if (message.mode === "regex") {
      result = getRegexMatches(
        combinedText,
        message.regexPattern || "",
        message.caseSensitive
      );
    } else {
      const builtRegex = regexBuilder.buildOrderedRegex(message.terms || [], {
        caseSensitive: message.caseSensitive
      });

      if (!builtRegex) {
        return {
          count: 0,
          activeIndex: 0,
          display: "",
          truncated: false,
          error: null
        };
      }

      const orderedResult = getMinimalOrderedMatches(
        combinedText,
        builtRegex.terms,
        message.caseSensitive
      );

      result = {
        matches: orderedResult.matches,
        truncated: orderedResult.truncated,
        display: builtRegex.display,
        error: null
      };
    }

    if (result.error) {
      return {
        count: 0,
        activeIndex: 0,
        display: result.display,
        truncated: false,
        error: result.error
      };
    }

    if (!result.display) {
      return {
        count: 0,
        activeIndex: 0,
        display: "",
        truncated: false,
        error: null
      };
    }
    const matches = result.matches;

    applyHighlights(textNodes, matches);
    searchState.matchCount = matches.length;
    searchState.activeMatchIndex = -1;

    if (matches.length) {
      setActiveMatch(0);
    }

    const response = buildSearchResponse(result.display, result.truncated);
    response.error = null;
    return response;
  }

  browser.runtime.onMessage.addListener((message) => {
    if (message && message.type === "run-search") {
      return Promise.resolve(runSearch(message));
    }

    if (message && message.type === "focus-next-match") {
      return Promise.resolve(moveActiveMatch(1));
    }

    if (message && message.type === "focus-previous-match") {
      return Promise.resolve(moveActiveMatch(-1));
    }

    if (message && message.type === "get-search-state") {
      return Promise.resolve(buildSearchResponse("", false));
    }

    if (message && message.type === "clear-search") {
      return Promise.resolve({ count: clearHighlights() });
    }

    return undefined;
  });

  loadShortcutOverrideSetting();
  browser.storage.onChanged.addListener(handleStorageChange);
  window.addEventListener("keydown", handleFindShortcut, true);
})();
