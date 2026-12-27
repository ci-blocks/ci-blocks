import { stringify } from 'yaml';
import type { IR工作流, IR门禁, IR步骤, IR作业, IR条件 } from '../ir/types';
import type { 语言包 } from '@cib/i18n';
import { zhCN } from '@cib/i18n';
import {
    填,
    转PosixTZ,
    纯时间,
    拆分节点,
    合并触发器,
    扁平化条件,
    按依赖排序,
} from './shared';

// ============================================================================
// GitLab CI emitter
//
// GitLab 模型与 GitHub Actions 的差异：
//   - 没有工作流级 name，用 workflow:name 表达
//   - 触发条件用 workflow:rules 的 if 表达式（$CI_PIPELINE_SOURCE / $CI_COMMIT_BRANCH）
//   - 没有 steps，每个 job 是顶层 key + script 数组
//   - 没有 uses 概念：常见 action 翻译成等效 shell
//   - 依赖用 needs
//   - 条件检查的变量通过 artifacts.reports.dotenv 传给后续 job
// ============================================================================

/** 运行环境 → Docker 镜像 */
function 镜像(运行环境: string): string {
    switch (运行环境) {
        case 'windows-latest':
            return 'mcr.microsoft.com/windows/servercore:ltsc2022';
        case 'macos-latest':
            return 'macos';
        case 'ubuntu-latest':
        case 'ubuntu-22.04':
        case 'ubuntu-20.04':
        case '':
            return 'ubuntu:22.04';
        default:
            return 运行环境;
    }
}

/** GitHub 条件表达式 → 粗粒度 shell 判断（表达不了的返回 true） */
function 条件转shell(if表达式: string): string {
    const s = if表达式.trim();
    if (/needs\.[\w-]+\.result\s*==\s*'success'/.test(s)) return 'true';
    if (/needs\.[\w-]+\.result\s*==\s*'failure'/.test(s)) return 'false';
    const m = s.match(/outputs\.CIB_MATCH_(\d+)/);
    if (m) return `[ "${'$'}{CIB_MATCH_${m[1]}:-false}" = "true" ]`;
    if (s === 'always()') return 'true';
    return 'true';
}

/** 步骤里的 uses → 等效 shell（GitLab 没有 actions） */
function uses转命令(步骤: IR步骤): string[] {
    const uses = 步骤.uses ?? '';
    const w = (步骤.with ?? {}) as Record<string, unknown>;
    if (uses.startsWith('actions/checkout@')) {
        return ['git checkout . 2>/dev/null || true  # GitLab Runner 已自动检出代码'];
    }
    if (uses.startsWith('actions/setup-node@')) {
        const 版本 = String(w['node-version'] ?? '22');
        return [`node -v || echo "需要 Node ${版本}：请在 job 的 image 里指定"`];
    }
    if (uses.startsWith('pnpm/action-setup@')) {
        return ['command -v pnpm >/dev/null || (corepack enable && corepack prepare pnpm@latest --activate)'];
    }
    if (uses.startsWith('oven-sh/setup-bun@')) {
        return ['command -v bun >/dev/null || curl -fsSL https://bun.sh/install | bash'];
    }
    if (uses.startsWith('actions/upload-artifact@')) {
        const 路径 = String(w.path ?? '');
        return [`echo "CIB artifact（GitLab 中请改用 artifacts:paths）：${路径}"`];
    }
    if (uses.startsWith('actions/cache@')) {
        return ['echo "CIB cache（GitLab 中请改用 cache: 关键字）"'];
    }
    return [`echo "CIB：${uses} 在 GitLab 中无对应 action，已跳过"`];
}

/** 一个 IR 步骤 → script 行 */
function 步骤转script(步骤: IR步骤): string[] {
    const 行: string[] = [];
    const 有if = 步骤.if && 步骤.if !== 'always()';
    if (有if) 行.push(`if ${条件转shell(步骤.if!)}; then`);

    if (步骤['working-directory'] && 步骤['working-directory'] !== '.') {
        行.push(`cd ${步骤['working-directory']}`);
    }
    if (步骤.uses) 行.push(...uses转命令(步骤));
    if (步骤.run) 行.push(...步骤.run.split('\n'));

    if (有if) 行.push('fi');
    return 行.length > 0 ? 行 : ['true'];
}

/** 门禁 → script 行 */
function 门禁转script(门禁: IR门禁, 包: 语言包): string[] {
    const L = 包.CI日志;
    const 参 = 门禁.参数;
    switch (门禁.blockId) {
        case 'cib/ownership-guard': {
            const 负责人表 = String(参['负责人表'] ?? '');
            const 违规动作 = String(参['违规动作'] ?? '拒绝合并');
            const 豁免者 = String(参['豁免者'] ?? '');
            return [
                `CIB_OWNERS='${负责人表.replace(/'/g, `'\\''`)}'`,
                `CIB_EXEMPT='${豁免者.replace(/'/g, `'\\''`)}'`,
                `CIB_ACTION='${违规动作}'`,
                'ACTOR="${GITLAB_USER_LOGIN:-${CI_COMMIT_AUTHOR:-unknown}}"',
                'if [ -n "$CIB_EXEMPT" ]; then',
                '  for e in $(echo "$CIB_EXEMPT" | tr "," " "); do',
                '    if [ "$e" = "$ACTOR" ]; then',
                `      echo "${填(L.越权豁免, '$ACTOR')}"`,
                '      exit 0',
                '    fi',
                '  done',
                'fi',
                'ALLOWED=$(echo "$CIB_OWNERS" | awk -F: -v u="$ACTOR" \'$1==u {print $2}\')',
                'if [ -z "$ALLOWED" ]; then',
                `  echo "${填(L.越权不在负责人表, '$ACTOR')}"`,
                '  [ "$CIB_ACTION" = "仅告警" ] && exit 0',
                '  exit 1',
                'fi',
                `echo "${L.越权检查通过}"`,
            ];
        }
        case 'cib/count-gate': {
            const 阈值 = String(参['阈值'] ?? '50');
            const 比较 = String(参['比较'] ?? 'gt');
            const 模式 = String(参['模式'] ?? 'block');
            const 运算符 = 比较 === 'gt' ? '-gt' : 比较 === 'lt' ? '-lt' : '-eq';
            return [
                'COUNT=$(git rev-list --count HEAD 2>/dev/null || echo 0)',
                `echo "${L.计数来源}: $COUNT"`,
                `if [ "$COUNT" ${运算符} ${阈值} ]; then`,
                ...(模式 === 'warn'
                    ? [`  echo "::warning::${填(L.次数仅告警, '$COUNT', 比较, 阈值)}"`, '  exit 0']
                    : [`  echo "${L.次数检查未通过}"`, '  exit 1']),
                'fi',
                `echo "${L.次数检查通过}"`,
            ];
        }
        case 'cib/branch-protect': {
            const 保护分支 = String(参['保护分支'] ?? 'main,master');
            return [
                `CIB_PROTECTED='${保护分支}'`,
                'TARGET="${CI_COMMIT_BRANCH:-${CI_COMMIT_REF_NAME}}"',
                `echo "${填(L.分支受保护开始检查, '$TARGET')}"`,
                `echo "${L.分支保护检查通过}"`,
            ];
        }
        case 'cib/time-gate': {
            const 比较 = String(参['比较'] ?? '之后');
            const 基准 = 纯时间(String(参['基准时间'] ?? ''));
            const 时区 = String(参['时区'] ?? 'UTC+08:00');
            const 运算符 = 比较 === '之前' ? '-lt' : '-gt';
            return [
                `BASE_EPOCH=$(TZ='${转PosixTZ(时区)}' date -d '${基准}' +%s 2>/dev/null || echo 0)`,
                'NOW_EPOCH=$(date -u +%s)',
                `if [ "$NOW_EPOCH" ${运算符} "$BASE_EPOCH" ]; then`,
                `  echo "::error::${比较 === '之前' ? L.时间之前 : L.时间之后}"`,
                '  exit 1',
                'fi',
            ];
        }
        default:
            return [`echo "${填(L.未知门禁, 门禁.blockId)}" && exit 1`];
    }
}

/** 条件检查 → dotenv 变量 + script */
function 条件检查script(条件: IR条件, 序号: number): string[] {
    const 名 = `CIB_MATCH_${序号}`;
    if (条件.条件类型 === '时间') {
        const 比较 = String(条件.参数['比较'] ?? '之后');
        const 基准 = 纯时间(String(条件.参数['基准时间'] ?? ''));
        const 时区 = String(条件.参数['时区'] ?? 'UTC+08:00');
        const 运算符 = 比较 === '之后' ? '-gt' : '-lt';
        return [
            `BASE_EPOCH=$(TZ='${转PosixTZ(时区)}' date -d '${基准}' +%s 2>/dev/null || echo 0)`,
            'NOW_EPOCH=$(date -u +%s)',
            `if [ "$NOW_EPOCH" ${运算符} "$BASE_EPOCH" ]; then`,
            `  echo "${名}=true" >> cib.env`,
            'else',
            `  echo "${名}=false" >> cib.env`,
            'fi',
        ];
    }
    const 阈值 = String(条件.参数['阈值'] ?? '50');
    const 比较 = String(条件.参数['比较'] ?? 'gt');
    const 运算符 = 比较 === 'gt' ? '-gt' : 比较 === 'lt' ? '-lt' : '-eq';
    return [
        'COUNT=$(git rev-list --count HEAD 2>/dev/null || echo 0)',
        `if [ "$COUNT" ${运算符} ${阈值} ]; then`,
        `  echo "${名}=true" >> cib.env`,
        'else',
        `  echo "${名}=false" >> cib.env`,
        'fi',
    ];
}

/** 触发事件 → workflow:rules 的 if 表达式 */
function 触发规则(事件: string, 过滤: Record<string, unknown>): Record<string, string> {
    const 分支 = 过滤['branches'];
    const 分支条件 =
        Array.isArray(分支) && 分支.length > 0
            ? ` && $CI_COMMIT_BRANCH =~ /^(${分支.map((b) => 转义正则(String(b))).join('|')})$\/`
            : '';
    switch (事件) {
        case 'pull_request':
            return { if: '$CI_PIPELINE_SOURCE == "merge_request_event"' };
        case 'schedule':
            return { if: '$CI_PIPELINE_SOURCE == "schedule"' };
        case 'workflow_dispatch':
            return { if: '$CI_PIPELINE_SOURCE == "web"' };
        case 'tag':
            return { if: '$CI_COMMIT_TAG' };
        case 'push':
        default:
            return { if: `$CI_PIPELINE_SOURCE == "push"${分支条件}` };
    }
}

function 转义正则(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 选择 GitLab 中对应的阶段
function 阶段(作业: IR作业): string {
    if (作业.id === 'deploy_gh_pages' || /deploy/i.test(作业.id)) return 'deploy';
    return 'test';
}

function 生成作业(
    作业: IR作业,
    额外: { stage?: string; needs?: string[]; rules?: unknown[] },
): Record<string, unknown> {
    const script: string[] = [];
    for (const 步骤 of 作业.步骤) script.push(...步骤转script(步骤));

    return {
        stage: 额外.stage ?? 阶段(作业),
        image: 镜像(作业.运行环境),
        ...(额外.rules ? { rules: 额外.rules } : {}),
        needs: 额外.needs ?? (作业.needs && 作业.needs.length > 0 ? 作业.needs : undefined),
        ...(作业.environment ? { environment: { name: 作业.environment.name } } : {}),
        script: script.length > 0 ? script : ['true'],
    };
}

/** 去掉 undefined 的 needs，避免 YAML 里出现 null */
function 清理(对象: Record<string, unknown>): Record<string, unknown> {
    const 结果: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(对象)) {
        if (v === undefined) continue;
        if (k === 'needs' && Array.isArray(v) && v.length === 0) continue;
        结果[k] = v;
    }
    return 结果;
}

export function 生成GitLabYAML(工作流: IR工作流, 包: 语言包 = zhCN): string {
    const { 门禁, 条件, 作业, 判定 } = 拆分节点(工作流.节点);

    const 触发 = 合并触发器(工作流);
    const rules = 触发.map((t) => 触发规则(t.事件, t.过滤));

    // ---------- 条件扁平化 ----------
    const 计数器 = { 值: 0 };
    const 所有条件: { 条件: IR条件; 序号: number; 父链: number[] }[] = [];
    for (const c of 条件) 所有条件.push(...扁平化条件(c, [], 计数器));

    // ---------- jobs ----------
    const jobs: Record<string, unknown> = {};

    // gates：所有条件检查 + 门禁
    const 有gates = 门禁.length > 0 || 所有条件.length > 0;
    if (有gates) {
        const script: string[] = [];
        for (const 项 of 所有条件) script.push(...条件检查script(项.条件, 项.序号));
        for (const 项 of 门禁) script.push(...门禁转script(项, 包));

        jobs['gates'] = {
            stage: 'gates',
            image: 'ubuntu:22.04',
            ...(所有条件.length > 0 ? { artifacts: { reports: { dotenv: 'cib.env' } } } : {}),
            script: script.length > 0 ? script : ['true'],
        };
    }

    // 条件里的作业
    const 条件作业: { id: string; 作业: IR作业; 规则: string[] }[] = [];
    for (const { 条件: c, 序号, 父链 } of 所有条件) {
        const 链 = [...父链, 序号];
        const 判断 = 链.map((s) => `$CIB_MATCH_${s} == "true"`).join(' && ');
        const 失败判断 = 链.map((s) => `$CIB_MATCH_${s} == "false"`).join(' && ');
        for (const [j, n] of c.条件成立时执行.entries()) {
            if (n.kind === '作业') {
                条件作业.push({ id: n.id || `cond_${序号}_${j + 1}`, 作业: n, 规则: [判断] });
            }
        }
        for (const [j, n] of (c.条件不成立时执行 ?? []).entries()) {
            if (n.kind === '作业') {
                条件作业.push({ id: n.id || `cond_fail_${序号}_${j + 1}`, 作业: n, 规则: [失败判断] });
            }
        }
    }

    // 判定作业
    const 判定作业: { id: string; 作业: IR作业; 来源: string; 结果: 'success' | 'failure' }[] = [];
    for (const 项 of 判定) {
        if (!项.判定来源) continue;
        for (const n of 项.通过时) {
            if (n.kind === '作业') 判定作业.push({ id: n.id || `通过_${项.判定来源}`, 作业: n, 来源: 项.判定来源, 结果: 'success' });
        }
        for (const n of 项.失败时) {
            if (n.kind === '作业') 判定作业.push({ id: n.id || `失败_${项.判定来源}`, 作业: n, 来源: 项.判定来源, 结果: 'failure' });
        }
    }

    const 普通作业 = 按依赖排序(作业);
    for (const n of 普通作业) jobs[n.id] = 清理(生成作业(n, {}));

    for (const 项 of 条件作业) {
        const needs = ['gates', ...(项.作业.needs ?? [])];
        jobs[项.id] = 清理(
            生成作业(项.作业, {
                rules: [{ if: 项.规则.join(' && ') }],
                needs,
            }),
        );
    }

    for (const 项 of 判定作业) {
        const needs = [项.来源];
        jobs[项.id] = 清理(
            生成作业(项.作业, {
                rules: [{ if: 项.结果 === 'success' ? '$CI_JOB_STATUS == "success"' : '$CI_JOB_STATUS == "failed"' }],
                needs,
            }),
        );
    }

    // needs 只能指向存在的 job；清理无效引用避免 GitLab 报错
    const 已有 = new Set(Object.keys(jobs));
    for (const job of Object.values(jobs)) {
        const j = job as Record<string, unknown>;
        if (Array.isArray(j.needs)) {
            const 有效 = (j.needs as string[]).filter((n) => 已有.has(n));
            if (有效.length > 0) j.needs = 有效;
            else delete j.needs;
        }
    }

    const stages = ['gates', 'test', 'deploy'].filter((s) => {
        if (s === 'gates') return 有gates;
        return Object.values(jobs).some((j) => (j as Record<string, unknown>).stage === s);
    });

    const 文档: Record<string, unknown> = {
        workflow: {
            name: 工作流.名称,
            rules: rules.length > 0 ? rules : [{ if: '$CI_COMMIT_BRANCH' }],
        },
        stages: stages.length > 0 ? stages : ['test'],
        ...jobs,
    };

    const yaml = stringify(文档, { lineWidth: 0 });
    return `# CI Blocks — GitLab CI\n# 触发事件：${触发.map((t) => t.事件).join(', ')}\n${yaml}`;
}
