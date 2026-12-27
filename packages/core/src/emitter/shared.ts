import type {
    IRNode,
    IR工作流,
    IR门禁,
    IR步骤,
    IR作业,
    IR触发器,
    IR过滤,
    IR判定,
    IR条件,
} from '../ir/types';
import type { 语言包 } from '@cib/i18n';

// ============================================================================
// 各平台 emitter 共用的小工具
// ============================================================================

export const 无过滤事件 = new Set(['workflow_dispatch', 'schedule', 'schedule_pipeline']);

/** 把 %1 %2 ... 按顺序替换。参数里的 $VAR 会原样保留 */
export function 填(模板: string, ...参数: string[]): string {
    return 参数.reduce((s, p, i) => s.replace(`%${i + 1}`, p), 模板);
}

/** 界面时区（UTC+08:00）→ POSIX TZ（UTC-8） */
export function 转PosixTZ(tz: string): string {
    if (tz === 'UTC+00:00') return 'UTC';
    const m = tz.match(/^UTC([+-])(\d{2}):(\d{2})$/);
    if (!m) return 'UTC';
    const 符号 = m[1] === '+' ? '-' : '+';
    const 时 = parseInt(m[2], 10);
    const 分 = parseInt(m[3], 10);
    return 分 === 0 ? `UTC${符号}${时}` : `UTC${符号}${时}:${分}`;
}

/** 纯时间字符串只保留到秒（去掉末尾 Z / 偏移） */
export function 纯时间(值: string): string {
    return 值.replace(/Z$/, '').replace(/[+-]\d{2}:\d{2}$/, '');
}

/** 把 IRKind 节点分类，方便各 emitter 按需取用 */
export function 拆分节点(节点: IRNode[]) {
    return {
        触发器: 节点.filter((n) => n.kind === '触发器') as IR触发器[],
        过滤: 节点.filter((n) => n.kind === '过滤') as IR过滤[],
        门禁: 节点.filter((n) => n.kind === '门禁') as IR门禁[],
        条件: 节点.filter((n) => n.kind === '条件') as IR条件[],
        作业: 节点.filter((n) => n.kind === '作业') as IR作业[],
        判定: 节点.filter((n) => n.kind === '判定') as IR判定[],
    };
}

/** 把 IR 触发器 + 过滤节点合并成「事件 → 过滤」表 */
export function 合并触发器(工作流: IR工作流): { 事件: string; 过滤: Record<string, unknown> }[] {
    const 触发器 = 工作流.节点.filter((n) => n.kind === '触发器') as IR触发器[];
    const 过滤 = 工作流.节点.filter((n) => n.kind === '过滤') as IR过滤[];

    const 合并过滤: Record<string, unknown> = {};
    for (const f of 过滤) 合并过滤[f.键] = f.值;

    const 表 = new Map<string, Record<string, unknown>>();
    for (const t of 工作流.触发器) {
        if (!表.has(t.事件)) 表.set(t.事件, { ...(t.过滤 ?? {}), ...合并过滤 });
    }
    for (const t of 触发器) {
        if (!表.has(t.事件)) 表.set(t.事件, { ...(t.过滤 ?? {}), ...合并过滤 });
    }
    if (表.size === 0) {
        // 没有显式触发器时给一个默认的 push: main，与 github emitter 保持一致
        表.set('push', { branches: ['main'], ...合并过滤 });
    }
    return [...表].map(([事件, 过滤值]) => ({ 事件, 过滤: 过滤值 }));
}

/** 扁平化所有条件（含嵌套），序号按先序递增，与 github emitter 一致 */
export function 扁平化条件(
    条件: IR条件,
    父链: number[],
    计数器: { 值: number },
): { 条件: IR条件; 序号: number; 父链: number[] }[] {
    const 结果: { 条件: IR条件; 序号: number; 父链: number[] }[] = [];
    const 当前序号 = ++计数器.值;
    结果.push({ 条件, 序号: 当前序号, 父链: [...父链] });
    for (const n of 条件.条件成立时执行) {
        if (n.kind === '条件') 结果.push(...扁平化条件(n, [...父链, 当前序号], 计数器));
    }
    // 注：失败分支里嵌套的条件仍按「祖先成立」的语义扁平化（与 GitHub emitter 保持一致），
    // 失败分支里再套条件是罕见用法，暂不支持。
    return 结果;
}

/** 按依赖给作业 id 排序（稳定、防环） */
export function 按依赖排序(作业: IR作业[]): IR作业[] {
    const 映射 = new Map(作业.map((j) => [j.id, j]));
    const 已排序: IR作业[] = [];
    const 已访问 = new Set<string>();
    const 处理中 = new Set<string>();

    const 访问 = (id: string) => {
        if (已访问.has(id) || 处理中.has(id)) return;
        const 作业项 = 映射.get(id);
        if (!作业项) return;
        处理中.add(id);
        for (const 依赖 of 作业项.needs ?? []) 访问(依赖);
        处理中.delete(id);
        已访问.add(id);
        已排序.push(作业项);
    };
    for (const 作业项 of 作业) 访问(作业项.id);
    for (const 作业项 of 作业) if (!已访问.has(作业项.id)) 已排序.push(作业项);
    return 已排序;
}

/** 用 shell 的 if 包一段检查：成功 -> 0，失败按「仅告警」决定 */
export function 包失败动作(run: string, 仅告警: boolean, L: 语言包['CI日志'], 失败提示: string): string {
    return [
        'set +e',
        run,
        'RC=$?',
        'set -e',
        '',
        'if [ "$RC" -ne 0 ]; then',
        ...(仅告警
            ? [`  echo "::warning::${失败提示}（$RC）"`, '  exit 0']
            : [`  echo "::error::${失败提示}（$RC）"`, '  exit 1']),
        'fi',
        '',
        `echo "${L.分支保护检查通过}"`,
    ].join('\n');
}

/** 转义 YAML 标量（yaml 库的 stringify 会处理，这里用于手写行） */
export function 引号(值: unknown): string {
    return JSON.stringify(值 ?? '');
}
