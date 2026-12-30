import { describe, it, expect } from 'vitest';
import { parse } from 'yaml';
import { 生成CircleCIYAML } from '../index.js';
import type { IR工作流, IR作业 } from '../index.js';

function 造作业(id: string, 额外: Partial<IR作业> = {}): IR作业 {
    return {
        kind: '作业',
        id,
        keyword: id,
        运行环境: 'ubuntu-latest',
        ...额外,
        步骤: 额外.步骤 ?? [{ kind: '步骤', keyword: '构建', name: '构建', run: `echo ${id}` }],
    };
}

function 造工作流(节点: any[], 名称 = '测试工作流'): IR工作流 {
    return { 名称, 触发器: [], 节点 };
}

function 文档(yaml: string) {
    return parse(yaml.replace(/^#.*$/gm, '').trimStart());
}

describe('CircleCI emitter', () => {
    it('基本结构：version 2.1 / jobs / workflows', () => {
        const d = 文档(生成CircleCIYAML(造工作流([造作业('build')])));
        expect(d.version).toBe(2.1);
        expect(d.jobs.build).toBeTruthy();
        expect(d.jobs.build.docker[0].image).toBe('cimg/base:stable');
        expect(d.jobs.build.steps).toContain('checkout');
        expect(d.workflows['测试工作流']).toBeTruthy();
    });

    it('作业步骤：run 命令进入 steps', () => {
        const d = 文档(生成CircleCIYAML(造工作流([造作业('build')])));
        const runs = d.jobs.build.steps.filter((s: any) => s.run);
        expect(runs.some((s: any) => s.run.command.includes('echo build'))).toBe(true);
    });

    it('依赖：workflows.jobs[].requires', () => {
        const d = 文档(
            生成CircleCIYAML(造工作流([造作业('build'), 造作业('test', { needs: ['build'] })])),
        );
        const 测试 = d.workflows['测试工作流'].jobs.find((j: any) => j && j.test);
        expect(测试.test.requires).toEqual(['build']);
    });

    it('触发过滤：分支写进 workflows.jobs[].filters', () => {
        const d = 文档(
            生成CircleCIYAML(
                造工作流([
                    { kind: '触发器', keyword: '行为条件', 事件: 'push', 过滤: {} },
                    { kind: '过滤', keyword: '分支条件', 键: 'branches', 值: ['main', 'dev'] },
                    造作业('build'),
                ]),
            ),
        );
        const 项 = d.workflows['测试工作流'].jobs.find((j: any) => j && j.build);
        expect(项.build.filters.branches.only).toEqual(['main', 'dev']);
    });

    it('uses 步骤翻译：checkout / setup-node / upload-artifact / cache', () => {
        const d = 文档(
            生成CircleCIYAML(
                造工作流([
                    造作业('build', {
                        步骤: [
                            { kind: '步骤', keyword: '检出', name: '检出', uses: 'actions/checkout@v4' },
                            { kind: '步骤', keyword: 'Node', name: 'Node', uses: 'actions/setup-node@v4', with: { 'node-version': '22' } },
                            { kind: '步骤', keyword: '构建', name: '构建', run: 'pnpm run build' },
                            { kind: '步骤', keyword: '上传', name: '上传', uses: 'actions/upload-artifact@v4', with: { name: 'dist', path: 'dist' } },
                            { kind: '步骤', keyword: '缓存', name: '缓存', uses: 'actions/cache@v4', with: { path: '~/.pnpm-store', key: 'pnpm' } },
                        ],
                    }),
                ]),
            ),
        );
        const steps = d.jobs.build.steps;
        expect(steps[0]).toBe('checkout');
        const 命令 = steps.flatMap((s: any) => (s.run ? [s.run.command] : [])).join('\n');
        expect(命令).toContain('node -v');
        expect(命令).toContain('pnpm run build');
        expect(steps.some((s: any) => s.store_artifacts)).toBe(true);
        expect(steps.some((s: any) => s.restore_cache)).toBe(true);
        expect(steps.some((s: any) => s.save_cache)).toBe(true);
    });

    it('门禁生成 gates job', () => {
        const d = 文档(
            生成CircleCIYAML(
                造工作流([
                    {
                        kind: '门禁',
                        keyword: '越权控制',
                        blockId: 'cib/ownership-guard',
                        拦截时机: '合并前',
                        参数: { 负责人表: 'alice: frontend/**', 操作类型: 'PR 合并', 违规动作: '拒绝合并', 豁免者: 'admin' },
                    },
                    造作业('build'),
                ]),
            ),
        );
        expect(d.jobs.gates).toBeTruthy();
        const 命令 = d.jobs.gates.steps.flatMap((s: any) => (s.run ? [s.run.command] : [])).join('\n');
        expect(命令).toContain('CIB_OWNERS');
        expect(d.workflows['测试工作流'].jobs).toContain('gates');
    });

    it('条件双分支：通过/failed 作业各自带判断，need gates', () => {
        const 条件 = {
            kind: '条件',
            keyword: '时间铡刀',
            blockId: 'cib/time-gate',
            条件类型: '时间',
            参数: { 比较: '之后', 基准时间: '2026-09-20T20:00:00', 时区: 'UTC+08:00' },
            条件成立时执行: [造作业('contract')],
            条件不成立时执行: [造作业('early')],
        };
        const d = 文档(生成CircleCIYAML(造工作流([条件])));
        expect(d.jobs.contract).toBeTruthy();
        expect(d.jobs.early).toBeTruthy();
        const 通过命令 = d.jobs.contract.steps.find((s: any) => s.run && s.run.name === '条件判断').run.command;
        expect(通过命令).toContain('CIB_MATCH_1');
        expect(通过命令).toContain('circleci-agent step halt');
        const 项 = d.workflows['测试工作流'].jobs.find((j: any) => j && j.contract);
        expect(项.contract.requires).toEqual(['gates']);
    });

    it('输出是合法 YAML 且带注释头', () => {
        const yaml = 生成CircleCIYAML(造工作流([造作业('build')]));
        expect(yaml.startsWith('# CI Blocks — CircleCI')).toBe(true);
        expect(() => 文档(yaml)).not.toThrow();
    });

    it('macOS 运行环境用 macos 关键字', () => {
        const d = 文档(生成CircleCIYAML(造工作流([造作业('mac', { 运行环境: 'macos-latest' })])));
        expect(d.jobs.mac.macos).toBeTruthy();
        expect(d.jobs.mac.docker).toBeUndefined();
    });
});
