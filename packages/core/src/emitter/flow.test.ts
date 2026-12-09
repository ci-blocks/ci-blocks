import { describe, it, expect } from 'vitest';
import { parse } from 'yaml';
import { 生成GitHubYAML } from '../index.js';
import type { IR工作流 } from '../index.js';

// README「构建 → 测试 → 失败时审计」示例：验证生成的 YAML 与文档描述一致
const 工作流: IR工作流 = {
    名称: '构建测试审计',
    触发器: [],
    节点: [
        { kind: '触发器', keyword: '行为条件', 事件: 'push', 过滤: {} },
        { kind: '过滤', keyword: '分支条件', 键: 'branches', 值: ['main'] },
        {
            kind: '作业',
            id: 'build',
            keyword: '自动编译',
            运行环境: 'ubuntu-latest',
            步骤: [{ kind: '步骤', keyword: '构建', name: '构建', run: 'pnpm run build' }],
        },
        {
            kind: '作业',
            id: 'test',
            keyword: '成品校验',
            运行环境: 'ubuntu-latest',
            步骤: [{ kind: '步骤', keyword: '运行测试', name: '运行测试', run: 'npm test' }],
        },
        {
            kind: '判定',
            keyword: '工作流判定条件',
            blockId: 'cib/if-workflow',
            判定来源: 'build',
            通过时: [],
            失败时: [
                {
                    kind: '作业',
                    id: 'audit',
                    keyword: '行为记录',
                    运行环境: 'ubuntu-latest',
                    步骤: [{ kind: '步骤', keyword: '收集', name: '收集', run: 'echo audit' }],
                },
            ],
        },
    ],
};

describe('校验类积木的执行顺序（校验排在构建之后）', () => {
    it('test 依赖 build，不再与构建并行', () => {
        const jobs = parse(生成GitHubYAML(工作流)).jobs;
        expect(jobs.build.needs).toBeUndefined();
        expect(jobs.test.needs).toEqual(['build']);
    });

    it('判定作业仍然只依赖它声明的来源', () => {
        const jobs = parse(生成GitHubYAML(工作流)).jobs;
        expect(jobs.audit.needs).toEqual(['build']);
    });
});
