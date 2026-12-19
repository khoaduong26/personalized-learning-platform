import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import App from '../App'

// A data router also supports blocking navigation while an exercise has unsaved answers.
const router = createBrowserRouter([{ path: '/*', element: <App /> }])

export default function AppProviders() {
  return <RouterProvider router={router} />
}
