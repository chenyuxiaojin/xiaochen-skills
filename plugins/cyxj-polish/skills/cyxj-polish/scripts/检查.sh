#!/bin/bash
# 去 AI 味与原文对照检查:另起一个不带写稿上下文的 claude -p,照 SKILL.md 读稿子(如有英文原文一并对照),出检查清单。
# 用法:
#   检查.sh [--source <原文或原字幕.md> ...] <稿子.md> <输出.md> [额外的对照稿 ...]
# 自动带上 SKILL.md(去掉头部)、传入的英文原文(如有)、对照稿/ 里的全部稿子、判断记录.md。
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"

sources=()
while [ $# -gt 0 ]; do
  case "$1" in
    --source|-s)
      if [ $# -lt 2 ]; then
        echo "错误: --source 需要跟原文文件路径" >&2
        exit 1
      fi
      src_path="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
      sources+=("$src_path")
      shift 2
      ;;
    *)
      break
      ;;
  esac
done

if [ $# -lt 2 ]; then
  echo "用法: $0 [--source <原文.md> ...] <稿子.md> <输出.md> [额外的对照稿 ...]" >&2
  exit 1
fi

draft="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
out="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
shift 2

prompt="$(mktemp)"
work="$(mktemp -d)"
trap 'rm -rf "$prompt" "$work"' EXIT
{
  if [ ${#sources[@]} -gt 0 ]; then
    printf '你是一位帮博主审稿的朋友。下面依次是:《cyxj-polish 原文对照与去 AI 味顺稿》说明、英文原文/原字幕、顶级作者的手写稿(对照稿,人话的样子以它们为准)、博主说过不行的句子、要检查的稿子。\n'
    printf '请严格照说明里的「三道必查动作」(① 原文逐段对照抓漏项/说太满/前后穿帮;② 清机翻直译腔换地道中文语境;③ 去 AI 重复套路手法)把要检查的稿子从头到尾过一遍,按「默认检查交付」格式输出结果。只检查「要检查的稿子」,不直接改稿,对照稿本身不用检查。\n\n'
  else
    printf '你是一位帮博主审稿的朋友。下面依次是:《cyxj-polish 原文对照与去 AI 味顺稿》说明、顶级作者的手写稿(对照稿,人话的样子以它们为准)、博主说过不行的句子、要检查的稿子。\n'
    printf '请照说明里的第 2 道(清机翻/生硬直译腔换地道中文语境)和第 3 道(去 AI 重复套路手法)把要检查的稿子从头到尾过一遍,按「默认检查交付」格式输出结果。只检查「要检查的稿子」,不直接改稿,对照稿本身不用检查。\n\n'
  fi

  printf '# 《cyxj-polish》说明\n\n'
  awk 'BEGIN{n=0} /^---$/ && n<2 {n++; next} n>=2' "$here/SKILL.md"

  if [ ${#sources[@]} -gt 0 ]; then
    for s in "${sources[@]}"; do
      [ -f "$s" ] || continue
      printf '\n\n# 原文/原字幕:%s\n\n' "$(basename "$s")"; cat "$s"
    done
  fi

  for f in "$here"/对照稿/* "$@"; do
    [ -f "$f" ] || continue
    printf '\n\n# 对照稿:%s\n\n' "$(basename "$f")"; cat "$f"
  done
  if [ -f "$here/判断记录.md" ]; then printf '\n\n# 博主说过不行的句子\n\n'; cat "$here/判断记录.md"; fi
  printf '\n\n# 要检查的稿子\n\n'; cat "$draft"
} > "$prompt"

# 在空目录里跑,不带任何项目的 CLAUDE.md
(cd "$work" && claude -p --tools "" < "$prompt") > "$out"
echo "-> $out"
