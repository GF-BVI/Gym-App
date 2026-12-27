import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/700.css';
import './style.css';
import { App } from './App';
import { Rescue } from './ui/Safety';

createRoot(document.getElementById('root')!).render(<StrictMode><Rescue><App /></Rescue></StrictMode>);

// Ask Android not to clear training data when storage runs low.
void navigator.storage?.persist?.().catch(() => {});
