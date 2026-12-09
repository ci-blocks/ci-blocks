import { 定义积木, type IRNode, type IR步骤 } from '@cib/block-sdk';
import {
    生成安装步骤,
    安装配置问题,
    安装字段,
    安装方式选项,
    type 安装方式,
} from '../shared/安装依赖';

/** 某个测试框架的落点（运行命令 + 报告位置） */
interface 框架预设 {
    安装: IR步骤 | null;
    命令: string;
    报告路径: string;
    报告名: string;
}

const 框架预设表: Record<string, 框架预设> = {
    // ---------- JavaScript / TypeScript ----------
    Vitest: {
        安装: null,
        命令: 'npx vitest run --reporter=json --outputFile=vitest-report.json --reporter=default',
        报告路径: 'vitest-report.json',
        报告名: 'vitest-report',
    },
    Jest: {
        安装: null,
        命令: 'npx jest --ci --json --outputFile=jest-report.json',
        报告路径: 'jest-report.json',
        报告名: 'jest-report',
    },
    Mocha: {
        安装: null,
        命令: 'npx mocha --reporter json --reporter-option output=mocha-report.json',
        报告路径: 'mocha-report.json',
        报告名: 'mocha-report',
    },
    'Node.js Test Runner': {
        安装: null,
        命令: 'node --test --test-reporter=spec',
        报告路径: 'node-test-output/',
        报告名: 'node-test',
    },

    // ---------- Python ----------
    Pytest: {
        安装: {
            kind: '步骤',
            keyword: '安装 pytest',
            name: '安装 pytest',
            run: 'python -m pip install --upgrade pip pytest pytest-cov',
        },
        命令: 'python -m pytest -q --junitxml=pytest-report.xml --cov --cov-report=xml',
        报告路径: 'pytest-report.xml\ncoverage.xml',
        报告名: 'pytest-report',
    },
    unittest: {
        安装: null,
        命令: 'python -m unittest discover -v',
        报告路径: 'unittest-output/',
        报告名: 'unittest-report',
    },

    // ---------- JVM ----------
    'JUnit (Maven)': {
        安装: null,
        命令: 'mvn --batch-mode test',
        报告路径: 'target/surefire-reports/',
        报告名: 'surefire-report',
    },
    'JUnit (Gradle)': {
        安装: null,
        命令: './gradlew test --no-daemon',
        报告路径: 'build/reports/tests/test/\nbuild/test-results/test/',
        报告名: 'gradle-test-report',
    },

    // ---------- Go / Rust ----------
    'Go test': {
        安装: null,
        命令: 'go test -v -coverprofile=coverage.out ./...',
        报告路径: 'coverage.out',
        报告名: 'go-test-report',
    },
    'Rust cargo test': {
        安装: null,
        命令: 'cargo test --all --all-features',
        报告路径: 'target/debug/',
        报告名: 'cargo-test-report',
    },
};

const 框架选项 = [...Object.keys(框架预设表), '自定义'];

export interface 解析测试报告输入 {
    测试框架: string;
    /** 自定义框架时的命令 */
    测试命令?: string;
    工作目录?: string;
    超时分钟?: string;
    上传报告: '是' | '否';
    失败动作: '拒绝' | '仅告警';
    安装依赖?: 安装方式;
    安装命令?: string;
}

export const 解析测试报告 = 定义积木<解析测试报告输入>({
    id: 'cib/test-report',
    keyword: '解析测试报告',
    aliases: ['测试报告', '测试结果', 'junit', '覆盖率', 'coverage'],
    version: '1.0.0',
    category: '校验',
    meta: {
        icon: '📊',
        author: 'CIB 官方',
        license: 'MIT',
        描述: '按测试框架生成标准命令并解析结果，支持 JUnit XML / JSON 报告与覆盖率',
        tags: ['测试', '报告', 'JUnit', '覆盖率', 'CI'],
    },
    schema: [
        {
            键: '测试框架',
            类型: '枚举',
            选项: 框架选项,
            默认: 'Vitest',
            说明: '选择后自动生成运行命令与报告位置；找不到合适的就选「自定义」',
        },
        {
            键: '测试命令',
            类型: '文本',
            说明: '仅「测试框架=自定义」时使用',
        },
        {
            键: '安装依赖',
            类型: '枚举',
            选项: 安装方式选项,
            默认: '不安装',
            说明: '前面已有「自动编译」时保持「不安装」即可',
        },
        {
            键: '安装命令',
            类型: '文本',
            说明: '仅「安装依赖=自定义」时使用',
        },
        {
            键: '工作目录',
            类型: '文本',
            默认: '.',
        },
        {
            键: '超时分钟',
            类型: '文本',
            默认: '15',
            说明: '测试超时时间，防卡死',
        },
        {
            键: '上传报告',
            类型: '枚举',
            选项: ['是', '否'],
            默认: '是',
        },
        {
            键: '失败动作',
            类型: '枚举',
            选项: ['拒绝', '仅告警'],
            默认: '拒绝',
        },
    ],
    生成IR: (输入): IRNode[] => {
        const 框架 = 输入.测试框架 ?? 'Vitest';
        const 预设 = 框架预设表[框架];
        const 目录 = 输入.工作目录 ?? '.';
        const 超时 = parseInt(输入.超时分钟 ?? '15', 10) || 15;
        const 上传 = 输入.上传报告 ?? '是';
        const 失败动作 = 输入.失败动作 ?? '拒绝';

        // 自定义框架：直接用用户命令，报告目录也用用户给的（没有就不上传）
        const 命令 = 预设?.命令 ?? (输入.测试命令 ?? '');
        const 报告路径 = 预设?.报告路径 ?? '';
        const 报告名 = 预设?.报告名 ?? 'test-report';

        const 步骤: IR步骤[] = [
            {
                kind: '步骤',
                keyword: '检出代码',
                name: '检出代码',
                uses: 'actions/checkout@v4',
            },
        ];

        // 框架自身需要的工具（如 pytest）
        if (预设?.安装) 步骤.push({ ...预设.安装 });

        // 用户可选的依赖安装（与上一项不重复时才加）
        步骤.push(
            ...生成安装步骤({ 安装依赖: 输入.安装依赖, 安装命令: 输入.安装命令, 工作目录: 目录 }),
        );

        // 运行测试：用脚本包一层，失败时也能继续上传报告
        步骤.push({
            kind: '步骤',
            keyword: '运行测试',
            name: '运行测试',
            id: 'cib_test_run',
            'working-directory': 目录,
            timeout: 超时,
            env: { CIB_FAIL_ACTION: 失败动作 },
            run: [
                'set +e',
                `(${命令})`,
                'RC=$?',
                'set -e',
                '',
                'echo "CIB_TEST_EXIT=$RC" >> $GITHUB_OUTPUT',
                '',
                'if [ "$RC" -ne 0 ]; then',
                '  if [ "$CIB_FAIL_ACTION" = "仅告警" ]; then',
                '    echo "::warning::测试未通过（退出码 $RC），仅告警"',
                '    exit 0',
                '  fi',
                '  echo "::error::测试未通过（退出码 $RC）"',
                '  exit 1',
                'fi',
                '',
                'echo "测试通过"',
            ].join('\n'),
        });

        // 汇总报告：把解析结果写进 step summary，CI 页面直接能看到
        步骤.push({
            kind: '步骤',
            keyword: '汇总测试报告',
            name: '汇总测试报告',
            if: 'always()',
            'working-directory': 目录,
            run: [
                'REPORT=$(ls -1 *.xml *.json 2>/dev/null | grep -Ei "junit|report|result" | head -n 1 || true)',
                'echo "## 测试结果" >> $GITHUB_STEP_SUMMARY',
                'echo "" >> $GITHUB_STEP_SUMMARY',
                'echo "- 框架：' + 框架 + '" >> $GITHUB_STEP_SUMMARY',
                'echo "- 退出码：${{ steps.cib_test_run.outputs.CIB_TEST_EXIT }}" >> $GITHUB_STEP_SUMMARY',
                'if [ -n "$REPORT" ]; then',
                '  echo "- 报告文件：$REPORT" >> $GITHUB_STEP_SUMMARY',
                'else',
                '  echo "- 报告文件：未找到" >> $GITHUB_STEP_SUMMARY',
                'fi',
            ].join('\n'),
        });

        if (上传 === '是' && 报告路径.trim()) {
            步骤.push({
                kind: '步骤',
                keyword: '上传测试报告',
                name: '上传测试报告',
                if: 'always()',
                uses: 'actions/upload-artifact@v4',
                with: {
                    name: 报告名,
                    path: 报告路径,
                    'if-no-files-found': 'ignore',
                    'retention-days': 14,
                },
            });
        }

        return [
            {
                kind: '作业',
                id: 'test_report',
                keyword: '解析测试报告',
                运行环境: 'ubuntu-latest',
                步骤,
            },
        ];
    },
    校验: (输入) => {
        const 问题 = [];
        const 框架 = 输入.测试框架 ?? 'Vitest';

        if (框架 === '自定义' && !输入.测试命令?.trim()) {
            问题.push({ 级别: '错误' as const, 消息: '「测试框架」选自定义时，测试命令不能为空' });
        }

        const 超时 = parseInt(输入.超时分钟 ?? '15', 10);
        if (Number.isNaN(超时) || 超时 <= 0) {
            问题.push({ 级别: '错误' as const, 消息: '超时分钟必须是正整数' });
        }

        问题.push(...安装配置问题({ 安装依赖: 输入.安装依赖, 安装命令: 输入.安装命令 }));

        return 问题;
    },
});

/** 供编辑器显示：当前框架对应的报告位置 */
export function 取框架报告路径(框架: string): string | null {
    return 框架预设表[框架]?.报告路径 ?? null;
}
