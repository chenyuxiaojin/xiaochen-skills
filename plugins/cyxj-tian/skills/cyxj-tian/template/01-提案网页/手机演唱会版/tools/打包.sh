#!/bin/zsh
# 提案课件 · 打包发人
# 带首屏 + 手机演唱会版 + 它们读的素材,保持原来的相对路径;打完在包里跑一遍无头验收(断网、核对每个文件),
# 通过才出 zip。用法:zsh tools/打包.sh [包名]   不写包名就用项目文件夹名。结果在 <项目根目录>/交付包/
set -e
HERE=${0:A:h}; PHX=${HERE:h}; WEB=${PHX:h}; ROOT=${WEB:h}
PROJ=${1:-${ROOT:t}}
NAME="${PROJ}-提案课件-$(date +%Y-%m-%d-%H%M)"
STAGE=$(mktemp -d)/$NAME
OUT=$ROOT/交付包
mkdir -p $STAGE/01-提案网页/手机演唱会版 $STAGE/02-讲稿素材 $OUT

# 1. 手机演唱会版本体(不带验收截图、日志这些幕后文件)
cp -R $PHX/index.html $PHX/app.js $PHX/style.css $PHX/assets $STAGE/01-提案网页/手机演唱会版/
# 2. 它读的上一层素材:首屏页面、首屏视频和人像、背景乐、专辑封面
cp -R $WEB/index.html $WEB/hero-scroll.mp4 $WEB/hero-cutout.webp $WEB/bgm.mp3 $STAGE/01-提案网页/
[[ -d $WEB/albums ]] && cp -R $WEB/albums $STAGE/01-提案网页/
for d in $ROOT/02-讲稿素材/*(/N); do cp -R $d $STAGE/02-讲稿素材/; done
# 素材文件夹里没被页面用到的(原片、备用版本……)不带:
# 文件名出现在 index.html / app.js / style.css 里,或者 app.js 里写成 '文件名去后缀'(参考 MV 列表)的才留。漏删多删都由下面的包内验收兜底
for f in $STAGE/02-讲稿素材/**/*(.N); do
  n=${f:t}; b=${n:r}
  grep -qF -- "$n" $PHX/index.html $PHX/app.js $PHX/style.css || grep -qF -- "'$b'" $PHX/app.js || rm "$f"
done
find $STAGE \( -name .DS_Store -o -name .gitkeep \) -delete

# 3. 在包里跑验收:断网 + 每个引用文件都要在包里找得到
cp -R $PHX/tools $STAGE/01-提案网页/手机演唱会版/
node $STAGE/01-提案网页/手机演唱会版/tools/验收.mjs 1920 > /dev/null
RES=$STAGE/01-提案网页/手机演唱会版/验收截图/1920x1080/验收结果.txt
head -5 $RES
grep -q "控制台报错 0 条" $RES && grep -q "被拦下的外网请求 0 条" $RES && grep -q "加载失败 0 条" $RES && grep -q "缺失 0 个" $RES \
  || { echo "❌ 包内验收没通过,不出 zip。详情:$RES"; exit 1; }
rm -rf $STAGE/01-提案网页/手机演唱会版/tools $STAGE/01-提案网页/手机演唱会版/验收截图

# 4. 双击入口 + 说明
cat > $STAGE/双击打开课件.html <<EOF
<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=01-提案网页/index.html"><title>${PROJ} · 提案课件</title><a href="01-提案网页/index.html">点这里打开课件</a>
EOF
cat > $STAGE/打开方式.txt <<EOF
${PROJ} —— 提案课件(手机演唱会版)

【怎么打开】
先把整个压缩包解压,然后双击:双击打开课件.html
(用 Chrome 打开。先放首屏,点「自动播放」或往下滚,播完自动进正文。文件夹要整个放在一起,别单独拿出某个文件。首屏的排版和字体从网上加载,要联网;正文断网也能放。)

【怎么翻】
→ 或空格:下一步(一页里一层一层出,出完进下一页)
← :上一步
M :歌单目录,点哪页跳哪页
F :全屏
B :开 / 关背景乐
点手机里的视频:放大、带声音播放;Esc 关掉

【说明】
· 参考页里别人的作品,页面上写了出处,仅作参考展示。
· 视频都在 02-讲稿素材 里,文件夹别拆开。
EOF

# 5. 打 zip(-X 不带苹果隐藏文件,别人解压不会多出 __MACOSX)
cd ${STAGE:h} && zip -r -X -q $OUT/$NAME.zip $NAME
echo "✅ $OUT/$NAME.zip  $(du -h $OUT/$NAME.zip | cut -f1)"
rm -rf ${STAGE:h}
