import { describe, it, expect } from 'vitest';
import { 收集诊断 } from './诊断.js';
import { 越权控制 } from '@cib/blocks-official';
import type { CIBBlock } from '@cib/block-sdk';

function 块(type: string, 字段: Record<string, unknown>) {
    return {
        type,
        id: 'blk1',
        getFieldValue: (k: string) => 字段[k],
    };
}

const 定义: Record<string, CIBBlock<any>> = {
    'cib/ownership-guard': 越权控制,
    'cib/test': {
        id: 'cib/test',
        schema: [],
        校验: (输入: any) => {
            const 问题 = [];
            if (!输入.测试命令?.trim()) 问题.push({ 级别: '错误' as const, 消息: '测试命令不能为空' });
            return 问题;
        },
    } as any,
};

/** 适配「收集诊断(积木列表, 查定义)」的签名 */
const 找 = (表: Record<string, CIBBlock<any>>) => (type: string) => 表[type];
const 收集 = (b: any, 表: Record<string, CIBBlock<any>>) => 收集诊断([b], 找(表));

describe('诊断收集', () => {
    it('负责人表格式错误 → 产出错误级诊断', () => {
        const 问题 = 收集(
            块('cib/ownership-guard', {
                负责人表: 'alice frontend/**',
                操作类型: 'PR 合并',
                违规动作: '拒绝合并',
            }),
            定义,
        );
        expect(问题.length).toBeGreaterThan(0);
        expect(问题[0].级别).toBe('错误');
        expect(问题[0].消息).toContain('冒号');
        expect(问题[0].积木id).toBe('blk1');
    });

    it('合法输入 → 没有问题', () => {
        const 问题 = 收集(
            块('cib/ownership-guard', {
                负责人表: 'alice: frontend/**',
                操作类型: 'PR 合并',
                违规动作: '拒绝合并',
            }),
            定义,
        );
        expect(问题).toEqual([]);
    });

    it('必填为空 → 错误', () => {
        const 问题 = 收集(块('cib/test', { 测试命令: '   ' }), 定义);
        expect(问题.some((d) => d.级别 === '错误')).toBe(true);
    });

    it('积木没有校验函数 → 返回空，不崩溃', () => {
        expect(收集(块('cib/unknown', {}), 定义)).toEqual([]);
    });

    it('校验函数抛异常 → 不崩溃，转为错误诊断', () => {
        const 定义2 = {
            'cib/broken': {
                id: 'cib/broken',
                schema: [],
                校验: () => {
                    throw new Error('boom');
                },
            } as any,
        };
        const 问题 = 收集(块('cib/broken', {}), 定义2);
        expect(问题).toHaveLength(1);
        expect(问题[0].级别).toBe('错误');
        expect(问题[0].消息).toContain('boom');
    });

    it('日期时间字段按 年/月/日/时/分/秒 拼回', () => {
        const 定义3 = {
            'cib/time-gate': {
                id: 'cib/time-gate',
                schema: [
                    { 键: '基准时间', 类型: '日期时间' },
                    { 键: '比较', 类型: '枚举' },
                ],
                校验: (输入: any) => [{ 级别: '警告' as const, 消息: `收到 ${输入.基准时间}` }],
            } as any,
        };
        const 问题 = 收集(
            块('cib/time-gate', {
                基准时间_年: '2026',
                基准时间_月: '09',
                基准时间_日: '20',
                基准时间_时: '20',
                基准时间_分: '00',
                基准时间_秒: '00',
                比较: '之后',
            }),
            定义3,
        );
        expect(问题[0].消息).toBe('收到 2026-09-20T20:00:00');
    });
});
