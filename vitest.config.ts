import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: {
        'vue-chartjs': resolve(__dirname, 'src/__mocks__/vue-chartjs.ts'),
      },
    },
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      setupFiles: ['./src/vitest-setup.ts'],
    },
  }),
)
