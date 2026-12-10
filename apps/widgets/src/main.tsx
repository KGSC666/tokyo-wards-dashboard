import { isChartKind } from '@twf/widget-contract';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './style.css';

const kind = new URLSearchParams(window.location.search).get('chart');
const root = createRoot(document.getElementById('root') as HTMLElement);

root.render(
    <StrictMode>
        {isChartKind(kind) ? (
            <App kind={kind} />
        ) : (
            <p className="empty">chart パラメータが不正です（trend / ranking / foreign / change）</p>
        )}
    </StrictMode>,
);
