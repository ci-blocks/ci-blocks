import { describe, it, expect } from 'vitest';
import { 收集画布诊断, type 画布校验文案 } from './诊断.js';
import { 成品校验 } from '@cib/blocks-official';
import type { CIBBlock } from '@cib/block-sdk';

const 文案: 画布校验文案 = {
    不存在依赖: '依赖的作业「%1」不存在。可用的作业：%2',
    没有作业: '画布上还没有任何作业，生成的 YAML 不会做任何事',
    默认依赖失败: '自动串行失败：要依赖的作业「%2」不存在',
    重复作业: '有多个积木都会生成作业「%1」，YAML 里会互相覆盖',
    无: '无',
    时间已过去: '基准时间「%1」已经过去',
};

/** 造一个固定作业 id 的积木定义 */
function 造定义(作业Id: string | null): CIBBlock<any> {
    return {
        id: `stub/${作业Id ?? 'none'}`,
        category: '构建',
        schema: [],
        生成IR: () =>
            作业Id
                ? [{ kind: '作业', id: 作业Id, keyword: 作业Id, 运行环境: 'ubuntu-latest', 步骤: [] }]
                : [],
    } as any;
}

function 定义表(ids: string[]): (t: string) => CIBBlock<any> | undefined {
    const 缓存 = new Map<string, CIBBlock<any>>();
    return (type: string) => {
        const 名 = type.startsWith('stub/') ? type.slice(5) : type;
        if (缓存.has(type)) return 缓存.get(type);
        const 定义 = 造定义(ids.includes(名) ? 名 : null);
        缓存.set(type, 定义);
        return 定义;
    };
}

function 块(id: string, type: string) {
    return { id, type, getFieldValue: () => '' };
}

describe('画布级校验', () => {
    it('画布上没有作业 → 警告', () => {
        const 诊断 = 收集画布诊断([块('a', 'stub/none')], 定义表([]), 文案);
        expect(诊断).toHaveLength(1);
        expect(诊断[0].级别).toBe('警告');
        expect(诊断[0].消息).toBe(文案.没有作业);
    });

    it('两个积木生成同一个作业 id → 错误', () => {
        const 诊断 = 收集画布诊断(
            [块('a', 'stub/build'), 块('b', 'stub/build'), 块('c', 'stub/build')],
            定义表(['build']),
            文案,
        );
        const 命中 = 诊断.filter((d) => d.消息.includes('「build」'));
        expect(命中).toHaveLength(1);
        expect(命中[0].级别).toBe('错误');
    });

    it('作业 id 各不相同 → 没有问题', () => {
        const 诊断 = 收集画布诊断(
            [块('a', 'stub/build'), 块('b', 'stub/lint')],
            定义表(['build', 'lint']),
            文案,
        );
        expect(诊断).toHaveLength(0);
    });

    it('不再有「依赖不存在」检查（依赖已全自动推导）', () => {
        // 积木即使「声明」了不存在的依赖也不会被读取
        const 带假依赖 = {
            id: 'x',
            type: 'stub/build',
            getFieldValue: (k: string) => (k === '依赖的作业' ? 'ghost' : ''),
        };
        const 诊断 = 收集画布诊断([带假依赖], 定义表(['build']), 文案);
        expect(诊断).toHaveLength(0);
    });

    it('未知积木（定义缺失）不参与校验', () => {
        const 诊断 = 收集画布诊断([块('x', 'not/registered')], 定义表([]), 文案);
        expect(诊断).toHaveLength(1);
        expect(诊断[0].消息).toBe(文案.没有作业);
    });

    it('两个成品校验都生成 test → 报重复', () => {
        const 表 = (t: string) => (t === 'cib/test' ? (成品校验 as any) : undefined);
        const 我块 = (id: string) => ({
            id,
            type: 'cib/test',
            getFieldValue: (k: string) => (k === '测试命令' ? 'npm test' : ''),
        });
        const 诊断 = 收集画布诊断([我块('a'), 我块('b')], 表, 文案);
        expect(诊断.some((d) => d.消息.includes('「test」'))).toBe(true);
    });
});
