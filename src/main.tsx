import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import BoardPage from '@/components/board/board-page'
import { TooltipProvider } from '@/components/ui/tooltip'

// `?view=board` shows the board; anything else is the configurator.
const board = new URLSearchParams(location.search).get('view') === 'board'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>{board ? <BoardPage /> : <App />}</TooltipProvider>
  </StrictMode>,
)
