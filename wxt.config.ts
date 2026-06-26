import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  zip: {
    exclude: ['dev-playground.html', 'wxt.svg'],
    excludeSources: [
      '.output',
      '.output/**',
      '.wxt',
      '.wxt/**',
      'tmp',
      'tmp/**',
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
  manifest: {
    name: 'WebLantern',
    description: "Outil d'assistance à l'évaluation humaine de l'accessibilité web",
    version: '0.1.0',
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
        description: 'Ouvrir ou basculer le panneau WebLantern',
      },
    },
    permissions: ['activeTab', 'scripting', 'storage', 'sidePanel'],
    host_permissions: ['<all_urls>'],
    browser_specific_settings: {
      gecko: {
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
  hooks: {
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.browser !== 'firefox') {
        delete manifest.browser_specific_settings
        return
      }

      if ('browser_action' in manifest && manifest.browser_action) {
        delete manifest.browser_action.default_popup
      }

      const firefoxCommands = manifest.commands as Record<string, unknown> | undefined
      if (firefoxCommands?._execute_action && !firefoxCommands._execute_browser_action) {
        firefoxCommands._execute_browser_action = firefoxCommands._execute_action
        delete firefoxCommands._execute_action
      }
    },
  },
});
