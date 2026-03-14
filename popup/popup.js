const MINIMUM_TERM_COUNT = 2;
const HIGHLIGHT_COLOR_KEY = "orderedMultiTextSearch.highlightColor";
const FIND_OVERRIDE_KEY = "orderedMultiTextSearch.overrideFindShortcut";
const SEARCH_MODE_KEY = "orderedMultiTextSearch.searchMode";
const DEFAULT_HIGHLIGHT_COLOR = "#ffe082";
const SEARCH_MODE_TERMS = "terms";
const SEARCH_MODE_REGEX = "regex";
const HIGHLIGHT_PRESET_COLORS = [
  "#ffe082",
  "#c084fc",
  "#6ee7b7",
  "#fda4af"
];

const termList = document.getElementById("term-list");
const addTermButton = document.getElementById("add-term");
const searchForm = document.getElementById("search-form");
const clearButton = document.getElementById("clear-button");
const searchButton = document.getElementById("search-button");
const previousResultButton = document.getElementById("previous-result");
const nextResultButton = document.getElementById("next-result");
const termsModeButton = document.getElementById("terms-mode-button");
const regexModeButton = document.getElementById("regex-mode-button");
const termsPanel = document.getElementById("terms-panel");
const regexPanel = document.getElementById("regex-panel");
const caseSensitiveInput = document.getElementById("case-sensitive");
const overrideFindShortcutInput = document.getElementById("override-find-shortcut");
const regexInput = document.getElementById("regex-input");
const regexPreview = document.getElementById("regex-preview");
const previewNote = document.getElementById("preview-note");
const statusMessage = document.getElementById("status-message");
const statusSurface = document.getElementById("status-surface");
const highlightColorValue = document.getElementById("highlight-color-value");
const navigationStatus = document.getElementById("navigation-status");
const highlightPresetButtons = Array.from(
  document.querySelectorAll("#highlight-presets .preset-button")
);
const regexBuilder = globalThis.OrderedRegexBuilder;
const popupUrl = new URL(window.location.href);
const standaloneTabId = popupUrl.searchParams.get("tabId");
let lastExecutedSearchSignature = null;
let lastExecutedSearchCount = 0;
let currentSearchMode = SEARCH_MODE_TERMS;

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

function updateHighlightColorUi(color) {
  const normalizedColor = HIGHLIGHT_PRESET_COLORS.includes(normalizeHexColor(color))
    ? normalizeHexColor(color)
    : DEFAULT_HIGHLIGHT_COLOR;

  const selectedPreset = highlightPresetButtons.find(
    (button) => button.dataset.color === normalizedColor
  );

  for (const button of highlightPresetButtons) {
    button.classList.toggle("is-selected", button === selectedPreset);
  }

  highlightColorValue.textContent = selectedPreset
    ? selectedPreset.dataset.label
    : "Golden glow";
  document.documentElement.style.setProperty("--selected-highlight-color", normalizedColor);
}

async function loadSettings() {
  try {
    const storedSettings = await browser.storage.local.get([
      HIGHLIGHT_COLOR_KEY,
      FIND_OVERRIDE_KEY,
      SEARCH_MODE_KEY
    ]);
    updateHighlightColorUi(storedSettings[HIGHLIGHT_COLOR_KEY] || DEFAULT_HIGHLIGHT_COLOR);
    overrideFindShortcutInput.checked = Boolean(storedSettings[FIND_OVERRIDE_KEY]);
    updateSearchModeUi(storedSettings[SEARCH_MODE_KEY] || SEARCH_MODE_TERMS);
  } catch (error) {
    updateHighlightColorUi(DEFAULT_HIGHLIGHT_COLOR);
    overrideFindShortcutInput.checked = false;
    updateSearchModeUi(SEARCH_MODE_TERMS);
    setStatus("Using the default highlight color.", "idle");
  }
}

async function saveHighlightColor(color) {
  const normalizedColor = HIGHLIGHT_PRESET_COLORS.includes(normalizeHexColor(color))
    ? normalizeHexColor(color)
    : DEFAULT_HIGHLIGHT_COLOR;

  updateHighlightColorUi(normalizedColor);
  await browser.storage.local.set({
    [HIGHLIGHT_COLOR_KEY]: normalizedColor
  });
}

async function saveFindOverrideSetting(enabled) {
  overrideFindShortcutInput.checked = Boolean(enabled);
  await browser.storage.local.set({
    [FIND_OVERRIDE_KEY]: Boolean(enabled)
  });
}

async function saveSearchMode(mode) {
  updateSearchModeUi(mode);
  await browser.storage.local.set({
    [SEARCH_MODE_KEY]: currentSearchMode
  });
}

function getSelectedHighlightColor() {
  const selectedPreset = highlightPresetButtons.find((button) => {
    return button.classList.contains("is-selected");
  });

  return selectedPreset ? selectedPreset.dataset.color : DEFAULT_HIGHLIGHT_COLOR;
}

function getCurrentSearchMode() {
  return currentSearchMode;
}

function updateSearchModeUi(mode) {
  currentSearchMode = mode === SEARCH_MODE_REGEX ? SEARCH_MODE_REGEX : SEARCH_MODE_TERMS;

  const isTermsMode = currentSearchMode === SEARCH_MODE_TERMS;
  termsModeButton.classList.toggle("is-selected", isTermsMode);
  regexModeButton.classList.toggle("is-selected", !isTermsMode);
  termsPanel.hidden = !isTermsMode;
  regexPanel.hidden = isTermsMode;
  refreshPreview();
}

function createTermRow(value = "") {
  const row = document.createElement("div");
  row.className = "term-row";

  const field = document.createElement("div");
  field.className = "term-field";

  const index = document.createElement("span");
  index.className = "term-index";

  const input = document.createElement("input");
  input.className = "term-input";
  input.type = "text";
  input.value = value;

  const removeButton = document.createElement("button");
  removeButton.className = "icon-button remove-button";
  removeButton.type = "button";
  removeButton.textContent = "x";
  removeButton.title = "Remove this term";

  removeButton.addEventListener("click", () => {
    row.remove();
    ensureMinimumRows();
    updateRemoveButtons();
    refreshPreview();
  });

  input.addEventListener("input", refreshPreview);

  field.appendChild(index);
  field.appendChild(input);
  row.appendChild(field);
  row.appendChild(removeButton);
  termList.appendChild(row);

  syncTermRows();

  return input;
}

function ensureMinimumRows() {
  while (termList.children.length < MINIMUM_TERM_COUNT) {
    createTermRow();
  }
}

function updateRemoveButtons() {
  const buttons = termList.querySelectorAll(".icon-button");
  const disableButtons = termList.children.length <= 1;

  for (const button of buttons) {
    button.disabled = disableButtons;
  }
}

function syncTermRows() {
  const rows = Array.from(termList.querySelectorAll(".term-row"));

  rows.forEach((row, index) => {
    row.querySelector(".term-index").textContent = String(index + 1);

    const input = row.querySelector(".term-input");
    if (index === 0) {
      input.placeholder = "First term, for example something";
    } else if (index === 1) {
      input.placeholder = "Then term two, for example cool";
    } else {
      input.placeholder = "Then term " + (index + 1);
    }
  });
}

function getTerms() {
  return Array.from(termList.querySelectorAll(".term-input"), (input) => input.value);
}

function getRegexPattern() {
  return regexInput.value.trim();
}

function setStatus(message, state = "idle") {
  statusMessage.textContent = message;
  statusSurface.dataset.state = state;
}

function buildSearchSignature() {
  const searchRequest = buildSearchRequest();
  if (!searchRequest) {
    return null;
  }

  return JSON.stringify(searchRequest);
}

function updateNavigationUi(response = {}) {
  const count = response.count || 0;
  const activeIndex = response.activeIndex || 0;
  const hasResults = count > 0;
  const canCycle = count > 1;

  previousResultButton.disabled = !canCycle;
  nextResultButton.disabled = !canCycle;

  if (!hasResults) {
    navigationStatus.textContent = "No active results yet.";
    return;
  }

  navigationStatus.textContent = "Focused result " + activeIndex + " of " + count + ".";
}

function refreshPreview() {
  if (getCurrentSearchMode() === SEARCH_MODE_REGEX) {
    const regexPattern = getRegexPattern();
    const flags = caseSensitiveInput.checked ? "g" : "gi";

    if (!regexPattern) {
      regexPreview.textContent = "Enter a regex pattern.";
      previewNote.textContent = "Regex mode runs your pattern directly across the page text.";
      searchButton.disabled = true;
      return;
    }

    try {
      new RegExp(regexPattern, flags);
      regexPreview.textContent = "/" + regexPattern + "/" + flags;
      previewNote.textContent = "Regex mode runs your pattern directly, so broader patterns can highlight larger spans.";
      searchButton.disabled = false;
    } catch (error) {
      regexPreview.textContent = error.message;
      previewNote.textContent = "Fix the regex pattern before searching.";
      searchButton.disabled = true;
    }

    return;
  }

  const builtRegex = regexBuilder.buildOrderedRegex(getTerms(), {
    caseSensitive: caseSensitiveInput.checked
  });

  if (!builtRegex) {
    regexPreview.textContent = "Add at least one search term.";
    previewNote.textContent = "The preview shows the ordered regex idea. The page search highlights the tightest literal windows instead of giant spans.";
    searchButton.disabled = true;
    return;
  }

  regexPreview.textContent = builtRegex.display;
  previewNote.textContent = "The preview shows the ordered regex idea. The page search highlights the tightest literal windows instead of giant spans.";
  searchButton.disabled = false;
}

function rememberExecutedSearch(response) {
  lastExecutedSearchSignature = buildSearchSignature();
  lastExecutedSearchCount = response && response.count ? response.count : 0;
}

function resetExecutedSearch() {
  lastExecutedSearchSignature = null;
  lastExecutedSearchCount = 0;
}

function buildSearchRequest() {
  if (getCurrentSearchMode() === SEARCH_MODE_REGEX) {
    const regexPattern = getRegexPattern();

    if (!regexPattern) {
      return null;
    }

    try {
      const flags = caseSensitiveInput.checked ? "g" : "gi";
      new RegExp(regexPattern, flags);
    } catch (error) {
      return null;
    }

    return {
      mode: SEARCH_MODE_REGEX,
      regexPattern,
      caseSensitive: caseSensitiveInput.checked,
      highlightColor: getSelectedHighlightColor()
    };
  }

  const builtRegex = regexBuilder.buildOrderedRegex(getTerms(), {
    caseSensitive: caseSensitiveInput.checked
  });

  if (!builtRegex) {
    return null;
  }

  return {
    mode: SEARCH_MODE_TERMS,
    terms: builtRegex.terms,
    caseSensitive: caseSensitiveInput.checked,
    highlightColor: getSelectedHighlightColor()
  };
}

async function getActiveTab() {
  if (standaloneTabId) {
    const standaloneTab = await browser.tabs.get(Number(standaloneTabId));
    return standaloneTab;
  }

  const tabs = await browser.tabs.query({
    active: true,
    currentWindow: true
  });

  return tabs[0];
}

async function sendMessageToActiveTab(message) {
  const activeTab = await getActiveTab();
  return browser.tabs.sendMessage(activeTab.id, message);
}

function getMessagingError(error) {
  if (error && /Receiving end does not exist|Missing host permission/i.test(error.message)) {
    return "This page does not allow the extension to run. Try a normal web page instead.";
  }

  return error.message || "The search could not be completed.";
}

async function searchPage() {
  const searchRequest = buildSearchRequest();

  if (!searchRequest) {
    setStatus(
      getCurrentSearchMode() === SEARCH_MODE_REGEX
        ? "Enter a valid regex pattern before searching."
        : "Add at least one search term before searching."
    );
    resetExecutedSearch();
    return;
  }

  setStatus("Searching the active tab...", "idle");

  try {
    const response = await sendMessageToActiveTab({
      type: "run-search",
      ...searchRequest
    });
    updateNavigationUi(response);

    if (response.error) {
      resetExecutedSearch();
      setStatus(response.error, "error");
      return;
    }

    rememberExecutedSearch(response);

    if (!response.count) {
      setStatus(
        getCurrentSearchMode() === SEARCH_MODE_REGEX
          ? "No regex matches were found on this page."
          : "No tight ordered matches were found on this page.",
        "idle"
      );
      return;
    }

    const truncationNote = response.truncated ? " Showing the first 250 matches." : "";
    setStatus(
      "Highlighted " + response.count + " " +
      (getCurrentSearchMode() === SEARCH_MODE_REGEX ? "regex match" : "tight ordered match") +
      (response.count === 1 ? "" : "es") +
      "." +
      truncationNote,
      "success"
    );
  } catch (error) {
    setStatus(getMessagingError(error), "error");
  }
}

async function clearSearch() {
  setStatus("Clearing highlights...", "idle");

  try {
    const response = await sendMessageToActiveTab({
      type: "clear-search"
    });
    updateNavigationUi();
    resetExecutedSearch();

    if (!response.count) {
      setStatus("There were no highlights to clear.", "idle");
      return;
    }

    setStatus(
      "Cleared " + response.count + " match" + (response.count === 1 ? "" : "es") + ".",
      "success"
    );
  } catch (error) {
    setStatus(getMessagingError(error), "error");
  }
}

async function cycleResults(messageType, directionLabel) {
  try {
    const response = await sendMessageToActiveTab({
      type: messageType
    });

    updateNavigationUi(response);
    lastExecutedSearchCount = response.count || 0;

    if (!response.count) {
      setStatus("No active results are available to navigate.", "idle");
      return;
    }

    setStatus(
      directionLabel + " result " + response.activeIndex + " of " + response.count + ".",
      "success"
    );
  } catch (error) {
    setStatus(getMessagingError(error), "error");
  }
}

async function syncSearchState() {
  updateNavigationUi();

  try {
    const response = await sendMessageToActiveTab({
      type: "get-search-state"
    });

    updateNavigationUi(response);
    lastExecutedSearchCount = response.count || 0;
  } catch (error) {
    updateNavigationUi();
    lastExecutedSearchCount = 0;
  }
}

addTermButton.addEventListener("click", () => {
  const input = createTermRow();
  updateRemoveButtons();
  refreshPreview();
  input.focus();
});

caseSensitiveInput.addEventListener("change", refreshPreview);
regexInput.addEventListener("input", refreshPreview);

termsModeButton.addEventListener("click", async () => {
  try {
    await saveSearchMode(SEARCH_MODE_TERMS);
    resetExecutedSearch();
    const firstInput = termList.querySelector(".term-input");
    if (firstInput) {
      firstInput.focus();
    }
  } catch (error) {
    setStatus("The search mode could not be saved.", "error");
  }
});

regexModeButton.addEventListener("click", async () => {
  try {
    await saveSearchMode(SEARCH_MODE_REGEX);
    resetExecutedSearch();
    regexInput.focus();
  } catch (error) {
    setStatus("The search mode could not be saved.", "error");
  }
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const currentSignature = buildSearchSignature();

  if (
    currentSignature &&
    lastExecutedSearchSignature &&
    currentSignature === lastExecutedSearchSignature &&
    lastExecutedSearchCount > 0
  ) {
    cycleResults("focus-next-match", "Focused");
    return;
  }

  searchPage();
});

clearButton.addEventListener("click", () => {
  clearSearch();
});

previousResultButton.addEventListener("click", () => {
  cycleResults("focus-previous-match", "Focused");
});

nextResultButton.addEventListener("click", () => {
  cycleResults("focus-next-match", "Focused");
});

ensureMinimumRows();
syncTermRows();
updateRemoveButtons();
refreshPreview();
loadSettings();
syncSearchState();

for (const button of highlightPresetButtons) {
  button.addEventListener("click", async () => {
    try {
      await saveHighlightColor(button.dataset.color);
    } catch (error) {
      setStatus("The highlight color could not be saved.", "error");
    }
  });
}

overrideFindShortcutInput.addEventListener("change", async () => {
  try {
    await saveFindOverrideSetting(overrideFindShortcutInput.checked);
    setStatus(
      overrideFindShortcutInput.checked
        ? "Cmd/Ctrl+F now opens this search UI on normal pages."
        : "Cmd/Ctrl+F now returns to the browser's default page search.",
      "success"
    );
  } catch (error) {
    overrideFindShortcutInput.checked = !overrideFindShortcutInput.checked;
    setStatus("The Cmd/Ctrl+F override setting could not be saved.", "error");
  }
});
