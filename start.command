#!/usr/bin/env bash
# ===========================================================================
#  CI Blocks 启动脚本（macOS）
#
#  在 Finder 里双击本文件即可启动；也可以在终端执行 ./start.command
#
#  为什么单独一份：从 Finder 双击时，终端拿到的 PATH 往往缺少
#  Homebrew / nvm / fnm 的路径，直接调用 node 会失败。
#  这里先把常见 Node 安装路径补进 PATH，再交给 start.sh。
# ===========================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"

# ---------- 补齐常见 Node 安装路径 ----------
for dir in \
    /opt/homebrew/bin \
    /usr/local/bin \
    /opt/local/bin \
    "$HOME/.volta/bin" \
    "$HOME/.local/bin"
do
    case ":$PATH:" in
        *":$dir:"*) ;;
        *) [ -d "$dir" ] && PATH="$dir:$PATH" ;;
    esac
done

# nvm：读取 node 版本目录
if [ -d "$HOME/.nvm/versions/node" ]; then
    for v in "$HOME/.nvm/versions/node"/*/bin; do
        [ -d "$v" ] && PATH="$v:$PATH"
    done
fi

# fnm
for base in "$HOME/.fnm/node-versions" "$HOME/.local/share/fnm/node-versions"; do
    if [ -d "$base" ]; then
        for v in "$base"/*/installation/bin; do
            [ -d "$v" ] && PATH="$v:$PATH"
        done
    fi
done

export PATH

# ---------- 转交给 start.sh ----------
exec bash "$SCRIPT_DIR/start.sh" "$@"
