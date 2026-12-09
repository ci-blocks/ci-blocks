import { 定义积木, type IRNode, type IR步骤, type 生成上下文 } from '@cib/block-sdk';
import { 生成安装步骤, 安装配置问题, 安装字段, type 安装方式 } from '../shared/安装依赖';

/** 允许排在「成品校验」前面的积木（只有自动编译） */
export const 校验前置积木 = ['cib/build'] as const;

export interface 成品校验输入 {
    测试命令: string;
    工作目录?: string;
    超时分钟?: string;
    上传报告: '是' | '否';
    报告路径?: string;
    安装依赖?: 安装方式;
    安装命令?: string;
}

export const 成品校验 = 定义积木<成品校验输入>({
    id: 'cib/test',
    keyword: '成品校验',
    aliases: ['测试', '校验', 'test'],
    version: '1.1.0',
    category: '校验',
    meta: {
        icon: '✅',
        author: 'CIB 官方',
        license: 'MIT',
        描述: '在干净环境里跑测试，专治"我本地测过了"（会自动接在画布上的「自动编译」之后）',
        tags: ['测试', 'test', '校验'],
    },
    schema: [
        {
            键: '测试命令',
            类型: '文本',
            必填: true,
            默认: 'npm test',
            说明: '如 npm test、./gradlew test、pytest',
        },
        {
            键: '工作目录',
            类型: '文本',
            默认: '.',
            说明: '仓库根填 .，子包填 packages/xxx',
        },
        {
            键: '超时分钟',
            类型: '文本',
            默认: '10',
            说明: '测试超时时间，防卡死',
        },
        {
            键: '上传报告',
            类型: '枚举',
            选项: ['是', '否'],
            默认: '是',
        },
        {
            键: '报告路径',
            类型: '文本',
            默认: 'build/reports/tests/',
            说明: '测试报告目录，如 build/reports/tests/',
        },
        ...安装字段,
    ],
    生成IR: (输入, 上下文?: 生成上下文): IRNode[] => {
        const 命令 = 输入.测试命令 ?? 'npm test';
        const 目录 = 输入.工作目录 ?? '.';
        const 超时 = parseInt(输入.超时分钟 ?? '10', 10) || 10;
        const 上传 = 输入.上传报告 ?? '是';
        const 报告路径 = 输入.报告路径 ?? 'build/reports/tests/';

        const 步骤: IR步骤[] = [];

        // 1. checkout
        步骤.push({
            kind: '步骤',
            keyword: '检出代码',
            name: '检出代码',
            uses: 'actions/checkout@v4',
        });

        // 2. 可选：先装依赖（前面没有「自动编译」时必须）
        步骤.push(...生成安装步骤({ 安装依赖: 输入.安装依赖, 安装命令: 输入.安装命令, 工作目录: 目录 }));

        // 3. 运行测试
        步骤.push({
            kind: '步骤',
            keyword: '运行测试',
            name: '运行测试',
            'working-directory': 目录,
            run: 命令,
            timeout: 超时,
        });

        // 4. 上传报告
        if (上传 === '是') {
            步骤.push({
                kind: '步骤',
                keyword: '上传测试报告',
                name: '上传测试报告',
                if: 'always()',
                uses: 'actions/upload-artifact@v4',
                with: {
                    name: 'test-report',
                    path: 报告路径,
                },
            });
        }

        const 作业: IRNode = {
            kind: '作业',
            id: 'test',
            keyword: '成品校验',
            运行环境: 'ubuntu-latest',
            步骤,
        };

        // 依赖由编辑器按「画布上紧邻的上一个积木」自动填入（见 工作区转IR.ts）。
        // 这里只负责判断前面那块积木合不合法，不合法就报错。
        if (上下文) {
            const 前一块 = 上下文.前一个积木类型;
            const 合法 = 前一块 !== undefined && (校验前置积木 as readonly string[]).includes(前一块);
            if (!合法) {
                (作业 as any).诊断 = [
                    {
                        级别: '错误',
                        消息: 前一块 === undefined
                            ? '「成品校验」必须紧跟在「自动编译」之后；前面没有积木'
                            : `「成品校验」必须紧跟在「自动编译」之后，当前前面是「${前一块}」`,
                    },
                ];
            }
        }

        return [作业];
    },
    校验: (输入) => {
        const 问题 = [];
        if (!输入.测试命令?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '测试命令不能为空' });
        }
        const 超时 = parseInt(输入.超时分钟 ?? '10', 10);
        if (Number.isNaN(超时) || 超时 <= 0) {
            问题.push({ 级别: '错误' as const, 消息: '超时分钟必须是正整数' });
        }
        if (输入.上传报告 === '是' && !输入.报告路径?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '上传报告时，报告路径不能为空' });
        }
        问题.push(...安装配置问题({ 安装依赖: 输入.安装依赖, 安装命令: 输入.安装命令 }));
        return 问题;
    },
});
