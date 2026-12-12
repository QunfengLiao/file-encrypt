import { nextTick, ref } from 'vue'

const accentKey = 'medilink.ui.accent'
const modeKey = 'medilink.ui.mode'
const root = document.documentElement
export const accents = { jade: '医联青', ocean: '湖水蓝', iris: '鸢尾紫', amber: '琥珀棕' }
export const accent = ref('jade')
export const dark = ref(false)

function applyAccent(value) {
  accent.value = Object.hasOwn(accents, value) ? value : 'jade'
  root.dataset.accent = accent.value
}

function applyMode(value) {
  dark.value = value === 'dark'
  root.classList.toggle('dark', dark.value)
}

export function setAccent(value) {
  applyAccent(value)
  localStorage.setItem(accentKey, accent.value)
}

export function toggleMode(button) {
  const mode = dark.value ? 'light' : 'dark'
  const apply = () => {
    applyMode(mode)
    localStorage.setItem(modeKey, mode)
    return nextTick()
  }
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()

  const bounds = button.getBoundingClientRect()
  const x = bounds.left + bounds.width / 2
  const y = bounds.top + bounds.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.style.setProperty('--reveal-origin', x + 'px ' + y + 'px')
  root.style.setProperty('--reveal-radius', Math.ceil(radius) + 'px')
  const transition = document.startViewTransition(apply)
  // 连点、窗口缩放或最小化可让浏览器跳过这一帧动画，主题仍正常生效。
  transition.ready.catch(() => {})
  const skip = () => transition.skipTransition()
  window.addEventListener('resize', skip, { once: true })
  document.addEventListener('visibilitychange', skip, { once: true })
  transition.finished.then(() => {
    window.removeEventListener('resize', skip)
    document.removeEventListener('visibilitychange', skip)
  })
}

applyAccent(localStorage.getItem(accentKey))
applyMode(localStorage.getItem(modeKey))
window.addEventListener('storage', event => {
  if (event.key === accentKey) applyAccent(event.newValue)
  if (event.key === modeKey) applyMode(event.newValue)
})
