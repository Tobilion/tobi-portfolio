import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'url'
import path from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // The HTML entry is generated with a <link rel="modulepreload"> for every
    // chunk, including the 4.5 MB Spline bundle and every lazy section. That
    // makes mobile browsers download the entire app (and the 3D runtime) before
    // the hero paints, even though those chunks are only needed on demand.
    // Chunks are still fetched when their dynamic import runs; they just are
    // not requested during the initial load.
    modulePreload: false,
    rollupOptions: {
      output: {
        // Converted from an object to a function to satisfy Rolldown
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('three') || id.includes('@react-three')) {
              return 'three';
            }
            // @splinetool must not be pinned to a manual chunk: Vite's
            // preload helper is shared with the entry, and if it lands in the
            // Spline chunk the entry imports that chunk statically, forcing
            // every visitor to download the 4.5 MB runtime on first paint.
            if (id.includes('framer-motion')) {
              return 'motion';
            }
          }
        },
      },
    },
  },
})