import { Link } from 'react-router-dom'
import BrandLink from '../../shared/components/navigation/BrandLink'
import PageBack from '../../shared/components/navigation/PageBack'
import SystemState from '../../shared/components/ui/SystemState'

export default function SystemPage({ variant, title, description, returnTo, retry, backTo = '/', backLabel, children }) {
  const actions = variant !== 'loading' && (
    <>
      {returnTo && <Link className="ui-button ui-button--primary" to={`/login?${new URLSearchParams({ returnTo })}`}>Đăng nhập</Link>}
      {retry && <button type="button" className="ui-button ui-button--primary" onClick={retry}>Thử tải lại</button>}
      <PageBack to={backTo} label={backLabel} />
    </>
  )

  return (
    <div className="system-page">
      <header className="system-page-header"><BrandLink /></header>
      <main className="system-page-main">
        <SystemState page variant={variant} title={title} description={description} actions={actions}>
          {children}
        </SystemState>
      </main>
    </div>
  )
}
