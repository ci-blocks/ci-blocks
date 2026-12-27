import { describe, it, expect } from 'vitest';
import { 成品校验 } from '../test/block';
import { 自动编译 } from '../build/block';
import type { IR作业 } from '@cib/block-sdk';

const 作业 = (irs: any): IR作业 => irs[0];

describe('成品校验：不再限制前置积木', () => {
    it('前面是自动编译 → 不报错，也不自带 needs（由编辑器/emitter 串行）', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 上传报告: '否' },
            { 工作流名称: 'x', 前一个积木类型: 'cib/build', 前一个作业Id: 'build' },
        );
        expect(作业(irs).诊断).toBeUndefined();
        expect(作业(irs).needs).toBeUndefined();
    });

    it('前面是别的积木（如契约对应）→ 不再报错', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 上传报告: '否' },
            { 工作流名称: 'x', 前一个积木类型: 'cib/contract' },
        );
        expect(作业(irs).诊断).toBeUndefined();
    });

    it('前面没有积木 → 不再报错', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 上传报告: '否' },
            { 工作流名称: 'x' },
        );
        expect(作业(irs).诊断).toBeUndefined();
    });

    it('单独生成（没有上下文）→ 不报错', () => {
        const irs = 成品校验.生成IR({ 测试命令: 'npm test', 上传报告: '否' }, { 工作流名称: 'x' });
        expect(作业(irs).诊断).toBeUndefined();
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
