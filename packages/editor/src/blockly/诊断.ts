import type { CIBBlock, 诊断, 字段描述 } from '@cib/block-sdk';

// ============================================================================
// 积木诊断：把每个积木定义里的 校验() 接到界面上
//
// 之前所有积木都写了 校验()，但编辑器从不调用它，用户填错也不会提示，
// 直到 CI 跑到线上才炸。这里负责：读出积木当前字段 → 调积木自己的 校验()
// → 汇总成带积木 id 的诊断列表。
// ============================================================================

export interface 积木诊断 extends 诊断 {
    /** 出问题的积木在画布上的 id */
    积木id: string;
    积木类型: string;
    /** 积木校验时带出的附加值（如时间铡刀过去的基准时间），用于按语言拼提示 */
    参数?: Record<string, unknown>;
}

/** 一个可被校验的最小积木形状（便于测试，不依赖 Blockly 实例） */
export interface 可校验积木 {
    id: string;
    type: string;
    getFieldValue(键: string): string;
}

function 读字段(积木: 可校验积木, schema: 字段描述[]): Record<string, unknown> {
    const 输入: Record<string, unknown> = {};
    for (const f of schema) {
        try {
            if (f.类型 === '日期时间') {
                const 年 = 积木.getFieldValue(`${f.键}_年`) || '2026';
                const 月 = 积木.getFieldValue(`${f.键}_月`) || '01';
                const 日 = 积木.getFieldValue(`${f.键}_日`) || '01';
                const 时 = 积木.getFieldValue(`${f.键}_时`) || '00';
                const 分 = 积木.getFieldValue(`${f.键}_分`) || '00';
                const 秒 = 积木.getFieldValue(`${f.键}_秒`) || '00';
                输入[f.键] = `${年}-${月}-${日}T${时}:${分}:${秒}`;
            } else {
                const v = 积木.getFieldValue(f.键);
                if (v !== undefined && v !== null) {
                    输入[f.键] = v;
                } else if (f.默认 !== undefined) {
                    输入[f.键] = f.默认;
                }
            }
        } catch {
            if (f.默认 !== undefined) 输入[f.键] = f.默认;
        }
    }
    return 输入;
}

/** 对单个积木跑一遍它自己的校验函数 */
export function 收集积木诊断(
    积木: 可校验积木,
    定义: CIBBlock<any> | undefined,
    文案?: { 时间已过去: string },
): 积木诊断[] {
    if (!定义?.校验) return [];
    try {
        const 输入 = 读字段(积木, 定义.schema ?? []);
        const 问题 = 定义.校验(输入) ?? [];
        return 问题.map((p) => {
            const 附加 = p as 诊断 & { 基准时间?: string };
            // 积木只给出「基准时间已经过去」，具体措辞按界面语言补全
            const 消息 =
                附加.基准时间 && 文案
                    ? 文案.时间已过去.replace('%1', 附加.基准时间)
                    : p.消息;
            return {
                ...p,
                消息,
                积木id: 积木.id,
                积木类型: 积木.type,
                ...(附加.基准时间 ? { 参数: { 基准时间: 附加.基准时间 } } : {}),
            };
        });
    } catch (e) {
        return [
            {
                级别: '错误',
                消息: `积木校验器出错：${(e as Error).message}`,
                积木id: 积木.id,
                积木类型: 积木.type,
            },
        ];
    }
}

/**
 * 把积木生成 IR 时产生的诊断（例如「成品校验」前面不是自动编译）
 * 转成画布诊断。需要在其它校验之前运行，保证依赖引用的是真实 IR。
 */
export function 从IR取诊断(irs: { 诊断?: 诊断[] }[]): 积木诊断[] {
    const 结果: 积木诊断[] = [];
    for (const ir of irs) {
        if (!ir.诊断) continue;
        for (const d of ir.诊断) {
            结果.push({ ...d, 积木id: '', 积木类型: '' });
        }
    }
    return 结果;
}

/**
 * 收集整张画布的诊断。定义表找不到的积木（例如外部积木已被移除）会被跳过。
 */
export function 收集诊断(
    积木列表: 可校验积木[],
    找定义: (type: string) => CIBBlock<any> | undefined,
    文案?: { 时间已过去: string },
): 积木诊断[] {
    const 结果: 积木诊断[] = [];
    for (const 积木 of 积木列表) {
        结果.push(...收集积木诊断(积木, 找定义(积木.type), 文案));
    }
    return 结果;
}

// ============================================================================
// 画布级校验：单个积木本身没错，但「整张图」有问题
// ============================================================================

/** 画布级校验用到的文案（已本地化），由调用方从语言包取 */
export interface 画布校验文案 {
    不存在依赖: string; // "依赖的作业「%1」不存在，可用：%2"
    没有作业: string; // "画布上还没有任何作业，生成的 YAML 不会做任何事"
    默认依赖失败: string; // "%1 依赖的作业「%2」不存在，本次按画布顺序自动串行"
    重复作业: string; // "有多个积木都会生成作业「%1」，会互相覆盖"
    无: string; // "无"
    时间已过去: string; // "基准时间「%1」已经过去…"
}

/** 从一个积木解析它生成的主作业 id（不跑生成器，规则与各积木一致） */
export function 取积木作业Id(积木: 可校验积木, 定义: CIBBlock<any> | undefined): string | null {
    if (!定义?.生成IR) return null;
    if (定义.category === '门禁') return null;
    try {
        const 输入 = 读字段(积木, 定义.schema ?? []);
        const irs = 定义.生成IR(输入 as any, { 工作流名称: '' });
        if (irs && typeof (irs as any).then === 'function') return null;
        const 列表 = irs as any[];
        const 作业 = 列表?.find((n) => n.kind === '作业');
        return 作业?.id ?? null;
    } catch {
        return null;
    }
}

/**
 * 跨积木的画布级校验：
 *   1. 画布上一个作业都没有；
 *   2. 两个积木会生成同一个作业 id（互相覆盖）。
 *
 * 依赖关系现在全部自动推导（见 工作区转IR.ts 的 连接依赖），
 * 用户无法填错作业 id，因此不再有「依赖不存在」这一项。
 */
export function 收集画布诊断(
    积木列表: 可校验积木[],
    找定义: (type: string) => CIBBlock<any> | undefined,
    文案: 画布校验文案,
): 积木诊断[] {
    const 结果: 积木诊断[] = [];

    // 先算出每个积木对应的作业 id
    const 作业表: { 积木: 可校验积木; 作业Id: string }[] = [];
    for (const 积木 of 积木列表) {
        const 作业Id = 取积木作业Id(积木, 找定义(积木.type));
        if (作业Id) 作业表.push({ 积木, 作业Id });
    }

    // 1. 画布上一个作业都没有
    if (作业表.length === 0) {
        结果.push({
            级别: '警告',
            消息: 文案.没有作业,
            积木id: '',
            积木类型: '',
        });
    }

    // 2. 多个积木生成同一个作业 id
    const 分组 = new Map<string, string[]>();
    for (const { 积木, 作业Id } of 作业表) {
        const 列表 = 分组.get(作业Id) ?? [];
        列表.push(积木.id);
        分组.set(作业Id, 列表);
    }
    for (const [作业Id, 积木ids] of 分组) {
        if (积木ids.length < 2) continue;
        结果.push({
            级别: '错误',
            消息: 文案.重复作业.replace('%1', 作业Id),
            积木id: 积木ids[1],
            积木类型: 找定义(积木列表.find((b) => b.id === 积木ids[1])!.type)?.id ?? '',
        });
    }

    return 结果;
}
