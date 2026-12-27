import * as Blockly from 'blockly';
import { FieldMultilineInput } from '@blockly/field-multilineinput';
import type { CIBBlock, 字段描述 } from '@cib/block-sdk';
import { 取积木名, 取字段名, 取选项名, type 语言包 } from '@cib/i18n';

const 已注册 = new Set<string>();

const 分类颜色: Record<string, number> = {
    基础: 210,
    门禁: 0,
    构建: 120,
    校验: 210,
    科研: 270,
    项目: 30,
    审计: 160,
    环境: 200,
    部署: 40,
};

const 年选项 = Array.from({ length: 21 }, (_, i) => String(new Date().getFullYear() - 1 + i));
const 月选项 = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const 日选项 = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
const 时选项 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const 分秒选项 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

/* 时间铡刀的默认时区 */
const 语言默认时区: Record<string, string> = {
    'zh-CN': 'UTC+08:00',
    'zh-HK': 'UTC+08:00',
    'zh-MO': 'UTC+08:00',
    'zh-TW': 'UTC+08:00',
    'en-US': 'UTC-08:00',
    'en-GB': 'UTC+00:00',
    'ja-JP': 'UTC+09:00',
    'ko-KR': 'UTC+09:00',
    'fr-FR': 'UTC+01:00',
    'de-DE': 'UTC+01:00',
    'it-IT': 'UTC+01:00',
    'es-ES': 'UTC+01:00',
    'pt-PT': 'UTC+00:00',
    'pt-BR': 'UTC-03:00',
    'ar-SA': 'UTC+03:00',
};

function 默认时区(语言: string): string {
    return 语言默认时区[语言] ?? 'UTC+00:00';
}

/**
 * 时间铡刀的默认基准时间：当前时间 + 1 年（按该语言的默认时区换算）。
 * 返回年月日时分秒的字符串片段，配合下拉框的 setFieldValue 使用。
 */
function 默认基准时间(时区: string): {
    年: string; 月: string; 日: string; 时: string; 分: string; 秒: string;
} {
    // 时区偏移（分钟）：UTC+08:00 → 480
    const m = 时区.match(/^UTC([+-])(\d{2}):(\d{2})$/);
    const 偏移分钟 = m ? (m[1] === '+' ? 1 : -1) * (parseInt(m[2], 10) * 60 + parseInt(m[3], 10)) : 0;

    // 先算出目标时区的「当前时间」，再加 1 年
    const 目标 = new Date(Date.now() + 偏移分钟 * 60_000);
    const 年 = 目标.getUTCFullYear() + 1;
    const 月 = 目标.getUTCMonth() + 1;
    const 日 = 目标.getUTCDate();
    const 时 = 目标.getUTCHours();
    const 分 = 目标.getUTCMinutes();
    const 秒 = 目标.getUTCSeconds();

    const 补 = (n: number) => String(n).padStart(2, '0');
    return {
        年: String(年),
        月: 补(月),
        日: 补(日),
        时: 补(时),
        分: 补(分),
        秒: 补(秒),
    };
}


function 展开日期时间(字段: 字段描述, 显示名: string) {
    const 键 = 字段.键;
    return {
        message: `${显示名}: %1年 %2月 %3日 %4时 %5分 %6秒`,
        args: [
            { type: 'field_dropdown', name: `${键}_年`, options: 年选项.map((v) => [v, v]) },
            { type: 'field_dropdown', name: `${键}_月`, options: 月选项.map((v) => [v, v]) },
            { type: 'field_dropdown', name: `${键}_日`, options: 日选项.map((v) => [v, v]) },
            { type: 'field_dropdown', name: `${键}_时`, options: 时选项.map((v) => [v, v]) },
            { type: 'field_dropdown', name: `${键}_分`, options: 分秒选项.map((v) => [v, v]) },
            { type: 'field_dropdown', name: `${键}_秒`, options: 分秒选项.map((v) => [v, v]) },
        ],
    };
}

function 字段转BlocklyArg(字段: 字段描述, blockId: string, 包: 语言包): object | null {
    const 默认值 = 字段.默认 !== undefined ? String(字段.默认) : '';
    switch (字段.类型) {
        case '枚举':
            return {
                type: 'field_dropdown',
                name: 字段.键,
                options: (字段.选项 ?? []).map((o) => [取选项名(包, blockId, o, o), o]),
            };
        case '布尔':
            return { type: 'field_checkbox', name: 字段.键, checked: 默认值 === 'true' };
        case '数字':
            return { type: 'field_number', name: 字段.键, value: Number(默认值) || 0 };
        case '文本':
        case '时间':
        case '路径列表':
        default:
            return { type: 'field_input', name: 字段.键, text: 默认值 };
    }
}

// ========== 特殊积木：自动编译（动态字段） ==========
function 注册自动编译积木(block: CIBBlock<any>, 包: 语言包) {
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '🔨';
    const 字段名 = (键: string) => 取字段名(包, block.id, 键, 键);
    const 选项名 = (值: string) => 取选项名(包, block.id, 值, 值);
    const 颜色 = 分类颜色[block.category] ?? 120;
    const 提示 = 包.积木[block.id]?.描述 ?? block.meta.描述;

    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            const 工具链选项: [string, string][] = [
                ['Node', 'Node'],
                ['Python', 'Python'],
                ['Java', 'Java'],
                ['Go', 'Go'],
                ['Rust', 'Rust'],
                [选项名('自定义'), '自定义'],
            ];

            this.appendDummyInput('头部').appendField(`${图标} ${积木名}`);

            this.appendDummyInput('工具链行')
                .appendField(`${字段名('工具链')}:`)
                .appendField(new Blockly.FieldDropdown(工具链选项, this.校验工具链), '工具链');

            this.appendDummyInput('版本行')
                .appendField(`${字段名('版本')}:`)
                .appendField(new Blockly.FieldTextInput('22'), '版本');

            this.appendDummyInput('缓存行')
                .appendField(`${字段名('缓存')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        [
                            [选项名('开'), '开'],
                            [选项名('关'), '关'],
                            [选项名('自定义'), '自定义'],
                        ],
                        this.校验缓存,
                    ),
                    '缓存',
                );

            this.appendDummyInput('构建命令行')
                .appendField(`${字段名('构建命令')}:`)
                .appendField(new Blockly.FieldTextInput('build'), '构建命令');

            this.appendDummyInput('工作目录行')
                .appendField(`${字段名('工作目录')}:`)
                .appendField(new Blockly.FieldTextInput('.'), '工作目录');

            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(颜色);
            this.setTooltip(提示);

            this.updateShape_('Node');
        },

        校验工具链(this: any, newValue: string) {
            const 源 = this.getSourceBlock();
            if (源 && typeof 源.updateShape_ === 'function') {
                源.updateShape_(newValue);
            }
            return newValue;
        },

        校验缓存(this: any, newValue: string) {
            const 源 = this.getSourceBlock();
            if (源 && typeof 源.updateShape_ === 'function') {
                let 工具链 = 'Node';
                try { 工具链 = 源.getFieldValue('工具链'); } catch {}
                源.updateShape_(工具链);
            }
            return newValue;
        },

        updateShape_(this: Blockly.Block, 工具链: string) {
            let 包管理器值 = 'pnpm';
            try { 包管理器值 = this.getFieldValue('包管理器') ?? 'pnpm'; } catch {}
            let 额外值 = '';
            try { 额外值 = this.getFieldValue('额外setup') ?? ''; } catch {}
            let 安装值 = '';
            try { 安装值 = this.getFieldValue('安装命令') ?? ''; } catch {}
            let 缓存路径值 = '';
            try { 缓存路径值 = this.getFieldValue('缓存路径') ?? ''; } catch {}
            let 缓存键值 = '';
            try { 缓存键值 = this.getFieldValue('缓存键') ?? ''; } catch {}
            let 恢复键值 = '';
            try { 恢复键值 = this.getFieldValue('恢复键') ?? ''; } catch {}

            const 动态字段 = [
                '自定义块1', '自定义块2', '包管理器块',
                '缓存自定义块1', '缓存自定义块2', '缓存自定义块3',
            ];
            for (const name of 动态字段) {
                if (this.getInput(name)) {
                    try { this.removeInput(name); } catch {}
                }
            }

            if (工具链 === 'Node') {
                this.appendDummyInput('包管理器块')
                    .appendField(`${字段名('包管理器')}:`)
                    .appendField(
                        new Blockly.FieldDropdown([
                            ['npm', 'npm'], ['pnpm', 'pnpm'], ['yarn', 'yarn'], ['bun', 'bun'],
                        ]),
                        '包管理器',
                    );
                try { this.setFieldValue(包管理器值, '包管理器'); } catch {}
                this.moveInputBefore('包管理器块', '版本行');
            }

            if (工具链 === '自定义') {
                this.appendDummyInput('自定义块1')
                    .appendField(`${字段名('额外setup')}:`)
                    .appendField(new Blockly.FieldTextInput(额外值), '额外setup');
                this.appendDummyInput('自定义块2')
                    .appendField(`${字段名('安装命令')}:`)
                    .appendField(new Blockly.FieldTextInput(安装值), '安装命令');
                this.moveInputBefore('自定义块1', '版本行');
                this.moveInputBefore('自定义块2', '版本行');
            }

            let 缓存值 = '开';
            try { 缓存值 = this.getFieldValue('缓存') ?? '开'; } catch {}
            if (缓存值 === '自定义') {
                this.appendDummyInput('缓存自定义块1')
                    .appendField(`${字段名('缓存路径')}:`)
                    .appendField(new Blockly.FieldTextInput(缓存路径值), '缓存路径');
                this.appendDummyInput('缓存自定义块2')
                    .appendField(`${字段名('缓存键')}:`)
                    .appendField(new Blockly.FieldTextInput(缓存键值), '缓存键');
                this.appendDummyInput('缓存自定义块3')
                    .appendField(`${字段名('恢复键')}:`)
                    .appendField(new Blockly.FieldTextInput(恢复键值), '恢复键');
                this.moveInputBefore('缓存自定义块1', '构建命令行');
                this.moveInputBefore('缓存自定义块2', '构建命令行');
                this.moveInputBefore('缓存自定义块3', '构建命令行');
            }
        },
    };
}

// ========== 特殊积木：时间铡刀（条件式） ==========
function 注册时间铡刀积木(block: CIBBlock<any>, 包: 语言包) {
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '⏰';
    const 字段名 = (键: string) => 取字段名(包, block.id, 键, 键);
    const 选项名 = (值: string) => 取选项名(包, block.id, 值, 值);
    const 通用 = 包.通用;
    const 颜色 = 分类颜色[block.category] ?? 0;
    const 提示 = 包.积木[block.id]?.描述 ?? block.meta.描述;

    const 年对: [string, string][] = 年选项.map((v) => [v, v]);
    const 月对: [string, string][] = 月选项.map((v) => [v, v]);
    const 日对: [string, string][] = 日选项.map((v) => [v, v]);
    const 时对: [string, string][] = 时选项.map((v) => [v, v]);
    const 分秒对: [string, string][] = 分秒选项.map((v) => [v, v]);

    const 时区字段 = block.schema.find((f) => f.键 === '时区');
    const 时区选项: [string, string][] = (时区字段?.选项 ?? []).map((o) => [o, o]);
    const 初始时区 = 默认时区(包.语言);

    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            this.appendDummyInput('头部').appendField(`${图标} ${积木名}`);

            this.appendDummyInput('比较行')
                .appendField(`${字段名('比较')}:`)
                .appendField(
                    new Blockly.FieldDropdown([
                        [选项名('之前'), '之前'],
                        [选项名('之后'), '之后'],
                    ]),
                    '比较',
                );

            this.appendDummyInput('基准时间行')
                .appendField(`${字段名('基准时间')}:`)
                .appendField(new Blockly.FieldDropdown(年对), '基准时间_年')
                .appendField(通用.年)
                .appendField(new Blockly.FieldDropdown(月对), '基准时间_月')
                .appendField(通用.月)
                .appendField(new Blockly.FieldDropdown(日对), '基准时间_日')
                .appendField(通用.日)
                .appendField(new Blockly.FieldDropdown(时对), '基准时间_时')
                .appendField(通用.时)
                .appendField(new Blockly.FieldDropdown(分秒对), '基准时间_分')
                .appendField(通用.分)
                .appendField(new Blockly.FieldDropdown(分秒对), '基准时间_秒')
                .appendField(通用.秒);

            const 时区输入 = this.appendDummyInput('时区行')
                .appendField(`${字段名('时区')}:`)
                .appendField(new Blockly.FieldDropdown(时区选项), '时区');

            // 按语言设置默认时区
            try {
                this.setFieldValue(初始时区, '时区');
            } catch {
                // 如果语言对应的时区不在选项里（比如 UTC-08:00 未列出），忽略
            }

            // 默认基准时间 = 当前时间 + 1 年（按所选时区换算）
            try {
                const 默认 = 默认基准时间(初始时区);
                this.setFieldValue(默认.年, '基准时间_年');
                this.setFieldValue(默认.月, '基准时间_月');
                this.setFieldValue(默认.日, '基准时间_日');
                this.setFieldValue(默认.时, '基准时间_时');
                this.setFieldValue(默认.分, '基准时间_分');
                this.setFieldValue(默认.秒, '基准时间_秒');
            } catch {
                // 任一字段设置失败则保持原默认（2025-01-01 00:00:00）
            }

            this.appendStatementInput('通过块').appendField(取字段名(包, block.id, '通过时执行', '通过时执行'));
            this.appendStatementInput('失败块').appendField(取字段名(包, block.id, '失败时执行', '失败时执行'));

            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(颜色);
            this.setTooltip(提示);
        },
    };
}

// ========== 特殊积木：次数铡刀（条件式） ==========
function 注册次数铡刀积木(block: CIBBlock<any>, 包: 语言包) {
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '🔢';
    const 字段名 = (键: string) => 取字段名(包, block.id, 键, 键);
    const 选项名 = (值: string) => 取选项名(包, block.id, 值, 值);
    const 颜色 = 分类颜色[block.category] ?? 0;
    const 提示 = 包.积木[block.id]?.描述 ?? block.meta.描述;

    const 来源字段 = block.schema.find((f) => f.键 === '计数来源');
    const 比较字段 = block.schema.find((f) => f.键 === '比较');
    const 范围字段 = block.schema.find((f) => f.键 === '计数范围');
    const 模式字段 = block.schema.find((f) => f.键 === '模式');

    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            this.appendDummyInput('头部').appendField(`${图标} ${积木名}`);

            this.appendDummyInput('来源行')
                .appendField(`${字段名('计数来源')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        (来源字段?.选项 ?? []).map((o) => [选项名(o), o]),
                    ),
                    '计数来源',
                );

            this.appendDummyInput('比较行')
                .appendField(`${字段名('比较')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        (比较字段?.选项 ?? []).map((o) => [选项名(o), o]),
                    ),
                    '比较',
                )
                .appendField(new Blockly.FieldTextInput('50'), '阈值');

            this.appendDummyInput('范围行')
                .appendField(`${字段名('计数范围')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        (范围字段?.选项 ?? []).map((o) => [选项名(o), o]),
                    ),
                    '计数范围',
                );

            this.appendDummyInput('模式行')
                .appendField(`${字段名('模式')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        (模式字段?.选项 ?? []).map((o) => [选项名(o), o]),
                    ),
                    '模式',
                );

            this.appendStatementInput('通过块').appendField(取字段名(包, block.id, '通过时执行', '通过时执行'));
            this.appendStatementInput('失败块').appendField(取字段名(包, block.id, '失败时执行', '失败时执行'));

            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(颜色);
            this.setTooltip(提示);
        },
    };
}

// ========== 特殊积木：文本框 ==========
function 注册文本框积木(block: CIBBlock<any>, 包: 语言包) {
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '📝';
    const 颜色 = 分类颜色[block.category] ?? 210;
    const 提示 = 包.积木[block.id]?.描述 ?? block.meta.描述;

    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            this.appendDummyInput('内容')
                .appendField(`${图标} ${积木名}`)
                .appendField(new FieldMultilineInput('在此写注释…'), '内容');

            this.setColour(颜色);
            this.setTooltip(提示);
            this.setDeletable(true);
            this.setMovable(true);
            this.setEditable(true);
        },
    };
}

// ========== 特殊积木：越权控制（负责人表多行） ==========
function 注册越权控制积木(block: CIBBlock<any>, 包: 语言包) {
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '🔒';
    const 字段名 = (键: string) => 取字段名(包, block.id, 键, 键);
    const 选项名 = (值: string) => 取选项名(包, block.id, 值, 值);
    const 颜色 = 分类颜色[block.category] ?? 0;
    const 提示 = 包.积木[block.id]?.描述 ?? block.meta.描述;

    const 操作字段 = block.schema.find((f) => f.键 === '操作类型');
    const 违规字段 = block.schema.find((f) => f.键 === '违规动作');

    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            this.appendDummyInput('头部').appendField(`${图标} ${积木名}`);

            this.appendDummyInput('负责人行')
                .appendField(`${字段名('负责人表')}:`)
                .appendField(
                    new FieldMultilineInput('alice: frontend/**\nbob: backend/**'),
                    '负责人表',
                );

            this.appendDummyInput('操作行')
                .appendField(`${字段名('操作类型')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        (操作字段?.选项 ?? []).map((o) => [选项名(o), o]),
                    ),
                    '操作类型',
                );

            this.appendDummyInput('违规行')
                .appendField(`${字段名('违规动作')}:`)
                .appendField(
                    new Blockly.FieldDropdown(
                        (违规字段?.选项 ?? []).map((o) => [选项名(o), o]),
                    ),
                    '违规动作',
                );

            this.appendDummyInput('豁免行')
                .appendField(`${字段名('豁免者')}:`)
                .appendField(new Blockly.FieldTextInput('admin,ci-bot'), '豁免者');

            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(颜色);
            this.setTooltip(提示);
        },
    };
}

// ========== 特殊积木：邮件通知（邮件地址支持换行输入多个） ==========
function 注册邮件通知积木(block: CIBBlock<any>, 包: 语言包) {
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '📧';
    const 字段名 = (键: string) => 取字段名(包, block.id, 键, 键);
    const 颜色 = 分类颜色[block.category] ?? 0;
    const 提示 = 包.积木[block.id]?.描述 ?? block.meta.描述;

    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            this.appendDummyInput('头部').appendField(`${图标} ${积木名}`);

            // 邮件地址：多行输入，一行一个（也兼容逗号分隔）
            this.appendDummyInput('地址行')
                .appendField(`${字段名('邮件地址')}:`)
                .appendField(
                    new FieldMultilineInput('dev@example.com\nops@example.com'),
                    '邮件地址',
                );

            this.appendDummyInput('标题行')
                .appendField(`${字段名('标题')}:`)
                .appendField(new Blockly.FieldTextInput('CI 构建通知'), '标题');

            this.appendDummyInput('正文行')
                .appendField(`${字段名('正文')}:`)
                .appendField(new Blockly.FieldTextInput('构建完成'), '正文');

            this.setPreviousStatement(true, null);
            this.setNextStatement(true, null);
            this.setColour(颜色);
            this.setTooltip(提示);
        },
    };
}

// ========== 通用积木定义 ==========
function 生成定义(block: CIBBlock<any>, 包: 语言包): any {
    const 字段列表 = block.schema;
    const 积木名 = 取积木名(包, block.id, block.keyword);
    const 图标 = block.meta.icon ?? '🧱';

    const 定义: any = {
        type: block.id,
        colour: 分类颜色[block.category] ?? 0,
        tooltip: 包.积木[block.id]?.描述 ?? block.meta.描述,
    };

    if (block.id === 'cib/if-action') {
        定义.message0 = `${图标} ${积木名}`;
        定义.args0 = [];
        定义.message1 = `${取字段名(包, block.id, '事件', '事件')}: %1`;
        定义.args1 = [字段转BlocklyArg(字段列表[0], block.id, 包)];
        定义.message2 = `${取字段名(包, block.id, '分支', '分支')} %1`;
        定义.args2 = [{ type: 'input_statement', name: '分支块' }];
        定义.message3 = `${取字段名(包, block.id, '作业', '作业')} %1`;
        定义.args3 = [{ type: 'input_statement', name: '作业块' }];
        定义.inputsInline = false;
        定义.previousStatement = null;
        定义.nextStatement = null;
        return 定义;
    }

    if (block.id === 'cib/if-branch') {
        定义.message0 = `${图标} ${积木名}`;
        定义.args0 = [];
        定义.message1 = `${取字段名(包, block.id, '过滤键', '过滤键')}: %1`;
        定义.args1 = [字段转BlocklyArg(字段列表[0], block.id, 包)];
        定义.message2 = `${取字段名(包, block.id, '过滤值', '过滤值')}: %1`;
        定义.args2 = [字段转BlocklyArg(字段列表[1], block.id, 包)];
        定义.previousStatement = null;
        定义.nextStatement = null;
        return 定义;
    }

    if (block.id === 'cib/if-workflow') {
        定义.message0 = `${图标} ${积木名}`;
        定义.args0 = [];
        定义.message1 = `${取字段名(包, block.id, '判定工作流', '判定工作流')} %1`;
        定义.args1 = [{ type: 'input_statement', name: '判定工作流块' }];
        定义.message2 = `${取字段名(包, block.id, '成功时执行', '成功时执行')} %1`;
        定义.args2 = [{ type: 'input_statement', name: '成功块' }];
        定义.message3 = `${取字段名(包, block.id, '失败时执行', '失败时执行')} %1`;
        定义.args3 = [{ type: 'input_statement', name: '失败块' }];
        定义.inputsInline = false;
        定义.previousStatement = null;
        定义.nextStatement = null;
        return 定义;
    }

    定义.previousStatement = null;
    定义.nextStatement = null;
    定义.message0 = `${图标} ${积木名}`;
    定义.args0 = [];

    let 行号 = 0;
    // 依赖关系一律自动推导，积木上不再提供「依赖的作业」手填字段：
    //   - 成品校验 → 自动依赖前一块「自动编译」
    //   - 其它作业积木 → emitter 按画布顺序默认串行
    //   （推导逻辑见 工作区转IR.ts 的 连接依赖）

    for (const f of 字段列表) {
        const 字段显示名 = 取字段名(包, block.id, f.键, f.键);
        if (f.类型 === '日期时间') {
            const { message, args } = 展开日期时间(f, 字段显示名);
            行号 += 1;
            定义[`message${行号}`] = message;
            定义[`args${行号}`] = args;
        } else {
            const arg = 字段转BlocklyArg(f, block.id, 包);
            if (!arg) continue;
            行号 += 1;
            定义[`message${行号}`] = `${字段显示名}: %1`;
            定义[`args${行号}`] = [arg];
        }
    }

    return 定义;
}

export function 注册积木(block: CIBBlock<any>, 包: 语言包) {
    const key = `${block.id}@${包.语言}`;

    // 特殊积木
    if (block.id === 'cib/build') {
        注册自动编译积木(block, 包);
        已注册.add(key);
        return;
    }
    if (block.id === 'cib/time-gate') {
        注册时间铡刀积木(block, 包);
        已注册.add(key);
        return;
    }
    if (block.id === 'cib/count-gate') {
        注册次数铡刀积木(block, 包);
        已注册.add(key);
        return;
    }
    if (block.id === 'cib/text-note') {
        注册文本框积木(block, 包);
        已注册.add(key);
        return;
    }
     if (block.id === 'cib/ownership-guard') {
        注册越权控制积木(block, 包);
        已注册.add(key);
        return;
    }
    if (block.id === 'cib/email-notify') {
        注册邮件通知积木(block, 包);
        已注册.add(key);
        return;
    }

    const 定义 = 生成定义(block, 包);
    Blockly.Blocks[block.id] = {
        init(this: Blockly.Block) {
            this.jsonInit(定义);
        },
    };
    已注册.add(key);
}

export function 注册所有积木(blocks: CIBBlock<any>[], 包: 语言包) {
    blocks.forEach((b) => 注册积木(b, 包));
}