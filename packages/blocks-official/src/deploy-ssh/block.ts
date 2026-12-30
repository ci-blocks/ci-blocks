import { 定义积木, type IRNode, type IR步骤 } from '@cib/block-sdk';
import { type 生成上下文 } from '@cib/block-sdk';

export interface 部署SSH输入 {
    主机: string;
    端口: string;
    用户名: string;
    远程目录: string;
    发布目录: string;
    环境: string;
    环境URL?: string;
    删除远程多余文件: '是' | '否';
    测试命令?: string;
}

export const 部署SSH = 定义积木<部署SSH输入>({
    id: 'cib/deploy-ssh',
    keyword: '部署到 SSH',
    aliases: ['SSH 部署', 'rsync 部署', 'scp 部署', '服务器部署'],
    version: '0.1.0',
    category: '部署',
    meta: {
        icon: '🖥️',
        author: 'CIB 官方',
        license: 'MIT',
        描述: '通过 SSH / rsync 把构建产物部署到自己的服务器',
        tags: ['部署', 'SSH', 'rsync', '服务器'],
    },
    schema: [
        {
            键: '主机',
            类型: '文本',
            必填: true,
            默认: 'example.com',
            说明: '目标服务器地址，如 192.168.1.10 或 example.com',
        },
        {
            键: '端口',
            类型: '文本',
            默认: '22',
            说明: 'SSH 端口，默认 22',
        },
        {
            键: '用户名',
            类型: '文本',
            必填: true,
            默认: 'deploy',
            说明: 'SSH 登录用户名',
        },
        {
            键: '远程目录',
            类型: '文本',
            必填: true,
            默认: '/var/www/html',
            说明: '远端部署目录',
        },
        {
            键: '发布目录',
            类型: '文本',
            必填: true,
            默认: 'dist',
            说明: '要发布的本地目录，如 dist、build',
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
            说明: '部署后的 URL，如 https://example.com',
        },
        {
            键: '删除远程多余文件',
            类型: '枚举',
            选项: ['是', '否'],
            默认: '是',
            说明: 'rsync --delete：删除远端多出来的文件',
        },
        {
            键: '测试命令',
            类型: '文本',
            说明: '可选：部署前在本地跑的命令',
        },
    ],
    生成IR: (输入, 上下文?: 生成上下文): IRNode[] => {
        const 主机 = (输入.主机 ?? '').trim();
        const 端口 = (输入.端口 ?? '22').trim() || '22';
        const 用户名 = (输入.用户名 ?? '').trim();
        const 远程目录 = (输入.远程目录 ?? '').trim();
        const 发布目录 = (输入.发布目录 ?? 'dist').trim();
        const 环境 = (输入.环境 ?? 'production').trim();
        const 环境URL = (输入.环境URL ?? '').trim();
        const 删除多余 = 输入.删除远程多余文件 ?? '是';
        const 测试命令 = (输入.测试命令 ?? '').trim();

        const 步骤: IR步骤[] = [];

        // 1. checkout
        步骤.push({
            kind: '步骤',
            keyword: '检出代码',
            name: '检出代码',
            uses: 'actions/checkout@v4',
        });

        // 2. 可选：部署前的本地测试
        if (测试命令) {
            步骤.push({
                kind: '步骤',
                keyword: '部署前测试',
                name: '部署前测试',
                run: 测试命令,
            });
        }

        // 3. 写私钥
        步骤.push({
            kind: '步骤',
            keyword: '配置 SSH 私钥',
            name: '配置 SSH 私钥',
            run: [
                'mkdir -p ~/.ssh',
                'echo "${{ secrets.SSH_PRIVATE_KEY }}" > ~/.ssh/id_rsa',
                'chmod 600 ~/.ssh/id_rsa',
                'ssh-keyscan -p ' + 端口 + ' ' + 主机 + ' >> ~/.ssh/known_hosts 2>/dev/null',
            ].join('\n'),
        });

        // 4. rsync 部署
        步骤.push({
            kind: '步骤',
            keyword: 'rsync 部署',
            name: 'rsync 部署',
            run: [
                'rsync -avz' + (删除多余 === '是' ? ' --delete' : ''),
                `  -e "ssh -p ${端口} -i ~/.ssh/id_rsa -o StrictHostKeyChecking=accept-new"`,
                `  ./${发布目录}/ ${用户名}@${主机}:${远程目录}/`,
            ].join(' '),
        });

        return [
            {
                kind: '作业',
                id: 'deploy_ssh',
                keyword: '部署到 SSH',
                运行环境: 'ubuntu-latest',
                步骤,
                environment: {
                    name: 环境,
                    ...(环境URL ? { url: 环境URL } : {}),
                },
            },
        ];
    },
    校验: (输入) => {
        const 问题 = [];
        if (!输入.主机?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '主机不能为空' });
        }
        if (!输入.用户名?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '用户名不能为空' });
        }
        if (!输入.远程目录?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '远程目录不能为空' });
        }
        if (!输入.发布目录?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '发布目录不能为空' });
        }
        if (输入.端口 && !/^\d+$/.test(输入.端口.trim())) {
            问题.push({ 级别: '错误' as const, 消息: '端口必须是数字' });
        }
        return 问题;
    },
});
