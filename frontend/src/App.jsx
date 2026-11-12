import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import PortalReport from './pages/PortalReport.jsx'
import Placeholder from './pages/Placeholder.jsx'
import Guide from './pages/Guide.jsx'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/report" element={<PortalReport />} />
        <Route path="/defer" element={<Placeholder title="연기신청서" reqs="FR-DF-01~06" />} />
        <Route path="/statement" element={<Placeholder title="개인사유서" reqs="FR-PS-01~04" />} />
        <Route path="/verify" element={<Placeholder title="서식 검증" reqs="FR-VF-01~07" />} />
        <Route path="/guide" element={<Guide />} />
        <Route path="*" element={<Placeholder title="없는 페이지" />} />
      </Routes>
    </Layout>
  )
}
