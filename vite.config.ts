import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {name:'firebase-vendor',test:/node_modules\/(?:firebase|@firebase)\//},
            {name:'react-vendor',test:/node_modules\/(?:react|react-dom|react-router|react-router-dom|scheduler)\//},
          ],
        },
      },
    },
  },
})
