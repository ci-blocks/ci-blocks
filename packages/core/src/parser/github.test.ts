import { describe, it, expect } from 'vitest';
import { 生成GitHubYAML, 解析GitHubYAML } from '../index.js';
import type { IR工作流, IR门禁, IR条件 } from '../index.js';

function 造工作流(节点: any[], 名称 = '测试工作流'): IR工作流 {
    return {
        名称,
        触发器: [{ kind: '触发器', keyword: '行为条件', 事件: 'push', 过滤: { branches: ['main'] } }],
        节点,
    };
}

function 造时间条件(
    比较: '之前' | '之后',
    基准时间: string,
    时区 = 'UTC+08:00',
    执行: any[] = [],
): IR条件 {
    return {
        kind: '条件',
        keyword: '时间铡刀',
        blockId: 'cib/time-gate',
        条件类型: '时间',
        参数: { 比较, 基准时间, 时区 },
        条件成立时执行: 执行,
    };
}

function 造作业(id: string): any {
    return {
        kind: '作业',
        id,
        keyword: id,
        运行环境: 'ubuntu-latest',
        步骤: [{ kind: '步骤', keyword: '步骤1', name: '步骤1', run: `echo ${id}` }],
    };
}

function 造越权控制(负责人表: string): IR门禁 {
    return {
        kind: '门禁',
        keyword: '越权控制',
        blockId: 'cib/ownership-guard',
        拦截时机: '合并前',
        参数: { 负责人表, 操作类型: 'PR 合并', 违规动作: '拒绝合并', 豁免者: 'admin,ci-bot' },
    };
}

describe('YAML → IR 反向解析', () => {
    it('往返：时间条件 + 作业（含 needs/if）', () => {
        const 原 = 造工作流([造时间条件('之后', '2026-09-20T20:00:00', 'UTC+08:00', [造作业('contract')])]);
        const yaml = 生成GitHubYAML(原);
        const { 工作流, 问题 } = 解析GitHubYAML(yaml);

        expect(问题.filter((p) => p.级别 === '错误')).toHaveLength(0);
        expect(工作流.名称).toBe('测试工作流');

        const 条件 = 工作流.节点.find((n) => n.kind === '条件') as IR条件;
        expect(条件).toBeTruthy();
        expect(条件.blockId).toBe('cib/time-gate');
        expect(条件.参数.比较).toBe('之后');
        expect(条件.参数.基准时间).toBe('2026-09-20T20:00:00');
        expect(条件.参数.时区).toBe('UTC+08:00');

        const 内作业 = 条件.条件成立时执行.find((n) => n.kind === '作业') as any;
        expect(内作业?.id).toBe('contract');
        expect(内作业?.needs).toEqual(['gates']);
    });

    it('往返：再次生成 YAML 与原始一致', () => {
        const 原 = 造工作流([造时间条件('之后', '2026-09-20T20:00:00', 'UTC+08:00', [造作业('contract')])]);
        const yaml1 = 生成GitHubYAML(原);
        const { 工作流 } = 解析GitHubYAML(yaml1);
        const yaml2 = 生成GitHubYAML(工作流);
        expect(yaml2).toBe(yaml1);
    });

    it('往返：嵌套条件', () => {
        const 内 = 造时间条件('之前', '2026-12-31T00:00:00', 'UTC+08:00', [造作业('contract')]);
        const 外 = 造时间条件('之后', '2026-01-01T00:00:00', 'UTC+08:00', [内]);
        const yaml = 生成GitHubYAML(造工作流([外]));
        const { 工作流 } = 解析GitHubYAML(yaml);

        const 外条件 = 工作流.节点.find((n) => n.kind === '条件') as IR条件;
        expect(外条件.参数.基准时间).toBe('2026-01-01T00:00:00');
        const 内条件 = 外条件.条件成立时执行.find((n) => n.kind === '条件') as IR条件;
        expect(内条件).toBeTruthy();
        expect(内条件.参数.基准时间).toBe('2026-12-31T00:00:00');
        expect(内条件.条件成立时执行.some((n) => n.kind === '作业')).toBe(true);

        expect(生成GitHubYAML(工作流)).toBe(yaml);
    });

    it('往返：条件内嵌门禁', () => {
        const 条件 = 造时间条件('之后', '2026-09-20T20:00:00', 'UTC+08:00', [造越权控制('alice: frontend/**')]);
        const yaml = 生成GitHubYAML(造工作流([条件]));
        const { 工作流 } = 解析GitHubYAML(yaml);
        const 外条件 = 工作流.节点.find((n) => n.kind === '条件') as IR条件;
        const 门禁 = 外条件.条件成立时执行.find((n) => n.kind === '门禁') as IR门禁;
        expect(门禁?.blockId).toBe('cib/ownership-guard');
        expect(门禁?.参数.负责人表).toBe('alice: frontend/**');
        expect(生成GitHubYAML(工作流)).toBe(yaml);
    });

    it('往返：工作流判定条件', () => {
        const 判定 = {
            kind: '判定' as const,
            keyword: '工作流判定条件',
            blockId: 'cib/if-workflow',
            判定来源: 'build',
            通过时: [造作业('after_ok')],
            失败时: [造作业('after_fail')],
        };
        const yaml = 生成GitHubYAML(造工作流([造作业('build'), 判定]));
        const { 工作流 } = 解析GitHubYAML(yaml);
        const 解析判定 = 工作流.节点.find((n) => n.kind === '判定') as any;
        expect(解析判定).toBeTruthy();
        expect(解析判定.判定来源).toBe('build');
        expect(解析判定.通过时.map((n: any) => n.id)).toEqual(['after_ok']);
        expect(解析判定.失败时.map((n: any) => n.id)).toEqual(['after_fail']);
        expect(生成GitHubYAML(工作流)).toBe(yaml);
    });

    it('往返：并列门禁 + 次数条件', () => {
        const 次数条件: IR条件 = {
            kind: '条件',
            keyword: '次数铡刀',
            blockId: 'cib/count-gate',
            条件类型: '次数',
            参数: {
                计数来源: 'files_modified',
                阈值: '20',
                比较: 'gt',
                计数范围: 'in_push',
                模式: 'warn',
            },
            条件成立时执行: [],
        };
        const yaml = 生成GitHubYAML(造工作流([造越权控制('alice: a/**'), 次数条件]));
        const { 工作流 } = 解析GitHubYAML(yaml);
        const 门禁 = 工作流.节点.find((n) => n.kind === '门禁') as IR门禁;
        expect(门禁.参数.负责人表).toBe('alice: a/**');
        const 条件 = 工作流.节点.find((n) => n.kind === '条件') as IR条件;
        expect(条件.参数.阈值).toBe('20');
        expect(条件.参数.计数来源).toBe('files_modified');
        expect(生成GitHubYAML(工作流)).toBe(yaml);
    });

    it('解析外部 YAML：on 用字符串 / 数组写法', () => {
        const r1 = 解析GitHubYAML('name: x\non: push\njobs: {}\n');
        expect(r1.工作流.触发器.map((t) => t.事件)).toEqual(['push']);

        const r2 = 解析GitHubYAML('name: x\non: [push, pull_request]\njobs: {}\n');
        expect(r2.工作流.触发器.map((t) => t.事件)).toEqual(['push', 'pull_request']);
    });

    it('解析外部 YAML：普通作业转为作业块', () => {
        const yaml = [
            'name: 外来工作流',
            'on:',
            '  push:',
            '    branches: [main]',
            'jobs:',
            '  build:',
            '    runs-on: ubuntu-latest',
            '    steps:',
            '      - uses: actions/checkout@v4',
            '      - name: 构建',
            '        run: npm run build',
            '',
        ].join('\n');
        const { 工作流 } = 解析GitHubYAML(yaml);
        const 作业 = 工作流.节点.find((n) => n.kind === '作业') as any;
        expect(作业.id).toBe('build');
        expect(作业.运行环境).toBe('ubuntu-latest');
        expect(作业.步骤).toHaveLength(2);
        expect(作业.步骤[1].name).toBe('构建');
        expect(作业.步骤[1].run).toBe('npm run build');
        // 分支过滤还原成「分支条件」块
        const 过滤 = 工作流.节点.find((n) => n.kind === '过滤') as any;
        expect(过滤.键).toBe('branches');
        expect(过滤.值).toEqual(['main']);
    });

    it('YAML 语法错误时给出错误而不是崩溃', () => {
        const { 问题 } = 解析GitHubYAML('name: [unclosed\n');
        expect(问题.some((p) => p.级别 === '错误')).toBe(true);
    });

    it('空 YAML 不崩溃', () => {
        const { 工作流, 问题 } = 解析GitHubYAML('');
        expect(工作流.名称).toBe('未命名工作流');
        expect(问题.length).toBeGreaterThan(0);
    });
});
