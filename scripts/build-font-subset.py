#!/usr/bin/env python3
"""
从上游 alaxee-kit 生成中文字体子集。

问题：上游 fonts/serif-sc-400.woff2 与 serif-sc-600.woff2 各约 1.5 MB
（完整思源宋体），合计约 3 MB。这是一个「打开即用」的起始页——3 MB 字体
足以让首屏从 0.5 秒变成 3 秒，把重建的全部性能收益吃掉。

做法：
  1. 扫描 src/ 与 index.html 里所有会被渲染的中文字符（含标点）
  2. 加上 ASCII 与常用中文标点
  3. 用 pyftsubset 生成 woff2 子集
  4. 体积超过预算则失败（除非 --force）

依赖：pip install fonttools brotli
用法：python3 scripts/build-font-subset.py [--force]
"""
import argparse
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIRS = ['src']
EXTRA_FILES = ['index.html']
OUTPUT_DIR = ROOT / 'public' / 'kit' / 'fonts'

KIT = 'alaxeecc/alaxee-Proxy'
KIT_PATH = 'alaxee-kit/fonts'

# 上游提供完整字重的两个中文字体
SC_FONTS = {
    '400': 'serif-sc-400.woff2',
    '600': 'serif-sc-600.woff2',
}
LATIN_FONTS = {
    '400': 'serif-latin-400.woff2',
    '600': 'serif-latin-600.woff2',
}

# 预算：两个中文字重合计不得超过该值
BUDGET_KB = 300

# 一定会用到但可能不出现在源码里的字符。
# 品牌字 + 文案字：这些字即使当前源码里没有，也必须保留字形，
# 否则以后改文案时会出现「方块」。（「曦」是品牌名 Alaxee 曦 的字）
BRAND_CHARS = (
    '曦晨光初现守夜破晓白昼远黛星月云海潮汐暮梅子磨砂玻璃'
    '你的个人数字环境开始设置保存取消确认删除添加编辑搜索'
    '天气待办笔记书签网站常用链接收藏最近全部更多查看详情'
)

BASE_CHARS = (
    ''.join(chr(c) for c in range(0x20, 0x7F))          # ASCII
    + '　、。〃々〈〉《》「」『』【】〔〕〖〗〘〙〚〛〜〝〞'
    + '！＂＃＄％＆＇（）＊＋，－．／：；＜＝＞？＠［＼］＾＿｀｛｜｝～'
    + '·—–…‘’“”′″‰※→←↑↓↔⇒⇐★☆✓✗✳▶◎↗'
    + '0123456789'
    + BRAND_CHARS
)


def collect_chars() -> set[str]:
    """扫描源码，收集所有会被渲染的字符。"""
    chars = set(BASE_CHARS)
    files = []
    for d in SRC_DIRS:
        files.extend((ROOT / d).rglob('*'))
    files.extend(ROOT / f for f in EXTRA_FILES)

    scanned = 0
    for f in files:
        if not f.is_file() or f.suffix not in {'.vue', '.ts', '.mjs', '.js', '.html', '.json'}:
            continue
        scanned += 1
        try:
            text = f.read_text(encoding='utf-8')
        except (UnicodeDecodeError, OSError):
            continue
        chars.update(text)

    # 去掉控制字符与代理对
    chars = {c for c in chars if c.isprintable() or c in '\n\t' or c == ' '}
    print(f'  扫描 {scanned} 个源文件，收集到 {len(chars)} 个字符')
    return chars


def gh_download(remote_path: str, dest: pathlib.Path):
    """用 gh CLI 下载（沙箱/企业代理下比 node fetch 可靠）。

    注意：GitHub contents API 对 **超过 1 MB** 的文件不返回内联 base64
    （返回 encoding: "none"），必须改用 git blob 接口按 SHA 取原始字节。
    字体文件正好超过这个阈值，所以这里先取元数据拿 blob sha，再取 blob。
    """
    import base64
    import json

    meta_raw = subprocess.run(
        ['gh', 'api', f'repos/{KIT}/contents/{remote_path}',
         '-H', 'Accept: application/vnd.github+json'],
        check=True, capture_output=True,
    )
    meta = json.loads(meta_raw.stdout)

    if meta.get('content'):
        dest.write_bytes(base64.b64decode(meta['content']))
        return

    blob_raw = subprocess.run(
        ['gh', 'api', f'repos/{KIT}/git/blobs/{meta["sha"]}',
         '-H', 'Accept: application/vnd.github+json'],
        check=True, capture_output=True,
    )
    blob = json.loads(blob_raw.stdout)
    dest.write_bytes(base64.b64decode(blob['content']))


def subset(src: pathlib.Path, dst: pathlib.Path, chars: str):
    text_file = src.with_suffix('.chars.txt')
    text_file.write_text(chars, encoding='utf-8')
    cmd = [
        sys.executable, '-m', 'fontTools.subset', str(src),
        f'--text-file={text_file}',
        f'--output-file={dst}',
        '--flavor=woff2',
        '--layout-features=*',
        '--no-hinting',
        '--desubroutinize',
        '--drop-tables+=DSIG',
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    text_file.unlink(missing_ok=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true', help='忽略体积预算')
    args = ap.parse_args()

    print('\n生成中文字体子集\n')
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    chars = collect_chars()
    print(f'\n下载上游字体并子集化…')

    total = 0
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        for weight, name in LATIN_FONTS.items():
            dest = OUTPUT_DIR / f'serif-latin-{weight}.woff2'
            try:
                src = tmp / name
                gh_download(f'{KIT_PATH}/{name}', src)
                subset(src, dest, BASE_CHARS)
                size = dest.stat().st_size
                total += size
                print(f'  latin-{weight}  {size / 1024:.1f} KB')
            except Exception as e:  # noqa: BLE001
                print(f'  latin-{weight}  失败: {e}')

        for weight, name in SC_FONTS.items():
            dest = OUTPUT_DIR / f'serif-sc-{weight}.woff2'
            try:
                src = tmp / name
                gh_download(f'{KIT_PATH}/{name}', src)
                before = src.stat().st_size
                subset(src, dest, ''.join(sorted(chars)))
                size = dest.stat().st_size
                total += size
                print(f'  sc-{weight}      {before / 1024 / 1024:.2f} MB → {size / 1024:.1f} KB '
                      f'（{size / before * 100:.1f}%）')
            except Exception as e:  # noqa: BLE001
                print(f'  sc-{weight}     失败: {e}')

    # 写入 fonts.css
    css = """/* 宋体标题：Noto Serif SC（思源宋体），SIL OFL 授权，可以商用。
   本文件由 scripts/build-font-subset.py 生成——**不要手工修改**。

   上游是完整字形（约 3 MB）。这里只保留本项目实际用到的字符，
   体积降到几百 KB。子集外的字符会回退到系统宋体
   （--ax-serif 里已列出 Songti SC / STSong）。
   重新生成：npm run build:font
*/
"""
    for weight in LATIN_FONTS:
        css += (
            f'@font-face {{ font-family: "Noto Serif SC"; '
            f'src: url("serif-latin-{weight}.woff2") format("woff2"); '
            f'font-weight: {weight}; font-display: swap; '
            f'unicode-range: U+0000-00FF, U+2000-206F; }}\n'
        )
    for weight in SC_FONTS:
        css += (
            f'@font-face {{ font-family: "Noto Serif SC"; '
            f'src: url("serif-sc-{weight}.woff2") format("woff2"); '
            f'font-weight: {weight}; font-display: swap; }}\n'
        )
    (OUTPUT_DIR / 'fonts.css').write_text(css, encoding='utf-8')

    # 许可证必须随字体一起分发
    try:
        gh_download(f'{KIT_PATH}/OFL-NotoSerifSC.txt', OUTPUT_DIR / 'OFL-NotoSerifSC.txt')
        print('  OFL-NotoSerifSC.txt  已附上')
    except Exception as e:  # noqa: BLE001
        print(f'  许可证下载失败: {e}')

    total_kb = total / 1024
    print(f'\n字体总计 {total_kb:.1f} KB（预算 {BUDGET_KB} KB）')
    if total_kb > BUDGET_KB and not args.force:
        print(f'✗ 超出预算。用 --force 强制生成，或减少站点用字。')
        return 1
    print('✓ 在预算内')
    return 0


if __name__ == '__main__':
    sys.exit(main())
