import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import PortalReport from './pages/PortalReport.jsx'
import Placeholder from './pages/Placeholder.jsx'
import Guide from './pages/Guide.jsx'
import Defer from './pages/Defer.jsx'
import Statement from './pages/Statement.jsx'
import Verify from './pages/Verify.jsx'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/report" element={<PortalReport />} />
        <Route path="/defer" element={<Defer />} />
        <Route path="/statement" element={<Statement />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="*" element={<Placeholder title="없는 페이지" />} />
      </Routes>
    </Layout>
  )
}
