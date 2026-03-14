## What it does

This extension lets a user search the current page in two different ways:

* `Terms` mode: enter multiple text fragments in order and let the extension find the tightest matching windows on the page.
* `Regex` mode: enter a JavaScript regex pattern directly and run it against the collected page text.

In `Terms` mode, entering `something` and `cool` builds a preview like:

`/something[\s\S]*?cool/gi`

That preview shows the search idea. The actual `Terms` matcher prefers the smallest valid ordered window instead of highlighting a much larger section than necessary.

The popup also includes:

* result navigation with previous/next controls and active-match focus
* repeat-Enter behavior, so pressing Enter again after a search jumps to the next result
* preset highlight colors
* automatic light/dark mode styling based on the system theme
* an optional `Cmd/Ctrl+F` override that opens this search UI instead of the browser's default find bar

## What it shows

* How to build a popup UI with a dynamic list of search inputs.
* How to support both a guided text-constructor mode and a direct regex mode.
* How to support result navigation with an active highlighted match.
* How to persist extension UI settings with `storage.local`.
* How to share regex-building logic between a popup script and a content script.
* How to scan page text, compute tight ordered match windows, and wrap those ranges to create custom highlights.
* How to optionally intercept `Cmd/Ctrl+F` on normal pages and open extension search UI instead.

## Notes

* Highlights are applied only to the active tab.
* In `Terms` mode, special regex characters entered by the user are escaped, so each input is treated as literal text.
* In `Regex` mode, patterns are executed directly as JavaScript regular expressions.
* The generated regex preview is most accurate as an explanation for `Terms` mode; the actual `Terms` matcher is optimized for tighter windows.
* The `Cmd/Ctrl+F` override is off by default.
* Some Firefox pages such as `about:` pages do not allow content scripts, so the extension will not run there.

## Packaging

To create an AMO upload zip with the extension files at the archive root:

```bash
./scripts/package-amo.sh
```

The script writes the archive to `dist/ordered-multi-text-search-amo.zip`.
