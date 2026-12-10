// Mantine のスタイル（ビルド済みの CSS）。コンポーネントごとに読み込むと依存する CSS の漏れが起きやすいため、全体を読み込む
import '@mantine/core/styles.css';
import { MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { theme } from './theme';

createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
        <MantineProvider theme={theme} forceColorScheme="light">
            <App />
        </MantineProvider>
    </StrictMode>,
);
