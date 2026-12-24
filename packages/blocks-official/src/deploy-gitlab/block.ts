import { 定义积木, type IRNode, type IR步骤 } from '@cib/block-sdk';

export interface 部署GitLab输入 {
    发布目录: string;
    环境: string;
    环境URL?: string;
    部署方式: 'GitLab Pages' | '通用 Pages';
    目标分支?: string;
    保留历史?: '是' | '否';
}

export const 部署GitLab = 定义积木<部署GitLab输入>({
    id: 'cib/deploy-gitlab',
    keyword: '部署到 GitLab',
    aliases: ['GitLab Pages', 'GitLab 部署', 'gitlab-pages'],
    version: '0.1.0',
    category: '部署',
    meta: {
        icon: '🦊',
        author: 'CIB 官方',
        license: 'MIT',
        描述: '把构建产物发布到 GitLab Pages（.gitlab-ci.yml 的 pages 作业）',
        tags: ['部署', 'GitLab', 'GitLab Pages'],
    },
    schema: [
        {
            键: '发布目录',
            类型: '文本',
            必填: true,
            默认: 'public',
            说明: '要发布的目录，如 public、dist',
        },
        {
            键: '环境',
            类型: '文本',
            默认: 'production',
            说明: '部署环境名，如 production、staging',
        },
        {
            键: '环境URL',
            类型: '文本',
            说明: '部署后的 URL，如 https://user.gitlab.io/repo',
        },
        {
            键: '部署方式',
            类型: '枚举',
            选项: ['GitLab Pages', '通用 Pages'],
            默认: 'GitLab Pages',
            说明: 'GitLab Pages 用 pages 作业；通用 Pages 用 shell 推送到目标分支',
        },
        {
            键: '目标分支',
            类型: '文本',
            默认: 'gh-pages',
            说明: '通用 Pages 模式下推送到的分支',
        },
        {
            键: '保留历史',
            类型: '枚举',
            选项: ['是', '否'],
            默认: '否',
            说明: '通用 Pages 模式下是否保留分支旧文件',
        },
    ],
    生成IR: (输入): IRNode[] => {
        const 发布目录 = 输入.发布目录 ?? 'public';
        const 环境 = 输入.环境 ?? 'production';
        const 环境URL = 输入.环境URL ?? '';
        const 部署方式 = 输入.部署方式 ?? 'GitLab Pages';
        const 目标分支 = 输入.目标分支 ?? 'gh-pages';
        const 保留历史 = 输入.保留历史 ?? '否';

        const 步骤: IR步骤[] = [];

        步骤.push({
            kind: '步骤',
            keyword: '检出代码',
            name: '检出代码',
            uses: 'actions/checkout@v4',
        });

        if (部署方式 === 'GitLab Pages') {
            // GitLab Pages 原生：pages 作业把 public 目录发布为站点
            步骤.push({
                kind: '步骤',
                keyword: '发布 Pages',
                name: '发布到 GitLab Pages',
                run: [
                    'mkdir -p public',
                    `cp -r ./${发布目录}/. public/`,
                    'echo "GitLab Pages 将发布 public 目录"',
                ].join('\n'),
            });
        } else {
            // 通用 Pages：把产物推到目标分支
            步骤.push({
                kind: '步骤',
                keyword: '部署到目标分支',
                name: '部署到目标分支',
                run: [
                    'set -e',
                    `TARGET_BRANCH="${目标分支}"`,
                    'git config user.email "ci@cib.local"',
                    'git config user.name "CI Blocks"',
                    'git checkout -B "$TARGET_BRANCH"',
                    'rm -rf ./*',
                    'git add -A || true',
                    `cp -r ./${发布目录}/. . || true`,
                    'git add -A',
                    'git commit -m "deploy: $(date -u +%Y-%m-%dT%H:%M:%SZ)" || echo "no changes"',
                    'git push origin "$TARGET_BRANCH" --force',
                ].join('\n'),
            });
        }

        return [
            {
                kind: '作业',
                id: 'deploy_gitlab',
                keyword: '部署到 GitLab',
                运行环境: 'ubuntu-latest',
                步骤,
                environment: {
                    name: 环境,
                    ...(环境URL.trim() ? { url: 环境URL } : {}),
                },
            },
        ];
    },
    校验: (输入) => {
        const 问题 = [];
        if (!输入.发布目录?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '发布目录不能为空' });
        }
        if (!输入.环境?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '环境不能为空' });
        }
        if (输入.环境URL?.trim() && !输入.环境URL.startsWith('http')) {
            问题.push({
                级别: '警告' as const,
                消息: '环境 URL 建议以 http:// 或 https:// 开头',
            });
        }
        if (输入.部署方式 === '通用 Pages' && !输入.目标分支?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '选择通用 Pages 时，目标分支不能为空' });
        }
        return 问题;
    },
});
