import type { IRNode, IR作业, IR步骤, IR门禁, IR条件, IR判定, IR触发器, IR过滤 } from '@cib/block-sdk';

// ============================================================================
// IR → Blockly 工作区 JSON（积木图纸）
//
// 产物是 Blockly.serialization.workspaces.load() 直接可用的结构，因此可以：
//   1. 直接导入到画布；
//   2. 作为 JSON 保存/分享/版本管理。
// 字段名必须与 editor/src/blockly/注册积木.ts 里定义的积木字段一一对应。
// ============================================================================

/** Blockly 序列化里的积木结构（只描述用到的部分） */
export interface 积木状态 {
    type: string;
    id?: string;
    x?: number;
    y?: number;
    fields?: Record<string, unknown>;
    inputs?: Record<string, { block?: 积木状态; shadow?: 积木状态 }>;
    next?: { block?: 积木状态 };
}

export interface 图纸状态 {
    blocks: { languageVersion: number; blocks: 积木状态[] };
}

export interface 图纸结果 {
    图纸: 图纸状态;
    警告: string[];
}

const 列间距 = 380;
const 行间距 = 420;

/**
 * 工作流名称保存在画布上的一个「文本框」里，内容以该前缀开头。
 * 积木模型里没有"工作流名称"字段，这样做才能让「积木 → YAML」把 name 原样带回去。
 */
export const 名称前缀 = '名称：';

/** 从文本框内容里读出工作流名称；不是名称框则返回 null */
export function 从文本框读名称(内容: string | null | undefined): string | null {
    if (!内容) return null;
    const 首行 = 内容.split('\n')[0].trim();
    if (!首行.startsWith(名称前缀)) return null;
    const 名称 = 首行.slice(名称前缀.length).trim();
    return 名称 || null;
}

// ============================================================================
// 字段映射：IR 参数（英文枚举）→ 积木字段（中文选项）
// ============================================================================

const 计数来源表: Record<string, string> = {
    repo_total_commits: '仓库总提交数',
    branch_total_commits: '分支提交数',
    files_modified: '文件修改次数',
    custom: '自定义',
};
const 比较表: Record<string, string> = { gt: '超过', lt: '未达', eq: '等于' };
const 计数范围表: Record<string, string> = {
    in_push: '本次 push 内',
    all_time: '从仓库创建至今',
    since: '指定时间之后',
};
const 模式表: Record<string, string> = { block: '硬拦截', warn: '仅告警' };

/** 反向表，用于无法识别时回退 */
function 取值(表: Record<string, string>, 键: unknown, 回退: string): string {
    const k = String(键 ?? '');
    return 表[k] ?? 回退;
}

/** "2026-09-20T20:00:00" → 六个下拉字段 */
function 拆日期时间(值: unknown, 前缀: string): Record<string, string> {
    const s = String(值 ?? '');
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
    const 年 = m?.[1] ?? '2026';
    const 月 = m?.[2] ?? '01';
    const 日 = m?.[3] ?? '01';
    const 时 = m?.[4] ?? '00';
    const 分 = m?.[5] ?? '00';
    const 秒 = m?.[6] ?? '00';
    return {
        [`${前缀}_年`]: 年,
        [`${前缀}_月`]: 月,
        [`${前缀}_日`]: 日,
        [`${前缀}_时`]: 时,
        [`${前缀}_分`]: 分,
        [`${前缀}_秒`]: 秒,
    };
}

/** 时区必须是积木下拉里的选项（UTC-12:00 ~ UTC+12:00，步长 30 分钟） */
function 合法时区(值: unknown): string {
    const s = String(值 ?? 'UTC+08:00');
    const m = s.match(/^UTC([+-])(\d{2}):(\d{2})$/);
    if (!m) return 'UTC+08:00';
    const 分 = parseInt(m[3], 10);
    const 时 = parseInt(m[2], 10);
    if (分 % 30 !== 0 || 时 > 12) return 'UTC+08:00';
    return s;
}

// ============================================================================
// 步骤分类：识别 CIB 自动生成的步骤，还原成对应的业务积木
// ============================================================================

function 是检出步骤(s: IR步骤): boolean {
    return typeof s.uses === 'string' && /^actions\/checkout@/.test(s.uses);
}

interface 编译识别结果 {
    工具链: string;
    包管理器: string;
    版本: string;
    构建命令: string;
    工作目录: string;
    缓存: string;
}

/** 尝试把一组步骤识别成「自动编译」积木的输入 */
function 识别自动编译(步骤: IR步骤[]): 编译识别结果 | null {
    const 构建步骤 = 步骤.find((s) => s.name === '构建' || s.keyword === '构建');
    if (!构建步骤) return null;

    const 安装 = 步骤.find((s) => s.name === '安装依赖' || s.keyword === '安装依赖');
    const setupNode = 步骤.find((s) => typeof s.uses === 'string' && s.uses.startsWith('actions/setup-node@'));
    const setupPython = 步骤.find((s) => typeof s.uses === 'string' && s.uses.startsWith('actions/setup-python@'));
    const setupJava = 步骤.find((s) => typeof s.uses === 'string' && s.uses.startsWith('actions/setup-java@'));
    const setupGo = 步骤.find((s) => typeof s.uses === 'string' && s.uses.startsWith('actions/setup-go@'));
    const setupRust = 步骤.find((s) => typeof s.uses === 'string' && s.uses.startsWith('dtolnay/rust-toolchain'));

    let 工具链 = '自定义';
    let 版本 = '';
    if (setupNode) {
        工具链 = 'Node';
        版本 = String(setupNode.with?.['node-version'] ?? '22');
    } else if (setupPython) {
        工具链 = 'Python';
        版本 = String(setupPython.with?.['python-version'] ?? '3.12');
    } else if (setupJava) {
        工具链 = 'Java';
        版本 = String(setupJava.with?.['java-version'] ?? '21');
    } else if (setupGo) {
        工具链 = 'Go';
        版本 = String(setupGo.with?.['go-version'] ?? '1.22');
    } else if (setupRust) {
        工具链 = 'Rust';
        版本 = String(setupRust.with?.toolchain ?? 'stable');
    }

    // 包管理器：优先看安装命令，其次看 pnpm setup
    let 包管理器 = 'pnpm';
    const 安装命令 = 安装?.run ?? '';
    if (/^npm /.test(安装命令)) 包管理器 = 'npm';
    else if (/^yarn /.test(安装命令)) 包管理器 = 'yarn';
    else if (/^bun /.test(安装命令)) 包管理器 = 'bun';
    else if (/^pnpm /.test(安装命令)) 包管理器 = 'pnpm';
    else if (步骤.some((s) => typeof s.uses === 'string' && s.uses.startsWith('pnpm/action-setup@'))) 包管理器 = 'pnpm';

    // 构建命令：去掉包管理器前缀
    let 构建命令 = 构建步骤.run ?? '';
    const 前缀m = 构建命令.match(/^(npm|pnpm|yarn|bun) run (.+)$/);
    if (前缀m) 构建命令 = 前缀m[2];

    const 工作目录 = 构建步骤['working-directory'] ?? '.';

    // 缓存：有 actions/cache 或有 setup 的 cache 参数即视为「开」
    const 有自定义缓存 = 步骤.some((s) => {
        if (typeof s.uses !== 'string' || !s.uses.startsWith('actions/cache@')) return false;
        const 关键字 = String(s.with?.key ?? '');
        return 关键字.startsWith('cache-'); // 只有自定义缓存的 key 以 cache- 开头
    });
    const 缓存开 =
        步骤.some((s) => s.with && typeof s.with === 'object' && (s.with as any).cache !== undefined) ||
        步骤.some((s) => typeof s.uses === 'string' && s.uses.startsWith('actions/cache@'));
    const 缓存 = 有自定义缓存 ? '自定义' : 缓存开 ? '开' : '关';

    return { 工具链, 包管理器, 版本, 构建命令, 工作目录, 缓存 };
}

function 识别部署Pages(步骤: IR步骤[]): Record<string, string> | null {
    const 部署 = 步骤.find((s) => typeof s.uses === 'string' && /peaceiris\/actions-gh-pages@/.test(s.uses));
    if (!部署) return null;
    const w = (部署.with ?? {}) as Record<string, unknown>;
    return {
        发布目录: String(w.publish_dir ?? './dist').replace(/^\.\//, ''),
        目标分支: String(w.publish_branch ?? 'gh-pages'),
        环境: 'production',
        环境URL: '',
        保留历史: w.keep_files === true || w.keep_files === 'true' ? '是' : '否',
        CNAME: String(w.cname ?? ''),
    };
}

// ============================================================================
// 节点 → 积木
// ============================================================================

/** 把一段步骤列表转成 TextNote 注释块（保留原始命令，信息不丢） */
function 步骤转文本注释(作业: IR作业): 积木状态 | null {
    if (作业.步骤.length === 0) return null;
    const 行: string[] = [];
    for (const s of 作业.步骤) {
        if (是检出步骤(s)) continue;
        const 标题 = s.name || s.uses || s.keyword || '步骤';
        行.push(`· ${标题}`);
        if (s.uses) 行.push(`  uses: ${s.uses}`);
        if (s.run) {
            const 首行 = s.run.split('\n')[0];
            行.push(`  ${首行.length > 60 ? 首行.slice(0, 60) + '…' : 首行}`);
        }
    }
    if (行.length === 0) return null;
    const 内容 = `【${作业.id}】\n${行.join('\n')}`;
    return {
        type: 'cib/text-note',
        fields: { 内容: 内容.length > 400 ? 内容.slice(0, 400) + '…' : 内容 },
    };
}

function 门禁转积木(门禁: IR门禁): 积木状态 | null {
    const 参数 = 门禁.参数;
    switch (门禁.blockId) {
        case 'cib/ownership-guard':
            return {
                type: 'cib/ownership-guard',
                fields: {
                    负责人表: String(参数['负责人表'] ?? ''),
                    操作类型: String(参数['操作类型'] ?? 'PR 合并'),
                    违规动作: String(参数['违规动作'] ?? '拒绝合并'),
                    豁免者: String(参数['豁免者'] ?? ''),
                },
            };
        case 'cib/branch-protect':
            return {
                type: 'cib/branch-protect',
                fields: {
                    保护分支: String(参数['保护分支'] ?? 'main,master'),
                    要求CI通过: String(参数['要求CI通过'] ?? '是'),
                    要求review数: String(参数['要求review数'] ?? '0'),
                    禁止操作: String(参数['禁止操作'] ?? ''),
                },
            };
        default:
            return null;
    }
}

function 条件转积木(条件: IR条件): 积木状态 {
    const 参数 = 条件.参数;
    if (条件.条件类型 === '时间' || 条件.blockId === 'cib/time-gate') {
        return {
            type: 'cib/time-gate',
            fields: {
                比较: String(参数['比较'] ?? '之后'),
                ...拆日期时间(参数['基准时间'], '基准时间'),
                时区: 合法时区(参数['时区']),
            },
        };
    }
    return {
        type: 'cib/count-gate',
        fields: {
            计数来源: 取值(计数来源表, 参数['计数来源'], '分支提交数'),
            比较: 取值(比较表, 参数['比较'], '超过'),
            阈值: String(参数['阈值'] ?? '50'),
            计数范围: 取值(计数范围表, 参数['计数范围'], '从仓库创建至今'),
            模式: 取值(模式表, 参数['模式'], '硬拦截'),
        },
    };
}

function 触发器转积木(t: IR触发器): 积木状态 {
    const 合法事件 = new Set(['push', 'pull_request', 'schedule', 'tag', 'workflow_dispatch']);
    return {
        type: 'cib/if-action',
        fields: { 事件: 合法事件.has(t.事件) ? t.事件 : 'push' },
    };
}

function 过滤转积木(f: IR过滤): 积木状态 {
    const 合法键 = new Set(['branches', 'paths', 'tags']);
    return {
        type: 'cib/if-branch',
        fields: {
            过滤键: 合法键.has(f.键) ? f.键 : 'branches',
            过滤值: f.值.join(','),
        },
    };
}

/** 把一串积木用 next 串成链 */
function 串链(积木: 积木状态[]): 积木状态 | null {
    if (积木.length === 0) return null;
    for (let i = 0; i < 积木.length - 1; i++) {
        积木[i].next = { block: 积木[i + 1] };
    }
    return 积木[0];
}

interface 上下文 {
    警告: string[];
    /** 需要额外保留的「原始步骤」文本框（会被放到积木图纸的独立列） */
    原步骤: 积木状态[];
}

/** 把作业的 needs 写进积木的「依赖的作业」字段，保证再次生成时依赖不丢 */
function 带依赖(积木: 积木状态, 作业: IR作业): 积木状态 {
    if (!作业.needs || 作业.needs.length === 0) return 积木;
    if (积木.type === 'cib/text-note') return 积木;
    积木.fields = { ...(积木.fields ?? {}), 依赖的作业: 作业.needs.join(', ') };
    return 积木;
}

/**
 * 作业 → 积木（识别成自动编译 / 部署 Pages，否则用成品校验承载）
 *
 * 自动编译 / 部署这类积木只保留了参数，原 YAML 里的其它步骤不能完整表达，
 * 因此额外留一个文本框把原始步骤写下来，确保用户能核对、信息不丢失。
 */
function 作业转积木(作业: IR作业, 上下文: 上下文): 积木状态 {
    const 部署 = 识别部署Pages(作业.步骤);
    if (部署) {
        return 带依赖({ type: 'cib/deploy-gh-pages', fields: 部署 }, 作业);
    }

    const 编译 = 识别自动编译(作业.步骤);
    // 有原生积木可以用时（如自动编译），只保留积木能表达的部分：
    // 原作业里的额外步骤（自定义 setup、额外脚本等）用文本框补在右侧，避免还原不完整时静默丢步骤。
    const 原步骤清单 = 作业.步骤.filter((s) => !是检出步骤(s));
    const 保真注释 = 编译 && 原步骤清单.length > 0 ? 步骤转文本注释(作业) : null;
    if (编译 && 作业.id !== 'gates') {
        const 积木: 积木状态 = {
            type: 'cib/build',
            fields: {
                工具链: 编译.工具链,
                包管理器: 编译.包管理器,
                版本: 编译.版本,
                构建命令: 编译.构建命令,
                工作目录: 编译.工作目录,
                缓存: 编译.缓存,
            },
        };
        if (保真注释) 上下文.原步骤.push(保真注释);
        return 带依赖(积木, 作业);
    }

    const 注释 = 步骤转文本注释(作业);
    if (注释) {
        // 没有专用积木的作业也要能"存在"在画布上——否则它的依赖关系无从表达。
        // 用「成品校验」承载：命令直接写原步骤，比塞一段说明文字更可读；
        // 多个作业各占一块，不会互相串成一条链。
        上下文.警告.push(
            `作业「${作业.id}」没有对应的专用积木，已用「成品校验」承载原步骤（可在画布上核对）`,
        );
        return 带依赖(
            {
                type: 'cib/test',
                fields: {
                    测试命令: 注释.fields?.['内容'] ?? '',
                    工作目录: '.',
                    超时分钟: '10',
                    上传报告: '否',
                },
            },
            作业,
        );
    }
    return { type: 'cib/text-note', fields: { 内容: `【${作业.id}】\n（无步骤）` } };
}

/** 积木是否有上下连接点（能放进语句槽）。文本框没有，不能嵌套。 */
function 有连接点(积木: 积木状态): boolean {
    return 积木.type !== 'cib/text-note';
}

/** 递归把节点链转成积木链（嵌套 = true 表示要放进语句槽） */
function 节点链转积木(节点: IRNode[], 上下文: 上下文, 嵌套 = false): 积木状态[] {
    const 结果: 积木状态[] = [];

    for (const 节点项 of 节点) {
        switch (节点项.kind) {
            case '触发器':
                结果.push(触发器转积木(节点项));
                break;
            case '过滤':
                结果.push(过滤转积木(节点项));
                break;
            case '门禁': {
                const 积木 = 门禁转积木(节点项);
                if (积木) 结果.push(积木);
                else 上下文.警告.push(`门禁「${节点项.blockId}」暂不支持还原，已跳过`);
                break;
            }
            case '条件': {
                const 积木 = 条件转积木(节点项);
                const 子链 = 串链(节点链转积木(节点项.条件成立时执行, 上下文, true));
                if (子链) 积木.inputs = { 执行块: { block: 子链 } };
                结果.push(积木);
                break;
            }
            case '判定': {
                const 积木: 积木状态 = { type: 'cib/if-workflow', fields: {} };
                const 通过 = 串链(节点链转积木(节点项.通过时, 上下文, true));
                const 失败 = 串链(节点链转积木(节点项.失败时, 上下文, true));
                if (通过 || 失败) {
                    积木.inputs = {};
                    if (通过) 积木.inputs!.通过块 = { block: 通过 };
                    if (失败) 积木.inputs!.失败块 = { block: 失败 };
                }
                结果.push(积木);
                break;
            }
            case '作业': {
                const 积木 = 作业转积木(节点项, 上下文);
                // 条件/判定 的语句槽里只能放可上下连接的积木；
                // 文本框没有连接点，塞进去 Blockly 会直接报错。
                if (!有连接点(积木) && 嵌套) {
                    上下文.警告.push(
                        `「${节点项.id}」只能以文本框形式表示，已放到画布空白处（条件槽里无法放置无连接点的积木）`,
                    );
                    上下文.原步骤.push(积木);
                    break;
                }
                结果.push(积木);
                break;
            }
            case '步骤':
                // 独立步骤（非作业内）不常见，用文本框记录
                上下文.警告.push(`发现游离的步骤「${节点项.name}」，已跳过`);
                break;
            default:
                上下文.警告.push(`未知节点类型，已跳过`);
        }
    }

    return 结果;
}

/**
 * IR 工作流 → 积木图纸（Blockly 工作区 JSON）
 *
 * 画布上的组织方式与手工搭建一致：
 *   行为条件（触发器+过滤） 放在左上，各种门禁/条件/作业依次向右排开。
 */
export function IR转积木图纸(工作流: {
    名称: string;
    节点: IRNode[];
}): 图纸结果 {
    const 上下文: 上下文 = { 警告: [], 原步骤: [] };

    const 触发器节点 = 工作流.节点.filter((n) => n.kind === '触发器');
    const 过滤节点 = 工作流.节点.filter((n) => n.kind === '过滤');
    const 其余节点 = 工作流.节点.filter((n) => n.kind !== '触发器' && n.kind !== '过滤');

    const 顶层: 积木状态[] = [];

    // 0. 工作流名称框（有名字才生成）
    if (工作流.名称?.trim()) {
        顶层.push({ type: 'cib/text-note', fields: { 内容: `${名称前缀}${工作流.名称.trim()}` } });
    }

    // 1. 触发器链：行为条件 → 分支条件
    const 触发器链: 积木状态[] = [];
    for (const t of 触发器节点) {
        触发器链.push(触发器转积木(t as IR触发器));
    }
    for (const f of 过滤节点) {
        触发器链.push(过滤转积木(f as IR过滤));
    }
    if (触发器链.length > 0) {
        // 第一个触发器作为链头（行为条件没有 previous），其余单独放置
        const [头, ...余] = 触发器链;
        顶层.push(头);
        if (余.length > 0) 顶层.push(...余);
    }

    // 2. 其余节点：门禁/条件/判定/作业 各自成链
    //    （同一段里能相连的节点已经由 节点链转积木 用 next 串起来了）
    for (const n of 其余节点) {
        const 链 = 节点链转积木([n], 上下文);
        if (链.length > 0) 顶层.push(串链(链)!);
    }

    // 3. 自动摆放坐标：积木本身自带连接关系，这里只给一个不重叠的初始位置
    const 列数 = 4;
    顶层.forEach((积木, i) => {
        积木.x = 40 + (i % 列数) * 列间距;
        积木.y = 40 + Math.floor(i / 列数) * 行间距;
    });

    // 4. 原始步骤的保真文本框：统一放在所有积木右侧的一列，方便核对
    const 最右 = 顶层.reduce((m, b) => Math.max(m, (b.x ?? 0) + 列间距), 列间距);
    上下文.原步骤.forEach((注释, i) => {
        注释.x = 最右;
        注释.y = 40 + i * 行间距;
        顶层.push(注释);
    });

    if (上下文.原步骤.length > 0) {
        上下文.警告.push(
            `有 ${上下文.原步骤.length} 个作业包含自动积木无法完整表达的步骤，已用「文本框」把原始命令保留在右侧`,
        );
    }

    return {
        图纸: { blocks: { languageVersion: 0, blocks: 顶层 } },
        警告: 上下文.警告,
    };
}
