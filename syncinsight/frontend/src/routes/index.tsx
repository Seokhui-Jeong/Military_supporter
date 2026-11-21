import type { ComponentType } from 'react'
import Home from '../pages/Home'
import PortalReport from '../pages/PortalReport'
import Placeholder from '../pages/Placeholder'
import Guide from '../pages/Guide'
import Defer from '../pages/Defer'
import Statement from '../pages/Statement'
import Verify from '../pages/Verify'
import { isTab, useNav, type TabPath } from './nav'

/** 탭 목록. 주소는 바꾸지 않는다 (routes/nav.ts) */
const TABS: Record<TabPath, ComponentType> = {
  '/': Home,
  '/report': PortalReport,
  '/defer': Defer,
  '/statement': Statement,
  '/verify': Verify,
  '/guide': Guide,
}

/** 지금 탭의 화면 */
export default function AppRoutes() {
  const { path } = useNav()
  if (!isTab(path)) return <Placeholder title="없는 페이지" />
  const Page = TABS[path]
  return <Page />
}
