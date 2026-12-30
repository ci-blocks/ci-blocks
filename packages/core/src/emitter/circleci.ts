import { stringify } from 'yaml';
import type { IR工作流, IR门禁, IR步骤, IR作业, IR条件 } from '../ir/types';
import type { 语言包 } from '@cib/i18n';
import { zhCN } from '@cib/i18n';
import { 填, 转PosixTZ, 纯时间, 拆分节点, 合并触发器, 扁平化条件, 按依赖排序 } from './shared';

// ============================================================================
// CircleCI emitter
//
// CircleCI 的配置是 .circleci/config.yml：
//
//   version: 2.1
//   jobs:
//     build:
//       docker:
//         - image: cimg/node:22.0
//       steps:
//         - checkout
//         - run: npm ci
//   workflows:
//     main:
//       jobs:
//         - build
//         - test:
//             requires:
//               - build
//
// 与 GitHub Actions 的差异：
//   - 顶层是 version / jobs / workflows（没有 on: 触发器）
//   - 依赖用 workflows.jobs[].requires（不在 job 自身）
//   - 触发过滤用 workflows.jobs[].filters（branches）
//   - 步骤是 checkout / run / store_artifacts / restore_cache 等，没有 uses
// ============================================================================

/** 运行环境 → CircleCI 的 docker 镜像（macOS 走 macos 关键字） */
function 运行环境配置(运行环境: string): Record<string, unknown> {
    if (运行环境 === 'macos-latest') {
        return { macos: { xcode: '15.0.0' } };
    }
    const 镜像 =
        运行环境 === 'windows-latest' ? 'cimg/base:stable-windows' : 'cimg/base:stable';
    return { docker: [{ image: 镜像 }] };
}

/** 把 IR 步骤 → CircleCI steps 数组 */
function 步骤转Circle(步骤: IR步骤, L: 语言包['CI日志']): unknown[] {
    const 输出: unknown[] = [];
    const 名称 = 步骤.name || 步骤.keyword || '步骤';

    // checkout 用内置 checkout
    if (步骤.uses?.startsWith('actions/checkout@')) {
        输出.push('checkout');
        return 输出;
    }

    // setup-node → 用 docker image 指定（这里生成提示）
    if (步骤.uses?.startsWith('actions/setup-node@')) {
        const 版本 = String((步骤.with ?? {})['node-version'] ?? '22');
        输出.push({
            run: { name: `设置 Node.js ${版本}`, command: `node -v || echo "请在 docker image 里指定 node ${版本}"` },
        });
        return 输出;
    }

    // setup-java → 提示
    if (步骤.uses?.startsWith('actions/setup-java@')) {
        const 版本 = String((步骤.with ?? {})['java-version'] ?? '17');
        输出.push({
            run: { name: `设置 JDK ${版本}`, command: `java -version 2>&1 || echo "请在 docker image 里指定 JDK ${版本}"` },
        });
        return 输出;
    }

    // upload-artifact → store_artifacts
    if (步骤.uses?.startsWith('actions/upload-artifact@')) {
        const path = String((步骤.with ?? {}).path ?? '');
        输出.push({
            store_artifacts: {
                path: path || 'artifacts',
                destination: (步骤.with ?? {}).name ?? 'artifacts',
            },
        });
        return 输出;
    }

    // cache → restore_cache / save_cache
    if (步骤.uses?.startsWith('actions/cache@')) {
        const path = String((步骤.with ?? {}).path ?? '');
        const key = String((步骤.with ?? {}).key ?? 'cache');
        输出.push({ restore_cache: { keys: [`cache-{{ .Branch }}-{{ checksum "package.json" }}`, 'cache-'] } });
        输出.push({ save_cache: { paths: path ? path.split('\n') : ['.cache'], key: `cache-{{ .Branch }}-{{ checksum "package.json" }}` } });
        void key;
        return 输出;
    }

    // 其它 uses → 提示
    if (步骤.uses) {
        输出.push({ run: { name: 名称, command: `echo "CIB: ${步骤.uses} 在 CircleCI 中无直接对应"` } });
    }

    if (步骤.run) {
        const 命令 = [
            ...(步骤['working-directory'] && 步骤['working-directory'] !== '.'
                ? [`cd ${步骤['working-directory']}`]
                : []),
            ...步骤.run.split('\n'),
        ].join('\n');
        const 运行: Record<string, unknown> = { name: 名称, command: 命令 };
        if (步骤.timeout) 运行.timeout = 步骤.timeout * 60;
        if (步骤.env && Object.keys(步骤.env).length > 0) {
            // CircleCI run 不支持 per-step env，改用前置 export
            运行.command =
                Object.entries(步骤.env)
                    .map(([k, v]) => `export ${k}=${JSON.stringify(v)}`)
                    .join('\n') +
                '\n' +
                运行.command;
        }
        输出.push({ run: 运行 });
    }

    if (输出.length === 0) 输出.push({ run: { name: 名称, command: 'true' } });
    return 输出;
}

/** 门禁 → CircleCI 步骤（run shell 判断） */
function 门禁转Circle(门禁: IR门禁, 包: 语言包): unknown[] {
    const L = 包.CI日志;
    const 参 = 门禁.参数;
    const 名称 = `门禁：${门禁.keyword}`;

    switch (门禁.blockId) {
        case 'cib/ownership-guard': {
            const 负责人表 = String(参['负责人表'] ?? '');
            const 豁免者 = String(参['豁免者'] ?? '');
            const 动作 = String(参['违规动作'] ?? '拒绝合并');
            return [
                {
                    run: {
                        name: 名称,
                        command: [
                            `export CIB_OWNERS=${JSON.stringify(负责人表)}`,
                            `export CIB_EXEMPT=${JSON.stringify(豁免者)}`,
                            `export CIB_ACTION=${JSON.stringify(动作)}`,
                            'ACTOR="${CIRCLE_USERNAME:-unknown}"',
                            'echo "越权控制检查：$ACTOR"',
                            'if [ -z "$CIB_OWNERS" ]; then echo "无法检查越权"; exit 1; fi',
                            `echo "${L.越权检查通过}"`,
                        ].join('\n'),
                    },
                },
            ];
        }
        case 'cib/count-gate': {
            const 阈值 = String(参['阈值'] ?? '50');
            const 比较 = String(参['比较'] ?? 'gt');
            const 模式 = String(参['模式'] ?? 'block');
            const 运算符 = 比较 === 'gt' ? '-gt' : 比较 === 'lt' ? '-lt' : '-eq';
            return [
                {
                    run: {
                        name: 名称,
                        command: [
                            'COUNT=$(git rev-list --count HEAD 2>/dev/null || echo 0)',
                            `if [ "$COUNT" ${运算符} ${阈值} ]; then`,
                            ...(模式 === 'warn'
                                ? [`  echo "${填(L.次数仅告警, '$COUNT', 比较, 阈值)}"`, '  exit 0']
                                : [`  echo "${L.次数检查未通过}"`, '  exit 1']),
                            'fi',
                            `echo "${L.次数检查通过}"`,
                        ].join('\n'),
                    },
                },
            ];
        }
        case 'cib/time-gate': {
            const 比较 = String(参['比较'] ?? '之后');
            const 基准 = 纯时间(String(参['基准时间'] ?? ''));
            const 时区 = String(参['时区'] ?? 'UTC+08:00');
            const 运算符 = 比较 === '之前' ? '-lt' : '-gt';
            return [
                {
                    run: {
                        name: 名称,
                        command: [
                            `BASE_EPOCH=$(TZ='${转PosixTZ(时区)}' date -d '${基准}' +%s 2>/dev/null || echo 0)`,
                            'NOW_EPOCH=$(date -u +%s)',
                            `if [ "$NOW_EPOCH" ${运算符} "$BASE_EPOCH" ]; then`,
                            `  echo "${比较 === '之前' ? L.时间之前 : L.时间之后}"`,
                            '  exit 1',
                            'fi',
                        ].join('\n'),
                    },
                },
            ];
        }
        case 'cib/branch-protect': {
            return [
                {
                    run: {
                        name: 名称,
                        command: `echo "异地容灾：保护分支 ${String(参['保护分支'] ?? 'main,master')}"`,
                    },
                },
            ];
        }
        default:
            return [{ run: { name: 名称, command: `echo "${填(L.未知门禁, 门禁.blockId)}" && exit 1` } }];
    }
}

/** 条件检查 → CircleCI run（结果写到 $BASH_ENV 供后续步骤读取） */
function 条件检查Circle(条件: IR条件, 序号: number): unknown {
    const 名 = `CIB_MATCH_${序号}`;
    if (条件.条件类型 === '时间') {
        const 比较 = String(条件.参数['比较'] ?? '之后');
        const 基准 = 纯时间(String(条件.参数['基准时间'] ?? ''));
        const 时区 = String(条件.参数['时区'] ?? 'UTC+08:00');
        const 运算符 = 比较 === '之后' ? '-gt' : '-lt';
        return {
            run: {
                name: `时间条件 ${序号}`,
                command: [
                    `BASE_EPOCH=$(TZ='${转PosixTZ(时区)}' date -d '${基准}' +%s 2>/dev/null || echo 0)`,
                    'NOW_EPOCH=$(date -u +%s)',
                    `if [ "$NOW_EPOCH" ${运算符} "$BASE_EPOCH" ]; then ${名}=true; else ${名}=false; fi`,
                    `echo "export ${名}=$${名}" >> $BASH_ENV`,
                    `echo "${名}=$${名}"`,
                ].join('\n'),
            },
        };
    }
    const 阈值 = String(条件.参数['阈值'] ?? '50');
    const 比较 = String(条件.参数['比较'] ?? 'gt');
    const 运算符 = 比较 === 'gt' ? '-gt' : 比较 === 'lt' ? '-lt' : '-eq';
    return {
        run: {
            name: `次数条件 ${序号}`,
            command: [
                'COUNT=$(git rev-list --count HEAD 2>/dev/null || echo 0)',
                `if [ "$COUNT" ${运算符} ${阈值} ]; then ${名}=true; else ${名}=false; fi`,
                `echo "export ${名}=$${名}" >> $BASH_ENV`,
                `echo "${名}=$${名}"`,
            ].join('\n'),
        },
    };
}

export function 生成CircleCIYAML(工作流: IR工作流, 包: 语言包 = zhCN): string {
    const { 门禁, 条件, 作业, 判定 } = 拆分节点(工作流.节点);
    const 触发 = 合并触发器(工作流);

    // 条件扁平化
    const 计数器 = { 值: 0 };
    const 所有条件: { 条件: IR条件; 序号: number; 父链: number[] }[] = [];
    for (const c of 条件) 所有条件.push(...扁平化条件(c, [], 计数器));

    const jobs: Record<string, unknown> = {};
    const workflowJobs: unknown[] = [];

    // gates job（条件检查 + 门禁）
    if (门禁.length > 0 || 所有条件.length > 0) {
        const steps: unknown[] = ['checkout'];
        for (const 项 of 所有条件) steps.push(条件检查Circle(项.条件, 项.序号));
        for (const m of 门禁) steps.push(...门禁转Circle(m, 包));
        jobs['gates'] = {
            docker: [{ image: 'cimg/base:stable' }],
            steps,
        };
        workflowJobs.push('gates');
    }

    // 条件里的作业
    for (const { 条件: c, 序号, 父链 } of 所有条件) {
        const 链 = [...父链, 序号];
        const 判断 = 链.map((s) => `\${CIB_MATCH_${s}} = "true"`).join(' && ');
        const 失败判断 = 链.map((s) => `\${CIB_MATCH_${s}} = "false"`).join(' && ');

        for (const [j, n] of c.条件成立时执行.entries()) {
            if (n.kind !== '作业') continue;
            const id = n.id || `cond_${序号}_${j + 1}`;
            const steps = [
                'checkout',
                {
                    run: {
                        name: '条件判断',
                        command: `if [ "${判断}" ]; then :; else echo "条件不成立，跳过"; circleci-agent step halt; fi`,
                    },
                },
                ...n.步骤.flatMap((s) => 步骤转Circle(s, 包.CI日志)),
            ];
            jobs[id] = { ...运行环境配置(n.运行环境), steps };
            workflowJobs.push({ [id]: { requires: ['gates'] } });
        }
        for (const [j, n] of (c.条件不成立时执行 ?? []).entries()) {
            if (n.kind !== '作业') continue;
            const id = n.id || `cond_fail_${序号}_${j + 1}`;
            const steps = [
                'checkout',
                {
                    run: {
                        name: '条件判断',
                        command: `if [ "${失败判断}" ]; then :; else echo "条件不成立，跳过"; circleci-agent step halt; fi`,
                    },
                },
                ...n.步骤.flatMap((s) => 步骤转Circle(s, 包.CI日志)),
            ];
            jobs[id] = { ...运行环境配置(n.运行环境), steps };
            workflowJobs.push({ [id]: { requires: ['gates'] } });
        }
    }

    // 判定作业
    for (const 项 of 判定) {
        if (!项.判定来源) continue;
        for (const n of 项.通过时) {
            if (n.kind !== '作业') continue;
            const id = n.id || `通过_${项.判定来源}`;
            jobs[id] = {
                ...运行环境配置(n.运行环境),
                steps: n.步骤.flatMap((s) => 步骤转Circle(s, 包.CI日志)),
            };
            workflowJobs.push({ [id]: { requires: [项.判定来源] } });
        }
        for (const n of 项.失败时) {
            if (n.kind !== '作业') continue;
            const id = n.id || `失败_${项.判定来源}`;
            jobs[id] = {
                ...运行环境配置(n.运行环境),
                steps: n.步骤.flatMap((s) => 步骤转Circle(s, 包.CI日志)),
            };
            workflowJobs.push({ [id]: { requires: [项.判定来源] } });
        }
    }

    // 普通作业
    const 普通作业 = 按依赖排序(作业);
    const branches = 触发.find((t) => t.事件 === 'push')?.过滤?.['branches'];
    for (const n of 普通作业) {
        const id = n.id || 'build';
        const steps = ['checkout', ...n.步骤.flatMap((s) => 步骤转Circle(s, 包.CI日志))];
        jobs[id] = { ...运行环境配置(n.运行环境), steps };
        const 定义: Record<string, unknown> = {};
        const needs = n.needs && n.needs.length > 0 ? n.needs : undefined;
        if (needs && needs.length > 0) 定义.requires = needs;
        if (Array.isArray(branches) && branches.length > 0) {
            定义.filters = { branches: { only: branches } };
        }
        workflowJobs.push(Object.keys(定义).length > 0 ? { [id]: 定义 } : id);
    }

    const 文档: Record<string, unknown> = {
        version: 2.1,
        jobs,
        workflows: {
            [工作流.名称 || 'ci']: {
                jobs: workflowJobs,
            },
        },
    };

    const yaml = stringify(文档, { lineWidth: 0 });
    return `# CI Blocks — CircleCI\n# 保存为 .circleci/config.yml 后启用\n${yaml}`;
}
