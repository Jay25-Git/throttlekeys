import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // three.js is the bulk of the bundle and changes far less often than
        // the game code, so give it its own long-lived chunk.
        manualChunks: { three: ['three'] },
      },
    },
  },
})
