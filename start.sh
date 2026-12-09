#!/usr/bin/env bash
# ===========================================================================
#  CI Blocks 启动脚本（Linux / macOS）
#
#  用法：
#    ./start.sh              启动
#    ./start.sh --port 5199  指定端口
#    ./start.sh --help       查看全部参数
#
#  本脚本只负责：找到 Node.js → 检查版本 → 转交给 start.mjs
#  依赖安装、索引生成、启动服务器都由 start.mjs 完成。
# ===========================================================================

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
cd "$SCRIPT_DIR" || { printf '[X] 无法进入目录：%s\n' "$SCRIPT_DIR"; exit 1; }

# macOS 从 Finder 双击 .command 时窗口会立刻关闭，失败时等用户按键
INTERACTIVE=0
[ "$(basename "$0")" = "start.command" ] && [ -t 0 ] && INTERACTIVE=1

失败退出() {
    if [ "$INTERACTIVE" = "1" ] && [ -z "${CIB_NO_PAUSE:-}" ]; then
        printf '\n按回车键关闭窗口…'
        read -r _ || true
    fi
    exit 1
}

# ---------- 颜色（不支持时自动降级）----------
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
    RED=$'\033[31m'; GREEN=$'\033[32m'; YELLOW=$'\033[33m'; GRAY=$'\033[90m'; BOLD=$'\033[1m'; RST=$'\033[0m'
else
    RED=''; GREEN=''; YELLOW=''; GRAY=''; BOLD=''; RST=''
fi

ok()   { printf '%s%s %s\n' "$GREEN" "✓" "$1"; }
warn() { printf '%s%s %s\n' "$YELLOW" "!" "$1"; }
err()  { printf '%s%s %s\n' "$RED" "✗" "$1"; }
info() { printf '%s  %s%s\n' "$GRAY" "$1" "$RST"; }

printf '\n%sCI Blocks 启动脚本%s\n\n' "$BOLD" "$RST"

# ---------- 1. 找 Node.js ----------
NODE_BIN=""
if command -v node >/dev/null 2>&1; then
    NODE_BIN="node"
else
    # PATH 没刷新时的兜底位置（双击 .command 时 PATH 往往不完整）
    for cand in \
        /opt/homebrew/bin/node \
        /usr/local/bin/node \
        /opt/local/bin/node \
        "$HOME/.volta/bin/node" \
        "$HOME/.nvm/versions/node"/*/bin/node \
        "$HOME/.fnm/node-versions"/*/installation/bin/node \
        "$HOME/.local/share/fnm/node-versions"/*/installation/bin/node
    do
        if [ -x "$cand" ]; then NODE_BIN="$cand"; break; fi
    done
fi

if [ -z "$NODE_BIN" ]; then
    err "没有找到 Node.js"
    echo
    echo "    请先安装 Node.js 18 或更高版本："
    case "$(uname -s)" in
        Darwin) echo "      Homebrew：brew install node" ;;
        *)      echo "      nvm：curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash" ;;
    esac
    echo "      或从官网下载：https://nodejs.org/"
    echo
    失败退出
fi

# ---------- 2. 检查版本 ----------
NODE_VER="$("$NODE_BIN" -p 'process.versions.node' 2>/dev/null || true)"
if [ -z "$NODE_VER" ]; then
    err "Node.js 无法运行：$NODE_BIN"
    echo "    可能是安装损坏，建议重新安装 Node.js。"
    失败退出
fi

NODE_MAJOR="${NODE_VER%%.*}"
# 非数字时不用 -lt（会报错），直接提示版本异常
case "$NODE_MAJOR" in
    ''|*[!0-9]*)
        err "无法识别 Node.js 版本：$NODE_VER"
        失败退出
        ;;
esac
if [ "$NODE_MAJOR" -lt 18 ]; then
    err "Node.js 版本过低：v$NODE_VER，需要 18 或更高版本"
    echo
    echo "    请升级 Node.js 后重试：https://nodejs.org/"
    失败退出
fi
ok "Node.js v$NODE_VER"
[ "$NODE_BIN" = "node" ] || info "使用路径 $NODE_BIN"

# ---------- 3. 目录检查 ----------
if [ ! -f package.json ]; then
    err "当前目录不是 CI Blocks 项目根目录"
    echo "    期望找到 package.json，当前：$(pwd)"
    失败退出
fi

# ---------- 4. 转交给 start.mjs ----------
"$NODE_BIN" "$SCRIPT_DIR/start.mjs" "$@"
CODE=$?

if [ "$CODE" -ne 0 ]; then
    echo
    err "启动失败，错误码 $CODE"
    echo "    请把上面的报错信息反馈给我们。"
    if [ "$INTERACTIVE" = "1" ] && [ -z "${CIB_NO_PAUSE:-}" ]; then
        printf '\n按回车键关闭窗口…'
        read -r _ || true
    fi
    exit 1
fi

exit 0
