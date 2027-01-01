import { readFile } from 'node:fs/promises'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Online, a workflow puts this file next to the page. Here it comes from the folder above
function localList() {
  return {
    name: 'local-list',
    configureServer(server) {
      server.middlewares.use(`${server.config.base}add_plugins.json`, async (request, response) => {
        response.setHeader('Content-Type', 'application/json')
        response.end(await readFile(new URL('../add_plugins.json', import.meta.url)))
      })
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue(), localList()],
  base: process.env.NODE_ENV === 'production' ? '/analytics/' : '/'
});
