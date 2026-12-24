import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Auth from './pages/Auth'

function AuthRoute({ mode }) {
  const { pathname, search } = useLocation()
  return <Auth key={pathname + search} initialMode={mode} />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthRoute mode="login" />} />
        <Route path="/signup" element={<AuthRoute mode="signup" />} />
        <Route path="/verify" element={<AuthRoute mode="verify" />} />
        <Route path="/" element={<Home />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
