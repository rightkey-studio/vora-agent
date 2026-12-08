"""Deterministic masked atlas correction; Pillow only. See color-consistency.md."""
import argparse
import hashlib
import json
from collections import deque
from pathlib import Path
from statistics import median
from PIL import Image, ImageFilter


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def select(image, rule):
    p = image.load()
    w, h = image.size
    pending = set()
    for y in range(h):
        for x in range(w):
            r, g, b, a = p[x, y]
            if not a or y < rule['min_y']:
                continue
            if all(lo <= value <= hi for value, (lo, hi) in zip(
                (r, g, b, r-g, g-b, b/max(r, 1)), rule['ranges'])):
                pending.add((x, y))
    selected = set()
    while pending:
        seed = pending.pop()
        group, queue = [seed], deque([seed])
        while queue:
            x, y = queue.popleft()
            for point in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
                if point in pending:
                    pending.remove(point)
                    group.append(point)
                    queue.append(point)
        if len(group) >= rule['min_component']:
            selected.update(group)
    mask = Image.new('L', image.size)
    for point in selected:
        mask.putpixel(point, 255)
    soft = mask.filter(ImageFilter.GaussianBlur(rule['feather']))
    # Feather inward only: no changes to neighboring materials.
    return Image.composite(soft, Image.new('L', image.size), mask)


def sample(image, mask, rule):
    x0, y0, x1, y1 = rule['sample_box']
    colors = [image.getpixel((x, y))[:3] for y in range(y0, y1) for x in range(x0, x1)
              if mask.getpixel((x, y)) >= 200 and image.getpixel((x, y))[1] >= rule['sample_min_green']]
    if len(colors) < rule['min_samples']:
        raise ValueError(f'Insufficient material samples: {len(colors)}')
    at = int((len(colors)-1) * rule['quantile'])
    return [sorted(c[channel] for c in colors)[at] for channel in range(3)]


def split(image, width, height):
    if image.size != (width*4, height*4):
        raise ValueError(f'Expected 4x4 atlas; got {image.size}')
    return [image.crop((i%4*width, i//4*height, (i%4+1)*width, (i//4+1)*height)) for i in range(16)]


def run(source, output, profile):
    source, output = source.resolve(), output.resolve()
    if source == output or source in output.parents or output in source.parents:
        raise ValueError('Source and destination must be separate directories')
    files = sorted(source.glob('*/*.png'))
    if not files or output.exists():
        raise ValueError('Require source atlases and a new output directory')
    width, height = profile['frame_size']
    if not all(isinstance(v, int) and 16 <= v <= 2048 for v in (width, height)):
        raise ValueError('Invalid frame size')
    if not 0 <= profile['max_shift'] <= 64 or not profile['headroom'] >= max(1, profile['max_shift']):
        raise ValueError('Headroom must cover the permitted shift')
    rule = profile['selection']
    x0, y0, x1, y1 = rule['sample_box']
    if not (0 <= x0 < x1 <= width and 0 <= y0 < y1 <= height and 0 <= rule['quantile'] <= 1):
        raise ValueError('Invalid sample region or quantile')
    if len(rule['ranges']) != 6 or any(len(pair) != 2 or pair[0] > pair[1] for pair in rule['ranges']):
        raise ValueError('Expected six ordered color ranges')
    reference = source / profile['reference']
    reference_frames = split(Image.open(reference).convert('RGBA'), width, height)
    bases = [sample(im, select(im, rule), rule) for im in reference_frames]
    target = profile.get('target') or [median(b[c] for b in bases) for c in range(3)]
    report = {'target': target, 'profile': profile, 'reference_sha256': sha(reference), 'files': [], 'frames': []}
    for path in files:
        before_hash = sha(path)
        original = Image.open(path).convert('RGBA')
        result = original.copy()
        masks = Image.new('L', original.size)
        for i, frame in enumerate(split(original, width, height)):
            mask = select(frame, rule)
            override = profile.get('mask_root')
            if override:
                mask_path = Path(override) / path.relative_to(source).with_suffix('') / f'{i:02d}.png'
                mask = Image.open(mask_path).convert('L')
                if mask.size != frame.size:
                    raise ValueError(f'Invalid mask size: {mask_path}')
            base = sample(frame, mask, rule)
            delta = [max(-profile['max_shift'], min(profile['max_shift'], target[c]-base[c])) for c in range(3)]
            corrected = frame.copy()
            pixels, dest, weights = frame.load(), corrected.load(), mask.load()
            changed = clipped = 0
            for y in range(height):
                for x in range(width):
                    old = pixels[x, y]
                    if not old[3] or not weights[x, y]:
                        continue
                    weight = weights[x, y]/255
                    # Approach channel bounds smoothly to retain highlight variation.
                    raw = [old[c]+delta[c]*weight*min(1, ((255-old[c]) if delta[c]>0 else old[c])/profile['headroom']) for c in range(3)]
                    clipped += any(v < 0 or v > 255 for v in raw)
                    dest[x, y] = tuple(round(max(0, min(255, v))) for v in raw)+(old[3],)
                    changed += dest[x, y] != old
            if corrected.getchannel('A').tobytes() != frame.getchannel('A').tobytes():
                raise AssertionError('Alpha changed')
            for y in range(height):
                for x in range(width):
                    if not weights[x, y] or not pixels[x, y][3]:
                        if dest[x, y] != pixels[x, y]:
                            raise AssertionError('Unselected pixel changed')
            if clipped:
                raise AssertionError('Color clipping')
            result.paste(corrected, (i%4*width, i//4*height))
            masks.paste(mask, (i%4*width, i//4*height))
            report['frames'].append({'file': str(path.relative_to(source)), 'frame': i, 'base': base, 'delta': delta, 'changed': changed, 'clipped': clipped})
        relative = path.relative_to(source)
        dest = output / relative
        dest.parent.mkdir(parents=True, exist_ok=True)
        result.save(dest)
        mask_dest = output / 'masks' / relative
        mask_dest.parent.mkdir(parents=True, exist_ok=True)
        masks.save(mask_dest)
        if sha(path) != before_hash:
            raise AssertionError('Source changed during correction')
        report['files'].append({'file': str(relative), 'source_sha256': before_hash, 'sha256': sha(dest)})
        print(relative, flush=True)
    report.update(alpha_unchanged=True, unselected_unchanged=True, transparent_rgb_unchanged=True)
    (output/'color-report.json').write_text(json.dumps(report, indent=2)+'\n')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('profile', type=Path)
    args = parser.parse_args()
    run(args.source, args.output, json.loads(args.profile.read_text()))
