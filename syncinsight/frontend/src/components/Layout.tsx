import type { ReactNode } from 'react'
import { TabLink } from '../routes/NavProvider'
import { cx, ui } from '../ui'

const MENU = [
  { to: '/report', label: '예비군신고' },
  { to: '/defer', label: '연기신청서' },
  { to: '/statement', label: '개인사유서' },
  { to: '/verify', label: '서식 검증' },
  { to: '/guide', label: '가이드' },
]

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className={ui.app}>
      <header className={ui.header}>
        <div className={ui.headerInner}>
          <TabLink to="/" className={ui.brand}>학생예비군 도우미</TabLink>
          <nav className={ui.nav} aria-label="주요 메뉴">
            {MENU.map((m) => (
              <TabLink key={m.to} to={m.to} className={({ isActive }) => cx(ui.navLink, isActive && ui.navLinkActive)}>
                {m.label}
              </TabLink>
            ))}
          </nav>
        </div>
      </header>
      <main className={ui.main}>{children}</main>
      <footer className={ui.footer}>
        공식 서비스가 아니며, 최종 확인은 전자통지서·예비군홈페이지(yebigun1.mil.kr)에서 하세요.
        문의: 충남대학교 예비군연대 042-821-6121
      </footer>
    </div>
  )
}
