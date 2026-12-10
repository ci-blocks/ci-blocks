import { describe, it, expect, beforeEach } from 'vitest';
import {
    浅色配色,
    深色配色,
    应用强调色,
    应用配色,
    系统是深色,
} from './主题';

/** 简易 matchMedia 桩，用来测试「跟随系统」 */
function 模拟系统深色(深色: boolean) {
    (globalThis as any).window = (globalThis as any).window ?? {};
    (globalThis as any).window.matchMedia = (q: string) => ({
        matches: 深色 && q.includes('dark'),
        addEventListener: () => {},
        removeEventListener: () => {},
    });
}

describe('主题配色', () => {
    beforeEach(() => {
        document.documentElement.removeAttribute('data-cib-theme');
        document.documentElement.removeAttribute('style');
    });

    it('浅色与深色拥有完全相同的变量集合', () => {
        expect(Object.keys(浅色配色).sort()).toEqual(Object.keys(深色配色).sort());
    });

    it('浅色画布是白色，深色画布是深色', () => {
        expect(浅色配色['canvas-bg']).toBe('#ffffff');
        expect(深色配色['canvas-bg']).not.toBe('#ffffff');
    });

    it('所有色值都是合法的颜色写法', () => {
        const 合法 = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.%]+\))$/;
        for (const [键, 值] of Object.entries({ ...浅色配色, ...深色配色 })) {
            expect(合法.test(值), `${键} = ${值}`).toBe(true);
        }
    });

    it('应用配色会写入 CSS 变量并标记模式', () => {
        应用配色(深色配色, 'dark');
        const 根 = document.documentElement;
        expect(根.dataset.cibTheme).toBe('dark');
        expect(根.style.getPropertyValue('--cib-canvas-bg').trim()).toBe(深色配色['canvas-bg']);
        expect(根.style.getPropertyValue('--cib-topbar-bg').trim()).toBe(深色配色['topbar-bg']);
    });

    it('强调色会派生出悬停色与浅底色', () => {
        应用强调色('#E91E63');
        const 根 = document.documentElement;
        expect(根.style.getPropertyValue('--cib-accent')).toBe('#E91E63');
        expect(根.style.getPropertyValue('--cib-accent-hover')).toMatch(/^rgb\(/);
        expect(根.style.getPropertyValue('--cib-accent-soft')).toMatch(/^rgba\(/);
    });

    it('浅强调色自动配黑字，深强调色自动配白字', () => {
        应用强调色('#ffffff');
        expect(document.documentElement.style.getPropertyValue('--cib-accent-fg')).toBe('#1b1b1b');
        应用强调色('#000000');
        expect(document.documentElement.style.getPropertyValue('--cib-accent-fg')).toBe('#ffffff');
    });

    it('跟随系统：读到系统深色设置', () => {
        模拟系统深色(true);
        expect(系统是深色()).toBe(true);
        模拟系统深色(false);
        expect(系统是深色()).toBe(false);
    });
});
