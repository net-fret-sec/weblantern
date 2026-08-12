import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  vite: () => ({
    plugins: [
      {
        name: 'weblantern-disable-vue-dom-template-fallback',
        enforce: 'pre',
        transform(code, id) {
          if (!id.includes('@vue/runtime-dom')) return

          // All WebLantern roots are compiled SFCs, so Vue's optional DOM-template
          // fallback is unused. Static SFC fragments are parsed with DOMParser so
          // the Firefox package contains no dynamic innerHTML assignment.
          return code
            .replace(
              'component.template = container.innerHTML;',
              'component.template = "";',
            )
            .replace(
              `templateContainer.innerHTML = unsafeToTrustedHTML(
        namespace === "svg" ? \`<svg>\${content}</svg>\` : namespace === "mathml" ? \`<math>\${content}</math>\` : content
      );
      const template = templateContainer.content;`,
              `const parsedDocument = new DOMParser().parseFromString(
        \`<template>\${namespace === "svg" ? \`<svg>\${content}</svg>\` : namespace === "mathml" ? \`<math>\${content}</math>\` : content}</template>\`,
        "text/html"
      );
      const template = parsedDocument.querySelector("template").content;`,
            )
        },
      },
    ],
  }),
  zip: {
    exclude: ['dev-playground.html', 'playground/**', 'wxt.svg'],
    excludeSources: [
      '.output',
      '.output/**',
      '.wxt',
      '.wxt/**',
      'tmp',
      'tmp/**',
      'docs/release/screenshots/**',
    ],
  },
  webExt: {
    // On Linux/Snap, forcing the binary helps web-ext pick the correct launcher.
    binaries: {
      firefox: '/snap/bin/firefox',
    },
    // Dedicated persistent dev profile (do not use your daily Firefox profile).
    firefoxProfile: './tmp/firefox-dev-profile',
    keepProfileChanges: true,
    // Keep private browsing as opt-in for more predictable dev behavior.
    firefoxPref: {
      'browser.privatebrowsing.autostart': false,
    },
  },
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'fr',
    version: '0.1.0',
    minimum_chrome_version: browser === 'chrome' ? '116' : undefined,
    icons: {
      '16': 'icon/16.png',
      '32': 'icon/32.png',
      '48': 'icon/48.png',
      '96': 'icon/96.png',
      '128': 'icon/128.png',
    },
    action: {
      default_icon: {
        '16': 'icon/16.png',
        '32': 'icon/32.png',
        '48': 'icon/48.png',
      },
    },
    commands: {
      _execute_action: {
        suggested_key: {
          default: 'Alt+Shift+A',
          mac: 'Command+Shift+A',
        },
        description: '__MSG_commandOpenPanel__',
      },
    },
    permissions: browser === 'firefox' ? ['storage'] : ['storage', 'sidePanel'],
    host_permissions: ['<all_urls>'],
    browser_specific_settings: browser === 'firefox'
      ? {
          gecko: {
            id: 'weblantern@net-fret-sec.github.io',
            strict_min_version: '142.0',
            data_collection_permissions: {
              required: ['none'],
            },
          },
        }
      : undefined,
  }),
  hooks: {
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.browser !== 'firefox') {
        delete manifest.browser_specific_settings
        return
      }

      if ('browser_action' in manifest && manifest.browser_action) {
        delete manifest.browser_action.default_popup
      }

      manifest.permissions = manifest.permissions?.filter(permission => permission !== 'sidePanel')

      const firefoxCommands = manifest.commands as Record<string, unknown> | undefined
      if (firefoxCommands?._execute_action && !firefoxCommands._execute_browser_action) {
        firefoxCommands._execute_browser_action = firefoxCommands._execute_action
        delete firefoxCommands._execute_action
      }
    },
  },
});
