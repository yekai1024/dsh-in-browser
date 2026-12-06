/**
 * Adds the "DSH Web" entry to the sidebar footer: opens DSH in a browser.
 * The entry follows the shared footer lane's capacity contract.
 */

window.__ModuleLoader__.load({
  id: 'dsh-in-browser',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-in-browser'
    const OPEN_ROUTE = '/dsh-in-browser/open'
    const STYLE_ID = 'dsh-in-browser-style'

    const dictionaries = {
      zh: {
        'entry.label': 'DSH Web',
        'entry.tooltip': '浏览器打开 DSH',
        'state.failed': '打开失败',
        'state.unavailable': 'DSH 尚未就绪',
      },
      en: {
        'entry.label': 'DSH Web',
        'entry.tooltip': 'Open DSH in browser',
        'state.failed': 'Could not open',
        'state.unavailable': 'DSH not ready',
      },
    }

    const CSS = `
.osib-entry{box-sizing:border-box;flex:none;width:36px;min-width:36px;display:block;margin:4px 2px}
.osib-entry .osib-button{box-sizing:border-box;width:36px;height:36px;min-height:36px;display:flex;align-items:center;justify-content:center;gap:0;padding:0;border:0;border-radius:var(--dsw-radius-md,12px);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}
.osib-entry .osib-button:hover{background:var(--dsw-alias-interactive-bg-hover)}
.osib-entry .osib-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.osib-entry .osib-button:disabled{opacity:.45;cursor:default}
.osib-entry.isWide{flex:0 1 auto;width:fit-content;min-width:36px;max-width:100%;height:42px}
.osib-entry.isWide .osib-button{width:auto;max-width:100%;min-width:0;height:42px;justify-content:flex-start;gap:var(--dsh-sidebar-label-gap,6px);padding:0 calc(var(--dsh-sidebar-row-padding,12px) - var(--dsh-sidebar-paint-inset,3px));border-inline:var(--dsh-sidebar-paint-inset,3px) solid transparent;background-clip:padding-box;font-size:14px;line-height:22px;text-align:start}
.osib-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.osib-icon{box-sizing:border-box;width:16px;height:16px;flex:0 0 16px;color:currentColor;display:block}
`

    /** Install the keyed stylesheet, replacing it on re-registration. */
    function installStyles() {
      const doc = globalThis.document
      if (doc === undefined) return () => {}
      const existing = doc.getElementById(STYLE_ID)
      if (existing !== null) existing.remove()
      const node = doc.createElement('style')
      node.id = STYLE_ID
      node.textContent = CSS
      doc.head.appendChild(node)
      return () => node.remove()
    }

    /** Browser window with an address bar, in the host's 16×16 stroke style. */
    function WebIcon() {
      return h('svg', {
        className: 'osib-icon',
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      }, [
        // Window frame.
        h('rect', { key: 'frame', x: 1.5, y: 2.5, width: 13, height: 11, rx: 1.5 }),
        // Address bar divider.
        h('path', { key: 'divider', d: 'M1.5 5.5H14.5' }),
        // URL line inside the address bar.
        h('path', { key: 'url', d: 'M4 4H10.5' }),
      ])
    }

    /** Show the label only when the footer lane is wide and not wrapping. */
    function useLabelled(wide) {
      const [form, setForm] = React.useState(wide ? 'label' : 'icon')
      const [node, setNode] = React.useState(null)

      React.useEffect(() => {
        if (!wide) {
          setForm('icon')
          return undefined
        }
        if (node === null) {
          setForm('label')
          return undefined
        }
        const doc = globalThis.document
        if (doc === undefined || typeof globalThis.getComputedStyle !== 'function') {
          setForm('label')
          return undefined
        }

        let disposed = false
        const sync = () => {
          if (disposed) return
          // Walk up to the row that actually lays the seats out.
          let probe = node
          let row = null
          while (probe !== null && probe.parentElement != null) {
            const parent = probe.parentElement
            const style = globalThis.getComputedStyle(parent)
            if (style.display === 'contents') { probe = parent; continue }
            if (style.display !== 'flex' && style.display !== 'inline-flex') {
              if (parent.children.length === 1) { probe = parent; continue }
              row = null
              break
            }
            row = parent
            const lane = style.flexDirection.startsWith('row')
            const wrapped = style.flexWrap !== 'nowrap'
            // A wrapping or non-lane row cannot promise label room.
            setForm(lane && !wrapped ? 'label' : 'icon')
            return
          }
          if (row === null) setForm('label')
        }

        sync()
        const resize = typeof globalThis.ResizeObserver === 'function'
          ? new globalThis.ResizeObserver(sync)
          : null
        const row = node.parentElement
        if (resize !== null && row !== null) { resize.observe(row); resize.observe(node) }
        const mutation = typeof globalThis.MutationObserver === 'function'
          ? new globalThis.MutationObserver(sync)
          : null
        if (mutation !== null && row !== null) {
          mutation.observe(row, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] })
        }
        globalThis.addEventListener?.('resize', sync)
        return () => {
          disposed = true
          resize?.disconnect()
          mutation?.disconnect()
          globalThis.removeEventListener?.('resize', sync)
        }
      }, [wide, node])

      return [setNode, form]
    }

    function FooterEntry(props) {
      const { wide, t } = props
      const [attach, form] = useLabelled(wide)
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)
      const timer = React.useRef(null)

      React.useEffect(() => () => {
        if (timer.current !== null) clearTimeout(timer.current)
      }, [])

      const flash = (text) => {
        setNote(text)
        if (timer.current !== null) clearTimeout(timer.current)
        timer.current = setTimeout(() => setNote(null), 2600)
      }

      const onClick = async () => {
        if (busy) return
        setBusy(true)
        try {
          const response = await fetch(OPEN_ROUTE, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: '{}',
          })
          if (response.ok) return // the new window is its own feedback
          let code
          try {
            const payload = await response.json()
            code = typeof payload?.code === 'string' ? payload.code : undefined
          } catch { /* keep the generic message */ }
          flash(code === 'unavailable' ? t('state.unavailable') : t('state.failed'))
        } catch {
          flash(t('state.failed'))
        } finally {
          setBusy(false)
        }
      }

      const labelled = form === 'label'
      const tooltip = note ?? t('entry.tooltip')

      return h('span', {
        ref: attach,
        className: labelled ? 'osib-entry isWide' : 'osib-entry isRail',
      }, h('button', {
        type: 'button',
        className: 'osib-button',
        'aria-label': t('entry.label'),
        title: tooltip,
        onClick,
        disabled: busy,
      }, [
        h(WebIcon, { key: 'icon' }),
        labelled ? h('span', { key: 'label', className: 'osib-label' }, t('entry.label')) : null,
      ]))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => installStyles(), 'dsh-in-browser: stylesheet')
        ctx.effect(
          () => ctx.locale.register(NS, dictionaries),
          'dsh-in-browser: dictionaries',
        )

        // Footer seat, to the right of Remote.
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'dsh-in-browser',
          order: 10,
          locale: NS,
        }, FooterEntry))
      },
    }
  },
})
