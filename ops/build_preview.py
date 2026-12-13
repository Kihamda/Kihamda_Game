"""Build a local copy of the fixed pages for browser verification."""
import argparse
import os
from pathlib import Path
import shutil
from fixed_pages import analytics_page, fixed_home, fixed_info, fixed_pages, fixed_game_chunks, recovery_bundle, ISOLATED_GAMES, DAILY_DATA_GAMES, OTHER_DAILY_GAMES, social_images
from minify_assets import minify_assets

site = Path('site')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output', type=Path, default=Path('preview'),
                    help='output directory (default: preview)')
preview = parser.parse_args().output
release = 'a' * 40
assets = preview / 'kg-releases' / release
assets.mkdir(parents=True, exist_ok=True)
for name in ('style.css', 'catalog.js', 'swap-five.js', 'game.js', 'garden-levels.json', 'sum-levels.json', 'path-levels.json', 'sort-levels.json', 'about.html'):
    shutil.copyfile(site / name, assets / name)
first, storage, data, common, tail, shared = fixed_game_chunks(site)
(assets / 'game-no-shift.js').write_bytes(first)
(assets / 'game-no-shift-data.js').write_bytes(data)
(assets / 'game-common.js').write_bytes(common)
(assets / 'game-no-shift-tail.js').write_bytes(tail)
(assets / 'game-storage.js').write_bytes(storage)
(assets / 'game-shared.js').write_bytes(shared)
for game in ('non-daily', 'daily', 'slide', *ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
    chunk, game_storage, data, game_common, tail, game_shared = fixed_game_chunks(site, game)
    if game_storage != storage or game_common != common or game_shared != shared:
        raise ValueError(f'Shared runtime differs for {game}')
    (assets / f'game-{game}.js').write_bytes(chunk)
    (assets / f'game-{game}-data.js').write_bytes(data)
    (assets / f'game-{game}-tail.js').write_bytes(tail)
(assets / 'daily-recovery.js').write_bytes(recovery_bundle(site))
script_names = ['catalog.js', 'swap-five.js', 'game.js', 'game-no-shift.js',
                'game-no-shift-data.js', 'game-no-shift-tail.js', 'game-storage.js', 'game-common.js', 'game-shared.js', 'daily-recovery.js']
for game in ('non-daily', 'daily', 'slide', *ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
    script_names.extend((f'game-{game}.js', f'game-{game}-data.js', f'game-{game}-tail.js'))
scripts = {name: (assets / name).read_bytes() for name in script_names}
minify_assets(scripts)
for name, content in scripts.items():
    (assets / name).write_bytes(content)
measurement_id = os.environ.get('GA4_MEASUREMENT_ID', '')
(assets / 'game.html').write_text(analytics_page((site / 'game.html').read_text(encoding='utf-8'), measurement_id), encoding='utf-8')
pages = fixed_pages(site, release, measurement_id)
for name, content in social_images([name[5:-5] for name in pages]).items():
    (assets / name).write_bytes(content)
(preview / 'index.html').write_bytes(fixed_home(site, release, pages, measurement_id))
(preview / 'site-info.html').write_bytes(fixed_info(site, release))
shutil.copyfile(site / 'ads.txt', preview / 'ads.txt')
for name, content in pages.items():
    (preview / name).write_bytes(content)
