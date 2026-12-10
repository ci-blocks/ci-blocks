import { create } from 'zustand';
import {
    应用配色,
    应用强调色,
    浅色配色,
    深色配色,
    系统是深色,
    type 主题模式,
    type 自定义外观,
} from '../外观/主题';

// ============================================================================
// 外观状态：主题模式 + 自定义强调色/画布色，持久化到 localStorage
// ============================================================================

const 存储键 = 'cib-appearance';

interface 持久化外观 {
    模式: 主题模式;
    自定义: 自定义外观;
}

const 默认自定义: 自定义外观 = {
    强调色: '#425466',
    自定义画布背景: false,
    画布背景: '#ffffff',
};

function 读取持久化(): 持久化外观 {
    try {
        const 原文 = localStorage.getItem(存储键);
        if (!原文) return { 模式: '跟随系统', 自定义: 默认自定义 };
        const 数据 = JSON.parse(原文) as Partial<持久化外观>;
        return {
            模式: 数据.模式 ?? '跟随系统',
            自定义: { ...默认自定义, ...(数据.自定义 ?? {}) },
        };
    } catch {
        return { 模式: '跟随系统', 自定义: 默认自定义 };
    }
}

function 写入持久化(数据: 持久化外观) {
    try {
        localStorage.setItem(存储键, JSON.stringify(数据));
    } catch {
        /* 隐私模式等场景写不进去，忽略 */
    }
}

interface 外观状态 {
    模式: 主题模式;
    自定义: 自定义外观;
    /** 当前实际生效的是不是深色 */
    当前是深色: boolean;
    设置模式: (m: 主题模式) => void;
    设置自定义: (补丁: Partial<自定义外观>) => void;
    恢复默认: () => void;
    /** 重新计算并应用（系统主题变化时调用） */
    刷新: () => void;
}

function 计算深色(模式: 主题模式): boolean {
    if (模式 === '深色') return true;
    if (模式 === '浅色') return false;
    return 系统是深色();
}

function 应用(模式: 主题模式, 自定义: 自定义外观): boolean {
    const 深色 = 计算深色(模式);
    const 基础 = 深色 ? 深色配色 : 浅色配色;

    // 自定义画布背景只在用户显式开启时覆盖主题的默认值
    const 配色 = 自定义.自定义画布背景
        ? { ...基础, 'canvas-bg': 自定义.画布背景 }
        : 基础;

    应用配色(配色, 深色 ? 'dark' : 'light');
    应用强调色(自定义.强调色);
    return 深色;
}

export const use外观 = create<外观状态>((set, get) => {
    const 初始 = 读取持久化();

    return {
        模式: 初始.模式,
        自定义: 初始.自定义,
        当前是深色: 计算深色(初始.模式),

        设置模式: (模式) => {
            const 自定义 = get().自定义;
            const 深色 = 应用(模式, 自定义);
            写入持久化({ 模式, 自定义 });
            set({ 模式, 当前是深色: 深色 });
        },

        设置自定义: (补丁) => {
            const 自定义 = { ...get().自定义, ...补丁 };
            const 深色 = 应用(get().模式, 自定义);
            写入持久化({ 模式: get().模式, 自定义 });
            set({ 自定义, 当前是深色: 深色 });
        },

        恢复默认: () => {
            const 深色 = 应用('跟随系统', 默认自定义);
            写入持久化({ 模式: '跟随系统', 自定义: 默认自定义 });
            set({ 模式: '跟随系统', 自定义: 默认自定义, 当前是深色: 深色 });
        },

        刷新: () => {
            const 深色 = 应用(get().模式, get().自定义);
            set({ 当前是深色: 深色 });
        },
    };
});

/** 在应用启动时调用一次：应用主题并监听系统主题变化 */
export function 初始化外观(): () => void {
    const 状态 = use外观.getState();
    应用(状态.模式, 状态.自定义);

    let 媒体: MediaQueryList | null = null;
    const 处理 = () => {
        // 只有「跟随系统」需要响应系统变化
        if (use外观.getState().模式 === '跟随系统') use外观.getState().刷新();
    };
    try {
        媒体 = window.matchMedia('(prefers-color-scheme: dark)');
        媒体.addEventListener?.('change', 处理);
    } catch {
        /* 老浏览器忽略 */
    }

    return () => {
        try {
            媒体?.removeEventListener?.('change', 处理);
        } catch {}
    };
}
