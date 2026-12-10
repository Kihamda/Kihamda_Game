"""Build a local copy of the fixed pages for browser verification."""
import argparse
import os
from pathlib import Path
import shutil
from fixed_pages import analytics_page, fixed_home, fixed_info, fixed_pages, fixed_game_script, recovery_bundle, ISOLATED_GAMES, DAILY_DATA_GAMES, OTHER_DAILY_GAMES, social_images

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
(assets / 'game-no-shift.js').write_bytes(fixed_game_script(site))
(assets / 'game-non-daily.js').write_bytes(fixed_game_script(site, 'non-daily'))
(assets / 'game-daily.js').write_bytes(fixed_game_script(site, 'daily'))
(assets / 'daily-recovery.js').write_bytes(recovery_bundle(site))
for game in (*ISOLATED_GAMES, *DAILY_DATA_GAMES, *OTHER_DAILY_GAMES):
    (assets / f'game-{game}.js').write_bytes(fixed_game_script(site, game))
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
