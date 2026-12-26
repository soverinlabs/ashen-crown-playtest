"""Compare exact filenames in two directories. Inspect the images before judging quality.
Metrics use the whole frame, HUD included. Pixel changes may reflect camera or NPC motion.
"""
import argparse
import csv
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps, ImageStat


def shots(folder, pattern):
    return {p.name: p for p in folder.iterdir()
            if p.is_file() and p.match(pattern) and p.suffix.lower() in {'.jpg', '.jpeg', '.png', '.webp'}}


def read(path):
    with Image.open(path) as im:
        return ImageOps.exif_transpose(im).convert('RGB')


def stats(im):
    values = ImageStat.Stat(im.convert('L'))
    return [f'{im.width}x{im.height}', round(values.mean[0], 2), round(values.stddev[0], 2)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('before', 'after', 'output'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('--reference', type=Path)
    parser.add_argument('--pattern', default='*')
    parser.add_argument('--rows', type=int, default=3)
    parser.add_argument('--width', type=int, default=640)
    args = parser.parse_args()
    if args.rows < 1 or args.width < 200:
        parser.error('Use at least one row and a width of at least 200 pixels.')
    if args.output.resolve() in {args.before.resolve(), args.after.resolve()}:
        parser.error('Use a separate output folder.')
    before, after = (shots(folder, args.pattern) for folder in (args.before, args.after))
    names = sorted(before.keys() & after.keys())
    for label, extra in [('Before only', before.keys() - after.keys()), ('After only', after.keys() - before.keys())]:
        if extra:
            print(label, *sorted(extra), sep='\n  ')
    if not names:
        parser.error('No matching image filenames.')
    args.output.mkdir(parents=True, exist_ok=True)
    if any(args.output.glob('sheet-*.jpg')) or (args.output / 'metrics.csv').exists():
        parser.error('Use a fresh output folder to avoid mixing runs.')
    w, h = args.width, round(args.width * 9 / 16)
    font = ImageFont.load_default(size=max(13, w // 34))
    bar = max(30, w // 16)
    ref = read(args.reference) if args.reference else None
    fields = [f'{side}_{key}' for side in ('before', 'after') for key in ('size', 'luma_mean', 'luma_sd')]
    with (args.output / 'metrics.csv').open('x', newline='') as file:
        writer = csv.writer(file)
        writer.writerow(['file', 'sheet', *fields, 'mean_abs_rgb_diff_0_255'])
        for start in range(0, len(names), args.rows):
            batch = names[start:start + args.rows]
            filename = f'sheet-{start // args.rows + 1:03}.jpg'
            sheet = Image.new('RGB', (2*w + 24, bar + (h + bar + 8) * (len(batch) + int(ref is not None))), '#101923')
            draw = ImageDraw.Draw(sheet)

            def label(x, y, text, width):
                if draw.textlength(text, font=font) > width:
                    prefix, suffix = text[:10] + '...', text[10:]
                    while suffix and draw.textlength(prefix + suffix, font=font) > width:
                        suffix = suffix[1:]
                    text = prefix + suffix
                draw.text((x, y + bar // 2), text, font=font, anchor='lm', fill='#f5d798')

            def paste(im, x, y):
                frame = ImageOps.contain(im, (w, h), Image.Resampling.LANCZOS)
                sheet.paste(frame, (x + (w-frame.width)//2, y + bar + (h-frame.height)//2))

            y = 0
            if ref:
                label(8, y, 'Visual reference  /  ' + args.reference.name, 2*w)
                paste(ref, w//2 + 12, y)
                y += h + bar + 8
            label(8, y, 'Before  /  ' + str(args.before), w)
            label(w+16, y, 'After  /  ' + str(args.after), w)
            y += bar
            for name in batch:
                a, b = read(before[name]), read(after[name])
                delta = 'size mismatch'
                if a.size == b.size:
                    delta = round(sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3, 2)
                writer.writerow([name, filename, *stats(a), *stats(b), delta])
                label(8, y, name + ('   (size mismatch)' if a.size != b.size else ''), 2*w)
                paste(a, 8, y)
                paste(b, w+16, y)
                y += h + bar + 8
            sheet.save(args.output / filename, quality=94, subsampling=0)
    print(f'{len(names)} pairs in {args.output}')


if __name__ == '__main__':
    main()
