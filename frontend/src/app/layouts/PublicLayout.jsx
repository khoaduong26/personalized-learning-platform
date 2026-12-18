import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { HomeHeader, HomeFooter } from '../../features/home'
import { getProfile } from '../../features/profile/services/profileApi'
import { ACCOUNT_CHANGED } from '../../shared/services/accountEvents'
import './public-layout.css'

export default function PublicLayout() {
  const [user, setUser] = useState(null)
  const [sessionState, setSessionState] = useState('checking')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let controller
    function refresh() {
      controller?.abort()
      setSessionState('checking')
      const request = new AbortController()
      controller = request
      getProfile(request.signal).then(profile => {
        if (!request.signal.aborted) { setUser(profile); setSessionState('ready') }
      }).catch(error => {
        if (request.signal.aborted) return
        if (error.status === 401) { setUser(null); setSessionState('ready') }
        else setSessionState('error')
      })
    }
    refresh()
    window.addEventListener(ACCOUNT_CHANGED, refresh)
    return () => {
      controller?.abort()
      window.removeEventListener(ACCOUNT_CHANGED, refresh)
    }
  }, [revision])

  return (
    <div className="learning-home public-layout">
      <HomeHeader user={user} onLogout={() => setUser(null)} publicShell sessionState={sessionState}
        onRetrySession={() => setRevision(value => value + 1)} />
      <Outlet context={user} />
      <HomeFooter user={user} />
    </div>
  )
}
