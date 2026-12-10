// ============================================================================
// 外观主题
//
// 所有界面颜色都走 CSS 变量（--cib-*），主题只负责给这些变量赋值。
// 这样切换主题不需要改动任何组件代码。
// ============================================================================

/** 主题模式 */
export type 主题模式 = '浅色' | '深色' | '跟随系统';

/** 用户可自定义的外观 */
export interface 自定义外观 {
    /** 强调色（按钮、选中态），#rrggbb */
    强调色: string;
    /** 是否自定义画布背景色 */
    自定义画布背景: boolean;
    画布背景: string;
}

/** 浅色主题（与旧版外观一致） */
const 浅色源 = {
    'topbar-bg': '#425466',
    'topbar-fg': '#ffffff',
    'topbar-border': '#3a454f',
    'topbar-btn-border': '#4a5f75',
    'topbar-input-bg': '#1a252f',

    'canvas-bg': '#ffffff',
    'toolbox-bg': '#ddddddbf',
    'toolbox-solid': '#dddddd',
    'toolbox-fg': '#333333',
    'toolbox-hover': '#ffffff',
    'toolbox-border': '#dddddd',
    'grid-colour': '#bbbbbb',

    'preview-bg': '#1e1e1e',
    'preview-fg': '#dddddd',
    'preview-title': '#ffffff',

    'panel-bg': '#ffffff',
    'panel-fg': '#222222',
    'panel-muted': '#666666',
    'panel-border': '#cccccc',
    'panel-hover': '#f0f0f0',
    'input-bg': '#ffffff',
    'input-fg': '#222222',
    'input-border': '#cccccc',
    divider: '#eeeeee',
    'code-bg': '#f7f7f7',

    error: '#c0392b',
    'error-bg': '#fdf2f0',
    'error-border': '#f0c8c0',
    warning: '#d68910',
    'warning-bg': '#fdf6e3',
    'warning-border': '#f0d9a0',
    success: '#27ae60',
    'danger-strong': '#7b241c',
    'warn-strong': '#7e5109',

    accent: '#425466',
    'accent-fg': '#ffffff',

    'overlay-bg': 'rgba(0,0,0,0.4)',
} as const;

/** 一套配色：键就是 CSS 变量名（不含 --cib- 前缀） */
export type 配色方案 = { [K in keyof typeof 浅色源]: string };

export const 浅色配色: 配色方案 = 浅色源;

/** 深色主题 */
export const 深色配色: 配色方案 = {
    'topbar-bg': '#1b222c',
    'topbar-fg': '#e6edf3',
    'topbar-border': '#2b3440',
    'topbar-btn-border': '#3a4553',
    'topbar-input-bg': '#0f141a',

    'canvas-bg': '#1a1f26',
    'toolbox-bg': '#232a34e6',
    'toolbox-solid': '#232a34',
    'toolbox-fg': '#c9d1d9',
    'toolbox-hover': '#2f3742',
    'toolbox-border': '#2b3440',
    'grid-colour': '#3a4350',

    'preview-bg': '#0f1318',
    'preview-fg': '#c9d1d9',
    'preview-title': '#e6edf3',

    'panel-bg': '#1e242c',
    'panel-fg': '#c9d1d9',
    'panel-muted': '#8b949e',
    'panel-border': '#30363d',
    'panel-hover': '#2a313a',
    'input-bg': '#12171d',
    'input-fg': '#e6edf3',
    'input-border': '#30363d',
    divider: '#2b3440',
    'code-bg': '#161b22',

    error: '#ff7b72',
    'error-bg': '#2d1b1b',
    'error-border': '#5c2b28',
    warning: '#d29922',
    'warning-bg': '#2b2414',
    'warning-border': '#5a4a1d',
    success: '#3fb950',
    'danger-strong': '#6e2a26',
    'warn-strong': '#5c4a17',

    accent: '#3d6aa2',
    'accent-fg': '#ffffff',

    'overlay-bg': 'rgba(0,0,0,0.6)',
};

/** 把配色写进 :root 的 CSS 变量 */
export function 应用配色(配色: 配色方案, 模式: 'light' | 'dark'): void {
    const 根 = document.documentElement;
    for (const [键, 值] of Object.entries(配色)) {
        根.style.setProperty(`--cib-${键}`, 值);
    }
    根.style.setProperty('color-scheme', 模式);
    根.dataset.cibTheme = 模式;
}

/** 强调色由用户自定义：派生悬停色与浅底色，保证对比度 */
export function 应用强调色(强调: string): void {
    const 根 = document.documentElement;
    根.style.setProperty('--cib-accent', 强调);
    根.style.setProperty('--cib-accent-hover', 调光(强调, -14));
    根.style.setProperty('--cib-accent-soft', 加透明(强调, 0.18));
    根.style.setProperty('--cib-accent-fg', 用白字(强调) ? '#ffffff' : '#1b1b1b');
}

/** 判断系统当前是否深色 */
export function 系统是深色(): boolean {
    try {
        return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
        return false;
    }
}

/** 读当前主题的 CSS 变量值（Blockly 需要具体颜色，不接受 var()） */
export function 读颜色(变量名: string, 回退: string): string {
    try {
        const 值 = getComputedStyle(document.documentElement).getPropertyValue(`--cib-${变量名}`).trim();
        return 值 || 回退;
    } catch {
        return 回退;
    }
}

// ---------- 颜色小工具 ----------

function 解析hex(hex: string): [number, number, number] | null {
    const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** delta 为百分比：负值变暗，正值变亮 */
function 调光(hex: string, delta: number): string {
    const rgb = 解析hex(hex);
    if (!rgb) return hex;
    const 调 = (v: number) => Math.max(0, Math.min(255, Math.round(v + (delta / 100) * 255)));
    return `rgb(${调(rgb[0])}, ${调(rgb[1])}, ${调(rgb[2])})`;
}

function 加透明(hex: string, alpha: number): string {
    const rgb = 解析hex(hex);
    if (!rgb) return hex;
    return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/** 根据背景亮度决定用白字还是黑字 */
function 用白字(hex: string): boolean {
    const rgb = 解析hex(hex);
    if (!rgb) return true;
    // 相对亮度公式（sRGB）
    const [r, g, b] = rgb.map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    const 亮度 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return 亮度 < 0.5;
}
