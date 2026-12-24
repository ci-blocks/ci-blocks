import { 定义积木, type IRNode, type IR步骤 } from '@cib/block-sdk';

export interface 邮件通知输入 {
    邮件地址: string;
    标题: string;
    正文: string;
}

/** 解析多行邮件地址：一行一个，也兼容逗号/分号分隔，去掉空白与重复 */
export function 解析邮件列表(原文: string): string[] {
    const 列表 = (原文 ?? '')
        .split(/[\n\r,;，；]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    return [...new Set(列表)];
}

/** 简单校验邮箱格式（不追求 RFC 完整，只拦明显错误） */
export function 是合法邮箱(地址: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(地址);
}

export const 邮件通知 = 定义积木<邮件通知输入>({
    id: 'cib/email-notify',
    keyword: '邮件通知',
    aliases: ['邮件', '通知', 'email', 'notify', 'mail'],
    version: '0.1.0',
    category: '审计',
    meta: {
        icon: '📧',
        author: 'CIB 官方',
        license: 'MIT',
        描述: '流水线结束后发送邮件通知；邮件地址支持换行输入多个',
        tags: ['通知', '邮件', 'email', '通知'],
    },
    schema: [
        {
            键: '邮件地址',
            类型: '文本',
            必填: true,
            默认: 'dev@example.com',
            说明: '收件人，一行一个，也支持逗号分隔',
        },
        {
            键: '标题',
            类型: '文本',
            必填: true,
            默认: 'CI 构建通知',
            说明: '邮件标题，可用 ${{ github.repository }} 等变量',
        },
        {
            键: '正文',
            类型: '文本',
            默认: '构建完成',
            说明: '邮件正文',
        },
    ],
    生成IR: (输入): IRNode[] => {
        const 收件人 = 解析邮件列表(输入.邮件地址 ?? '');
        const 标题 = (输入.标题 ?? 'CI 构建通知').trim();
        const 正文 = (输入.正文 ?? '构建完成').trim();

        const 步骤: IR步骤[] = [];

        // 1. checkout（保持与其它积木一致）
        步骤.push({
            kind: '步骤',
            keyword: '检出代码',
            name: '检出代码',
            uses: 'actions/checkout@v4',
        });

        // 2. 发邮件。是否只在失败时发送由「工作流判定条件」积木控制，
        //    这里固定 always()，保证接在判定分支里时仍会执行
        步骤.push({
            kind: '步骤',
            keyword: '发送邮件',
            name: '发送邮件通知',
            if: 'always()',
            uses: 'dawidd6/action-send-mail@v3',
            with: {
                server_address: '${{ secrets.MAIL_SERVER }}',
                server_port: '${{ secrets.MAIL_PORT }}',
                username: '${{ secrets.MAIL_USERNAME }}',
                password: '${{ secrets.MAIL_PASSWORD }}',
                subject: 标题,
                to: 收件人.join(', '),
                from: '${{ secrets.MAIL_FROM }}',
                body: 正文,
                secure: 'true',
            },
        });

        return [
            {
                kind: '作业',
                id: 'notify_email',
                keyword: '邮件通知',
                运行环境: 'ubuntu-latest',
                步骤,
            },
        ];
    },
    校验: (输入) => {
        const 问题 = [];
        const 收件人 = 解析邮件列表(输入.邮件地址 ?? '');
        if (收件人.length === 0) {
            问题.push({ 级别: '错误' as const, 消息: '至少填写一个邮件地址' });
        }
        const 非法 = 收件人.filter((a) => !是合法邮箱(a));
        if (非法.length > 0) {
            问题.push({
                级别: '错误' as const,
                消息: `邮件地址格式不正确：${非法.slice(0, 3).join('、')}${非法.length > 3 ? ' 等' : ''}`,
            });
        }
        if (!输入.标题?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '邮件标题不能为空' });
        }
        return 问题;
    },
});
