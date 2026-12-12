import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'

const client = new URL('../', import.meta.url)
const prd = new URL('../docs/directed-referral-prd.html', client)
const original = await readFile(prd, 'utf8')
const seal = await readFile(new URL('public/pkuhsc-seal.svg', client))
const [{ output }] = await build({
  root: fileURLToPath(client), configFile: false, publicDir: false,
  plugins: [vue({ customElement: true })],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false, target: 'es2020', reportCompressedSize: false,
    lib: { entry: fileURLToPath(new URL('prd-components.js', import.meta.url)), name: 'MediLinkUI', formats: ['iife'] }
  }
})
const code = output.find(entry => entry.type === 'chunk').code.replace(/<\/script/gi, '<\\/script')
const assets = /<!-- medilink-ui:start -->[\s\S]*?<!-- medilink-ui:end -->/
const favicon = /<link rel="icon" type="image\/svg\+xml" href="[^"]*">/
if (!assets.test(original) || !favicon.test(original)) throw new Error('PRD 缺少离线组件或徽标位置')
const next = original.replace(assets, () => '<!-- medilink-ui:start -->\n<script>' + code + '</script>\n<!-- medilink-ui:end -->')
  .replace(favicon, () => '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,' + seal.toString('base64') + '">')
if (process.argv.includes('--check')) {
  if (next.replaceAll('\r\n', '\n') !== original.replaceAll('\r\n', '\n')) throw new Error('请先运行 npm run sync:prd')
} else if (next !== original) await writeFile(prd, next)
