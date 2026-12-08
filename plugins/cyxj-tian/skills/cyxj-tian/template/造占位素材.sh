#!/bin/zsh
# 造占位素材:扫描 01-提案网页/ 下 html / js / css 引用的本地图片、视频、音频,缺哪个就用 ffmpeg 生成哪个。
#   图片 = 浅灰底 + 居中文件名(尺寸按用途:专辑方图、手机长截图、竖屏海报、横屏海报……)
#   视频 = H.264 yuv420p 静音测试画面,带文件名和一个移动的色块;文件名带「横屏」出 1280×720,否则出竖屏 720×1280
#   音频 = 120 BPM 的鼓点(和 assets/beats.js 的通用拍点对得上,踩拍能跑)
# 已经存在的文件绝不覆盖。文件名里有中文、空格、#、% 都行(网页里 # 要写成 %23,脚本会解码)。
#
# 用法:在项目根目录(有 01-提案网页/ 的那一层)跑
#   zsh 造占位素材.sh            扫当前目录;当前目录没有 01-提案网页/ 就扫脚本所在目录
#   zsh 造占位素材.sh <项目根目录>
#   zsh 造占位素材.sh --dry      只列出缺哪些,不生成
# 依赖:ffmpeg(必需);macOS 的 osascript 用来写文件名文字(没有就只出纯灰底);
#       Google Chrome(可选)用来找 js 里拼出来的路径(专辑 a01–a12、feed 缩略图、参考视频列表)。
setopt extended_glob null_glob
DRY=0; ARG=""
for a in "$@"; do [[ $a == --dry ]] && DRY=1 || ARG=$a; done
if [[ -n $ARG ]]; then ROOT=${ARG:A}
elif [[ -d $PWD/01-提案网页 ]]; then ROOT=$PWD
else ROOT=${0:A:h}; fi
WEB=$ROOT/01-提案网页
[[ -d $WEB ]] || { echo "❌ 找不到 $WEB,请在项目根目录跑"; exit 1; }
(( DRY )) || command -v ffmpeg >/dev/null || { echo "❌ 没装 ffmpeg:brew install ffmpeg"; exit 1; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
EXT='jpg|jpeg|png|webp|gif|mp4|mov|webm|m4v|mp3|m4a|wav|ogg|aac'

# ---------- 1. 收集引用 ----------
typeset -A WANT   # 绝对路径 -> 1
add_refs() {      # $1 = 被扫的文本文件,$2 = 相对路径的基准目录
  local raw p
  LC_ALL=C grep -oE "[^\"'(),<>=[:space:]]+\.($EXT)" "$1" 2>/dev/null | while IFS= read -r raw; do
    [[ $raw == (http|https|data|blob):* || $raw == //* ]] && continue
    p=${raw%%\?*}
    p=$(printf '%b' "${p//\%/\\x}")          # 解开 %E5%90%91 / %23 这种网址编码
    [[ $p == /* ]] || p=$2/$p
    WANT[${p:a}]=1
  done
}
SRC=( $WEB/**/*.(html|js|css)~*/tools/*~*/验收截图/*~*/.playwright-cli/*~*/node_modules/* )
for f in $SRC; do add_refs "$f" "${f:h}"; done

# js 里拼出来的路径(比如 '../albums/a' + pad(i) + '.jpg')静态扫不到:让无头 Chrome 把页面跑一遍,再扫它生成的 DOM
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
if [[ -x $CHROME ]]; then
  for f in $WEB/**/index.html~*/tools/*~*/验收截图/*; do
    "$CHROME" --headless=new --disable-gpu --mute-audio --allow-file-access-from-files --user-data-dir="$TMP/chrome" \
      --virtual-time-budget=4000 --dump-dom "file://$f" > "$TMP/dom.html" 2>/dev/null
    add_refs "$TMP/dom.html" "${f:h}"
  done
else
  echo "⚠️ 没找到 Chrome:js 里拼出来的路径(专辑封面、feed 缩略图、参考视频)可能漏掉,补完再跑一次验收看「缺失」"
fi

# ---------- 2. 尺寸规则(按文件名 / 所在文件夹判断用途) ----------
img_size() {
  local p=$1 n=${1:t}
  case $p in
    */albums/*)               echo "600 600" ;;    # 专辑封面:方图
    */dy/avatar.*)            echo "300 300" ;;    # 抖音头像
    */dy/banner.*)            echo "1080 608" ;;   # 抖音主页背景
    */dy/*)                   echo "480 640" ;;    # 抖音作品封面 3:4
    */feed/*)                 echo "480 272" ;;    # 快刷缩略图
    *互关*)                   echo "600 680" ;;    # 别人主页上半截截图
    *横屏*)                   echo "1280 720" ;;
    *(主页|截图)*.png)        echo "1290 2675" ;;  # 手机长截图(在手机里竖着滚)
    *)                        echo "720 1280" ;;   # 默认:竖屏海报 / 截图
  esac
}
vid_spec() {     # 宽 高 秒数
  case $1 in
    */hero-scroll.*) echo "1280 720 16" ;;   # 首屏滚动视频:横屏 16 秒,结尾 36% 是「收手机」慢退段
    *横屏*)          echo "1280 720 6" ;;
    *)               echo "720 1280 6" ;;
  esac
}

# ---------- 3. 生成器 ----------
# 文件名文字用 macOS 自带的 AppKit 画成透明 PNG(ffmpeg 不一定带 drawtext,中文字体也难找)
cat > "$TMP/label.js" <<'EOF'
ObjC.import('AppKit');
function run(argv) {
  var out = argv[0], w = +argv[1], h = +argv[2], text = argv[3], mode = argv[4] || 'gray';
  var rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, w, h, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep));
  var C = function (r, g, b, a) { return $.NSColor.colorWithCalibratedRedGreenBlueAlpha(r, g, b, a); };
  if (mode === 'gray') { C(.86, .86, .85, 1).setFill; $.NSRectFill($.NSMakeRect(0, 0, w, h)); }
  if (mode === 'cutout') {   // 人像抠图占位:透明底 + 灰色剪影(头 + 肩)
    C(.55, .55, .53, .92).setFill;
    $.NSBezierPath.bezierPathWithOvalInRect($.NSMakeRect(w / 2 - h * .11, h * .5, h * .22, h * .27)).fill;
    $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(w / 2 - h * .3, -h * .1, h * .6, h * .58), h * .2, h * .2).fill;
  }
  var fs = Math.max(12, Math.min(w, h) / 10), attrs = $.NSMutableDictionary.alloc.init, s = $.NSString.alloc.initWithUTF8String(text), sz;
  attrs.setObjectForKey(C(.3, .3, .3, 1), $.NSForegroundColorAttributeName);
  if (mode === 'cutout') attrs.setObjectForKey(C(1, 1, 1, 1), $.NSForegroundColorAttributeName);
  do { attrs.setObjectForKey($.NSFont.boldSystemFontOfSize(fs), $.NSFontAttributeName); sz = s.sizeWithAttributes(attrs); fs *= .9; } while (sz.width > w * .9 && fs > 6);
  s.drawAtPointWithAttributes($.NSMakePoint((w - sz.width) / 2, mode === 'cutout' ? h * .2 : (h - sz.height) / 2), attrs);
  rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(out, true);
}
EOF
HAS_OSA=0; command -v osascript >/dev/null && HAS_OSA=1
label() {   # $1 输出 png  $2 宽  $3 高  $4 文字  $5 gray|clear|cutout
  if (( HAS_OSA )) && osascript -l JavaScript "$TMP/label.js" "$1" "$2" "$3" "$4" "$5" >/dev/null 2>&1 && [[ -s $1 ]]; then return 0; fi
  # 没有 osascript:纯色底,不写字
  local bg="0xdcdcd9"; [[ $5 == gray ]] || bg="black@0"
  ffmpeg -v error -y -f lavfi -i "color=c=${bg}:s=${2}x${3}:d=1,format=rgba" -frames:v 1 -update 1 "file:$1"
}

make_image() {   # $1 目标路径(按它判断尺寸) $2 先写到这个临时文件
  local n=${1:t} e=${1:e:l} out=$2 w h
  read w h <<< "$(img_size "$1")"
  if [[ $n == hero-cutout.* ]]; then
    w=1920; h=1080
    label "$TMP/l.png" $w $h "$n · 人像抠图(透明底)" cutout || return 1
  else
    label "$TMP/l.png" $w $h "$n" gray || return 1
  fi
  case $e in
    png)  cp "$TMP/l.png" "$out" ;;
    webp) if command -v cwebp >/dev/null; then cwebp -quiet -q 80 -alpha_q 100 "$TMP/l.png" -o "$out"
          else cp "$TMP/l.png" "$out"; fi ;;   # 没有 cwebp:存 PNG 内容,浏览器按内容识别,照样显示
    *)    ffmpeg -v error -y -i "file:$TMP/l.png" -vf "format=yuvj444p" -q:v 4 -frames:v 1 -update 1 "file:$out" ;;
  esac
}

make_video() {
  local out=$2 w h d
  read w h d <<< "$(vid_spec "$1")"
  label "$TMP/l.png" $w $h "${1:t}" gray || return 1
  local box=$(( (w < h ? w : h) / 8 ))
  local codec=(-c:v libx264 -preset veryfast -crf 30 -g 12 -pix_fmt yuv420p -movflags +faststart)
  [[ ${out:e:l} == webm ]] && codec=(-c:v libvpx-vp9 -b:v 0 -crf 40 -pix_fmt yuv420p)
  ffmpeg -v error -y -f lavfi -i "color=c=0xdcdcd9:s=${w}x${h}:d=${d}:r=24" -i "file:$TMP/l.png" -filter_complex \
    "[0][1]overlay=0:0,drawbox=x='mod(t*${w}/3\\,iw-${box})':y=ih*0.72:w=${box}:h=${box}:color=0x2A92FE:t=fill,drawbox=x=0:y=ih-16:w='iw*t/${d}':h=16:color=0x0a0a0a:t=fill,format=yuv420p" \
    $codec -an "file:$out"
}

make_audio() {
  local out=$2 d=30
  [[ ${1:t:r} == bgm ]] && d=60
  # 120 BPM:每 0.5 秒一下鼓,每 4 拍第 1 拍更响;再垫一个很轻的和弦音,听得出是「歌」
  local ex="0.6*sin(2*PI*t*(50+120*exp(-mod(t,0.5)*25)))*exp(-mod(t,0.5)*9)*(0.6+0.4*lt(mod(t,2),0.5))+0.05*sin(2*PI*220*t)+0.04*sin(2*PI*277.2*t)+0.04*sin(2*PI*329.6*t)"
  local codec=(-c:a libmp3lame -q:a 6)
  case ${out:e:l} in
    m4a|aac) codec=(-c:a aac -b:a 96k) ;;
    wav)     codec=(-c:a pcm_s16le) ;;
    ogg)     codec=(-c:a libopus -b:a 64k) ;;
  esac
  ffmpeg -v error -y -f lavfi -i "aevalsrc='${ex}':s=44100:d=${d}" -ac 1 $codec "file:$out"
}

# ---------- 4. 逐个补 ----------
made=0; kept=0; bad=0
for p in ${(ko)WANT}; do
  if [[ -e $p ]]; then (( kept++ )); continue; fi
  rel=${p#$ROOT/}
  if (( DRY )); then echo "缺:$rel"; (( made++ )); continue; fi
  mkdir -p "${p:h}"
  o="$TMP/out.${p:e}"; rm -f "$o"   # 先写临时文件,成功了再挪过去:半截的坏文件不会留在项目里
  case ${p:e:l} in
    jpg|jpeg|png|webp|gif) make_image "$p" "$o" ;;
    mp4|mov|webm|m4v)      make_video "$p" "$o" ;;
    *)                     make_audio "$p" "$o" ;;
  esac
  if [[ $? == 0 && -s $o ]] && mv -n "$o" "$p" && [[ -s $p ]]; then echo "＋ $rel"; (( made++ )); else echo "❌ 没生成出来:$rel"; (( bad++ )); fi
done
(( DRY )) && echo "共缺 $made 个,已有 $kept 个(--dry 只列不生成)" || echo "✅ 新生成 $made 个占位,已有 $kept 个没动,失败 $bad 个"
(( bad == 0 ))
