import { defineConfig } from 'rolldown'
import { dts } from 'rolldown-plugin-dts'

// The code is built by Vite, this only adds the types.
export default defineConfig({
  input: 'src/index.ts',
  external: ['@ineka/engine', 'vue', /\.vue$/, /\.css/],
  plugins: [dts({ emitDtsOnly: true })],
  output: { dir: 'dist', format: 'es' },
})
