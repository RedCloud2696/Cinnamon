// 首页和留言关闭页共用主题偏好。
;(function () {
  'use strict'
  const root = document.documentElement
  const button = document.getElementById('themeToggle')
  const label = document.getElementById('themeLabel')
  function applyTheme (theme) {
    root.dataset.theme = theme
    label.textContent = theme === 'dark' ? '浅色模式' : '深色模式'
    try { localStorage.setItem('cinnamon-theme', theme) } catch (e) {}
  }
  applyTheme(root.dataset.theme === 'dark' ? 'dark' : 'light')

  button.addEventListener('click', async () => {
    if (root.classList.contains('switching')) return
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    root.classList.add('switching')
    try {
      if (reduce || !document.startViewTransition || !CSS.supports('clip-path', 'circle(1px)')) {
        applyTheme(next)
        return
      }
      const rect = button.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      root.style.setProperty('--origin', `${x}px ${y}px`)
      root.style.setProperty('--radius', `${Math.ceil(radius)}px`)
      const transition = document.startViewTransition(() => applyTheme(next))
      await transition.ready
      await transition.finished
    } catch (e) {
      if (root.dataset.theme !== next) applyTheme(next)
    } finally {
      // 先提交新颜色，再恢复组件的 hover 过渡。
      void root.offsetWidth
      root.classList.remove('switching')
      root.style.removeProperty('--origin')
      root.style.removeProperty('--radius')
    }
  })
})()
