import { describe, it, expect } from 'vitest';
import { 解析测试报告 } from '../test-report/block';
import type { IR作业 } from '@cib/block-sdk';

const 作业 = (irs: any): IR作业 => irs[0];
const 步骤名 = (irs: any): string[] => 作业(irs).步骤.map((s: any) => s.name);

describe('解析测试报告积木', () => {
    it('默认 Vitest：checkout → 运行测试 → 汇总 → 上传', () => {
        const irs = 解析测试报告.生成IR({ 测试框架: 'Vitest', 上传报告: '是' }, { 工作流名称: 'x' });
        expect(作业(irs).id).toBe('test_report');
        expect(步骤名(irs)).toEqual(['检出代码', '运行测试', '汇总测试报告', '上传测试报告']);
    });

    it('Vitest 命令带 JSON 报告输出', () => {
        const irs = 解析测试报告.生成IR({ 测试框架: 'Vitest', 上传报告: '是' }, { 工作流名称: 'x' });
        const 运行 = 作业(irs).步骤[1];
        expect(运行.run).toContain('vitest run');
        expect(运行.run).toContain('--outputFile=vitest-report.json');
    });

    it('Pytest：自动装 pytest，生成 junitxml + 覆盖率', () => {
        const irs = 解析测试报告.生成IR({ 测试框架: 'Pytest', 上传报告: '是' }, { 工作流名称: 'x' });
        expect(步骤名(irs)).toContain('安装 pytest');
        const 运行 = 作业(irs).步骤.find((s: any) => s.name === '运行测试')!;
        expect(运行.run).toContain('--junitxml=pytest-report.xml');
        const 上传 = 作业(irs).步骤.find((s: any) => s.name === '上传测试报告')!;
        expect(上传.with.path).toContain('coverage.xml');
    });

    it('上传报告选「否」时不生成上传步骤', () => {
        const irs = 解析测试报告.生成IR({ 测试框架: 'Jest', 上传报告: '否' }, { 工作流名称: 'x' });
        expect(步骤名(irs)).not.toContain('上传测试报告');
    });

    it('自定义框架使用用户命令，没有报告路径就不上传', () => {
        const irs = 解析测试报告.生成IR(
            { 测试框架: '自定义', 测试命令: 'make check', 上传报告: '是' },
            { 工作流名称: 'x' },
        );
        const 运行 = 作业(irs).步骤.find((s: any) => s.name === '运行测试')!;
        expect(运行.run).toContain('make check');
        expect(步骤名(irs)).not.toContain('上传测试报告');
    });

    it('仅告警模式：失败不阻断', () => {
        const irs = 解析测试报告.生成IR(
            { 测试框架: 'Vitest', 上传报告: '否', 失败动作: '仅告警' },
            { 工作流名称: 'x' },
        );
        const 运行 = 作业(irs).步骤.find((s: any) => s.name === '运行测试')!;
        expect(运行.env?.CIB_FAIL_ACTION).toBe('仅告警');
        expect(运行.run).toContain('::warning::');
    });

    it('运行步骤带 id，供汇总引用退出码', () => {
        const irs = 解析测试报告.生成IR({ 测试框架: 'Vitest', 上传报告: '否' }, { 工作流名称: 'x' });
        const 运行 = 作业(irs).步骤.find((s: any) => s.name === '运行测试')!;
        expect(运行.id).toBe('cib_test_run');
        const 汇总 = 作业(irs).步骤.find((s: any) => s.name === '汇总测试报告')!;
        expect(汇总.run).toContain('steps.cib_test_run.outputs.CIB_TEST_EXIT');
    });

    it('支持「安装依赖」选项', () => {
        const irs = 解析测试报告.生成IR(
            { 测试框架: 'Jest', 上传报告: '否', 安装依赖: 'pnpm' },
            { 工作流名称: 'x' },
        );
        expect(步骤名(irs)).toContain('安装依赖');
    });

    it('自定义框架命令为空 → 校验报错', () => {
        const 问题 = 解析测试报告.校验!({ 测试框架: '自定义', 测试命令: '  ', 上传报告: '否' });
        expect(问题.some((p) => p.消息.includes('测试命令'))).toBe(true);
    });

    it('超时非法 → 校验报错', () => {
        const 问题 = 解析测试报告.校验!({ 测试框架: 'Vitest', 上传报告: '否', 超时分钟: '0' });
        expect(问题.some((p) => p.消息.includes('超时'))).toBe(true);
    });

    it('所有内置框架都能生成命令', () => {
        for (const 框架 of ['Vitest', 'Jest', 'Mocha', 'Node.js Test Runner', 'Pytest', 'unittest', 'JUnit (Maven)', 'JUnit (Gradle)', 'Go test', 'Rust cargo test']) {
            const irs = 解析测试报告.生成IR({ 测试框架: 框架, 上传报告: '否' }, { 工作流名称: 'x' });
            const 运行 = 作业(irs).步骤.find((s: any) => s.name === '运行测试')!;
            expect(运行.run.length, 框架).toBeGreaterThan(10);
            expect(解析测试报告.校验?.({ 测试框架: 框架, 上传报告: '否' }).length, 框架).toBe(0);
        }
    });
});
