import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError, ServiceDown } from './api/client'
import { signedOut } from './auth'
import { ToastProvider } from './components/ui/toast'
import { TooltipProvider } from './components/ui/tooltip'
import App from './App'
// the fonts, served with the app rather than fetched from Google: no
// request leaves for another site, and a network that blocks Google's
// fonts shows the same page
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/ibm-plex-mono/600.css'
import './index.css'

// A 401 from any call means the session ended (signed out, or expired):
// back to the sign-in page.
const onError = (e: unknown) => {
  if (e instanceof ApiError && e.status === 401) signedOut(queryClient)
}

// Three tries more, as TanStack Query has it, but none when nothing answers:
// that is said at once.
const retry = (failures: number, e: Error) => !(e instanceof ServiceDown) && failures < 3

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError: (e, _v, _c, m) => { if (m.options.mutationKey?.[0] !== 'login') onError(e) } }),
  defaultOptions: { queries: { staleTime: 10_000, retry, refetchOnWindowFocus: false } },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ToastProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ToastProvider>
      </TooltipProvider>
    </QueryClientProvider>
  </React.StrictMode>,
)
