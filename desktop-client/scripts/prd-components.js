import { defineCustomElement } from 'vue'
import AccessTree from '../src/components/access-tree/index.vue'
import BrandMark from '../src/components/brand/BrandMark.vue'

// 离线原型和客户端使用同一份徽标、字标和访问树。
document.querySelector('medilink-brand').setAttribute('src', document.querySelector('link[rel="icon"]').href)
customElements.define('medilink-brand', defineCustomElement(BrandMark))
customElements.define('medilink-access-tree', defineCustomElement(AccessTree))
export { attributesToAccessTree } from '../src/utils/cpabe/policy.js'
export { formatDateTime } from '../src/utils/workspace/index.js'
