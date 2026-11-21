import { Route, Routes } from 'react-router-dom'
import Home from '../pages/Home.jsx'
import PortalReport from '../pages/PortalReport.jsx'
import Placeholder from '../pages/Placeholder.jsx'
import Guide from '../pages/Guide.jsx'
import Defer from '../pages/Defer.jsx'
import Statement from '../pages/Statement.jsx'
import Verify from '../pages/Verify.jsx'

/** 화면 경로 목록. 싱크인사이트 반영(F4) 때 한 화면 안 탭 전환으로 바뀐다 */
const ROUTES = [
  { path: '/', element: <Home /> },
  { path: '/report', element: <PortalReport /> },
  { path: '/defer', element: <Defer /> },
  { path: '/statement', element: <Statement /> },
  { path: '/verify', element: <Verify /> },
  { path: '/guide', element: <Guide /> },
]

export default function AppRoutes() {
  return (
    <Routes>
      {ROUTES.map((r) => <Route key={r.path} path={r.path} element={r.element} />)}
      <Route path="*" element={<Placeholder title="없는 페이지" />} />
    </Routes>
  )
}
