import { describe, it, expect } from 'vitest';
import { 解析GitHubYAML, IR转积木图纸 } from '../index.js';
import type { IR作业 } from '../index.js';

const YAML = [
    'name: 依赖',
    'on: push',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: 构建',
    '        run: pnpm run build',
    '  test:',
    '    needs: [build]',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: 运行测试',
    '        run: npm test',
    '',
].join('\n');

describe('依赖的作业 → 积木字段', () => {
    it('导入时把 needs 写进「依赖的作业」字段', () => {
        const { 工作流 } = 解析GitHubYAML(YAML);
        const { 图纸 } = IR转积木图纸(工作流);
        const 依赖字段 = 图纸.blocks.blocks
            .map((b) => b.fields?.['依赖的作业'])
            .filter(Boolean);
        expect(依赖字段).toContain('build');
    });

    it('没有依赖的积木不写该字段', () => {
        const { 工作流 } = 解析GitHubYAML(YAML);
        const { 图纸 } = IR转积木图纸(工作流);
        const 全部 = 图纸.blocks.blocks.map((b) => b.fields?.['依赖的作业']);
        // 只有 test 那个块有值
        expect(全部.filter(Boolean)).toHaveLength(1);
    });

    it('导出的图纸能再解析回来（字段不丢）', () => {
        const 作业: IR作业 = {
            kind: '作业',
            id: 'deploy',
            keyword: 'deploy',
            运行环境: 'ubuntu-latest',
            needs: ['build', 'test'],
            步骤: [{ kind: '步骤', keyword: 's', name: 's', run: 'echo hi' }],
        };
        const { 图纸 } = IR转积木图纸({
            名称: 'x',
            节点: [作业],
        });
        const 字段 = 图纸.blocks.blocks.find((b) => b.fields?.['依赖的作业']);
        expect(字段?.fields?.['依赖的作业']).toBe('build, test');
    });
});
