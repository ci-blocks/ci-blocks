import { describe, it, expect } from 'vitest';
import { 时间铡刀 } from './block';

/** 造一个过去的时间字符串（本地时间格式，与日期时间字段拼出的格式一致） */
function 过去时间(): string {
    const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function 未来时间(): string {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

describe('时间铡刀：基准时间已过去的提醒', () => {
    it('比较=之前 + 过去时间 → 警告（条件永远不成立，没意义）', () => {
        const 问题 = 时间铡刀.校验!({ 比较: '之前', 基准时间: 过去时间(), 时区: 'UTC+08:00' });
        expect(问题.some((p) => p.级别 === '警告' && p.消息.includes('已经过去'))).toBe(true);
    });

    it('比较=之后 + 过去时间 → 不警告（相当于已开闸，有意义）', () => {
        const 问题 = 时间铡刀.校验!({ 比较: '之后', 基准时间: 过去时间(), 时区: 'UTC+08:00' });
        expect(问题.some((p) => p.消息.includes('已经过去'))).toBe(false);
    });

    it('比较=之前 + 未来时间 → 不警告', () => {
        const 问题 = 时间铡刀.校验!({ 比较: '之前', 基准时间: 未来时间(), 时区: 'UTC+08:00' });
        expect(问题.some((p) => p.消息.includes('已经过去'))).toBe(false);
    });

    it('比较=之后 + 未来时间 → 不警告', () => {
        const 问题 = 时间铡刀.校验!({ 比较: '之后', 基准时间: 未来时间(), 时区: 'UTC+08:00' });
        expect(问题).toEqual([]);
    });

    it('基准时间为空 → 错误', () => {
        const 问题 = 时间铡刀.校验!({ 比较: '之前', 基准时间: '', 时区: 'UTC+08:00' });
        expect(问题.some((p) => p.级别 === '错误')).toBe(true);
    });
});
