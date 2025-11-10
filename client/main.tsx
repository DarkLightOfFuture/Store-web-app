import { BrowserRouter as Router } from "react-router-dom"
import { createRoot } from 'react-dom/client'
import { AppContextProvider, } from "./contexts/context"
import { Approve } from "./components/approve"
import { MessagePanel } from "./components/messagePanel"
import './style.css'
import { App } from './app'

createRoot(document.getElementById('root')!).render(
    <Router>
        <AppContextProvider>
            <App />
            <Approve />
            <MessagePanel />
        </AppContextProvider>
    </Router>
)
