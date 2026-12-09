import { describe, it, expect } from 'vitest';
import { 成品校验, 校验前置积木 } from '../test/block';
import { 自动编译 } from '../build/block';
import type { IR作业 } from '@cib/block-sdk';

const 作业 = (irs: any): IR作业 => irs[0];

describe('成品校验：依赖必须紧跟自动编译', () => {
    it('前面是自动编译 → 不报错，也不自带 needs（由编辑器填）', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 上传报告: '否' },
            { 工作流名称: 'x', 前一个积木类型: 'cib/build', 前一个作业Id: 'build' },
        );
        expect(作业(irs).诊断).toBeUndefined();
        expect(作业(irs).needs).toBeUndefined();
    });

    it('前面不是自动编译 → 诊断错误', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 上传报告: '否' },
            { 工作流名称: 'x', 前一个积木类型: 'cib/contract' },
        );
        const 诊断 = 作业(irs).诊断!;
        expect(诊断).toHaveLength(1);
        expect(诊断[0].级别).toBe('错误');
        expect(诊断[0].消息).toContain('自动编译');
    });

    it('前面没有积木 → 诊断错误', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 上传报告: '否' },
            { 工作流名称: 'x' },
        );
        expect(作业(irs).诊断?.[0].级别).toBe('错误');
        expect(作业(irs).诊断?.[0].消息).toContain('前面没有积木');
    });

    it('上下文里没有前一块积木（如单独测试）→ 视为前面没有积木并报错', () => {
        const irs = 成品校验.生成IR({ 测试命令: 'npm test', 上传报告: '否' }, { 工作流名称: 'x' });
        expect(作业(irs).诊断?.[0].级别).toBe('错误');
    });

    it('允许的前置积木只包含自动编译', () => {
        expect([...校验前置积木]).toEqual(['cib/build']);
    });

    it('成品校验不再有「依赖的作业」字段', () => {
        const 键 = 成品校验.schema.map((f) => f.键);
        expect(键).not.toContain('依赖的作业');
    });

    it('自动编译没有「依赖的作业」字段', () => {
        const 键 = 自动编译.schema.map((f) => f.键);
        expect(键).not.toContain('依赖的作业');
    });
});
