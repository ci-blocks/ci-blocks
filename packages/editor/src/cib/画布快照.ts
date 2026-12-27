/**
 * 画布快照的持久化。
 *
 * 目的：开发时 Vite 热更新会重建 React 组件、丢弃 useRef，导致画布上的积木消失；
 * 手动刷新页面（F5）同理。这里把画布序列化后存进 localStorage，
 * 组件重建时优先从内存读，内存没有就回落到 localStorage。
 */
const 键 = 'cib-canvas-snapshot';

/** 读取上次保存的画布快照；没有则返回 null */
export function 读画布快照(): unknown | null {
    try {
        const 原文 = localStorage.getItem(键);
        if (!原文) return null;
        return JSON.parse(原文);
    } catch {
        return null;
    }
}

/** 保存画布快照（序列化后的 Blockly 工作区） */
export function 存画布快照(快照: unknown): void {
    try {
        if (!快照) {
            localStorage.removeItem(键);
            return;
        }
        localStorage.setItem(键, JSON.stringify(快照));
    } catch {
        /* 隐私模式 / 存储满，忽略 */
    }
}

/** 清空画布快照（新建 / 导入图纸等场景） */
export function 清画布快照(): void {
    try {
        localStorage.removeItem(键);
    } catch {
        /* 忽略 */
    }
}
