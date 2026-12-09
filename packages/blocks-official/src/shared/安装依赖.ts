import type { IR步骤 } from '@cib/block-sdk';

// ============================================================================
// 校验类积木的「先安装依赖」
//
// 成品校验 / 契约对应 / 追根溯源 生成的都是 checkout + 直接跑命令，
// 如果用户没在画布上再放一个「自动编译」，命令会因为缺依赖而失败。
// 这里提供一个统一的安装步骤生成器，由各积木的「安装依赖」选项驱动。
// ============================================================================

export type 安装方式 = '不安装' | 'pnpm' | 'npm' | 'yarn' | 'bun' | 'pip' | 'uv' | '自定义';

export const 安装方式选项: 安装方式[] = ['不安装', 'pnpm', 'npm', 'yarn', 'bun', 'pip', 'uv', '自定义'];

export interface 安装配置 {
    安装依赖?: 安装方式;
    安装命令?: string;
    工作目录?: string;
}

/** 生成 setup + 安装 步骤；不需要安装时返回空数组 */
export function 生成安装步骤(配置: 安装配置): IR步骤[] {
    const 方式 = 配置.安装依赖 ?? '不安装';
    if (方式 === '不安装') return [];

    const 目录 = 配置.工作目录 ?? '.';
    const 步骤: IR步骤[] = [];

    switch (方式) {
        case 'pnpm':
            步骤.push({
                kind: '步骤',
                keyword: '安装 pnpm',
                name: '安装 pnpm',
                uses: 'pnpm/action-setup@v4',
            });
            步骤.push({
                kind: '步骤',
                keyword: '安装依赖',
                name: '安装依赖',
                'working-directory': 目录,
                run: 'pnpm install --frozen-lockfile',
            });
            break;

        case 'npm':
            步骤.push({
                kind: '步骤',
                keyword: '安装依赖',
                name: '安装依赖',
                'working-directory': 目录,
                run: 'npm ci',
            });
            break;

        case 'yarn':
            步骤.push({
                kind: '步骤',
                keyword: '安装依赖',
                name: '安装依赖',
                'working-directory': 目录,
                run: 'yarn install --frozen-lockfile',
            });
            break;

        case 'bun':
            步骤.push({
                kind: '步骤',
                keyword: '安装 bun',
                name: '安装 bun',
                uses: 'oven-sh/setup-bun@v2',
                with: { 'bun-version': 'latest' },
            });
            步骤.push({
                kind: '步骤',
                keyword: '安装依赖',
                name: '安装依赖',
                'working-directory': 目录,
                run: 'bun install --frozen-lockfile',
            });
            break;

        case 'pip':
            步骤.push({
                kind: '步骤',
                keyword: '安装依赖',
                name: '安装依赖',
                'working-directory': 目录,
                run: [
                    'python -m pip install --upgrade pip',
                    'if [ -f requirements.txt ]; then pip install -r requirements.txt; fi',
                ].join('\n'),
            });
            break;

        case 'uv':
            步骤.push({
                kind: '步骤',
                keyword: '安装 uv',
                name: '安装 uv',
                uses: 'astral-sh/setup-uv@v5',
            });
            步骤.push({
                kind: '步骤',
                keyword: '安装依赖',
                name: '安装依赖',
                'working-directory': 目录,
                run: 'uv sync',
            });
            break;

        case '自定义': {
            const 命令 = (配置.安装命令 ?? '').trim();
            if (命令) {
                步骤.push({
                    kind: '步骤',
                    keyword: '安装依赖',
                    name: '安装依赖',
                    'working-directory': 目录,
                    run: 命令,
                });
            }
            break;
        }
    }

    return 步骤;
}

/** 校验配置是否自洽；返回给积木 校验() 复用的诊断 */
export function 安装配置问题(配置: 安装配置) {
    const 方式 = 配置.安装依赖 ?? '不安装';
    if (方式 === '自定义' && !配置.安装命令?.trim()) {
        return [{ 级别: '错误' as const, 消息: '「安装依赖」选了自定义时，安装命令不能为空' }];
    }
    return [];
}

/** 积木 schema 里可复用的三个字段 */
export const 安装字段 = [
    {
        键: '安装依赖',
        类型: '枚举' as const,
        选项: 安装方式选项,
        默认: '不安装',
        说明: '在同一步里先装依赖；如果前面已有「自动编译」，这里保持「不安装」即可',
    },
    {
        键: '安装命令',
        类型: '文本' as const,
        说明: '仅「安装依赖=自定义」时使用',
    },
];
