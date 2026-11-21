// 화면 전환 상태: 주소(URL)를 바꾸지 않고 한 화면 안에서 탭을 바꾼다.
// 싱크인사이트에서 위젯이든 routePath(/tools/yebigun-helper) 페이지든 같은 코드로 돌게 하려고 react-router를 쓰지 않는다.
// 이동 목적지는 예전 주소 모양 그대로 쓴다: '/defer?type=BASIC&date=2026-04-07', '/guide#schedule'
import { createContext, useContext } from 'react'

export const TAB_PATHS = ['/', '/report', '/defer', '/statement', '/verify', '/guide'] as const
export type TabPath = (typeof TAB_PATHS)[number]
export const isTab = (p: string): p is TabPath => (TAB_PATHS as readonly string[]).includes(p)

export interface NavLocation {
  /** '/defer' 같은 탭 이름 (없는 탭이면 그 문자열 그대로) */
  path: string
  /** ?type=…&date=… 부분 (연기신청서 날짜 넘기기) */
  params: URLSearchParams
  /** #schedule 부분 (그 칸으로 스크롤) */
  anchor: string
}

/** '/defer?type=BASIC&date=2026-04-07#x' → {path, params, anchor} */
export function parseTarget(to: string): NavLocation {
  const [rest, anchor = ''] = to.split('#')
  const [path, query = ''] = rest.split('?')
  return { path: path || '/', params: new URLSearchParams(query), anchor }
}

/** 탭 이름 ↔ 링크의 href (#defer). 새 탭으로 열었을 때 그 화면에서 시작하려고 쓴다 */
export const tabHash = (path: string): string => `#${path.slice(1) || 'home'}`
export function tabFromHash(hash: string): TabPath | null {
  const name = hash.replace(/^#/, '')
  const path = name === 'home' ? '/' : `/${name}`
  return name && isTab(path) ? path : null
}

export interface Nav extends NavLocation {
  go: (to: string) => void
  /** 넘겨받은 params를 다 쓴 뒤 지운다 (다시 그릴 때 또 적용되지 않게) */
  clearParams: () => void
}
export const NavContext = createContext<Nav | null>(null)

export function useNav(): Nav {
  const nav = useContext(NavContext)
  if (!nav) throw new Error('useNav는 <NavProvider> 안에서만 쓸 수 있어요.')
  return nav
}
