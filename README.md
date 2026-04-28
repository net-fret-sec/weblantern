# WXT + Vue 3

This template should help get you started developing with Vue 3 in WXT.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar).

## Development

- Default (Chromium: Chrome/Edge): `pnpm dev`
- Firefox: `pnpm dev:firefox`

You can also build and package for Firefox with `pnpm build:firefox` and `pnpm zip:firefox`.

## Extension UI Behavior

- When the browser supports the Side Panel API, clicking the extension action opens the side panel by default.
- In environments where the Side Panel API is not available, the extension keeps using the popup as a fallback.
- This behavior is configured in the background entrypoint to keep one codebase compatible across browsers.

## Browser Compatibility

- Chrome / Edge (MV3 with Side Panel API): the extension action opens the side panel by default.
- Firefox (no Side Panel API equivalent in this setup): the extension falls back to the popup UI.
- Other Chromium-based browsers: behavior depends on Side Panel API support; if unavailable, popup fallback is used.

Implementation details:

- The side panel default behavior is enabled from the background script via the action click behavior.
- The popup entrypoint remains available to provide graceful degradation on non-supporting browsers.
