import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ConvexProvider, ConvexReactClient } from 'convex/react'
import { installChunkErrorRecovery, registerServiceWorker } from './utils/pwaRegister'
import { applyUiPreferences, getUiPreferences } from './utils/preferences'

applyUiPreferences(getUiPreferences())

// Provide your own VITE_CONVEX_URL when enabling cross-device cloud sync.
const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL || 'https://example.convex.cloud')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <App />
    </ConvexProvider>
  </StrictMode>,
)

// Register the offline service worker without blocking the app render.
installChunkErrorRecovery()
void registerServiceWorker()
