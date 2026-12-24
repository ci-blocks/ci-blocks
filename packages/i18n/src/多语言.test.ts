// 验证：15 个语言包都能加载，键结构一致
import { describe, it, expect } from 'vitest';
import { 语言包表, 语言顺序 } from './index.js';

/** 递归列出所有叶子键路径 */
function 叶子路径(obj: unknown, 前缀 = ''): string[] {
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
            叶子路径(v, 前缀 ? `${前缀}.${k}` : k),
        );
    }
    return [前缀];
}

/** 叶子路径排序后作为键集合（忽略顺序：各包可有自己的分组顺序） */
function 叶子集合(obj: unknown): string[] {
    return 叶子路径(obj).sort();
}

describe('多语言完整性', () => {
    it('共 15 种语言', () => {
        expect(语言顺序.length).toBe(15);
    });

    it('每种语言的键集合与 en-US 完全一致（无缺键、无多键）', () => {
        const 基准 = 叶子集合(语言包表['en-US']);
        for (const 代码 of 语言顺序) {
            const 集合 = 叶子集合(语言包表[代码]);
            expect(集合.length, `${代码} 键数量`).toBe(基准.length);
            expect(集合, `${代码} 键集合`).toEqual(基准);
        }
    });

    it('每种语言都有 37 个颜色键和 18 个积木键', () => {
        for (const 代码 of 语言顺序) {
            const 包 = 语言包表[代码] as any;
            expect(Object.keys(包.外观.颜色).length, `${代码} 颜色键`).toBe(37);
            expect(Object.keys(包.积木).length, `${代码} 积木键`).toBe(18);
        }
    });

    it('各语言包的 语言 字段指向自身（zh-MO 复用 zh-HK 包属既有设计）', () => {
        for (const 代码 of 语言顺序) {
            const 包 = 语言包表[代码];
            // zh-HK / zh-MO 共用同一个对象，其余必须自洽
            if (代码 === 'zh-MO') continue;
            expect(包.语言, `${代码} 语言字段`).toBe(代码);
        }
    });

    it('新增语言包（en-GB 起）占位符总数与 en-US 相同', () => {
        const 计数 = (包: unknown) => (JSON.stringify(包).match(/%\d/g) ?? []).length;
        const 基准 = 计数(语言包表['en-US']);
        for (const 代码 of ['en-GB', 'ja-JP', 'ko-KR', 'fr-FR', 'de-DE', 'it-IT', 'es-ES', 'pt-PT', 'pt-BR', 'ar-SA'] as const) {
            expect(计数(语言包表[代码]), `${代码} 占位符`).toBe(基准);
        }
    });

    it('每个语言包的名称都是非空字符串', () => {
        for (const 代码 of 语言顺序) {
            expect(语言包表[代码].名称.trim().length, `${代码} 名称`).toBeGreaterThan(0);
        }
    });
});
