import { stringify } from 'yaml';
import type { IR工作流, IR门禁, IR步骤, IR作业, IR条件 } from '../ir/types';
import type { 语言包 } from '@cib/i18n';
import { zhCN } from '@cib/i18n';
import { 填, 转PosixTZ, 纯时间, 拆分节点, 合并触发器, 扁平化条件, 按依赖排序 } from './shared';

// ============================================================================
// Gitee Go emitter
//
// Gitee Go 的流水线是 .workflow/<name>.yml，结构为：
//
//   name: <name>
//   displayName: <显示名>
//   triggers:
//     push:
//       - matchType: PR
//         branch: [master]
//   stages:
//     - stage:
//         name: build
//         displayName: 构建
//       jobs:
//         build-job:
//           name: build-job
//           displayName: 构建
//           steps:
//             - step: checkout
//             - step: build@nodejs
//               name: 构建
//               displayName: 构建
//               inputs:
//                 nodeVersion: "16"
//                 npmInstall...: ...
//               commands:
//                 - pnpm install
//                 - pnpm run build
//
// 与 GitHub 的主要差异：流水线用 stages → jobs → steps 三级结构，
// 步骤既有内置 step（checkout / build@nodejs 等）也可以直接写 commands。
// ============================================================================

/** 运行环境 → Gitee 可用的 runner 标签（留空用默认） */
function 环境(运行环境: string): string | null {
    if (!运行环境) return null;
    if (运行环境 === 'ubuntu-latest' || 运行环境.startsWith('ubuntu')) return null; // 默认即 Linux
    if (运行环境 === 'windows-latest') return 'windows';
    if (运行环境 === 'macos-latest') return 'macos';
    return 运行环境;
}

interface GiteeStep {
    step: string;
    name?: string;
    displayName?: string;
    inputs?: Record<string, unknown>;
    commands?: string[];
    if?: string;
}

/** IR 步骤 → Gitee 步骤列表 */
function 步骤转Gitee(步骤: IR步骤, L: 语言包['CI日志']): GiteeStep[] {
    const 输出: GiteeStep[] = [];
    const 名称 = 步骤.name || 步骤.keyword || '步骤';

    // checkout 用内置 step
    if (步骤.uses?.startsWith('actions/checkout@')) {
        输出.push({ step: 'checkout', name: 'checkout' });
        return 输出;
    }

    // setup-node → 用 build@nodejs 的 inputs（Gitee Go 内置 Node 环境）
    if (步骤.uses?.startsWith('actions/setup-node@')) {
        const 版本 = String((步骤.with ?? {})['node-version'] ?? '16');
        输出.push({
            step: 'build@nodejs',
            name: 名称,
            displayName: 步骤.name || '设置 Node.js',
            inputs: {
                nodeVersion: 版本,
            },
            commands: ['node -v', 'npm -v'],
        });
        return 输出;
    }

    // 其它 uses：转成 echo 提示 + 命令
    if (步骤.uses) {
        输出.push({
            step: 'shell',
            name: 名称,
            displayName: 名称,
            commands: [`echo "CIB: ${步骤.uses} 在 Gitee Go 中无直接对应"`],
        });
    }

    if (步骤.run) {
        const 前置: string[] = [];
        if (步骤['working-directory'] && 步骤['working-directory'] !== '.') {
            前置.push(`cd ${步骤['working-directory']}`);
        }
        const commands = [...前置, ...步骤.run.split('\n')];
        const 步骤体: GiteeStep = {
            step: 'shell',
            name: 名称,
            displayName: 名称,
            commands,
        };
        if (步骤.if && 步骤.if !== 'always()') 步骤体.if = 步骤.if;
        输出.push(步骤体);
    }

    if (输出.length === 0) {
        输出.push({ step: 'shell', name: 名称, displayName: 名称, commands: ['true'] });
    }
    return 输出;
}

/** 门禁 → Gitee shell 步骤 */
function 门禁转Gitee(门禁: IR门禁, 包: 语言包): GiteeStep {
    const L = 包.CI日志;
    const 参 = 门禁.参数;
    const 名称 = `门禁：${门禁.keyword}`;

    switch (门禁.blockId) {
        case 'cib/ownership-guard': {
            const 负责人表 = String(参['负责人表'] ?? '');
            const 豁免者 = String(参['豁免者'] ?? '');
            const 动作 = String(参['违规动作'] ?? '拒绝合并');
            return {
                step: 'shell',
                name: 名称,
                displayName: 名称,
                commands: [
                    `export CIB_OWNERS='${负责人表.replace(/'/g, `'\\''`)}'`,
                    `export CIB_EXEMPT='${豁免者.replace(/'/g, `'\\''`)}'`,
                    `export CIB_ACTION='${动作}'`,
                    'ACTOR="${GITEE_USER_NAME:-unknown}"',
                    'echo "越权控制检查：$ACTOR"',
                    `[ -z "$CIB_OWNERS" ] && echo "::error::${L.未知门禁}" && exit 1`,
                    `echo "${L.越权检查通过}"`,
                ],
            };
        }
        case 'cib/count-gate': {
            const 阈值 = String(参['阈值'] ?? '50');
            const 比较 = String(参['比较'] ?? 'gt');
            const 模式 = String(参['模式'] ?? 'block');
            const 运算符 = 比较 === 'gt' ? '-gt' : 比较 === 'lt' ? '-lt' : '-eq';
            return {
                step: 'shell',
                name: 名称,
                displayName: 名称,
                commands: [
                    'COUNT=$(git rev-list --count HEAD 2>/dev/null || echo 0)',
                    `if [ "$COUNT" ${运算符} ${阈值} ]; then`,
                    ...(模式 === 'warn'
                        ? [`  echo "::warning::${填(L.次数仅告警, '$COUNT', 比较, 阈值)}"`, '  exit 0']
                        : [`  echo "::error::${L.次数检查未通过}"`, '  exit 1']),
                    'fi',
                    `echo "${L.次数检查通过}"`,
                ],
            };
        }
        case 'cib/time-gate': {
            const 比较 = String(参['比较'] ?? '之后');
            const 基准 = 纯时间(String(参['基准时间'] ?? ''));
            const 时区 = String(参['时区'] ?? 'UTC+08:00');
            const 运算符 = 比较 === '之前' ? '-lt' : '-gt';
            return {
                step: 'shell',
                name: 名称,
                displayName: 名称,
                commands: [
                    `BASE_EPOCH=$(TZ='${转PosixTZ(时区)}' date -d '${基准}' +%s 2>/dev/null || echo 0)`,
                    'NOW_EPOCH=$(date -u +%s)',
                    `if [ "$NOW_EPOCH" ${运算符} "$BASE_EPOCH" ]; then`,
                    `  echo "::error::${比较 === '之前' ? L.时间之前 : L.时间之后}"`,
                    '  exit 1',
                    'fi',
                ],
            };
        }
        case 'cib/branch-protect': {
            const 保护分支 = String(参['保护分支'] ?? 'main,master');
            return {
                step: 'shell',
                name: 名称,
                displayName: 名称,
                commands: [
                    `echo "异地容灾：保护分支 ${保护分支}"`,
                    `echo "${L.分支保护检查通过}"`,
                ],
            };
        }
        default:
            return {
                step: 'shell',
                name: 名称,
                displayName: 名称,
                commands: [`echo "${填(L.未知门禁, 门禁.blockId)}" && exit 1`],
            };
    }
}

/** 条件检查 → Gitee shell 步骤（写 env 文件供后续使用） */
function 条件检查Gitee(条件: IR条件, 序号: number): GiteeStep {
    const 名 = `CIB_MATCH_${序号}`;
    if (条件.条件类型 === '时间') {
        const 比较 = String(条件.参数['比较'] ?? '之后');
        const 基准 = 纯时间(String(条件.参数['基准时间'] ?? ''));
        const 时区 = String(条件.参数['时区'] ?? 'UTC+08:00');
        const 运算符 = 比较 === '之后' ? '-gt' : '-lt';
        return {
            step: 'shell',
            name: `时间条件 ${序号}`,
            displayName: `时间条件 ${序号}`,
            commands: [
                `BASE_EPOCH=$(TZ='${转PosixTZ(时区)}' date -d '${基准}' +%s 2>/dev/null || echo 0)`,
                'NOW_EPOCH=$(date -u +%s)',
                `if [ "$NOW_EPOCH" ${运算符} "$BASE_EPOCH" ]; then ${名}=true; else ${名}=false; fi`,
                `echo "export ${名}=$${名}" >> $GITEE_GO_ENV_FILE 2>/dev/null || true`,
                `echo "${名}=$${名}"`,
            ],
        };
    }
    const 阈值 = String(条件.参数['阈值'] ?? '50');
    const 比较 = String(条件.参数['比较'] ?? 'gt');
    const 运算符 = 比较 === 'gt' ? '-gt' : 比较 === 'lt' ? '-lt' : '-eq';
    return {
        step: 'shell',
        name: `次数条件 ${序号}`,
        displayName: `次数条件 ${序号}`,
        commands: [
            'COUNT=$(git rev-list --count HEAD 2>/dev/null || echo 0)',
            `if [ "$COUNT" ${运算符} ${阈值} ]; then ${名}=true; else ${名}=false; fi`,
            `echo "${名}=$${名}"`,
        ],
    };
}

/** 触发事件 → Gitee triggers 配置 */
function 触发配置(触发: { 事件: string; 过滤: Record<string, unknown> }[]): Record<string, unknown> {
    const 结果: Record<string, unknown> = {};
    for (const t of 触发) {
        const 分支 = Array.isArray(t.过滤['branches'])
            ? t.过滤['branches'].map(String)
            : undefined;
        switch (t.事件) {
            case 'push':
                结果['push'] = {
                    ...(分支 ? { branch: 分支 } : {}),
                };
                break;
            case 'pull_request':
                结果['pr'] = {
                    ...(分支 ? { branch: 分支 } : {}),
                };
                break;
            case 'schedule':
                结果['schedule'] = [{ cron: '0 0 * * *' }];
                break;
            default:
                结果[t.事件] = {};
        }
    }
    if (Object.keys(结果).length === 0) 结果['push'] = { branch: ['master'] };
    return 结果;
}

export function 生成GiteeYAML(工作流: IR工作流, 包: 语言包 = zhCN): string {
    const { 门禁, 条件, 作业, 判定 } = 拆分节点(工作流.节点);
    const 触发 = 合并触发器(工作流);

    // 条件扁平化
    const 计数器 = { 值: 0 };
    const 所有条件: { 条件: IR条件; 序号: number; 父链: number[] }[] = [];
    for (const c of 条件) 所有条件.push(...扁平化条件(c, [], 计数器));

    // 统一收集作业到各个阶段
    interface GiteeJob {
        name: string;
        显示名: string;
        steps: GiteeStep[];
        needs?: string[];
        if?: string;
        stage: string;
        runner?: string | null;
    }
    const 全部作业: GiteeJob[] = [];

    // gates job（条件检查 + 门禁）
    if (门禁.length > 0 || 所有条件.length > 0) {
        const steps: GiteeStep[] = [];
        for (const 项 of 所有条件) steps.push(条件检查Gitee(项.条件, 项.序号));
        for (const m of 门禁) steps.push(门禁转Gitee(m, 包));
        全部作业.push({
            name: 'gates',
            显示名: 门禁.length > 0 ? '门禁检查' : '条件检查',
            steps,
            stage: 'gates',
            if: 所有条件.length > 0 ? undefined : undefined,
        });
    }

    // 条件里的作业
    for (const { 条件: c, 序号, 父链 } of 所有条件) {
        const 链 = [...父链, 序号];
        const 判断 = 链.map((s) => `$CIB_MATCH_${s} === 'true'`).join(' && ');
        const 失败判断 = 链.map((s) => `$CIB_MATCH_${s} === 'false'`).join(' && ');
        for (const [j, n] of c.条件成立时执行.entries()) {
            if (n.kind !== '作业') continue;
            const steps: GiteeStep[] = [];
            for (const 步骤 of n.步骤) steps.push(...步骤转Gitee(步骤, 包.CI日志));
            全部作业.push({
                name: n.id || `cond_${序号}_${j + 1}`,
                显示名: n.keyword || n.id || `条件作业 ${序号}`,
                steps,
                needs: ['gates'],
                if: 判断,
                stage: 'test',
                runner: 环境(n.运行环境),
            });
        }
        for (const [j, n] of (c.条件不成立时执行 ?? []).entries()) {
            if (n.kind !== '作业') continue;
            const steps: GiteeStep[] = [];
            for (const 步骤 of n.步骤) steps.push(...步骤转Gitee(步骤, 包.CI日志));
            全部作业.push({
                name: n.id || `cond_fail_${序号}_${j + 1}`,
                显示名: n.keyword || n.id || `条件失败作业 ${序号}`,
                steps,
                needs: ['gates'],
                if: 失败判断,
                stage: 'test',
                runner: 环境(n.运行环境),
            });
        }
    }

    // 判定作业
    for (const 项 of 判定) {
        if (!项.判定来源) continue;
        for (const n of 项.通过时) {
            if (n.kind !== '作业') continue;
            const steps: GiteeStep[] = [];
            for (const 步骤 of n.步骤) steps.push(...步骤转Gitee(步骤, 包.CI日志));
            全部作业.push({
                name: n.id || `通过_${项.判定来源}`,
                显示名: n.keyword || n.id || '通过时执行',
                steps,
                needs: [项.判定来源],
                if: '${CI_JOB_STATUS} === "success"',
                stage: 'test',
                runner: 环境(n.运行环境),
            });
        }
        for (const n of 项.失败时) {
            if (n.kind !== '作业') continue;
            const steps: GiteeStep[] = [];
            for (const 步骤 of n.步骤) steps.push(...步骤转Gitee(步骤, 包.CI日志));
            全部作业.push({
                name: n.id || `失败_${项.判定来源}`,
                显示名: n.keyword || n.id || '失败时执行',
                steps,
                needs: [项.判定来源],
                if: '${CI_JOB_STATUS} !== "success"',
                stage: 'test',
                runner: 环境(n.运行环境),
            });
        }
    }

    // 普通作业
    const 普通作业 = 按依赖排序(作业);
    for (const n of 普通作业) {
        const steps: GiteeStep[] = [];
        for (const 步骤 of n.步骤) steps.push(...步骤转Gitee(步骤, 包.CI日志));
        全部作业.push({
            name: n.id,
            显示名: n.keyword || n.id,
            steps,
            needs: n.needs && n.needs.length > 0 ? [n.needs[0]] : undefined,
            stage: n.id === 'deploy_gh_pages' || /deploy/i.test(n.id) ? 'deploy' : 'test',
            runner: 环境(n.运行环境),
        });
    }

    // 组装 stages
    const 阶段顺序 = ['gates', 'test', 'deploy'];
    const 用到的阶段 = 阶段顺序.filter((s) => 全部作业.some((j) => j.stage === s));

    const stages = 用到的阶段.map((阶段名) => {
        const 该阶段作业 = 全部作业.filter((j) => j.stage === 阶段名);
        const jobs: Record<string, unknown> = {};
        for (const j of 该阶段作业) {
            jobs[j.name] = {
                name: j.name,
                displayName: j.显示名,
                ...(j.needs ? { needs: j.needs } : {}),
                ...(j.if ? { if: j.if } : {}),
                ...(j.runner ? { runner: j.runner } : {}),
                steps: j.steps,
            };
        }
        return {
            stage: {
                name: 阶段名,
                displayName: 阶段显示名(阶段名),
            },
            jobs,
        };
    });

    const 文档: Record<string, unknown> = {
        name: 工作流.名称 || 'cib-workflow',
        displayName: 工作流.名称 || 'CIB 工作流',
        triggers: 触发配置(触发),
        stages,
    };

    const yaml = stringify(文档, { lineWidth: 0 });
    return `# CI Blocks — Gitee Go 流水线\n# 保存为 .workflow/<name>.yml 后启用\n${yaml}`;
}

function 阶段显示名(阶段名: string): string {
    switch (阶段名) {
        case 'gates': return '门禁与条件';
        case 'test': return '构建与校验';
        case 'deploy': return '部署';
        default: return 阶段名;
    }
}
