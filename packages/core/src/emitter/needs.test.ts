import { describe, it, expect, vi } from 'vitest';
import { parse } from 'yaml';
import { 生成GitHubYAML, 解析GitHubYAML } from '../index.js';
import type { IR工作流, IR作业, IR条件 } from '../index.js';

function 造作业(id: string, needs?: string[]): IR作业 {
    return {
        kind: '作业',
        id,
        keyword: id,
        运行环境: 'ubuntu-latest',
        ...(needs ? { needs } : {}),
        步骤: [{ kind: '步骤', keyword: 's', name: 's', run: `echo ${id}` }],
    };
}

function 造工作流(节点: any[]): IR工作流 {
    return { 名称: '依赖测试', 触发器: [], 节点 };
}

function 取jobs(yaml: string): Record<string, any> {
    return parse(yaml).jobs;
}

function 造时间条件(执行: any[] = []): IR条件 {
    return {
        kind: '条件',
        keyword: '时间铡刀',
        blockId: 'cib/time-gate',
        条件类型: '时间',
        参数: { 比较: '之后', 基准时间: '2026-01-01T00:00:00', 时区: 'UTC+08:00' },
        条件成立时执行: 执行,
    };
}

describe('普通作业的依赖顺序（needs）', () => {
    it('相邻作业默认串行：构建 → 测试 → 部署', () => {
        const yaml = 生成GitHubYAML(造工作流([造作业('build'), 造作业('test'), 造作业('deploy')]));
        const jobs = 取jobs(yaml);

        expect(jobs.build.needs).toBeUndefined();
        expect(jobs.test.needs).toEqual(['build']);
        expect(jobs.deploy.needs).toEqual(['test']);
    });

    it('第一个作业没有 need', () => {
        const jobs = 取jobs(生成GitHubYAML(造工作流([造作业('only')])));
        expect(jobs.only.needs).toBeUndefined();
    });

    it('显式声明的 needs 优先于默认串行', () => {
        const yaml = 生成GitHubYAML(
            造工作流([造作业('build'), 造作业('lint'), 造作业('deploy', ['build'])]),
        );
        const jobs = 取jobs(yaml);
        // lint 默认依赖 build，deploy 显式只依赖 build
        expect(jobs.build.needs).toBeUndefined();
        expect(jobs.lint.needs).toEqual(['build']);
        expect(jobs.deploy.needs).toEqual(['build']);
    });

    it('显式依赖多个作业', () => {
        const yaml = 生成GitHubYAML(
            造工作流([造作业('a'), 造作业('b'), 造作业('c', ['a', 'b'])]),
        );
        const jobs = 取jobs(yaml);
        expect(jobs.c.needs).toEqual(['a', 'b']);
    });

    it('依赖不存在的作业：忽略该依赖并告警，不生成坏 YAML', () => {
        const 警告 = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const yaml = 生成GitHubYAML(造工作流([造作业('test', ['ghost'])]));
        const jobs = 取jobs(yaml);

        expect(jobs.test.needs).toBeUndefined();
        expect(警告).toHaveBeenCalled();
        expect(警告.mock.calls.some((c) => String(c[0]).includes('ghost'))).toBe(true);
        警告.mockRestore();
    });

    it('作业不能依赖自己：忽略并告警', () => {
        const 警告 = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const jobs = 取jobs(生成GitHubYAML(造工作流([造作业('a'), 造作业('b', ['b'])])));
        expect(jobs.b.needs).toBeUndefined();
        expect(警告).toHaveBeenCalled();
        警告.mockRestore();
    });

    it('可以显式依赖条件作业 / 判定作业（它们真实存在）', () => {
        const 条件 = 造时间条件([造作业('contract')]);
        const 判定 = {
            kind: '判定' as const,
            keyword: '工作流判定条件',
            blockId: 'cib/if-workflow',
            判定来源: 'build',
            通过时: [造作业('after_ok')],
            失败时: [],
        };
        const yaml = 生成GitHubYAML(造工作流([条件, 造作业('build'), 判定, 造作业('final', ['contract', 'after_ok'])]));
        const jobs = 取jobs(yaml);
        expect(jobs.final.needs).toEqual(['contract', 'after_ok']);
    });

    it('条件作业与判定作业自身的 needs 行为不变', () => {
        const 条件 = 造时间条件([造作业('contract')]);
        const 判定 = {
            kind: '判定' as const,
            keyword: '工作流判定条件',
            blockId: 'cib/if-workflow',
            判定来源: 'contract',
            通过时: [造作业('after_ok')],
            失败时: [造作业('after_fail')],
        };
        const jobs = 取jobs(生成GitHubYAML(造工作流([条件, 判定])));

        expect(jobs.contract.needs).toEqual(['gates']);
        expect(jobs.after_ok.needs).toEqual(['contract']);
        expect(jobs.after_fail.needs).toEqual(['contract']);
    });
});

describe('解析：按依赖排序还原画布顺序', () => {
    it('YAML 顺序与依赖顺序不一致时，按依赖重排', () => {
        const yaml = [
            'name: 顺序测试',
            'on: push',
            'jobs:',
            '  deploy:',
            '    needs: [test]',
            '    runs-on: ubuntu-latest',
            '    steps:',
            '      - run: echo deploy',
            '  test:',
            '    needs: [build]',
            '    runs-on: ubuntu-latest',
            '    steps:',
            '      - run: echo test',
            '  build:',
            '    runs-on: ubuntu-latest',
            '    steps:',
            '      - run: echo build',
            '',
        ].join('\n');

        const { 工作流 } = 解析GitHubYAML(yaml);
        const 作业顺序 = 工作流.节点.filter((n) => n.kind === '作业').map((n: any) => n.id);
        expect(作业顺序).toEqual(['build', 'test', 'deploy']);
    });

    it('依赖成环时不会死循环', () => {
        const yaml = [
            'name: 环',
            'on: push',
            'jobs:',
            '  a:',
            '    needs: [b]',
            '    runs-on: ubuntu-latest',
            '    steps:',
            '      - run: echo a',
            '  b:',
            '    needs: [a]',
            '    runs-on: ubuntu-latest',
            '    steps:',
            '      - run: echo b',
            '',
        ].join('\n');
        const { 工作流 } = 解析GitHubYAML(yaml);
        const 作业顺序 = 工作流.节点.filter((n) => n.kind === '作业').map((n: any) => n.id);
        expect(作业顺序.sort()).toEqual(['a', 'b']);
    });

    it('往返：生成 YAML 后重新解析再生成，结果一致', () => {
        const 原 = 造工作流([造作业('build'), 造作业('test'), 造作业('deploy')]);
        const yaml1 = 生成GitHubYAML(原);
        const { 工作流 } = 解析GitHubYAML(yaml1);
        const yaml2 = 生成GitHubYAML(工作流);
        expect(yaml2).toBe(yaml1);
    });
});
