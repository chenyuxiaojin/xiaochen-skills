#!/bin/zsh
# 用 cyxj-tian 骨架新建一个提案网页项目
# 用法:zsh 新建.sh <项目目录>
# 做的事:把 template/ 复制进项目目录(已有的同名文件不覆盖)→ 没有 git 就 git init → 建 改动记录.md → 补齐占位素材
set -e
SKILL=${0:A:h:h}
TPL=$SKILL/template
DST=${1:?用法:zsh 新建.sh <项目目录>}
mkdir -p "$DST"
DST=${DST:A}

# 1. 复制骨架,不覆盖项目里已有的文件
rsync -a --ignore-existing --exclude .DS_Store --exclude '.gitkeep' "$TPL/" "$DST/"
mkdir -p "$DST/02-讲稿素材/1-主角介绍" "$DST/02-讲稿素材/2-参考" "$DST/02-讲稿素材/3-我们的成品" "$DST/交付包"

# 2. git 和改动记录
cd "$DST"
[ -d .git ] || git init -q
[ -f .gitignore ] || printf '.DS_Store\n交付包/*.zip\n.playwright-cli/\n' > .gitignore
[ -f 改动记录.md ] || printf '# 改动记录\n\n每一步一行:时间 · 改了什么 · 为什么。和 git 一起存。\n\n- %s · 用 cyxj-tian 骨架新建 · 起步\n' "$(date '+%Y-%m-%d %H:%M')" > 改动记录.md

# 3. 缺的素材先生成灰色占位,保证一打开就能跑
zsh "$DST/造占位素材.sh" "$DST"

echo "✅ 骨架已就位:$DST"
echo "   首屏:01-提案网页/index.html    正文:01-提案网页/手机演唱会版/index.html"
echo "   预览:cd \"$DST\" && npx --yes http-server -p 8766 -s .   然后打开 http://127.0.0.1:8766/01-提案网页/"
