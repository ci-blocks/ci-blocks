import { describe, it, expect } from 'vitest';
import { parse } from 'yaml';
import { 生成GitLabYAML } from '../index.js';
import type { IR工作流, IR作业, IR条件 } from '../index.js';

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
    // 去掉注释行再解析
    return parse(yaml.replace(/^#.*$/gm, '').trimStart());
}

describe('GitLab CI emitter', () => {
    it('基本结构：workflow / stages / job / script', () => {
        const yaml = 生成GitLabYAML(造工作流([造作业('build')]));
        const d = 文档(yaml);
        expect(d.workflow.name).toBe('测试工作流');
        expect(Array.isArray(d.stages)).toBe(true);
        expect(d.build.stage).toBe('test');
        expect(d.build.script).toContain('echo build');
        expect(d.build.image).toBe('ubuntu:22.04');
    });

    it('触发事件：push 默认 + 分支过滤', () => {
        const yaml = 生成GitLabYAML(
            造工作流([
                { kind: '触发器', keyword: '行为条件', 事件: 'push', 过滤: {} },
                { kind: '过滤', keyword: '分支条件', 键: 'branches', 值: ['main', 'dev'] },
                造作业('build'),
            ]),
        );
        const d = 文档(yaml);
        const ifs = d.workflow.rules.map((r: any) => r.if).join(' ');
        expect(ifs).toContain('$CI_PIPELINE_SOURCE == "push"');
        expect(ifs).toContain('main');
        expect(ifs).toContain('dev');
    });

    it('pull_request → merge_request_event', () => {
        const d = 文档(
            生成GitLabYAML(
                造工作流([{ kind: '触发器', keyword: '行为条件', 事件: 'pull_request', 过滤: {} }, 造作业('build')]),
            ),
        );
        expect(d.workflow.rules[0].if).toContain('merge_request_event');
    });

    it('schedule / workflow_dispatch 映射正确', () => {
        const d = 文档(
            生成GitLabYAML(
                造工作流([
                    { kind: '触发器', keyword: '行为条件', 事件: 'schedule', 过滤: {} },
                    { kind: '触发器', keyword: '行为条件', 事件: 'workflow_dispatch', 过滤: {} },
                    造作业('build'),
                ]),
            ),
        );
        const ifs = d.workflow.rules.map((r: any) => r.if).join(' ');
        expect(ifs).toContain('schedule');
        expect(ifs).toContain('"web"');
    });

    it('needs 透传到 GitLab job', () => {
        const d = 文档(
            生成GitLabYAML(造工作流([造作业('build'), 造作业('test', { needs: ['build'] })])),
        );
        expect(d.test.needs).toEqual(['build']);
    });

    it('uses 步骤（checkout / setup-node）翻译成 shell', () => {
        const d = 文档(
            生成GitLabYAML(
                造工作流([
                    造作业('build', {
                        步骤: [
                            { kind: '步骤', keyword: '检出', name: '检出', uses: 'actions/checkout@v4' },
                            { kind: '步骤', keyword: 'Node', name: 'Node', uses: 'actions/setup-node@v4', with: { 'node-version': '22' } },
                            { kind: '步骤', keyword: '构建', name: '构建', run: 'pnpm run build' },
                        ],
                    }),
                ]),
            ),
        );
        expect(d.build.script.join('\n')).toContain('git checkout');
        expect(d.build.script.join('\n')).toContain('node -v');
        expect(d.build.script).toContain('pnpm run build');
    });

    it('门禁生成 gates job（stage=gates）', () => {
        const d = 文档(
            生成GitLabYAML(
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
        expect(d.gates).toBeTruthy();
        expect(d.gates.stage).toBe('gates');
        expect(d.stages).toContain('gates');
        expect(d.gates.script.join('\n')).toContain('CIB_OWNERS');
    });

    it('时间条件生成 gates 的 dotenv 输出', () => {
        const 条件: IR条件 = {
            kind: '条件',
            keyword: '时间铡刀',
            blockId: 'cib/time-gate',
            条件类型: '时间',
            参数: { 比较: '之后', 基准时间: '2026-09-20T20:00:00', 时区: 'UTC+08:00' },
            条件成立时执行: [造作业('contract')],
        };
        const d = 文档(生成GitLabYAML(造工作流([条件])));
        expect(d.gates.artifacts.reports.dotenv).toBe('cib.env');
        expect(d.contract).toBeTruthy();
        expect(d.contract.rules[0].if).toContain('CIB_MATCH_1');
        expect(d.contract.needs).toContain('gates');
    });

    it('判定作业的 rules 按成功/失败区分', () => {
        const 判定 = {
            kind: '判定',
            keyword: '工作流判定条件',
            blockId: 'cib/if-workflow',
            判定来源: 'build',
            通过时: [造作业('ok_job')],
            失败时: [造作业('fail_job')],
        };
        const d = 文档(生成GitLabYAML(造工作流([造作业('build'), 判定])));
        expect(d.ok_job.rules[0].if).toContain('success');
        expect(d.fail_job.rules[0].if).toContain('failed');
        expect(d.ok_job.needs).toEqual(['build']);
    });

    it('无效 needs（指向不存在的 job）会被清理', () => {
        const d = 文档(
            生成GitLabYAML(造工作流([造作业('test', { needs: ['ghost'] })])),
        );
        expect(d.test.needs).toBeUndefined();
    });

    it('输出是合法 YAML 且带注释头', () => {
        const yaml = 生成GitLabYAML(造工作流([造作业('build')]));
        expect(yaml.startsWith('# CI Blocks — GitLab CI')).toBe(true);
        expect(() => 文档(yaml)).not.toThrow();
    });

    it('运行环境映射到镜像', () => {
        const d = 文档(
            生成GitLabYAML(
                造工作流([造作业('win', { 运行环境: 'windows-latest' }), 造作业('lin')]),
            ),
        );
        expect(d.win.image).toContain('windows');
        expect(d.lin.image).toBe('ubuntu:22.04');
    });
});
