import { 定义积木, type IRNode, type IR步骤 } from '@cib/block-sdk';

export interface 部署Gitee输入 {
    发布目录: string;
    环境: string;
    环境URL?: string;
    多选分支: 'master' | 'gh-pages' | '自定义';
    目标分支?: string;
}

export const 部署Gitee = 定义积木<部署Gitee输入>({
    id: 'cib/deploy-gitee',
    keyword: '部署到 Gitee',
    aliases: ['Gitee Pages', 'Gitee 部署', 'gitee-pages'],
    version: '0.1.0',
    category: '部署',
    meta: {
        icon: '🐙',
        author: 'CIB 官方',
        license: 'MIT',
        描述: '把构建产物发布到 Gitee Pages（推送产物到目标分支后触发 Pages 更新）',
        tags: ['部署', 'Gitee', 'Gitee Pages'],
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
            说明: '部署后的 URL，如 https://user.gitee.io/repo',
        },
        {
            键: '多选分支',
            类型: '枚举',
            选项: ['master', 'gh-pages', '自定义'],
            默认: 'master',
            说明: 'Gitee Pages 使用的分支',
        },
        {
            键: '目标分支',
            类型: '文本',
            默认: 'master',
            说明: '选「自定义」时填写的分支名',
        },
    ],
    生成IR: (输入): IRNode[] => {
        const 发布目录 = 输入.发布目录 ?? 'public';
        const 环境 = 输入.环境 ?? 'production';
        const 环境URL = 输入.环境URL ?? '';
        const 选择分支 = 输入.多选分支 ?? 'master';
        const 目标分支 = 选择分支 === '自定义' ? 输入.目标分支 || 'master' : 选择分支;

        const 步骤: IR步骤[] = [];

        步骤.push({
            kind: '步骤',
            keyword: '检出代码',
            name: '检出代码',
            uses: 'actions/checkout@v4',
        });

        步骤.push({
            kind: '步骤',
            keyword: '部署到 Gitee Pages',
            name: '部署到 Gitee Pages',
            run: [
                'set -e',
                `TARGET_BRANCH="${目标分支}"`,
                'git config user.email "ci@cib.local"',
                'git config user.name "CI Blocks"',
                'git checkout -B "$TARGET_BRANCH"',
                'git rm -rf . --ignore-unmatch || true',
                `cp -r ./${发布目录}/. .`,
                'git add -A',
                'git commit -m "deploy: $(date -u +%Y-%m-%dT%H:%M:%SZ)" || echo "no changes"',
                'git push origin "$TARGET_BRANCH" --force',
                'echo "已推送，请在 Gitee 仓库的「服务 → Gitee Pages」中更新"',
            ].join('\n'),
        });

        return [
            {
                kind: '作业',
                id: 'deploy_gitee',
                keyword: '部署到 Gitee',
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
        if (输入.多选分支 === '自定义' && !输入.目标分支?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '选择「自定义」时，目标分支不能为空' });
        }
        return 问题;
    },
});
