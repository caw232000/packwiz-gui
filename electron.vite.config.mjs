import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import thirdPartyLicenses from './scripts/vite-third-party-licenses.mjs'

// A strict CSP is injected into the built index.html only. In dev, Vite's HMR
// client and the React Fast Refresh preamble need inline scripts, so applying
// the same policy there would break the dev server. Production loads over
// file://, where response headers cannot be set, so the meta tag is the only
// place this can live.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // Required for the <style> blocks the components render.
  "style-src 'self' 'unsafe-inline'",
  // Modrinth project icons are served from their CDN; only images are allowed
  // from it, and connect-src stays 'none'.
  "img-src 'self' data: https://cdn.modrinth.com",
  "font-src 'self' data:",
  // The renderer talks to the main process over IPC, never over the network.
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
  // frame-ancestors is header-only and is ignored in a <meta> element.
].join('; ')

function cspPlugin() {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `  <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n  </head>`
      )
    }
  }
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react(), cspPlugin(), thirdPartyLicenses()]
  }
})
