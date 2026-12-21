import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { Tooltip } from 'radix-ui'
import '@fontsource-variable/geist'
import './styles/app.css'
import './styles/refinement.css'
import './styles/motion.css'
import './styles/menus.css'
import './styles/shared-controls.css'
import { LoadBoundary } from './app/LoadBoundary'
import { menuGap } from './components/menuPlacement'
import { App } from './app/App'

document.documentElement.style.setProperty('--menu-gap', menuGap + 'px')

createRoot(document.getElementById('root')!).render(
  <HashRouter>
    <Tooltip.Provider delayDuration={420}>
      <LoadBoundary>
        <App />
      </LoadBoundary>
    </Tooltip.Provider>
  </HashRouter>,
)
