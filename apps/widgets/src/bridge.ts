import { createGuest } from '@twf/frame-bridge';
import type { WidgetContract } from '@twf/widget-contract';

const configured = process.env.ALLOWED_PARENT_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** このページを埋め込める親ページ。設定がなければ同じ origin のページだけ */
export const allowedOrigins = configured.length > 0 ? configured : [window.location.origin];

export const bridge = createGuest<WidgetContract>({ allowedOrigins });
