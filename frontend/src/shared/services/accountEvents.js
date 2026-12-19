export const ACCOUNT_CHANGED = 'edulearn:account-changed'
export const BEFORE_ACCOUNT_LOGOUT = 'edulearn:before-account-logout'
export const ACCOUNT_LOGOUT_FAILED = 'edulearn:account-logout-failed'
export const notifyAccountChanged = () => window.dispatchEvent(new Event(ACCOUNT_CHANGED))
