import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  webExt: {
    // On Linux/Snap, forcing the binary helps web-ext pick the correct launcher.
    binaries: {
      firefox: '/snap/bin/firefox',
    },
  },
  manifest: {
    name: 'Aide a11y',
    description: "Outil d'assistance à l'évaluation humaine de l'accessibilité web",
    version: '0.1.0',
    permissions: ['activeTab', 'scripting', 'storage', 'sidePanel'],
    optional_host_permissions: ['<all_urls>'],
  },
  hooks: {
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.browser !== 'firefox') return

      if ('browser_action' in manifest && manifest.browser_action) {
        delete manifest.browser_action.default_popup
      }
    },
  },
});
