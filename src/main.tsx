import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { Hud } from './hud/Hud';
import { ehHud } from './desktop';

createRoot(document.getElementById('root')!).render(<StrictMode>{ehHud() ? <Hud /> : <App />}</StrictMode>);
