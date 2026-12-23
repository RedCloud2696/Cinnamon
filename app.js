/* ============================================================
   Cinnamon — 笔记浏览前端逻辑
   NapCat 交互风格：平滑手风琴 · 可折叠侧栏 · 面包屑 · 双主题
   ============================================================ */

;(function () {
  'use strict'

  // --- DOM 引用 ---
  const treeEl      = document.getElementById('tree')
  const navScrollEl = document.getElementById('navScroll')
  const searchEl    = document.getElementById('searchInput')
  const sidebar     = document.getElementById('sidebar')
  const overlay     = document.getElementById('overlay')
  const menuBtn     = document.getElementById('menuBtn')
  const pdfViewer   = document.getElementById('pdfViewer')
  const breadcrumbs = document.getElementById('breadcrumbs')
  const btnDownload = document.getElementById('btnDownload')
  const btnPptx     = document.getElementById('btnPptx')
  const btnSldprt   = document.getElementById('btnSldprt')
  const prefaceNav  = document.getElementById('prefaceNav')
  const brandHome   = document.getElementById('brandHome')
  const sidebarGif  = document.getElementById('sidebarGif')
  const backToTop   = document.getElementById('backToTop')
  const themeToggle = document.getElementById('themeToggle')
  const themeIcon   = document.getElementById('themeIcon')
  const themeLabel  = document.getElementById('themeLabel')

  const STORAGE_THEME   = 'cinnamon-theme'
  const STORAGE_SIDEBAR = 'cinnamon-sidebar-open'

  // --- 状态 ---
  let noteTree      = []        // 完整的笔记树
  let aliases       = {}        // subjects.json: { 文件夹名: [别名1, 别名2] }
  let navGroups     = []        // subjects.json._groups: [[科目1, 科目2], [科目3, 科目4]]
  let activePath    = null      // 当前选中笔记的路径标识
  let expandedPaths = new Set() // 已展开的文件夹路径
  let prefaceVisible = false
  let meowCount     = 1
  let meowDone      = false

  // --- SVG 图标 ---
  const ICON_MOON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>'
  const ICON_SUN  = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>'

  // --- 主题管理（浅色：茶玫瑰×乌木 / 深色：珊瑚粉×深灰） ---
  function getTheme () {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  }

  function applyTheme (theme) {
    document.documentElement.setAttribute('data-theme', theme)
    try { localStorage.setItem(STORAGE_THEME, theme) } catch (e) {}
    if (themeIcon && themeLabel) {
      if (theme === 'dark') {
        themeIcon.innerHTML = ICON_SUN
        themeLabel.textContent = '浅色模式'
      } else {
        themeIcon.innerHTML = ICON_MOON
        themeLabel.textContent = '深色模式'
      }
    }
  }

  applyTheme(getTheme())

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      applyTheme(getTheme() === 'dark' ? 'light' : 'dark')
    })
  }

  // --- 书籍图标库（一级科目文件夹） ---
  const BOOK_ICONS = [
    '素材/书籍图标/《中古手记》.png',
    '素材/书籍图标/《二十二拾遗》.png',
    '素材/书籍图标/《仙人掌巨册》.png',
    '素材/书籍图标/《可疑的魔法书》.png',
    '素材/书籍图标/《史莱姆圣经》.png',
    '素材/书籍图标/《四叶草手册》.png',
    '素材/书籍图标/《奇迹之书》.png',
    '素材/书籍图标/《如何飞行》.png',
    '素材/书籍图标/《怪物图鉴学生版》.png',
    '素材/书籍图标/《星流蓝图》.png',
    '素材/书籍图标/《未完成的涂色书》.png',
    '素材/书籍图标/《未来学通论（Futuristic_Treatise）》.png',
    '素材/书籍图标/《浅论隐形墨水》.png',
    '素材/书籍图标/《海洋地图册》.png',
    '素材/书籍图标/《玄晦篇》.png',
    '素材/书籍图标/《神明之狂怒》.png',
    '素材/书籍图标/《蒙尘日记》.png',
    '素材/书籍图标/《衰变之书》.png',
    '素材/书籍图标/《论苹果》.png',
    '素材/书籍图标/《诡谲狂草》.png',
    '素材/书籍图标/《谶兆之书》.png',
    '素材/书籍图标/《酸性祈祷书》.png',
    '素材/书籍图标/《钓鱼大全》.png',
    '素材/书籍图标/《钨钢装配手册》.png',
    '素材/书籍图标/《魔法辞海》.png'
  ]
  const folderIcons = new Map()

  function assignIcons (tree) {
    const paths = []
    function walk (nodes) {
      for (const n of nodes) {
        if (n.type === 'folder') {
          paths.push(n.path || n.name)
          if (n.children) walk(n.children)
        }
      }
    }
    walk(tree)
    paths.sort()
    for (let i = 0; i < paths.length; i++) {
      folderIcons.set(paths[i], BOOK_ICONS[i % BOOK_ICONS.length])
    }
  }

  function getFolderIcon (path) {
    return folderIcons.get(path) || BOOK_ICONS[0]
  }

  // --- 节点唯一 key（与现有选中逻辑兼容） ---
  function getNodeActiveKey (node) {
    const hasKids = !!(node.children && node.children.length)
    return hasKids ? (node.one || node.pdf || null) : (node.pdf || node.one || null)
  }

  // --- 加载数据 ---
  async function loadData () {
    try {
      const [idxRes, subRes] = await Promise.all([
        fetch('notes-index.json?v=' + Date.now()),
        fetch('subjects.json?v=' + Date.now())
      ])
      if (!idxRes.ok) throw new Error('notes-index.json 加载失败')
      const idx = await idxRes.json()
      noteTree = idx.tree || []

      if (subRes.ok) {
        const sub = await subRes.json()
        aliases = sub.subjects || sub || {}
        navGroups = Array.isArray(sub._groups) ? sub._groups : []
      }
    } catch (err) {
      console.warn('数据加载失败:', err.message)
      noteTree = []
      aliases = {}
      navGroups = []
    }
    assignIcons(noteTree)
    renderTree()
  }

  // --- 搜索匹配 ---
  function matchesSearch (name, query) {
    if (!query) return true
    const q = query.toLowerCase().trim()
    if (!q) return true
    if (name.toLowerCase().includes(q)) return true
    const aliasList = aliases[name] || []
    return aliasList.some(a => a.toLowerCase().includes(q))
  }

  function nodeHasMatch (node, query) {
    if (!query) return true
    if (matchesSearch(node.name, query)) return true
    if (node.children) {
      return node.children.some(c => nodeHasMatch(c, query))
    }
    return false
  }

  // 按 subjects.json._groups 将顶层科目分成若干数组（不加标题/不折叠，仅做视觉分隔）
  function bucketTopNodes (nodes) {
    if (!navGroups.length) return [nodes]
    const nodeMap = new Map(nodes.map(n => [n.name, n]))
    const used = new Set()
    const buckets = []

    navGroups.forEach(group => {
      if (!Array.isArray(group)) return
      const items = []
      group.forEach(name => {
        if (nodeMap.has(name) && !used.has(name)) {
          items.push(nodeMap.get(name))
          used.add(name)
        }
      })
      if (items.length) buckets.push(items)
    })

    const rest = nodes.filter(n => !used.has(n.name))
    if (rest.length) buckets.push(rest)
    return buckets
  }

  // --- 渲染树（配合平滑手风琴 + 组间细分割线） ---
  function renderTree (query) {
    query = (query !== undefined ? query : searchEl.value || '').trim()
    treeEl.innerHTML = ''

    if (!noteTree.length) {
      treeEl.innerHTML = '<div class="tree-empty">暂无笔记<br><small>在 notes/ 目录下添加笔记后自动出现</small></div>'
      return
    }

    const buckets = bucketTopNodes(noteTree)
    const renderedBuckets = []

    buckets.forEach(groupNodes => {
      const els = []
      groupNodes.forEach(node => {
        const el = renderNode(node, 0, query, [])
        if (el) els.push(el)
      })
      if (els.length) renderedBuckets.push(els)
    })

    if (!renderedBuckets.length) {
      treeEl.innerHTML = '<div class="tree-empty">没有匹配的结果</div>'
      updateActiveStates()
      return
    }

    renderedBuckets.forEach((els, idx) => {
      if (idx > 0) {
        const divider = document.createElement('div')
        divider.className = 'tree-divider'
        divider.setAttribute('role', 'separator')
        treeEl.appendChild(divider)
      }
      els.forEach(el => treeEl.appendChild(el))
    })

    updateActiveStates()
  }

  function renderNode (node, depth, query, ancestors) {
    if (!nodeHasMatch(node, query)) return null

    const isFolder     = node.type === 'folder'
    const hasKids      = !!(node.children && node.children.length)
    const isExpandable = isFolder || hasKids
    const path         = node.path || node.name
    const isExpanded   = expandedPaths.has(path)
    const activeKey    = getNodeActiveKey(node)

    const wrapper = document.createElement('div')
    wrapper.className = 'tree-node'
    wrapper.dataset.path = path

    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'tree-row ' + (isExpandable ? 'is-folder' : 'is-leaf')
    if (isExpanded && isExpandable) row.classList.add('is-expanded')
    row.dataset.path = path
    if (activeKey) row.dataset.activeKey = activeKey

    // 起始图标：一级目录保留书籍图标
    if (depth === 0 && isFolder) {
      const icon = document.createElement('img')
      icon.className = 'book-icon'
      icon.src = getFolderIcon(path)
      icon.alt = ''
      row.appendChild(icon)
    }

    // 标签文本
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = node.name
    if (hasKids && node.one) {
      const tag = document.createElement('span')
      tag.className = 'tag-main'
      tag.textContent = '主笔记'
      label.appendChild(tag)
    }
    row.appendChild(label)

    // 尾端指示器（对齐 NapCat menus.tsx）：可展开用圆头几何折角，叶子用胶囊点
    if (isExpandable) {
      const chevron = document.createElement('span')
      chevron.className = 'chevron'
      chevron.setAttribute('aria-hidden', 'true')
      row.appendChild(chevron)
    } else {
      const dot = document.createElement('span')
      dot.className = 'nav-dot'
      dot.setAttribute('aria-hidden', 'true')
      row.appendChild(dot)
    }

    // 子节点容器（始终挂在 DOM，利用 height 过渡实现丝滑手风琴）
    let kidsPanel = null
    if (isExpandable) {
      kidsPanel = document.createElement('div')
      kidsPanel.className = 'tree-children'
      const nextAncestors = [...ancestors, node.name]
      node.children.forEach(child => {
        const childEl = renderNode(child, depth + 1, query, nextAncestors)
        if (childEl) kidsPanel.appendChild(childEl)
      })
      if (isExpanded) {
        kidsPanel.style.height = 'auto'
        kidsPanel.style.opacity = '1'
      } else {
        kidsPanel.style.height = '0px'
        kidsPanel.style.opacity = '0'
      }
    }

    row.addEventListener('click', (e) => {
      e.stopPropagation()
      if (isExpandable && kidsPanel) {
        toggleFolderSmooth(path, row, kidsPanel)
      }
      if (node.pdf || node.one) {
        selectNote(node, ancestors)
        if (isMobile()) closeMobileSidebar()
      }
    })

    wrapper.appendChild(row)
    if (kidsPanel) wrapper.appendChild(kidsPanel)
    return wrapper
  }

  // --- 平滑手风琴展开/收起（scrollHeight 驱动） ---
  function toggleFolderSmooth (path, row, panel) {
    const willExpand = !expandedPaths.has(path)

    // 先取消上一次过渡结束回调
    if (panel._onTransitionEnd) {
      panel.removeEventListener('transitionend', panel._onTransitionEnd)
      panel._onTransitionEnd = null
    }

    if (willExpand) {
      expandedPaths.add(path)
      row.classList.add('is-expanded')

      panel.style.height = '0px'
      panel.style.opacity = '0'
      // 强制回流以触发 CSS 过渡
      void panel.offsetHeight
      panel.style.height = panel.scrollHeight + 'px'
      panel.style.opacity = '1'

      const onEnd = (ev) => {
        if (ev.propertyName !== 'height') return
        if (expandedPaths.has(path)) {
          panel.style.height = 'auto'
        }
        panel.removeEventListener('transitionend', onEnd)
        panel._onTransitionEnd = null
      }
      panel._onTransitionEnd = onEnd
      panel.addEventListener('transitionend', onEnd)
    } else {
      expandedPaths.delete(path)
      row.classList.remove('is-expanded')

      // 从 auto 切到精确像素高度再收起至 0
      panel.style.height = panel.scrollHeight + 'px'
      panel.style.opacity = '1'
      void panel.offsetHeight
      panel.style.height = '0px'
      panel.style.opacity = '0'
    }
  }

  // --- 原地更新选中高亮状态（不破坏手风琴 DOM） ---
  function updateActiveStates () {
    const rows = treeEl.querySelectorAll('.tree-row')
    rows.forEach(r => {
      const key = r.dataset.activeKey
      r.classList.toggle('active', !!(activePath && key === activePath))
    })
    if (prefaceNav) {
      prefaceNav.classList.toggle('active', !activePath && prefaceVisible)
    }
  }

  // --- 面包屑更新（带滑入淡出动效） ---
  function renderWelcomeTitle (text) {
    breadcrumbs.innerHTML = ''
    const span = document.createElement('span')
    span.className = 'note-title'
    span.id = 'noteTitle'
    span.textContent = text
    span.style.cursor = 'pointer'
    span.addEventListener('click', handleMeowClick)
    breadcrumbs.appendChild(span)
  }

  function renderBreadcrumbs (ancestors, currentName) {
    breadcrumbs.innerHTML = ''
    ancestors.forEach((seg) => {
      const crumb = document.createElement('span')
      crumb.className = 'crumb'
      crumb.textContent = seg
      breadcrumbs.appendChild(crumb)

      const sep = document.createElement('span')
      sep.className = 'crumb-sep'
      sep.textContent = '/'
      sep.setAttribute('aria-hidden', 'true')
      breadcrumbs.appendChild(sep)
    })

    const cur = document.createElement('span')
    cur.className = 'crumb-current'
    cur.id = 'noteTitle'
    cur.textContent = currentName
    breadcrumbs.appendChild(cur)
  }

  // --- 欢迎区 HTML ---
  const WELCOME_HTML = `
    <div class="welcome-placeholder" id="welcomeArea">
      <div class="welcome-inner">
        <div class="welcome-brand">
          欢迎来到红云irch的肉桂卷~
        </div>
        <div class="welcome-divider"></div>
        <div class="welcome-preface">
          <p><strong>温馨提示：</strong>Cinnamon 支持以下两种笔记格式，请按需选择</p>

          <p class="format-compare">
            <span class="format-tag pdf">.pdf</span>
            支持<strong>在线预览</strong>，但由 .one 导出，清晰度和排版略逊于原文件
          </p>
          <p class="format-compare">
            <span class="format-tag one">.one</span>
            需要 <strong>OneNote</strong> 打开，不支持在线预览，但<strong>更清晰、可自由编辑删改</strong>
          </p>

          <p>请读者自行取舍喵~</p>

          <p>仓库名字灵感来自 <span class="inline-accent">「索琳肉桂卷」</span>——索琳肉桂卷（Cinnamon Rollyn）是 Terraria 众神之怒 MOD 中的一种食物，食用后，会给予玩家饱如巨星增益，可看作酒足饭饱增益的更强版本。</p>

          <p>做笔记分享的初衷很简单：督促自己抓紧复习，给散漫的日子挂一个无形的 ddl。没人催你，但你知道这里还有东西没整理完。</p>

          <p>我把笔记放在这里，是想给后来的同学铺一段不那么崎岖的路，也给自己挂一个温柔的催促：该复习了。更是对匆忙的大学生活的一个记录——日子过得太快，有些东西不趁热记下来，转眼就忘了。</p>

          <p>帮你期末补天的，也许是我的一份笔记，也许是其他前辈的资料——但说到底，是那个认真坐下来复习的你自己。</p>

          <p class="preface-quote">「在这众神之怒中，总有人要成为你的超级巨星。」——索琳</p>
        </div>

        <p class="welcome-counter">
          <span id="busuanzi_container_site_uv">被 <span id="busuanzi_value_site_uv"></span> 人浏览过</span>
        </p>
      </div>
    </div>`

  // --- 恢复欢迎区 ---
  function resetToWelcome () {
    activePath = null
    meowCount  = 1
    meowDone   = false
    renderWelcomeTitle('欢迎喵')
    btnDownload.style.display = 'none'
    if (btnPptx) btnPptx.style.display = 'none'
    if (btnSldprt) btnSldprt.style.display = 'none'
    if (sidebarGif) sidebarGif.style.display = 'none'
    pdfViewer.innerHTML = WELCOME_HTML
    setPrefaceVisible(false)
    updateActiveStates()
  }

  function togglePreface () {
    setPrefaceVisible(!prefaceVisible)
  }

  function setPrefaceVisible (show) {
    prefaceVisible = show
    const area = document.getElementById('welcomeArea')
    if (area) {
      const panel = area.querySelector('.welcome-inner')
      if (panel) panel.style.display = show ? '' : 'none'
    }
    updateActiveStates()
  }

  // --- 选中笔记 ---
  function selectNote (node, ancestors) {
    activePath = getNodeActiveKey(node)
    prefaceVisible = false
    renderBreadcrumbs(ancestors || [], node.name)

    if (node.one) {
      btnDownload.style.display = 'inline-flex'
      btnDownload.href = node.one
      btnDownload.download = node.name + '.one'
    } else {
      btnDownload.style.display = 'none'
    }

    if (node.pptx && btnPptx) {
      btnPptx.style.display = 'inline-flex'
      btnPptx.href = node.pptx
      btnPptx.download = node.name + '.pptx'
    } else if (btnPptx) {
      btnPptx.style.display = 'none'
    }

    if (node.sldprt && btnSldprt) {
      btnSldprt.style.display = 'inline-flex'
      btnSldprt.href = node.sldprt
      btnSldprt.download = node.name + '.sldprt'
    } else if (btnSldprt) {
      btnSldprt.style.display = 'none'
    }

    if (node.pdf) {
      pdfViewer.innerHTML = `<iframe src="${node.pdf}#toolbar=1&navpanes=0"
        title="${node.name}" allowfullscreen></iframe>`
    } else {
      pdfViewer.innerHTML = `
        <div class="welcome-placeholder">
          <p>该笔记没有 PDF 文件<br><small style="opacity:.7;">请使用右上角按钮下载原件</small></p>
        </div>`
    }

    updateActiveStates()
  }

  // --- 搜索 ---
  let searchTimer = null
  searchEl.addEventListener('input', function () {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      const q = this.value.trim()
      if (q) autoExpandMatching(q)
      renderTree(q)
    }, 180)
  })

  function autoExpandMatching (query) {
    if (!query) return
    function walk (node) {
      const path = node.path || node.name
      if (node.children && node.children.length && nodeHasMatch(node, query)) {
        expandedPaths.add(path)
        node.children.forEach(walk)
      }
    }
    noteTree.forEach(walk)
  }

  // --- 侧边栏折叠（桌面端记忆状态）与移动端抽屉 ---
  function isMobile () {
    return window.innerWidth <= 768
  }

  function restoreDesktopSidebar () {
    try {
      const saved = localStorage.getItem(STORAGE_SIDEBAR)
      if (saved === 'false') {
        sidebar.classList.add('collapsed')
      }
    } catch (e) {}
  }

  function openMobileSidebar () {
    sidebar.classList.add('open')
    overlay.classList.add('show')
  }

  function closeMobileSidebar () {
    sidebar.classList.remove('open')
    overlay.classList.remove('show')
  }

  function toggleSidebar () {
    if (isMobile()) {
      sidebar.classList.contains('open') ? closeMobileSidebar() : openMobileSidebar()
    } else {
      const willCollapse = !sidebar.classList.contains('collapsed')
      sidebar.classList.toggle('collapsed', willCollapse)
      try { localStorage.setItem(STORAGE_SIDEBAR, String(!willCollapse)) } catch (e) {}
    }
  }

  restoreDesktopSidebar()
  menuBtn.addEventListener('click', toggleSidebar)
  overlay.addEventListener('click', closeMobileSidebar)

  // 返回顶部
  if (navScrollEl) {
    navScrollEl.addEventListener('scroll', () => {
      backToTop.classList.toggle('visible', navScrollEl.scrollTop > 180)
    })
    backToTop.addEventListener('click', () => {
      navScrollEl.scrollTo({ top: 0, behavior: 'smooth' })
    })
  }

  // --- 键盘快捷键 ---
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (isMobile() && !sidebar.classList.contains('open')) openMobileSidebar()
      if (!isMobile() && sidebar.classList.contains('collapsed')) toggleSidebar()
      searchEl.focus()
    }
    if (e.key === 'Escape') {
      closeMobileSidebar()
      searchEl.blur()
    }
  })

  // --- 肉桂卷雨彩蛋 ---
  function cinnamonRain () {
    const ICON = '素材/索琳肉桂卷.png'
    const COUNT = 22
    const container = document.createElement('div')
    container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9998;overflow:hidden;'

    for (let i = 0; i < COUNT; i++) {
      const roll = document.createElement('img')
      roll.src = ICON
      const size = 18 + Math.random() * 24
      const left = Math.random() * 100
      const delay = Math.random() * 1.5
      const duration = 2.5 + Math.random() * 3
      roll.style.cssText = `
        position:absolute; top:-40px; left:${left}%;
        width:${size}px; height:${size}px; opacity:0.88;
        animation: cinnamon-fall ${duration}s ${delay}s linear forwards;
      `
      container.appendChild(roll)
    }
    document.body.appendChild(container)
    setTimeout(() => container.remove(), 6000)
  }

  ;(function () {
    const sheet = document.createElement('style')
    sheet.textContent = `
      @keyframes cinnamon-fall {
        0%   { transform: translateY(0) rotate(0deg); opacity: 0.9; }
        100% { transform: translateY(105vh) rotate(240deg); opacity: 0; }
      }
    `
    document.head.appendChild(sheet)
  })()

  // --- 欢迎喵彩蛋 ---
  function handleMeowClick () {
    if (activePath || meowDone) return
    const titleEl = document.getElementById('noteTitle')
    if (!titleEl) return
    if (meowCount < 30) {
      meowCount++
      titleEl.textContent = '欢迎' + '喵'.repeat(meowCount)
    } else {
      titleEl.textContent = '小猫哈气！'
      meowDone = true
      if (sidebarGif) sidebarGif.style.display = ''
      cinnamonRain()
    }
  }

  // --- 启动 ---
  prefaceNav.addEventListener('click', function () {
    if (activePath) {
      resetToWelcome()
      setPrefaceVisible(true)
    } else {
      togglePreface()
    }
    if (isMobile()) closeMobileSidebar()
  })

  if (brandHome) {
    brandHome.addEventListener('click', () => {
      resetToWelcome()
      if (isMobile()) closeMobileSidebar()
    })
  }

  // 初始绑定标题彩蛋点击
  const initTitle = document.getElementById('noteTitle')
  if (initTitle) {
    initTitle.style.cursor = 'pointer'
    initTitle.addEventListener('click', handleMeowClick)
  }

  loadData()

})()
