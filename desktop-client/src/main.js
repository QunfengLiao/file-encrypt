import {createApp} from 'vue'
import {createPinia} from 'pinia'

// Element Plus 样式只加载一次，避免懒加载页面覆盖全局主题。
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import App from './App.vue'
import router from './router'
import './assets/main.css'
import './utils/workspace/appearance'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
