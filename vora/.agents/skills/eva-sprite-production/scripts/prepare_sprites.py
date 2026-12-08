"""Extract equal cells, clean alpha, align planted feet, and publish PNG atlases."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare(root):
    jobs = json.loads((root / 'jobs.json').read_text())['jobs']
    deliverables = {}
    manifest = dict(version=1, columns=4, rows=4, frameCount=16,
                    frameWidth=256, frameHeight=384, anchor=[128, 368],
                    alphaThreshold=128, scale=1, actions=[])
    for job in jobs:
        source = root / 'raw' / (job.get('source', job['id']) + '.png')
        if not source.exists():
            raise ValueError(f'Missing required source: {source}')
        original = Image.open(source)
        if original.mode != 'RGBA' or original.size != (1024, 1536):
            raise ValueError(f'{source}: expected 1024x1536 RGBA, got {original.size} {original.mode}')
        if original.getchannel('A').getextrema()[0] != 0:
            raise ValueError(f'{source}: no fully transparent pixels')
        frames = []
        records = []
        folder = root / 'frames' / job['id']
        atlas = Image.new('RGBA', original.size)
        for index in range(16):
            x, y = index % 4 * 256, index // 4 * 384
            frame = original.crop((x, y, x + 256, y + 384))
            mask = frame.getchannel('A').point(lambda value: 255 if value >= 128 else 0)
            bounds = mask.getbbox()
            if not bounds or min(bounds[0], bounds[1], 256-bounds[2], 384-bounds[3]) < 2:
                raise ValueError(f'{source} frame {index}: empty frame or cropped source silhouette {bounds}')
            # Planted shoes provide a common anchor without changing pose or scale.
            sole_region = mask.crop((0, bounds[3] - 24, 256, bounds[3]))
            shoe_bounds = sole_region.getbbox()
            dx = round(128 - (shoe_bounds[0] + shoe_bounds[2]) / 2)
            dy = 368 - bounds[3]
            moved = (bounds[0]+dx, bounds[1]+dy, bounds[2]+dx, bounds[3]+dy)
            if min(moved[0], moved[1], 256-moved[2], 384-moved[3]) < 4:
                raise ValueError(f'{source} frame {index}: insufficient aligned margin {moved}')
            frame.putalpha(mask)
            clean = Image.new('RGBA', (256, 384))
            clean.paste(frame, (dx, dy), mask)
            frame_path = folder / f'{index:02d}.png'
            deliverables[frame_path] = clean
            atlas.paste(clean, (x, y))
            frames.append(clean)
            records.append(dict(index=index, x=x, y=y, width=256, height=384,
                                sourceBounds=list(bounds), translation=[dx, dy], bounds=list(moved),
                                file=str(frame_path.relative_to(root))))
        atlas_dir = root / 'atlases'
        target = atlas_dir / f"{job['id']}.png"
        deliverables[target] = atlas
        alpha = atlas.getchannel('A')
        assert set(alpha.getdata()) == {0, 255}
        assert len({hashlib.sha256(f.tobytes()).hexdigest() for f in frames}) == 16
        action = dict(id=job['id'], label=job['label'], fps=job['fps'],
                      kind='direction' if job['id']=='follow' else 'animation',
                      file=str(target.relative_to(root)), source=str(source.relative_to(root)),
                      sourceSha256=digest(source), frames=records,
                      transparentFraction=alpha.histogram()[0]/(1024*1536),
                      uniqueFrames=16, alphaValues=[0,255])
        if job['id']=='follow':
            action['yaw'] = [-40, -12, 12, 40]
            action['pitch'] = [-16, -5, 5, 16]
        manifest['actions'].append(action)
    for path, bitmap in deliverables.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        bitmap.save(path)
    for action in manifest['actions']:
        action['sha256'] = digest(root / action['file'])
    (root / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps([dict(id=a['id'], uniqueFrames=a['uniqueFrames'],
                          xShift=[min(f['translation'][0] for f in a['frames']),max(f['translation'][0] for f in a['frames'])],
                          topMargin=min(f['bounds'][1] for f in a['frames'])) for a in manifest['actions']]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    prepare(parser.parse_args().directory.resolve())
