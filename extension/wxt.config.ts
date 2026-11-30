import { defineConfig } from 'wxt';

export default defineConfig({
  extensionApi: 'webextension-polyfill',
  modules: ['@wxt-dev/module-react'],
  srcDir: '.',
  outDir: '.output',

  manifest: {
    name: 'TimeSpent',
    version: '1.0.0',
    description: 'Track time spent on websites — synced across all your devices.',
    permissions: ['tabs', 'storage', 'alarms', 'idle'],
    host_permissions: ['<all_urls>'],

    browser_specific_settings: {
      gecko: {
        id: 'timespent@example.com',
        strict_min_version: '109.0',
      },
    },

    icons: {
      '16': 'icon-16.png',
      '48': 'icon-48.png',
      '128': 'icon-128.png',
    },

    action: {
      default_popup: 'popup.html',
      default_icon: {
        '16': 'icon-16.png',
        '48': 'icon-48.png',
      },
      default_title: 'TimeSpent',
    },

    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
  },
});
