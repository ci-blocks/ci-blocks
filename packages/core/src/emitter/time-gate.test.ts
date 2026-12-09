import { describe, it, expect } from 'vitest';
import { 生成GitHubYAML } from '../index.js';
import type { IR工作流, IR门禁 } from '../index.js';

function 造时间门禁(比较: '之前' | '之后', 基准时间: string): IR门禁 {
    return {
        kind: '门禁',
        keyword: '时间铡刀',
        blockId: 'cib/time-gate',
        拦截时机: '合并前',
        参数: { 比较, 基准时间, 时区: 'UTC+08:00' },
    };
}

function 生成(门禁: IR门禁): string {
    const 工作流: IR工作流 = { 名称: 'x', 触发器: [], 节点: [门禁] };
    return 生成GitHubYAML(工作流);
}

describe('时间铡刀的「门禁」形态不再是假实现', () => {
    it('不再输出占位用的 echo 提示', () => {
        const yaml = 生成(造时间门禁('之后', '2026-09-20T20:00:00'));
        expect(yaml).not.toContain('时间铡刀已改为条件积木');
    });

    it('比较「之后」：当前时间在基准之后 → 拒绝（exit 1）', () => {
        const yaml = 生成(造时间门禁('之后', '2026-09-20T20:00:00'));
        expect(yaml).toContain('-gt');
        expect(yaml).toContain('当前时间在基准时间之后');
        expect(yaml).toMatch(/::error::当前时间在基准时间之后/);
        expect(yaml).toContain('exit 1');
    });

    it('比较「之前」：用 -lt', () => {
        const yaml = 生成(造时间门禁('之前', '2026-09-20T20:00:00'));
        expect(yaml).toContain('-lt');
        expect(yaml).toMatch(/::error::当前时间在基准时间之前/);
    });

    it('时区仍然换算成 POSIX（UTC+08:00 → UTC-8）', () => {
        const yaml = 生成(造时间门禁('之后', '2026-09-20T20:00:00'));
        expect(yaml).toContain('CIB_TZ: UTC-8');
        expect(yaml).toContain('CIB_TZ_LABEL: UTC+08:00');
    });

    it('基准时间无法解析时报错退出，而不是静默通过', () => {
        const yaml = 生成(造时间门禁('之后', '2026-09-20T20:00:00'));
        expect(yaml).toContain('无法解析基准时间');
    });
});
