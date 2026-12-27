import * as Blockly from 'blockly';
import type {
    CIBBlock,
    IRNode,
    IR触发器,
    IR过滤,
    IR判定,
    IR条件,
} from '@cib/block-sdk';
import type { 积木诊断 } from './诊断';

/** 无过滤事件 */
const 无过滤事件 = new Set(['workflow_dispatch', 'schedule']);

function 读字段(
    block: Blockly.Block,
    字段列表: CIBBlock<any>['schema'],
): Record<string, unknown> {
    const 输入: Record<string, unknown> = {};
    for (const f of 字段列表) {
        try {
            if (f.类型 === '日期时间') {
                const 年 = block.getFieldValue(`${f.键}_年`) || '2026';
                const 月 = block.getFieldValue(`${f.键}_月`) || '01';
                const 日 = block.getFieldValue(`${f.键}_日`) || '01';
                const 时 = block.getFieldValue(`${f.键}_时`) || '00';
                const 分 = block.getFieldValue(`${f.键}_分`) || '00';
                const 秒 = block.getFieldValue(`${f.键}_秒`) || '00';
                输入[f.键] = `${年}-${月}-${日}T${时}:${分}:${秒}`;
            } else {
                const v = block.getFieldValue(f.键);
                if (v !== undefined && v !== null) {
                    输入[f.键] = v;
                } else if (f.默认 !== undefined) {
                    输入[f.键] = f.默认;
                }
            }
        } catch {
            if (f.默认 !== undefined) {
                输入[f.键] = f.默认;
            }
        }
    }
    return 输入;
}

/** 把依赖写在该积木生成的第一个作业上（其余节点忽略） */
function 应用依赖(irs: IRNode[], 依赖: string[]): void {
    const 作业 = irs.find((n) => n.kind === '作业') as { needs?: string[] } | undefined;
    if (作业) 作业.needs = [...依赖];
}

/**
 * 自动推导依赖（不再有手填的「依赖的作业」字段）：
 *
 *   所有作业积木都不写 needs，交给 emitter 按画布顺序默认串行。
 *   （成品校验之前要求必须紧跟自动编译，现已在积木侧取消该限制。）
 *
 * 返回这块积木生成的作业 id，供下一块积木使用。
 */
function 连接依赖(积木: Blockly.Block, irs: IRNode[], 前一作业Id: string | null): string | null {
    const 作业 = irs.find((n) => n.kind === '作业') as { needs?: string[]; id: string } | undefined;
    void 积木;
    void 前一作业Id;
    return 作业?.id ?? null;
}

/**
 * 把积木生成 IR 时产生的诊断（如「成品校验」前面不是自动编译）
 * 收进 收集器，并补上该积木的 id，便于画布标红。
 */
function 收集生成诊断(irs: IRNode[], 积木: Blockly.Block, 收集器?: 积木诊断[]): void {
    if (!收集器) return;
    for (const ir of irs) {
        const 诊断列表 = (ir as { 诊断?: { 级别: '错误' | '警告'; 消息: string }[] }).诊断;
        if (!诊断列表) continue;
        for (const d of 诊断列表) {
            收集器.push({ ...d, 积木id: 积木.id, 积木类型: 积木.type });
        }
    }
}
/** 从 IR 列表里，找最后一个"业务作业"的 job id（门禁不算） */
function 取最后一个业务作业Id(irs: IRNode[]): string | null {
    for (let i = irs.length - 1; i >= 0; i--) {
        const ir = irs[i];
        if (ir.kind === '作业') return ir.id;
    }
    return null;
}

/** 处理触发器：合并分支过滤，无过滤事件跳过 */
function 处理触发器(
    ir: IR触发器,
    分支IRs: IRNode[],
    事件: string,
): IR触发器 {
    if (无过滤事件.has(事件)) {
        if (分支IRs.length > 0) {
            console.warn(`事件 ${事件} 不支持过滤，已忽略分支条件`);
        }
        return { ...ir, 过滤: {} };
    }
    const 过滤map: Record<string, unknown> = { ...(ir.过滤 ?? {}) };
    for (const f of 分支IRs) {
        if (f.kind === '过滤') 过滤map[f.键] = f.值;
    }
    return { ...ir, 过滤: 过滤map };
}

/** 读一个 statement input 里的所有块（含同级链），返回 IR 列表 */
async function 读语句块IR(
    block: Blockly.Block,
    inputName: string,
    找积木: (id: string) => CIBBlock<any> | undefined,
    工作流名称: string,
    诊断收集器?: 积木诊断[],
): Promise<IRNode[]> {
    const 结果: IRNode[] = [];
    let 当前 = block.getInputTargetBlock(inputName);
    let 上一个JobId: string | null = null;

    while (当前) {
        const 定义 = 找积木(当前.type);
        if (定义) {
            const 子输入 = 读字段(当前, 定义.schema);
            try {
                // ★ 统一 await
                const irs: IRNode[] = await Promise.resolve(
                    定义.生成IR(子输入, {
                        工作流名称,
                        前一个积木类型: 当前.getPreviousBlock()?.type,
                        前一个作业Id: 上一个JobId ?? undefined,
                    }),
                );
                const 本作业Id = 连接依赖(当前, irs, 上一个JobId);
                if (本作业Id) 上一个JobId = 本作业Id;
                收集生成诊断(irs, 当前, 诊断收集器);
                for (const ir of irs) {
                    if (ir.kind === '触发器') {
                        const 内分支 = await 读语句块IR(当前, '分支块', 找积木, 工作流名称, 诊断收集器);
                        const 内作业 = await 读语句块IR(当前, '作业块', 找积木, 工作流名称, 诊断收集器);
                        const 合并后 = 处理触发器(ir as IR触发器, 内分支, (ir as IR触发器).事件);
                        结果.push(合并后);
                        结果.push(...内作业);

                        const id = 取最后一个业务作业Id(内作业);
                        if (id) 上一个JobId = id;
                    } else if (ir.kind === '判定') {
                        // 「判定工作流」内嵌的积木流里最后一个作业就是要判定的来源；
                        // 没有内嵌时回退到画布上紧邻的上一个作业（兼容旧用法）
                        const 判定流IRs = await 读语句块IR(当前, '判定工作流块', 找积木, 工作流名称, 诊断收集器);
                        const 内嵌来源 = 取最后一个业务作业Id(判定流IRs);
                        (ir as IR判定).判定来源 = 内嵌来源 ?? 上一个JobId ?? '';
                        if (判定流IRs.length > 0) 结果.push(...判定流IRs);
                        const 通过IRs = await 读语句块IR(当前, '成功块', 找积木, 工作流名称, 诊断收集器);
                        const 失败IRs = await 读语句块IR(当前, '失败块', 找积木, 工作流名称, 诊断收集器);
                        (ir as IR判定).通过时 = 通过IRs;
                        (ir as IR判定).失败时 = 失败IRs;
                        结果.push(ir);

                        const 判定后 = 取最后一个业务作业Id([...通过IRs, ...失败IRs]);
                        if (判定后) 上一个JobId = 判定后;
                        else if (内嵌来源) 上一个JobId = 内嵌来源;
                    } else if (ir.kind === '条件') {
                        const 通过IRs = await 读语句块IR(当前, '通过块', 找积木, 工作流名称, 诊断收集器);
                        const 失败IRs = await 读语句块IR(当前, '失败块', 找积木, 工作流名称, 诊断收集器);
                        (ir as IR条件).条件成立时执行 = 通过IRs;
                        (ir as IR条件).条件不成立时执行 = 失败IRs;
                        结果.push(ir);
                    } else if (ir.kind === '门禁') {
                        结果.push(ir);
                    } else {
                        结果.push(ir);
                        if (ir.kind === '作业') {
                            上一个JobId = ir.id;
                        }
                    }
                }
            } catch (e) {
                console.warn(`子块 ${当前.type} 生成 IR 失败：`, e);
            }
        }
        当前 = 当前.getNextBlock();
    }
    return 结果;
}

/** 处理顶层链（从链头遍历到链尾） */
async function 处理顶层链(
    链头: Blockly.Block,
    找积木: (id: string) => CIBBlock<any> | undefined,
    工作流名称: string,
    诊断收集器?: 积木诊断[],
): Promise<IRNode[]> {
    const 结果: IRNode[] = [];
    let 当前: Blockly.Block | null = 链头;
    let 上一个JobId: string | null = null;

    while (当前) {
        const 定义 = 找积木(当前.type);
        if (定义) {
            const 输入 = 读字段(当前, 定义.schema);
            try {
                // ★ 统一 await
                const irs: IRNode[] = await Promise.resolve(
                    定义.生成IR(输入, {
                        工作流名称,
                        前一个积木类型: 当前.getPreviousBlock()?.type,
                        前一个作业Id: 上一个JobId ?? undefined,
                    }),
                );
                const 本作业Id = 连接依赖(当前, irs, 上一个JobId);
                if (本作业Id) 上一个JobId = 本作业Id;
                收集生成诊断(irs, 当前, 诊断收集器);
                for (const ir of irs) {
                    if (ir.kind === '触发器') {
                        const 分支IRs = await 读语句块IR(当前, '分支块', 找积木, 工作流名称, 诊断收集器);
                        const 作业IRs = await 读语句块IR(当前, '作业块', 找积木, 工作流名称, 诊断收集器);
                        const 合并后 = 处理触发器(ir as IR触发器, 分支IRs, (ir as IR触发器).事件);
                        结果.push(合并后);
                        结果.push(...作业IRs);

                        const id = 取最后一个业务作业Id(作业IRs);
                        if (id) 上一个JobId = id;
                    } else if (ir.kind === '判定') {
                        // 「判定工作流」内嵌的积木流里最后一个作业就是要判定的来源；
                        // 没有内嵌时回退到画布上紧邻的上一个作业（兼容旧用法）
                        const 判定流IRs = await 读语句块IR(当前, '判定工作流块', 找积木, 工作流名称, 诊断收集器);
                        const 内嵌来源 = 取最后一个业务作业Id(判定流IRs);
                        (ir as IR判定).判定来源 = 内嵌来源 ?? 上一个JobId ?? '';
                        if (判定流IRs.length > 0) 结果.push(...判定流IRs);
                        const 通过IRs = await 读语句块IR(当前, '成功块', 找积木, 工作流名称, 诊断收集器);
                        const 失败IRs = await 读语句块IR(当前, '失败块', 找积木, 工作流名称, 诊断收集器);
                        (ir as IR判定).通过时 = 通过IRs;
                        (ir as IR判定).失败时 = 失败IRs;
                        结果.push(ir);

                        const 判定后 = 取最后一个业务作业Id([...通过IRs, ...失败IRs]);
                        if (判定后) 上一个JobId = 判定后;
                        else if (内嵌来源) 上一个JobId = 内嵌来源;
                    } else if (ir.kind === '条件') {
                        const 通过IRs = await 读语句块IR(当前, '通过块', 找积木, 工作流名称, 诊断收集器);
                        const 失败IRs = await 读语句块IR(当前, '失败块', 找积木, 工作流名称, 诊断收集器);
                        (ir as IR条件).条件成立时执行 = 通过IRs;
                        (ir as IR条件).条件不成立时执行 = 失败IRs;
                        结果.push(ir);
                    } else if (ir.kind === '门禁') {
                        结果.push(ir);
                    } else {
                        结果.push(ir);
                        if (ir.kind === '作业') {
                            上一个JobId = ir.id;
                        }
                    }
                }
            } catch (e) {
                console.warn(`积木 ${当前.type} 生成 IR 失败：`, e);
            }
        }
        当前 = 当前.getNextBlock();
    }

    return 结果;
}

/**
 * 画布上同一个积木类型会出现多次（例如成功/失败分支各放一个「邮件通知」），
 * 它们生成的作业 id 相同，emitter 里会互相覆盖，只剩最后一个。
 * 这里统一给重复的作业 id 改名：第一个保持原 id，后面的改成 原id_2 / 原id_3 ...
 *
 * 不改 needs / 判定来源 的引用：它们引用的是「原 id」，仍对应第一个同名作业，
 * 语义不受影响。
 */
function 去重作业Id(节点: IRNode[]): void {
    const 已用 = new Set<string>();

    /** 递归遍历所有节点（含条件 / 判定 / 触发器里的分支） */
    const 遍历 = (列表: IRNode[]) => {
        for (const 节点 of 列表) {
            if (节点.kind === '作业') {
                const 作业项 = 节点 as { id: string };
                const 原 = 作业项.id;
                if (!已用.has(原)) {
                    已用.add(原);
                    continue;
                }
                let n = 2;
                let 新 = `${原}_${n}`;
                while (已用.has(新)) 新 = `${原}_${++n}`;
                已用.add(新);
                作业项.id = 新;
            } else if (节点.kind === '条件') {
                const 条件项 = 节点 as { 条件成立时执行: IRNode[]; 条件不成立时执行?: IRNode[] };
                遍历(条件项.条件成立时执行);
                if (条件项.条件不成立时执行) 遍历(条件项.条件不成立时执行);
            } else if (节点.kind === '判定') {
                const 判定项 = 节点 as { 通过时: IRNode[]; 失败时: IRNode[] };
                遍历(判定项.通过时);
                遍历(判定项.失败时);
            } else if (节点.kind === '触发器') {
                const 触发项 = 节点 as unknown as Record<string, unknown>;
                for (const v of Object.values(触发项)) {
                    if (Array.isArray(v) && v.length && (v[0] as IRNode).kind) 遍历(v as IRNode[]);
                }
            }
        }
    };
    遍历(节点);
}

export async function 工作区转IR(
    workspace: Blockly.Workspace,
    找积木: (id: string) => CIBBlock<any> | undefined,
    工作流名称 = '未命名工作流',
    诊断收集器?: 积木诊断[],
): Promise<IRNode[]> {
    const 节点: IRNode[] = [];
    const 顶层块 = workspace.getTopBlocks(true);

    for (const 链头 of 顶层块) {
        const irs = await 处理顶层链(链头, 找积木, 工作流名称, 诊断收集器);
        节点.push(...irs);
    }

    去重作业Id(节点);
    return 节点;
}