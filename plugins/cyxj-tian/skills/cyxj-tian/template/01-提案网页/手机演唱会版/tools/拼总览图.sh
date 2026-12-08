#!/bin/zsh
# 把验收截图每 12 张拼成一张总览图(4 列 × 3 行),方便一眼看完全部页、全部步骤。
# 用法:zsh tools/拼总览图.sh 验收截图/1920x1080
set -e
dir=${1:A}
cd "$dir"
rm -f 总览-*.jpg(N)
files=(*.png)
i=0; g=1
while (( i < ${#files} )); do
  list=$(mktemp)
  for f in ${files[@]:$i:12}; do echo "file '$dir/$f'" >> $list; done
  n=$(wc -l < $list | tr -d ' ')
  rows=$(( (n + 3) / 4 ))
  ffmpeg -v error -y -f concat -safe 0 -i $list -vf "scale=640:-1,tile=4x${rows}:padding=6:color=white" -frames:v 1 "总览-$(printf %02d $g).jpg"
  rm $list
  i=$((i + 12)); g=$((g + 1))
done
ls "$dir"/总览-*.jpg
