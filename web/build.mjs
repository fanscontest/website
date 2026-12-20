import { build } from 'esbuild'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import brand from './tokens.json' with { type: 'json' }

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const assets = '../public/assets'
await mkdir(assets, { recursive: true })
await cp('assets', assets, { recursive: true })
await mkdir('dist', { recursive: true })
await cp('assets/fans-contest-192.png', assets + '/icon.png')
const options = {
  absWorkingDir: process.cwd(),
  bundle: true,
  minify: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
}
await Promise.all([
  build({
    ...options,
    entryPoints: ['notification-worker.mjs'],
    outfile: '../public/fc-notifications.js',
  }),
  build({
    ...options,
    entryPoints: ['client.jsx'],
    outfile: assets + '/client.js',
  }),
  build({
    ...options,
    entryPoints: ['member-api.mjs'],
    format: 'esm',
    outfile: assets + '/member-api.js',
  }),
  build({
    ...options,
    platform: 'node',
    define: { ...options.define, window: 'undefined' },
    entryPoints: ['server.jsx'],
    outfile: 'dist/server.cjs',
  }),
])
const colors = Object.entries(brand.colors)
  .map(([name, value]) => '--' + name + ':' + value)
  .join(';')
const fonts = [
  'Inter_400Regular',
  'Inter_600SemiBold',
  'Poppins_500Medium',
  'Poppins_600SemiBold',
  'Poppins_700Bold',
]
  .map(
    (f) =>
      '@font-face{font-family:' +
      f +
      ';src:url(/fonts/' +
      f +
      ".ttf) format('truetype');font-display:swap}"
  )
  .join('\n')
const styles = await Promise.all(
  ['page', 'home', 'spaces-directory', 'play', 'workspace'].map((f) =>
    readFile(f + '.css', 'utf8')
  )
)
await writeFile(
  assets + '/page.css',
  [':root{' + colors + '}', fonts, ...styles].join('\n')
)
