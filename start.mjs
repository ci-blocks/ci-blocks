#!/usr/bin/env node
/**
 * CI Blocks 一键启动脚本（核心逻辑）
 *
 * 日常使用请用对应平台的入口脚本，它们会保证 Node.js 可用并转调本文件：
 *   Windows: start.bat
 *   macOS:   start.command（双击）/ ./start.sh
 *   Linux:   ./start.sh
 *
 * 也可以直接运行：node start.mjs [参数]
 *
 * 参数：
 *   --port <端口>        指定端口（默认 5173）
 *   --build              生产构建后启动预览
 *   --installer <npm|pnpm>  强制指定包管理器
 *   --skip-install       跳过依赖安装
 *   --check              只检查环境，不安装也不启动
 *   --help               显示帮助
 *
 * 为什么不用 `pnpm dev`：很多机器上的 pnpm 由 corepack 提供，首次调用会去
 * 下载 packageManager 指定的版本，可能因网络问题失败。这里优先直接执行本地
 * 已缓存 corepack 的 pnpm.js，找不到再退回 pnpm 命令，最后退回 npm。
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const 根目录 = resolve(dirname(fileURLToPath(import.meta.url)));
const 参数 = process.argv.slice(2);
const 是Windows = process.platform === 'win32';

const 取参数 = (名, 默认) => {
    const i = 参数.indexOf(名);
    return i >= 0 && 参数[i + 1] ? 参数[i + 1] : 默认;
};
const 有开关 = (名) => 参数.includes(名);

if (有开关('--help') || 有开关('-h')) {
    console.log(`CI Blocks 启动脚本

用法（项目根目录）：
  ${是Windows ? 'start.bat' : './start.sh'}                     启动开发服务器
  ${是Windows ? 'start.bat' : './start.sh'} --port 5199         指定端口
  ${是Windows ? 'start.bat' : './start.sh'} --build             生产构建后预览
  ${是Windows ? 'start.bat' : './start.sh'} --installer npm     强制使用 npm
  ${是Windows ? 'start.bat' : './start.sh'} --skip-install      跳过安装依赖
  ${是Windows ? 'start.bat' : './start.sh'} --check             只检查环境

macOS 也可以直接双击 start.command。`);
    process.exit(0);
}

const 端口 = 取参数('--port', '5173');
const 强制安装器 = 取参数('--installer', '');
const 只检查 = 有开关('--check');
const 构建模式 = 有开关('--build');
const 跳过安装 = 有开关('--skip-install');

const 支持颜色 = process.stdout.isTTY && !process.env.NO_COLOR;
const C = 支持颜色
    ? { 重置: '\x1b[0m', 粗: '\x1b[1m', 灰: '\x1b[90m', 红: '\x1b[31m', 绿: '\x1b[32m', 黄: '\x1b[33m', 青: '\x1b[36m' }
    : { 重置: '', 粗: '', 灰: '', 红: '', 绿: '', 黄: '', 青: '' };

const 日志 = {
    标题: (s) => console.log(`\n${C.青}${C.粗}${s}${C.重置}`),
    成功: (s) => console.log(`${C.绿}✓${C.重置} ${s}`),
    失败: (s) => console.log(`${C.红}✗${C.重置} ${s}`),
    提示: (s) => console.log(`${C.黄}!${C.重置} ${s}`),
    信息: (s) => console.log(`${C.灰}  ${s}${C.重置}`),
};

process.on('SIGINT', () => {
    console.log('\n已停止');
    process.exit(0);
});

// ============================================================================
// 通用
// ============================================================================

function 运行(命令, 参数列表, 选项 = {}) {
    return new Promise((完成) => {
        const 子 = spawn(命令, 参数列表, { cwd: 根目录, stdio: 'inherit', ...选项 });
        子.on('error', (e) => {
            日志.失败(`无法执行 ${命令}：${e.message}`);
            完成(1);
        });
        子.on('close', (码) => 完成(码 ?? 1));
    });
}

function 命令可用(命令) {
    const 结果 = spawnSync(是Windows ? 'where' : 'which', [命令], {
        stdio: 'ignore',
        shell: 是Windows,
    });
    return 结果.status === 0;
}

// ============================================================================
// 1. 环境检查
// ============================================================================

function 检查环境() {
    日志.标题('1/4 检查环境');

    const 主版本 = Number(process.versions.node.split('.')[0]);
    if (主版本 < 18) {
        日志.失败(`Node.js 版本过低：${process.version}，需要 18 及以上`);
        日志.信息('请从 https://nodejs.org 安装 LTS 版本后重试');
        return false;
    }
    日志.成功(`Node.js ${process.version}`);

    const 包路径 = join(根目录, 'package.json');
    if (!existsSync(包路径)) {
        日志.失败(`找不到 package.json，请把启动脚本放在项目根目录（当前：${根目录}）`);
        return false;
    }
    try {
        JSON.parse(readFileSync(包路径, 'utf-8'));
    } catch (e) {
        日志.失败(`package.json 无法解析：${e.message}`);
        return false;
    }
    日志.成功(`项目根目录 ${根目录}`);

    if (existsSync(join(根目录, 'pnpm-workspace.yaml'))) {
        日志.信息('检测到 pnpm workspace 多包结构');
    }
    return true;
}

// ============================================================================
// 2. 依赖安装
// ============================================================================

/** 本地 corepack 提供的 pnpm（直接跑 node 执行，避开 corepack 联网下载） */
function 找本地pnpm() {
    const node目录 = dirname(process.execPath);
    const 直接候选 = [
        join(node目录, 'node_modules', 'corepack', 'dist', 'pnpm.js'),
        join(node目录, 'node_modules', 'pnpm', 'bin', 'pnpm.cjs'),
    ];
    for (const p of 直接候选) if (existsSync(p)) return p;

    // corepack 缓存目录
    const 缓存根 =
        (process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'node', 'corepack')) ||
        join(process.env.HOME || process.env.USERPROFILE || '', '.cache', 'node', 'corepack');

    const 缓存目录 = join(缓存根, 'v1', 'pnpm');
    if (existsSync(缓存目录)) {
        const 版本 = readdirSync(缓存目录)
            .filter((n) => /^\d+\.\d+\.\d+/.test(n))
            .sort()
            .reverse();
        for (const v of 版本) {
            for (const f of ['bin/pnpm.cjs', 'bin/pnpm.js', 'package/bin/pnpm.cjs']) {
                const p = join(缓存目录, v, f);
                if (existsSync(p)) return p;
            }
        }
    }
    return null;
}

function 选安装器() {
    const 指定 = 强制安装器.toLowerCase();

    if (指定 === 'npm') return { 名称: 'npm', 命令: 'npm', 前缀: [] };
    if (指定 === 'pnpm') {
        const 本地 = 找本地pnpm();
        if (本地) return { 名称: 'pnpm（本地）', 命令: process.execPath, 前缀: [本地] };
        if (命令可用('pnpm')) return { 名称: 'pnpm', 命令: 'pnpm', 前缀: [] };
        日志.提示('找不到 pnpm，改用 npm');
        return { 名称: 'npm', 命令: 'npm', 前缀: [] };
    }
    if (指定) 日志.提示(`未知的 --installer=${强制安装器}，改为自动检测`);

    const 本地 = 找本地pnpm();
    if (本地) return { 名称: 'pnpm（本地）', 命令: process.execPath, 前缀: [本地] };
    if (命令可用('pnpm')) return { 名称: 'pnpm', 命令: 'pnpm', 前缀: [] };
    if (命令可用('npm')) return { 名称: 'npm', 命令: 'npm', 前缀: [] };
    return null;
}

async function 安装依赖() {
    日志.标题('2/4 安装依赖');

    if (跳过安装) {
        日志.提示('已跳过（--skip-install）');
        return true;
    }

    const 安装器 = 选安装器();
    if (!安装器) {
        日志.失败('没有找到 pnpm 或 npm');
        日志.信息('请安装 Node.js（自带 npm），或执行 npm i -g pnpm');
        return false;
    }
    日志.信息(`使用 ${安装器.名称} 执行 install`);

    if ((await 运行(安装器.命令, [...安装器.前缀, 'install'])) === 0) {
        日志.成功('依赖安装完成');
        return true;
    }

    if (!安装器.名称.startsWith('npm') && 命令可用('npm')) {
        日志.提示('pnpm 安装失败，改用 npm 重试');
        if ((await 运行('npm', ['install'])) === 0) {
            日志.成功('依赖安装完成（npm）');
            return true;
        }
    }
    日志.失败('依赖安装失败，请查看上面的报错');
    return false;
}

// ============================================================================
// 3. 生成积木索引
// ============================================================================

async function 生成索引() {
    日志.标题('3/4 准备积木索引');
    const 脚本 = join(根目录, 'packages/blocks-official/scripts/gen-index.mjs');
    if (!existsSync(脚本)) {
        日志.提示('找不到 gen-index.mjs，跳过');
        return true;
    }
    if ((await 运行(process.execPath, [脚本])) !== 0) {
        日志.提示('积木索引生成失败，可能影响积木列表，继续启动');
        return true;
    }
    日志.成功('积木索引已生成');
    return true;
}

// ============================================================================
// 4. 启动
// ============================================================================

function 找Vite() {
    const 候选 = [
        join(根目录, 'packages/editor/node_modules/vite/bin/vite.js'),
        join(根目录, 'node_modules/vite/bin/vite.js'),
    ];
    for (const p of 候选) if (existsSync(p)) return p;

    const pnpm目录 = join(根目录, 'node_modules/.pnpm');
    if (existsSync(pnpm目录)) {
        for (const 名 of readdirSync(pnpm目录).filter((n) => n.startsWith('vite@'))) {
            const p = join(pnpm目录, 名, 'node_modules/vite/bin/vite.js');
            if (existsSync(p)) return p;
        }
    }
    return null;
}

async function 启动() {
    const 编辑器目录 = join(根目录, 'packages/editor');
    const vite = 找Vite();
    if (!vite) {
        日志.失败('找不到 vite，依赖可能没有安装成功');
        return false;
    }

    if (构建模式) {
        日志.标题('4/4 构建并预览');
        if ((await 运行(process.execPath, [vite, 'build'], { cwd: 编辑器目录 })) !== 0) {
            日志.失败('构建失败');
            return false;
        }
        日志.成功('构建完成');
        return (await 运行(
            process.execPath,
            [vite, 'preview', '--port', 端口, '--strictPort'],
            { cwd: 编辑器目录 },
        )) === 0;
    }

    日志.标题('4/4 启动编辑器');
    日志.信息(`打开 http://127.0.0.1:${端口}`);
    日志.信息('按 Ctrl+C 停止');
    return (await 运行(
        process.execPath,
        [vite, '--port', 端口, '--strictPort'],
        { cwd: 编辑器目录 },
    )) === 0;
}

// ============================================================================
// 主流程
// ============================================================================

async function 主() {
    console.log(`${C.粗}CI Blocks 启动脚本${C.重置}`);

    if (!检查环境()) return 1;
    if (只检查) {
        日志.成功('环境检查通过');
        return 0;
    }
    if (!(await 安装依赖())) return 1;
    if (!(await 生成索引())) return 1;
    return (await 启动()) ? 0 : 1;
}

主()
    .then((码) => process.exit(码))
    .catch((e) => {
        日志.失败(`启动出错：${e?.stack || e}`);
        process.exit(1);
    });
