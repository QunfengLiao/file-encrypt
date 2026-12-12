import {fileURLToPath, URL} from 'node:url'

import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'

import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import {ElementPlusResolver} from 'unplugin-vue-components/resolvers'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    AutoImport({
        resolvers: [ElementPlusResolver({ importStyle: false })],
    }),
    Components({
        resolvers: [ElementPlusResolver({ importStyle: false })],
    })],
  resolve: {
      alias: {
          '@': fileURLToPath(new URL('./src', import.meta.url))
      }
  },
  server: {
    host: '0.0.0.0', // 这个用于启动
    port: '3000', // 指定启动端口
    open: false, //启动后是否自动打开浏览器
  }
})
