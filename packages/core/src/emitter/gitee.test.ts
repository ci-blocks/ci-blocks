import { describe, it, expect } from 'vitest';
import { parse } from 'yaml';
import { 生成GiteeYAML } from '../index.js';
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

describe('Gitee Go emitter', () => {
    it('基本结构：name / triggers / stages → jobs → steps', () => {
        const d = 文档(生成GiteeYAML(造工作流([造作业('build')])));
        expect(d.name).toBe('测试工作流');
        expect(d.triggers).toBeTruthy();
        expect(Array.isArray(d.stages)).toBe(true);
        const 阶段 = d.stages[0];
        expect(阶段.stage.name).toBeTruthy();
        expect(阶段.jobs.build.steps).toBeTruthy();
    });

    it('步骤：checkout → Gitee 内置 checkout', () => {
        const d = 文档(
            生成GiteeYAML(
                造工作流([
                    造作业('build', {
                        步骤: [
                            { kind: '步骤', keyword: '检出', name: '检出', uses: 'actions/checkout@v4' },
                            { kind: '步骤', keyword: '构建', name: '构建', run: 'pnpm run build' },
                        ],
                    }),
                ]),
            ),
        );
        const job = d.stages[0].jobs.build;
        expect(job.steps[0].step).toBe('checkout');
        expect(job.steps[1].commands).toContain('pnpm run build');
    });

    it('setup-node → build@nodejs 内置 step', () => {
        const d = 文档(
            生成GiteeYAML(
                造工作流([
                    造作业('build', {
                        步骤: [
                            { kind: '步骤', keyword: 'Node', name: '设置 Node', uses: 'actions/setup-node@v4', with: { 'node-version': '20' } },
                            { kind: '步骤', keyword: '构建', name: '构建', run: 'npm run build' },
                        ],
                    }),
                ]),
            ),
        );
        const steps = d.stages[0].jobs.build.steps;
        const node = steps.find((s: any) => s.step === 'build@nodejs');
        expect(node).toBeTruthy();
        expect(node.inputs.nodeVersion).toBe('20');
    });

    it('触发事件：push 带分支', () => {
        const d = 文档(
            生成GiteeYAML(
                造工作流([
                    { kind: '触发器', keyword: '行为条件', 事件: 'push', 过滤: {} },
                    { kind: '过滤', keyword: '分支条件', 键: 'branches', 值: ['main', 'release'] },
                    造作业('build'),
                ]),
            ),
        );
        expect(d.triggers.push.branch).toEqual(['main', 'release']);
    });

    it('pull_request → pr 触发器', () => {
        const d = 文档(
            生成GiteeYAML(
                造工作流([{ kind: '触发器', keyword: '行为条件', 事件: 'pull_request', 过滤: {} }, 造作业('build')]),
            ),
        );
        expect(d.triggers.pr).toBeTruthy();
    });

    it('门禁 → gates 阶段里的 shell 步骤', () => {
        const d = 文档(
            生成GiteeYAML(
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
        const gates阶段 = d.stages.find((s: any) => s.stage.name === 'gates');
        expect(gates阶段).toBeTruthy();
        expect(gates阶段.jobs.gates.steps[0].commands.join('\n')).toContain('CIB_OWNERS');
    });

    it('条件里的作业带有 if 判断', () => {
        const 条件 = {
            kind: '条件',
            keyword: '时间铡刀',
            blockId: 'cib/time-gate',
            条件类型: '时间',
            参数: { 比较: '之后', 基准时间: '2026-09-20T20:00:00', 时区: 'UTC+08:00' },
            条件成立时执行: [造作业('contract')],
        };
        const d = 文档(生成GiteeYAML(造工作流([条件])));
        const test阶段 = d.stages.find((s: any) => s.stage.name === 'test');
        expect(test阶段.jobs.contract.if).toContain('CIB_MATCH_1');
        expect(test阶段.jobs.contract.needs).toEqual(['gates']);
    });

    it('部署作业进入 deploy 阶段', () => {
        const d = 文档(
            生成GiteeYAML(造工作流([造作业('build'), 造作业('deploy_gh_pages')])),
        );
        const deploy = d.stages.find((s: any) => s.stage.name === 'deploy');
        expect(deploy).toBeTruthy();
        expect(deploy.jobs.deploy_gh_pages).toBeTruthy();
    });

    it('输出是合法 YAML 且带注释头', () => {
        const yaml = 生成GiteeYAML(造工作流([造作业('build')]));
        expect(yaml.startsWith('# CI Blocks — Gitee Go 流水线')).toBe(true);
        expect(() => 文档(yaml)).not.toThrow();
    });
});
