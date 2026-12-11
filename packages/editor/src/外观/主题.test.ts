import { describe, it, expect, beforeEach } from 'vitest';
import {
    浅色配色,
    深色配色,
    颜色表,
    合并配色,
    应用强调色,
    应用配色,
    是合法颜色,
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

describe('全部颜色参数可自定义', () => {
    const 空自定义 = {
        强调色: '',
        自定义画布背景: false,
        画布背景: '',
        颜色覆盖: {} as Record<string, string>,
    };

    it('颜色表里每个参数在两套主题里都有默认值', () => {
        for (const 参数 of 颜色表) {
            expect(浅色配色[参数.id], `浅色缺 ${参数.id}`).toBeTruthy();
            expect(深色配色[参数.id], `深色缺 ${参数.id}`).toBeTruthy();
        }
    });

    it('颜色表没有重复 id', () => {
        const ids = 颜色表.map((p) => p.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('默认情况下配色等于主题默认值', () => {
        const 结果 = 合并配色(false, 空自定义);
        expect(结果['topbar-bg']).toBe(浅色配色['topbar-bg']);
        expect(结果['canvas-bg']).toBe(浅色配色['canvas-bg']);
    });

    it('可以覆盖任意一个颜色', () => {
        const 结果 = 合并配色(false, {
            ...空自定义,
            颜色覆盖: { 'topbar-bg': '#8B0000', 'grid-colour': 'rgba(255,0,0,0.4)' },
        });
        expect(结果['topbar-bg']).toBe('#8B0000');
        expect(结果['grid-colour']).toBe('rgba(255,0,0,0.4)');
        // 其余保持主题默认
        expect(结果['preview-bg']).toBe(浅色配色['preview-bg']);
    });

    it('深色主题下的覆盖各自独立', () => {
        const 覆盖 = { 颜色覆盖: { 'topbar-bg': '#8B0000' } };
        const 浅 = 合并配色(false, { ...空自定义, ...覆盖 });
        const 深 = 合并配色(true, { ...空自定义, ...覆盖 });
        expect(浅['topbar-bg']).toBe('#8B0000');
        expect(深['topbar-bg']).toBe('#8B0000');
        expect(浅['canvas-bg']).not.toBe(深['canvas-bg']);
    });

    it('显式覆盖 accent 时优先于快捷强调色', () => {
        const 结果 = 合并配色(false, {
            强调色: '#2F80ED',
            自定义画布背景: false,
            画布背景: '',
            颜色覆盖: { accent: '#E91E63' },
        });
        expect(结果['accent']).toBe('#E91E63');
    });

    it('空字符串覆盖不会破坏主题默认值', () => {
        const 结果 = 合并配色(false, {
            ...空自定义,
            颜色覆盖: { 'topbar-bg': '' },
        });
        expect(结果['topbar-bg']).toBe(浅色配色['topbar-bg']);
    });

    it('颜色合法性校验支持 hex / 8 位 hex / rgba', () => {
        expect(是合法颜色('#ffffff')).toBe(true);
        expect(是合法颜色('#fff')).toBe(true);
        expect(是合法颜色('#ddddddbf')).toBe(true);
        expect(是合法颜色('rgba(0,0,0,0.4)')).toBe(true);
        expect(是合法颜色('rgb(10, 20, 30)')).toBe(true);
        expect(是合法颜色('red')).toBe(false);
        expect(是合法颜色('#ggg')).toBe(false);
        expect(是合法颜色('')).toBe(false);
    });
});
