import { describe, it, expect } from 'vitest';
import { 成品校验 } from '../test/block';
import { 契约对应 } from '../contract/block';
import { 追根溯源 } from '../provenance/block';
import type { IR作业 } from '@cib/block-sdk';

function 作业(irs: any): IR作业 {
    return irs[0];
}

function 步骤名(irs: any): string[] {
    return 作业(irs).步骤.map((s: any) => s.name);
}

describe('校验积木：先安装依赖', () => {
    it('默认「不安装」：行为与之前一致（checkout → 命令 → 上传报告）', () => {
        const irs = 成品校验.生成IR({ 测试命令: 'npm test' }, { 工作流名称: 'x' });
        expect(步骤名(irs)).toEqual(['检出代码', '运行测试', '上传测试报告']);
    });

    it('pnpm：插入 pnpm setup + install，且排在测试之前', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 安装依赖: 'pnpm' },
            { 工作流名称: 'x' },
        );
        expect(步骤名(irs)).toEqual(['检出代码', '安装 pnpm', '安装依赖', '运行测试', '上传测试报告']);
        const 安装 = 作业(irs).步骤[2];
        expect(安装.run).toBe('pnpm install --frozen-lockfile');
    });

    it('pip：先升级 pip 再按 requirements 安装', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'pytest', 安装依赖: 'pip' },
            { 工作流名称: 'x' },
        );
        const 安装 = 作业(irs).步骤[1];
        expect(安装.run).toContain('requirements.txt');
    });

    it('自定义：使用用户填写的安装命令', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'make test', 安装依赖: '自定义', 安装命令: 'apt-get install -y libfoo' },
            { 工作流名称: 'x' },
        );
        expect(步骤名(irs)).toContain('安装依赖');
        expect(作业(irs).步骤[1].run).toBe('apt-get install -y libfoo');
    });

    it('自定义但命令为空 → 校验报错', () => {
        const 问题 = 成品校验.校验!({ 测试命令: 'x', 安装依赖: '自定义', 安装命令: '  ' });
        expect(问题.some((p) => p.消息.includes('安装命令'))).toBe(true);
    });

    it('安装步骤尊重工作目录', () => {
        const irs = 成品校验.生成IR(
            { 测试命令: 'npm test', 安装依赖: 'npm', 工作目录: 'packages/app' },
            { 工作流名称: 'x' },
        );
        const 安装 = 作业(irs).步骤.find((s: any) => s.name === '安装依赖')!;
        expect(安装['working-directory']).toBe('packages/app');
    });

    it('契约对应 / 追根溯源 同样支持安装', () => {
        const 契约 = 契约对应.生成IR(
            { 契约类型: 'OpenAPI', 契约文件: 'api.yaml', 校验命令: 'check', 安装依赖: 'npm' },
            { 工作流名称: 'x' },
        );
        expect(步骤名(契约)).toContain('安装依赖');

        const 溯源 = 追根溯源.生成IR(
            { 校验命令: 'python v.py', 安装依赖: 'uv' },
            { 工作流名称: 'x' },
        );
        expect(步骤名(溯源)).toEqual(['检出代码', '安装 uv', '安装依赖', '追根溯源校验', '上传证据']);
    });
});
