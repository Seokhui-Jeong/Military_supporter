import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { NavContext, isTab, parseTarget, tabFromHash, tabHash, useNav, type NavLocation } from './nav'

const LAST_TAB = 'yebigun.tab'   // 새로고침해도 보던 탭 유지 (이 브라우저 탭 창에만, 개인정보 아님)

function firstLocation(): NavLocation {
  // 링크를 새 탭으로 열었으면(#defer) 그 화면, 아니면 이 창에서 마지막으로 보던 화면, 없으면 홈
  const fromHash = typeof location !== 'undefined' ? tabFromHash(location.hash) : null
  if (fromHash) return parseTarget(fromHash)
  try {
    const saved = sessionStorage.getItem(LAST_TAB)
    if (saved && isTab(saved)) return parseTarget(saved)
  } catch { /* 저장소 막힘: 홈에서 시작 */ }
  return parseTarget('/')
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState<NavLocation>(firstLocation)
  const top = useRef<HTMLDivElement>(null)

  const go = useCallback((to: string) => {
    const next = parseTarget(to)
    setLoc(next)
    try { sessionStorage.setItem(LAST_TAB, next.path) } catch { /* 무시 */ }
    // 도구 위쪽이 화면 밖이면 도구 맨 위로 (위젯으로 들어가도 바깥 페이지 맨 위로 튀지 않게)
    if (!next.anchor && top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: 'start' })
  }, [])
  // 주소 끝의 #defer 같은 이름은 이 도구 탭 이름일 때만 읽고, 읽은 뒤에는 지운다 (새로고침하면 마지막 탭으로)
  useEffect(() => {
    const fromHash = () => {
      const tab = tabFromHash(location.hash)
      if (!tab) return
      history.replaceState(history.state, '', location.pathname + location.search)
      go(tab)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [go])
  const clearParams = useCallback(() => setLoc((l) => (l.params.size ? { ...l, params: new URLSearchParams() } : l)), [])
  const value = useMemo(() => ({ ...loc, go, clearParams }), [loc, go, clearParams])

  return (
    <NavContext.Provider value={value}>
      <div ref={top}>{children}</div>
    </NavContext.Provider>
  )
}

/** 탭 이동 링크. 모양은 예전 <Link>/<NavLink>와 같게 <a>로 그린다 (Ctrl·가운데 클릭은 새 탭으로 그 화면) */
export function TabLink({ to, className, children }: {
  to: string
  className?: string | ((s: { isActive: boolean }) => string)
  children: ReactNode
}) {
  const nav = useNav()
  const { path } = parseTarget(to)
  const isActive = nav.path === path
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    nav.go(to)
  }
  return (
    <a href={tabHash(path)} onClick={onClick} aria-current={isActive ? 'page' : undefined}
      className={typeof className === 'function' ? className({ isActive }) : className}>
      {children}
    </a>
  )
}
