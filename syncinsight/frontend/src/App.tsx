import Layout from './components/Layout'
import { setAuthToken } from './api/client'
import AppRoutes from './routes/index'
import { NavProvider } from './routes/NavProvider'

interface Props {
  /** 싱크인사이트 로그인 토큰. 있으면 API 요청에 Authorization: Bearer 로 붙는다 */
  authToken?: string | null
}

export default function App({ authToken }: Props) {
  // 화면들이 첫 요청을 보내기 전에 정해져 있어야 해서 그리는 중에 바로 넣는다 (같은 값이면 아무 일 없음)
  setAuthToken(authToken)
  return (
    <NavProvider>
      <Layout>
        <AppRoutes />
      </Layout>
    </NavProvider>
  )
}
