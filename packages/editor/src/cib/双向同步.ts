import * as Blockly from 'blockly';
import { 解析GitHubYAML, IR转积木图纸, 生成GitHubYAML, type IR工作流, type 解析问题 } from '@cib/core';
import type { 语言包 } from '@cib/i18n';

// ============================================================================
// 双向同步：YAML ⇄ 积木
//
// 正向：画布积木 --工作区转IR--> IR --生成GitHubYAML--> YAML
// 反向：YAML --解析GitHubYAML--> IR --IR转积木图纸--> 积木图纸 --load--> 画布
// ============================================================================

export interface 同步报告 {
    /** 解析出的工作流名 */
    名称: string;
    /** 转换出的积木链数量（顶层块） */
    顶层块数: number;
    /** 解析/还原过程中的问题 */
    问题: 解析问题[];
    /** 还原后的积木重新生成 YAML，与输入相比的核对结果 */
    往返: {
        一致: boolean;
        生成结果: string;
    };
}

export interface 同步结果 {
    工作流: IR工作流;
    图纸: ReturnType<typeof IR转积木图纸>['图纸'];
    报告: 同步报告;
}

/**
 * 把一段 GitHub Actions YAML 变成积木图纸（不修改画布）。
 */
export function YAML转积木图纸(源: string): 同步结果 {
    const { 工作流, 问题 } = 解析GitHubYAML(源);
    const { 图纸, 警告 } = IR转积木图纸(工作流);

    const 全部问题: 解析问题[] = [
        ...问题,
        ...警告.map((消息) => ({ 级别: '警告' as const, 路径: '还原', 消息 })),
    ];

    // 往返核对：用还原出的 IR 再生成一次 YAML，与用户输入比对
    let 生成结果 = '';
    let 一致 = false;
    try {
        生成结果 = 生成GitHubYAML(工作流);
        一致 = 生成结果.trim() === 源.trim();
    } catch (e) {
        全部问题.push({
            级别: '警告',
            路径: '往返核对',
            消息: `重新生成 YAML 失败：${(e as Error).message}`,
        });
    }

    return {
        工作流,
        图纸,
        报告: {
            名称: 工作流.名称,
            顶层块数: 图纸.blocks.blocks.length,
            问题: 全部问题,
            往返: { 一致, 生成结果 },
        },
    };
}

/**
 * 把图纸写进画布（会先清空当前画布）。
 * 调用方负责在写之前让用户确认。
 */
export function 加载图纸到工作区(
    图纸: ReturnType<typeof IR转积木图纸>['图纸'],
    工作区: Blockly.WorkspaceSvg,
): void {
    Blockly.Events.disable();
    try {
        工作区.clear();
        Blockly.serialization.workspaces.load(图纸 as any, 工作区);
    } finally {
        Blockly.Events.enable();
    }

    // 让特殊积木（自动编译）按实际工具链铺开动态字段
    for (const b of 工作区.getAllBlocks(false)) {
        if (b.type === 'cib/build' && typeof (b as any).updateShape_ === 'function') {
            try {
                const 工具链 = b.getFieldValue('工具链');
                (b as any).updateShape_(工具链);
            } catch {}
        }
    }

    // 自动编译 / 部署这类积木只还原了参数，没有原生步骤积木可放，
    // 这里把视图挪到内容上，方便用户核对。
    try {
        工作区.cleanUp();
        Blockly.svgResize(工作区);
    } catch {}
}

/** 把图纸导出成可保存再导入的 JSON 文本 */
export function 图纸转JSON(图纸: unknown): string {
    return JSON.stringify(图纸, null, 2);
}

/** 读取图纸 JSON（校验基本结构） */
export function JSON转图纸(源: string): ReturnType<typeof IR转积木图纸>['图纸'] {
    const 数据 = JSON.parse(源);
    if (!数据 || typeof 数据 !== 'object' || !数据.blocks) {
        throw new Error('不是有效的积木图纸：缺少 blocks 字段');
    }
    return 数据;
}

/** 报告里的一句话摘要，便于 UI 展示 */
export function 报告摘要(报告: 同步报告, 包: 语言包): string[] {
    const 文 = 包.同步;
    // 问题条数不放在这里：面板会用它作为「问题详情」折叠区的标题，避免重复显示
    return [
        文.摘要.replace('%1', 报告.名称).replace('%2', String(报告.顶层块数)),
        报告.往返.一致 ? 文.往返一致 : 文.往返不一致,
    ];
}
