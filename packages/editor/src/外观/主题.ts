// ============================================================================
// 外观主题
//
// 所有界面颜色都走 CSS 变量（--cib-*），主题只负责给这些变量赋值。
// 这里集中登记全部颜色参数（颜色表），每种主题给出一套值；
// 用户还可以对任意一个颜色单独覆盖（覆盖优先级最高）。
// ============================================================================

/** 主题模式 */
export type 主题模式 = '浅色' | '深色' | '跟随系统';

/** 一组颜色：键是颜色表里的 id */
export type 配色方案 = Record<string, string>;

/** 用户对单个颜色的覆盖：id → 颜色 */
export type 颜色覆盖 = Record<string, string>;

/** 用户自定义外观 */
export interface 自定义外观 {
    /** 强调色的快捷入口（等价于覆盖 accent） */
    强调色: string;
    /** 是否自定义画布背景色（等价于覆盖 canvas-bg） */
    自定义画布背景: boolean;
    画布背景: string;
    /** 逐项覆盖：id → 颜色；未覆盖的用当前主题的默认值 */
    颜色覆盖: 颜色覆盖;
}

/** 颜色分组：用于设置界面分区展示 */
export type 颜色分组 = '顶栏' | '画布与积木栏' | '代码预览' | '面板与弹窗' | '状态与强调';

export interface 颜色参数 {
    id: string;
    /** 中文说明（界面按语言显示，缺省回退到这里） */
    名称: string;
    分组: 颜色分组;
    /** 是否支持透明度（rgba / #rrggbbaa） */
    允许透明?: boolean;
}

/**
 * 全部可主题化的颜色参数。
 * 新增颜色参数时只需在这里加一行，并给两套主题各补一个值即可。
 */
export const 颜色表: 颜色参数[] = [
    // ---------- 顶栏 ----------
    { id: 'topbar-bg', 名称: '顶栏背景', 分组: '顶栏' },
    { id: 'topbar-fg', 名称: '顶栏文字', 分组: '顶栏' },
    { id: 'topbar-border', 名称: '顶栏下边框', 分组: '顶栏' },
    { id: 'topbar-btn-border', 名称: '顶栏按钮边框', 分组: '顶栏' },
    { id: 'topbar-input-bg', 名称: '顶栏输入框背景', 分组: '顶栏' },

    // ---------- 画布与积木栏 ----------
    { id: 'canvas-bg', 名称: '画布背景', 分组: '画布与积木栏' },
    { id: 'grid-colour', 名称: '画布网格线', 分组: '画布与积木栏' },
    { id: 'toolbox-bg', 名称: '积木栏背景', 分组: '画布与积木栏', 允许透明: true },
    { id: 'toolbox-solid', 名称: '积木栏实色', 分组: '画布与积木栏' },
    { id: 'toolbox-fg', 名称: '积木栏文字', 分组: '画布与积木栏' },
    { id: 'toolbox-hover', 名称: '积木栏悬停', 分组: '画布与积木栏' },
    { id: 'toolbox-border', 名称: '积木栏边框', 分组: '画布与积木栏' },

    // ---------- 代码预览 ----------
    { id: 'preview-bg', 名称: '预览背景', 分组: '代码预览' },
    { id: 'preview-fg', 名称: '预览文字', 分组: '代码预览' },
    { id: 'preview-title', 名称: '预览标题', 分组: '代码预览' },

    // ---------- 面板与弹窗 ----------
    { id: 'panel-bg', 名称: '面板背景', 分组: '面板与弹窗' },
    { id: 'panel-fg', 名称: '面板文字', 分组: '面板与弹窗' },
    { id: 'panel-muted', 名称: '次要文字', 分组: '面板与弹窗' },
    { id: 'panel-border', 名称: '面板边框', 分组: '面板与弹窗' },
    { id: 'panel-hover', 名称: '面板悬停', 分组: '面板与弹窗' },
    { id: 'input-bg', 名称: '输入框背景', 分组: '面板与弹窗' },
    { id: 'input-fg', 名称: '输入框文字', 分组: '面板与弹窗' },
    { id: 'input-border', 名称: '输入框边框', 分组: '面板与弹窗' },
    { id: 'divider', 名称: '分隔线', 分组: '面板与弹窗' },
    { id: 'code-bg', 名称: '代码块背景', 分组: '面板与弹窗' },
    { id: 'overlay-bg', 名称: '遮罩层', 分组: '面板与弹窗', 允许透明: true },

    // ---------- 状态与强调 ----------
    { id: 'accent', 名称: '强调色', 分组: '状态与强调' },
    { id: 'accent-fg', 名称: '强调色上的文字', 分组: '状态与强调' },
    { id: 'error', 名称: '错误色', 分组: '状态与强调' },
    { id: 'error-bg', 名称: '错误背景', 分组: '状态与强调' },
    { id: 'error-border', 名称: '错误边框', 分组: '状态与强调' },
    { id: 'warning', 名称: '警告色', 分组: '状态与强调' },
    { id: 'warning-bg', 名称: '警告背景', 分组: '状态与强调' },
    { id: 'warning-border', 名称: '警告边框', 分组: '状态与强调' },
    { id: 'success', 名称: '成功色', 分组: '状态与强调' },
    { id: 'danger-strong', 名称: '错误面板标题', 分组: '状态与强调' },
    { id: 'warn-strong', 名称: '警告面板标题', 分组: '状态与强调' },
];

/** 按分组整理，便于设置界面渲染 */
export const 颜色分组顺序: 颜色分组[] = ['顶栏', '画布与积木栏', '代码预览', '面板与弹窗', '状态与强调'];

export function 取分组颜色(分组: 颜色分组): 颜色参数[] {
    return 颜色表.filter((c) => c.分组 === 分组);
}

/** 浅色主题（与旧版外观一致） */
export const 浅色配色: 配色方案 = {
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
};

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

/** 取某主题下某个颜色的默认值 */
export function 取默认色(id: string, 深色: boolean): string {
    const 配色 = 深色 ? 深色配色 : 浅色配色;
    return 配色[id] ?? '#000000';
}

/**
 * 生成最终生效的配色：主题默认值 + 用户逐项覆盖。
 * 强调色 / 画布背景这两个快捷入口也折算成对应 id 的覆盖，
 * 但显式覆盖（颜色覆盖 里写了同一个 id）优先级更高。
 */
export function 合并配色(深色: boolean, 自定义: 自定义外观): 配色方案 {
    const 基础 = deepCopy(深色 ? 深色配色 : 浅色配色);

    // 快捷项
    if (自定义.强调色) 基础['accent'] = 自定义.强调色;
    if (自定义.自定义画布背景 && 自定义.画布背景) 基础['canvas-bg'] = 自定义.画布背景;

    // 逐项覆盖
    for (const [id, 值] of Object.entries(自定义.颜色覆盖 ?? {})) {
        if (值) 基础[id] = 值;
    }

    // 强调色派生色始终跟随最终 accent
    return 基础;
}

const deepCopy = (o: 配色方案): 配色方案 => ({ ...o });

/** 把配色写进 :root 的 CSS 变量 */
export function 应用配色(配色: 配色方案, 模式: 'light' | 'dark'): void {
    const 根 = document.documentElement;
    for (const [键, 值] of Object.entries(配色)) {
        根.style.setProperty(`--cib-${键}`, 值);
    }
    根.style.setProperty('color-scheme', 模式);
    根.dataset.cibTheme = 模式;
}

/** 强调色派生：悬停色、浅底色、其上文字色 */
export function 应用强调色(强调: string): void {
    const 根 = document.documentElement;
    根.style.setProperty('--cib-accent', 强调);
    根.style.setProperty('--cib-accent-hover', 调光(强调, -14));
    根.style.setProperty('--cib-accent-soft', 加透明(强调, 0.18));
    // 没显式覆盖 accent-fg 时，按底色亮度自动选字色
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

/** 判断一个颜色写法是否合法（#rgb / #rrggbb / #rrggbbaa / rgb() / rgba()） */
export function 是合法颜色(值: string): boolean {
    const s = 值.trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return true;
    if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/.test(s)) return true;
    return false;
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
    const [r, g, b] = rgb.map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    const 亮度 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return 亮度 < 0.5;
}
