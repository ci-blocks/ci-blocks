import { parse } from 'yaml';
import type {
    IRNode,
    IR工作流,
    IR作业,
    IR步骤,
    IR触发器,
    IR过滤,
    IR门禁,
    IR条件,
} from '../ir/types';

// ============================================================================
// GitHub Actions YAML → IR（反向解析）
//
// 与 emitter/github.ts 一一对应：emitter 把 IR 拆成 gates/条件作业/判定作业，
// 这里负责把它们重新组装回 IR 的嵌套结构。识别依据是 CIB 生成物独有的指纹
// （CIB_* env、cib_time_N / cib_count_N 的 id、固定的 run 脚本），而不是脆弱的
// 文案匹配，因此换语言生成也能解析。
// ============================================================================

/** 解析过程中发现的问题：能继续解析的记为 warning，结构错误记为 error */
export interface 解析问题 {
    级别: '错误' | '警告';
    路径: string;
    消息: string;
}

export interface 解析结果 {
    工作流: IR工作流;
    /** 未被 CIB 识别、以通用步骤保留的信息 */
    问题: 解析问题[];
}

/** emitter 里 gates 作业的固定名字 */
const GATES_ID = 'gates';

/** 无过滤事件 */
const 无过滤事件 = new Set(['workflow_dispatch', 'schedule']);

/** CIB 生成的 run 脚本指纹（用于识别 gates 里的步骤来源） */
const 指纹 = {
    时间检查: ['CIB_TZ_LABEL', 'CIB_MATCH'],
    次数检查: ['CIB_SOURCE', 'CIB_THRESHOLD', 'CIB_COMPARE'],
    越权: ['CIB_OWNERS', 'ACTOR="${GITHUB_ACTOR}"'],
    异地容灾: ['CIB_PROTECTED', 'CIB_REQUIRE_CI'],
};

function 是对象(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function 字符串数组(v: unknown): string[] {
    if (Array.isArray(v)) return v.map((x) => String(x));
    if (v === undefined || v === null) return [];
    return [String(v)];
}

/** 把 run 文本拼起来用于指纹判断 */
function run文本(步骤: Record<string, unknown>): string {
    const run = 步骤.run;
    if (typeof run === 'string') return run;
    if (Array.isArray(run)) return run.map(String).join('\n');
    return '';
}

function env对象(步骤: Record<string, unknown>): Record<string, string> {
    const env = 步骤.env;
    if (!是对象(env)) return {};
    const 结果: Record<string, string> = {};
    for (const [k, v] of Object.entries(env)) 结果[k] = v === null || v === undefined ? '' : String(v);
    return 结果;
}

function 含全部(文本: string, 片段: string[]): boolean {
    return 片段.every((s) => 文本.includes(s));
}

/** POSIX TZ（UTC-8 / UTC+5:30 / UTC）→ 界面时区（UTC+08:00 / UTC+05:30 / UTC+00:00） */
export function POSIX转时区(posix: string, 原标签?: string): string {
    if (原标签 && /^UTC[+-]\d{2}:\d{2}$/.test(原标签)) return 原标签;
    const m = posix.match(/^UTC(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/);
    if (!m || !m[1]) return 'UTC+00:00';
    const 符号 = m[1] === '-' ? '+' : '-';
    const 时 = String(parseInt(m[2], 10)).padStart(2, '0');
    const 分 = String(parseInt(m[3] ?? '0', 10)).padStart(2, '0');
    return `UTC${符号}${时}:${分}`;
}

/** 从 run 里抽出 BASE_RAW="..." 的基准时间 */
function 抽基准时间(text: string): string {
    const m = text.match(/BASE_RAW="([^"]*)"/);
    return m ? m[1] : '';
}

// ============================================================================
// 触发器解析
// ============================================================================

function 解析触发器(on: unknown, 问题: 解析问题[]): IR触发器[] {
    if (on === undefined || on === null) {
        问题.push({ 级别: '警告', 路径: 'on', 消息: '缺少 on 触发器，已默认使用 push' });
        return [{ kind: '触发器', keyword: '行为条件', 事件: 'push', 过滤: {} }];
    }

    // on: push  （字符串）
    if (typeof on === 'string') {
        return [{ kind: '触发器', keyword: '行为条件', 事件: on, 过滤: {} }];
    }

    // on: [push, pull_request]  （数组）
    if (Array.isArray(on)) {
        return on.map((e) => ({
            kind: '触发器' as const,
            keyword: '行为条件',
            事件: String(e),
            过滤: {},
        }));
    }

    if (!是对象(on)) {
        问题.push({ 级别: '错误', 路径: 'on', 消息: 'on 结构无法识别' });
        return [];
    }

    const 结果: IR触发器[] = [];
    for (const [事件, 配置] of Object.entries(on)) {
        if (无过滤事件.has(事件) || !是对象(配置)) {
            结果.push({ kind: '触发器', keyword: '行为条件', 事件, 过滤: {} });
        } else {
            结果.push({ kind: '触发器', keyword: '行为条件', 事件, 过滤: { ...配置 } });
        }
    }
    return 结果;
}

/** 把触发器过滤拆成 IR过滤节点（分支条件积木能做到的部分） */
function 执行过滤为节点(触发器: IR触发器[]): { 触发器: IR触发器[]; 节点: IR过滤[] } {
    const 节点: IR过滤[] = [];
    const 剩余 = 触发器.map((t) => ({ ...t }));
    const 键集 = new Set<string>();

    for (const t of 剩余) {
        const 过滤 = t.过滤 ?? {};
        for (const 键 of Object.keys(过滤)) {
            if (['branches', 'paths', 'tags'].includes(键)) 键集.add(键);
        }
    }

    // emitter 把所有过滤合并进每个事件，这里按「第一个事件的合并过滤」还原一次即可保持往返一致
    const 第一个 = 剩余[0];
    if (第一个 && 第一个.过滤) {
        for (const 键 of ['branches', 'paths', 'tags']) {
            const 值 = 第一个.过滤[键];
            if (值 !== undefined) {
                节点.push({
                    kind: '过滤',
                    keyword: '分支条件',
                    键,
                    值: 字符串数组(值),
                });
            }
        }
    }

    // 事件自身的过滤已由节点表达，避免重复
    for (const t of 剩余) {
        if (t.过滤 && Object.keys(t.过滤).length > 0) t.过滤 = {};
    }

    return { 触发器: 剩余, 节点 };
}

// ============================================================================
// 步骤与作业
// ============================================================================

function 解析步骤(原始: unknown, 路径: string, 问题: 解析问题[]): IR步骤 | null {
    if (!是对象(原始)) {
        问题.push({ 级别: '警告', 路径, 消息: '该步骤不是对象，已跳过' });
        return null;
    }
    const 步骤: IR步骤 = {
        kind: '步骤',
        keyword: '步骤',
        name: String(原始.name ?? ''),
    };
    if (原始.id !== undefined) 步骤.id = String(原始.id);
    if (原始.uses !== undefined) 步骤.uses = String(原始.uses);
    if (原始.run !== undefined) 步骤.run = typeof 原始.run === 'string' ? 原始.run : 字符串数组(原始.run).join('\n');
    if (是对象(原始.with)) 步骤.with = { ...原始.with };
    if (是对象(原始.env)) 步骤.env = env对象(原始);
    if (原始['working-directory'] !== undefined) 步骤['working-directory'] = String(原始['working-directory']);
    if (原始['timeout-minutes'] !== undefined) 步骤.timeout = Number(原始['timeout-minutes']);
    if (原始.if !== undefined) 步骤.if = String(原始.if);
    if (原始['continue-on-error'] !== undefined) 步骤['continue-on-error'] = Boolean(原始['continue-on-error']);
    return 步骤;
}

function 解析作业配置(
    id: string,
    配置: Record<string, unknown>,
    路径: string,
    问题: 解析问题[],
): IR作业 {
    const 步骤原始 = Array.isArray(配置.steps) ? 配置.steps : [];
    const 步骤: IR步骤[] = [];
    步骤原始.forEach((s, i) => {
        const 解析后 = 解析步骤(s, `${路径}.steps[${i}]`, 问题);
        if (解析后) 步骤.push(解析后);
    });

    const 作业: IR作业 = {
        kind: '作业',
        id,
        keyword: id,
        运行环境: typeof 配置['runs-on'] === 'string' ? 配置['runs-on'] : 字符串数组(配置['runs-on']).join(',') || 'ubuntu-latest',
        步骤,
    };
    const needs = 字符串数组(配置.needs);
    if (needs.length > 0) 作业.needs = needs;
    if (是对象(配置.environment)) {
        const 名 = 配置.environment.name;
        if (名 !== undefined) {
            作业.environment = {
                name: String(名),
                ...(配置.environment.url !== undefined ? { url: String(配置.environment.url) } : {}),
            };
        }
    } else if (typeof 配置.environment === 'string') {
        作业.environment = { name: 配置.environment };
    }
    return 作业;
}

/** 检出代码步骤（CIB 自动生成的那个） */
function 是检出步骤(s: IR步骤): boolean {
    return typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses);
}

// ============================================================================
// gates 作业 → 门禁 / 条件
// ============================================================================

interface 条件检查 {
    序号: number;
    类型: '时间' | '次数';
    参数: Record<string, unknown>;
    父序号: number | null;
}

function 解析条件检查步骤(
    步骤: Record<string, unknown>,
    路径: string,
    问题: 解析问题[],
): 条件检查 | null {
    const id = typeof 步骤.id === 'string' ? 步骤.id : '';
    const run = run文本(步骤);
    const env = env对象(步骤);
    const 文本 = run + '\n' + Object.keys(env).join(' ');

    let 类型: '时间' | '次数' | null = null;
    let 序号 = NaN;

    const 时间m = id.match(/^cib_time_(\d+)$/);
    const 次数m = id.match(/^cib_count_(\d+)$/);
    if (时间m) {
        类型 = '时间';
        序号 = parseInt(时间m[1], 10);
    } else if (次数m) {
        类型 = '次数';
        序号 = parseInt(次数m[1], 10);
    } else if (含全部(文本, 指纹.时间检查)) {
        类型 = '时间';
    } else if (含全部(文本, 指纹.次数检查)) {
        类型 = '次数';
    }

    if (!类型) return null;
    if (Number.isNaN(序号)) {
        问题.push({ 级别: '警告', 路径, 消息: '条件检查步骤缺少 cib_time_N / cib_count_N 的 id，顺序可能不准' });
        序号 = 0;
    }

    // 父条件：if: steps.cib_time_1.outputs.CIB_MATCH == 'true'
    const if文本 = typeof 步骤.if === 'string' ? 步骤.if : '';
    const 父m = if文本.match(/steps\.(?:cib_time|cib_count)_(\d+)\.outputs\.CIB_MATCH/);
    const 父序号 = 父m ? parseInt(父m[1], 10) : null;

    if (类型 === '时间') {
        const 比较 = run.includes('-lt') && !run.includes('-gt') ? '之前' : '之后';
        return {
            序号,
            类型,
            父序号,
            参数: {
                比较,
                基准时间: 抽基准时间(run),
                时区: POSIX转时区(env.CIB_TZ ?? 'UTC', env.CIB_TZ_LABEL),
            },
        };
    }

    return {
        序号,
        类型,
        父序号,
        参数: {
            计数来源: env.CIB_SOURCE ?? 'branch_total_commits',
            阈值: env.CIB_THRESHOLD ?? '50',
            比较: env.CIB_COMPARE ?? 'gt',
            计数范围: env.CIB_RANGE ?? 'all_time',
            模式: env.CIB_MODE ?? 'block',
        },
    };
}

function 识别门禁(
    步骤: Record<string, unknown>,
    run: string,
    env: Record<string, string>,
): { blockId: string; keyword: string; 参数: Record<string, unknown> } | null {
    if (env.CIB_OWNERS !== undefined && 含全部(run, 指纹.越权)) {
        return {
            blockId: 'cib/ownership-guard',
            keyword: '越权控制',
            参数: {
                负责人表: env.CIB_OWNERS ?? '',
                操作类型: 'PR 合并',
                违规动作: env.CIB_ACTION || '拒绝合并',
                豁免者: env.CIB_EXEMPT ?? '',
            },
        };
    }
    if (env.CIB_PROTECTED !== undefined && 含全部(run, 指纹.异地容灾)) {
        return {
            blockId: 'cib/branch-protect',
            keyword: '异地容灾',
            参数: {
                保护分支: env.CIB_PROTECTED ?? 'main,master',
                要求CI通过: env.CIB_REQUIRE_CI === 'false' ? '否' : '是',
                要求review数: env.CIB_MIN_REVIEW ?? '0',
                禁止操作: env.CIB_FORBID ?? '',
            },
        };
    }
    if (env.CIB_SOURCE !== undefined && env.CIB_THRESHOLD !== undefined && 含全部(run, 指纹.次数检查)) {
        return {
            blockId: 'cib/count-gate',
            keyword: '次数铡刀',
            参数: {
                计数来源: env.CIB_SOURCE ?? 'branch_total_commits',
                阈值: env.CIB_THRESHOLD ?? '50',
                比较: env.CIB_COMPARE ?? 'gt',
                计数范围: env.CIB_RANGE ?? 'all_time',
                模式: env.CIB_MODE ?? 'block',
            },
        };
    }
    if (含全部(run, 指纹.时间检查)) {
        // 旧版时间铡刀门禁（emitter 现在输出提示文案）
        return null;
    }
    return null;
}

/** 判定作业的 if：needs.X.result == 'success' | 'failure' */
function 解析判定if(if文本: string): { 来源: string; 结果: 'success' | 'failure' } | null {
    const m = if文本.match(/^\s*\$?\{\{\s*needs\.([A-Za-z0-9_-]+)\.result\s*==\s*'(success|failure)'\s*\}\}\s*$/);
    if (!m) return null;
    return { 来源: m[1], 结果: m[2] as 'success' | 'failure' };
}

/** 条件作业的 if：needs.gates.outputs.CIB_MATCH_N == 'true' ... */
function 解析条件if(if文本: string): number[] | null {
    const 匹配 = Array.from(if文本.matchAll(/needs\.gates\.outputs\.CIB_MATCH_(\d+)\s*==\s*'true'/g));
    if (匹配.length === 0) return null;
    return 匹配.map((m) => parseInt(m[1], 10));
}

// ============================================================================
// 主入口
// ============================================================================

/**
 * 按 needs 做稳定拓扑排序：被依赖的作业排在前面。
 * 无法排序的（循环依赖等）保持原顺序追加在末尾，避免死循环。
 */
function 按依赖排序(作业: IR作业[]): IR作业[] {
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

    // 兜底：漏掉的（理论上不会有）按原顺序补上
    for (const 作业项 of 作业) {
        if (!已访问.has(作业项.id)) 已排序.push(作业项);
    }
    return 已排序;
}

export function 解析GitHubYAML(源: string): 解析结果 {
    const 问题: 解析问题[] = [];
    let 文档: unknown;
    try {
        文档 = parse(源);
    } catch (e) {
        return {
            工作流: { 名称: '未命名工作流', 触发器: [], 节点: [] },
            问题: [{ 级别: '错误', 路径: 'YAML', 消息: `YAML 语法错误：${(e as Error).message}` }],
        };
    }

    if (!是对象(文档)) {
        return {
            工作流: { 名称: '未命名工作流', 触发器: [], 节点: [] },
            问题: [{ 级别: '错误', 路径: 'YAML', 消息: '顶层不是对象，无法解析' }],
        };
    }

    const 名称 = typeof 文档.name === 'string' ? 文档.name : '未命名工作流';    const 原始触发器 = 解析触发器(文档.on ?? 文档.true /* yaml 把 on 解析成 true 的情况 */, 问题);
    const jobs = 是对象(文档.jobs) ? 文档.jobs : {};
    if (!是对象(文档.jobs)) {
        问题.push({ 级别: '警告', 路径: 'jobs', 消息: '缺少 jobs' });
    }

    // ---------- 1. 分类作业 ----------
    const gates原始 = isObjectEntry(jobs[GATES_ID]) ? (jobs[GATES_ID] as Record<string, unknown>) : null;
    const 条件作业 = new Map<number, IR作业[]>();
    const 判定作业 = new Map<string, { 通过: IR作业[]; 失败: IR作业[] }>();
    const 普通作业: IR作业[] = [];

    for (const [id, 配置原始] of Object.entries(jobs)) {
        if (id === GATES_ID) continue;
        if (!是对象(配置原始)) continue;
        const 作业 = 解析作业配置(id, 配置原始, `jobs.${id}`, 问题);
        const if文本 = typeof 配置原始.if === 'string' ? 配置原始.if : '';

        const 条件链 = if文本 ? 解析条件if(if文本) : null;
        if (条件链 && 条件链.length > 0) {
            const 主序号 = 条件链[条件链.length - 1];
            const 列表 = 条件作业.get(主序号) ?? [];
            列表.push(作业);
            条件作业.set(主序号, 列表);
            continue;
        }

        const 判定 = if文本 ? 解析判定if(if文本) : null;
        if (判定) {
            const 组 = 判定作业.get(判定.来源) ?? { 通过: [], 失败: [] };
            if (判定.结果 === 'success') 组.通过.push(作业);
            else 组.失败.push(作业);
            判定作业.set(判定.来源, 组);
            continue;
        }

        普通作业.push(作业);
    }

    // ---------- 2. 解析 gates ----------
    const 门禁节点: IR门禁[] = [];
    const 条件列表: 条件检查[] = [];
    const 条件内部门禁 = new Map<number, IR门禁[]>();

    if (gates原始) {
        const 步骤列表 = Array.isArray(gates原始.steps) ? gates原始.steps : [];
        步骤列表.forEach((s, i) => {
            if (!是对象(s)) return;
            const 路径 = `jobs.gates.steps[${i}]`;
            const run = run文本(s);
            const env = env对象(s);

            // 条件检查步骤
            const 检查 = 解析条件检查步骤(s, 路径, 问题);
            if (检查) {
                条件列表.push(检查);
                return;
            }

            // 检出代码：跳过
            if (typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses)) return;

            // 门禁步骤
            const 门禁 = 识别门禁(s, run, env);
            if (门禁) {
                const if文本 = typeof s.if === 'string' ? s.if : '';
                const 所属 = if文本.match(/steps\.(?:cib_time|cib_count)_(\d+)\.outputs\.CIB_MATCH/);
                const 门禁IR: IR门禁 = {
                    kind: '门禁',
                    keyword: 门禁.keyword,
                    blockId: 门禁.blockId,
                    拦截时机: '合并前',
                    参数: 门禁.参数,
                };
                if (所属) {
                    const 序号 = parseInt(所属[1], 10);
                    const 列表 = 条件内部门禁.get(序号) ?? [];
                    列表.push(门禁IR);
                    条件内部门禁.set(序号, 列表);
                } else {
                    门禁节点.push(门禁IR);
                }
                return;
            }

            // 未识别的额外步骤：保留为普通作业里的一个提示
            if (run.trim()) {
                问题.push({
                    级别: '警告',
                    路径,
                    消息: `gates 里有一个无法识别的步骤「${String(s.name ?? s.id ?? '未命名')}」，已忽略`,
                });
            }
        });
    }

    // ---------- 3. 组装条件树 ----------
    条件列表.sort((a, b) => a.序号 - b.序号);
    const 条件映射 = new Map<number, IR条件>();
    const 根条件: IR条件[] = [];
    const 已归属 = new Set<number>();

    for (const 检查 of 条件列表) {
        const 条件: IR条件 = {
            kind: '条件',
            keyword: 检查.类型 === '时间' ? '时间铡刀' : '次数铡刀',
            blockId: 检查.类型 === '时间' ? 'cib/time-gate' : 'cib/count-gate',
            条件类型: 检查.类型,
            参数: 检查.参数,
            条件成立时执行: [
                ...(条件内部门禁.get(检查.序号) ?? []),
                ...(条件作业.get(检查.序号) ?? []),
            ],
        };
        条件映射.set(检查.序号, 条件);
    }

    // 嵌套：父序号存在的挂到父条件里
    for (const 检查 of 条件列表) {
        const 条件 = 条件映射.get(检查.序号)!;
        if (检查.父序号 !== null && 条件映射.has(检查.父序号)) {
            const 父 = 条件映射.get(检查.父序号)!;
            父.条件成立时执行.push(条件);
            已归属.add(检查.序号);
        } else {
            根条件.push(条件);
            已归属.add(检查.序号);
        }
    }

    // 有作业引用了不存在条件的：仍保留为根，避免丢数据
    for (const [序号, 作业列表] of 条件作业) {
        if (!条件映射.has(序号)) {
            问题.push({
                级别: '警告',
                路径: `jobs`,
                消息: `作业引用了不存在的条件 CIB_MATCH_${序号}`,
            });
            const 条件: IR条件 = {
                kind: '条件',
                keyword: '时间铡刀',
                blockId: 'cib/time-gate',
                条件类型: '时间',
                参数: { 比较: '之后', 基准时间: '', 时区: 'UTC+08:00' },
                条件成立时执行: 作业列表,
            };
            根条件.push(条件);
        }
    }

    // ---------- 4. 按依赖顺序排列普通作业 ----------
    // emitter 会让「没有显式 needs 的作业」默认依赖上一个作业，因此画布顺序即执行顺序。
    // 导回画布时按依赖拓扑重排，保证「积木 → YAML」与原文一致。
    const 普通作业有序 = 按依赖排序(普通作业);

    // ---------- 5. 按依赖关系排序节点 ----------
    const 触发器拆分 = 执行过滤为节点(原始触发器);

    const 节点: IRNode[] = [];
    节点.push(...触发器拆分.节点);

    // 找到 each 普通作业的来源，用于挂判定
    const 判定挂到 = new Set([...判定作业.keys()]);

    // 已知作业顺序（YAML 保序）
    const 已输出判定 = new Set<string>();

    for (const 作业 of 普通作业有序) {
        节点.push(作业);
        if (判定挂到.has(作业.id) && !已输出判定.has(作业.id)) {
            const 组 = 判定作业.get(作业.id)!;
            节点.push({
                kind: '判定',
                keyword: '工作流判定条件',
                blockId: 'cib/if-workflow',
                判定来源: 作业.id,
                通过时: 组.通过,
                失败时: 组.失败,
            });
            已输出判定.add(作业.id);
        }
    }

    // 判定来源找不到的判定：仍输出，来源留空不会生成 YAML
    for (const [来源, 组] of 判定作业) {
        if (已输出判定.has(来源)) continue;
        问题.push({
            级别: '警告',
            路径: 'jobs',
            消息: `判定依赖的作业「${来源}」不存在，已保留判定块`,
        });
        节点.push({
            kind: '判定',
            keyword: '工作流判定条件',
            blockId: 'cib/if-workflow',
            判定来源: 来源,
            通过时: 组.通过,
            失败时: 组.失败,
        });
    }

    // 门禁与条件：放在业务作业之前（与画布上的组织习惯一致）
    const 前段: IRNode[] = [...门禁节点, ...根条件];
    const 全部节点 = [...前段, ...节点];

    // 触发器在画布上用「行为条件」块表示，因此同时放进节点，
    // 工作流.触发器 只作为元信息保存（不回写到节点，避免重复）。
    const 触发器节点: IRNode[] = 触发器拆分.触发器.map((t) => ({
        kind: '触发器' as const,
        keyword: '行为条件',
        事件: t.事件,
        过滤: {},
    }));

    return {
        工作流: {
            名称,
            触发器: 触发器拆分.触发器,
            节点: [...触发器节点, ...全部节点],
        },
        问题,
    };
}

function isObjectEntry(v: unknown): boolean {
    return 是对象(v);
}
