import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Loader2, AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react'
import api from '../api/client'

function getErrorDetail(error) {
  const detail = error.response?.data?.detail
  return typeof detail === 'string' ? detail : Array.isArray(detail) ? 'Check the information you entered and try again.' : ''
}

export default function Auth({ initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode) // 'login' | 'signup' | 'verify'
  const [form, setForm] = useState({ username: '', email: '', password: '' })
  const [verifyEmail, setVerifyEmail] = useState(() => new URLSearchParams(window.location.search).get('email') || '')
  const [verifyCode, setVerifyCode] = useState('')
  const [error, setError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')
  const [unverifiedEmail, setUnverifiedEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  const navigate = useNavigate()
  const location = useLocation()

  // Cooldown timer for resend verification
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000)
      return () => clearTimeout(timer)
    }
  }, [cooldown])

  const params = new URLSearchParams(location.search)
  const verificationToken = mode === 'verify' ? params.get('token') : null

  const handle = e => setForm({ ...form, [e.target.name]: e.target.value })

  const submitAuth = async (e) => {
    if (e) e.preventDefault()
    setError('')
    setInfoMessage('')
    setUnverifiedEmail('')

    if (!form.email || !form.password) {
      setError('Please fill in all required fields.')
      return
    }
    if (mode === 'signup' && !form.username) {
      setError('Username is required for signup.')
      return
    }

    setLoading(true)
    try {
      if (mode === 'signup') {
        const { data } = await api.post('/auth/signup', {
          username: form.username,
          email: form.email,
          password: form.password
        })

        setVerifyEmail(data.email || form.email)
        setMode('verify')
        setInfoMessage('Verification code sent! Please check your email inbox.')
      } else {
        // Mode is login
        const { data } = await api.post('/auth/login', {
          email: form.email,
          password: form.password
        })

        localStorage.setItem('cipher_token', data.token)
        localStorage.setItem('cipher_user', data.username)
        navigate('/', { replace: true })
      }
    } catch (err) {
      const status = err.response?.status
      const msg = getErrorDetail(err) || 'Authentication failed. Please verify your credentials.'

      if (mode === 'signup' && status === 503) {
        setVerifyEmail(form.email)
        setMode('verify')
        setError(msg)
      } else if (status === 403) {
        // Email not verified yet
        setUnverifiedEmail(form.email)
        setError('Your email has not been verified yet.')
      } else if (status === 429) {
        setError("Rate limit exceeded: Too many attempts. Please wait a moment before trying again.")
      } else {
        setError(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  const submitCodeVerify = async (e) => {
    if (e) e.preventDefault()
    setError('')
    setInfoMessage('')

    const codeClean = verifyCode.trim()
    if (!verificationToken && !/^\d{6}$/.test(codeClean)) {
      setError('Please enter the 6-digit verification code.')
      return
    }

    setLoading(true)
    try {
      const { data } = await api.post('/auth/verify', verificationToken
        ? { token: verificationToken }
        : { email: verifyEmail, code: codeClean })

      localStorage.setItem('cipher_token', data.token)
      localStorage.setItem('cipher_user', data.username)
      navigate('/', { replace: true })
    } catch (err) {
      setError(getErrorDetail(err) || 'Invalid or expired verification code.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    const targetEmail = verifyEmail || unverifiedEmail || form.email
    if (!targetEmail) {
      setError('Please enter your email to resend verification code.')
      return
    }

    setResending(true)
    setError('')
    try {
      const { data } = await api.post('/auth/resend-verification', { email: targetEmail })
      setInfoMessage(data.message || 'Verification code resent. Please check your inbox.')
      setCooldown(60)
      if (data.status !== 'already_verified' && mode !== 'verify') {
        setVerifyEmail(targetEmail)
        setMode('verify')
      }
    } catch (err) {
      if (err.response?.status === 429) {
        setError("Too many resend requests. Please wait a few minutes before trying again.")
      } else {
        setError(getErrorDetail(err) || 'Failed to resend verification email.')
      }
    } finally {
      setResending(false)
    }
  }

  return (
    <main className="auth-page" style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logoHeader}>
          <span className="wordmark"><span aria-hidden="true">C</span> Cipher</span>
          <h1 style={styles.title}>
            {mode === 'verify' ? 'Verify your email' : mode === 'login' ? 'Sign in' : 'Create an account'}
          </h1>
          {mode === 'verify' && <p style={styles.subtitle}>
            {verificationToken ? 'Confirm your email to finish creating your account.' :
              verifyEmail ? `Enter the 6-digit code sent to ${verifyEmail}.` : 'Enter your email and verification code.'}
          </p>}
        </div>

        {/* Tab Switcher (Only visible for Login / Signup) */}
        {mode !== 'verify' && (
          <div style={styles.tabs}>
            <button 
              type="button"
              disabled={loading}
              aria-pressed={mode === 'login'}
              onClick={() => navigate('/login')}
              style={{ ...styles.tab, ...(mode === 'login' ? styles.tabActive : {}) }}
            >
              Sign in
            </button>
            <button 
              type="button"
              disabled={loading}
              aria-pressed={mode === 'signup'}
              onClick={() => navigate('/signup')}
              style={{ ...styles.tab, ...(mode === 'signup' ? styles.tabActive : {}) }}
            >
              Sign up
            </button>
          </div>
        )}

        {/* Verification View */}
        {mode === 'verify' ? (
          <form onSubmit={submitCodeVerify} style={styles.form}>
            {!verificationToken && <>
            <div style={styles.inputGroup}>
              <label htmlFor="verify-email" style={styles.label}>Email Address</label>
              <input id="verify-email" autoComplete="email"
                value={verifyEmail}
                onChange={e => setVerifyEmail(e.target.value)}
                placeholder="user@example.com"
                style={styles.input}
                type="email"
                required
              />
            </div>

            <div style={styles.inputGroup}>
              <label htmlFor="verify-code" style={styles.label}>6-Digit Verification Code</label>
              <input id="verify-code" inputMode="numeric" autoComplete="one-time-code"
                value={verifyCode}
                onChange={e => setVerifyCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}

                style={styles.codeInput}
                maxLength={6}
                autoFocus
                required
              />
            </div>

            </>}

            {infoMessage && (
              <div role="status" style={styles.infoAlert}>
                <CheckCircle2 size={15} color="#10b981" style={{ flexShrink: 0 }} />
                <span>{infoMessage}</span>
              </div>
            )}

            {error && (
              <div role="alert" style={styles.errorAlert}>
                <AlertCircle size={15} color="#ef4444" style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={loading} style={styles.btn}>
              {loading ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Verify & Continue'}
            </button>

            {verificationToken && <button type="button" style={styles.backBtn} onClick={() => navigate(verifyEmail ? `/verify?email=${encodeURIComponent(verifyEmail)}` : '/verify')}>Use a verification code</button>}
            <div style={styles.verifyActions}>
              <button 
                type="button" 
                onClick={handleResend} 
                disabled={resending || cooldown > 0} 
                style={styles.resendBtn}
              >
                {resending ? 'Sending...' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend verification email'}
              </button>

              <button 
                type="button" 
                onClick={() => { if (initialMode === 'verify') navigate('/login'); else { setMode(initialMode); setError(''); setInfoMessage('') } }}
                style={styles.backBtn}
              >
                <ArrowLeft size={14} /> Back
              </button>
            </div>
          </form>
        ) : (
          /* Login / Signup View */
          <form onSubmit={submitAuth} style={styles.form}>
            {mode === 'signup' && (
              <div style={styles.inputGroup}>
                <label htmlFor="username" style={styles.label}>Username</label>
                <input id="username" autoComplete="username" maxLength={50}
                  name="username" 
                  placeholder="johndoe" 
                  value={form.username}
                  onChange={handle} 
                  style={styles.input} 
                  required
                />
              </div>
            )}

            <div style={styles.inputGroup}>
              <label htmlFor="email" style={styles.label}>Email address</label>
              <input id="email" autoComplete="email"
                name="email" 
                placeholder="name@example.com" 
                value={form.email}
                onChange={handle} 
                style={styles.input} 
                type="email" 
                required
              />
            </div>

            <div style={styles.inputGroup}>
              <label htmlFor="password" style={styles.label}>Password</label>
              <input id="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 8 : undefined}
                name="password" 

                value={form.password}
                onChange={handle} 
                style={styles.input} 
                type="password"
                required
              />
            </div>

            {error && (
              <div role="alert" style={styles.errorAlert}>
                <AlertCircle size={15} color="#ef4444" style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Unverified prompt if user attempts login before verifying */}
            {unverifiedEmail && (
              <div style={styles.unverifiedBanner}>
                <div style={styles.unverifiedText}>
                  Please verify your email before signing in.
                </div>
                <div style={styles.unverifiedButtons}>
                  <button 
                    type="button" 
                    onClick={() => {
                      setVerifyEmail(unverifiedEmail)
                      setMode('verify')
                      setError('')
                    }} 
                    style={styles.unverifiedActionBtn}
                  >
                    Enter 6-digit code
                  </button>
                  <button 
                    type="button" 
                    onClick={handleResend} 
                    disabled={resending || cooldown > 0} 
                    style={styles.unverifiedResendBtn}
                  >
                    {resending ? 'Sending...' : cooldown > 0 ? `Wait ${cooldown}s` : 'Resend email'}
                  </button>
                </div>
              </div>
            )}

            <button type="submit" disabled={loading} style={styles.btn}>
              {loading ? (
                <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
              ) : mode === 'login' ? (
                'Sign in'
              ) : (
                'Create account'
              )}
            </button>
          </form>
        )}


      </div>
    </main>
  )
}

const styles = {
  page: {
    minHeight: '100dvh',
    width: '100%',
    backgroundColor: 'var(--bg-base)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: 'var(--bg-surface)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 10,
    padding: '36px 32px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center'
  },
  logoHeader: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    width: '100%',
    marginBottom: 22
  },
  title: {
    fontSize: 22,
    fontWeight: 700,
    color: '#f8fafc',
    letterSpacing: '-0.02em',
    marginBottom: 6
  },
  subtitle: {
    fontSize: 13,
    color: 'var(--text-secondary)',
    lineHeight: 1.4,
    maxWidth: 320
  },
  tabs: {
    display: 'flex',
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 8,
    padding: 3,
    marginBottom: 20
  },
  tab: {
    flex: 1,
    padding: '8px 0',
    background: 'none',
    border: 'none',
    color: 'var(--text-secondary)',
    fontSize: 13,
    fontWeight: 500,
    borderRadius: 6,
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  tabActive: {
    backgroundColor: 'var(--bg-user-bubble)',
    color: '#ffffff',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)'
  },
  form: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: 16
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6
  },
  label: {
    fontSize: 12,
    fontWeight: 500,
    color: '#e2e8f0'
  },
  input: {
    width: '100%',
    padding: '10px 14px',
    borderRadius: 8,
    backgroundColor: '#0f111a',
    border: '1px solid var(--border-medium)',
    color: '#f8fafc',
    fontSize: 14,
    outline: 'none',
    transition: 'border-color 0.15s ease'
  },
  codeInput: {
    width: '100%',
    padding: '12px 14px',
    borderRadius: 8,
    backgroundColor: '#0f111a',
    border: '1px solid var(--accent-border)',
    color: '#a5b4fc',
    fontSize: 22,
    fontWeight: 700,
    letterSpacing: '8px',
    textAlign: 'center',
    outline: 'none'
  },
  errorAlert: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 12px',
    borderRadius: 8,
    backgroundColor: 'var(--danger-subtle)',
    border: '1px solid rgba(239, 68, 68, 0.3)',
    color: '#fca5a5',
    fontSize: 13,
    lineHeight: 1.4
  },
  infoAlert: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 12px',
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    border: '1px solid rgba(16, 185, 129, 0.25)',
    color: '#6ee7b7',
    fontSize: 13,
    lineHeight: 1.4
  },
  unverifiedBanner: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    border: '1px solid rgba(245, 158, 11, 0.3)',
    borderRadius: 8,
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8
  },
  unverifiedText: {
    fontSize: 12,
    color: '#fcd34d'
  },
  unverifiedButtons: {
    display: 'flex',
    gap: 8
  },
  unverifiedActionBtn: {
    flex: 1,
    padding: '6px 10px',
    borderRadius: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    border: '1px solid rgba(245, 158, 11, 0.4)',
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer'
  },
  unverifiedResendBtn: {
    padding: '6px 10px',
    borderRadius: 6,
    backgroundColor: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    color: 'var(--text-secondary)',
    fontSize: 12,
    cursor: 'pointer'
  },
  btn: {
    width: '100%',
    padding: '11px 0',
    borderRadius: 8,
    backgroundColor: 'var(--accent)',
    border: 'none',
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 500,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    transition: 'background-color 0.15s ease'
  },
  verifyActions: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    marginTop: 8
  },
  resendBtn: {
    background: 'none',
    border: 'none',
    color: '#818cf8',
    fontSize: 13,
    cursor: 'pointer',
    textDecoration: 'underline',
    textUnderlineOffset: 3
  },
  backBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--text-muted)',
    fontSize: 12,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 6
  },
}
